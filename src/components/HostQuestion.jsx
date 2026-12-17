import React, { useState, useEffect, useMemo } from 'react';
import { OPTION_CLASSES, BUCKET_COLORS } from '../constants';
import { splitBracketTokens, getBlankIndex, getBracketInner, splitCurlyTokens, getCurlyIndex, getCurlyInner } from '../utils/blankParsing';
import { ConfirmModal } from './ConfirmModal';
import { useShuffledOptions } from '../hooks/useShuffledOptions';

export function HostQuestion({
  qIndex,
  questions,
  activeQuestion,
  hostTimeLeft,
  answeredCount,
  hostPlayers,
  activePlayers,
  inactivePlayers = [],
  flaggedPlayers = [],
  isTimerPaused = false,
  effectiveTimerLimit = 20,
  timerBonusSeconds = 0,
  hostShowLeaderboard,
  hostCancelTimer,
  hostRestoreTimer,
  hostPauseTimer,
  hostResumeTimer,
  hostAddTime,
  hostSoftBootPlayers,
  timerDuration,
  configuredTimerDuration,
  roomCode,
  hostEndGame,
  onOpenRoster,
  isModalOpen = false
}) {
  const type = activeQuestion.type || 'MULTIPLE_CHOICE';
  const [showStopConfirm, setShowStopConfirm] = useState(false);

  const effectiveActivePlayers = activePlayers || hostPlayers;
  const activePlayersCount = effectiveActivePlayers.length;
  const answeredActiveCount = activePlayers
    ? effectiveActivePlayers.filter((p) => p.last_answered_index === qIndex).length
    : answeredCount;

  const flaggedUnansweredPlayers = useMemo(
    () => flaggedPlayers.filter((p) => p.last_answered_index !== qIndex),
    [flaggedPlayers, qIndex]
  );

  // Keyboard shortcuts for host at the board
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (showStopConfirm || isModalOpen) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) {
        return;
      }

      if (e.code === 'Space' || e.key === 'Enter') {
        e.preventDefault();
        hostShowLeaderboard();
      } else if ((e.key === 'p' || e.key === 'P') && timerDuration > 0) {
        e.preventDefault();
        if (isTimerPaused) {
          hostResumeTimer?.();
        } else {
          hostPauseTimer?.();
        }
      } else if ((e.key === '+' || e.key === '=') && timerDuration > 0) {
        e.preventDefault();
        hostAddTime?.(15);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    showStopConfirm,
    isModalOpen,
    hostShowLeaderboard,
    timerDuration,
    isTimerPaused,
    hostPauseTimer,
    hostResumeTimer,
    hostAddTime
  ]);

  const isUnlimited = timerDuration === 0 || hostTimeLeft === null;
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const timeRatio =
    !isUnlimited && effectiveTimerLimit > 0
      ? Math.max(0, Math.min(1, hostTimeLeft / effectiveTimerLimit))
      : 1;
  const ringOffset = ringCircumference * (1 - timeRatio);

  let ringStroke = '#10b981';
  let timerTextClass = 'text-emerald-600';
  if (isUnlimited) {
    ringStroke = '#94a3b8';
    timerTextClass = 'text-slate-600';
  } else if (isTimerPaused) {
    ringStroke = '#f59e0b';
    timerTextClass = 'text-amber-600';
  } else if (hostTimeLeft <= 5) {
    ringStroke = '#f43f5e';
    timerTextClass = 'text-rose-500';
  } else if (timeRatio <= 0.5) {
    ringStroke = '#f59e0b';
    timerTextClass = 'text-amber-600';
  }

  const timerSubBadges = [];
  if (type === 'CATEGORIZE' && !isUnlimited) timerSubBadges.push('2× Categorize');
  if (timerBonusSeconds > 0 && !isUnlimited) timerSubBadges.push(`+${timerBonusSeconds}s`);

  const { mcOptions: shuffledMultipleChoiceOptions, sortingPool: shuffledSortingOptions, dragDropChoices: shuffledDragDropChoices, categorizeItems: shuffledCategorizeItems } = useShuffledOptions(activeQuestion, `${roomCode}-${activeQuestion.id}`);

  // Helper to parse drag and drop sentences
  const renderSentenceWithBlanks = (sentence) => {
    if (!sentence) return '';
    const parts = splitBracketTokens(sentence);
    return parts.map((part, idx) => {
      const numericIdx = getBlankIndex(part);
      const inner = getBracketInner(part);
      if (numericIdx !== null) {
        return (
          <span key={idx} className="host-sentence-blank">?</span>
        );
      }
      if (inner) {
        return (
          <span key={idx} className="host-sentence-blank">?</span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  // Helper to parse dropdown sentences
  const renderSentenceWithDropdowns = (sentence) => {
    if (!sentence) return '';
    const parts = splitCurlyTokens(sentence);
    return parts.map((part, idx) => {
      const numIdx = getCurlyIndex(part);
      const inner = getCurlyIndex(part) === null ? getCurlyInner(part) : null;
      if (numIdx !== null || inner) {
        return (
          <span key={idx} className="host-sentence-dropdown-placeholder">[ Select ▾ ]</span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <div className="game-layout flex flex-col items-center w-full animate-fade-in">
      <div className="question-card w-full text-center mb-3">
        <div className="question-number inline-flex items-center gap-1.5 px-3 py-1 bg-rose-50 border border-rose-100/85 text-rose-500 font-extrabold text-[10px] tracking-widest uppercase rounded-full mb-2 shadow-xs">
          Question {qIndex + 1} of {questions.length} • {type.replace('_', ' ')}
        </div>
        <div className="question-title text-2xl md:text-4xl font-black text-slate-800 tracking-tight leading-normal max-w-3xl mx-auto px-4">
          {activeQuestion.text}
        </div>
      </div>

      <div className="game-mid-section flex flex-row items-center justify-center gap-5 sm:gap-10 md:gap-14 my-3 bg-slate-50/60 border border-slate-200/70 rounded-3xl px-4 sm:px-6 py-3 max-w-lg w-full mx-auto shadow-xs">
        {/* SVG Circular Countdown Ring */}
        <div className="timer-container flex flex-col items-center">
          <div className="relative w-24 h-24 flex items-center justify-center">
            <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="#ffffff"
                stroke="#e2e8f0"
                strokeWidth="8"
              />
              <circle
                cx="50"
                cy="50"
                r={ringRadius}
                fill="none"
                stroke={ringStroke}
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
                className="transition-all duration-200"
              />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className={`text-3xl font-black font-mono tracking-tighter leading-none ${timerTextClass}`}>
                {isUnlimited ? '∞' : hostTimeLeft}
              </span>
              {isTimerPaused && !isUnlimited && (
                <span className="text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 mt-1">
                  PAUSED
                </span>
              )}
              {isUnlimited && (
                <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 mt-0.5">
                  No Timer
                </span>
              )}
            </div>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">
            {isUnlimited ? 'Unlimited' : isTimerPaused ? 'Timer Paused' : 'Seconds Left'}
          </span>
          {timerSubBadges.length > 0 && (
            <span className="text-[10px] font-bold text-indigo-600 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded-full mt-0.5">
              {timerSubBadges.join(' • ')}
            </span>
          )}
        </div>

        {/* Clickable Responses Counter */}
        <div className="answer-stats flex flex-col items-center">
          <button
            type="button"
            onClick={onOpenRoster}
            disabled={!onOpenRoster}
            className={`w-24 h-24 flex flex-col items-center justify-center rounded-full bg-emerald-50 border-[5px] border-emerald-200/80 shadow-inner transition-all ${
              onOpenRoster ? 'hover:ring-4 hover:ring-emerald-200/60 hover:scale-105 cursor-pointer' : 'cursor-default'
            }`}
            title={onOpenRoster ? 'Click to view waiting students' : undefined}
          >
            <span className="answer-stats-num text-2xl md:text-3xl font-black text-emerald-600 font-mono leading-none">
              {answeredActiveCount}
            </span>
            <span className="text-[10px] font-bold text-emerald-600/80 uppercase tracking-wider mt-0.5">
              / {activePlayersCount}
            </span>
            {onOpenRoster && (
              <span className="text-[8px] font-bold text-emerald-700/60 uppercase tracking-wider mt-0.5">
                View
              </span>
            )}
          </button>
          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mt-1">Responses</span>
          {inactivePlayers.length > 0 && (
            <button
              type="button"
              onClick={onOpenRoster}
              className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 mt-0.5 cursor-pointer hover:bg-amber-100"
            >
              +{inactivePlayers.length} away
            </button>
          )}
        </div>
      </div>

      {/* Inline Inactive Student Warning Banner */}
      {flaggedUnansweredPlayers.length > 0 && (
        <div className="w-full max-w-xl mx-auto mb-3 px-3.5 py-2 rounded-2xl bg-amber-50/90 border border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs shadow-2xs animate-fade-in">
          <div className="flex items-center gap-2 text-amber-900 font-semibold min-w-0">
            <span>⚠️</span>
            <span className="truncate">
              <strong>{flaggedUnansweredPlayers.length}</strong>{' '}
              {flaggedUnansweredPlayers.length === 1 ? 'student' : 'students'} inactive (
              {flaggedUnansweredPlayers.slice(0, 3).map((p) => p.name).join(', ')}
              {flaggedUnansweredPlayers.length > 3 ? ` +${flaggedUnansweredPlayers.length - 3}` : ''})
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hostSoftBootPlayers && (
              <button
                type="button"
                onClick={() => hostSoftBootPlayers(flaggedUnansweredPlayers.map((p) => p.id))}
                className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition-colors cursor-pointer border-none"
              >
                Mark Away
              </button>
            )}
            {onOpenRoster && (
              <button
                type="button"
                onClick={onOpenRoster}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-amber-100 text-amber-800 border border-amber-300 font-bold text-[11px] transition-colors cursor-pointer"
              >
                View Roster
              </button>
            )}
          </div>
        </div>
      )}

      {/* RENDER LAYOUT BY QUESTION TYPE */}
      <div className="question-content-area" style={{ marginTop: 12, width: '100%' }}>
        
        {/* 1. MULTIPLE CHOICE */}
        {type === 'MULTIPLE_CHOICE' && (
          <div className="options-grid !gap-3">
            {shuffledMultipleChoiceOptions.map((item, idx) => (
              <div key={item.item} className={`option-card ${OPTION_CLASSES[idx]} !p-3.5 !rounded-xl !text-base`}>
                <div className="option-icon !w-8 !h-8 !text-base">{['A', 'B', 'C', 'D'][idx]}</div>
                <span>{item.item}</span>
              </div>
            ))}
          </div>
        )}

        {/* 2. SORTING */}
        {type === 'SORTING' && (
          <div>
            <p style={{ color: 'var(--text-secondary)', marginBottom: 12, textAlign: 'center', fontSize: '0.95rem', fontWeight: 600 }}>
              Arrange these in the correct order on your device:
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxWidth: '450px', margin: '0 auto' }}>
              {shuffledSortingOptions.map((opt, idx) => (
                <div 
                  key={idx} 
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid var(--panel-border)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    fontSize: '1rem',
                    fontWeight: 600
                  }}
                >
                  <span style={{ color: 'var(--accent-light)', marginRight: 8 }}>✦</span>
                  {opt}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 3. DRAG AND DROP */}
        {type === 'DRAG_DROP' && activeQuestion.options && (
          <div style={{ maxWidth: '650px', margin: '0 auto', textAlign: 'center' }}>
            <div className="host-sentence-container bg-white border border-slate-200/60 rounded-2xl shadow-sm text-slate-800" style={{
              padding: '16px',
              fontSize: '1.20rem',
              lineHeight: '1.7rem',
              marginBottom: 16,
              display: 'inline-block'
            }}>
              {renderSentenceWithBlanks(activeQuestion.options.sentence)}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {shuffledDragDropChoices.map((choice, idx) => (
                <div
                  key={idx}
                  style={{
                    background: '#ffffff',
                    border: '1px solid rgba(93, 107, 130, 0.15)',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '0.9rem',
                    fontWeight: 600,
                    color: 'var(--text-secondary)'
                  }}
                >
                  {choice}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 4. DROP DOWN */}
        {type === 'DROP_DOWN' && activeQuestion.options && (
          <div style={{ maxWidth: '650px', margin: '0 auto', textAlign: 'center' }}>
            <div className="host-sentence-container bg-white border border-slate-200/60 rounded-2xl shadow-sm text-slate-800" style={{
              padding: '16px',
              fontSize: '1.20rem',
              lineHeight: '1.7rem',
              display: 'inline-block'
            }}>
              {renderSentenceWithDropdowns(activeQuestion.options.sentence)}
            </div>
          </div>
        )}

        {/* 5. CATEGORIZE */}
        {type === 'CATEGORIZE' && activeQuestion.options && (
          <div style={{ maxWidth: '750px', margin: '0 auto' }}>
            <div style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(activeQuestion.options.categories?.length || 2, 4)}, 1fr)`,
              gap: 12,
              marginBottom: 16
            }}>
              {activeQuestion.options.categories?.map((cat, idx) => {
                const colorSet = BUCKET_COLORS[idx % BUCKET_COLORS.length];
                return (
                  <div 
                    key={idx}
                    style={{
                      background: colorSet.background,
                      border: colorSet.border,
                      borderRadius: '12px',
                      padding: '12px 10px',
                      textAlign: 'center',
                      fontWeight: 700,
                      fontSize: '1.05rem',
                      color: colorSet.color,
                      boxShadow: colorSet.shadow
                    }}
                  >
                    {cat}
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center' }}>
              {shuffledCategorizeItems.map((item, idx) => (
                <div
                  key={idx}
                  style={{
                    background: 'rgba(255, 255, 255, 0.05)',
                    border: '1px solid var(--panel-border)',
                    borderRadius: '8px',
                    padding: '6px 12px',
                    fontSize: '0.9rem',
                    fontWeight: 600
                  }}
                >
                  {item.name}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. DISCUSSION */}
        {type === 'DISCUSSION' && (
          <div className="max-w-xl mx-auto text-center p-6 bg-slate-50/70 border border-slate-200/80 rounded-3xl shadow-xs">
            <div className="w-16 h-16 bg-sky-100 text-sky-600 rounded-2xl flex items-center justify-center text-3xl mx-auto mb-3 shadow-inner">
              💬
            </div>
            <h3 className="text-xl font-black text-slate-800 tracking-tight mb-1">
              Classroom Discussion
            </h3>
            <p className="text-sm font-medium text-slate-500 mb-4 max-w-md mx-auto">
              Students are writing their answers on their devices. When ready, reveal all responses on screen for discussion!
            </p>
            <div className="inline-flex items-center gap-2 px-4 py-2 bg-white border border-slate-200 rounded-full text-xs font-bold text-slate-600 shadow-2xs">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{answeredCount} of {hostPlayers.length} responses collected</span>
            </div>
          </div>
        )}

      </div>

      {/* Controls Bar */}
      <div className="mt-5 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-center gap-2.5 w-full">
        {/* Timer Controls Group */}
        {timerDuration > 0 ? (
          <div className="inline-flex flex-wrap items-center justify-center gap-1.5 bg-slate-100/80 border border-slate-200 rounded-xl p-1 w-full sm:w-auto">
            {(hostPauseTimer || hostResumeTimer) && (
              <button
                type="button"
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer border-none ${
                  isTimerPaused
                    ? 'bg-emerald-500 hover:bg-emerald-600 text-white'
                    : 'bg-amber-500 hover:bg-amber-600 text-white'
                }`}
                onClick={() => (isTimerPaused ? hostResumeTimer?.() : hostPauseTimer?.())}
              >
                {isTimerPaused ? '▶ Resume' : '⏸ Pause'}
              </button>
            )}
            {hostAddTime && (
              <button
                type="button"
                className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 transition-colors cursor-pointer"
                onClick={() => hostAddTime(15)}
                title="Add 15 seconds to current question"
              >
                +15s
              </button>
            )}
            <button
              type="button"
              className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-white hover:bg-rose-50 text-slate-600 hover:text-rose-600 border border-slate-200 transition-colors cursor-pointer"
              onClick={hostCancelTimer}
              title="Switch this question to unlimited time"
            >
              ∞ Off
            </button>
          </div>
        ) : (
          (configuredTimerDuration > 0 || hostRestoreTimer) && (
            <button
              type="button"
              className="btn btn-warning btn-sm w-full sm:w-auto whitespace-nowrap"
              onClick={() => hostRestoreTimer && hostRestoreTimer()}
            >
              ⏱ Turn Timer On ({configuredTimerDuration || 20}s)
            </button>
          )
        )}

        {/* Reveal Answers & End Game Actions */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 w-full sm:w-auto">
          <button
            type="button"
            className="btn btn-primary btn-sm w-full sm:w-auto whitespace-nowrap"
            onClick={hostShowLeaderboard}
          >
            {answeredCount > 0
              ? `Reveal Answers (${answeredActiveCount}/${activePlayersCount})`
              : 'Reveal Answers'}
          </button>

          <button
            type="button"
            className="btn btn-danger btn-sm w-full sm:w-auto whitespace-nowrap"
            onClick={() => setShowStopConfirm(true)}
          >
            🛑 End Game
          </button>
        </div>
      </div>

      <p className="hidden sm:block text-[11px] text-slate-400 mt-2 mb-0 select-none">
        Shortcuts: <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">Space</kbd> Reveal
        {timerDuration > 0 && (
          <>
            {' • '}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">P</kbd> Pause
            {' • '}
            <kbd className="px-1.5 py-0.5 bg-slate-100 rounded text-slate-600 font-mono">+</kbd> +15s
          </>
        )}
      </p>

      <ConfirmModal
        isOpen={showStopConfirm}
        onClose={() => setShowStopConfirm(false)}
        onConfirm={hostEndGame}
        title="End game early?"
        message="This will end the game for all players and display the final scored board. Are you sure you want to end?"
        confirmText="End Game"
        cancelText="Keep Playing"
        variant="danger"
        icon="🛑"
      />
    </div>
  );
}
