import React, { useState, useEffect, useMemo } from 'react';
import { HostLobby } from './HostLobby';
import { HostQuestion } from './HostQuestion';
import { HostFinished } from './HostFinished';
import { HostPlayerRosterModal } from './HostPlayerRosterModal';
import { GameMusicController } from './GameMusicController';
import { ConfirmModal } from './ConfirmModal';
import { getPlayerPresenceStatus } from '../utils/playerPresence';

export function MarathonHostView({
  hostRoom,
  hostPlayers,
  questions,
  wrapUpTimeLeft,
  currentLap,
  qrCodeUrl,
  copied,
  joinUrl,
  handleCopyLink,
  isStudentPaced,
  marathonStats,
  hostStartMarathon,
  hostShowLeaderboard,
  hostNextQuestion,
  hostEndMarathon,
  exitMarathon,
  hostCancelTimer,
  hostShowMarathonLeaderboard,
  hostStartWrapUp,
  hostRemovePlayer,
  hostSetPlayerInactive,
  hostSoftBootPlayers,
  hostPlayAgain,
  hostChangeGame,
  gamesList
}) {
  const qIndex = hostRoom.current_question_index;
  const activeQuestion = questions[qIndex];
  const [showEndConfirm, setShowEndConfirm] = useState(false);
  const [showRosterModal, setShowRosterModal] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (hostRoom.status === 'LOBBY' || hostRoom.status === 'FINISHED') return;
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
          qIndex: isStudentPaced ? (p.last_answered_index ?? -1) + 1 : qIndex,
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
  }, [hostPlayers, qIndex, isStudentPaced, hostRoom.status, nowMs]);

  const answeredCount = answeredActiveCount;

  const handleEndMarathon = () => {
    setShowEndConfirm(false);
    hostEndMarathon();
  };

  const totalAnswered = marathonStats?.totalAnswered || 0;
  const classAccuracy = marathonStats?.accuracy || 0;
  const bestStreak = marathonStats?.bestStreak || 0;
  const activeStudents = marathonStats?.activeStudents || 0;

  return (
    <div className="app-container">
      <GameMusicController gameStatus={hostRoom.status} isMarathon={true} />
      <div
        className={`panel panel-large ${hostRoom.status === 'FINISHED' ? '!p-4 sm:!p-6' : ''}`}
        style={{
          background: 'linear-gradient(135deg, rgba(139, 92, 246, 0.03) 0%, rgba(167, 139, 250, 0.02) 100%)',
          borderColor: 'rgba(139, 92, 246, 0.15)'
        }}
      >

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
                  <span className="px-1.5 rounded-full bg-amber-500 text-white text-[10px] font-extrabold">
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
            hostStartGame={hostStartMarathon}
            hostEndGame={hostEndMarathon}
            hostRemovePlayer={hostRemovePlayer}
          />
        )}

        {isStudentPaced && hostRoom.status === 'QUESTION' && (
          <div style={{ padding: '24px' }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '24px',
              padding: '16px 20px',
              background: 'rgba(139, 92, 246, 0.08)',
              border: '1px solid rgba(139, 92, 246, 0.2)',
              borderRadius: '12px'
            }}>
              <div style={{ display: 'flex', gap: '24px', flex: 1, flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Lap
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {currentLap}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Questions Answered
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {totalAnswered}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Class Accuracy
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {classAccuracy}%
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Best Streak
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {bestStreak}
                  </div>
                  {marathonStats?.bestStreakPlayer && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {marathonStats.bestStreakPlayer.name}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Most Correct
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {marathonStats?.mostCorrectCount || 0}
                  </div>
                  {marathonStats?.mostCorrectPlayer && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {marathonStats.mostCorrectPlayer.name}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Students
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {activeStudents}/{hostPlayers.length}
                  </div>
                </div>
              </div>
            </div>

            <h3 style={{ color: '#8B5CF6', marginBottom: '16px', fontSize: '1.2rem' }}>
              Student Progress — Self-Paced Marathon (Lap {currentLap})
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '20px' }}>
              Students are advancing through {questions.length} questions at their own pace. Questions reshuffle each lap.
            </p>

            {hostPlayers.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '32px', color: 'var(--text-muted)' }}>
                <div style={{ fontSize: '2rem', marginBottom: '8px' }}>👤</div>
                <p>Waiting for players to join...</p>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', marginBottom: '24px' }}>
                {hostPlayers.map((player, idx) => {
                  const stats = player.marathon_stats || {};
                  const playerLap = (stats.lap || 0) + 1;
                  const lastAnsweredIdx = player.last_answered_index ?? -1;
                  const playerInLapAnswered = lastAnsweredIdx + 1;
                  const playerCorrect = stats.correct_count || 0;
                  const playerTotalAnswered = stats.total_answered || 0;
                  const playerAccuracy = playerTotalAnswered > 0 ? Math.round((playerCorrect / playerTotalAnswered) * 100) : 0;
                  const playerStreak = stats.current_streak || 0;
                  const playerBestStreak = stats.best_streak || 0;
                  const progressPercent = questions.length > 0 ? Math.round((playerInLapAnswered / questions.length) * 100) : 0;
                  const presence = getPlayerPresenceStatus(player, {
                    qIndex: playerInLapAnswered,
                    roomStatus: hostRoom.status,
                    nowMs
                  });
                  const presenceDot =
                    presence.state === 'soft_booted'
                      ? '💤'
                      : presence.state === 'offline'
                        ? '🔴'
                        : presence.state === 'tab_away' || presence.state === 'inactive_warning'
                          ? '🟡'
                          : '🟢';

                  return (
                    <div
                      key={player.id}
                      style={{
                        background: 'white',
                        border: `1px solid ${player.is_inactive ? 'rgba(245, 158, 11, 0.4)' : 'rgba(139, 92, 246, 0.2)'}`,
                        borderRadius: '12px',
                        padding: '16px',
                        opacity: player.is_inactive ? 0.65 : 1
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                          <div style={{
                            width: '32px',
                            height: '32px',
                            borderRadius: '50%',
                            background: idx < 3 ? '#8B5CF6' : '#A78BFA',
                            color: 'white',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 'bold',
                            fontSize: '0.8rem',
                            flexShrink: 0
                          }}>
                            {idx + 1}
                          </div>
                          <span title={presence.label} className="text-xs shrink-0">{presenceDot}</span>
                          <span style={{ fontWeight: 'bold', fontSize: '0.95rem' }} className="truncate">{player.name}</span>
                          <span style={{ fontSize: '0.7rem', background: '#EDE9FE', color: '#6D28D9', padding: '2px 8px', borderRadius: '9999px', fontWeight: '600', flexShrink: 0 }}>
                            Lap {playerLap}
                          </span>
                          {player.is_inactive && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 shrink-0">
                              Away
                            </span>
                          )}
                        </div>
                        <span style={{ fontWeight: '800', color: '#8B5CF6', fontSize: '1.1rem' }}>{player.score}</span>
                      </div>

                      <div style={{
                        marginTop: '8px',
                        background: '#f1f5f9',
                        borderRadius: '6px',
                        height: '8px',
                        overflow: 'hidden'
                      }}>
                        <div style={{
                          width: `${progressPercent}%`,
                          height: '100%',
                          background: '#8B5CF6',
                          borderRadius: '6px',
                          transition: 'width 0.3s ease'
                        }} />
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', textAlign: 'right' }}>
                        {playerInLapAnswered}/{questions.length} in lap {playerLap}
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '8px', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        <span>Streak: <strong>{playerStreak}</strong></span>
                        <span>Best: <strong>{playerBestStreak}</strong></span>
                        <span>Correct: <strong>{playerCorrect}</strong></span>
                        <span>Acc: <strong>{playerAccuracy}%</strong></span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-4 w-full">
              <button
                type="button"
                className="btn btn-secondary sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                onClick={hostShowMarathonLeaderboard}
              >
                Show Leaderboard
              </button>
              <button
                type="button"
                className="btn btn-danger sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                onClick={() => setShowEndConfirm(true)}
              >
                End Marathon
              </button>
            </div>
          </div>
        )}

        {!isStudentPaced && hostRoom.status === 'QUESTION' && activeQuestion && (
          <div>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '24px',
              padding: '16px 20px',
              background: 'rgba(139, 92, 246, 0.08)',
              border: '1px solid rgba(139, 92, 246, 0.2)',
              borderRadius: '12px'
            }}>
              <div style={{ display: 'flex', gap: '24px', flex: 1, flexWrap: 'wrap' }}>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Lap {currentLap}
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    Q{qIndex + 1}/{questions.length}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Questions Answered
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {totalAnswered}
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Class Accuracy
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {classAccuracy}%
                  </div>
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Best Streak
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {bestStreak}
                  </div>
                  {marathonStats?.bestStreakPlayer && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {marathonStats.bestStreakPlayer.name}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Most Correct
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {marathonStats?.mostCorrectCount || 0}
                  </div>
                  {marathonStats?.mostCorrectPlayer && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                      {marathonStats.mostCorrectPlayer.name}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: '0.75rem', color: '#8B5CF6', fontWeight: 'bold', textTransform: 'uppercase', marginBottom: '4px' }}>
                    Active Students
                  </div>
                  <div style={{ fontSize: '1.5rem', fontWeight: '800', color: '#8B5CF6' }}>
                    {activeStudents}
                  </div>
                </div>
              </div>
            </div>

            <HostQuestion
              qIndex={qIndex}
              questions={questions}
              activeQuestion={activeQuestion}
              hostTimeLeft={hostRoom.timer_duration}
              answeredCount={answeredCount}
              hostPlayers={hostPlayers}
              activePlayers={activePlayers}
              inactivePlayers={inactivePlayers}
              flaggedPlayers={flaggedPlayers}
              hostShowLeaderboard={hostShowLeaderboard}
              hostCancelTimer={hostCancelTimer}
              hostSoftBootPlayers={hostSoftBootPlayers}
              timerDuration={hostRoom.timer_duration}
              roomCode={hostRoom.code}
              hostEndGame={hostEndMarathon}
              onOpenRoster={() => setShowRosterModal(true)}
              isModalOpen={showRosterModal}
            />
          </div>
        )}

        {hostRoom.status === 'WRAP_UP' && (
          <div style={{ padding: '40px 24px', textAlign: 'center' }}>
            <div style={{ fontSize: '4rem', marginBottom: '16px' }}>⏱️</div>
            <h2 style={{ fontSize: '2rem', marginBottom: '8px', color: '#8B5CF6' }}>1-Minute Wrap-Up</h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '1.1rem', marginBottom: '32px' }}>
              Quick review time! Students can review their answers and prepare for the next question.
            </p>

            <div style={{
              fontSize: '3rem',
              fontWeight: '800',
              color: '#8B5CF6',
              marginBottom: '24px'
            }}>
              {wrapUpTimeLeft}s
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-4 w-full">
              <button
                type="button"
                className="btn btn-primary sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                onClick={hostNextQuestion}
                style={{
                  background: '#8B5CF6',
                  borderColor: '#8B5CF6'
                }}
              >
                Next Question
              </button>
              <button
                type="button"
                className="btn btn-secondary sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                onClick={hostShowMarathonLeaderboard}
              >
                Show Leaderboard
              </button>
              <button
                type="button"
                className="btn btn-danger sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                onClick={() => setShowEndConfirm(true)}
              >
                End Marathon
              </button>
            </div>
          </div>
        )}

        {hostRoom.status === 'LEADERBOARD' && (
          <div>
            {!isStudentPaced && activeQuestion && activeQuestion.text && (
              <div className="question-card w-full text-center mb-4 bg-purple-50/50 border border-purple-100 rounded-2xl p-4 shadow-xs">
                <div className="question-number inline-flex items-center gap-1.5 px-3 py-1 bg-purple-100 border border-purple-200 text-purple-700 font-extrabold text-[10px] tracking-widest uppercase rounded-full mb-2 shadow-xs">
                  Question {qIndex + 1} of {questions.length} • {(activeQuestion.type || '').replace('_', ' ')}
                </div>
                <div className="question-title text-xl md:text-2xl font-black text-slate-800 tracking-tight leading-snug max-w-3xl mx-auto px-2">
                  {activeQuestion.text}
                </div>
              </div>
            )}
            <div style={{
              marginBottom: '16px',
              padding: '12px 16px',
              background: 'rgba(139, 92, 246, 0.08)',
              border: '1px solid rgba(139, 92, 246, 0.2)',
              borderRadius: '12px'
            }}>
              <h3 style={{ color: '#8B5CF6', marginBottom: '8px', textAlign: 'center' }}>Marathon Leaderboard</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '8px' }}>
                {hostPlayers.slice(0, 10).map((player, idx) => {
                  const stats = player.marathon_stats || {};
                  const pCorrect = stats.correct_count || 0;
                  const pAnswered = stats.total_answered || 0;
                  const pAccuracy = pAnswered > 0 ? Math.round((pCorrect / pAnswered) * 100) : 0;
                  const pBestStreak = stats.best_streak || 0;
                  const isStreakLeader = marathonStats?.bestStreakPlayer?.id === player.id;
                  const isCorrectLeader = marathonStats?.mostCorrectPlayer?.id === player.id;
                  return (
                    <div
                      key={player.id}
                      style={{
                        background: 'white',
                        border: `1px solid ${isStreakLeader || isCorrectLeader ? 'rgba(139, 92, 246, 0.4)' : 'rgba(139, 92, 246, 0.2)'}`,
                        borderRadius: '12px',
                        padding: '10px',
                        textAlign: 'center'
                      }}
                    >
                      <div style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        background: idx < 3 ? '#8B5CF6' : '#A78BFA',
                        color: 'white',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 'bold',
                        fontSize: '0.9rem',
                        margin: '0 auto 4px'
                      }}>
                        {idx + 1}
                      </div>
                      <div style={{ fontWeight: 'bold', marginBottom: '2px', fontSize: '0.95rem' }}>{player.name}</div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <div>Score: <strong>{player.score}</strong></div>
                        <div>Best Streak: <strong>{pBestStreak}</strong>{isStreakLeader && ' *'}</div>
                        <div>Correct: <strong>{pCorrect}</strong>{isCorrectLeader && ' *'}</div>
                        <div>Accuracy: <strong>{pAccuracy}%</strong></div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 sm:gap-4 w-full">
              {!isStudentPaced && (
                <button
                  type="button"
                  className="btn btn-primary sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                  onClick={hostNextQuestion}
                  style={{
                    background: '#8B5CF6',
                    borderColor: '#8B5CF6'
                  }}
                >
                  Continue Marathon
                </button>
              )}
              {isStudentPaced && (
                <button
                  type="button"
                  className="btn btn-primary sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                  onClick={() => {
                    if (hostRoom) {
                      hostStartMarathon();
                    }
                  }}
                  style={{
                    background: '#8B5CF6',
                    borderColor: '#8B5CF6'
                  }}
                >
                  Back to Progress
                </button>
              )}
              <button
                type="button"
                className="btn btn-danger sm:w-auto sm:min-w-[160px] whitespace-nowrap"
                onClick={() => setShowEndConfirm(true)}
              >
                End Marathon
              </button>
            </div>
          </div>
        )}

        {hostRoom.status === 'FINISHED' && (
          <HostFinished
            hostPlayers={hostPlayers}
            hostEndGame={exitMarathon}
            questions={questions}
            hostPlayAgain={hostPlayAgain}
            hostChangeGame={hostChangeGame}
            gamesList={gamesList}
            roomCode={hostRoom.code}
            gameTitle={gamesList?.find(g => g.id === hostRoom.game_id)?.title || (hostRoom.vocab_list_id ? 'Vocabulary Practice' : 'Dahoot Game')}
            isMarathon={true}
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
        isStudentPaced={isStudentPaced}
        hostSetPlayerInactive={hostSetPlayerInactive}
        hostSoftBootPlayers={hostSoftBootPlayers}
        hostRemovePlayer={hostRemovePlayer}
      />

      <ConfirmModal
        isOpen={showEndConfirm}
        onClose={() => setShowEndConfirm(false)}
        onConfirm={handleEndMarathon}
        title="End the marathon?"
        message="This will end the marathon for all players. Any progress in the current session will be lost."
        confirmText="End Marathon"
        cancelText="Keep Playing"
        variant="danger"
        icon="🏁"
      />
    </div>
  );
}
