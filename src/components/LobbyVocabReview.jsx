import { useState, useEffect, useMemo } from 'react';
import { BookOpen, ChevronDown, ChevronUp, Eye, EyeOff, Search, Volume2 } from 'lucide-react';
import { pb } from '../pb';
import { normalizeVocabEntries } from '../utils/vocabParser';
import { useVocabTts } from '../hooks/useVocabTts';

export function LobbyVocabReview({ vocabListId }) {
  const [vocabList, setVocabList] = useState(null);
  const [loading, setLoading] = useState(Boolean(vocabListId));
  const [loadError, setLoadError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const [isExpanded, setIsExpanded] = useState(true);
  const [search, setSearch] = useState('');
  const [hideDefinitions, setHideDefinitions] = useState(false);
  const [revealedIds, setRevealedIds] = useState(() => new Set());

  useEffect(() => {
    setSearch('');
    setHideDefinitions(false);
    setRevealedIds(new Set());
    setIsExpanded(true);
  }, [vocabListId]);

  useEffect(() => {
    if (!vocabListId) {
      setVocabList(null);
      setLoading(false);
      setLoadError('');
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError('');

    pb.collection('dahoot_vocab_lists')
      .getOne(vocabListId, { requestKey: null })
      .then((record) => {
        if (!active) return;
        setVocabList(record);
      })
      .catch((err) => {
        if (!active) return;
        console.error('Failed to load lobby vocabulary list:', err);
        setLoadError('Could not load the vocabulary list.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [vocabListId, retryCount]);

  const entries = useMemo(() => normalizeVocabEntries(vocabList?.entries), [vocabList]);
  // Strictly tap-only in classroom lobby so phones never speak simultaneously
  const tts = useVocabTts({
    language: vocabList?.language || 'English',
    autoSpeakDisabled: true
  });

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter((entry) =>
      entry.term.toLowerCase().includes(q) ||
      entry.definition.toLowerCase().includes(q) ||
      (entry.translation && entry.translation.toLowerCase().includes(q))
    );
  }, [entries, search]);

  if (!vocabListId) return null;

  const handleToggleHideDefinitions = () => {
    setHideDefinitions((prev) => !prev);
    setRevealedIds(new Set());
  };

  const toggleRevealCard = (cardKey) => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardKey)) next.delete(cardKey);
      else next.add(cardKey);
      return next;
    });
  };

  return (
    <div className="mt-5 text-left rounded-2xl border border-teal-200 bg-teal-50/40 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsExpanded((prev) => !prev)}
        className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-teal-50/80 hover:bg-teal-100/60 transition-colors cursor-pointer text-left border-b border-teal-200/70"
        aria-expanded={isExpanded}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-600/10 text-teal-700 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
              Review Vocabulary While You Wait
            </div>
            <div className="text-sm font-extrabold text-slate-900 truncate">
              {vocabList?.title || 'Vocabulary List'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {!loading && !loadError && (
            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-teal-700 border border-teal-200">
              {entries.length} {entries.length === 1 ? 'term' : 'terms'}
            </span>
          )}
          <span className="text-teal-700">
            {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </span>
        </div>
      </button>

      {isExpanded && (
        <div className="p-3.5 space-y-3 bg-white/75">
          {loading ? (
            <div className="py-6 flex flex-col items-center justify-center gap-2 text-slate-500 text-xs">
              <div className="spinner" style={{ width: 22, height: 22, borderWidth: 2.5, margin: 0 }} />
              <span>Loading vocabulary list...</span>
            </div>
          ) : loadError ? (
            <div className="py-4 px-3 rounded-xl bg-rose-50 border border-rose-200 text-center space-y-2">
              <p className="text-xs font-medium text-rose-700 m-0">{loadError}</p>
              <button
                type="button"
                onClick={() => setRetryCount((c) => c + 1)}
                className="px-3 py-1 rounded-lg text-xs font-bold bg-white text-rose-700 border border-rose-200 hover:bg-rose-100/60 transition-colors cursor-pointer"
              >
                Retry
              </button>
            </div>
          ) : entries.length === 0 ? (
            <p className="text-center text-xs text-slate-500 py-4 m-0">
              This vocabulary list has no terms yet.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                {entries.length > 5 ? (
                  <div className="relative flex-1 min-w-[160px]">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Filter terms..."
                      className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:outline-none focus:border-teal-400"
                    />
                  </div>
                ) : (
                  <span className="text-[11px] font-medium text-slate-500">
                    {hideDefinitions ? 'Tap any term card to check yourself' : 'Study terms before the game begins'}
                  </span>
                )}

                <button
                  type="button"
                  onClick={handleToggleHideDefinitions}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                    hideDefinitions
                      ? 'bg-teal-600 text-white border-teal-600 hover:bg-teal-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {hideDefinitions ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  {hideDefinitions ? 'Show All' : 'Hide Definitions'}
                </button>
              </div>

              {filteredEntries.length === 0 ? (
                <p className="text-center text-xs text-slate-500 py-4 m-0">
                  No terms match &ldquo;{search.trim()}&rdquo;.
                </p>
              ) : (
                <div className="max-h-[42vh] overflow-y-auto space-y-2 pr-0.5">
                  {filteredEntries.map((entry, idx) => {
                    const cardKey = entry.id || idx;
                    const isVisible = !hideDefinitions || revealedIds.has(cardKey);

                    const isSpeakingThis = tts.isSpeaking && tts.speakingId === cardKey;

                    const speakBtn = (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          tts.speak({ text: entry.term, audioUrl: entry.audioUrl, id: cardKey });
                        }}
                        className={`p-1.5 rounded-full border transition-colors cursor-pointer shrink-0 ${
                          isSpeakingThis
                            ? 'bg-teal-200 border-teal-400 text-teal-900'
                            : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-teal-100 hover:text-teal-800'
                        }`}
                        title="Tap to hear pronunciation"
                        aria-label={`Pronounce ${entry.term}`}
                      >
                        <Volume2 className="w-3.5 h-3.5" />
                      </button>
                    );

                    if (hideDefinitions) {
                      return (
                        <div
                          key={cardKey}
                          role="button"
                          tabIndex={0}
                          onClick={() => toggleRevealCard(cardKey)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              toggleRevealCard(cardKey);
                            }
                          }}
                          className="w-full text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-teal-300 shadow-2xs transition-colors cursor-pointer"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              {speakBtn}
                              <span className="font-bold text-sm text-slate-900">{entry.term}</span>
                            </div>
                            {!isVisible && (
                              <span className="text-[11px] font-semibold text-teal-600 shrink-0">
                                Tap to reveal
                              </span>
                            )}
                          </div>
                          {isVisible && (
                            <div className="mt-1.5 space-y-1.5">
                              <p className="text-xs text-slate-700 leading-relaxed m-0">
                                {entry.definition}
                              </p>
                              {entry.translation && (
                                <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                                  {entry.translation}
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    }

                    return (
                      <div
                        key={cardKey}
                        className="p-3 rounded-xl bg-white border border-slate-200 shadow-2xs"
                      >
                        <div className="flex items-center gap-2">
                          {speakBtn}
                          <div className="font-bold text-sm text-slate-900">{entry.term}</div>
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed mt-1 mb-0">
                          {entry.definition}
                        </p>
                        {entry.translation && (
                          <span className="inline-block mt-1.5 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700">
                            {entry.translation}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
