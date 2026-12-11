import { ArrowLeft, Layers, Grid2X2, Keyboard, CheckCircle2 } from 'lucide-react';
import { VocabFlashcards } from './VocabFlashcards';
import { VocabMatchGame } from './VocabMatchGame';
import { VocabWriteMode } from './VocabWriteMode';
import { GameMusicController } from './GameMusicController';
import { SfxToggleButton } from './SfxToggleButton';

export function VocabSoloView({
  vocabList,
  soloMode,
  soloConfig,
  sessionEntries,
  sessionKey,
  onSwitchMode,
  onStartQuizMode,
  onRestart,
  onExit
}) {
  if (!vocabList) return null;

  const canMatchOrQuiz = (vocabList.entries || []).length >= 2;

  return (
    <div className="app-container">
      <GameMusicController gameStatus="QUESTION" startPaused={true} />
      <div className="w-full max-w-3xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-600 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {vocabList.title}
        </button>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => onSwitchMode('flashcards')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              soloMode === 'flashcards'
                ? 'bg-white text-teal-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            Flashcards
          </button>
          <button
            type="button"
            disabled={!canMatchOrQuiz}
            onClick={() => onSwitchMode('match')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              soloMode === 'match'
                ? 'bg-white text-indigo-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Grid2X2 className="w-3.5 h-3.5" />
            Match
          </button>
          <button
            type="button"
            disabled={!canMatchOrQuiz}
            onClick={() => onStartQuizMode(vocabList, soloConfig)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-rose-600 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Mastery Quiz
          </button>
          <button
            type="button"
            onClick={() => onSwitchMode('write')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              soloMode === 'write'
                ? 'bg-white text-amber-700 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            Type &amp; Recall
          </button>
        </div>

        <SfxToggleButton />
      </div>

      {soloMode === 'flashcards' && (
        <VocabFlashcards
          key={`fc_${sessionKey}`}
          entries={sessionEntries}
          language={vocabList.language}
          direction={soloConfig.direction}
          showTranslationHint={soloConfig.showTranslationHint}
          onRestart={onRestart}
          onSwitchMode={onSwitchMode}
        />
      )}

      {soloMode === 'match' && (
        <VocabMatchGame
          key={`match_${sessionKey}`}
          entries={sessionEntries}
          direction={soloConfig.direction}
          showTranslationHint={soloConfig.showTranslationHint}
          onRestart={onRestart}
          onSwitchMode={onSwitchMode}
        />
      )}

      {soloMode === 'write' && (
        <VocabWriteMode
          key={`write_${sessionKey}`}
          entries={sessionEntries}
          showTranslationHint={soloConfig.showTranslationHint}
          onRestart={onRestart}
          onSwitchMode={onSwitchMode}
        />
      )}
    </div>
  );
}
