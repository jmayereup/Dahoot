import { useState, useMemo, useEffect } from 'react';
import { ArrowLeft, Layers, Grid2X2, CheckCircle2, Keyboard, Users, Zap } from 'lucide-react';
import { SchoolFooter } from './SchoolFooter';
import { VocabPreviewModal } from './VocabPreviewModal';
import { VocabAudioGenModal } from './VocabAudioGenModal';
import { canEditGame } from '../utils/permissions';
import { normalizeVocabEntries } from '../utils/vocabParser';
import { VOCAB_DIRECTIONS, hasTranslations } from '../utils/vocabQuestionGenerator';

export function VocabHostSetupView({
  selectedVocabId,
  vocabList = null,
  loading = false,
  error = '',
  pocketbaseStatus,
  onBack,
  startVocabHosting,
  startVocabMarathonHosting,
  startVocabPracticeQuiz,
  startVocabSoloMode,
  currentUser,
  userInfo = null,
  onEditVocab = null,
  onUpdateVocab = null
}) {
  const [direction, setDirection] = useState('def_to_term');
  const [showTranslationHint, setShowTranslationHint] = useState(true);
  const [randomize, setRandomize] = useState(true);
  const [maxQuestions, setMaxQuestions] = useState(0);
  const [timerDuration, setTimerDuration] = useState(20);
  const [copied, setCopied] = useState(false);
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);
  const [isAudioGenOpen, setIsAudioGenOpen] = useState(false);
  const [savingAudio, setSavingAudio] = useState(false);

  const entries = useMemo(() => normalizeVocabEntries(vocabList?.entries), [vocabList]);
  const translationsAvailable = useMemo(() => hasTranslations(entries), [entries]);
  const translationCount = useMemo(() => entries.filter(e => Boolean(e.translation)).length, [entries]);

  useEffect(() => {
    if (vocabList?.title) {
      document.title = `${vocabList.title} — Dahoot Vocabulary`;
    }
    return () => {
      document.title = 'Dahoot — Real-time Quiz Platform';
    };
  }, [vocabList?.title]);

  if (!vocabList) {
    return (
      <div className="app-container">
        <button
          onClick={onBack}
          className="self-start mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-600 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to vocabulary library
        </button>
        <div className="panel">
          <h2>Vocabulary list not found</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 16 }}>
            This vocabulary list could not be loaded. It may have been removed or the link is incorrect.
          </p>
          <button onClick={onBack} className="btn btn-primary w-full cursor-pointer">
            Back to vocabulary library
          </button>
        </div>
        <SchoolFooter status={pocketbaseStatus} />
      </div>
    );
  }

  const creatorName = vocabList.creator ? vocabList.creator.toLowerCase().trim() : '';
  const myDahootUsername = userInfo?.dahoot_username ? userInfo.dahoot_username.toLowerCase().trim() : '';
  const myName = currentUser?.name ? currentUser.name.toLowerCase().trim() : '';
  const myEmail = currentUser?.email ? currentUser.email.toLowerCase().trim() : '';
  const myUsername = currentUser?.username ? currentUser.username.toLowerCase().trim() : '';
  const isMyList =
    (myDahootUsername && creatorName === myDahootUsername) ||
    (myName && creatorName === myName) ||
    (myEmail && creatorName === myEmail) ||
    (myUsername && creatorName === myUsername) ||
    (currentUser?.id && creatorName === currentUser.id);
  const displayCreator = isMyList && userInfo?.dahoot_username ? userInfo.dahoot_username : vocabList.creator;

  const canEdit = canEditGame(vocabList, currentUser, userInfo, userInfo?.role);
  const isAdmin = Boolean(
    currentUser?.isAdmin ||
    currentUser?.role === 'admin' ||
    userInfo?.role === 'ADMIN'
  );
  const audioCount = entries.filter(e => Boolean(e.audioUrl)).length;
  const canGenerateAudio = canEdit && isAdmin && Boolean(onUpdateVocab) && entries.length > 0;

  const handleApplyAudioEntries = async (updatedEntries) => {
    if (!onUpdateVocab) return;
    setSavingAudio(true);
    try {
      await onUpdateVocab(vocabList.id, {
        ...vocabList,
        entries: updatedEntries
      });
    } finally {
      setSavingAudio(false);
    }
  };
  const effectiveDirection =
    (direction === 'term_to_trans' || direction === 'trans_to_term') && !translationsAvailable
      ? 'def_to_term'
      : direction;

  const config = {
    direction: effectiveDirection,
    showTranslationHint: translationsAvailable ? showTranslationHint : false,
    randomize,
    maxQuestions: parseInt(maxQuestions, 10) || 0,
    timerDuration: parseInt(timerDuration, 10)
  };

  const hasEnoughForMc = entries.length >= 2;
  const hasAnyEntries = entries.length >= 1;

  const handleCopyShareLink = () => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?vocab=${selectedVocabId}&openExternalBrowser=1`;
    navigator.clipboard.writeText(shareUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(err => console.error('Failed to copy vocab share link:', err));
  };

  return (
    <div className="app-container">
      <button
        onClick={onBack}
        className="self-start mb-4 inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-600 transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to vocabulary library
      </button>

      <div className="panel" style={{ display: 'flex', flexDirection: 'column', maxWidth: '100%' }}>
        <div className="flex flex-col gap-3 mb-4 text-left">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="m-0">{vocabList.title}</h2>
              {vocabList.description && (
                <p className="text-sm text-slate-600 mt-1 mb-0 whitespace-pre-wrap">{vocabList.description}</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyShareLink}
                className="px-3 py-1.5 text-xs font-semibold text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors cursor-pointer"
              >
                {copied ? '✅ Link Copied!' : '🔗 Share List'}
              </button>
              <button
                type="button"
                onClick={() => setIsPreviewOpen(true)}
                className="px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors cursor-pointer"
              >
                📋 Preview Terms
              </button>
              {canGenerateAudio && (
                <button
                  type="button"
                  onClick={() => setIsAudioGenOpen(true)}
                  className="px-3 py-1.5 text-xs font-semibold text-teal-700 hover:text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer"
                >
                  🎙️ MP3 Audio
                </button>
              )}
              {canEdit && onEditVocab && (
                <button
                  type="button"
                  onClick={() => onEditVocab(vocabList)}
                  className="px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors cursor-pointer"
                >
                  ✏️ Edit List
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
              🔤 {entries.length} {entries.length === 1 ? 'term' : 'terms'}
            </span>
            {audioCount > 0 && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                🔊 {audioCount}/{entries.length} MP3
              </span>
            )}
            {translationCount > 0 && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                🌐 {vocabList.translation_language ? `${vocabList.language} → ${vocabList.translation_language}` : `${translationCount} translated`}
              </span>
            )}
            {vocabList.subject && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                📚 {vocabList.subject}
              </span>
            )}
            {vocabList.cefr_level && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                🎓 {vocabList.cefr_level}
              </span>
            )}
            {vocabList.creator && (
              <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                👤 {displayCreator}
              </span>
            )}
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium text-left">
            {error}
          </div>
        )}

        {/* Vocab Configuration */}
        <div
          className="text-left mb-5 p-4 rounded-2xl border flex flex-col gap-3"
          style={{
            background: 'rgba(93, 107, 130, 0.04)',
            borderColor: 'rgba(93, 107, 130, 0.1)'
          }}
        >
          <span className="form-label m-0" style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            ⚙️ Practice &amp; Game Settings
          </span>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Prompt Direction</label>
              <select
                className="form-input text-sm py-2 cursor-pointer"
                value={effectiveDirection}
                onChange={(e) => setDirection(e.target.value)}
              >
                {VOCAB_DIRECTIONS.map(opt => {
                  const disabled = opt.requiresTranslation && !translationsAvailable;
                  return (
                    <option key={opt.value} value={opt.value} disabled={disabled}>
                      {opt.label}{disabled ? ' (needs translations)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Max Terms (0 = All)</label>
                <input
                  type="number"
                  min={0}
                  max={entries.length}
                  value={maxQuestions}
                  onChange={(e) => setMaxQuestions(Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className="form-input text-sm py-2"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Class Timer (sec)</label>
                <select
                  className="form-input text-sm py-2 cursor-pointer"
                  value={timerDuration}
                  onChange={(e) => setTimerDuration(parseInt(e.target.value, 10))}
                >
                  <option value={10}>10s</option>
                  <option value={15}>15s</option>
                  <option value={20}>20s</option>
                  <option value={30}>30s</option>
                  <option value={45}>45s</option>
                  <option value={60}>60s</option>
                  <option value={0}>No timer</option>
                </select>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={randomize}
                onChange={(e) => setRandomize(e.target.checked)}
                className="w-4 h-4 accent-teal-600 cursor-pointer"
              />
              <span className="text-sm font-semibold text-slate-700">Randomize order</span>
            </label>

            {translationsAvailable && (
              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showTranslationHint}
                  onChange={(e) => setShowTranslationHint(e.target.checked)}
                  className="w-4 h-4 accent-teal-600 cursor-pointer"
                />
                <span className="text-sm font-semibold text-slate-700">Show translation hints</span>
              </label>
            )}
          </div>
        </div>

        {!hasEnoughForMc && (
          <div className="mb-4 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium text-left">
            Add at least 2 terms to enable multiple-choice quizzes, match game, and classroom modes.
          </div>
        )}

        {/* Classroom Gamified Practice */}
        <div className="mb-5 text-left">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            Classroom Gamified Practice
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              className="btn btn-primary flex items-center justify-center gap-2"
              onClick={() => startVocabHosting(vocabList, config)}
              disabled={loading || pocketbaseStatus !== 'connected' || !hasEnoughForMc}
            >
              <Users className="w-4 h-4" />
              {loading ? 'Initializing...' : 'Class Vocab Quiz (Teacher-Paced)'}
            </button>

            <button
              type="button"
              className="btn btn-secondary flex items-center justify-center gap-2 bg-blue-500/10 hover:bg-blue-500/20"
              onClick={() => startVocabMarathonHosting(vocabList, { ...config, pacingMode: 'student' })}
              disabled={loading || pocketbaseStatus !== 'connected' || !hasEnoughForMc}
              style={{ border: '1.5px solid #3b82f6', color: 'var(--text-secondary)' }}
            >
              <Zap className="w-4 h-4 text-blue-600" />
              Class Vocab Marathon (Student-Paced)
            </button>
          </div>
        </div>

        {/* Solo Practice Options */}
        <div className="text-left">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
            Solo Practice Options
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!hasAnyEntries}
              onClick={() => startVocabSoloMode(vocabList, 'flashcards', config)}
              className="p-3.5 rounded-xl border-2 border-teal-200 bg-teal-50/60 hover:bg-teal-100/70 hover:border-teal-400 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2 font-extrabold text-teal-900 text-sm mb-0.5">
                <Layers className="w-4 h-4 text-teal-600" />
                Flashcards
              </div>
              <div className="text-xs text-teal-700">Flip cards, hear audio, and cycle terms until mastered.</div>
            </button>

            <button
              type="button"
              disabled={!hasEnoughForMc}
              onClick={() => startVocabSoloMode(vocabList, 'match', config)}
              className="p-3.5 rounded-xl border-2 border-indigo-200 bg-indigo-50/60 hover:bg-indigo-100/70 hover:border-indigo-400 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2 font-extrabold text-indigo-900 text-sm mb-0.5">
                <Grid2X2 className="w-4 h-4 text-indigo-600" />
                Match Game
              </div>
              <div className="text-xs text-indigo-700">Beat the clock pairing terms with definitions or translations.</div>
            </button>

            <button
              type="button"
              disabled={!hasEnoughForMc}
              onClick={() => startVocabPracticeQuiz(vocabList, config)}
              className="p-3.5 rounded-xl border-2 border-rose-200 bg-rose-50/60 hover:bg-rose-100/70 hover:border-rose-400 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2 font-extrabold text-rose-900 text-sm mb-0.5">
                <CheckCircle2 className="w-4 h-4 text-rose-600" />
                Mastery Quiz
              </div>
              <div className="text-xs text-rose-700">Multiple-choice rounds repeating missed words to 100%.</div>
            </button>

            <button
              type="button"
              disabled={!hasAnyEntries}
              onClick={() => startVocabSoloMode(vocabList, 'write', config)}
              className="p-3.5 rounded-xl border-2 border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 hover:border-amber-400 text-left transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <div className="flex items-center gap-2 font-extrabold text-amber-900 text-sm mb-0.5">
                <Keyboard className="w-4 h-4 text-amber-600" />
                Type &amp; Recall
              </div>
              <div className="text-xs text-amber-700">Read the definition &amp; type the matching term with hints.</div>
            </button>
          </div>
        </div>
      </div>

      <SchoolFooter status={pocketbaseStatus} />

      <VocabPreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        vocabList={vocabList}
        canEdit={canEdit}
        onEditList={onEditVocab}
      />

      <VocabAudioGenModal
        isOpen={isAudioGenOpen}
        onClose={() => setIsAudioGenOpen(false)}
        vocabTitle={vocabList.title}
        language={vocabList.language || 'English'}
        entries={entries}
        onApplyEntries={handleApplyAudioEntries}
        saving={savingAudio}
      />
    </div>
  );
}
