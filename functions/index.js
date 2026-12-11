function escapeHtmlAttr(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildVocabMeta(record, url, vocabId) {
  const recordTitle = String(record?.title || '').trim();
  const recordDesc = String(record?.description || '').trim();
  const language = String(record?.language || '').trim();
  const cefr = String(record?.cefr_level || '').trim();

  let rawEntries = record?.entries;
  if (typeof rawEntries === 'string') {
    try {
      rawEntries = JSON.parse(rawEntries);
    } catch {
      rawEntries = [];
    }
  }
  const count = Array.isArray(rawEntries) ? rawEntries.length : 0;

  const title = recordTitle ? `${recordTitle} — Dahoot Vocabulary` : 'Dahoot — Real-time Quiz Platform';
  let description;
  if (recordDesc) {
    description = count > 0 && recordDesc.length < 140
      ? `${recordDesc} (${count} ${count === 1 ? 'term' : 'terms'})`
      : recordDesc;
  } else {
    const langPart = language ? `${language} ` : '';
    const cefrPart = cefr ? ` (${cefr})` : '';
    const countPart = count > 0 ? `${count} ` : '';
    description = `Practice ${countPart}${langPart}vocabulary terms${cefrPart} with flashcards, match, quiz, and typing on Dahoot.`;
  }

  return {
    title,
    description,
    image: `${url.origin}/logo.png`,
    ogUrl: `${url.origin}/?vocab=${encodeURIComponent(vocabId)}`
  };
}

function buildQuizMeta(record, url, quizId) {
  const recordTitle = String(record?.title || '').trim();
  const recordDesc = String(record?.description || '').trim();
  const language = String(record?.language || '').trim();
  const subject = String(record?.subject || '').trim();

  const title = recordTitle ? `${recordTitle} — Dahoot Quiz` : 'Dahoot — Real-time Quiz Platform';
  const topic = subject || language || '';
  const description = recordDesc || `Play this interactive ${topic ? `${topic} ` : ''}quiz on Dahoot.`;

  return {
    title,
    description,
    image: `${url.origin}/logo.png`,
    ogUrl: `${url.origin}/?quiz=${encodeURIComponent(quizId)}`
  };
}

async function fetchRecordWithTimeout(endpoint, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, {
      signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function onRequestGet(context) {
  const url = new URL(context.request.url);
  const rawVocabId = (url.searchParams.get('vocab') || '').trim();
  const rawQuizId = (url.searchParams.get('quiz') || '').trim();
  const idPattern = /^[a-zA-Z0-9_-]{1,64}$/;

  const vocabId = idPattern.test(rawVocabId) ? rawVocabId : '';
  const quizId = !vocabId && idPattern.test(rawQuizId) ? rawQuizId : '';

  if (!vocabId && !quizId) {
    return context.next();
  }

  const pbBase = (context.env?.VITE_POCKETBASE_URL || 'https://pb.teacherjake.com').replace(/\/+$/, '');
  const endpoint = vocabId
    ? `${pbBase}/api/collections/dahoot_vocab_lists/records/${encodeURIComponent(vocabId)}`
    : `${pbBase}/api/collections/dahoot_games/records/${encodeURIComponent(quizId)}`;

  const [response, record] = await Promise.all([
    context.next(),
    fetchRecordWithTimeout(endpoint)
  ]);

  if (!record || typeof globalThis.HTMLRewriter !== 'function') {
    return response;
  }

  const meta = vocabId ? buildVocabMeta(record, url, vocabId) : buildQuizMeta(record, url, quizId);
  const safeOgUrl = escapeHtmlAttr(meta.ogUrl);

  const setContentAttr = (value) => ({
    element(el) {
      el.setAttribute('content', value);
    }
  });

  return new globalThis.HTMLRewriter()
    .on('title', {
      element(el) {
        el.setInnerContent(meta.title);
      }
    })
    .on('meta[name="description"]', setContentAttr(meta.description))
    .on('meta[property="og:title"]', setContentAttr(meta.title))
    .on('meta[property="og:description"]', setContentAttr(meta.description))
    .on('meta[property="og:image"]', setContentAttr(meta.image))
    .on('meta[property="twitter:title"]', setContentAttr(meta.title))
    .on('meta[property="twitter:description"]', setContentAttr(meta.description))
    .on('meta[property="twitter:image"]', setContentAttr(meta.image))
    .on('head', {
      element(el) {
        el.append(`<meta property="og:url" content="${safeOgUrl}" />`, { html: true });
      }
    })
    .transform(response);
}
