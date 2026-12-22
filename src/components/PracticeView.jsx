import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { QuestionInteraction } from './QuestionInteraction';
import { ConfirmModal } from './ConfirmModal';
import { GameMusicController } from './GameMusicController';
import { SfxToggleButton } from './SfxToggleButton';
import { ConfettiBurst } from './ConfettiBurst';
import { VocabTtsControls, WebViewTtsBanner } from './VocabTtsControls';
import { useVocabTts } from '../hooks/useVocabTts';
import { playCorrect, playWrong, playRoundComplete, playVictory } from '../utils/soundEffects';

export function PracticeView({
  practiceState,
  selectedGame,
  nickname,
  questionsQueue,
  currentQuestionIdx,
  failedQuestions,
  masteredCount,
  totalCount,
  roundNumber,
  score,
  playerSelectedIdx,
  playerFeedback,
  error: _error,
  firstTryCorrectCount,
  streak = 0,
  bestStreak = 0,
  startPractice,
  submitAnswer,
  nextQuestion,
  startNextRound,
  exitPractice
}) {
  const activeQuestion = questionsQueue[currentQuestionIdx];
  const isVocabPractice = Boolean(selectedGame?.isVocab);
  const tts = useVocabTts({
    language: selectedGame?.language || 'English',
    defaultAutoSpeak: true
  });
  const allHaveMp3 = isVocabPractice && questionsQueue.length > 0 && questionsQueue.every(q => Boolean(q?.vocabMeta?.audioUrl));

  const [localNickname, setLocalNickname] = useState(nickname || 'Student');
  const [showQuitConfirm, setShowQuitConfirm] = useState(false);
  const [displayScore, setDisplayScore] = useState(score);
  const [shimmerKey, setShimmerKey] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  const lastSoundKeyRef = useRef('');
  const prevMasteredRef = useRef(masteredCount);
  const displayScoreRef = useRef(score);

  useEffect(() => {
    const key = `${practiceState}:${roundNumber}:${currentQuestionIdx}`;
    if (lastSoundKeyRef.current === key) return;
    lastSoundKeyRef.current = key;

    if (practiceState === 'FEEDBACK' && playerFeedback) {
      if (playerFeedback.correct) {
        playCorrect(streak || 1);
      } else {
        playWrong();
      }
    } else if (practiceState === 'ROUND_COMPLETE') {
      playRoundComplete();
    } else if (practiceState === 'FINISHED') {
      playVictory();
    }
  }, [practiceState, roundNumber, currentQuestionIdx, playerFeedback, streak]);

  // Smoothly tween displayed header score toward actual score
  useEffect(() => {
    if (prefersReducedMotion || score === displayScoreRef.current) {
      displayScoreRef.current = score;
      setDisplayScore(score);
      return;
    }

    const startVal = displayScoreRef.current;
    const diff = score - startVal;
    const duration = 420;
    const startTime = performance.now();
    let rafId = null;

    const tick = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.round(startVal + diff * eased);
      displayScoreRef.current = nextVal;
      setDisplayScore(nextVal);
      if (t < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [score, prefersReducedMotion]);

  // Trigger mastery bar shimmer when masteredCount grows
  useEffect(() => {
    if (masteredCount > prevMasteredRef.current) {
      setShimmerKey((k) => k + 1);
    }
    prevMasteredRef.current = masteredCount;
  }, [masteredCount]);

  // Preload current and next vocab MP3s
  useEffect(() => {
    if (!isVocabPractice) return;
    if (questionsQueue[currentQuestionIdx]?.vocabMeta?.audioUrl) {
      tts.preload(questionsQueue[currentQuestionIdx].vocabMeta.audioUrl);
    }
    if (questionsQueue[currentQuestionIdx + 1]?.vocabMeta?.audioUrl) {
      tts.preload(questionsQueue[currentQuestionIdx + 1].vocabMeta.audioUrl);
    }
  }, [isVocabPractice, questionsQueue, currentQuestionIdx, tts]);

  const speakVocabQuestionIfPrompted = (question) => {
    if (!isVocabPractice || !tts.autoSpeak || !question?.vocabMeta) return;
    const dir = question.vocabMeta.direction;
    if (dir === 'term_to_def' || dir === 'term_to_trans') {
      tts.speak({
        text: question.vocabMeta.term,
        audioUrl: question.vocabMeta.audioUrl,
        id: question.id
      });
    }
  };

  const handleStartPractice = (name) => {
    startPractice(name);
    speakVocabQuestionIfPrompted(questionsQueue[0]);
  };

  const handleSubmitAnswer = (ans) => {
    submitAnswer(ans);
    if (isVocabPractice && tts.autoSpeak && activeQuestion?.vocabMeta) {
      tts.speak({
        text: activeQuestion.vocabMeta.term,
        audioUrl: activeQuestion.vocabMeta.audioUrl,
        id: activeQuestion.id
      });
    }
  };

  const handleNextQuestion = () => {
    tts.stop();
    const nextQ = questionsQueue[currentQuestionIdx + 1];
    nextQuestion();
    if (nextQ) {
      speakVocabQuestionIfPrompted(nextQ);
    }
  };

  const handleStartNextRound = () => {
    tts.stop();
    const firstRetry = failedQuestions[0];
    startNextRound();
    if (firstRetry) {
      speakVocabQuestionIfPrompted(firstRetry);
    }
  };

  const handleExitPractice = () => {
    tts.stop();
    exitPractice();
  };

  // Allow pressing Enter on FEEDBACK to advance
  useEffect(() => {
    if (practiceState !== 'FEEDBACK' || showQuitConfirm) return;
    const onKeyDown = (e) => {
      if (e.key !== 'Enter') return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') return;
      e.preventDefault();
      handleNextQuestion();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (practiceState === 'INTRO') {
    return (
      <div className="app-container">
        <GameMusicController gameStatus="QUESTION" startPaused={true} />
        <div className="panel max-w-[520px]">
          <span className="text-4xl block mb-2">🎯</span>
          <h2 className="text-3xl mb-2">Solo Practice Mode</h2>
          <h3 className="text-xl text-[var(--accent-light)] font-bold mb-4">
            {selectedGame?.title}
          </h3>

          {selectedGame?.description && (
            <p className="text-[var(--text-secondary)] text-sm mb-6 leading-relaxed">
              {selectedGame.description}
            </p>
          )}

          <div className="bg-slate-500/5 border border-slate-500/10 rounded-2xl p-4 text-left mb-6 flex flex-col gap-2">
            <span className="text-xs font-bold text-[var(--text-secondary)] uppercase tracking-wider">
              Mastery Guidelines:
            </span>
            <div className="text-sm text-slate-600 flex flex-col gap-1.5">
              <div>⏱️ <strong>Self-Paced</strong>: No timer. Take all the time you need.</div>
              <div>🔄 <strong>Wrong Repeats</strong>: If you get a question wrong, it goes to the back of the deck.</div>
              <div>🏆 <strong>Mastery</strong>: You finish only when you get all questions correct!</div>
            </div>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); handleStartPractice(localNickname); }}>
            <div className="form-group">
              <label className="form-label">Enter your Nickname</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Einstein"
                maxLength={15}
                value={localNickname}
                onChange={(e) => setLocalNickname(e.target.value)}
                autoFocus
                required
              />
            </div>

            <div className="flex gap-3 mt-6">
              <button
                type="button"
                className="btn btn-secondary flex-1"
                onClick={handleExitPractice}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="btn btn-primary animate-pulse-glow flex-[2]"
              >
                Start Practice
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  const masteryPercentage = totalCount > 0 ? Math.round((masteredCount / totalCount) * 100) : 0;
  const accuracyPct = totalCount > 0 ? Math.round((firstTryCorrectCount / totalCount) * 100) : 100;

  const panelKey =
    practiceState === 'QUESTION'
      ? `q-${roundNumber}-${currentQuestionIdx}`
      : practiceState === 'FEEDBACK'
        ? `fb-${roundNumber}-${currentQuestionIdx}`
        : practiceState;

  return (
    <div className="app-container">
      <GameMusicController gameStatus={practiceState === 'FINISHED' ? 'FINISHED' : 'QUESTION'} startPaused={true} />

      <div className="w-full max-w-[720px] flex flex-col gap-2 px-3 pb-4 text-[var(--text-secondary)]">
        <div className="flex flex-wrap justify-between items-center gap-2 text-sm">
          <span>👤 <strong>{nickname}</strong> (Practice Mode)</span>

          <div className="flex items-center gap-2.5">
            <AnimatePresence mode="popLayout">
              {streak >= 2 && (
                <motion.span
                  key={`streak-${streak}`}
                  initial={prefersReducedMotion ? { opacity: 0 } : { scale: 0.7, opacity: 0 }}
                  animate={prefersReducedMotion ? { opacity: 1 } : { scale: 1, opacity: 1 }}
                  exit={{ opacity: 0, scale: 0.8 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 20 }}
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-extrabold border ${
                    streak >= 3
                      ? 'bg-amber-50 border-amber-300 text-amber-700 shadow-sm shadow-amber-200/70'
                      : 'bg-orange-50 border-orange-200 text-orange-600'
                  }`}
                >
                  🔥 {streak}x
                </motion.span>
              )}
            </AnimatePresence>

            <div className="relative inline-flex items-center">
              <span>Score: <strong className="tabular-nums">{displayScore}</strong></span>
              <AnimatePresence>
                {practiceState === 'FEEDBACK' && playerFeedback?.correct && playerFeedback.points > 0 && (
                  <motion.span
                    key={`float-${roundNumber}-${currentQuestionIdx}`}
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.85 }}
                    animate={prefersReducedMotion ? { opacity: 1 } : { opacity: [0, 1, 1, 0], y: -22, scale: 1 }}
                    transition={{ duration: 1.05, ease: 'easeOut' }}
                    className="absolute -top-3 left-full ml-1.5 text-xs font-extrabold text-emerald-600 whitespace-nowrap pointer-events-none"
                  >
                    +{playerFeedback.points}
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isVocabPractice && <VocabTtsControls tts={tts} allHaveMp3={allHaveMp3} />}
            <SfxToggleButton />
            <button
              onClick={() => setShowQuitConfirm(true)}
              className="bg-transparent border-none text-rose-400 hover:text-rose-500 cursor-pointer font-bold text-xs underline"
            >
              Quit Session
            </button>
          </div>
        </div>

        {isVocabPractice && <WebViewTtsBanner tts={tts} hasMissingMp3={!allHaveMp3} />}

        <div className="flex flex-col gap-1.5 bg-white/50 px-3.5 py-2.5 rounded-xl border border-black/5">
          <div className="flex justify-between items-center text-xs font-bold">
            <span className="text-[var(--text-secondary)]">
              Round {roundNumber}: Question {currentQuestionIdx + 1} of {questionsQueue.length}
            </span>
            <span className="text-emerald-600">
              Mastery: {masteredCount} / {totalCount} ({masteryPercentage}%)
            </span>
          </div>
          <div className="relative w-full h-2.5 bg-slate-500/10 rounded-full overflow-hidden flex">
            <div
              className="relative h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all duration-400 ease-in-out overflow-hidden rounded-full"
              style={{ width: `${masteryPercentage}%` }}
            >
              {shimmerKey > 0 && !prefersReducedMotion && (
                <span
                  key={shimmerKey}
                  className="animate-shimmer absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent pointer-events-none"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="panel panel-large">
        <AnimatePresence mode="wait">
          {practiceState === 'QUESTION' && activeQuestion && (
            <motion.div
              key={panelKey}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={{ duration: 0.2 }}
            >
              <QuestionInteraction
                question={activeQuestion}
                questionNumber={currentQuestionIdx + 1}
                totalQuestions={questionsQueue.length}
                roundNumber={roundNumber}
                mode="interactive"
                onSubmit={handleSubmitAnswer}
                disabled={playerSelectedIdx !== null}
                tts={isVocabPractice ? tts : null}
              />
            </motion.div>
          )}

          {practiceState === 'FEEDBACK' && playerFeedback && (
            <motion.div
              key={panelKey}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -10 }}
              transition={{ duration: 0.22 }}
              className="feedback-screen"
            >
              {playerFeedback.correct ? (
                <div className="animate-pop-in">
                  <div className="feedback-icon feedback-correct text-6xl mb-2">✓</div>
                  <h2 className="text-emerald-500 text-3xl mb-1">Correct!</h2>
                  <div className="points-text feedback-correct text-xl mt-1">
                    +{playerFeedback.points} points
                  </div>
                </div>
              ) : (
                <div className="animate-pop-in">
                  <div className="feedback-icon feedback-incorrect text-6xl mb-2">✗</div>
                  <h2 className="text-rose-500 text-3xl mb-2">Incorrect</h2>
                  <motion.div
                    initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.92 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ duration: 0.25 }}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold mb-4"
                  >
                    <span>🔄</span>
                    <span>Queued for next round</span>
                  </motion.div>
                </div>
              )}

              <QuestionInteraction
                question={activeQuestion}
                mode="review"
                playerAnswer={playerSelectedIdx}
                tts={isVocabPractice ? tts : null}
              />

              <button
                onClick={handleNextQuestion}
                className="btn btn-primary animate-pulse-glow mt-8 max-w-[320px] mx-auto"
              >
                {currentQuestionIdx + 1 < questionsQueue.length ? 'Next Question' : 'Complete Round'}
              </button>
            </motion.div>
          )}

          {practiceState === 'ROUND_COMPLETE' && (
            <motion.div
              key={panelKey}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              className="p-6"
            >
              <span className="text-5xl block mb-4">🔄</span>
              <h2 className="text-3xl mb-2">Round {roundNumber} Complete!</h2>
              <p className="text-[var(--text-secondary)] text-base mb-6">
                You got <strong>{questionsQueue.length - failedQuestions.length}</strong> correct out of <strong>{questionsQueue.length}</strong> questions in this round.
              </p>

              <div className="bg-rose-50/70 border border-rose-200 rounded-2xl p-5 text-left mb-8">
                <h3 className="text-rose-700 font-bold text-base mb-2 flex items-center gap-2">
                  <span>⚠️</span> Needs Review
                </h3>
                <p className="text-rose-900 text-sm leading-relaxed">
                  We've queued the <strong>{failedQuestions.length}</strong> question(s) you got wrong. Let's practice them again until you master them!
                </p>
              </div>

              <button
                onClick={handleStartNextRound}
                className="btn btn-primary btn-lg max-w-[340px] mx-auto"
              >
                Start Next Round ({failedQuestions.length} Questions)
              </button>
            </motion.div>
          )}

          {practiceState === 'FINISHED' && (
            <motion.div
              key={panelKey}
              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              className="py-8 px-4"
            >
              <ConfettiBurst />
              <span className="text-7xl block mb-4 animate-bounce-slow">🏆</span>
              <h2 className="text-4xl font-black bg-gradient-to-r from-emerald-500 to-emerald-600 bg-clip-text text-transparent mb-2">
                Mastery Attained!
              </h2>
              <p className="text-slate-600 text-lg mb-8 font-medium">
                Outstanding, {nickname}! You've successfully answered every single question correctly!
              </p>

              <div className="grid grid-cols-2 gap-3 mb-8 text-left">
                {[
                  {
                    label: 'Total Score',
                    value: score,
                    boxClass: 'bg-emerald-500/5 border-emerald-500/15',
                    valClass: 'text-emerald-600'
                  },
                  {
                    label: 'Best Streak',
                    value: `${bestStreak}x`,
                    boxClass: 'bg-amber-500/5 border-amber-500/15',
                    valClass: 'text-amber-600'
                  },
                  {
                    label: 'Rounds Played',
                    value: roundNumber,
                    boxClass: 'bg-slate-500/5 border-slate-500/10',
                    valClass: 'text-slate-600'
                  },
                  {
                    label: 'First-Try Accuracy',
                    value: `${firstTryCorrectCount}/${totalCount} (${accuracyPct}%)`,
                    boxClass: 'bg-slate-500/5 border-slate-500/10',
                    valClass: 'text-slate-600'
                  }
                ].map((stat, idx) => (
                  <motion.div
                    key={stat.label}
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: prefersReducedMotion ? 0 : idx * 0.08, duration: 0.25 }}
                    className={`border rounded-2xl p-4 ${stat.boxClass}`}
                  >
                    <span className="text-xs text-[var(--text-secondary)] font-bold block mb-1 uppercase tracking-wider">
                      {stat.label}
                    </span>
                    <span className={`text-2xl font-extrabold ${stat.valClass}`}>
                      {stat.value}
                    </span>
                  </motion.div>
                ))}
              </div>

              <button
                onClick={handleExitPractice}
                className="btn btn-primary btn-lg max-w-[340px] mx-auto"
              >
                Exit Practice Mode
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <ConfirmModal
        isOpen={showQuitConfirm}
        onClose={() => setShowQuitConfirm(false)}
        onConfirm={handleExitPractice}
        title="Quit practice session?"
        message="Your progress will be lost. Are you sure you want to return to the home screen?"
        confirmText="Quit Session"
        cancelText="Keep Practicing"
        variant="warning"
        icon="🎯"
      />
    </div>
  );
}
