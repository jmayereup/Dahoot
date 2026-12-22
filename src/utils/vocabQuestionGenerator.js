import { shuffleArray } from './shuffle.js';
import { normalizeVocabEntries } from './vocabParser.js';

export const VOCAB_DIRECTIONS = [
  { value: 'def_to_term', label: 'Definition → Term', requiresTranslation: false },
  { value: 'term_to_def', label: 'Term → Definition', requiresTranslation: false },
  { value: 'term_to_trans', label: 'Term → Translation', requiresTranslation: true },
  { value: 'trans_to_term', label: 'Translation → Term', requiresTranslation: true },
  { value: 'mixed', label: 'Mixed Directions', requiresTranslation: false }
];

/**
 * Returns true when at least 2 entries have a non-empty translation.
 */
export function hasTranslations(entries) {
  const normalized = normalizeVocabEntries(entries);
  return normalized.filter(e => Boolean(e.translation)).length >= 2;
}

function getFieldForTarget(entry, direction) {
  if (direction === 'def_to_term' || direction === 'trans_to_term') {
    return entry.term;
  }
  if (direction === 'term_to_def') {
    return entry.definition;
  }
  if (direction === 'term_to_trans') {
    return entry.translation;
  }
  return entry.term;
}

function buildPromptText(entry, direction, showTranslationHint) {
  if (direction === 'def_to_term') {
    return showTranslationHint && entry.translation
      ? `${entry.definition} (${entry.translation})`
      : entry.definition;
  }
  if (direction === 'term_to_def') {
    return showTranslationHint && entry.translation
      ? `${entry.term} (${entry.translation})`
      : entry.term;
  }
  if (direction === 'term_to_trans') {
    return entry.term;
  }
  if (direction === 'trans_to_term') {
    return entry.translation;
  }
  return entry.definition;
}

function pickDistractors(targetEntry, allEntries, direction, correctAnswer) {
  const seen = new Set([correctAnswer.toLowerCase()]);
  const candidates = [];

  for (const other of allEntries) {
    if (other.id === targetEntry.id) continue;
    const val = (getFieldForTarget(other, direction) || '').trim();
    if (!val) continue;
    const key = val.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    candidates.push(val);
  }

  return shuffleArray(candidates).slice(0, 3);
}

/**
 * Convert vocabulary entries into MULTIPLE_CHOICE questions compatible with questionSchema.js.
 */
export function generateVocabQuestions(rawEntries, options = {}) {
  const {
    direction = 'def_to_term',
    showTranslationHint = true,
    randomize = true,
    maxQuestions = 0
  } = options;

  const entries = normalizeVocabEntries(rawEntries);
  if (entries.length < 2) return [];

  const translationsAvailable = hasTranslations(entries);
  const effectiveDirection =
    (direction === 'term_to_trans' || direction === 'trans_to_term') && !translationsAvailable
      ? 'def_to_term'
      : direction;

  let eligible = entries;
  if (effectiveDirection === 'term_to_trans' || effectiveDirection === 'trans_to_term') {
    eligible = entries.filter(e => Boolean(e.translation));
  }

  if (eligible.length < 2) return [];

  let ordered = randomize ? shuffleArray(eligible) : [...eligible];
  if (maxQuestions && maxQuestions > 0) {
    ordered = ordered.slice(0, maxQuestions);
  }

  return ordered.map((entry, idx) => {
    let itemDirection = effectiveDirection;
    if (effectiveDirection === 'mixed') {
      const allowedDirs = ['def_to_term', 'term_to_def'];
      if (entry.translation && translationsAvailable) {
        allowedDirs.push('term_to_trans', 'trans_to_term');
      }
      itemDirection = allowedDirs[idx % allowedDirs.length];
    }

    const correctAnswer = getFieldForTarget(entry, itemDirection);
    const distractorPool =
      itemDirection === 'term_to_trans' || itemDirection === 'trans_to_term'
        ? entries.filter(e => Boolean(e.translation))
        : entries;

    const distractors = pickDistractors(entry, distractorPool, itemDirection, correctAnswer);

    return {
      id: `vq_${entry.id}_${itemDirection}_${idx}`,
      type: 'MULTIPLE_CHOICE',
      text: buildPromptText(entry, itemDirection, showTranslationHint),
      options: {
        correct_answer: correctAnswer,
        distractors
      },
      vocabMeta: {
        entryId: entry.id,
        term: entry.term,
        definition: entry.definition,
        translation: entry.translation,
        direction: itemDirection,
        audioUrl: entry.audioUrl || ''
      }
    };
  });
}
