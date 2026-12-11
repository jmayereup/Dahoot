import { normalizeVocabEntries } from '../utils/vocabParser';

export function VocabCard({ vocabList, onClick, currentUser, userInfo }) {
  const entries = normalizeVocabEntries(vocabList?.entries);
  const translationCount = entries.filter(e => Boolean(e.translation)).length;

  const creatorName = vocabList.creator ? vocabList.creator.toLowerCase().trim() : '';
  const myDahootUsername = userInfo?.dahoot_username ? userInfo.dahoot_username.toLowerCase().trim() : '';
  const myName = currentUser?.name ? currentUser.name.toLowerCase().trim() : '';
  const myEmail = currentUser?.email ? currentUser.email.toLowerCase().trim() : '';
  const myUsername = currentUser?.username ? currentUser.username.toLowerCase().trim() : '';

  const isMine =
    (myDahootUsername && creatorName === myDahootUsername) ||
    (myName && creatorName === myName) ||
    (myEmail && creatorName === myEmail) ||
    (myUsername && creatorName === myUsername) ||
    (currentUser?.id && creatorName === currentUser.id);

  const displayCreator = isMine && userInfo?.dahoot_username ? userInfo.dahoot_username : vocabList.creator;

  return (
    <div
      onClick={onClick}
      className="group relative p-4 rounded-xl border-2 border-slate-200 bg-white cursor-pointer transition-all hover:border-teal-400 hover:shadow-md hover:-translate-y-0.5"
    >
      <span className="absolute top-3 right-3 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-100 text-teal-700 opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
        Practice →
      </span>
      <h3 className="font-bold text-slate-800 text-sm mb-1.5 pr-16">{vocabList.title}</h3>
      {vocabList.description && (
        <p className="text-xs text-slate-600 mb-2 line-clamp-2">{vocabList.description}</p>
      )}
      <div className="flex flex-wrap gap-1.5">
        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 border border-teal-200">
          🔤 {entries.length} {entries.length === 1 ? 'term' : 'terms'}
        </span>
        {translationCount > 0 && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
            🌐 {vocabList.translation_language ? `${vocabList.language} → ${vocabList.translation_language}` : `${translationCount} translated`}
          </span>
        )}
        {vocabList.subject && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            📚 {vocabList.subject}
          </span>
        )}
        {vocabList.cefr_level && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            🎓 {vocabList.cefr_level}
          </span>
        )}
        {vocabList.creator && (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
            👤 {displayCreator}
          </span>
        )}
      </div>
    </div>
  );
}
