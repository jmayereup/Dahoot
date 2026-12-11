import { VocabCard } from './VocabCard';
import { PaginationControls } from './PaginationControls';

export function VocabListCardGrid({
  vocabLists = [],
  sortedLists = [],
  paginatedLists = [],
  setCurrentPage,
  effectivePage,
  totalPages,
  getPageNumbers,
  itemsPerPage,
  currentUser,
  userInfo,
  onVocabClick,
}) {
  if (vocabLists.length === 0) {
    return (
      <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '4px 0 20px' }}>
        No vocabulary lists yet. Teachers can add lists in the Teacher Dashboard.
      </p>
    );
  }

  if (sortedLists.length === 0) {
    return (
      <p style={{ color: '#ff4b60', fontSize: '0.85rem', margin: '4px 0 20px' }}>
        No vocabulary lists match your search.
      </p>
    );
  }

  return (
    <>
      <p style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginBottom: '12px' }}>
        Showing {sortedLists.length === 0 ? 0 : (effectivePage - 1) * itemsPerPage + 1}-{Math.min(sortedLists.length, effectivePage * itemsPerPage)} of {sortedLists.length} lists {sortedLists.length < vocabLists.length && `(filtered from ${vocabLists.length} total)`}
      </p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        {paginatedLists.map(list => (
          <VocabCard
            key={list.id}
            vocabList={list}
            onClick={() => onVocabClick(list.id)}
            currentUser={currentUser}
            userInfo={userInfo}
          />
        ))}
      </div>
      {totalPages > 1 && (
        <PaginationControls
          setCurrentPage={setCurrentPage}
          effectivePage={effectivePage}
          totalPages={totalPages}
          getPageNumbers={getPageNumbers}
          totalResults={sortedLists.length}
          itemsPerPage={itemsPerPage}
        />
      )}
    </>
  );
}
