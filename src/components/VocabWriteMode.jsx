import { useState, useEffect, useRef } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Lightbulb, CheckCircle2, XCircle, RotateCcw, ArrowRight, Trophy, Volume2 } from 'lucide-react';
import { shuffleArray } from '../utils/shuffle';
import { ConfettiBurst } from './ConfettiBurst';
import { playHint, playCorrect, playWrong, playRoundComplete, playVictory } from '../utils/soundEffects';

function normalizeAnswer(str) {
  return String(str || '')
    .trim()
    .toLowerCase()
    .replace(/[.,!?;:'"()（）]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function VocabWriteMode({
  entries = [],
  showTranslationHint = true,
  tts = null,
  onRestart,
  onSwitchMode
}) {
  const [queue, setQueue] = useState(() => entries);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [failedQueue, setFailedQueue] = useState([]);
  const [failedOnceIds, setFailedOnceIds] = useState(() => new Set());
  const [masteredIds, setMasteredIds] = useState(() => new Set());
  const [firstTryCount, setFirstTryCount] = useState(0);
  const [round, setRound] = useState(1);

  const [typedAnswer, setTypedAnswer] = useState('');
  const [revealedCount, setRevealedCount] = useState(0);
  const [feedback, setFeedback] = useState(null); // { correct: boolean, expected: string }
  const [completed, setCompleted] = useState(false);
  const [streak, setStreak] = useState(0);

  const inputRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    setQueue(entries);
    setCurrentIdx(0);
    setFailedQueue([]);
    setFailedOnceIds(new Set());
    setMasteredIds(new Set());
    setFirstTryCount(0);
    setRound(1);
    setTypedAnswer('');
    setRevealedCount(0);
    setFeedback(null);
    setCompleted(false);
    setStreak(0);
  }, [entries]);

  const currentItem = queue[currentIdx] || null;
  const totalCount = entries.length;

  useEffect(() => {
    if (!feedback && !completed && inputRef.current) {
      inputRef.current.focus();
    }
  }, [feedback, completed, currentIdx, round]);

  useEffect(() => {
    if (!tts) return;
    if (queue[currentIdx]?.audioUrl) tts.preload(queue[currentIdx].audioUrl);
    if (queue[currentIdx + 1]?.audioUrl) tts.preload(queue[currentIdx + 1].audioUrl);
  }, [tts, queue, currentIdx]);

  useEffect(() => {
    return () => {
      if (tts) tts.stop();
    };
  }, [tts]);

  const handleAudioHint = () => {
    if (!currentItem || !tts) return;
    tts.speak({
      text: currentItem.term,
      audioUrl: currentItem.audioUrl,
      id: currentItem.id
    });
    if (inputRef.current) inputRef.current.focus();
  };

  const handleHint = () => {
    if (!currentItem || feedback) return;
    playHint();
    const term = currentItem.term;
    const nextReveal = Math.min(term.length, revealedCount + 1);
    setRevealedCount(nextReveal);
    setTypedAnswer(term.slice(0, nextReveal));
    if (inputRef.current) inputRef.current.focus();
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!currentItem || feedback) return;

    const isCorrect = normalizeAnswer(typedAnswer) === normalizeAnswer(currentItem.term);

    if (isCorrect) {
      const nextStreak = streak + 1;
      setStreak(nextStreak);
      playCorrect(nextStreak);
      if (!failedOnceIds.has(currentItem.id)) {
        setFirstTryCount(c => c + 1);
      }
      setMasteredIds(prev => {
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });
    } else {
      setStreak(0);
      playWrong();
      setFailedOnceIds(prev => {
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });
      setFailedQueue(prev => [...prev, currentItem]);
    }

    setFeedback({ correct: isCorrect, expected: currentItem.term });
    if (tts?.autoSpeak) {
      tts.speak({
        text: currentItem.term,
        audioUrl: currentItem.audioUrl,
        id: currentItem.id
      });
    }
  };

  const handleOverrideCorrect = () => {
    if (!currentItem || !feedback || feedback.correct) return;
    setStreak(1);
    playCorrect(1);
    setFailedQueue(prev => prev.filter(item => item.id !== currentItem.id));
    setMasteredIds(prev => {
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    setFeedback({ correct: true, expected: currentItem.term });
  };

  const handleNext = () => {
    if (tts) tts.stop();
    setTypedAnswer('');
    setRevealedCount(0);
    setFeedback(null);

    const nextIdx = currentIdx + 1;
    if (nextIdx < queue.length) {
      setCurrentIdx(nextIdx);
      return;
    }

    if (failedQueue.length > 0) {
      playRoundComplete();
      setQueue(shuffleArray(failedQueue));
      setFailedQueue([]);
      setCurrentIdx(0);
      setRound(r => r + 1);
    } else {
      playVictory();
      setCompleted(true);
    }
  };

  if (completed) {
    const firstTryPct = totalCount > 0 ? Math.round((firstTryCount / totalCount) * 100) : 100;
    return (
      <div className="panel animate-pop-in text-center max-w-[560px]">
        <ConfettiBurst />
        <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto mb-4">
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className="mb-2">Recall Complete!</h2>
        <p className="text-slate-600 text-sm mb-6">
          You recalled all <strong>{totalCount}</strong> {totalCount === 1 ? 'term' : 'terms'} across {round} {round === 1 ? 'round' : 'rounds'}.
        </p>

        <div className="grid grid-cols-2 gap-3 mb-6">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">First-Try Accuracy</div>
            <div className="text-xl font-extrabold text-emerald-600">{firstTryPct}%</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Total Mastered</div>
            <div className="text-xl font-extrabold text-teal-700">{masteredIds.size} / {totalCount}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 justify-center">
          <button
            type="button"
            onClick={onRestart}
            className="btn btn-primary inline-flex items-center justify-center gap-2 w-auto min-w-[160px]"
          >
            <RotateCcw className="w-4 h-4" />
            Practice Again
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('flashcards')}
            className="btn btn-secondary w-auto min-w-[160px]"
          >
            Back to Flashcards
          </button>
        </div>
      </div>
    );
  }

  if (!currentItem) return null;

  const progressPct = totalCount > 0 ? Math.round((masteredIds.size / totalCount) * 100) : 0;
  const termChars = currentItem.term.split('');

  return (
    <div className="w-full max-w-xl mx-auto">
      <div className="mb-4 flex items-center justify-between text-xs font-bold text-slate-600">
        <span>Round {round} • Item {currentIdx + 1} of {queue.length}</span>
        <div className="flex items-center gap-2.5">
          {streak >= 2 && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-700">
              🔥 {streak}x
            </span>
          )}
          <span className="text-amber-700">Mastered {masteredIds.size} / {totalCount}</span>
        </div>
      </div>
      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-amber-500 transition-all duration-300 rounded-full"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="panel text-left max-w-full">
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400 block mb-2">
          Type the matching term
        </span>
        <h3 className="text-xl font-extrabold text-slate-900 mb-3 leading-snug">
          {currentItem.definition}
        </h3>
        {showTranslationHint && currentItem.translation && (
          <div className="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-xs font-bold border border-indigo-200 mb-4">
            🌐 {currentItem.translation}
          </div>
        )}

        {revealedCount > 0 && !feedback && (
          <div className="mb-4 p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 mr-1">
              Hint:
            </span>
            {termChars.map((ch, idx) => {
              if (ch === ' ') {
                return <span key={idx} className="w-2.5" aria-hidden="true" />;
              }
              const isRevealed = idx < revealedCount;
              return (
                <motion.span
                  key={`${currentItem.id}-${idx}-${isRevealed}`}
                  initial={isRevealed && !prefersReducedMotion ? { scale: 0.7, opacity: 0 } : false}
                  animate={{ scale: 1, opacity: 1 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                  className={`inline-flex items-center justify-center min-w-[26px] h-7 px-1.5 rounded-lg font-mono text-sm font-extrabold border ${
                    isRevealed
                      ? 'bg-white border-amber-300 text-amber-900 shadow-2xs'
                      : 'bg-amber-100/60 border-amber-200/80 text-amber-400'
                  }`}
                >
                  {isRevealed ? ch : '_'}
                </motion.span>
              );
            })}
          </div>
        )}

        {!feedback ? (
          <form onSubmit={handleSubmit} className="space-y-3 mt-2">
            <input
              ref={inputRef}
              type="text"
              className="form-input text-base font-semibold"
              placeholder="Type your answer..."
              value={typedAnswer}
              onChange={(e) => setTypedAnswer(e.target.value)}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck="false"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleHint}
                disabled={revealedCount >= currentItem.term.length}
                className="btn btn-secondary inline-flex items-center justify-center gap-1.5 flex-1 min-w-[110px]"
              >
                <Lightbulb className="w-4 h-4 text-amber-500" />
                Letter Hint
              </button>
              {tts && (
                <button
                  type="button"
                  onClick={handleAudioHint}
                  className={`btn btn-secondary inline-flex items-center justify-center gap-1.5 flex-1 min-w-[110px] ${
                    tts.isSpeaking && tts.speakingId === currentItem.id ? 'border-teal-400 bg-teal-50 text-teal-800' : ''
                  }`}
                >
                  <Volume2 className="w-4 h-4 text-teal-600" />
                  Hear Term
                </button>
              )}
              <button
                type="submit"
                disabled={!typedAnswer.trim()}
                className="btn btn-primary flex-[2] min-w-[130px]"
              >
                Check Answer
              </button>
            </div>
          </form>
        ) : (
          <motion.div
            key={`fb-${currentIdx}-${feedback.correct}`}
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : feedback.correct
                  ? { opacity: 0, scale: 0.96 }
                  : { x: 0 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : feedback.correct
                  ? { opacity: 1, scale: 1 }
                  : { x: [0, -7, 7, -5, 5, 0] }
            }
            transition={{ duration: feedback.correct ? 0.22 : 0.35 }}
            className="space-y-4 mt-2"
          >
            <div
              className={`p-4 rounded-xl border-2 flex items-start gap-3 ${
                feedback.correct
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 ring-2 ring-emerald-200/70'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {feedback.correct ? (
                <motion.span
                  initial={prefersReducedMotion ? false : { scale: 0.5, rotate: -15 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 18 }}
                  className="shrink-0 mt-0.5"
                >
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                </motion.span>
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="text-sm flex-1 min-w-0">
                <div className="font-extrabold flex flex-wrap items-center justify-between gap-2">
                  <span>{feedback.correct ? 'Correct!' : 'Not quite — we will review this one again.'}</span>
                  {tts && (
                    <span className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => tts.speak({ text: currentItem.term, audioUrl: currentItem.audioUrl, id: currentItem.id })}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-white/90 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                        title="Pronounce term"
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                        Speak
                      </button>
                      <button
                        type="button"
                        onClick={() => tts.speak({ text: currentItem.term, audioUrl: currentItem.audioUrl, id: currentItem.id, rate: 0.75 })}
                        className="px-2 py-1 rounded-full text-[11px] font-bold bg-white/90 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                        title="Hear slowly (0.75x)"
                      >
                        0.75x
                      </button>
                    </span>
                  )}
                </div>
                {!feedback.correct && (
                  <div className="mt-1 space-y-0.5">
                    <div>
                      Your answer: <span className="font-mono line-through opacity-80">{typedAnswer || '—'}</span>
                    </div>
                    <div>
                      Correct term: <strong className="font-mono text-emerald-800">{feedback.expected}</strong>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {!feedback.correct && (
                <button
                  type="button"
                  onClick={handleOverrideCorrect}
                  className="btn btn-secondary text-xs flex-1"
                >
                  Override: I was right
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="btn btn-primary inline-flex items-center justify-center gap-2 flex-[2]"
                autoFocus
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
