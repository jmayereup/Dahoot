import { pb } from '../pb';

export const FALLBACK_TTS_MODELS = {
  'hexgrad/kokoro-82m': {
    id: 'hexgrad/kokoro-82m',
    name: 'Hexgrad: Kokoro 82M',
    description: 'Fast, natural open-weight TTS. Best value for English, ES, FR, JA, ZH.',
    pricing: { prompt: '0.00000062', completion: '0.00000062', unit: 'character' },
    voices: [
      { id: 'af_heart', name: 'US Female: Heart' },
      { id: 'af_bella', name: 'US Female: Bella' },
      { id: 'af_nicole', name: 'US Female: Nicole' },
      { id: 'af_sarah', name: 'US Female: Sarah' },
      { id: 'am_adam', name: 'US Male: Adam' },
      { id: 'am_michael', name: 'US Male: Michael' },
      { id: 'bf_emma', name: 'UK Female: Emma' },
      { id: 'bm_george', name: 'UK Male: George' },
      { id: 'ef_dora', name: 'ES Female: Dora' },
      { id: 'em_alex', name: 'ES Male: Alex' },
      { id: 'ff_siwis', name: 'FR Female: Siwis' },
      { id: 'jf_alpha', name: 'JA Female: Alpha' },
      { id: 'zf_xiaobei', name: 'ZH Female: Xiaobei' }
    ],
    response_format: 'pcm',
    supportsLanguage: true,
    supportsInstructions: false
  },
  'google/gemini-3.8-flash-lite-tts': {
    id: 'google/gemini-3.8-flash-lite-tts',
    name: 'Google: Gemini 3.8 Flash Lite TTS',
    description: 'Fast speech model supporting 70+ languages (including Thai) and style instructions.',
    pricing: { prompt: '0.0000005', completion: '0.000006', unit: 'token' },
    voices: [
      { id: 'Kore', name: 'Warm Female: Kore' },
      { id: 'Puck', name: 'Upbeat Male: Puck' },
      { id: 'Zephyr', name: 'Bright Female: Zephyr' },
      { id: 'Charon', name: 'Deep Male: Charon' },
      { id: 'Fenrir', name: 'Resonant Male: Fenrir' },
      { id: 'Aoede', name: 'Expressive Female: Aoede' }
    ],
    response_format: 'pcm',
    supportsLanguage: true,
    supportsInstructions: true,
    defaultInstructions: 'Pronounce the vocabulary term clearly at a natural pace for a language learner.'
  },
  'openai/gpt-audio-mini': {
    id: 'openai/gpt-audio-mini',
    name: 'OpenAI: GPT Audio Mini',
    description: 'Cost-efficient voice-native model with 57 languages and delivery instructions.',
    pricing: { prompt: '0.0000006', completion: '0.0000024', unit: 'token' },
    voices: [
      { id: 'alloy', name: 'Alloy' },
      { id: 'ash', name: 'Ash' },
      { id: 'coral', name: 'Coral' },
      { id: 'echo', name: 'Echo' },
      { id: 'nova', name: 'Nova' },
      { id: 'onyx', name: 'Onyx' },
      { id: 'sage', name: 'Sage' },
      { id: 'shimmer', name: 'Shimmer' }
    ],
    response_format: 'mp3',
    supportsLanguage: true,
    supportsInstructions: true,
    defaultInstructions: 'Pronounce the vocabulary term clearly at a natural pace for a language learner.'
  },
  'mistralai/voxtral-mini-tts-3-0': {
    id: 'mistralai/voxtral-mini-tts-3-0',
    name: 'Mistral: Voxtral Mini TTS 3',
    description: 'Supports 35+ languages including Thai.',
    pricing: { prompt: '0.000013', completion: '0.000013', unit: 'character' },
    voices: [
      { id: 'voice_3150', name: 'James' },
      { id: 'voice_592', name: 'Marie' }
    ],
    response_format: 'mp3',
    supportsLanguage: true,
    supportsInstructions: false
  }
};

export function getBaseTjGenUrl() {
  const raw = import.meta.env.VITE_TJ_GEN_URL || 'https://gen.teacherjake.com';
  return String(raw).replace(/\/+$/, '');
}

