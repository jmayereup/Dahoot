import { useState, useEffect } from 'react';
import { Volume2, VolumeX, Gauge, Mic2, X, AlertTriangle, Check } from 'lucide-react';
import { getWebViewInstructions } from '../utils/ttsUtils';

const WEBVIEW_DISMISSED_KEY = 'dahoot_webview_tts_dismissed';

export function VocabTtsControls({
  tts,
  showAutoSpeak = true,
  allHaveMp3 = false,
  className = ''
}) {
  const [voiceModalOpen, setVoiceModalOpen] = useState(false);

  useEffect(() => {
    if (!voiceModalOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setVoiceModalOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [voiceModalOpen]);

  if (!tts) return null;

  const isSlow = tts.speechRate < 0.95;
  const showVoicePicker = !allHaveMp3 && Array.isArray(tts.voices) && tts.voices.length > 1;

  return (
    <>
      <div className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
        {showAutoSpeak && (
          <button
            type="button"
            onClick={() => {
              if (tts.autoSpeak) tts.stop();
              tts.toggleAutoSpeak();
            }}
            aria-pressed={tts.autoSpeak}
            title={tts.autoSpeak ? 'Turn off automatic pronunciation' : 'Turn on automatic pronunciation'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer select-none ${
              tts.autoSpeak
                ? 'bg-teal-50 border-teal-300 text-teal-800 hover:bg-teal-100/70 shadow-2xs'
                : 'bg-slate-100 border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            {tts.autoSpeak ? (
              <Volume2 className="w-3.5 h-3.5 text-teal-600" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-slate-400" />
            )}
            <span>{tts.autoSpeak ? 'Auto Audio' : 'Auto Off'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={tts.toggleSlowRate}
          title={isSlow ? 'Switch to normal speed (1x)' : 'Switch to slow speed (0.75x)'}
          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border transition-all cursor-pointer select-none ${
            isSlow
              ? 'bg-indigo-50 border-indigo-300 text-indigo-800 hover:bg-indigo-100/70'
              : 'bg-white/90 border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-800'
          }`}
        >
          <Gauge className="w-3.5 h-3.5" />
          <span>{isSlow ? '0.75x' : '1x'}</span>
        </button>

        {showVoicePicker && (
          <button
            type="button"
            onClick={() => setVoiceModalOpen(true)}
            title="Choose device voice"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-bold border bg-white/90 border-slate-200 text-slate-600 hover:border-teal-300 hover:text-teal-700 transition-all cursor-pointer select-none"
          >
            <Mic2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Voice</span>
          </button>
        )}
      </div>

      {voiceModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
          onClick={() => setVoiceModalOpen(false)}
        >
          <div
            className="w-full max-w-md max-h-[80vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-200 bg-slate-50">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 m-0">Choose Voice</h3>
                <p className="text-[11px] text-slate-500 m-0 mt-0.5">
                  Tap a voice to select and preview ({tts.langCode})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVoiceModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
                aria-label="Close voice selector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {tts.voices.map((voice, idx) => {
                const isSelected = tts.selectedVoiceName === voice.name;
                const isBest = idx === 0;
                return (
                  <button
                    key={`${voice.name}-${voice.lang}`}
                    type="button"
                    onClick={() => {
                      tts.setSelectedVoice(voice.name);
                      tts.speak({
                        text: 'Hello, this is a voice preview.',
                        id: '__voice_preview__',
                        voiceName: voice.name
                      });
                    }}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl border text-left text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-50 border-teal-400 text-teal-900 font-bold'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 hover:border-slate-300 font-medium'
                    }`}
                  >
                    <div className="min-w-0 flex items-center gap-2">
                      {isSelected && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                      <span className="truncate">{voice.name}</span>
                      {isBest && (
                        <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 shrink-0">
                          Best
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-400 font-mono shrink-0">{voice.lang}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function WebViewTtsBanner({ tts, hasMissingMp3 = true }) {
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(WEBVIEW_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  });

  if (!tts?.isWebView || !hasMissingMp3 || dismissed) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(WEBVIEW_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div className="w-full max-w-3xl mx-auto mb-4 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 flex items-start justify-between gap-2.5 text-left text-xs shadow-2xs">
      <div className="flex items-start gap-2">
        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
        <p className="m-0 leading-relaxed font-medium">{getWebViewInstructions()}</p>
      </div>
      <button
        type="button"
        onClick={handleDismiss}
        className="p-1 rounded-lg text-amber-700 hover:bg-amber-100 transition-colors cursor-pointer shrink-0"
        aria-label="Dismiss audio warning"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
