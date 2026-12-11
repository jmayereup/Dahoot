import { useState, useEffect, useMemo } from 'react';
import { RotateCcw, Trophy, Clock, Flame } from 'lucide-react';
import { shuffleArray } from '../utils/shuffle';

const BATCH_SIZE = 6;

function buildBatchTiles(batchEntries, direction, showTranslationHint) {
  const tiles = [];
  batchEntries.forEach(entry => {
    tiles.push({
      uid: `term_${entry.id}`,
      pairId: entry.id,
      kind: 'term',
      label: entry.term
    });

    let rightLabel = entry.definition;
    if (direction === 'term_to_trans' && entry.translation) {
      rightLabel = entry.translation;
    } else if (showTranslationHint && entry.translation) {
      rightLabel = `${entry.definition} (${entry.translation})`;
    }

    tiles.push({
      uid: `def_${entry.id}`,
      pairId: entry.id,
      kind: 'def',
      label: rightLabel
    });
  });
  return shuffleArray(tiles);
}

export function VocabMatchGame({
  entries = [],
  direction = 'def_to_term',
  showTranslationHint = true,
  onRestart,
  onSwitchMode
}) {
  const batches = useMemo(() => {
    const out = [];
    for (let i = 0; i < entries.length; i += BATCH_SIZE) {
      out.push(entries.slice(i, i + BATCH_SIZE));
    }
    return out;
  }, [entries]);

  const [batchIdx, setBatchIdx] = useState(0);
  const [tiles, setTiles] = useState([]);
  const [selectedTile, setSelectedTile] = useState(null);
  const [matchedIds, setMatchedIds] = useState(() => new Set());
  const [mismatchUids, setMismatchUids] = useState([]);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [penaltyMs, setPenaltyMs] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    setBatchIdx(0);
    setSelectedTile(null);
    setMatchedIds(new Set());
    setMismatchUids([]);
    setElapsedMs(0);
    setPenaltyMs(0);
    setMistakes(0);
    setStreak(0);
    setBestStreak(0);
    setCompleted(false);
    if (batches.length > 0) {
      setTiles(buildBatchTiles(batches[0], direction, showTranslationHint));
    } else {
      setTiles([]);
    }
  }, [batches, direction, showTranslationHint]);

  useEffect(() => {
    if (completed || tiles.length === 0) return;
    const id = setInterval(() => {
      setElapsedMs(prev => prev + 100);
    }, 100);
    return () => clearInterval(id);
  }, [completed, tiles.length]);

  const handleTileClick = (tile) => {
    if (matchedIds.has(tile.pairId) || mismatchUids.length > 0 || completed) return;

    if (!selectedTile) {
      setSelectedTile(tile);
      return;
    }

    if (selectedTile.uid === tile.uid) {
      setSelectedTile(null);
      return;
    }

    if (selectedTile.pairId === tile.pairId && selectedTile.kind !== tile.kind) {
      const nextMatched = new Set(matchedIds);
      nextMatched.add(tile.pairId);
      setMatchedIds(nextMatched);
      setSelectedTile(null);

      const nextStreak = streak + 1;
      setStreak(nextStreak);
      setBestStreak(prev => Math.max(prev, nextStreak));

      const currentBatch = batches[batchIdx] || [];
      if (nextMatched.size >= currentBatch.length) {
        const nextBatchIdx = batchIdx + 1;
        if (nextBatchIdx < batches.length) {
          setTimeout(() => {
            setBatchIdx(nextBatchIdx);
            setMatchedIds(new Set());
            setTiles(buildBatchTiles(batches[nextBatchIdx], direction, showTranslationHint));
          }, 350);
        } else {
          setCompleted(true);
        }
      }
    } else {
      setMismatchUids([selectedTile.uid, tile.uid]);
      setSelectedTile(null);
      setMistakes(m => m + 1);
      setPenaltyMs(p => p + 2000);
      setStreak(0);
      setTimeout(() => {
        setMismatchUids([]);
      }, 450);
    }
  };

  const totalSeconds = ((elapsedMs + penaltyMs) / 1000).toFixed(1);
  const totalAttempts = entries.length + mistakes;
  const accuracy = totalAttempts > 0 ? Math.round((entries.length / totalAttempts) * 100) : 100;

  if (completed) {
    return (
      <div className="panel animate-pop-in text-center" style={{ maxWidth: 560 }}>
        <div className="w-16 h-16 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center mx-auto mb-4">
          <Trophy className="w-8 h-8" />
        </div>
        <h2 className="mb-2">All Pairs Matched!</h2>
        <p className="text-slate-600 text-sm mb-6">
          Cleared <strong>{entries.length}</strong> pairs across {batches.length} {batches.length === 1 ? 'round' : 'rounds'}.
        </p>

        <div className="grid grid-cols-3 gap-3 mb-6">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Time (+Penalty)</div>
            <div className="text-xl font-extrabold text-indigo-700">{totalSeconds}s</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Accuracy</div>
            <div className="text-xl font-extrabold text-emerald-600">{accuracy}%</div>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-xs font-bold text-slate-500">Best Streak</div>
            <div className="text-xl font-extrabold text-amber-600">{bestStreak}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 justify-center">
          <button
            type="button"
            onClick={onRestart}
            className="btn btn-primary inline-flex items-center justify-center gap-2"
            style={{ width: 'auto', minWidth: 160 }}
          >
            <RotateCcw className="w-4 h-4" />
            Play Again
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('write')}
            className="btn btn-secondary"
            style={{ width: 'auto', minWidth: 160 }}
          >
            Try Type &amp; Recall →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full max-w-3xl mx-auto">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-600 bg-white/80 px-4 py-2.5 rounded-xl border border-slate-200">
        <span>Round {batchIdx + 1} of {batches.length}</span>
        <div className="flex items-center gap-4">
          <span className="inline-flex items-center gap-1 text-indigo-700">
            <Clock className="w-3.5 h-3.5" />
            {totalSeconds}s {penaltyMs > 0 && <span className="text-rose-500">(+{penaltyMs / 1000}s)</span>}
          </span>
          <span className="inline-flex items-center gap-1 text-amber-600">
            <Flame className="w-3.5 h-3.5" />
            Streak: {streak}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {tiles.map(tile => {
          const isMatched = matchedIds.has(tile.pairId);
          const isSelected = selectedTile?.uid === tile.uid;
          const isMismatch = mismatchUids.includes(tile.uid);

          let cardClass = 'bg-white border-slate-200 text-slate-800 hover:border-indigo-300 hover:shadow-sm';
          if (isMatched) {
            cardClass = 'bg-emerald-50 border-emerald-300 text-emerald-700 opacity-35 pointer-events-none scale-95';
          } else if (isMismatch) {
            cardClass = 'bg-rose-50 border-rose-400 text-rose-800 animate-shake';
          } else if (isSelected) {
            cardClass = 'bg-indigo-50 border-indigo-500 text-indigo-900 ring-2 ring-indigo-300';
          }

          return (
            <button
              key={tile.uid}
              type="button"
              onClick={() => handleTileClick(tile)}
              disabled={isMatched}
              className={`min-h-[96px] p-3 rounded-2xl border-2 transition-all flex flex-col items-center justify-center text-center cursor-pointer ${cardClass}`}
            >
              <span className={`text-[10px] font-extrabold uppercase tracking-wider mb-1 ${
                tile.kind === 'term' ? 'text-teal-600' : 'text-slate-400'
              }`}>
                {tile.kind === 'term' ? 'Term' : 'Meaning'}
              </span>
              <span className={`leading-snug ${
                tile.kind === 'term' ? 'font-extrabold text-base' : 'font-medium text-xs sm:text-sm'
              }`}>
                {tile.label}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
