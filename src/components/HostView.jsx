import React, { useState, useEffect, useMemo } from 'react';
import { HostLobby } from './HostLobby';
import { HostQuestion } from './HostQuestion';
import { HostLeaderboard } from './HostLeaderboard';
import { HostFinished } from './HostFinished';
import { HostPlayerRosterModal } from './HostPlayerRosterModal';
import { GameMusicController } from './GameMusicController';
import { getEffectiveTimerLimit, isRoomTimerPaused } from '../utils/timer';
import { getPlayerPresenceStatus } from '../utils/playerPresence';

export function HostView({
  hostRoom,
  hostPlayers,
  questions,
  hostTimeLeft,
  roundBaseline = {},
  qrCodeUrl,
  copied,
  joinUrl,
  handleCopyLink,
  hostStartGame,
  hostShowLeaderboard,
  hostNextQuestion,
  hostEndGame,
  hostCloseRoom,
  hostCancelTimer,
  hostRestoreTimer,
  hostToggleTimer,
  hostPauseTimer,
  hostResumeTimer,
  hostAddTime,
  hostSetNextTimer,
  hostRemovePlayer,
  hostSetPlayerInactive,
  hostSoftBootPlayers,
  hostPlayAgain,
  hostChangeGame,
  gamesList
}) {
  const qIndex = hostRoom.current_question_index;
  const activeQuestion = questions[qIndex];
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (hostRoom.status !== 'QUESTION' && hostRoom.status !== 'LEADERBOARD') return;
    setNowMs(Date.now());
    const interval = setInterval(() => setNowMs(Date.now()), 5000);
    return () => clearInterval(interval);
  }, [hostRoom.status]);

  const { activePlayers, inactivePlayers, answeredActiveCount, flaggedPlayers } = useMemo(() => {
    const active = [];
    const inactive = [];
    const flagged = [];
    let answeredActive = 0;

    for (const p of hostPlayers) {
      if (p.is_inactive) {
        inactive.push(p);
      } else {
        active.push(p);
        if (p.last_answered_index === qIndex) {
          answeredActive++;
        }
        const presence = getPlayerPresenceStatus(p, {
          qIndex,
          roomStatus: hostRoom.status,
          nowMs
        });
        if (presence.flagged) {
          flagged.push(p);
        }
      }
    }

    return {
      activePlayers: active,
      inactivePlayers: inactive,
      answeredActiveCount: answeredActive,
      flaggedPlayers: flagged
    };
  }, [hostPlayers, qIndex, hostRoom.status, nowMs]);

  const answeredCount = answeredActiveCount;

  return (
    <div className="app-container">
      <GameMusicController gameStatus={hostRoom.status} />
      <div className={`panel panel-large ${hostRoom.status === 'FINISHED' ? '!p-4 sm:!p-6' : ''}`}>
        
        {/* Persistent Join PIN & Link Bar for late joiners / reconnects */}
        {hostRoom.status !== 'LOBBY' && hostRoom.status !== 'FINISHED' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3 mb-5 text-slate-600 w-full animate-fade-in">
            <div className="flex items-center gap-2 text-xs md:text-sm font-bold">
              <span className="text-slate-400 uppercase tracking-wider">Join Link:</span>
              <button
                onClick={handleCopyLink}
                className={`px-3 py-1.5 rounded-lg border font-mono font-medium transition-all cursor-pointer flex items-center gap-1.5 ${
                  copied
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-600'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
                title="Click to copy join link"
              >
                <span>{copied ? '✓ Copied Link' : window.location.host}</span>
                {!copied && (
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-3.5 w-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                  </svg>
                )}
              </button>
            </div>
            <div className="flex items-center gap-2 text-xs md:text-sm font-bold flex-wrap">
              <button
                type="button"
                onClick={() => setShowRosterModal(true)}
                className={`px-3 py-1.5 rounded-lg border font-bold text-xs transition-colors cursor-pointer flex items-center gap-1.5 ${
                  flaggedPlayers.length > 0
                    ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
                title="Manage active and away students"
              >
                <span>👥 Players ({activePlayers.length})</span>
                {flaggedPlayers.length > 0 && (
                  <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-white text-[10px] font-extrabold">
                    {flaggedPlayers.length} ⚠️
                  </span>
                )}
                {inactivePlayers.length > 0 && (
                  <span className="text-[10px] text-slate-500 font-semibold">
                    +{inactivePlayers.length} away
                  </span>
                )}
              </button>
              <span className="text-slate-400 uppercase tracking-wider">Game PIN:</span>
              <span className="font-mono text-lg md:text-xl font-black text-rose-500 tracking-wider bg-rose-50 border border-rose-100 px-3.5 py-0.5 rounded-lg shadow-xs">
                {hostRoom.code}
              </span>
            </div>
          </div>
        )}

        {hostRoom.status === 'LOBBY' && (
          <HostLobby
            hostRoom={hostRoom}
            hostPlayers={hostPlayers}
            qrCodeUrl={qrCodeUrl}
            joinUrl={joinUrl}
            copied={copied}
            handleCopyLink={handleCopyLink}
            hostStartGame={hostStartGame}
            hostEndGame={hostCloseRoom || hostEndGame}
            hostRemovePlayer={hostRemovePlayer}
          />
        )}

        {hostRoom.status === 'QUESTION' && activeQuestion && (
          <HostQuestion
            qIndex={qIndex}
            questions={questions}
            activeQuestion={activeQuestion}
            hostTimeLeft={hostTimeLeft}
            answeredCount={answeredCount}
            hostPlayers={hostPlayers}
            activePlayers={activePlayers}
            inactivePlayers={inactivePlayers}
            flaggedPlayers={flaggedPlayers}
            isTimerPaused={isRoomTimerPaused(hostRoom)}
            effectiveTimerLimit={getEffectiveTimerLimit(hostRoom, activeQuestion)}
            timerBonusSeconds={Number(hostRoom.timer_bonus_seconds) || 0}
            hostShowLeaderboard={hostShowLeaderboard}
            hostCancelTimer={hostCancelTimer}
            hostRestoreTimer={hostRestoreTimer}
            hostPauseTimer={hostPauseTimer}
            hostResumeTimer={hostResumeTimer}
            hostAddTime={hostAddTime}
            hostSoftBootPlayers={hostSoftBootPlayers}
            timerDuration={hostRoom.timer_duration}
            configuredTimerDuration={hostRoom.configured_timer_duration}
            roomCode={hostRoom.code}
            hostEndGame={hostEndGame}
            onOpenRoster={() => setShowRosterModal(true)}
            isModalOpen={showRosterModal}
          />
        )}

        {hostRoom.status === 'LEADERBOARD' && activeQuestion && (
          <HostLeaderboard
            qIndex={qIndex}
            activeQuestion={activeQuestion}
            hostPlayers={hostPlayers}
            hostNextQuestion={hostNextQuestion}
            hostEndGame={hostEndGame}
            hostToggleTimer={hostToggleTimer}
            hostRestoreTimer={hostRestoreTimer}
            hostSetNextTimer={hostSetNextTimer}
            timerDuration={hostRoom.timer_duration}
            configuredTimerDuration={hostRoom.configured_timer_duration}
            questions={questions}
            roomCode={hostRoom.code}
            roundBaseline={roundBaseline}
            nextQuestion={questions[qIndex + 1] || null}
            isModalOpen={showRosterModal}
          />
        )}

        {hostRoom.status === 'FINISHED' && (
          <HostFinished
            hostPlayers={hostPlayers}
            hostEndGame={hostCloseRoom || hostEndGame}
            questions={questions}
            hostPlayAgain={hostPlayAgain}
            hostChangeGame={hostChangeGame}
            gamesList={gamesList}
            roomCode={hostRoom.code}
            gameTitle={gamesList?.find(g => g.id === hostRoom.game_id)?.title || (hostRoom.vocab_list_id ? 'Vocabulary Practice' : 'Dahoot Game')}
            isMarathon={false}
            currentGameId={hostRoom?.game_id}
          />
        )}

      </div>

      <HostPlayerRosterModal
        isOpen={showRosterModal}
        onClose={() => setShowRosterModal(false)}
        hostPlayers={hostPlayers}
        qIndex={qIndex}
        roomStatus={hostRoom.status}
        nowMs={nowMs}
        isStudentPaced={false}
        hostSetPlayerInactive={hostSetPlayerInactive}
        hostSoftBootPlayers={hostSoftBootPlayers}
        hostRemovePlayer={hostRemovePlayer}
      />
    </div>
  );
}
