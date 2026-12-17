export const TIMER_PRESETS = [0, 10, 15, 20, 30, 45, 60, 90, 120];
export const LEADERBOARD_TIMER_PRESETS = [0, 10, 15, 20, 30, 45, 60];

/**
 * Returns true if the room's question timer is currently paused.
 */
export function isRoomTimerPaused(room) {
  return Boolean(room?.timer_paused_at);
}

/**
 * Computes the effective timer limit (in seconds) for a room and active question,
 * accounting for Categorize 2x multiplier and any host-added bonus seconds.
 */
export function getEffectiveTimerLimit(room, activeQuestion) {
  if (!room || room.timer_duration === 0) return 0;
  const base =
    room.timer_duration !== undefined && room.timer_duration !== null
      ? Number(room.timer_duration)
      : 20;
  const multiplier = activeQuestion?.type === 'CATEGORIZE' ? 2 : 1;
  const bonus = Number(room.timer_bonus_seconds) || 0;
  return Math.max(0, base * multiplier + bonus);
}

/**
 * Computes remaining seconds on the active question timer, respecting pause state
 * and bonus seconds. Returns null when timer is unlimited (timer_duration === 0).
 */
export function getRemainingSeconds(room, activeQuestion, nowMs = Date.now()) {
  if (!room || room.timer_duration === 0) return null;
  if (room.timer_paused_at) {
    return Math.max(0, Number(room.timer_paused_remaining ?? 0));
  }
  const limit = getEffectiveTimerLimit(room, activeQuestion);
  if (!room.current_question_start_time) return limit;
  const startMs = new Date(room.current_question_start_time).getTime();
  if (Number.isNaN(startMs)) return limit;
  const elapsed = Math.floor((nowMs - startMs) / 1000);
  return Math.max(0, limit - elapsed);
}
