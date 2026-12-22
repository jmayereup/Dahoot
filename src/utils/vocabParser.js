/**
 * Vocabulary list text parser and formatter.
 *
 * Expected line format:
 *   term: concise definition (translation)
 *
 * Translation in trailing parentheses is optional:
 *   term: concise definition
 */

function slugifyTerm(term) {
  const slug = String(term || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 24);
  return slug || 'item';
}

/**
 * Parse raw multiline text into structured vocabulary entries.
 * Returns { entries, errors, warnings, stats }.
 */
export function parseVocabText(rawText = '') {
  const lines = String(rawText || '').split(/\r?\n/);
  const entries = [];
  const errors = [];
  const warnings = [];
  const seenTerms = new Map();

  lines.forEach((originalLine, idx) => {
    const lineNumber = idx + 1;
    const trimmed = originalLine.trim();
    if (!trimmed) return;

    // Strip common copy-paste bullet or numbered prefixes
    const cleaned = trimmed.replace(/^(?:\d+[.)]\s*|[-*•–—]\s+)/, '').trim();
    if (!cleaned) return;

    // Find first colon (ASCII or full-width)
    const colonMatch = cleaned.match(/[:：]/);
    if (!colonMatch) {
      errors.push({
        line: lineNumber,
        text: originalLine,
        message: 'Missing ":" separator (expected "term: definition (translation)")'
      });
      return;
    }

    const colonIdx = colonMatch.index;
    const term = cleaned.slice(0, colonIdx).trim();
    const rightSide = cleaned.slice(colonIdx + 1).trim();

    if (!term) {
      errors.push({
        line: lineNumber,
        text: originalLine,
        message: 'Missing term before ":"'
      });
      return;
    }

    if (!rightSide) {
      errors.push({
        line: lineNumber,
        text: originalLine,
        message: `Missing definition after "${term}:"`
      });
      return;
    }

    // Extract optional trailing parenthetical as translation, preserving earlier parentheses in definition
    let definition = rightSide;
    let translation = '';
    const trailingMatch = rightSide.match(/^(.*?)\s*[（(]([^()（）]+)[)）]\s*$/);
    if (trailingMatch && trailingMatch[1].trim()) {
      definition = trailingMatch[1].trim();
      translation = trailingMatch[2].trim();
    }

    if (!definition) {
      errors.push({
        line: lineNumber,
        text: originalLine,
        message: `Missing definition for "${term}"`
      });
      return;
    }

    const normalizedKey = term.toLowerCase();
    if (seenTerms.has(normalizedKey)) {
      warnings.push({
        line: lineNumber,
        term,
        message: `Duplicate term "${term}" (first appeared on line ${seenTerms.get(normalizedKey)})`
      });
    } else {
      seenTerms.set(normalizedKey, lineNumber);
    }

    entries.push({
      id: `v_${entries.length}_${slugifyTerm(term)}`,
      term,
      definition,
      translation
    });
  });

  const withTranslation = entries.filter(e => Boolean(e.translation)).length;

  return {
    entries,
    errors,
    warnings,
    stats: {
      total: entries.length,
      withTranslation
    }
  };
}

/**
 * Serialize vocabulary entries back into "term: concise definition (translation)" text.
 */
export function formatVocabEntries(entries = []) {
  if (!Array.isArray(entries)) return '';
  return entries
    .filter(e => e && (e.term || e.definition))
    .map(e => {
      const term = String(e.term || '').trim();
      const definition = String(e.definition || '').trim();
      const translation = String(e.translation || '').trim();
      return translation ? `${term}: ${definition} (${translation})` : `${term}: ${definition}`;
    })
    .join('\n');
}

/**
 * Safely normalize stored JSON entries array.
 */
export function normalizeVocabEntries(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter(e => e && typeof e === 'object')
    .map((e, idx) => {
      const term = String(e.term || '').trim();
      const definition = String(e.definition || '').trim();
      const translation = String(e.translation || '').trim();
      const id = e.id ? String(e.id) : `v_${idx}_${slugifyTerm(term)}`;
      const audioUrl = typeof e.audioUrl === 'string' && e.audioUrl.trim() ? e.audioUrl.trim() : '';
      return audioUrl
        ? { id, term, definition, translation, audioUrl }
        : { id, term, definition, translation };
    })
    .filter(e => e.term && e.definition);
}
