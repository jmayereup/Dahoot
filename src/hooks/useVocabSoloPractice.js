import { useState, useCallback } from 'react';
import { normalizeVocabEntries } from '../utils/vocabParser';
import { shuffleArray } from '../utils/shuffle';

export function useVocabSoloPractice(setView) {
  const [vocabList, setVocabList] = useState(null);
  const [soloMode, setSoloMode] = useState('flashcards'); // 'flashcards' | 'match' | 'write'
  const [soloConfig, setSoloConfig] = useState({
    direction: 'def_to_term',
    showTranslationHint: true,
    randomize: true,
    maxQuestions: 0
  });
  const [sessionEntries, setSessionEntries] = useState([]);
  const [sessionKey, setSessionKey] = useState(0);

  const prepareEntries = useCallback((list, config) => {
    let entries = normalizeVocabEntries(list?.entries);
    if (config.direction === 'term_to_trans' || config.direction === 'trans_to_term') {
      const withTrans = entries.filter(e => Boolean(e.translation));
      if (withTrans.length > 0) entries = withTrans;
    }
    if (config.randomize !== false) {
      entries = shuffleArray(entries);
    }
    if (config.maxQuestions && config.maxQuestions > 0) {
      entries = entries.slice(0, config.maxQuestions);
    }
    return entries;
  }, []);

  const startVocabSoloMode = useCallback((list, mode, config = {}) => {
    if (!list) return;
    const mergedConfig = {
      direction: config.direction || 'def_to_term',
      showTranslationHint: config.showTranslationHint !== false,
      randomize: config.randomize !== false,
      maxQuestions: parseInt(config.maxQuestions, 10) || 0
    };
    const prepared = prepareEntries(list, mergedConfig);
    if (prepared.length === 0) return;

    setVocabList(list);
    setSoloMode(mode);
    setSoloConfig(mergedConfig);
    setSessionEntries(prepared);
    setSessionKey(prev => prev + 1);
    setView('vocabSolo');
  }, [prepareEntries, setView]);

  const switchSoloMode = useCallback((nextMode) => {
    if (!vocabList) return;
    const prepared = prepareEntries(vocabList, soloConfig);
    setSoloMode(nextMode);
    setSessionEntries(prepared);
    setSessionKey(prev => prev + 1);
  }, [vocabList, soloConfig, prepareEntries]);

  const restartSoloSession = useCallback(() => {
    if (!vocabList) return;
    const prepared = prepareEntries(vocabList, soloConfig);
    setSessionEntries(prepared);
    setSessionKey(prev => prev + 1);
  }, [vocabList, soloConfig, prepareEntries]);

  const exitVocabSolo = useCallback(() => {
    setView('vocabSetup');
  }, [setView]);

  return {
    vocabList,
    soloMode,
    soloConfig,
    sessionEntries,
    sessionKey,
    startVocabSoloMode,
    switchSoloMode,
    restartSoloSession,
    exitVocabSolo
  };
}
