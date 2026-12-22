export const LANG_TO_BCP47 = {
  English: 'en-US',
  Thai: 'th-TH',
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Chinese: 'zh-CN',
  Japanese: 'ja-JP',
  Korean: 'ko-KR',
  Russian: 'ru-RU'
};

export function getLanguageCode(language) {
  if (!language) return 'en-US';
  if (LANG_TO_BCP47[language]) return LANG_TO_BCP47[language];
  const lower = String(language).trim().toLowerCase();
  const matchKey = Object.keys(LANG_TO_BCP47).find((k) => k.toLowerCase() === lower);
  if (matchKey) return LANG_TO_BCP47[matchKey];
  if (/^[a-z]{2}(-[a-z0-9]+)?$/i.test(lower)) return language;
  return 'en-US';
}

export function getVoiceQualityScore(voice, targetLangCode) {
  if (!voice) return -1000;
  let score = 0;
  const name = (voice.name || '').toLowerCase();
  const lang = (voice.lang || '').toLowerCase().replace('_', '-');
  const target = (targetLangCode || 'en-US').toLowerCase().replace('_', '-');
  const targetPrimary = target.split('-')[0];

  // 1. Language matching precision
  if (lang === target) {
    score += 10;
  } else if (
    lang.startsWith(targetPrimary) ||
    targetPrimary.startsWith(lang.split('-')[0])
  ) {
    score += 5;
  } else if (name.includes('multilingual') || name.includes('multi-lingual')) {
    score += 5;
  } else {
    score -= 100;
  }

  // 2. High-quality / neural / multilingual voices
  if (name.includes('multilingual') || name.includes('multi-lingual')) score += 25;
  if (name.includes('enhanced')) score += 25;
  if (name.includes('premium')) score += 25;
  if (name.includes('natural')) score += 20;
  if (name.includes('neural')) score += 20;
  if (name.includes('wavenet')) score += 20;

  // 3. Siri & Alex Apple voices
  if (name.includes('siri')) score += 15;
  if (name.includes('alex')) score += 15;

  // 4. Android / Google / Online voices
  if (name.includes('google')) score += 12;
  if (name.includes('online')) score += 10;

  // 5. System defaults & local service
  if (voice.default) score += 5;
  if (voice.localService) score += 2;

  // 6. Low-quality penalties
  if (name.includes('compact')) score -= 20;
  if (/novelty|boing|whisper|deranged|cellos|zarvox|pipe|bad news|albert|fred|trinoids/i.test(name)) {
    score -= 30;
  }

  return score;
}

export function getVoicesForLang(langCode) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return [];
  const voices = window.speechSynthesis.getVoices() || [];
  const target = (langCode || 'en-US').toLowerCase().replace('_', '-');
  const targetPrefix = target.split('-')[0];

  const matching = voices.filter((v) => {
    const vLang = (v.lang || '').toLowerCase().replace('_', '-');
    const vName = (v.name || '').toLowerCase();
    return (
      vLang === target ||
      vLang.split('-')[0] === targetPrefix ||
      vName.includes('multilingual') ||
      vName.includes('multi-lingual')
    );
  });

  return matching.sort(
    (a, b) => getVoiceQualityScore(b, target) - getVoiceQualityScore(a, target)
  );
}

export function getBestVoice(langCode, preferredVoiceName = '') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (voices.length === 0) return null;

  const target = (langCode || 'en-US').toLowerCase().replace('_', '-');
  const targetPrefix = target.split('-')[0];

  if (preferredVoiceName) {
    const preferred = voices.find((v) => v.name === preferredVoiceName);
    if (preferred) {
      const vLang = (preferred.lang || '').toLowerCase().replace('_', '-');
      const vName = (preferred.name || '').toLowerCase();
      if (
        vLang.split('-')[0] === targetPrefix ||
        vName.includes('multilingual') ||
        vName.includes('multi-lingual')
      ) {
        return preferred;
      }
    }
  }

  const ranked = getVoicesForLang(target);
  if (ranked.length > 0) return ranked[0];

  return null;
}

export function isInAppWebView() {
  if (typeof navigator === 'undefined') return false;
  const ua = (navigator.userAgent || '').toLowerCase();
  return (
    ua.includes('line') ||
    ua.includes('instagram') ||
    ua.includes('fb_iab') ||
    ua.includes('fbav') ||
    ua.includes('messenger') ||
    ua.includes('webview')
  );
}

export function getWebViewInstructions() {
  if (typeof navigator === 'undefined') {
    return 'Open this page in Chrome or Safari for reliable pronunciation audio.';
  }
  const ua = (navigator.userAgent || '').toLowerCase();
  if (ua.includes('android')) {
    return "You're using an in-app browser where speech synthesis is often muted or broken. Tap ⋮ (top right) and select 'Open in Chrome' for reliable audio.";
  }
  return "You're using an in-app browser where speech synthesis is often muted or broken. Tap the Share or Safari icon and select 'Open in Safari' for reliable audio.";
}

export function getDefaultTtsConfigForLanguage(language) {
  const langCode = getLanguageCode(language);
  const byLanguage = {
    English: { modelId: 'hexgrad/kokoro-82m', voice: 'af_heart', language: 'en-US', instructions: '' },
    Spanish: { modelId: 'hexgrad/kokoro-82m', voice: 'ef_dora', language: 'es-ES', instructions: '' },
    French: { modelId: 'hexgrad/kokoro-82m', voice: 'ff_siwis', language: 'fr-FR', instructions: '' },
    Japanese: { modelId: 'hexgrad/kokoro-82m', voice: 'jf_alpha', language: 'ja-JP', instructions: '' },
    Chinese: { modelId: 'hexgrad/kokoro-82m', voice: 'zf_xiaobei', language: 'zh-CN', instructions: '' }
  };

  if (byLanguage[language]) {
    return byLanguage[language];
  }

  return {
    modelId: 'google/gemini-3.8-flash-lite-tts',
    voice: 'Kore',
    language: langCode,
    instructions: 'Pronounce the vocabulary term clearly at a natural pace for a language learner.'
  };
}

let sharedAudio = null;

export function getSharedAudioElement() {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  if (!sharedAudio) {
    sharedAudio = new Audio();
    sharedAudio.preload = 'auto';
    try {
      sharedAudio.playsInline = true;
    } catch {
      // Ignore readonly property on older browsers
    }
  }
  return sharedAudio;
}

const preloadedUrls = new Set();
const MAX_PRELOADED_URLS = 60;

export function preloadAudioUrl(url) {
  if (!url || typeof window === 'undefined' || typeof Audio === 'undefined') return;
  if (preloadedUrls.has(url)) return;
  if (preloadedUrls.size >= MAX_PRELOADED_URLS) {
    const oldest = preloadedUrls.values().next().value;
    if (oldest !== undefined) preloadedUrls.delete(oldest);
  }
  preloadedUrls.add(url);
  try {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;
    audio.load();
  } catch {
    // Ignore preload failures
  }
}