function getAuthHeaders(includeJson = false) {
  const headers = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  const token = pb.authStore.token;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

export async function fetchTtsModels() {
  const baseUrl = getBaseTjGenUrl();
  try {
    const res = await fetch(`${baseUrl}/api/tts/models`, {
      method: 'GET',
      headers: getAuthHeaders(false)
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const data = await res.json();
    const rawModels = data.models || FALLBACK_TTS_MODELS;
    const sanitized = {};
    for (const [key, model] of Object.entries(rawModels)) {
      if (key === 'google/gemini-3.1-flash-tts-preview') {
        sanitized['google/gemini-3.8-flash-lite-tts'] = {
          ...FALLBACK_TTS_MODELS['google/gemini-3.8-flash-lite-tts'],
          ...(model.voices && model.voices.length > 0 ? { voices: model.voices } : {})
        };
      } else {
        sanitized[key] = model;
      }
    }
    if (!sanitized['google/gemini-3.8-flash-lite-tts']) {
      sanitized['google/gemini-3.8-flash-lite-tts'] = FALLBACK_TTS_MODELS['google/gemini-3.8-flash-lite-tts'];
    }
    return {
      models: sanitized,
      r2Configured: Boolean(data.r2Configured)
    };
  } catch (err) {
    console.warn('[TTS Service] Falling back to built-in model metadata:', err?.message || err);
    return {
      models: FALLBACK_TTS_MODELS,
      r2Configured: true
    };
  }
}

export async function previewTtsVoice({ modelId, voice, language }) {
  const baseUrl = getBaseTjGenUrl();
  const token = pb.authStore.token;
  if (!token) {
    throw new Error('Sign in as an administrator to preview voices.');
  }

  const params = new URLSearchParams({ modelId, voice });
  if (language) params.set('language', language);

  const res = await fetch(`${baseUrl}/api/tts/preview?${params.toString()}`, {
    method: 'GET',
    headers: getAuthHeaders(false)
  });

  const data = await res.json();
  if (!res.ok || !data.success || !data.previewUrl) {
    throw new Error(data.error || `Failed to load voice preview (${res.status})`);
  }

  return data.previewUrl.startsWith('/') ? `${baseUrl}${data.previewUrl}` : data.previewUrl;
}

export async function generateVocabBatchAudio({
  items,
  modelId,
  voice,
  language,
  instructions,
  forceRegenerate = false
}) {
  const baseUrl = getBaseTjGenUrl();
  const token = pb.authStore.token;
  if (!token) {
    throw new Error('Sign in as an administrator to generate MP3 audio.');
  }

  const res = await fetch(`${baseUrl}/api/tts/vocab-batch`, {
    method: 'POST',
    headers: getAuthHeaders(true),
    body: JSON.stringify({
      items,
      modelId,
      voice,
      language,
      instructions,
      pushToR2: true,
      forceRegenerate
    })
  });

  const data = await res.json();
  if (!res.ok || !data.success) {
    throw new Error(data.error || `Server error during batch TTS (${res.status})`);
  }

  const results = Array.isArray(data.results)
    ? data.results.map((item) => ({
        ...item,
        audioUrl:
          item.audioUrl && item.audioUrl.startsWith('/')
            ? `${baseUrl}${item.audioUrl}`
            : item.audioUrl
      }))
    : [];

  return {
    ...data,
    results
  };
}

export function estimateBatchTtsCost(models, modelId, texts = []) {
  const model = (models && models[modelId]) || FALLBACK_TTS_MODELS[modelId];
  if (!model || !Array.isArray(texts) || texts.length === 0) return 0;

  const promptPrice = parseFloat(model.pricing?.prompt || '0') || 0;
  const completionPrice = parseFloat(model.pricing?.completion || '0') || 0;

  let total = 0;
  for (const raw of texts) {
    const len = String(raw || '').trim().length;
    if (len === 0) continue;
    if (model.pricing?.unit === 'character') {
      total += len * promptPrice;
    } else {
      const inputTokens = Math.ceil(len / 4);
      const outputTokens = Math.ceil(len / 3);
      total += inputTokens * promptPrice + outputTokens * completionPrice;
    }
  }
  return total;
}
