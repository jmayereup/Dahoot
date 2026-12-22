import { ArrowLeft, Layers, Grid2X2, Keyboard, CheckCircle2 } from 'lucide-react';
import { VocabFlashcards } from './VocabFlashcards';
import { VocabMatchGame } from './VocabMatchGame';
import { VocabWriteMode } from './VocabWriteMode';
import { GameMusicController } from './GameMusicController';
import { SfxToggleButton } from './SfxToggleButton';
import { VocabTtsControls, WebViewTtsBanner } from './VocabTtsControls';
import { useVocabTts } from '../hooks/useVocabTts';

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
  const tts = useVocabTts({
    language: vocabList?.language || 'English',
    defaultAutoSpeak: true
  });

  if (!vocabList) return null;

  const canMatchOrQuiz = (vocabList.entries || []).length >= 2;
  const allHaveMp3 = sessionEntries.length > 0 && sessionEntries.every(e => Boolean(e.audioUrl));

  const handleExit = () => {
    tts.stop();
    onExit();
  };

  const handleSwitchMode = (nextMode) => {
    tts.stop();
    onSwitchMode(nextMode);
  };

  const handleStartQuiz = () => {
    tts.stop();
    onStartQuizMode(vocabList, soloConfig);
  };

  const handleRestart = () => {
    tts.stop();
    onRestart();
  };

  return (
    <div className="app-container">
      <GameMusicController gameStatus="QUESTION" startPaused={true} />
      <div className="w-full max-w-3xl mx-auto mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleExit}
          className="inline-flex items-center gap-2 text-sm font-semibold text-slate-600 hover:text-teal-600 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to {vocabList.title}
        </button>

        <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
          <button
            type="button"
            onClick={() => handleSwitchMode('flashcards')}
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
            onClick={() => handleSwitchMode('match')}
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
            onClick={handleStartQuiz}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 hover:text-rose-600 transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Mastery Quiz
          </button>
          <button
            type="button"
            onClick={() => handleSwitchMode('write')}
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

        <div className="inline-flex flex-wrap items-center gap-1.5">
          <VocabTtsControls tts={tts} allHaveMp3={allHaveMp3} />
          <SfxToggleButton />
        </div>
      </div>

      <WebViewTtsBanner tts={tts} hasMissingMp3={!allHaveMp3} />

      {tts.audioError && (
        <div className="w-full max-w-xl mx-auto mb-3 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium text-center">
          {tts.audioError}
        </div>
      )}

      {soloMode === 'flashcards' && (
        <VocabFlashcards
          key={`fc_${sessionKey}`}
          entries={sessionEntries}
          language={vocabList.language}
          direction={soloConfig.direction}
          showTranslationHint={soloConfig.showTranslationHint}
          tts={tts}
          onRestart={handleRestart}
          onSwitchMode={handleSwitchMode}
        />
      )}

      {soloMode === 'match' && (
        <VocabMatchGame
          key={`match_${sessionKey}`}
          entries={sessionEntries}
          direction={soloConfig.direction}
          showTranslationHint={soloConfig.showTranslationHint}
          tts={tts}
          onRestart={handleRestart}
          onSwitchMode={handleSwitchMode}
        />
      )}

      {soloMode === 'write' && (
        <VocabWriteMode
          key={`write_${sessionKey}`}
          entries={sessionEntries}
          showTranslationHint={soloConfig.showTranslationHint}
          tts={tts}
          onRestart={handleRestart}
          onSwitchMode={handleSwitchMode}
        />
      )}
    </div>
  );
}
