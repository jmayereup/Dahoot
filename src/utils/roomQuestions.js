import { pb } from '../pb';

/**
 * Resolve the ordered question list for a dahoot_rooms record.
 * Supports both vocabulary-list rooms (snapshotted in room.vocab_questions)
 * and standard quiz rooms (fetched from dahoot_questions).
 */
export async function resolveRoomQuestions(room) {
  if (!room) return [];

  if (room.vocab_list_id && Array.isArray(room.vocab_questions) && room.vocab_questions.length > 0) {
    const vQuestions = room.vocab_questions;
    if (Array.isArray(room.question_ids) && room.question_ids.length > 0) {
      const idMap = new Map(room.question_ids.map((id, index) => [id, index]));
      const ordered = vQuestions
        .filter(q => idMap.has(q.id))
        .sort((a, b) => idMap.get(a.id) - idMap.get(b.id));
      if (ordered.length > 0) return ordered;
    }
    return [...vQuestions];
  }

  if (!room.game_id) return [];

  const qList = await pb.collection('dahoot_questions').getFullList({
    filter: pb.filter("game_id = {:gameId}", { gameId: room.game_id })
  });

  if (Array.isArray(room.question_ids) && room.question_ids.length > 0) {
    const idMap = new Map(room.question_ids.map((id, index) => [id, index]));
    return qList
      .filter(q => idMap.has(q.id))
      .sort((a, b) => idMap.get(a.id) - idMap.get(b.id));
  }

  return [...qList].sort((a, b) => (a.created || '').localeCompare(b.created || ''));
}
