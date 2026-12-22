import { useState, useEffect, useCallback, useRef } from 'react';
import {
  getLanguageCode,
  getVoicesForLang,
  getBestVoice,
  isInAppWebView,
  getSharedAudioElement,
  preloadAudioUrl
} from '../utils/ttsUtils';
import { startBackgroundMusicDuck, endBackgroundMusicDuck } from '../utils/soundEffects';

const AUTO_SPEAK_KEY = 'dahoot_tts_auto_speak';
const RATE_KEY = 'dahoot_tts_rate';
const voiceStorageKey = (langCode) => `dahoot_tts_voice_${langCode.toLowerCase()}`;

function readStoredAutoSpeak(defaultValue) {
  if (typeof window === 'undefined') return defaultValue;
  try {
    const saved = window.localStorage.getItem(AUTO_SPEAK_KEY);
    if (saved === 'true') return true;
    if (saved === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return defaultValue;
}

function readStoredRate() {
  if (typeof window === 'undefined') return 1.0;
  try {
    const saved = parseFloat(window.localStorage.getItem(RATE_KEY) || '');
    if (!Number.isNaN(saved) && saved >= 0.5 && saved <= 1.5) {
      return saved;
    }
  } catch {
    // Ignore storage access errors
  }
  return 1.0;
}

function unstickSpeechQueue() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
    }
  } catch {
    // Ignore resume errors
  }
}

