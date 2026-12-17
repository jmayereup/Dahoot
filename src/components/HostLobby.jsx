import React, { useState } from 'react';
import { ConfirmModal } from './ConfirmModal';

export function HostLobby({
  hostRoom,
  hostPlayers,
  qrCodeUrl,
  joinUrl,
  copied,
  handleCopyLink,
  hostStartGame,
  hostEndGame,
  hostRemovePlayer
}) {
  const [showCancelConfirm, setShowCancelConfirm] = useState(false);

  return (
    <div>
      <div className="room-header">
        <div className="room-pin-display">
          <span className="pin-label">Join at Dahoot with Game PIN:</span>
          <span className="pin-value">{hostRoom.code}</span>
        </div>
        <div className="room-stats">
          <div className="stat-box">
            <div className="stat-num">{hostPlayers.length}</div>
            <div className="stat-label">Players</div>
          </div>
        </div>
      </div>

      <div className="lobby-content-layout">
        {/* Left Side: QR Code and Join Link */}
        <div className="lobby-share-panel">
          <div className="qr-container-card">
            {qrCodeUrl ? (
              <div className="qr-image-wrapper">
                <img src={qrCodeUrl} alt="QR Code to Join" className="lobby-qr-img" />
              </div>
            ) : (
              <div className="qr-placeholder">Generating QR Code...</div>
            )}
            <p className="qr-subtitle">Scan to join on your device</p>
          </div>

          <div className="share-link-card">
            <div className="share-link-label">Or share this direct link:</div>
            <div className="share-link-input-group">
              <div 
                className="share-link-input"
                onClick={handleCopyLink}
                title="Click to copy"
              >
                {joinUrl}
              </div>
              <button 
                className={`btn ${copied ? 'btn-success' : 'btn-secondary'} btn-copy`}
                onClick={handleCopyLink}
              >
                {copied ? '✓ Copied' : 'Copy'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Side: Players List */}
        <div className="lobby-players-panel">
          <h2>Waiting for Players...</h2>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
            Students will appear here as they enter the PIN.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {hostPlayers.length === 0 ? (
              <div className="empty-state">
                No players in the lobby yet.
                <br />
                Scan the QR code or enter Game PIN <strong>{hostRoom.code}</strong> to join!
              </div>
            ) : (
              hostPlayers.map((player) => (
                <div key={player.id} className="player-badge flex items-center justify-between gap-2 pl-4 pr-2 py-2 min-w-0">
                  <span className="truncate flex-1" title={player.name}>{player.name}</span>
                  <button
                    type="button"
                    onClick={() => hostRemovePlayer && hostRemovePlayer(player.id)}
                    className="text-slate-400 hover:text-red-500 rounded-full p-1 hover:bg-slate-100 transition-colors duration-150 cursor-pointer focus:outline-none flex items-center justify-center"
                    title={`Remove ${player.name}`}
                    aria-label={`Remove ${player.name}`}
                  >
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 sm:gap-4 mt-6 sm:mt-8 w-full">
        <button
          type="button"
          className="btn btn-start-game btn-lg sm:w-auto sm:min-w-[200px] whitespace-nowrap"
          onClick={hostStartGame}
          disabled={hostPlayers.length === 0}
        >
          Start Game
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-lg sm:w-auto sm:min-w-[200px] whitespace-nowrap"
          onClick={() => setShowCancelConfirm(true)}
        >
          Cancel Game
        </button>
      </div>

      <ConfirmModal
        isOpen={showCancelConfirm}
        onClose={() => setShowCancelConfirm(false)}
        onConfirm={hostEndGame}
        title="Cancel the game?"
        message="This will end the game and disconnect all players. Are you sure you want to cancel and return to the home screen?"
        confirmText="Cancel Game"
        cancelText="Keep Open"
        variant="danger"
        icon="🛑"
      />
    </div>
  );
}
