import { useState, useEffect, useMemo, useRef } from 'react';
import { X, Volume2, Loader2, CheckCircle2, AlertTriangle, Trash2, Sparkles } from 'lucide-react';
import { getDefaultTtsConfigForLanguage } from '../utils/ttsUtils';
import {
  FALLBACK_TTS_MODELS,
  fetchTtsModels,
  previewTtsVoice,
  generateVocabBatchAudio,
  estimateBatchTtsCost
} from '../services/ttsService';

const CHUNK_SIZE = 100;

export function VocabAudioGenModal({
  isOpen,
  onClose,
  vocabTitle = 'Vocabulary List',
  language = 'English',
  entries = [],
  onApplyEntries,
  saving = false
}) {
  const [models, setModels] = useState(FALLBACK_TTS_MODELS);
  const [loadingModels, setLoadingModels] = useState(false);
  const [r2Configured, setR2Configured] = useState(true);

  const [modelId, setModelId] = useState('hexgrad/kokoro-82m');
  const [voice, setVoice] = useState('af_heart');
  const [instructions, setInstructions] = useState('');
  const [forceRegenerate, setForceRegenerate] = useState(false);

  const [previewLoading, setPreviewLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [error, setError] = useState('');
  const [summary, setSummary] = useState(null);

  const previewAudioRef = useRef(null);

  useEffect(() => {
    if (!isOpen) {
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
        previewAudioRef.current = null;
      }
      setError('');
      setSummary(null);
      setProgressText('');
      return;
    }

    const defaults = getDefaultTtsConfigForLanguage(language);
    setModelId(defaults.modelId);
    setVoice(defaults.voice);
    setInstructions(defaults.instructions || '');
    setForceRegenerate(false);
    setError('');
    setSummary(null);

    let active = true;
    setLoadingModels(true);
    fetchTtsModels()
      .then((res) => {
        if (!active) return;
        const loaded = res.models || FALLBACK_TTS_MODELS;
        setModels(loaded);
        setR2Configured(Boolean(res.r2Configured));

        const chosenModel = loaded[defaults.modelId] ? defaults.modelId : Object.keys(loaded)[0];
        if (chosenModel) {
          setModelId(chosenModel);
          const availableVoices = loaded[chosenModel]?.voices || [];
          const hasDefaultVoice = availableVoices.some((v) => v.id === defaults.voice);
          setVoice(hasDefaultVoice ? defaults.voice : availableVoices[0]?.id || '');
        }
      })
      .finally(() => {
        if (active) setLoadingModels(false);
      });

    return () => {
      active = false;
    };
  }, [isOpen, language]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e) => {
      if (e.key === 'Escape' && !generating) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, generating, onClose]);

  const activeModel = models[modelId] || FALLBACK_TTS_MODELS[modelId] || Object.values(models)[0];
  const voicesList = activeModel?.voices || [];
  const defaultLangCode = useMemo(() => getDefaultTtsConfigForLanguage(language).language, [language]);

  const existingAudioCount = useMemo(
    () => entries.filter((e) => Boolean(e.audioUrl)).length,
    [entries]
  );

  const targetEntries = useMemo(() => {
    if (forceRegenerate) return entries.filter((e) => Boolean(e.term));
    return entries.filter((e) => Boolean(e.term) && !e.audioUrl);
  }, [entries, forceRegenerate]);

  const estimatedCost = useMemo(
    () => estimateBatchTtsCost(models, modelId, targetEntries.map((e) => e.term)),
    [models, modelId, targetEntries]
  );

  if (!isOpen) return null;

  const handleModelChange = (nextModelId) => {
    setModelId(nextModelId);
    const meta = models[nextModelId];
    const nextVoices = meta?.voices || [];
    setVoice(nextVoices[0]?.id || '');
    setInstructions(meta?.defaultInstructions || '');
  };

  const handlePreviewVoice = async () => {
    if (!voice) return;
    setError('');
    setPreviewLoading(true);
    try {
      const url = await previewTtsVoice({ modelId, voice, language: defaultLangCode });
      if (previewAudioRef.current) {
        previewAudioRef.current.pause();
      }
      const audio = new Audio(url);
      previewAudioRef.current = audio;
      await audio.play();
    } catch (err) {
      setError(err?.message || 'Failed to preview voice.');
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (targetEntries.length === 0 || generating) return;
    setError('');
    setSummary(null);
    setGenerating(true);

    try {
      const updatedMap = new Map();
      let totalGenerated = 0;
      let totalCached = 0;
      let totalFailed = 0;
      let totalCost = 0;
      const errors = [];

      for (let i = 0; i < targetEntries.length; i += CHUNK_SIZE) {
        const chunk = targetEntries.slice(i, i + CHUNK_SIZE);
        setProgressText(
          targetEntries.length > CHUNK_SIZE
            ? `Generating ${i + 1}–${Math.min(i + CHUNK_SIZE, targetEntries.length)} of ${targetEntries.length}...`
            : `Generating ${chunk.length} ${chunk.length === 1 ? 'clip' : 'clips'}...`
        );

        const res = await generateVocabBatchAudio({
          items: chunk.map((e) => ({ id: e.id, text: e.term })),
          modelId,
          voice,
          language: defaultLangCode,
          instructions: activeModel?.supportsInstructions ? instructions : undefined,
          forceRegenerate
        });

        for (const item of res.results || []) {
          if (item.audioUrl) {
            updatedMap.set(String(item.id), item.audioUrl);
          } else if (item.error) {
            errors.push(`${item.text || item.id}: ${item.error}`);
          }
        }

        totalGenerated += res.stats?.generated || 0;
        totalCached += res.stats?.cached || 0;
        totalFailed += res.stats?.failed || 0;
        totalCost += parseFloat(res.stats?.estimatedCost || '0') || 0;
      }

      const nextEntries = entries.map((entry) => {
        const newUrl = updatedMap.get(String(entry.id));
        if (newUrl) {
          return { ...entry, audioUrl: newUrl };
        }
        return entry;
      });

      if (updatedMap.size > 0 && onApplyEntries) {
        setProgressText('Saving MP3 URLs to list...');
        await onApplyEntries(nextEntries);
      }

      setSummary({
        generated: totalGenerated,
        cached: totalCached,
        failed: totalFailed,
        estimatedCost: totalCost.toFixed(6),
        errors
      });
    } catch (err) {
      setError(err?.message || 'Failed to generate MP3 audio.');
    } finally {
      setGenerating(false);
      setProgressText('');
    }
  };

  const handleClearAudio = async () => {
    if (generating || existingAudioCount === 0 || !onApplyEntries) return;
    setError('');
    setSummary(null);
    setGenerating(true);
    setProgressText('Removing MP3 links...');
    try {
      const cleaned = entries.map((entry) => {
        const { audioUrl: _removed, ...rest } = entry;
        return rest;
      });
      await onApplyEntries(cleaned);
      setSummary({ generated: 0, cached: 0, failed: 0, cleared: true, estimatedCost: '0.000000', errors: [] });
    } catch (err) {
      setError(err?.message || 'Failed to clear MP3 links.');
    } finally {
      setGenerating(false);
      setProgressText('');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-sm animate-fade-in"
      onClick={() => { if (!generating) onClose(); }}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 bg-slate-50/80">
          <div>
            <h3 className="text-base font-extrabold text-slate-900 m-0 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-600" />
              Generate MP3 Pronunciation
            </h3>
            <p className="text-xs text-slate-600 m-0 mt-0.5 truncate max-w-[360px]">
              {vocabTitle} • {language} ({defaultLangCode})
            </p>
          </div>
          <button
            type="button"
            disabled={generating}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-40"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-teal-50 text-teal-800 border border-teal-200">
              🔊 {existingAudioCount} / {entries.length} terms have MP3 audio
            </span>
            {!r2Configured && (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                Using local tj-gen storage (R2 not configured)
              </span>
            )}
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                TTS Model {loadingModels && <span className="text-slate-400 font-normal">(loading...)</span>}
              </label>
              <select
                className="form-input text-sm py-2 cursor-pointer"
                value={modelId}
                onChange={(e) => handleModelChange(e.target.value)}
                disabled={generating}
              >
                {Object.values(models).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
              {activeModel?.description && (
                <p className="text-[11px] text-slate-500 mt-1 mb-0">{activeModel.description}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Voice</label>
              <div className="flex gap-2">
                <select
                  className="form-input text-sm py-2 cursor-pointer flex-1"
                  value={voice}
                  onChange={(e) => setVoice(e.target.value)}
                  disabled={generating || voicesList.length === 0}
                >
                  {voicesList.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handlePreviewVoice}
                  disabled={generating || previewLoading || !voice}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {previewLoading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-teal-600" />
                  )}
                  Preview
                </button>
              </div>
            </div>

            {activeModel?.supportsInstructions && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Delivery Instructions (Optional)
                </label>
                <input
                  type="text"
                  className="form-input text-sm py-2"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  disabled={generating}
                  placeholder="Pronounce clearly at a slow pace for ESL students."
                />
              </div>
            )}

            <label className="inline-flex items-center gap-2 cursor-pointer select-none pt-1">
              <input
                type="checkbox"
                checked={forceRegenerate}
                onChange={(e) => setForceRegenerate(e.target.checked)}
                disabled={generating}
                className="w-4 h-4 accent-teal-600 cursor-pointer"
              />
              <span className="text-xs font-semibold text-slate-700">
                Regenerate existing MP3s ({entries.length} total instead of {entries.length - existingAudioCount} missing)
              </span>
            </label>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2">
            <span className="text-slate-600 font-medium">
              To process: <strong>{targetEntries.length}</strong> {targetEntries.length === 1 ? 'term' : 'terms'}
            </span>
            <span className="text-slate-700 font-bold tabular-nums">
              Est. cost: ~${estimatedCost < 0.0001 && estimatedCost > 0 ? '<0.0001' : estimatedCost.toFixed(4)}
            </span>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          {summary && (
            <div className={`p-3 rounded-xl border text-xs space-y-1 ${
              summary.failed > 0
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}>
              <div className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                {summary.cleared
                  ? 'MP3 links cleared from this list.'
                  : `Done: ${summary.generated} generated, ${summary.cached} reused from cache, ${summary.failed} failed (est. $${summary.estimatedCost}).`}
              </div>
              {summary.errors?.length > 0 && (
                <ul className="list-disc pl-5 m-0 space-y-0.5 max-h-24 overflow-y-auto">
                  {summary.errors.slice(0, 8).map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-t border-slate-200 bg-slate-50/70">
          {existingAudioCount > 0 ? (
            <button
              type="button"
              onClick={handleClearAudio}
              disabled={generating || saving}
              className="px-3 py-2 rounded-xl border border-rose-200 bg-white hover:bg-rose-50 text-xs font-bold text-rose-600 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear MP3s
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={generating}
              className="btn btn-secondary text-xs py-2 px-4 w-auto"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={generating || saving || targetEntries.length === 0 || !voice}
              className="btn btn-primary text-xs py-2 px-4 w-auto inline-flex items-center gap-1.5"
            >
              {generating ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {progressText || 'Generating...'}
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  {targetEntries.length === 0 ? 'All Terms Have MP3' : `Generate MP3 Audio (${targetEntries.length})`}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
