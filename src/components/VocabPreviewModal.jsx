import { useState, useEffect, useMemo } from 'react';
import { X, Copy, Check, Search, Pencil, Volume2 } from 'lucide-react';
import { formatVocabEntries, normalizeVocabEntries } from '../utils/vocabParser';
import { useVocabTts } from '../hooks/useVocabTts';

export function VocabPreviewModal({
  isOpen,
  onClose,
  vocabList,
  canEdit = false,
  onEditList = null,
}) {
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const tts = useVocabTts({
    language: vocabList?.language || 'English',
    autoSpeakDisabled: true
  });

  useEffect(() => {
    if (!isOpen) {
      tts.stop();
      setSearch('');
      setCopied(false);
      return;
    }
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, tts]);

  const entries = useMemo(() => normalizeVocabEntries(vocabList?.entries), [vocabList]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(e =>
      e.term.toLowerCase().includes(q) ||
      e.definition.toLowerCase().includes(q) ||
      (e.translation && e.translation.toLowerCase().includes(q))
    );
  }, [entries, search]);

  if (!isOpen || !vocabList) return null;

  const handleCopyText = () => {
    const text = formatVocabEntries(entries);
    navigator.clipboard.writeText(text)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(err => console.error('Failed to copy vocabulary list:', err));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[85vh] flex flex-col bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 p-5 border-b border-slate-200 bg-slate-50/70">
          <div className="text-left">
            <h3 className="text-lg font-extrabold text-slate-900 m-0">{vocabList.title}</h3>
            {vocabList.description && (
              <p className="text-xs text-slate-600 mt-1 mb-0">{vocabList.description}</p>
            )}
            <div className="flex flex-wrap gap-1.5 mt-2">
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                {entries.length} {entries.length === 1 ? 'term' : 'terms'}
              </span>
              {vocabList.language && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {vocabList.language}{vocabList.translation_language ? ` → ${vocabList.translation_language}` : ''}
                </span>
              )}
              {vocabList.cefr_level && (
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                  {vocabList.cefr_level}
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer"
            aria-label="Close preview"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 bg-white">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search terms, definitions, or translations..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 focus:outline-none focus:border-teal-400"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied Text' : 'Copy as Text'}
            </button>
            {canEdit && onEditList && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditList(vocabList);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 transition-colors cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit List
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 bg-slate-50/40">
          {filteredEntries.length === 0 ? (
            <p className="text-center text-sm text-slate-500 py-8">
              {entries.length === 0 ? 'This vocabulary list has no terms yet.' : 'No terms match your search.'}
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold uppercase text-slate-500">
                    <th className="py-2.5 px-3 w-10">#</th>
                    <th className="py-2.5 px-3">Term</th>
                    <th className="py-2.5 px-3">Definition</th>
                    <th className="py-2.5 px-3">Translation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((entry, idx) => {
                    const isActive = tts.isSpeaking && tts.speakingId === entry.id;
                    return (
                    <tr key={entry.id || idx} className={isActive ? 'bg-teal-50/70' : 'hover:bg-slate-50/70'}>
                      <td className="py-2.5 px-3 text-xs text-slate-400 font-medium">{idx + 1}</td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => tts.speak({ text: entry.term, audioUrl: entry.audioUrl, id: entry.id })}
                            className={`p-1.5 rounded-full border transition-colors cursor-pointer shrink-0 ${
                              isActive
                                ? 'bg-teal-200 border-teal-400 text-teal-900'
                                : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-teal-100 hover:text-teal-800 hover:border-teal-300'
                            }`}
                            title="Pronounce term"
                            aria-label={`Pronounce ${entry.term}`}
                          >
                            <Volume2 className="w-3.5 h-3.5" />
                          </button>
                          <span>{entry.term}</span>
                          {entry.audioUrl && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
                              MP3
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{entry.definition}</td>
                      <td className="py-2.5 px-3 text-indigo-700 font-medium">
                        {entry.translation || <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