export function useVocabTts({
  language = 'English',
  defaultAutoSpeak = false,
  autoSpeakDisabled = false
} = {}) {
  const langCode = getLanguageCode(language);
  const hasWebSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const isWebView = isInAppWebView();

  const [voices, setVoices] = useState([]);
  const [selectedVoiceName, setSelectedVoiceName] = useState('');
  const [speechRate, setSpeechRateState] = useState(() => readStoredRate());
  const [autoSpeak, setAutoSpeakState] = useState(() =>
    autoSpeakDisabled ? false : readStoredAutoSpeak(defaultAutoSpeak)
  );
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speakingId, setSpeakingId] = useState(null);
  const [audioError, setAudioError] = useState('');

  const sessionIdRef = useRef(0);
  const pendingTimerRef = useRef(null);
  const safetyTimerRef = useRef(null);
  const audioCleanupRef = useRef(null);

  // Sync voices list & saved preference for active language
  useEffect(() => {
    if (!hasWebSpeech) {
      setVoices([]);
      setSelectedVoiceName('');
      return;
    }

    const loadVoices = () => {
      const langVoices = getVoicesForLang(langCode);
      setVoices(langVoices);
      let saved = '';
      try {
        saved = window.localStorage.getItem(voiceStorageKey(langCode)) || '';
      } catch {
        saved = '';
      }
      if (saved && langVoices.some((v) => v.name === saved)) {
        setSelectedVoiceName(saved);
      } else if (langVoices.length > 0) {
        setSelectedVoiceName(langVoices[0].name);
      } else {
        setSelectedVoiceName('');
      }
    };

    loadVoices();
    const synth = window.speechSynthesis;
    if (typeof synth.addEventListener === 'function') {
      synth.addEventListener('voiceschanged', loadVoices);
      return () => synth.removeEventListener('voiceschanged', loadVoices);
    }
    const prev = synth.onvoiceschanged;
    synth.onvoiceschanged = loadVoices;
    return () => {
      if (synth.onvoiceschanged === loadVoices) {
        synth.onvoiceschanged = prev || null;
      }
    };
  }, [hasWebSpeech, langCode]);

  const setAutoSpeak = useCallback(
    (next) => {
      if (autoSpeakDisabled) return;
      const val = typeof next === 'function' ? next(autoSpeak) : Boolean(next);
      setAutoSpeakState(val);
      try {
        window.localStorage.setItem(AUTO_SPEAK_KEY, val ? 'true' : 'false');
      } catch {
        // Ignore storage failures
      }
    },
    [autoSpeak, autoSpeakDisabled]
  );

  const toggleAutoSpeak = useCallback(() => {
    setAutoSpeak((prev) => !prev);
  }, [setAutoSpeak]);

  const setSpeechRate = useCallback((rate) => {
    const num = Number(rate) || 1.0;
    const clamped = Math.max(0.5, Math.min(1.5, num));
    setSpeechRateState(clamped);
    try {
      window.localStorage.setItem(RATE_KEY, String(clamped));
    } catch {
      // Ignore storage failures
    }
  }, []);

  const toggleSlowRate = useCallback(() => {
    setSpeechRate(speechRate < 0.95 ? 1.0 : 0.75);
  }, [speechRate, setSpeechRate]);

  const setSelectedVoice = useCallback(
    (voiceName) => {
      setSelectedVoiceName(voiceName);
      try {
        window.localStorage.setItem(voiceStorageKey(langCode), voiceName);
      } catch {
        // Ignore storage failures
      }
    },
    [langCode]
  );

  const clearTimers = useCallback(() => {
    if (pendingTimerRef.current) {
      clearTimeout(pendingTimerRef.current);
      pendingTimerRef.current = null;
    }
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    sessionIdRef.current += 1;
    clearTimers();

    if (audioCleanupRef.current) {
      audioCleanupRef.current();
      audioCleanupRef.current = null;
    }

    const audio = getSharedAudioElement();
    if (audio) {
      try {
        audio.pause();
      } catch {
        // Ignore pause errors
      }
    }

    if (hasWebSpeech) {
      try {
        if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
          window.speechSynthesis.cancel();
        }
      } catch {
        // Ignore cancel errors
      }
    }

    endBackgroundMusicDuck();
    setIsSpeaking(false);
    setSpeakingId(null);
  }, [clearTimers, hasWebSpeech]);

  const speakWithWebSpeech = useCallback(
    ({ text, targetLang, effectiveRate, itemId, sessionId, voiceOverride }) => {
      if (!hasWebSpeech || !text) {
        if (sessionIdRef.current === sessionId) {
          setIsSpeaking(false);
          setSpeakingId(null);
          endBackgroundMusicDuck();
        }
        return;
      }

      const synth = window.speechSynthesis;
      unstickSpeechQueue();

      const runUtterance = () => {
        if (sessionIdRef.current !== sessionId) return;
        try {
          const utter = new SpeechSynthesisUtterance(text);
          const bestVoice = getBestVoice(targetLang, voiceOverride || selectedVoiceName);
          if (bestVoice) {
            utter.voice = bestVoice;
          }
          // Android requires utter.lang even when utter.voice is assigned
          utter.lang = targetLang;
          utter.rate = effectiveRate;

          const finish = () => {
            if (sessionIdRef.current !== sessionId) return;
            clearTimers();
            endBackgroundMusicDuck();
            setIsSpeaking(false);
            setSpeakingId(null);
          };

          utter.onstart = () => {
            if (sessionIdRef.current !== sessionId) return;
            startBackgroundMusicDuck(15000);
            setIsSpeaking(true);
            setSpeakingId(itemId);
          };
          utter.onend = finish;
          utter.onerror = (ev) => {
            if (sessionIdRef.current !== sessionId) return;
            if (ev?.error && ev.error !== 'interrupted' && ev.error !== 'canceled') {
              setAudioError('No sound? Check your device volume/silent switch.');
            }
            finish();
          };

          setIsSpeaking(true);
          setSpeakingId(itemId);
          startBackgroundMusicDuck(15000);
          // Safety fallback in case mobile browser drops onend
          safetyTimerRef.current = setTimeout(finish, Math.max(4000, text.length * 160));
          synth.speak(utter);
        } catch {
          if (sessionIdRef.current === sessionId) {
            clearTimers();
            endBackgroundMusicDuck();
            setIsSpeaking(false);
            setSpeakingId(null);
          }
        }
      };

      // Only delay 40ms for Android IPC race when actually cancelling active/pending speech.
      // Otherwise invoke synchronously inside the user gesture so iOS Safari allows playback.
      if (synth.speaking || synth.pending) {
        try {
          synth.cancel();
        } catch {
          // Ignore cancel error
        }
        pendingTimerRef.current = setTimeout(runUtterance, 40);
      } else {
        runUtterance();
      }
    },
    [hasWebSpeech, selectedVoiceName, clearTimers]
  );

  const speak = useCallback(
    (input, extra = {}) => {
      const opts =
        typeof input === 'string'
          ? { text: input, ...extra }
          : input && typeof input === 'object'
            ? input
            : {};

      const text = String(opts.text || '').trim();
      const audioUrl = typeof opts.audioUrl === 'string' ? opts.audioUrl.trim() : '';
      const itemId = opts.id ?? null;
      const effectiveRate = opts.rate !== undefined ? Number(opts.rate) || 1.0 : speechRate;
      const targetLang = opts.lang ? getLanguageCode(opts.lang) : langCode;
      const voiceOverride = opts.voiceName || '';

      if (!text && !audioUrl) return;

      // Cancel any prior audio or speech
      sessionIdRef.current += 1;
      const sessionId = sessionIdRef.current;
      clearTimers();
      setAudioError('');

      if (audioCleanupRef.current) {
        audioCleanupRef.current();
        audioCleanupRef.current = null;
      }

      if (audioUrl) {
        const audio = getSharedAudioElement();
        if (audio) {
          try {
            audio.pause();
          } catch {
            // Ignore pause error
          }

          if (hasWebSpeech) {
            try {
              if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
                window.speechSynthesis.cancel();
              }
            } catch {
              // Ignore cancel error
            }
          }

          const detach = () => {
            audio.removeEventListener('ended', handleEnded);
            audio.removeEventListener('error', handleError);
          };

          const handleEnded = () => {
            detach();
            if (audioCleanupRef.current === detach) audioCleanupRef.current = null;
            if (sessionIdRef.current !== sessionId) return;
            clearTimers();
            endBackgroundMusicDuck();
            setIsSpeaking(false);
            setSpeakingId(null);
          };

          const fallbackToSpeech = () => {
            if (sessionIdRef.current !== sessionId) return;
            if (hasWebSpeech && text) {
              speakWithWebSpeech({ text, targetLang, effectiveRate, itemId, sessionId, voiceOverride });
            } else {
              clearTimers();
              endBackgroundMusicDuck();
              setIsSpeaking(false);
              setSpeakingId(null);
            }
          };

          const handleError = () => {
            detach();
            if (audioCleanupRef.current === detach) audioCleanupRef.current = null;
            fallbackToSpeech();
          };

          audioCleanupRef.current = detach;
          audio.addEventListener('ended', handleEnded);
          audio.addEventListener('error', handleError);

          try {
            if (audio.src !== audioUrl) {
              audio.src = audioUrl;
            }
            audio.playbackRate = effectiveRate;
            audio.currentTime = 0;
          } catch {
            // Ignore currentTime errors before metadata loads
          }

          setIsSpeaking(true);
          setSpeakingId(itemId);
          startBackgroundMusicDuck(15000);
          safetyTimerRef.current = setTimeout(handleEnded, 15000);

          const playPromise = audio.play();
          if (playPromise && typeof playPromise.catch === 'function') {
            playPromise.catch((err) => {
              detach();
              if (audioCleanupRef.current === detach) audioCleanupRef.current = null;
              if (sessionIdRef.current !== sessionId) return;
              if (err?.name === 'AbortError') return;
              if (err?.name === 'NotAllowedError') {
                clearTimers();
                endBackgroundMusicDuck();
                setIsSpeaking(false);
                setSpeakingId(null);
                setAudioError('Tap the speaker icon to enable audio on this device.');
                return;
              }
              fallbackToSpeech();
            });
          }
          return;
        }
      }

      speakWithWebSpeech({ text, targetLang, effectiveRate, itemId, sessionId, voiceOverride });
    },
    [speechRate, langCode, clearTimers, hasWebSpeech, speakWithWebSpeech]
  );

  const preload = useCallback((url) => {
    if (url) preloadAudioUrl(url);
  }, []);

  // Stop speech when unmounting
  useEffect(() => {
    return () => {
      sessionIdRef.current += 1;
      clearTimers();
      if (audioCleanupRef.current) {
        audioCleanupRef.current();
        audioCleanupRef.current = null;
      }
      const audio = getSharedAudioElement();
      if (audio) {
        try {
          audio.pause();
        } catch {
          // Ignore
        }
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // Ignore
        }
      }
      endBackgroundMusicDuck();
    };
  }, [clearTimers]);

  return {
    langCode,
    isSpeaking,
    speakingId,
    voices,
    selectedVoiceName,
    setSelectedVoice,
    speechRate,
    setSpeechRate,
    toggleSlowRate,
    autoSpeak: autoSpeakDisabled ? false : autoSpeak,
    setAutoSpeak,
    toggleAutoSpeak,
    isWebView,
    hasWebSpeech,
    audioError,
    clearAudioError: useCallback(() => setAudioError(''), []),
    speak,
    stop,
    preload
  };
}
