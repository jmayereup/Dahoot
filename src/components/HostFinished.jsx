import React, { useState, useMemo, useEffect } from 'react';
import { pb } from '../pb';
import { GameSettings } from './GameSettings';
import { isStoredAnswerCorrect, isStoredAnswerIncorrect } from '../utils/questionSchema';
import { RotateCcw, Shuffle, Home, Download, List } from 'lucide-react';
import { exportResultsCsv } from '../utils/exportCsv';
import { ScoreboardModal } from './ScoreboardModal';
import { QuestionResponseBreakdown } from './QuestionResponseBreakdown';

export function HostFinished({ 
  hostPlayers = [], 
  hostEndGame, 
  questions = [],
  hostPlayAgain,
  hostChangeGame,
  gamesList = [],
  roomCode,
  gameTitle,
  isMarathon = false,
  currentGameId
}) {
  const [expandedQuestionId, setExpandedQuestionId] = useState(null);
  const [showChangeGameModal, setShowChangeGameModal] = useState(false);
  const [showPlayAgainModal, setShowPlayAgainModal] = useState(false);
  const [selectedNewGameId, setSelectedNewGameId] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [newRandomize, setNewRandomize] = useState(true);
  const [newTimerDuration, setNewTimerDuration] = useState(20);
  const [newMaxQuestions, setNewMaxQuestions] = useState('');
  const [newPacingMode, setNewPacingMode] = useState('teacher');
  const [isRestarting, setIsRestarting] = useState(false);
  const [modalQuestions, setModalQuestions] = useState([]);
  const [newSelectedQuestionTypes, setNewSelectedQuestionTypes] = useState(['MULTIPLE_CHOICE', 'SORTING', 'DRAG_DROP', 'DROP_DOWN', 'CATEGORIZE', 'DISCUSSION']);
  const [showScoreboardModal, setShowScoreboardModal] = useState(false);
  const [questionFilter, setQuestionFilter] = useState('all'); // 'all' | 'needs_review' | 'perfect'

  // Options for Play Again Modal
  const [playAgainQuestions, setPlayAgainQuestions] = useState([]);
  const [playAgainRandomize, setPlayAgainRandomize] = useState(true);
  const [playAgainTimerDuration, setPlayAgainTimerDuration] = useState(20);
  const [playAgainMaxQuestions, setPlayAgainMaxQuestions] = useState('');
  const [playAgainPacingMode, setPlayAgainPacingMode] = useState(isMarathon ? 'student' : 'teacher');
  const [playAgainSelectedQuestionTypes, setPlayAgainSelectedQuestionTypes] = useState([
    'MULTIPLE_CHOICE', 'SORTING', 'DRAG_DROP', 'DROP_DOWN', 'CATEGORIZE', 'DISCUSSION'
  ]);

  useEffect(() => {
    if (!selectedNewGameId) {
      setModalQuestions([]);
      return;
    }
    let isMounted = true;
    pb.collection('dahoot_questions').getFullList({
      filter: pb.filter("game_id = {:gameId}", { gameId: selectedNewGameId })
    })
    .then(res => {
      if (isMounted) {
        setModalQuestions(res);
        // Pre-populate available question types
        const types = new Set();
        res.forEach(q => types.add(q.type || 'MULTIPLE_CHOICE'));
        setNewSelectedQuestionTypes(Array.from(types));
        // Reset maxQuestions when game changes
        setNewMaxQuestions('');
      }
    })
    .catch(err => {
      console.error(err);
      if (isMounted) setModalQuestions([]);
    });
    return () => {
      isMounted = false;
    };
  }, [selectedNewGameId]);

  const availableQuestionTypes = useMemo(() => {
    const types = new Set();
    modalQuestions.forEach(q => {
      types.add(q.type || 'MULTIPLE_CHOICE');
    });
    return Array.from(types);
  }, [modalQuestions]);

  const getQuestionTypeCount = (type) => {
    return modalQuestions.filter(q => (q.type || 'MULTIPLE_CHOICE') === type).length;
  };

  const getQuestionTypeLabel = (type) => {
    const QUESTION_TYPE_LABELS = {
      MULTIPLE_CHOICE: 'Multiple Choice',
      SORTING: 'Sorting Order',
      DRAG_DROP: 'Drag & Drop (Blanks)',
      DROP_DOWN: 'Drop-Down (Select Blanks)',
      CATEGORIZE: 'Categorization Groups',
      DISCUSSION: 'Classroom Discussion (0 pts)'
    };
    return QUESTION_TYPE_LABELS[type] || type.replace('_', ' ');
  };

  const toggleQuestionType = (type) => {
    setNewSelectedQuestionTypes(prev => 
      prev.includes(type)
        ? prev.filter(t => t !== type)
        : [...prev, t]
    );
  };

  const totalQuestions = useMemo(() => {
    return modalQuestions.filter(q => {
      const type = q.type || 'MULTIPLE_CHOICE';
      return newSelectedQuestionTypes.includes(type);
    }).length;
  }, [modalQuestions, newSelectedQuestionTypes]);

  const filteredGames = useMemo(() => {
    if (!gamesList) return [];
    return gamesList.filter(g => 
      g.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (g.subject && g.subject.toLowerCase().includes(searchQuery.toLowerCase()))
    );
  }, [gamesList, searchQuery]);

  const handleStartChangeGame = async () => {
    if (!selectedNewGameId) return;
    setIsRestarting(true);
    try {
      const options = {
        randomize: newRandomize,
        timerDuration: newTimerDuration,
        maxQuestions: newMaxQuestions ? parseInt(newMaxQuestions) : null,
        questionTypes: newSelectedQuestionTypes,
        marathonMode: newPacingMode === 'student'
      };
      await hostChangeGame(selectedNewGameId, options);
      setShowChangeGameModal(false);
    } catch (e) {
      console.error("Error hosting new game:", e);
      alert("Failed to host new game: " + (e.message || "Unknown error"));
    } finally {
      setIsRestarting(false);
    }
  };

  const handleOpenPlayAgainModal = async () => {
    setShowPlayAgainModal(true);
    setPlayAgainPacingMode(isMarathon ? 'student' : 'teacher');
    
    const effectiveGameId = currentGameId || questions[0]?.game_id || gamesList?.find(g => g.title === gameTitle)?.id;
    if (effectiveGameId) {
      try {
        const res = await pb.collection('dahoot_questions').getFullList({
          filter: pb.filter("game_id = {:gameId}", { gameId: effectiveGameId })
        });
        setPlayAgainQuestions(res);
        const types = new Set();
        res.forEach(q => types.add(q.type || 'MULTIPLE_CHOICE'));
        setPlayAgainSelectedQuestionTypes(Array.from(types));
      } catch (err) {
        console.error("Error fetching questions for play again modal:", err);
        setPlayAgainQuestions(questions);
      }
    } else {
      setPlayAgainQuestions(questions);
      const types = new Set();
      questions.forEach(q => types.add(q.type || 'MULTIPLE_CHOICE'));
      setPlayAgainSelectedQuestionTypes(Array.from(types));
    }
  };

  const availableQuestionTypesPlayAgain = useMemo(() => {
    const types = new Set();
    playAgainQuestions.forEach(q => {
      types.add(q.type || 'MULTIPLE_CHOICE');
    });
    return Array.from(types);
  }, [playAgainQuestions]);

  const getQuestionTypeCountPlayAgain = (type) => {
    return playAgainQuestions.filter(q => (q.type || 'MULTIPLE_CHOICE') === type).length;
  };

  const toggleQuestionTypePlayAgain = (type) => {
    setPlayAgainSelectedQuestionTypes(prev => 
      prev.includes(type)
        ? prev.filter(t => t !== type)
        : [...prev, type]
    );
  };

  const totalQuestionsPlayAgain = useMemo(() => {
    return playAgainQuestions.filter(q => {
      const type = q.type || 'MULTIPLE_CHOICE';
      return playAgainSelectedQuestionTypes.includes(type);
    }).length;
  }, [playAgainQuestions, playAgainSelectedQuestionTypes]);

  const handleStartPlayAgain = async () => {
    if (!hostPlayAgain) return;
    setIsRestarting(true);
    try {
      const options = {
        randomize: playAgainRandomize,
        timerDuration: playAgainTimerDuration,
        maxQuestions: playAgainMaxQuestions ? parseInt(playAgainMaxQuestions) : null,
        questionTypes: playAgainSelectedQuestionTypes,
        marathonMode: playAgainPacingMode === 'student'
      };
      await hostPlayAgain(options);
      setShowPlayAgainModal(false);
    } catch (e) {
      console.error("Error restarting game:", e);
      alert("Failed to restart session: " + (e.message || "Unknown error"));
    } finally {
      setIsRestarting(false);
    }
  };

  const streakChampion = useMemo(() => {
    if (!hostPlayers.length) return null;
    let best = null;
    let bestVal = 0;
    const gradedQuestions = questions.filter(q => q.type !== 'DISCUSSION');
    hostPlayers.forEach(p => {
      const s = p.marathon_stats || {};
      let playerBest = s.best_streak || 0;
      if (!playerBest && gradedQuestions.length > 0) {
        let cur = 0;
        const answers = p.answers || {};
        for (const q of gradedQuestions) {
          if (isStoredAnswerCorrect(answers[q.id])) {
            cur++;
            if (cur > playerBest) playerBest = cur;
          } else {
            cur = 0;
          }
        }
      }
      if (playerBest > bestVal) {
        bestVal = playerBest;
        best = p;
      }
    });
    return best ? { player: best, streak: bestVal } : null;
  }, [hostPlayers, questions]);

  const mostCorrectChampion = useMemo(() => {
    if (!hostPlayers.length) return null;
    let best = null;
    let bestVal = 0;
    const gradedQuestions = questions.filter(q => q.type !== 'DISCUSSION');
    hostPlayers.forEach(p => {
      const c = p.marathon_stats || {};
      let playerCorrect = c.correct_count || 0;
      if (!playerCorrect && gradedQuestions.length > 0) {
        const answers = p.answers || {};
        for (const q of gradedQuestions) {
          if (isStoredAnswerCorrect(answers[q.id])) playerCorrect++;
        }
      }
      if (playerCorrect > bestVal) {
        bestVal = playerCorrect;
        best = p;
      }
    });
    return best ? { player: best, count: bestVal } : null;
  }, [hostPlayers, questions]);

  // Compute stats for each question
  const questionStats = useMemo(() => {
    if (!questions || !hostPlayers) return [];

    return questions.map((q) => {
      let correctCount = 0;
      let wrongCount = 0;
      let unansweredCount = 0;

      hostPlayers.forEach((player) => {
        const playerAnswers = player.answers || {};
        if (isStoredAnswerCorrect(playerAnswers[q.id])) {
          correctCount++;
        } else if (isStoredAnswerIncorrect(playerAnswers[q.id])) {
          wrongCount++;
        } else if (!player.is_inactive) {
          unansweredCount++;
        }
      });

      const totalParticipants = correctCount + wrongCount + unansweredCount;
      const totalMissed = wrongCount + unansweredCount;
      const wrongPercentage = totalParticipants > 0 ? Math.round((totalMissed / totalParticipants) * 100) : 0;
      const correctPercentage = totalParticipants > 0 ? Math.round((correctCount / totalParticipants) * 100) : 100;

      return {
        question: q,
        correctCount,
        wrongCount,
        unansweredCount,
        totalParticipants,
        totalMissed,
        wrongPercentage,
        correctPercentage,
      };
    })
    .sort((a, b) => b.totalMissed - a.totalMissed || b.wrongPercentage - a.wrongPercentage);
  }, [questions, hostPlayers]);

  const filteredQuestionStats = useMemo(() => {
    if (questionFilter === 'needs_review') {
      return questionStats.filter(s => s.question.type !== 'DISCUSSION' && s.correctPercentage < 70);
    }
    if (questionFilter === 'perfect') {
      return questionStats.filter(s => s.question.type !== 'DISCUSSION' && s.totalMissed === 0);
    }
    return questionStats;
  }, [questionStats, questionFilter]);

  const toggleExpand = (qId) => {
    setExpandedQuestionId(expandedQuestionId === qId ? null : qId);
  };

  const renderCorrectAnswer = (q) => {
    const type = q.type || 'MULTIPLE_CHOICE';

    if (type === 'DISCUSSION') {
      const sampleAnswers = q.options?.sample_answers || [];
      return (
        <div className="mt-3 pt-3 border-t border-slate-100">
          <div className="flex items-center gap-2 mb-2">
            <span className="px-2 py-0.5 bg-sky-50 text-sky-700 border border-sky-200 rounded-md text-[10px] font-bold uppercase">
              💬 Classroom Discussion (Ungraded • 0 pts)
            </span>
          </div>
          {sampleAnswers.length > 0 && (
            <div className="p-2.5 bg-amber-50/60 rounded-xl border border-amber-200/70 text-xs">
              <span className="text-[10px] font-bold text-amber-800 uppercase tracking-wider block mb-1">
                Discussion Guide / Sample Points:
              </span>
              <ul className="list-disc list-inside text-amber-900/80 space-y-0.5 text-[11px]">
                {sampleAnswers.map((sample, sIdx) => (
                  <li key={sIdx}>{sample}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      );
    }

    return (
      <QuestionResponseBreakdown
        question={q}
        players={hostPlayers}
        roomCode={roomCode}
        compact
      />
    );
  };

  const hasPlayAgain = Boolean(hostPlayAgain);
  const hasChangeGame = Boolean(hostChangeGame && gamesList && gamesList.length > 0);

  return (
    <div className="w-full text-left">
      {/* Compact Top Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 mb-4 border-b border-slate-100">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight bg-gradient-to-r from-red-400 to-orange-400 bg-clip-text text-transparent m-0">
              🏆 Game Over!
            </h1>
            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {gameTitle || 'Dahoot Game'}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 m-0">
            {hostPlayers.length} {hostPlayers.length === 1 ? 'player' : 'players'} • {questions.length} {questions.length === 1 ? 'question' : 'questions'} • Room {roomCode}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          <button
            type="button"
            className="flex-1 sm:flex-initial justify-center whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold bg-slate-100 border border-slate-200 text-slate-700 hover:bg-slate-200 transition-colors flex items-center gap-1.5 cursor-pointer"
            onClick={() => setShowScoreboardModal(true)}
            disabled={isRestarting}
          >
            <List className="w-3.5 h-3.5 shrink-0" />
            <span>Scoreboard</span>
          </button>
          <button
            type="button"
            className="flex-1 sm:flex-initial justify-center whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 border border-emerald-700 text-white hover:bg-emerald-700 transition-colors flex items-center gap-1.5 cursor-pointer"
            onClick={() => exportResultsCsv({ gameTitle, roomCode, isMarathon, hostPlayers, questions })}
            disabled={isRestarting}
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            className="flex-1 sm:flex-initial justify-center whitespace-nowrap px-3 py-1.5 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition-colors flex items-center gap-1.5 cursor-pointer"
            onClick={hostEndGame}
            disabled={isRestarting}
          >
            <Home className="w-3.5 h-3.5 shrink-0" />
            <span>Close Room</span>
          </button>
        </div>
      </div>

      {/* Viewport-fitted 2-column grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:h-[calc(100vh-12rem)] lg:min-h-[430px] lg:max-h-[640px]">
        {/* Left Column: Compact Podium, Awards & Primary Actions */}
        <div className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200/80 rounded-2xl p-4 shadow-xs min-h-0">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-slate-500 m-0">Podium Finishers</h3>
              {hostPlayers.length > 3 && (
                <button
                  type="button"
                  onClick={() => setShowScoreboardModal(true)}
                  className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer bg-transparent border-none p-0"
                >
                  +{hostPlayers.length - 3} more
                </button>
              )}
            </div>

            <div className="podium-container-compact mx-auto">
              {/* 2nd Place */}
              {hostPlayers[1] && (
                <div className="podium-step podium-step-2">
                  <div className="podium-player-info" style={{ animationDelay: '0.9s', animationFillMode: 'both' }}>
                    <div className="podium-avatar podium-avatar-2">
                      {hostPlayers[1].name.charAt(0).toUpperCase()}
                    </div>
                    <span className="podium-player-name text-xs">{hostPlayers[1].name}</span>
                    <span className="podium-player-score-badge podium-player-score-badge-2">
                      {hostPlayers[1].score} pts
                    </span>
                  </div>
                  <div className="podium-block podium-block-2">
                    <span className="podium-number">2</span>
                    <div className="absolute bottom-1.5 text-[8px] uppercase font-black text-slate-500 tracking-wider">Silver</div>
                  </div>
                </div>
              )}
              {/* 1st Place */}
              {hostPlayers[0] && (
                <div className="podium-step podium-step-1">
                  <div className="podium-player-info" style={{ animationDelay: '1.2s', animationFillMode: 'both' }}>
                    <div className="absolute -top-5 text-xl animate-crown-drop">👑</div>
                    <div className="podium-avatar podium-avatar-1">
                      {hostPlayers[0].name.charAt(0).toUpperCase()}
                    </div>
                    <span className="podium-player-name text-sm">{hostPlayers[0].name}</span>
                    <span className="podium-player-score-badge podium-player-score-badge-1">
                      {hostPlayers[0].score} pts
                    </span>
                  </div>
                  <div className="podium-block podium-block-1">
                    <span className="podium-number">1</span>
                    <div className="absolute bottom-1.5 text-[8px] uppercase font-black text-amber-700 tracking-wider">Champion</div>
                  </div>
                </div>
              )}
              {/* 3rd Place */}
              {hostPlayers[2] && (
                <div className="podium-step podium-step-3">
                  <div className="podium-player-info" style={{ animationDelay: '0.6s', animationFillMode: 'both' }}>
                    <div className="podium-avatar podium-avatar-3">
                      {hostPlayers[2].name.charAt(0).toUpperCase()}
                    </div>
                    <span className="podium-player-name text-xs">{hostPlayers[2].name}</span>
                    <span className="podium-player-score-badge podium-player-score-badge-3">
                      {hostPlayers[2].score} pts
                    </span>
                  </div>
                  <div className="podium-block podium-block-3">
                    <span className="podium-number">3</span>
                    <div className="absolute bottom-1 text-[8px] uppercase font-black text-orange-800 tracking-wider">Bronze</div>
                  </div>
                </div>
              )}
              {!hostPlayers[0] && (
                <div className="text-slate-400 italic text-sm my-auto">No players finished the game.</div>
              )}
            </div>

            {(streakChampion || mostCorrectChampion) && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                {streakChampion && (
                  <div className="bg-amber-50 border border-amber-200/80 rounded-xl px-3 py-2 flex flex-col justify-center">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-600">🔥 Streak Champ</span>
                    <span className="text-xs font-bold text-amber-900 truncate" title={`${streakChampion.player.name} — ${streakChampion.streak} in a row`}>
                      {streakChampion.player.name} • {streakChampion.streak}
                    </span>
                  </div>
                )}
                {mostCorrectChampion && (
                  <div className="bg-emerald-50 border border-emerald-200/80 rounded-xl px-3 py-2 flex flex-col justify-center">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-600">🎯 Most Correct</span>
                    <span className="text-xs font-bold text-emerald-900 truncate" title={`${mostCorrectChampion.player.name} — ${mostCorrectChampion.count} correct`}>
                      {mostCorrectChampion.player.name} • {mostCorrectChampion.count}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2-Column Primary Restart Actions */}
          {(hasPlayAgain || hasChangeGame) && (
            <div className={`grid ${hasPlayAgain && hasChangeGame ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'} gap-2.5 pt-3 mt-3 border-t border-slate-100`}>
              {hasPlayAgain && (
                <button
                  type="button"
                  className="btn btn-primary !py-2.5 !px-3 !text-xs sm:!text-sm"
                  onClick={handleOpenPlayAgainModal}
                  disabled={isRestarting}
                >
                  {isRestarting ? (
                    <>
                      <div className="animate-spin rounded-full h-3.5 w-3.5 border-2 border-current border-t-transparent shrink-0" />
                      Resetting...
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      Play Again
                    </>
                  )}
                </button>
              )}

              {hasChangeGame && (
                <button
                  type="button"
                  className="btn btn-secondary !py-2.5 !px-3 !text-xs sm:!text-sm"
                  onClick={() => setShowChangeGameModal(true)}
                  disabled={isRestarting}
                >
                  <Shuffle className="w-3.5 h-3.5 shrink-0" />
                  Different Quiz
                </button>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Filterable & Internally Scrollable Question Insights */}
        <div className="lg:col-span-7 bg-slate-50/60 border border-slate-200/80 rounded-2xl p-4 shadow-xs flex flex-col min-h-0 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3 shrink-0">
            <div>
              <h3 className="text-sm font-extrabold text-slate-800 flex items-center gap-1.5 m-0">
                <span>📊</span> Class Performance Review
              </h3>
              <p className="text-[11px] text-slate-500 m-0">
                Sorted by most missed. Click any row for answer breakdown.
              </p>
            </div>

            {/* Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { id: 'all', label: `All (${questionStats.length})` },
                {
                  id: 'needs_review',
                  label: `Needs Review (${questionStats.filter(s => s.question.type !== 'DISCUSSION' && s.correctPercentage < 70).length})`
                },
                {
                  id: 'perfect',
                  label: `100% (${questionStats.filter(s => s.question.type !== 'DISCUSSION' && s.totalMissed === 0).length})`
                }
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setQuestionFilter(chip.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-colors cursor-pointer border ${
                    questionFilter === chip.id
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 overflow-y-auto flex-1 min-h-0 pr-1">
            {filteredQuestionStats.map((stats, idx) => {
              const q = stats.question;
              const isExpanded = expandedQuestionId === q.id;
              const total = stats.totalParticipants;

              const correctPercent = total > 0 ? (stats.correctCount / total) * 100 : 0;
              const wrongPercent = total > 0 ? (stats.wrongCount / total) * 100 : 0;
              const unansweredPercent = total > 0 ? (stats.unansweredCount / total) * 100 : 0;

              let badgeClass = "bg-amber-50 text-amber-600 border border-amber-200";
              if (q.type === 'DISCUSSION') {
                badgeClass = "bg-sky-50 text-sky-600 border border-sky-200";
              } else if (stats.totalMissed === 0) {
                badgeClass = "bg-emerald-50 text-emerald-600 border border-emerald-100";
              } else if (stats.wrongPercentage >= 50) {
                badgeClass = "bg-rose-50 text-rose-600 border border-rose-200";
              }

              return (
                <div key={q.id} className="transition-all duration-150">
                  <button
                    type="button"
                    onClick={() => toggleExpand(q.id)}
                    className={`w-full text-left bg-white border hover:border-slate-300 hover:shadow-2xs rounded-xl p-3 transition-all flex flex-col gap-1.5 cursor-pointer ${
                      isExpanded ? 'border-slate-300 shadow-xs' : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-center justify-between w-full gap-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-[11px] font-extrabold text-[#ff85a2] uppercase tracking-wider bg-pink-50 px-2 py-0.5 rounded-md shrink-0">
                          Q{idx + 1}
                        </span>
                        <span className="text-slate-800 font-bold text-xs sm:text-sm truncate">
                          {q.text}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="hidden sm:inline-block text-[9px] font-extrabold text-slate-400 bg-slate-100 px-1.5 py-0.5 rounded uppercase tracking-wider">
                          {q.type?.replace('_', ' ')}
                        </span>
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${badgeClass}`}>
                          {q.type === 'DISCUSSION'
                            ? 'Discussion'
                            : stats.totalMissed === 0
                              ? '100% 🎉'
                              : `${stats.totalMissed} Missed (${stats.wrongPercentage}%)`}
                        </span>
                      </div>
                    </div>

                    {total > 0 && (
                      <div className="flex items-center gap-2 w-full">
                        <div className="h-1.5 flex-1 bg-slate-100 rounded-full overflow-hidden flex">
                          {correctPercent > 0 && <div className="bg-emerald-400 h-full" style={{ width: `${correctPercent}%` }} />}
                          {wrongPercent > 0 && <div className="bg-rose-400 h-full" style={{ width: `${wrongPercent}%` }} />}
                          {unansweredPercent > 0 && <div className="bg-slate-300 h-full" style={{ width: `${unansweredPercent}%` }} />}
                        </div>
                        <span className="text-[10px] font-bold text-slate-500 tabular-nums shrink-0">
                          {stats.correctCount}/{total}
                        </span>
                      </div>
                    )}
                  </button>

                  {isExpanded && (
                    <div className="bg-white border border-slate-300 border-t-0 -mt-1.5 mb-1.5 rounded-b-xl p-3 text-xs shadow-inner animate-fade-in">
                      {renderCorrectAnswer(q)}
                    </div>
                  )}
                </div>
              );
            })}

            {filteredQuestionStats.length === 0 && (
              <div className="text-center py-8 text-slate-400 italic text-xs">
                {questions.length === 0 ? 'No questions found to review.' : 'No questions match this filter.'}
              </div>
            )}
          </div>
        </div>
      </div>

      {showChangeGameModal && (
        <div 
          className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-[1300] flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShowChangeGameModal(false)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col p-6 shadow-xl animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="text-left">
                <h2 className="text-xl font-bold text-slate-800">Host a Different Game</h2>
                <p className="text-xs text-slate-500 mt-1">Select a game and customize settings. Students will automatically transition.</p>
              </div>
              <button 
                onClick={() => setShowChangeGameModal(false)}
                className="h-8 w-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer border-none bg-transparent"
              >
                ✕
              </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              {/* Search bar */}
              <div className="relative">
                <input 
                  type="text"
                  placeholder="Search quizzes..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-205 focus:border-rose-500 focus:bg-white rounded-xl px-4 py-2.5 text-sm outline-none transition-all"
                />
              </div>

              {/* Games list */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[250px] overflow-y-auto pr-1">
                {filteredGames.length === 0 ? (
                  <div className="col-span-2 text-center py-8 text-slate-400 italic text-sm">
                    No games found.
                  </div>
                ) : (
                  filteredGames.map((game) => {
                    const isSelected = selectedNewGameId === game.id;
                    return (
                      <button
                        key={game.id}
                        onClick={() => setSelectedNewGameId(game.id)}
                        className={`text-left p-4 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                          isSelected 
                            ? 'border-rose-500 bg-rose-50/30 ring-1 ring-rose-500' 
                            : 'border-slate-150 bg-white hover:border-slate-300'
                        }`}
                      >
                        <div>
                          <h4 className="font-bold text-slate-800 text-sm line-clamp-1">{game.title}</h4>
                          <p className="text-xs text-slate-500 line-clamp-2 mt-1">{game.description || 'No description.'}</p>
                        </div>
                        <div className="flex items-center gap-1.5 mt-3">
                          {game.subject && (
                            <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              📚 {game.subject}
                            </span>
                          )}
                          {game.cefr_level && (
                            <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                              🎓 {game.cefr_level}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Settings Section (only if game selected) */}
              {selectedNewGameId && modalQuestions.length > 0 && (
                <div className="space-y-4">
                  <div className="bg-slate-50 rounded-xl p-4 border border-slate-150 text-left">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1.5">
                      Pacing Mode
                    </label>
                    <div className="flex gap-4">
                      <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <input 
                          type="radio" 
                          name="new-pacing" 
                          value="teacher"
                          checked={newPacingMode === 'teacher'}
                          onChange={() => setNewPacingMode('teacher')}
                          className="h-4 w-4 text-rose-500 focus:ring-rose-500 cursor-pointer"
                        />
                        🏫 Teacher-Paced (Class Game)
                      </label>
                      <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <input 
                          type="radio" 
                          name="new-pacing" 
                          value="student"
                          checked={newPacingMode === 'student'}
                          onChange={() => setNewPacingMode('student')}
                          className="h-4 w-4 text-rose-500 focus:ring-rose-500 cursor-pointer"
                        />
                        🏃 Student-Paced (Marathon)
                      </label>
                    </div>
                  </div>

                  <GameSettings
                    selectedGameId={selectedNewGameId}
                    randomize={newRandomize}
                    setRandomize={setNewRandomize}
                    gameQuestions={modalQuestions}
                    totalQuestions={totalQuestions}
                    availableQuestionTypes={availableQuestionTypes}
                    selectedQuestionTypes={newSelectedQuestionTypes}
                    toggleQuestionType={toggleQuestionType}
                    getQuestionTypeLabel={getQuestionTypeLabel}
                    getQuestionTypeCount={getQuestionTypeCount}
                    maxQuestions={newMaxQuestions}
                    setMaxQuestions={setNewMaxQuestions}
                    timerDuration={newTimerDuration}
                    setTimerDuration={setNewTimerDuration}
                    pacingMode={newPacingMode}
                  />
                </div>
              )}
            </div>

            {/* Footer Actions */}
            <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
              <button 
                onClick={() => setShowChangeGameModal(false)}
                className="btn btn-secondary cursor-pointer"
                disabled={isRestarting}
              >
                Cancel
              </button>
              <button 
                onClick={handleStartChangeGame}
                disabled={!selectedNewGameId || isRestarting}
                className="btn btn-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isRestarting ? (
                  <>
                    <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent" />
                    Starting...
                  </>
                ) : (
                  'Start Hosting Quiz'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {showPlayAgainModal && (
        <div 
          className="fixed inset-0 bg-slate-900/75 backdrop-blur-sm z-[1300] flex items-center justify-center p-4 animate-fade-in"
          onClick={() => setShowPlayAgainModal(false)}
        >
          <div 
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col p-6 shadow-xl animate-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="text-left">
                <h2 className="text-xl font-bold text-slate-800">Play Again — {gameTitle}</h2>
                <p className="text-xs text-slate-500 mt-1">Customize game options before restarting this quiz with connected players.</p>
              </div>
              <button 
                onClick={() => setShowPlayAgainModal(false)}
                className="h-8 w-8 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-colors cursor-pointer border-none bg-transparent"
              >
                ✕
              </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 overflow-y-auto py-4 space-y-4 pr-1">
              <div className="bg-slate-50 rounded-xl p-4 border border-slate-150 text-left">
                <label className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1.5">
                  Pacing Mode
                </label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input 
                      type="radio" 
                      name="playagain-pacing" 
                      value="teacher"
                      checked={playAgainPacingMode === 'teacher'}
                      onChange={() => setPlayAgainPacingMode('teacher')}
                      className="h-4 w-4 text-rose-500 focus:ring-rose-500 cursor-pointer"
                    />
                    🏫 Teacher-Paced (Class Game)
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                    <input 
                      type="radio" 
                      name="playagain-pacing" 
                      value="student"
                      checked={playAgainPacingMode === 'student'}
                      onChange={() => setPlayAgainPacingMode('student')}
                      className="h-4 w-4 text-rose-500 focus:ring-rose-500 cursor-pointer"
                    />
                    🏃 Student-Paced (Marathon)
                  </label>
                </div>
              </div>

              <GameSettings
                selectedGameId={currentGameId || questions[0]?.game_id}
                randomize={playAgainRandomize}
                setRandomize={setPlayAgainRandomize}
                gameQuestions={playAgainQuestions}
                totalQuestions={totalQuestionsPlayAgain}
                availableQuestionTypes={availableQuestionTypesPlayAgain}
                selectedQuestionTypes={playAgainSelectedQuestionTypes}
                toggleQuestionType={toggleQuestionTypePlayAgain}
                getQuestionTypeLabel={getQuestionTypeLabel}
                getQuestionTypeCount={getQuestionTypeCountPlayAgain}
                maxQuestions={playAgainMaxQuestions}
                setMaxQuestions={setPlayAgainMaxQuestions}
                timerDuration={playAgainTimerDuration}
                setTimerDuration={setPlayAgainTimerDuration}
                pacingMode={playAgainPacingMode}
              />
            </div>

            {/* Footer Actions */}
            <div className="pt-4 border-t border-slate-100 flex justify-end gap-3">
              <button 
                onClick={() => setShowPlayAgainModal(false)}
                className="btn btn-secondary cursor-pointer"
                disabled={isRestarting}
              >
                Cancel
              </button>
              <button 
                onClick={handleStartPlayAgain}
                disabled={isRestarting || totalQuestionsPlayAgain === 0}
                className="btn btn-primary cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isRestarting ? (
                  <>
                    <div className="animate-spin rounded-full h-3 w-3 border-2 border-white border-t-transparent" />
                    Resetting Session...
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    Play Again Now
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {showScoreboardModal && (
        <ScoreboardModal
          isOpen={showScoreboardModal}
          onClose={() => setShowScoreboardModal(false)}
          hostPlayers={hostPlayers}
          questions={questions}
          gameTitle={gameTitle}
          roomCode={roomCode}
          isMarathon={isMarathon}
        />
      )}
    </div>
  );
}
