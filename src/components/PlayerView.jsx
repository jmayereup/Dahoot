import React, { useState } from 'react';
import { PlayerLobby } from './PlayerLobby';
import { PlayerQuestion } from './PlayerQuestion';
import { PlayerFeedback } from './PlayerFeedback';
import { PlayerFinished } from './PlayerFinished';
import { ConfirmModal } from './ConfirmModal';
import { isRoomTimerPaused } from '../utils/timer';

export function PlayerView({
  playerRoom,
  playerRecord,
  playerQuestions,
  playerTimeLeft,
  playerSelectedIdx,
  playerFeedback,
  timerToast = '',
  error,
  submitAnswer,
  rejoinActive,
  disconnectSession,
  exitGame
}) {
  const qIndex = playerRoom.current_question_index;
  const activeQuestion = playerQuestions[qIndex];
  const hasAnswered = playerRecord.last_answered_index === qIndex || playerSelectedIdx !== null;
  const [showLeaveConfirm, setShowLeaveConfirm] = useState(false);

  return (
    <div className="app-container">
      
      {/* Connection status header for players */}
      <div style={{ 
        width: '100%', 
        maxWidth: '600px', 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center',
        padding: '0 12px 12px', 
        fontSize: '0.9rem', 
        color: 'var(--text-secondary)' 
      }}>
        <span>👤 {playerRecord.name}</span>
        <span>Score: <strong>{playerRecord.score}</strong></span>
        <button 
          onClick={() => setShowLeaveConfirm(true)}
          className="bg-red-500/10 hover:bg-red-500/20 text-red-400 font-semibold text-xs border border-red-500/25 hover:border-red-500/40 px-3 py-1 rounded-full cursor-pointer transition-all duration-200"
        >
          Exit Game
        </button>
      </div>

      <div className="panel">
        {playerRecord?.is_inactive && playerRoom?.status !== 'FINISHED' && (
          <div className="mb-4 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-300 flex flex-wrap items-center justify-between gap-2 text-left animate-fade-in">
            <span className="text-xs font-bold text-amber-900">
              💤 You were marked away due to inactivity — tap <strong>I&apos;m Back</strong> (or submit an answer) to rejoin!
            </span>
            {rejoinActive && (
              <button
                type="button"
                onClick={rejoinActive}
                className="px-3 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-extrabold transition-colors cursor-pointer border-none shrink-0"
              >
                I&apos;m Back
              </button>
            )}
          </div>
        )}
        
        {playerRoom.status === 'LOBBY' && (
          <PlayerLobby
            playerRecord={playerRecord}
            vocabListId={playerRoom.vocab_list_id}
            exitGame={exitGame}
          />
        )}

        {playerRoom.status === 'QUESTION' && activeQuestion && (
          <PlayerQuestion
            qIndex={qIndex}
            activeQuestion={activeQuestion}
            hasAnswered={hasAnswered}
            playerTimeLeft={playerTimeLeft}
            isTimerPaused={isRoomTimerPaused(playerRoom)}
            timerToast={timerToast}
            error={error}
            submitAnswer={submitAnswer}
            timerDuration={playerRoom.timer_duration}
            roomCode={playerRoom.code}
          />
        )}

        {playerRoom.status === 'LEADERBOARD' && activeQuestion && (
          <PlayerFeedback
            playerFeedback={playerFeedback}
            activeQuestion={activeQuestion}
            playerRecord={playerRecord}
            playerSelectedIdx={playerSelectedIdx}
            roomCode={playerRoom.code}
          />
        )}

        {playerRoom.status === 'FINISHED' && (
          <PlayerFinished
            playerRecord={playerRecord}
            playerRoom={playerRoom}
            playerQuestions={playerQuestions}
            onReturnHome={disconnectSession}
            exitGame={exitGame}
          />
        )}

      </div>

      <ConfirmModal
        isOpen={showLeaveConfirm}
        onClose={() => setShowLeaveConfirm(false)}
        onConfirm={exitGame}
        title="Leave the game?"
        message="You'll be disconnected from this game session. Are you sure you want to leave?"
        confirmText="Leave Game"
        cancelText="Stay"
        variant="warning"
        icon="🚪"
      />
    </div>
  );
}
