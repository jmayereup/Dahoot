export const HEARTBEAT_INTERVAL_MS = 20000;
export const HEARTBEAT_STALE_MS = 45000;

/**
 * Computes how many consecutive questions a player has missed prior to/including current state.
 */
export function getMissedQuestionStreak(player, qIndex, roomStatus) {
  const lastIdx = typeof player?.last_answered_index === 'number' ? player.last_answered_index : -1;
  if (roomStatus === 'QUESTION') {
    return Math.max(0, qIndex - (lastIdx + 1));
  }
  if (roomStatus === 'LEADERBOARD') {
    return Math.max(0, qIndex - lastIdx);
  }
  return 0;
}

/**
 * Evaluates a player's live presence and inactivity warning status.
 */
export function getPlayerPresenceStatus(
  player,
  { qIndex = 0, roomStatus = 'QUESTION', nowMs = Date.now() } = {}
) {
  if (player?.is_inactive) {
    return {
      state: 'soft_booted',
      flagged: false,
      reason: 'soft_booted',
      label: 'Away (Paused)',
      missedStreak: getMissedQuestionStreak(player, qIndex, roomStatus)
    };
  }

  const lastSeenMs = player?.last_seen_at ? new Date(player.last_seen_at).getTime() : null;
  const isStale =
    lastSeenMs !== null && !Number.isNaN(lastSeenMs) && nowMs - lastSeenMs > HEARTBEAT_STALE_MS;
  const isOffline = player?.connection_state === 'offline' || isStale;
  const isTabAway = player?.connection_state === 'away';
  const missedStreak = getMissedQuestionStreak(player, qIndex, roomStatus);

  if (isOffline) {
    return {
      state: 'offline',
      flagged: true,
      reason: 'disconnected',
      label: 'Disconnected',
      missedStreak
    };
  }

  if (missedStreak >= 2) {
    return {
      state: 'inactive_warning',
      flagged: true,
      reason: 'missed_questions',
      label: `Missed ${missedStreak} Qs`,
      missedStreak
    };
  }

  if (isTabAway) {
    return {
      state: 'tab_away',
      flagged: true,
      reason: 'tab_away',
      label: 'Tab Away',
      missedStreak
    };
  }

  return {
    state: 'online',
    flagged: false,
    reason: null,
    label: 'Online',
    missedStreak
  };
}
