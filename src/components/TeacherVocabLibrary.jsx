import { ChevronLeft, ChevronRight } from 'lucide-react';
import { UserStatusBar } from './UserStatusBar';
import { useGameFilters } from '../hooks/useGameFilters';
import { EnhancedGameFilters } from './EnhancedGameFilters';
import { normalizeVocabEntries } from '../utils/vocabParser';

function TeacherVocabCard({
  vocabList,
  canEdit,
  canDelete,
  onEdit,
  onPreview,
  onDuplicate,
  onDelete,
  onShare,
  onHost,
  copiedVocabId,
  userInfo,
  currentUser
}) {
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
    <div className="game-card animate-pop-in">
      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8, marginBottom: 4 }}>
          <h3 style={{ margin: 0, color: 'var(--text-primary)', fontSize: '1.25rem', fontWeight: 800 }}>
            {vocabList.title}
          </h3>
          <span className="game-tag">
            {entries.length} {entries.length === 1 ? 'term' : 'terms'}
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, margin: '8px 0 12px 0' }}>
          {vocabList.subject && <span className="game-tag">📚 {vocabList.subject}</span>}
          {vocabList.cefr_level && <span className="game-tag">🎓 {vocabList.cefr_level}</span>}
          {vocabList.language && (
            <span className="game-tag">
              🗣️ {vocabList.language}{vocabList.translation_language ? ` → ${vocabList.translation_language}` : ''}
            </span>
          )}
          {translationCount > 0 && <span className="game-tag">🌐 {translationCount} translated</span>}
          {vocabList.creator && <span className="game-tag">👤 {displayCreator}</span>}
        </div>

        <p style={{
          color: 'var(--text-secondary)',
          fontSize: '0.9rem',
          margin: 0,
          lineHeight: '1.4',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
          overflow: 'hidden'
        }}>
          {vocabList.description || <em>No description provided.</em>}
        </p>
      </div>

      <div className="flex flex-col gap-2 mt-3.5">
        <div className="grid grid-cols-2 gap-2">
          {onHost ? (
            <>
              <button
                className="btn-card-action btn-card-action-primary py-2 text-xs font-semibold"
                onClick={(e) => { e.stopPropagation(); onHost(vocabList.id); }}
              >
                🚀 Host / Practice
              </button>
              <button
                className="btn-card-action btn-card-action-secondary py-2 text-xs font-semibold"
                onClick={(e) => { e.stopPropagation(); onPreview(vocabList); }}
              >
                📋 Preview
              </button>
            </>
          ) : (
            <button
              className="btn-card-action btn-card-action-secondary py-2 text-xs font-semibold col-span-2"
              onClick={(e) => { e.stopPropagation(); onPreview(vocabList); }}
            >
              📋 View Terms
            </button>
          )}
        </div>

        <div className={
          canEdit(vocabList)
            ? (canDelete(vocabList) ? 'grid grid-cols-[1fr_1fr_1fr_40px] gap-1.5' : 'grid grid-cols-[1fr_1fr_1fr] gap-1.5')
            : 'grid grid-cols-[1fr_1fr] gap-1.5'
        }>
          {canEdit(vocabList) && (
            <button
              className="btn-card-action btn-card-action-secondary py-1.5 px-1 text-[11px] font-semibold"
              onClick={(e) => onEdit(vocabList, e)}
              title="Edit vocabulary list"
            >
              ✏️ Edit
            </button>
          )}
          <button
            className="btn-card-action btn-card-action-secondary py-1.5 px-1 text-[11px] font-semibold"
            onClick={(e) => onDuplicate(vocabList, e)}
          >
            📋 Copy
          </button>
          <button
            className="btn-card-action btn-card-action-secondary py-1.5 px-1 text-[11px] font-semibold"
            onClick={(e) => onShare(vocabList, e)}
            title="Copy share link for students or teachers"
          >
            {copiedVocabId === vocabList.id ? '✅ Copied' : '🔗 Share'}
          </button>
          {canDelete(vocabList) && (
            <button
              className="btn-card-action btn-card-action-danger py-1.5 text-xs"
              onClick={(e) => onDelete(vocabList.id, e)}
            >
              🗑️
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function TeacherVocabLibrary({
  vocabLists = [],
  availableSubjects = [],
  availableCefrLevels = [],
  currentUser,
  userInfo,
  userRole,
  canEditList,
  canDeleteList,
  onLogout,
  onProfileOpen,
  onAdminOpen,
  onCreateList,
  onEditList,
  onPreviewList,
  onDuplicateList,
  onDeleteList,
  onShareList,
  onHostList,
  copiedVocabId,
  onBack,
  sectionTabs = null
}) {
  const filters = useGameFilters({
    gamesList: vocabLists,
    currentUser,
    userInfo,
    config: {
      enableSearch: true,
      enableLanguageFilter: true,
      enableCreatorFilter: true,
      enableTabFilter: true,
      itemsPerPage: 9,
      defaultSort: 'newest',
      defaultTab: 'my'
    }
  });

  return (
    <div className="app-container">
      <div className="panel panel-large animate-join-focus">
        <UserStatusBar
          currentUser={currentUser}
          userInfo={userInfo}
          userRole={userRole}
          onProfileOpen={onProfileOpen}
          onAdminOpen={onAdminOpen}
          onLogout={onLogout}
        />

        {sectionTabs}

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, flexWrap: 'wrap', gap: 16 }}>
          <div style={{ textAlign: 'left' }}>
            <h2 style={{ marginBottom: 4 }}>Vocabulary Lists</h2>
            <p style={{ color: 'var(--text-secondary)', margin: 0 }}>
              Create and manage word lists in <code>term: definition (translation)</code> format for classroom and solo practice.
            </p>
          </div>
          <button className="btn btn-primary" onClick={onCreateList} style={{ width: 'auto', minWidth: 190 }}>
            + New Vocabulary List
          </button>
        </div>

        <EnhancedGameFilters
          searchQuery={filters.searchQuery}
          setSearchQuery={filters.setSearchQuery}
          sortBy={filters.sortBy}
          setSortBy={filters.setSortBy}
          filterSubject={filters.filterSubject}
          toggleSubjectFilter={filters.toggleSubjectFilter}
          filterCefr={filters.filterCefr}
          toggleCefrFilter={filters.toggleCefrFilter}
          filterLanguage={filters.filterLanguage}
          toggleLanguageFilter={filters.toggleLanguageFilter}
          filterCreator={filters.filterCreator}
          toggleCreatorFilter={filters.toggleCreatorFilter}
          hasActiveFilters={filters.hasActiveFilters}
          clearFilters={filters.clearFilters}
          availableSubjects={availableSubjects}
          availableCefrLevels={availableCefrLevels}
          uniqueLanguages={filters.uniqueLanguages}
          uniqueCreators={filters.uniqueCreators}
          loading={false}
          enableSearch={true}
          enableLanguageFilter={true}
          enableCreatorFilter={true}
          enableTabFilter={true}
          libraryTab={filters.libraryTab}
          setLibraryTab={filters.setLibraryTab}
          myGamesCount={filters.myGamesCount}
          totalGamesCount={vocabLists.length}
          sortedGamesCount={filters.sortedGames.length}
        />

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20, marginBottom: 32, textAlign: 'left' }}>
          {filters.sortedGames.length === 0 ? (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', padding: '48px 16px', color: 'var(--text-muted)', border: '1px dashed var(--panel-border)', borderRadius: 'var(--radius-md)' }}>
              No vocabulary lists match the selected filters. Clear filters or create a new list.
            </div>
          ) : (
            filters.paginatedGames.map((list) => (
              <TeacherVocabCard
                key={list.id}
                vocabList={list}
                canEdit={canEditList}
                canDelete={canDeleteList}
                onEdit={onEditList}
                onPreview={onPreviewList}
                onDuplicate={onDuplicateList}
                onDelete={onDeleteList}
                onShare={onShareList}
                onHost={onHostList}
                copiedVocabId={copiedVocabId}
                userInfo={userInfo}
                currentUser={currentUser}
              />
            ))
          )}
        </div>

        {filters.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 bg-white/50 px-4 py-3 sm:px-6 mb-6 rounded-xl shadow-xs">
            <div className="flex flex-1 justify-between sm:hidden">
              <button type="button" onClick={() => filters.setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={filters.effectivePage === 1} className="relative inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer">Previous</button>
              <button type="button" onClick={() => filters.setCurrentPage(prev => Math.min(prev + 1, filters.totalPages))} disabled={filters.effectivePage === filters.totalPages} className="relative ml-3 inline-flex items-center rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer">Next</button>
            </div>
            <div className="hidden sm:flex sm:flex-1 sm:items-center sm:justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">
                  Showing <span className="font-semibold text-slate-700">{(filters.effectivePage - 1) * filters.itemsPerPage + 1}</span> to{' '}
                  <span className="font-semibold text-slate-700">{Math.min(filters.effectivePage * filters.itemsPerPage, filters.sortedGames.length)}</span>{' '}
                  of <span className="font-semibold text-slate-700">{filters.sortedGames.length}</span> results
                </p>
              </div>
              <div>
                <nav className="isolate inline-flex -space-x-px rounded-lg border border-slate-200 bg-white shadow-xs" aria-label="Pagination">
                  <button type="button" onClick={() => filters.setCurrentPage(prev => Math.max(prev - 1, 1))} disabled={filters.effectivePage === 1} className="relative inline-flex items-center rounded-l-lg px-2.5 py-1.5 text-slate-400 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer">
                    <span className="sr-only">Previous</span><ChevronLeft className="h-4 w-4" />
                  </button>
                  {filters.getPageNumbers().map((page, idx) => {
                    if (page === '...') {
                      return <span key={`ellipsis-${idx}`} className="relative inline-flex items-center px-3 py-1.5 text-xs font-semibold text-slate-400 border-l border-slate-200 select-none">...</span>;
                    }
                    const isCurrent = page === filters.effectivePage;
                    return (
                      <button
                        key={page}
                        type="button"
                        onClick={() => filters.setCurrentPage(page)}
                        className={`relative inline-flex items-center px-3 py-1.5 text-xs font-semibold transition-all cursor-pointer ${isCurrent ? 'z-10 bg-rose-500 text-white hover:bg-rose-600' : 'text-slate-600 hover:bg-slate-50 border-l border-slate-200'}`}
                      >
                        {page}
                      </button>
                    );
                  })}
                  <button type="button" onClick={() => filters.setCurrentPage(prev => Math.min(prev + 1, filters.totalPages))} disabled={filters.effectivePage === filters.totalPages} className="relative inline-flex items-center rounded-r-lg px-2.5 py-1.5 text-slate-400 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed border-l border-slate-200 transition-all cursor-pointer">
                    <span className="sr-only">Next</span><ChevronRight className="h-4 w-4" />
                  </button>
                </nav>
              </div>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <button className="btn btn-secondary" onClick={onBack} style={{ width: 'auto', minWidth: 200 }}>
            ← Back to Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}
