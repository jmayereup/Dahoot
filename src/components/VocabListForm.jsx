import { useState, useMemo, useRef } from 'react';
import { Plus, Trash2, AlertTriangle, CheckCircle2, FileText, Table2, Volume2 } from 'lucide-react';
import { parseVocabText, formatVocabEntries, normalizeVocabEntries } from '../utils/vocabParser';
import { VocabAudioGenModal } from './VocabAudioGenModal';

export function VocabListForm({
  editingList = null,
  availableSubjects = [],
  availableCefrLevels = [],
  availableLanguages = [],
  currentUser = null,
  userInfo = null,
  loading = false,
  error = '',
  onSubmit,
  onCancel
}) {
  const creatorOptions = useMemo(() => {
    return Array.from(new Set([
      editingList?.creator,
      userInfo?.dahoot_username,
      currentUser?.name,
      currentUser?.email
    ].filter(Boolean)));
  }, [editingList?.creator, userInfo?.dahoot_username, currentUser?.name, currentUser?.email]);

  const [title, setTitle] = useState(editingList?.title || '');
  const [description, setDescription] = useState(editingList?.description || '');
  const [creator, setCreator] = useState(
    editingList?.creator || creatorOptions[0] || 'Teacher'
  );
  const [language, setLanguage] = useState(editingList?.language || availableLanguages[0] || 'English');
  const [translationLanguage, setTranslationLanguage] = useState(editingList?.translation_language || '');
  const [cefrLevel, setCefrLevel] = useState(editingList?.cefr_level || availableCefrLevels[2] || availableCefrLevels[0] || 'B1');
  const [subject, setSubject] = useState(editingList?.subject || availableSubjects[2] || availableSubjects[0] || 'English');

  const initialEntries = useMemo(() => normalizeVocabEntries(editingList?.entries), [editingList]);
  const initialRaw = editingList?.raw_text || (initialEntries.length > 0 ? formatVocabEntries(initialEntries) : '');

  const audioUrlByTermRef = useRef(null);
  if (audioUrlByTermRef.current === null) {
    const map = new Map();
    initialEntries.forEach(e => {
      if (e.term && e.audioUrl) {
        map.set(e.term.toLowerCase().trim(), e.audioUrl);
      }
    });
    audioUrlByTermRef.current = map;
  }

  const [audioVersion, setAudioVersion] = useState(0);
  const [isAudioGenOpen, setIsAudioGenOpen] = useState(false);

  const isAdmin = Boolean(
    currentUser?.isAdmin ||
    currentUser?.role === 'admin' ||
    userInfo?.role === 'ADMIN'
  );

  const [editorTab, setEditorTab] = useState('text'); // 'text' | 'rows'
  const [rawText, setRawText] = useState(initialRaw);
  const [rowEntries, setRowEntries] = useState(() =>
    initialEntries.length > 0
      ? initialEntries
      : [{ id: 'row_0', term: '', definition: '', translation: '' }]
  );

  const parsed = useMemo(() => parseVocabText(rawText), [rawText]);

  const activeEntries = useMemo(() => {
    const map = audioUrlByTermRef.current;
    const base = editorTab === 'text'
      ? parsed.entries
      : rowEntries
          .map((r, idx) => ({
            id: r.id || `v_${idx}`,
            term: (r.term || '').trim(),
            definition: (r.definition || '').trim(),
            translation: (r.translation || '').trim(),
            audioUrl: r.audioUrl || ''
          }))
          .filter(r => r.term && r.definition);

    return base.map(entry => {
      const preservedUrl = entry.audioUrl || map.get(entry.term.toLowerCase().trim()) || '';
      return preservedUrl ? { ...entry, audioUrl: preservedUrl } : { id: entry.id, term: entry.term, definition: entry.definition, translation: entry.translation };
    });
    // audioVersion triggers recomputation after generating or clearing MP3s
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editorTab, parsed.entries, rowEntries, audioVersion]);

  const switchToRows = () => {
    const map = audioUrlByTermRef.current;
    const nextRows = parsed.entries.length > 0
      ? parsed.entries.map(e => {
          const url = e.audioUrl || map.get(e.term.toLowerCase().trim()) || '';
          return url ? { ...e, audioUrl: url } : { ...e };
        })
      : [{ id: `row_${Date.now()}`, term: '', definition: '', translation: '' }];
    setRowEntries(nextRows);
    setEditorTab('rows');
  };

  const switchToText = () => {
    const map = audioUrlByTermRef.current;
    rowEntries.forEach(r => {
      if (r.term && r.audioUrl) {
        map.set(r.term.toLowerCase().trim(), r.audioUrl);
      }
    });
    const validRows = rowEntries.filter(r => (r.term || '').trim() || (r.definition || '').trim());
    if (validRows.length > 0) {
      setRawText(formatVocabEntries(validRows));
    }
    setEditorTab('text');
  };

  const handleApplyAudioEntries = async (updatedEntries) => {
    const map = new Map();
    updatedEntries.forEach(e => {
      if (e.term && e.audioUrl) {
        map.set(e.term.toLowerCase().trim(), e.audioUrl);
      }
    });
    audioUrlByTermRef.current = map;
    setRowEntries(prev =>
      prev.map(row => {
        const key = (row.term || '').toLowerCase().trim();
        const url = key ? map.get(key) : '';
        if (url) return { ...row, audioUrl: url };
        const { audioUrl: _removed, ...rest } = row;
        return rest;
      })
    );
    setAudioVersion(v => v + 1);
  };

  const handleRowChange = (index, field, value) => {
    setRowEntries(prev => prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row)));
  };

  const handleAddRow = () => {
    setRowEntries(prev => [...prev, { id: `row_${Date.now()}_${prev.length}`, term: '', definition: '', translation: '' }]);
  };

  const handleRemoveRow = (index) => {
    setRowEntries(prev => {
      const next = prev.filter((_, idx) => idx !== index);
      return next.length > 0 ? next : [{ id: `row_${Date.now()}`, term: '', definition: '', translation: '' }];
    });
  };

  const hasTextErrors = editorTab === 'text' && parsed.errors.length > 0;
  const canSave = title.trim().length > 0 && activeEntries.length > 0 && !hasTextErrors && !loading;

  const handleFormSubmit = (e) => {
    e.preventDefault();
    if (!canSave) return;
    const finalRawText = editorTab === 'text' ? rawText : formatVocabEntries(activeEntries);
    onSubmit({
      title: title.trim(),
      description: description.trim(),
      creator,
      language,
      translation_language: translationLanguage.trim(),
      cefr_level: cefrLevel,
      subject,
      entries: activeEntries,
      raw_text: finalRawText
    });
  };

  return (
    <div className="panel panel-large animate-join-focus" style={{ textAlign: 'left' }}>
      <div style={{ marginBottom: 20 }}>
        <h2>{editingList ? 'Edit Vocabulary List' : 'Create Vocabulary List'}</h2>
        <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
          Paste vocabulary lines in <code>term: concise definition (translation)</code> format or edit term by term.
        </p>
      </div>

      {error && (
        <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
          {error}
        </div>
      )}

      <form onSubmit={handleFormSubmit}>
        <div className="form-group">
          <label className="form-label">List Title *</label>
          <input
            type="text"
            className="form-input"
            placeholder="e.g. Unit 4: Environment & Climate"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            disabled={loading}
            maxLength={100}
            autoFocus
            required
          />
        </div>

        <div className="form-group">
          <label className="form-label">Description</label>
          <textarea
            className="form-input"
            placeholder="Short summary of the topic or grade/unit..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            disabled={loading}
            maxLength={500}
            rows={2}
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-5">
          <div className="form-group m-0">
            <label className="form-label">Creator *</label>
            <select
              className="form-input cursor-pointer"
              value={creator}
              onChange={(e) => setCreator(e.target.value)}
              disabled={loading}
            >
              {creatorOptions.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>

          <div className="form-group m-0">
            <label className="form-label">Term Language *</label>
            <select
              className="form-input cursor-pointer"
              value={language}
              onChange={(e) => setLanguage(e.target.value)}
              disabled={loading}
            >
              {availableLanguages.map(lang => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>

          <div className="form-group m-0">
            <label className="form-label">Translation Language (Optional)</label>
            <select
              className="form-input cursor-pointer"
              value={translationLanguage}
              onChange={(e) => setTranslationLanguage(e.target.value)}
              disabled={loading}
            >
              <option value="">None / Mixed</option>
              {availableLanguages.map(lang => (
                <option key={lang} value={lang}>{lang}</option>
              ))}
            </select>
          </div>

          <div className="form-group m-0">
            <label className="form-label">CEFR Level *</label>
            <select
              className="form-input cursor-pointer"
              value={cefrLevel}
              onChange={(e) => setCefrLevel(e.target.value)}
              disabled={loading}
            >
              {availableCefrLevels.map(lvl => (
                <option key={lvl} value={lvl}>{lvl}</option>
              ))}
            </select>
          </div>

          <div className="form-group m-0 sm:col-span-2 lg:col-span-2">
            <label className="form-label">Subject *</label>
            <select
              className="form-input cursor-pointer"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              disabled={loading}
            >
              {availableSubjects.map(sub => (
                <option key={sub} value={sub}>{sub}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Editor Mode Switcher */}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <div className="inline-flex rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={switchToText}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                editorTab === 'text'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Paste Text
            </button>
            <button
              type="button"
              onClick={switchToRows}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                editorTab === 'rows'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Row Editor
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
              {activeEntries.length} {activeEntries.length === 1 ? 'term' : 'terms'} ready
            </span>
            {activeEntries.filter(e => e.translation).length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                {activeEntries.filter(e => e.translation).length} with translation
              </span>
            )}
            {activeEntries.filter(e => e.audioUrl).length > 0 && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                🔊 {activeEntries.filter(e => e.audioUrl).length}/{activeEntries.length} MP3
              </span>
            )}
            {isAdmin && activeEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setIsAudioGenOpen(true)}
                className="px-2.5 py-1 rounded-full bg-teal-600 hover:bg-teal-700 text-white font-bold transition-colors cursor-pointer"
              >
                🎙️ Generate MP3 Audio
              </button>
            )}
          </div>
        </div>

        {editorTab === 'text' ? (
          <div className="space-y-4 mb-6">
            <div>
              <label className="form-label flex justify-between items-center">
                <span>Vocabulary Lines *</span>
                <span className="text-[11px] font-normal text-slate-500">
                  Format: <code>term: concise definition (translation)</code> — translation is optional
                </span>
              </label>
              <textarea
                className="form-input font-mono text-sm leading-relaxed"
                rows={8}
                value={rawText}
                onChange={(e) => setRawText(e.target.value)}
                disabled={loading}
                placeholder={
                  'resilient: able to recover quickly from difficulties (ยืดหยุ่น/ฟื้นตัวเร็ว)\n' +
                  'ephemeral: lasting for a very short time (ชั่วคราว)\n' +
                  'ubiquitous: present or found everywhere (มีอยู่ทุกหนทุกแห่ง)'
                }
              />
            </div>

            {parsed.errors.length > 0 && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Fix {parsed.errors.length} formatting {parsed.errors.length === 1 ? 'issue' : 'issues'} before saving:
                </div>
                <ul className="list-disc pl-5 space-y-0.5 m-0">
                  {parsed.errors.map((errItem, idx) => (
                    <li key={idx}>
                      <strong>Line {errItem.line}:</strong> {errItem.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {parsed.warnings.length > 0 && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Warnings ({parsed.warnings.length}):
                </div>
                <ul className="list-disc pl-5 space-y-0.5 m-0">
                  {parsed.warnings.map((w, idx) => (
                    <li key={idx}>
                      <strong>Line {w.line}:</strong> {w.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {parsed.entries.length > 0 && (
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-bold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    Parsed Preview ({parsed.entries.length} entries)
                  </span>
                </div>
                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50/60 border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 px-3 w-8">#</th>
                        <th className="py-2 px-3">Term</th>
                        <th className="py-2 px-3">Definition</th>
                        <th className="py-2 px-3">Translation</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {parsed.entries.map((entry, idx) => {
                        const hasMp3 = Boolean(entry.audioUrl || audioUrlByTermRef.current?.get(entry.term.toLowerCase().trim()));
                        return (
                        <tr key={entry.id}>
                          <td className="py-1.5 px-3 text-slate-400">{idx + 1}</td>
                          <td className="py-1.5 px-3 font-bold text-slate-800">
                            <span className="inline-flex items-center gap-1.5">
                              {entry.term}
                              {hasMp3 && <Volume2 className="w-3 h-3 text-emerald-600" title="MP3 audio ready" />}
                            </span>
                          </td>
                          <td className="py-1.5 px-3 text-slate-700">{entry.definition}</td>
                          <td className="py-1.5 px-3 text-indigo-700">{entry.translation || '—'}</td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-2.5 mb-6">
            {rowEntries.map((row, idx) => (
              <div
                key={row.id || idx}
                className="grid grid-cols-1 md:grid-cols-[1fr_1.6fr_1fr_auto] gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 items-center"
              >
                <input
                  type="text"
                  className="form-input text-sm py-1.5"
                  placeholder="Term *"
                  value={row.term}
                  onChange={(e) => handleRowChange(idx, 'term', e.target.value)}
                  disabled={loading}
                />
                <input
                  type="text"
                  className="form-input text-sm py-1.5"
                  placeholder="Concise definition *"
                  value={row.definition}
                  onChange={(e) => handleRowChange(idx, 'definition', e.target.value)}
                  disabled={loading}
                />
                <input
                  type="text"
                  className="form-input text-sm py-1.5"
                  placeholder="Translation (optional)"
                  value={row.translation}
                  onChange={(e) => handleRowChange(idx, 'translation', e.target.value)}
                  disabled={loading}
                />
                <div className="flex items-center gap-1 justify-self-end">
                  {row.audioUrl && (
                    <span className="p-1.5 text-emerald-600" title="MP3 audio ready">
                      <Volume2 className="w-3.5 h-3.5" />
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveRow(idx)}
                    className="p-2 rounded-lg text-rose-500 hover:bg-rose-100 transition-colors cursor-pointer"
                    title="Remove row"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Term Row
            </button>
          </div>
        )}

        <div className="flex flex-wrap gap-3 justify-end pt-4 border-t border-slate-200">
          <button
            type="button"
            className="btn btn-secondary"
            style={{ width: 'auto', minWidth: 120 }}
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: 'auto', minWidth: 160 }}
            disabled={!canSave}
          >
            {loading ? 'Saving...' : (editingList ? 'Save Vocabulary List' : 'Create Vocabulary List')}
          </button>
        </div>
      </form>

      <VocabAudioGenModal
        isOpen={isAudioGenOpen}
        onClose={() => setIsAudioGenOpen(false)}
        vocabTitle={title.trim() || 'Vocabulary List'}
        language={language}
        entries={activeEntries}
        onApplyEntries={handleApplyAudioEntries}
        saving={loading}
      />
    </div>
  );
}
