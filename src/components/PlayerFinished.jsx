import React, { useState, useEffect, useMemo } from 'react';
import { pb } from '../pb';
import { isStoredAnswerCorrect } from '../utils/questionSchema';
import { QuestionResponseBreakdown } from './QuestionResponseBreakdown';

export function PlayerFinished({
  playerRecord,
  playerRoom,
  playerQuestions = [],
  onReturnHome,
  exitGame
}) {
  const [rankInfo, setRankInfo] = useState(null);
  const [showMissed, setShowMissed] = useState(false);

  useEffect(() => {
    if (!playerRoom?.id || !playerRecord?.id) return;
    let isMounted = true;

    pb.collection('dahoot_players')
      .getFullList({
        filter: pb.filter('room_id = {:roomId}', { roomId: playerRoom.id }),
        sort: '-score'
      })
      .then((list) => {
        if (!isMounted) return;
        list.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id);
        });
        const idx = list.findIndex((p) => p.id === playerRecord.id);
        if (idx !== -1) {
          setRankInfo({ rank: idx + 1, total: list.length });
        }
      })
      .catch(() => {
        // Non-fatal: rank falls back cleanly if room was already closed
      });

    return () => {
      isMounted = false;
    };
  }, [playerRoom?.id, playerRecord?.id]);

  const summary = useMemo(() => {
    const answers = playerRecord?.answers || {};
    const gradedQuestions = playerQuestions.filter((q) => q.type !== 'DISCUSSION');
    let correctCount = 0;
    let currentStreak = 0;
    let bestStreak = 0;
    const missedQuestions = [];

    gradedQuestions.forEach((q) => {
      const stored = answers[q.id];
      if (isStoredAnswerCorrect(stored)) {
        correctCount++;
        currentStreak++;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
      } else {
        currentStreak = 0;
        missedQuestions.push(q);
      }
    });

    const totalGraded = gradedQuestions.length;
    const accuracy = totalGraded > 0 ? Math.round((correctCount / totalGraded) * 100) : 100;

    return {
      totalGraded,
      correctCount,
      accuracy,
      bestStreak,
      missedQuestions
    };
  }, [playerQuestions, playerRecord?.answers]);

  const handleReturnHome = () => {
    if (onReturnHome) {
      onReturnHome();
    } else if (exitGame) {
      exitGame();
    }
  };

  const rankEmoji =
    rankInfo?.rank === 1 ? '🥇' : rankInfo?.rank === 2 ? '🥈' : rankInfo?.rank === 3 ? '🥉' : '🏁';

  return (
    <div className="text-center">
      <div className="text-5xl mb-2">{rankEmoji}</div>
      <h2 className="text-2xl font-extrabold text-slate-800 mb-1">Game Finished!</h2>
      {rankInfo ? (
        <p className="text-sm font-bold text-rose-500 mb-3">
          You placed #{rankInfo.rank} of {rankInfo.total}
        </p>
      ) : (
        <p className="text-sm text-slate-500 mb-3">Check the host screen for final podium standings.</p>
      )}

      {/* Personal Stats Summary */}
      <div className="grid grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200/80 rounded-2xl p-3.5 mb-4">
        <div className="bg-white rounded-xl p-2.5 border border-slate-100 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Score</div>
          <div className="text-lg font-black text-rose-500 tabular-nums">{playerRecord?.score || 0}</div>
        </div>
        <div className="bg-white rounded-xl p-2.5 border border-slate-100 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Accuracy</div>
          <div className="text-lg font-black text-emerald-600 tabular-nums">
            {summary.totalGraded > 0 ? `${summary.accuracy}%` : '—'}
          </div>
          {summary.totalGraded > 0 && (
            <div className="text-[10px] font-semibold text-slate-400">
              {summary.correctCount}/{summary.totalGraded}
            </div>
          )}
        </div>
        <div className="bg-white rounded-xl p-2.5 border border-slate-100 shadow-2xs">
          <div className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Best Streak</div>
          <div className="text-lg font-black text-amber-500 tabular-nums">
            🔥 {summary.bestStreak}
          </div>
        </div>
      </div>

      {/* Collapsible Missed Questions Review */}
      {summary.missedQuestions.length > 0 && (
        <div className="mb-4 text-left">
          <button
            type="button"
            onClick={() => setShowMissed((prev) => !prev)}
            className="w-full flex items-center justify-between px-4 py-2.5 rounded-xl bg-rose-50/70 hover:bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-bold transition-colors cursor-pointer"
          >
            <span>📝 Review Missed Questions ({summary.missedQuestions.length})</span>
            <span>{showMissed ? 'Hide ▲' : 'Show ▼'}</span>
          </button>

          {showMissed && (
            <div className="mt-2 space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {summary.missedQuestions.map((q, idx) => (
                <div key={q.id} className="bg-white border border-slate-200 rounded-xl p-3 shadow-2xs">
                  <div className="text-xs font-bold text-slate-800 mb-1">
                    {idx + 1}. {q.text}
                  </div>
                  <QuestionResponseBreakdown
                    question={q}
                    players={[playerRecord]}
                    roomCode={playerRoom?.code || ''}
                    compact
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <button className="btn btn-primary w-full" onClick={handleReturnHome}>
        Back to Home Screen
      </button>
    </div>
  );
}
