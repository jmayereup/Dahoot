import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import { Volume2 } from 'lucide-react';
import { OPTION_CLASSES, BUCKET_COLORS } from '../constants';
import { splitCurlyTokens, getCurlyIndex, getCurlyInner, splitBracketTokens, getBlankIndex, getBracketInner } from '../utils/blankParsing';
import { normalizeQuestion, getMcCorrectAnswer, getDragDropCorrect, getDropDownChoices, getDropDownCorrect, getSortingCorrect, isScrambleSentence } from '../utils/questionSchema';
import { useShuffledOptions } from '../hooks/useShuffledOptions';
import { playTap, playChipPlace, playChipRemove, playCardSwipe } from '../utils/soundEffects';

export function QuestionInteraction({
  question,
  questionNumber,
  totalQuestions,
  roundNumber,
  mode,
  onSubmit,
  playerAnswer,
  _isCorrect,
  categorizeIdx: externalCategorizeIdx,
  onCategorizeIdxChange,
  disabled,
  tts = null
}) {
  const type = question?.type || 'MULTIPLE_CHOICE';

  const [sortingPool, setSortingPool] = useState([]);
  const [sortedIndices, setSortedIndices] = useState([]);
  const [placedPoolIndices, setPlacedPoolIndices] = useState([]);
  const [activeBlankIdx, setActiveBlankIdx] = useState(0);
  const [dropdownSelections, setDropdownSelections] = useState([]);
  const [categorizeIdx, setCategorizeIdx] = useState(0);
  const [categoryAssignments, setCategoryAssignments] = useState({});
  const [discussionText, setDiscussionText] = useState('');
  const prefersReducedMotion = useReducedMotion();

  const { mcOptions: shuffledMcOptions, sortingPool: shuffledSortingPool, dragDropChoices: shuffledDragDropChoices, dropDownChoices: shuffledDropDownChoices, categorizeItems: shuffledCategorizeItems, categorizeCategories: shuffledCategorizeCategories } = useShuffledOptions(question, question?.id);

  const effectiveCategorizeIdx = externalCategorizeIdx !== undefined ? externalCategorizeIdx : categorizeIdx;
  const effectiveSetCategorizeIdx = onCategorizeIdxChange || setCategorizeIdx;

  useEffect(() => {
    if (!question) return;
    const n = normalizeQuestion(question);
    if (type === 'SORTING' && n?.options?.correct_sequence) {
      setSortingPool(shuffledSortingPool);
      setSortedIndices([]);
    } else if (type === 'DRAG_DROP' && n?.options) {
      const correctLen = (n.options.answers_in_order || []).length;
      setPlacedPoolIndices(Array(correctLen).fill(null));
      setActiveBlankIdx(0);
    } else if (type === 'DROP_DOWN' && n?.options?.dropdowns) {
      const dropLen = n.options.dropdowns.length;
      setDropdownSelections(Array(dropLen).fill(''));
    } else if (type === 'CATEGORIZE' && n?.options) {
      effectiveSetCategorizeIdx(0);
      setCategoryAssignments({});
    } else if (type === 'DISCUSSION') {
      setDiscussionText('');
    }
  }, [question, type, shuffledSortingPool, effectiveSetCategorizeIdx]);

  const handlePoolItemClick = (idx) => {
    if (sortedIndices.includes(idx)) return;
    playChipPlace();
    setSortedIndices([...sortedIndices, idx]);
  };

  const handleSortedItemClick = (slotIdx) => {
    playChipRemove();
    setSortedIndices(sortedIndices.filter((_, i) => i !== slotIdx));
  };

  const handlePoolWordTap = (poolIdx) => {
    if (placedPoolIndices.includes(poolIdx)) return;
    let fillIdx = activeBlankIdx;
    if (placedPoolIndices[fillIdx] !== null) {
      fillIdx = placedPoolIndices.indexOf(null);
    }
    if (fillIdx !== -1) {
      playChipPlace();
      const updated = [...placedPoolIndices];
      updated[fillIdx] = poolIdx;
      setPlacedPoolIndices(updated);
      const nextEmpty = updated.indexOf(null);
      if (nextEmpty !== -1) {
        setActiveBlankIdx(nextEmpty);
      }
    }
  };

  const handleBlankTap = (blankIdx) => {
    if (placedPoolIndices[blankIdx] !== null) {
      playChipRemove();
      const updated = [...placedPoolIndices];
      updated[blankIdx] = null;
      setPlacedPoolIndices(updated);
      setActiveBlankIdx(blankIdx);
    } else {
      playTap();
      setActiveBlankIdx(blankIdx);
    }
  };

  const handleDropdownChange = (idx, val) => {
    playTap();
    const updated = [...dropdownSelections];
    updated[idx] = val;
    setDropdownSelections(updated);
  };

  const handleCategorizeChoice = (itemName, category) => {
    playCardSwipe();
    const updated = { ...categoryAssignments };
    updated[itemName] = category;
    setCategoryAssignments(updated);
    effectiveSetCategorizeIdx(prev => prev + 1);
  };

  const handleCategorizeReset = () => {
    playChipRemove();
    effectiveSetCategorizeIdx(0);
    setCategoryAssignments({});
  };

  const allCategorized = effectiveCategorizeIdx >= (question?.options?.items?.length || 0);

  const renderPlayerSentenceBlanks = (sentence) => {
    if (!sentence) return '';
    const parts = splitBracketTokens(sentence);
    let sequentialBlank = 0;
    return parts.map((part, idx) => {
      const numericIdx = getBlankIndex(part);
      const inner = getBracketInner(part);
      if (numericIdx !== null || inner) {
        const blankIdx = numericIdx !== null ? numericIdx : sequentialBlank++;
        const poolIdx = placedPoolIndices[blankIdx];
        const word = poolIdx !== null && poolIdx !== undefined ? shuffledDragDropChoices[poolIdx] : null;
        const isActive = blankIdx === activeBlankIdx;
        return (
          <span
            key={idx}
            onClick={() => !disabled && handleBlankTap(blankIdx)}
            className={`player-sentence-blank ${word ? 'filled' : ''} ${isActive && !disabled ? 'active' : ''} ${disabled ? 'opacity-50 cursor-not-allowed pointer-events-none' : ''}`}
          >
            {word || '_____'}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const renderPlayerSentenceDropdowns = (sentence, dropdowns) => {
    if (!sentence || !Array.isArray(dropdowns)) return '';
    const parts = splitCurlyTokens(sentence);
    let sequentialDrop = 0;
    return parts.map((part, idx) => {
      const dropIdx = getCurlyIndex(part);
      const inner = getCurlyInner(part);
      if (dropIdx !== null || inner) {
        const idxToUse = dropIdx !== null ? dropIdx : sequentialDrop++;
        const choices = shuffledDropDownChoices[idxToUse] || getDropDownChoices(question, idxToUse);
        return (
          <select
            key={idx}
            className="player-sentence-select"
            value={dropdownSelections[idxToUse] || ''}
            onChange={(e) => handleDropdownChange(idxToUse, e.target.value)}
            disabled={disabled}
          >
            <option value="">-- Choose --</option>
            {choices.map((choice, cIdx) => (
              <option key={cIdx} value={choice}>{choice}</option>
            ))}
          </select>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const renderFeedbackSentenceBlanks = (sentence, pAnswer) => {
    if (!sentence) return '';
    const correctAnswers = getDragDropCorrect(question) || [];
    const parts = splitBracketTokens(sentence);
    let sequentialBlank = 0;
    return parts.map((part, idx) => {
      const numericIdx = getBlankIndex(part);
      const inner = getBracketInner(part);
      if (numericIdx !== null || inner) {
        const blankIdx = numericIdx !== null ? numericIdx : sequentialBlank++;
        const playerWord = (pAnswer && Array.isArray(pAnswer)) ? pAnswer[blankIdx] : null;
        const correctWord = correctAnswers[blankIdx] || inner || '';
        const isBlankCorrect = playerWord === correctWord;
        return (
          <span
            key={idx}
            className={`player-sentence-blank feedback-blank ${playerWord ? (isBlankCorrect ? 'correct' : 'incorrect') : 'unanswered'}`}
            style={{ cursor: 'default' }}
          >
            {playerWord ? (
              <span>{playerWord} {isBlankCorrect ? '✓' : `(Correct: ${correctWord})`}</span>
            ) : (
              <span>_____ (Correct: {correctWord})</span>
            )}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  const renderFeedbackSentenceDropdowns = (sentence, pAnswer) => {
    if (!sentence) return '';
    const dropdowns = normalizeQuestion(question)?.options?.dropdowns || [];
    const parts = splitCurlyTokens(sentence);
    let sequentialDrop = 0;
    return parts.map((part, idx) => {
      const dropIdx = getCurlyIndex(part);
      const inner = getCurlyInner(part);
      if (dropIdx !== null || inner) {
        const idxToUse = dropIdx !== null ? dropIdx : sequentialDrop++;
        const config = dropdowns[idxToUse] || { correct_answer: inner };
        const correctChoice = getDropDownCorrect(question, idxToUse) || config.correct_answer || config.correct || inner;
        const playerChoice = (pAnswer && Array.isArray(pAnswer)) ? pAnswer[idxToUse] : '';
        const isDropCorrect = playerChoice === correctChoice;
        return (
          <span
            key={idx}
            className={`player-sentence-blank feedback-blank ${playerChoice ? (isDropCorrect ? 'correct' : 'incorrect') : 'unanswered'}`}
          >
            {playerChoice ? (
              <span>{playerChoice} {isDropCorrect ? '✓' : `(Correct: ${correctChoice})`}</span>
            ) : (
              <span>_____ (Correct: {correctChoice})</span>
            )}
          </span>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  if (!question) return null;

  if (mode === 'review') {
    return (
      <div style={{ marginTop: 24, textAlign: 'left' }}>
        <h3 style={{ fontSize: '1rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
          Question Review:
        </h3>

        <div className="question-card" style={{ padding: '16px', marginBottom: 16 }}>
          <div className="question-title" style={{ fontSize: '1.1rem', lineHeight: '1.6rem' }}>
            {question.text}
          </div>
          {tts && question?.vocabMeta && (
            <div className="mt-3 pt-2.5 border-t border-slate-200/70 flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-extrabold text-teal-800">
                🔊 {question.vocabMeta.term}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => tts.speak({
                    text: question.vocabMeta.term,
                    audioUrl: question.vocabMeta.audioUrl,
                    id: question.id
                  })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 cursor-pointer"
                  title="Pronounce term"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Speak
                </button>
                <button
                  type="button"
                  onClick={() => tts.speak({
                    text: question.vocabMeta.term,
                    audioUrl: question.vocabMeta.audioUrl,
                    id: question.id,
                    rate: 0.75
                  })}
                  className="px-2 py-1 rounded-full text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 cursor-pointer"
                  title="Hear slowly (0.75x)"
                >
                  0.75x
                </button>
              </span>
            </div>
          )}
        </div>

        {type === 'MULTIPLE_CHOICE' && (() => {
          const correct = getMcCorrectAnswer(question);
          return (
            <div className="options-grid">
              {shuffledMcOptions.map((entry, idx) => {
                const item = entry.item;
                const isCorrectAnswer = item === correct;
                const isPlayerChoice = (playerAnswer && playerAnswer.item === item) || playerAnswer === item;
                let cardClass = "";
                if (isCorrectAnswer) {
                  cardClass = "correct-feedback";
                } else if (isPlayerChoice && !isCorrectAnswer) {
                  cardClass = "incorrect-feedback";
                } else {
                  cardClass = "muted-feedback";
                }
                return (
                  <div key={idx} className={`option-card ${cardClass}`}>
                    <div className="option-icon">
                      {isCorrectAnswer ? '✓' : (isPlayerChoice ? '✗' : ['A', 'B', 'C', 'D'][idx])}
                    </div>
                    <span>{item}</span>
                  </div>
                );
              })}
            </div>
          );
        })()}

        {type === 'SORTING' && (() => {
          const seq = getSortingCorrect(question);
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
              {playerAnswer && Array.isArray(playerAnswer) ? (
                playerAnswer.map((item, idx) => {
                  const isItemCorrect = item === seq[idx];
                  return (
                    <div
                      key={idx}
                      className="player-sorting-card"
                      style={{
                        background: isItemCorrect ? 'rgba(16, 185, 129, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                        border: isItemCorrect ? '1.5px solid #10b981' : '1.5px solid #ef4444',
                        borderRadius: '8px',
                        padding: '12px 16px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                        color: isItemCorrect ? '#065f46' : '#991b1b'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span className="sorting-number" style={{
                          background: isItemCorrect ? '#10b981' : '#ef4444',
                          color: '#fff'
                        }}>{idx + 1}</span>
                        <span style={{ fontWeight: 600 }}>{item}</span>
                      </div>
                      <span style={{ fontWeight: 800 }}>{isItemCorrect ? '✓' : '✗'}</span>
                    </div>
                  );
                })
              ) : (
                seq.map((item, idx) => (
                  <div
                    key={idx}
                    className="player-sorting-card"
                    style={{
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1.5px solid var(--panel-border)',
                      borderRadius: '8px',
                      padding: '12px 16px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12
                    }}
                  >
                    <span className="sorting-number">{idx + 1}</span>
                    <span style={{ fontWeight: 600 }}>{item} (Correct)</span>
                  </div>
                ))
              )}
            </div>
          );
        })()}

        {type === 'DRAG_DROP' && question.options && (
          <div className="player-sentence-container bg-white border border-slate-200/60 rounded-2xl p-5 relative shadow-sm text-slate-800" style={{
            lineHeight: '2.5rem',
            fontSize: '1.15rem'
          }}>
            {renderFeedbackSentenceBlanks(question.options.sentence, playerAnswer)}
          </div>
        )}

        {type === 'DROP_DOWN' && question.options && (
          <div className="player-sentence-container bg-white border border-slate-200/60 rounded-2xl p-5 relative shadow-sm text-slate-800" style={{
            lineHeight: '2.8rem',
            fontSize: '1.15rem'
          }}>
            {renderFeedbackSentenceDropdowns(question.options.sentence, playerAnswer)}
          </div>
        )}

        {type === 'CATEGORIZE' && question.options && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {question.options.items?.map((item, idx) => {
              const playerCat = playerAnswer ? playerAnswer[item.name] : null;
              const correctCat = item.category;
              const isItemCorrect = playerCat === correctCat;
              return (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: playerCat ? (isItemCorrect ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)') : 'rgba(245, 158, 11, 0.05)',
                    border: playerCat ? (isItemCorrect ? '1px solid #10b981' : '1px solid #ef4444') : '1px dashed #f59e0b',
                    color: playerCat ? (isItemCorrect ? '#065f46' : '#991b1b') : '#78350f'
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{item.name}</span>
                  <div style={{ fontSize: '0.85rem' }}>
                    {playerCat ? (
                      <span>
                        Chosen: <strong>{playerCat}</strong> {isItemCorrect ? '✓' : `(Correct: ${correctCat})`}
                      </span>
                    ) : (
                      <span>Not answered (Correct: {correctCat})</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="game-layout">
        <div className="question-card" style={{ padding: '24px', marginBottom: '24px' }}>
          <span className="question-number" style={{
            background: 'rgba(255,183,178,0.2)',
            color: 'var(--accent-light)',
            padding: '4px 12px',
            borderRadius: '999px',
            fontSize: '0.78rem',
            fontWeight: 'bold',
            display: 'inline-block',
            marginBottom: '12px'
          }}>
            {roundNumber != null ? `ROUND ${roundNumber} • ` : ''}QUESTION {(questionNumber || 1)}{totalQuestions ? ` of ${totalQuestions}` : ''}
          </span>
          <div className="question-title" style={{ fontSize: '1.4rem', lineHeight: '2rem', fontWeight: '700' }}>
            {question.text}
          </div>
          {tts && question?.vocabMeta && (question.vocabMeta.direction === 'term_to_def' || question.vocabMeta.direction === 'term_to_trans') && (
            <div className="mt-3 flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => tts.speak({
                  text: question.vocabMeta.term,
                  audioUrl: question.vocabMeta.audioUrl,
                  id: question.id
                })}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors cursor-pointer ${
                  tts.isSpeaking && tts.speakingId === question.id
                    ? 'bg-teal-100 border-teal-400 text-teal-900'
                    : 'bg-teal-50 border-teal-200 text-teal-800 hover:bg-teal-100'
                }`}
                title="Pronounce term"
              >
                <Volume2 className="w-4 h-4" />
                Listen
              </button>
              <button
                type="button"
                onClick={() => tts.speak({
                  text: question.vocabMeta.term,
                  audioUrl: question.vocabMeta.audioUrl,
                  id: question.id,
                  rate: 0.75
                })}
                className="px-2.5 py-1.5 rounded-full text-xs font-bold bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 transition-colors cursor-pointer"
                title="Hear slowly (0.75x)"
              >
                0.75x
              </button>
            </div>
          )}
        </div>

        <div style={{ textTransform: 'uppercase', fontSize: '0.75rem', fontWeight: 'bold', color: 'var(--text-muted)', marginBottom: '16px', letterSpacing: '0.05em' }}>
          {type === 'MULTIPLE_CHOICE' && 'Select the correct option:'}
          {type === 'SORTING' && 'Sort items in order (top is first):'}
          {type === 'DRAG_DROP' && 'Tap words to fill the blanks:'}
          {type === 'DROP_DOWN' && 'Select words from dropdowns:'}
          {type === 'CATEGORIZE' && `Classify items (${effectiveCategorizeIdx}/${question.options?.items?.length || 0}):`}
        </div>

        <div className="player-input-area" style={{ minHeight: '180px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>

          {type === 'MULTIPLE_CHOICE' && (
            <div className="options-grid">
              {shuffledMcOptions.map((option, idx) => (
                <button
                  key={idx}
                  className={`option-card interactive ${OPTION_CLASSES[idx % 4]} ${disabled ? 'disabled opacity-50 cursor-not-allowed scale-[0.98]' : ''}`}
                  onClick={() => {
                    if (!disabled) {
                      playTap();
                      onSubmit(option.item);
                    }
                  }}
                  disabled={disabled}
                >
                  <div className="option-icon">{['A', 'B', 'C', 'D'][idx % 4]}</div>
                  <span>{option.item}</span>
                </button>
              ))}
            </div>
          )}

          {type === 'SORTING' && (
            <div className="w-full flex flex-col">
              <div className="player-sorting-container bg-slate-50/40 border border-slate-200/50 rounded-2xl p-5 mb-5 flex flex-col gap-3 min-h-[120px] transition-all justify-center">
                {sortedIndices.length === 0 ? (
                  <div className="text-slate-400/90 italic font-medium text-base text-center w-full select-none">
                    Tap items below to rank them in order...
                  </div>
                ) : (
                  <AnimatePresence initial={false}>
                    {sortedIndices.map((poolIdx, slotIdx) => (
                      <motion.button
                        key={`${question.id}-sort-${poolIdx}`}
                        type="button"
                        layout={!prefersReducedMotion}
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: 8 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.88, y: -6 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                        onClick={() => handleSortedItemClick(slotIdx)}
                        className={`flex items-center justify-between px-5 py-3.5 bg-white border border-slate-200/80 rounded-xl shadow-xs text-left w-full transition-colors hover:bg-rose-50/30 hover:border-rose-200 active:scale-[0.99] ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                        disabled={disabled}
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center text-xs font-black">
                            {slotIdx + 1}
                          </span>
                          <span className="font-bold text-slate-700">{sortingPool[poolIdx]}</span>
                        </div>
                        <span className="text-slate-400 font-bold text-sm">✕</span>
                      </motion.button>
                    ))}
                  </AnimatePresence>
                )}
              </div>

              <div className="text-left mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Options to rank:</span>
              </div>
              <div className="flex gap-3 flex-wrap justify-center min-h-[60px] mb-6">
                {sortingPool.map((item, idx) => {
                  const isPlaced = sortedIndices.includes(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handlePoolItemClick(idx)}
                      className={`px-4.5 py-2.5 rounded-xl border text-sm font-bold shadow-xs transition-all ${
                        isPlaced
                          ? 'bg-slate-50 border-slate-200 text-slate-400 opacity-30 cursor-not-allowed scale-95'
                          : 'bg-white border-blue-200 text-blue-700 hover:bg-blue-50/50 hover:border-blue-300 hover:scale-105 active:scale-95 cursor-pointer'
                      }`}
                      disabled={isPlaced || disabled}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => onSubmit(sortedIndices.map(idx => sortingPool[idx]))}
                className="btn btn-primary"
                disabled={sortedIndices.length < sortingPool.length || disabled}
                style={{ marginTop: 16 }}
              >
                Submit Order
              </button>
            </div>
          )}

          {type === 'DRAG_DROP' && question.options && (() => {
            const isScramble = isScrambleSentence(question);
            return (
              <div style={{ width: '100%' }}>
                <div
                  className={isScramble
                    ? "player-sentence-container bg-white border-2 border-dashed border-[#BFFCC6] rounded-2xl p-6 relative shadow-xs text-slate-800 flex flex-wrap items-center justify-center gap-2 min-h-[90px] mb-6 transition-all"
                    : "player-sentence-container bg-white border border-slate-200/60 rounded-2xl p-6 shadow-sm text-slate-800"
                  }
                  style={!isScramble ? {
                    lineHeight: '2.8rem',
                    fontSize: '1.2rem',
                    marginBottom: 20
                  } : undefined}
                >
                  {isScramble ? (
                    placedPoolIndices.every(w => w === null) ? (
                      <div className="text-slate-400/90 italic font-medium text-base text-center w-full select-none py-1.5">
                        Click words below to form the sentence...
                      </div>
                    ) : (
                      <AnimatePresence initial={false}>
                        {placedPoolIndices.map((poolIdx, blankIdx) => {
                          if (poolIdx === null) return null;
                          const word = shuffledDragDropChoices[poolIdx];
                          return (
                            <motion.button
                              key={`${question.id}-word-${poolIdx}`}
                              type="button"
                              layout={!prefersReducedMotion}
                              initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85, y: 8 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                              transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                              onClick={() => handleBlankTap(blankIdx)}
                              className={`inline-flex items-center justify-center bg-white border border-[#BFFCC6] text-[#2E6930] hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 px-4 py-2 rounded-xl font-bold shadow-xs transition-colors ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
                              disabled={disabled}
                            >
                              {word}
                            </motion.button>
                          );
                        })}
                      </AnimatePresence>
                    )
                  ) : (
                    renderPlayerSentenceBlanks(question.options.sentence)
                  )}
                </div>

                <div className="flex gap-3 flex-wrap justify-center min-h-[60px] mb-6">
                  {shuffledDragDropChoices.map((choice, idx) => {
                    const isPlaced = placedPoolIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handlePoolWordTap(idx)}
                        className={`player-pool-chip ${isPlaced ? 'placed' : ''}`}
                        disabled={isPlaced || disabled}
                      >
                        {choice}
                      </button>
                    );
                  })}
                </div>

                <button
                  onClick={() => onSubmit(placedPoolIndices.map(idx => (idx !== null && idx !== undefined ? shuffledDragDropChoices[idx] : '')))}
                  className="btn btn-primary"
                  disabled={placedPoolIndices.includes(null) || disabled}
                >
                  {isScramble ? 'Submit Sentence' : 'Submit Blanks'}
                </button>
              </div>
            );
          })()}

          {type === 'DROP_DOWN' && question.options && (
            <div style={{ width: '100%' }}>
              <div className="player-sentence-container bg-white border border-slate-200/60 rounded-2xl p-6 shadow-sm text-slate-800" style={{
                lineHeight: '3rem',
                fontSize: '1.2rem',
                marginBottom: 20
              }}>
                {renderPlayerSentenceDropdowns(question.options.sentence, question.options.dropdowns)}
              </div>

              <button
                onClick={() => onSubmit(dropdownSelections)}
                className="btn btn-primary"
                disabled={dropdownSelections.includes('') || disabled}
              >
                Submit Answers
              </button>
            </div>
          )}

          {type === 'CATEGORIZE' && question.options && (
            <div style={{ width: '100%' }}>
              {!allCategorized ? (
                <div className="flex flex-col items-center gap-4">
                  <div className="relative w-full max-w-sm pt-2">
                    {shuffledCategorizeItems.length - effectiveCategorizeIdx > 2 && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-4 top-0 bottom-2 rounded-2xl bg-slate-100/80 border border-slate-200/70 translate-y-2 scale-[0.94] pointer-events-none"
                      />
                    )}
                    {shuffledCategorizeItems.length - effectiveCategorizeIdx > 1 && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-x-2 top-1 bottom-1 rounded-2xl bg-slate-50 border border-slate-200/80 translate-y-1 scale-[0.97] shadow-xs pointer-events-none"
                      />
                    )}
                    <AnimatePresence mode="wait">
                      <motion.div
                        key={`${question.id}-cat-${effectiveCategorizeIdx}`}
                        initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 10 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -14, rotate: 3 }}
                        transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                        className="relative categorize-deck-card bg-white border border-slate-200 p-8 rounded-2xl font-bold text-xl shadow-md w-full text-center"
                      >
                        {shuffledCategorizeItems[effectiveCategorizeIdx]?.name}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: shuffledCategorizeCategories.length > 2 ? '1fr 1fr' : '1fr',
                    gap: 12,
                    width: '100%',
                    maxWidth: '380px',
                    marginTop: 12
                  }}>
                    {shuffledCategorizeCategories.map((cat, idx) => {
                      const colorSet = BUCKET_COLORS[idx % BUCKET_COLORS.length];
                      return (
                        <button
                          key={idx}
                          type="button"
                          className={`btn ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`}
                          onClick={() => {
                            const currentItem = shuffledCategorizeItems[effectiveCategorizeIdx];
                            if (!disabled && currentItem) {
                              handleCategorizeChoice(currentItem.name, cat);
                            }
                          }}
                          disabled={disabled}
                          style={{
                            background: colorSet.background,
                            border: colorSet.border,
                            color: colorSet.color,
                            boxShadow: colorSet.shadow,
                            padding: '16px 20px',
                            fontSize: '1rem',
                            borderRadius: '16px',
                            fontWeight: '700'
                          }}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div>
                  <h3 style={{ fontSize: '1rem', color: 'var(--text-secondary)', marginBottom: 12, textAlign: 'center' }}>
                    Review Assignments
                  </h3>
                  <div style={{
                    maxHeight: '200px',
                    overflowY: 'auto',
                    background: 'rgba(0, 0, 0, 0.03)',
                    border: '1px solid rgba(0,0,0,0.06)',
                    borderRadius: '12px',
                    padding: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 10,
                    marginBottom: 20
                  }}>
                    {Object.keys(categoryAssignments).map((item, idx) => (
                      <div
                        key={idx}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.95rem',
                          borderBottom: '1px solid rgba(0, 0, 0, 0.03)',
                          paddingBottom: 6
                        }}
                      >
                        <span>{item}</span>
                        <span style={{ color: 'var(--accent-light)', fontWeight: 'bold' }}>{categoryAssignments[item]}</span>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 12 }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={handleCategorizeReset}
                      disabled={disabled}
                      style={{ flex: 1 }}
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => onSubmit(categoryAssignments)}
                      disabled={disabled}
                      style={{ flex: 2 }}
                    >
                      Submit
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 6. DISCUSSION */}
          {type === 'DISCUSSION' && (
            <div className="w-full max-w-lg mx-auto flex flex-col gap-4">
              <div className="p-3 bg-sky-50/80 border border-sky-200/80 rounded-2xl text-center">
                <span className="text-xs font-black text-sky-800 uppercase tracking-wider inline-flex items-center gap-1.5">
                  <span>💬</span> Classroom Discussion • No Points
                </span>
              </div>

              <div className="flex flex-col gap-2">
                <textarea
                  rows={4}
                  className="form-input !p-4 !text-base !rounded-2xl !bg-white/95 !border-slate-300 focus:!border-rose-400 focus:!ring-2 focus:!ring-rose-200 shadow-xs resize-none"
                  placeholder={question.options?.placeholder || "Type your thoughts, answer, or opinion here..."}
                  value={discussionText}
                  onChange={(e) => {
                    const maxLen = question.options?.max_length || 250;
                    if (e.target.value.length <= maxLen) {
                      setDiscussionText(e.target.value);
                    }
                  }}
                  maxLength={question.options?.max_length || 250}
                  disabled={disabled}
                  autoFocus
                />

                <div className="flex justify-between items-center text-xs px-1 text-slate-400">
                  <span>Type your reflection</span>
                  <span className="font-mono font-bold">
                    {discussionText.length} / {question.options?.max_length || 250}
                  </span>
                </div>
              </div>

              {question.options?.sample_answers && question.options.sample_answers.length > 0 && playerAnswer && (
                <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-xl text-xs text-left">
                  <span className="font-extrabold text-amber-800 uppercase tracking-wider block mb-1">
                    Discussion Guide / Sample Points:
                  </span>
                  <ul className="list-disc list-inside text-amber-900/80 space-y-0.5 text-[11px]">
                    {question.options.sample_answers.map((s, idx) => (
                      <li key={idx}>{s}</li>
                    ))}
                  </ul>
                </div>
              )}

              <button
                type="button"
                onClick={() => onSubmit(discussionText.trim())}
                className="btn btn-primary !py-3.5 !text-lg !rounded-2xl shadow-md"
                disabled={!discussionText.trim() || disabled}
              >
                🚀 Submit Response
              </button>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
