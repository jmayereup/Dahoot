import { useState, useEffect, useCallback } from 'react';
import { Volume2, RotateCcw, Check, X, Sparkles } from 'lucide-react';
import { shuffleArray } from '../utils/shuffle';

export function VocabFlashcards({
  entries = [],
  language = 'English',
  direction = 'def_to_term',
  showTranslationHint = true,
  onRestart,
  onSwitchMode
}) {
  const [deck, setDeck] = useState(() => entries);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [stillLearning, setStillLearning] = useState([]);
  const [masteredIds, setMasteredIds] = useState(() => new Set());
  const [round, setRound] = useState(1);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    setDeck(entries);
    setCurrentIdx(0);
    setFlipped(false);
    setStillLearning([]);
    setMasteredIds(new Set());
    setRound(1);
    setCompleted(false);
  }, [entries]);

  const currentCard = deck[currentIdx] || null;
  const totalCount = entries.length;
  const hasSpeech = typeof window !== 'undefined' && 'speechSynthesis' in window;

  const speakTerm = useCallback((text, e) => {
    if (e) e.stopPropagation();
    if (!hasSpeech || !text) return;
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      const langMap = {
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
      if (langMap[language]) utter.lang = langMap[language];
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors on restricted browsers
    }
  }, [hasSpeech, language]);

  const advanceDeck = useCallback((nextStillLearning) => {
    setFlipped(false);
    const nextIdx = currentIdx + 1;
    if (nextIdx < deck.length) {
      setCurrentIdx(nextIdx);
      return;
    }
    if (nextStillLearning.length > 0) {
      setDeck(shuffleArray(nextStillLearning));
      setStillLearning([]);
      setCurrentIdx(0);
      setRound(r => r + 1);
    } else {
      setCompleted(true);
    }
  }, [currentIdx, deck.length]);

  const handleGotIt = useCallback(() => {
    if (!currentCard) return;
    setMasteredIds(prev => {
      const next = new Set(prev);
      next.add(currentCard.id);
      return next;
    });
    advanceDeck(stillLearning);
  }, [currentCard, stillLearning, advanceDeck]);

  const handleStillLearning = useCallback(() => {
    if (!currentCard) return;
    const nextList = [...stillLearning, currentCard];
    setStillLearning(nextList);
    advanceDeck(nextList);
  }, [currentCard, stillLearning, advanceDeck]);

  useEffect(() => {
    if (completed || !currentCard) return;
    const onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setFlipped(f => !f);
      } else if (flipped && (e.key === 'ArrowRight' || e.key === '1')) {
        handleGotIt();
      } else if (flipped && (e.key === 'ArrowLeft' || e.key === '2')) {
        handleStillLearning();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [completed, currentCard, flipped, handleGotIt, handleStillLearning]);

  if (completed) {
    return (
      <div className="panel animate-pop-in text-center" style={{ maxWidth: 560 }}>
        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto mb-4">
          <Sparkles className="w-8 h-8" />
        </div>
        <h2 className="mb-2">Flashcards Mastered!</h2>
        <p className="text-slate-600 text-sm mb-6">
          You mastered all <strong>{totalCount}</strong> {totalCount === 1 ? 'term' : 'terms'} in {round} {round === 1 ? 'round' : 'rounds'}.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <button
            type="button"
            onClick={onRestart}
            className="btn btn-primary inline-flex items-center justify-center gap-2"
            style={{ width: 'auto', minWidth: 160 }}
          >
            <RotateCcw className="w-4 h-4" />
            Study Again
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('match')}
            className="btn btn-secondary"
            style={{ width: 'auto', minWidth: 160 }}
          >
            Try Match Game →
          </button>
        </div>
      </div>
    );
  }

  if (!currentCard) return null;

  const isDefFirst = direction === 'def_to_term' || direction === 'trans_to_term';
  const frontPrimary = isDefFirst
    ? (direction === 'trans_to_term' && currentCard.translation ? currentCard.translation : currentCard.definition)
    : currentCard.term;
  const frontSub = isDefFirst && direction === 'def_to_term' && showTranslationHint && currentCard.translation
    ? currentCard.translation
    : '';
  const backPrimary = isDefFirst ? currentCard.term : currentCard.definition;
  const backSecondary = isDefFirst
    ? (direction === 'trans_to_term' ? currentCard.definition : (currentCard.translation || ''))
    : (currentCard.translation || '');

  const progressPct = totalCount > 0 ? Math.round((masteredIds.size / totalCount) * 100) : 0;

  return (
    <div className="w-full max-w-xl mx-auto">
      <div className="mb-4 flex items-center justify-between text-xs font-bold text-slate-600">
        <span>Round {round} • Card {currentIdx + 1} of {deck.length}</span>
        <span className="text-teal-700">Mastered {masteredIds.size} / {totalCount}</span>
      </div>
      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-teal-500 transition-all duration-300 rounded-full"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div
        onClick={() => setFlipped(f => !f)}
        className={`relative min-h-[260px] p-8 rounded-3xl border-2 shadow-lg cursor-pointer select-none flex flex-col items-center justify-center text-center transition-all ${
          flipped
            ? 'bg-teal-50/70 border-teal-400'
            : 'bg-white border-slate-200 hover:border-teal-300'
        }`}
      >
        <span className="absolute top-4 left-5 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
          {flipped ? (isDefFirst ? 'Term' : 'Definition') : (isDefFirst ? 'Definition' : 'Term')}
        </span>

        {hasSpeech && (
          <button
            type="button"
            onClick={(e) => speakTerm(currentCard.term, e)}
            className="absolute top-3.5 right-4 p-2 rounded-full bg-slate-100 hover:bg-teal-100 text-slate-600 hover:text-teal-700 transition-colors cursor-pointer"
            title="Pronounce term"
          >
            <Volume2 className="w-4 h-4" />
          </button>
        )}

        {!flipped ? (
          <div className="space-y-3">
            <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-snug">
              {frontPrimary}
            </div>
            {frontSub && (
              <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-sm font-semibold border border-indigo-200">
                {frontSub}
              </div>
            )}
            <div className="text-xs text-slate-400 pt-4">Click card or press Space to flip</div>
          </div>
        ) : (
          <div className="space-y-3 animate-fade-in">
            <div className="text-2xl sm:text-3xl font-extrabold text-teal-900 leading-snug">
              {backPrimary}
            </div>
            {backSecondary && (
              <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-sm font-semibold border border-indigo-200">
                {backSecondary}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-6 grid grid-cols-2 gap-3">
        {!flipped ? (
          <button
            type="button"
            onClick={() => setFlipped(true)}
            className="col-span-2 btn btn-primary"
          >
            Show Answer (Space)
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={handleStillLearning}
              className="py-3 px-4 rounded-xl font-bold text-sm border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-800 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
              Still Learning
            </button>
            <button
              type="button"
              onClick={handleGotIt}
              className="py-3 px-4 rounded-xl font-bold text-sm border-2 border-emerald-400 bg-emerald-500 hover:bg-emerald-600 text-white inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Got It!
            </button>
          </>
        )}
      </div>
    </div>
  );
}
