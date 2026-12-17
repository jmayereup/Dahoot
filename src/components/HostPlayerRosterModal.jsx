import React, { useState, useEffect, useMemo } from 'react';
import { getPlayerPresenceStatus } from '../utils/playerPresence';

export function HostPlayerRosterModal({
  isOpen,
  onClose,
  hostPlayers = [],
  qIndex = 0,
  roomStatus = 'QUESTION',
  nowMs,
  isStudentPaced = false,
  hostSetPlayerInactive,
  hostSoftBootPlayers,
  hostRemovePlayer
}) {
  const showWaitingTab = roomStatus === 'QUESTION' && !isStudentPaced;
  const [filterTab, setFilterTab] = useState(showWaitingTab ? 'waiting' : 'all');
  const [confirmRemoveId, setConfirmRemoveId] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setFilterTab(showWaitingTab ? 'waiting' : 'all');
      setConfirmRemoveId(null);
    }
  }, [isOpen, showWaitingTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const enrichedPlayers = useMemo(() => {
    return hostPlayers.map((player) => {
      const presence = getPlayerPresenceStatus(player, { qIndex, roomStatus, nowMs });
      const hasAnsweredCurrent = player.last_answered_index === qIndex;
      return {
        player,
        presence,
        hasAnsweredCurrent
      };
    });
  }, [hostPlayers, qIndex, roomStatus, nowMs]);

  if (!isOpen) return null;

  const waitingList = enrichedPlayers.filter((e) => !e.player.is_inactive && !e.hasAnsweredCurrent);
  const awayList = enrichedPlayers.filter((e) => e.player.is_inactive);
  const flaggedList = enrichedPlayers.filter((e) => !e.player.is_inactive && e.presence.flagged);

  const visibleList =
    filterTab === 'waiting' && showWaitingTab
      ? waitingList
      : filterTab === 'away'
        ? awayList
        : enrichedPlayers;

  const getPresenceBadge = (presence) => {
    if (presence.state === 'soft_booted') {
      return { dot: '💤', cls: 'bg-slate-100 text-slate-600 border-slate-200' };
    }
    if (presence.state === 'offline') {
      return { dot: '🔴', cls: 'bg-rose-50 text-rose-700 border-rose-200' };
    }
    if (presence.state === 'inactive_warning') {
      return { dot: '🟠', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    if (presence.state === 'tab_away') {
      return { dot: '🟡', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
    }
    return { dot: '🟢', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  };

  return (
    <div
      className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-[1300] flex items-center justify-center p-4 animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Player Roster"
    >
      <div
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col p-5 shadow-xl animate-pop-in text-left"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 shrink-0">
          <div>
            <h2 className="text-lg font-extrabold text-slate-800 m-0">👥 Classroom Roster</h2>
            <p className="text-xs text-slate-500 mt-0.5 m-0">
              Mark disconnected or idle students away so the game won&apos;t wait on them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-8 w-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer border-none bg-transparent"
            aria-label="Close roster"
          >
            ✕
          </button>
        </div>

        {/* Flagged Bulk Action Banner */}
        {flaggedList.length > 0 && hostSoftBootPlayers && (
          <div className="mt-3 px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-bold text-amber-900">
              ⚠️ {flaggedList.length} {flaggedList.length === 1 ? 'student appears' : 'students appear'} inactive or disconnected
            </span>
            <button
              type="button"
              onClick={() => hostSoftBootPlayers(flaggedList.map((e) => e.player.id))}
              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold transition-colors cursor-pointer border-none"
            >
              Mark All Flagged Away ({flaggedList.length})
            </button>
          </div>
        )}

        {/* Filter Tabs */}
        <div className="flex items-center gap-2 py-3 shrink-0">
          {showWaitingTab && (
            <button
              type="button"
              onClick={() => setFilterTab('waiting')}
              className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer border ${
                filterTab === 'waiting'
                  ? 'bg-slate-800 text-white border-slate-800'
                  : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
              }`}
            >
              Waiting ({waitingList.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer border ${
              filterTab === 'all'
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
          >
            All ({enrichedPlayers.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterTab('away')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors cursor-pointer border ${
              filterTab === 'away'
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-slate-200'
            }`}
          >
            Away ({awayList.length})
          </button>
        </div>

        {/* Player List */}
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-slate-100 border border-slate-200/80 rounded-xl">
          {visibleList.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 italic">
              {filterTab === 'waiting'
                ? 'Everyone active has answered!'
                : filterTab === 'away'
                  ? 'No students are marked away.'
                  : 'No players in room yet.'}
            </div>
          ) : (
            visibleList.map(({ player, presence, hasAnsweredCurrent }) => {
              const badge = getPresenceBadge(presence);
              const isConfirmingRemove = confirmRemoveId === player.id;

              return (
                <div
                  key={player.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 hover:bg-slate-50/70"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-800 truncate">{player.name}</span>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${badge.cls}`}>
                          <span>{badge.dot}</span>
                          <span>{presence.label}</span>
                        </span>
                        {showWaitingTab && !player.is_inactive && (
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              hasAnsweredCurrent
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-slate-100 text-slate-500 border border-slate-200'
                            }`}
                          >
                            {hasAnsweredCurrent ? '✓ Answered' : '⏳ Waiting'}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 font-semibold">
                        {player.score || 0} pts
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {hostSetPlayerInactive && (
                      <button
                        type="button"
                        onClick={() => hostSetPlayerInactive(player.id, !player.is_inactive)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer border ${
                          player.is_inactive
                            ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border-emerald-200'
                            : 'bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200'
                        }`}
                      >
                        {player.is_inactive ? 'Restore' : 'Mark Away'}
                      </button>
                    )}

                    {hostRemovePlayer && (
                      isConfirmingRemove ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              hostRemovePlayer(player.id);
                              setConfirmRemoveId(null);
                            }}
                            className="px-2 py-1 rounded-lg text-[11px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer border-none"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveId(null)}
                            className="px-2 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer border-none"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRemoveId(player.id)}
                          className="px-2.5 py-1 rounded-lg text-xs font-bold bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-600 border border-slate-200 hover:border-rose-200 transition-colors cursor-pointer"
                        >
                          Remove
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="pt-3 mt-3 border-t border-slate-100 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn btn-secondary text-xs px-4 py-2 cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
