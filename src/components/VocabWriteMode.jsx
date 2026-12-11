import { useState, useEffect, useRef } from 'react';
import { Lightbulb, CheckCircle2, XCircle, RotateCcw, ArrowRight, Trophy } from 'lucide-react';
import { shuffleArray } from '../utils/shuffle';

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

  const inputRef = useRef(null);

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
  }, [entries]);

  const currentItem = queue[currentIdx] || null;
  const totalCount = entries.length;

  useEffect(() => {
    if (!feedback && !completed && inputRef.current) {
      inputRef.current.focus();
    }
  }, [feedback, completed, currentIdx, round]);

  const handleHint = () => {
    if (!currentItem || feedback) return;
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
      if (!failedOnceIds.has(currentItem.id)) {
        setFirstTryCount(c => c + 1);
      }
      setMasteredIds(prev => {
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });
    } else {
      setFailedOnceIds(prev => {
        const next = new Set(prev);
        next.add(currentItem.id);
        return next;
      });
      setFailedQueue(prev => [...prev, currentItem]);
    }

    setFeedback({ correct: isCorrect, expected: currentItem.term });
  };

  const handleOverrideCorrect = () => {
    if (!currentItem || !feedback || feedback.correct) return;
    setFailedQueue(prev => prev.filter(item => item.id !== currentItem.id));
    setMasteredIds(prev => {
      const next = new Set(prev);
      next.add(currentItem.id);
      return next;
    });
    setFeedback({ correct: true, expected: currentItem.term });
  };

  const handleNext = () => {
    setTypedAnswer('');
    setRevealedCount(0);
    setFeedback(null);

    const nextIdx = currentIdx + 1;
    if (nextIdx < queue.length) {
      setCurrentIdx(nextIdx);
      return;
    }

    if (failedQueue.length > 0) {
      setQueue(shuffleArray(failedQueue));
      setFailedQueue([]);
      setCurrentIdx(0);
      setRound(r => r + 1);
    } else {
      setCompleted(true);
    }
  };

  if (completed) {
    const firstTryPct = totalCount > 0 ? Math.round((firstTryCount / totalCount) * 100) : 100;
    return (
      <div className="panel animate-pop-in text-center" style={{ maxWidth: 560 }}>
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
            className="btn btn-primary inline-flex items-center justify-center gap-2"
            style={{ width: 'auto', minWidth: 160 }}
          >
            <RotateCcw className="w-4 h-4" />
            Practice Again
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('flashcards')}
            className="btn btn-secondary"
            style={{ width: 'auto', minWidth: 160 }}
          >
            Back to Flashcards
          </button>
        </div>
      </div>
    );
  }

  if (!currentItem) return null;

  const progressPct = totalCount > 0 ? Math.round((masteredIds.size / totalCount) * 100) : 0;
  const letterHintMask = currentItem.term
    .split('')
    .map((ch, idx) => (ch === ' ' ? '  ' : idx < revealedCount ? ch : '_'))
    .join(' ');

  return (
    <div className="w-full max-w-xl mx-auto">
      <div className="mb-4 flex items-center justify-between text-xs font-bold text-slate-600">
        <span>Round {round} • Item {currentIdx + 1} of {queue.length}</span>
        <span className="text-amber-700">Mastered {masteredIds.size} / {totalCount}</span>
      </div>
      <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden mb-6">
        <div
          className="h-full bg-amber-500 transition-all duration-300 rounded-full"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="panel text-left" style={{ maxWidth: '100%' }}>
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
          <div className="mb-4 p-2.5 rounded-xl bg-amber-50 border border-amber-200 font-mono text-sm font-bold text-amber-900 tracking-wider">
            Hint: {letterHintMask}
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
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleHint}
                disabled={revealedCount >= currentItem.term.length}
                className="btn btn-secondary inline-flex items-center justify-center gap-1.5"
                style={{ flex: 1 }}
              >
                <Lightbulb className="w-4 h-4 text-amber-500" />
                Letter Hint
              </button>
              <button
                type="submit"
                disabled={!typedAnswer.trim()}
                className="btn btn-primary"
                style={{ flex: 2 }}
              >
                Check Answer
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-4 mt-2 animate-fade-in">
            <div
              className={`p-4 rounded-xl border-2 flex items-start gap-3 ${
                feedback.correct
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
                  : 'bg-rose-50 border-rose-300 text-rose-900'
              }`}
            >
              {feedback.correct ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="text-sm">
                <div className="font-extrabold">
                  {feedback.correct ? 'Correct!' : 'Not quite — we will review this one again.'}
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
                  className="btn btn-secondary text-xs"
                  style={{ flex: 1 }}
                >
                  Override: I was right
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                className="btn btn-primary inline-flex items-center justify-center gap-2"
                style={{ flex: 2 }}
                autoFocus
              >
                Continue
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
