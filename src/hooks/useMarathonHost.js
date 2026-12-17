import { useState, useEffect, useMemo, useCallback } from 'react';
import { pb } from '../pb';
import { shuffleArray } from '../utils/shuffle';
import { isStoredAnswerCorrect } from '../utils/questionSchema';
import { generateUniquePin } from '../utils/roomPin';
import { generateVocabQuestions } from '../utils/vocabQuestionGenerator';

function sortPlayersStable(list) {
  return [...list].sort((a, b) => {
    if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
    return (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id);
  });
}

export function useMarathonHost(view, setView) {
  const [hostRoom, setHostRoom] = useState(null);
  const [hostPlayers, setHostPlayers] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [wrapUpTimeLeft, setWrapUpTimeLeft] = useState(0);
  const [currentLap, setCurrentLap] = useState(1);
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [gamesList, setGamesList] = useState([]);
  const [currentOptions, setCurrentOptions] = useState({});

  useEffect(() => {
    pb.collection('dahoot_games').getFullList({ sort: '-created' })
      .then(list => setGamesList(list))
      .catch(err => console.error("Error fetching games list in marathon host:", err));
  }, []);

  const isStudentPaced = hostRoom?.pacing_mode === 'student';

  const marathonStats = useMemo(() => {
    if (hostPlayers.length === 0) {
      return { totalAnswered: 0, accuracy: 0, bestStreak: 0, activeStudents: 0, bestStreakPlayer: null, mostCorrectPlayer: null, mostCorrectCount: 0 };
    }
    const totalAnswered = hostPlayers.reduce((sum, p) => {
      const stats = p.marathon_stats || {};
      return sum + (stats.total_answered || 0);
    }, 0);

    const totalCorrect = hostPlayers.reduce((sum, p) => {
      const stats = p.marathon_stats || {};
      return sum + (stats.correct_count || 0);
    }, 0);

    const accuracy = totalAnswered > 0 ? Math.round((totalCorrect / totalAnswered) * 100) : 0;

    let bestStreakVal = 0;
    let bestStreakPlayer = null;
    let mostCorrectVal = 0;
    let mostCorrectPlayer = null;

    hostPlayers.forEach(p => {
      const stats = p.marathon_stats || {};
      const pBest = stats.best_streak || 0;
      if (pBest > bestStreakVal) {
        bestStreakVal = pBest;
        bestStreakPlayer = p;
      }
      const pCorrect = stats.correct_count || 0;
      if (pCorrect > mostCorrectVal) {
        mostCorrectVal = pCorrect;
        mostCorrectPlayer = p;
      }
    });

    const activeStudents = hostPlayers.filter(p => {
      const stats = p.marathon_stats || {};
      return (stats.total_answered || 0) > 0;
    }).length;

    return { totalAnswered, accuracy, bestStreak: bestStreakVal, activeStudents, bestStreakPlayer, mostCorrectPlayer, mostCorrectCount: mostCorrectVal };
  }, [hostPlayers]);

  const startMarathonHosting = async (gameId, options = {}) => {
    setError('');
    setLoading(true);
    try {
      setCurrentOptions({ ...options, marathonMode: true });
      const game = await pb.collection('dahoot_games').getOne(gameId);

      const qList = await pb.collection('dahoot_questions').getFullList({
        filter: pb.filter("game_id = {:gameId}", { gameId })
      });

      if (qList.length === 0) {
        throw new Error('This game has no questions. Please add questions first.');
      }

      let activeQuestions = [...qList];
      if (options.questionTypes && options.questionTypes.length > 0) {
        activeQuestions = activeQuestions.filter(q => options.questionTypes.includes(q.type || 'MULTIPLE_CHOICE'));
      }

      if (activeQuestions.length === 0) {
        throw new Error('No questions match the selected criteria.');
      }

      if (options.randomize !== false) {
        activeQuestions = shuffleArray(activeQuestions);
      }

      const pacingMode = options.pacingMode || 'student';
      const pin = await generateUniquePin();

      const room = await pb.collection('dahoot_rooms').create({
        code: pin,
        game_id: gameId,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: activeQuestions.map(q => q.id),
        timer_duration: 0,
        pacing_mode: pacingMode,
        marathon_mode: true,
        wrap_up_timer: 60,
        wrap_up_start_time: null,
        question_pool_size: activeQuestions.length,
        max_questions: options.maxQuestions || null,
        randomize_questions: options.randomize !== false
      });

      setHostRoom(room);
      setQuestions(activeQuestions);
      localStorage.setItem('dahoot_host_room_id', room.id);
      setView('marathonHost');
    } catch (err) {
      console.error(err);
      setError('Failed to start marathon: ' + err.message);
      alert('Failed to start marathon: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const startVocabMarathonHosting = async (vocabList, options = {}) => {
    setError('');
    if (!vocabList || !vocabList.id) {
      setError('Please select a vocabulary list to host.');
      return;
    }
    setLoading(true);
    try {
      const vocabConfig = {
        direction: options.direction || 'def_to_term',
        showTranslationHint: options.showTranslationHint !== false,
        randomize: options.randomize !== false,
        maxQuestions: parseInt(options.maxQuestions, 10) || 0,
        marathonMode: true,
        pacingMode: options.pacingMode || 'student'
      };
      setCurrentOptions(vocabConfig);

      const activeQuestions = generateVocabQuestions(vocabList.entries, vocabConfig);
      if (activeQuestions.length === 0) {
        throw new Error('This vocabulary list needs at least 2 terms to start a marathon.');
      }

      const pin = await generateUniquePin();
      const room = await pb.collection('dahoot_rooms').create({
        code: pin,
        vocab_list_id: vocabList.id,
        vocab_questions: activeQuestions,
        vocab_config: vocabConfig,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: activeQuestions.map(q => q.id),
        timer_duration: 0,
        pacing_mode: vocabConfig.pacingMode,
        marathon_mode: true,
        wrap_up_timer: 60,
        wrap_up_start_time: null,
        question_pool_size: activeQuestions.length,
        max_questions: vocabConfig.maxQuestions || null,
        randomize_questions: vocabConfig.randomize !== false
      });

      setHostRoom(room);
      setQuestions(activeQuestions);
      localStorage.setItem('dahoot_host_room_id', room.id);
      setView('marathonHost');
    } catch (err) {
      console.error(err);
      setError('Failed to start vocabulary marathon: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const adoptRoom = useCallback((room, activeQuestions, players) => {
    setHostRoom(room);
    setQuestions(activeQuestions);
    setHostPlayers(players);
    setCurrentOptions({
      timerDuration: room.timer_duration,
      maxQuestions: room.max_questions,
      randomize: room.randomize_questions,
      marathonMode: room.marathon_mode,
      pacingMode: room.pacing_mode
    });
    localStorage.setItem('dahoot_host_room_id', room.id);
  }, []);

  const clearRoom = () => {
    setHostRoom(null);
    setQuestions([]);
    setHostPlayers([]);
  };

  const restartRoomWithGame = async (gameId, options = {}) => {
    if (!hostRoom) return;
    setError('');
    setLoading(true);
    try {
      let qList = await pb.collection('dahoot_questions').getFullList({
        filter: pb.filter("game_id = {:gameId}", { gameId })
      });
      
      if (qList.length === 0) {
        throw new Error('This game has no questions. Please add questions in the Question Bank Manager first.');
      }
      
      // Filter by question types if specified
      let activeQuestions = [...qList];
      if (options.questionTypes && options.questionTypes.length > 0) {
        activeQuestions = activeQuestions.filter(q => options.questionTypes.includes(q.type || 'MULTIPLE_CHOICE'));
      }

      if (activeQuestions.length === 0) {
        throw new Error('This game has no questions matching the selected question types.');
      }

      // Shuffle if randomize option is enabled
      const shouldRandomize = options.randomize !== false;
      if (shouldRandomize) {
        for (let i = activeQuestions.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [activeQuestions[i], activeQuestions[j]] = [activeQuestions[j], activeQuestions[i]];
        }
      } else {
        // Default sort by created
        activeQuestions.sort((a, b) => a.created.localeCompare(b.created));
      }

      // Limit question count if specified and valid
      if (options.maxQuestions && options.maxQuestions > 0) {
        activeQuestions = activeQuestions.slice(0, options.maxQuestions);
      }
      
      setQuestions(activeQuestions);
      const questionIds = activeQuestions.map(q => q.id);

      // Reset all players currently in this room: score=0, answers={}, last_answered_index=-1
      const shuffle = (arr) => {
        const res = [...arr];
        for (let i = res.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [res[i], res[j]] = [res[j], res[i]];
        }
        return res;
      };

      const playerUpdates = hostPlayers.map(p => {
        const updateData = {
          score: 0,
          answers: {},
          last_answered_index: -1,
          is_inactive: false,
          marathon_stats: {
            total_answered: 0,
            correct_count: 0,
            current_streak: 0,
            best_streak: 0,
            longest_streak: 0,
            fastest_correct: null,
            lap: 0,
            question_history: []
          },
          session_start_time: new Date().toISOString(),
          last_answer_time: null,
          lap_question_ids: shouldRandomize ? shuffle(questionIds) : [...questionIds]
        };
        return pb.collection('dahoot_players').update(p.id, updateData).catch(err => {
          console.warn(`Failed to update player ${p.id} during session restart:`, err);
          return null;
        });
      });
      await Promise.all(playerUpdates);

      // Update room to transition back to LOBBY
      const updatePayload = {
        game_id: gameId,
        vocab_list_id: '',
        vocab_questions: null,
        vocab_config: null,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: questionIds,
        timer_duration: options.marathonMode ? 0 : (options.timerDuration !== undefined ? options.timerDuration : 20),
        pacing_mode: options.marathonMode ? 'student' : '',
        marathon_mode: !!options.marathonMode,
        wrap_up_timer: options.marathonMode ? 60 : 0,
        wrap_up_start_time: null,
        question_pool_size: activeQuestions.length,
        max_questions: options.maxQuestions || null,
        randomize_questions: shouldRandomize
      };

      const updatedRoom = await pb.collection('dahoot_rooms').update(hostRoom.id, updatePayload);

      setHostRoom(updatedRoom);
      setCurrentOptions(options);

      // Transition the teacher view if pacing mode changed
      if (options.marathonMode) {
        setView('marathonHost');
      } else {
        setView('host');
      }
    } catch (err) {
      console.error(err);
      setError('Failed to restart game: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const restartRoomWithVocab = async (vocabListId, options = {}) => {
    if (!hostRoom || !vocabListId) return;
    setError('');
    setLoading(true);
    try {
      const vocabList = await pb.collection('dahoot_vocab_lists').getOne(vocabListId);
      const mergedOptions = { ...(hostRoom.vocab_config || {}), ...options };
      const activeQuestions = generateVocabQuestions(vocabList.entries, mergedOptions);
      if (activeQuestions.length === 0) {
        throw new Error('This vocabulary list needs at least 2 terms to restart.');
      }

      setQuestions(activeQuestions);
      const questionIds = activeQuestions.map(q => q.id);
      const shouldRandomize = mergedOptions.randomize !== false;

      const playerUpdates = hostPlayers.map(p => {
        const updateData = {
          score: 0,
          answers: {},
          last_answered_index: -1,
          is_inactive: false,
          marathon_stats: {
            total_answered: 0,
            correct_count: 0,
            current_streak: 0,
            best_streak: 0,
            longest_streak: 0,
            fastest_correct: null,
            lap: 0,
            question_history: []
          },
          session_start_time: new Date().toISOString(),
          last_answer_time: null,
          lap_question_ids: shouldRandomize ? shuffleArray(questionIds) : [...questionIds]
        };
        return pb.collection('dahoot_players').update(p.id, updateData).catch(err => {
          console.warn(`Failed to update player ${p.id} during vocab marathon restart:`, err);
          return null;
        });
      });
      await Promise.all(playerUpdates);

      const updatedRoom = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        game_id: '',
        vocab_list_id: vocabListId,
        vocab_questions: activeQuestions,
        vocab_config: mergedOptions,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: questionIds,
        timer_duration: mergedOptions.marathonMode ? 0 : (mergedOptions.timerDuration !== undefined ? mergedOptions.timerDuration : 20),
        pacing_mode: mergedOptions.marathonMode ? 'student' : '',
        marathon_mode: !!mergedOptions.marathonMode,
        wrap_up_timer: mergedOptions.marathonMode ? 60 : 0,
        wrap_up_start_time: null,
        question_pool_size: activeQuestions.length,
        max_questions: mergedOptions.maxQuestions || null,
        randomize_questions: shouldRandomize
      });

      setHostRoom(updatedRoom);
      setCurrentOptions(mergedOptions);
      setView(mergedOptions.marathonMode ? 'marathonHost' : 'host');
    } catch (err) {
      console.error(err);
      setError('Failed to restart vocabulary marathon: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const hostPlayAgain = async (options) => {
    if (!hostRoom) return;
    if (hostRoom.vocab_list_id) {
      await restartRoomWithVocab(hostRoom.vocab_list_id, options || hostRoom.vocab_config || currentOptions);
      return;
    }
    await restartRoomWithGame(hostRoom.game_id, options || currentOptions);
  };

  const hostChangeGame = async (gameId, options = {}) => {
    if (!hostRoom) return;
    await restartRoomWithGame(gameId, options);
  };

  useEffect(() => {
    if (hostRoom?.code) {
      const joinUrlStr = `${window.location.origin}${window.location.pathname}?pin=${hostRoom.code}&openExternalBrowser=1`;
      import('qrcode')
        .then(({ default: QRCode }) => {
          QRCode.toDataURL(joinUrlStr, {
            width: 256,
            margin: 1,
            color: {
              dark: '#0f172a',
              light: '#ffffff'
            }
          })
          .then(url => setQrCodeUrl(url))
          .catch(err => console.error("Error generating QR code:", err));
        })
        .catch(err => console.error("Failed to load qrcode library dynamically:", err));
    } else {
      setQrCodeUrl('');
    }
  }, [hostRoom?.code]);

  const joinUrl = hostRoom ? `${window.location.origin}${window.location.pathname}?pin=${hostRoom.code}&openExternalBrowser=1` : '';

  const handleCopyLink = () => {
    if (!joinUrl) return;
    navigator.clipboard.writeText(joinUrl)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      })
      .catch(err => console.error("Failed to copy link:", err));
  };

  const fetchPlayers = async () => {
    if (!hostRoom) return;
    try {
      const players = await pb.collection('dahoot_players').getFullList({
        filter: pb.filter("room_id = {:roomId}", { roomId: hostRoom.id }),
        sort: '-score'
      });
      // Stable sort client-side: score desc, then name/id asc
      players.sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        return (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id);
      });
      setHostPlayers(players);
    } catch (err) {
      console.error('Error fetching players:', err);
    }
  };

  const hostStartMarathon = async () => {
    if (!hostRoom) return;

    try {
      const updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'QUESTION',
        current_question_index: 0,
        current_question_start_time: new Date().toISOString()
      });
      setHostRoom(updated);
    } catch (err) {
      console.error('Error starting marathon: ' + err.message);
      setError('Failed to start marathon: ' + err.message);
    }
  };

  const hostStartWrapUp = async () => {
    if (!hostRoom) return;

    try {
      const updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'WRAP_UP',
        wrap_up_start_time: new Date().toISOString()
      });
      setHostRoom(updated);
    } catch (err) {
      console.error('Error starting wrap-up timer: ' + err.message);
      setError('Failed to start wrap-up timer: ' + err.message);
    }
  };

  const hostShowLeaderboard = async () => {
    if (!hostRoom) return;

    try {
      const updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'LEADERBOARD'
      });
      setHostRoom(updated);
    } catch (err) {
      console.error('Error showing leaderboard: ' + err.message);
    }
  };

  const reshuffleQuestionIds = () => {
    const ids = [...questions.map(q => q.id)];
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    return ids;
  };

  const hostNextQuestion = async () => {
    if (!hostRoom) return;
    const nextIdx = hostRoom.current_question_index + 1;
    let updated;
    if (nextIdx >= questions.length) {
      const newLap = currentLap + 1;
      const newIds = reshuffleQuestionIds();
      setCurrentLap(newLap);
      const reordered = newIds.map(id => questions.find(q => q.id === id)).filter(Boolean);
      setQuestions(reordered);
      updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'QUESTION',
        question_ids: newIds,
        current_question_index: 0,
        current_question_start_time: new Date().toISOString()
      });
    } else {
      updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'QUESTION',
        current_question_index: nextIdx,
        current_question_start_time: new Date().toISOString()
      });
    }
    if (updated) setHostRoom(updated);
  };

  const hostCancelTimer = async () => {
    if (!hostRoom) return;
    try {
      const updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        timer_duration: 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error('Error cancelling timer:', err);
    }
  };

  const hostEndMarathon = async () => {
    if (!hostRoom) return;

    try {
      const updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'FINISHED'
      });
      setHostRoom(updated);
    } catch (err) {
      console.error('Error ending marathon: ' + err.message);
    }
  };

  const cleanupLocalMarathonState = useCallback(() => {
    setHostRoom(null);
    setHostPlayers([]);
    setQuestions([]);
    setCurrentLap(1);
    setView('selection');
    localStorage.removeItem('dahoot_host_room_id');
  }, [setView]);

  const exitMarathon = async () => {
    const roomId = hostRoom?.id;
    cleanupLocalMarathonState();
    if (roomId) {
      pb.collection('dahoot_rooms').unsubscribe(roomId).catch(() => {});
      try {
        await pb.collection('dahoot_rooms').delete(roomId);
      } catch (err) {
        if (err?.status !== 404) {
          console.error('Error deleting room: ' + err.message);
        }
      }
    }
  };

  useEffect(() => {
    if (!hostRoom) return;

    pb.collection('dahoot_rooms').subscribe(hostRoom.id, async (e) => {
      if (e.action === 'update') {
        setHostRoom(e.record);
      } else if (e.action === 'delete') {
        cleanupLocalMarathonState();
      }
    });

    pb.collection('dahoot_players').subscribe('*', (e) => {
      if (e.record.room_id !== hostRoom.id) return;
      setHostPlayers((prev) => {
        if (e.action === 'delete') {
          return prev.filter((p) => p.id !== e.record.id);
        }
        const exists = prev.some((p) => p.id === e.record.id);
        const next = exists
          ? prev.map((p) => (p.id === e.record.id ? e.record : p))
          : [...prev, e.record];
        return sortPlayersStable(next);
      });
    });

    fetchPlayers();

    return () => {
      pb.collection('dahoot_rooms').unsubscribe(hostRoom.id);
      pb.collection('dahoot_players').unsubscribe('*');
    };
  }, [hostRoom?.id]);

  useEffect(() => {
    if (hostRoom?.status !== 'WRAP_UP' || !hostRoom?.wrap_up_start_time) return;

    const startTime = new Date(hostRoom.wrap_up_start_time).getTime();
    const wrapUpDuration = hostRoom.wrap_up_timer || 60;

    const interval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      const remaining = Math.max(0, wrapUpDuration - elapsed);
      setWrapUpTimeLeft(remaining);

      if (remaining <= 0) {
        clearInterval(interval);
        hostShowLeaderboard();
      }
    }, 200);

    return () => clearInterval(interval);
  }, [hostRoom?.status, hostRoom?.wrap_up_start_time]);

  useEffect(() => {
    if (!hostRoom || hostRoom.status !== 'QUESTION' || hostPlayers.length === 0) return;

    const activePlayers = hostPlayers.filter((p) => !p.is_inactive);
    if (activePlayers.length === 0) return;

    const allPassedFirstLap = activePlayers.every(p => (p.marathon_stats?.lap || 0) >= 1);
    if (!allPassedFirstLap) return;

    const poolSize = hostRoom.question_pool_size || questions.length;
    const threshold = Math.ceil(poolSize * 0.8);

    const allMastered = activePlayers.every(p => {
      const correctIds = new Set(
        Object.entries(p.answers || {})
          .filter(([, val]) => isStoredAnswerCorrect(val))
          .map(([qId]) => qId)
      );
      const history = p.marathon_stats?.question_history || [];
      history.filter(h => h.is_correct).forEach(h => correctIds.add(h.question_id));
      return correctIds.size >= threshold;
    });

    if (allMastered) {
      hostEndMarathon();
    }
  }, [hostPlayers, hostRoom?.status]);

  const hostRemovePlayer = async (playerId) => {
    try {
      await pb.collection('dahoot_players').delete(playerId);
    } catch (err) {
      console.error('Error removing player:', err);
    }
  };

  const hostSetPlayerInactive = async (playerId, isInactive) => {
    try {
      await pb.collection('dahoot_players').update(playerId, {
        is_inactive: Boolean(isInactive)
      });
    } catch (err) {
      console.error('Error updating player inactive state:', err);
    }
  };

  const hostSoftBootPlayers = async (playerIds = []) => {
    if (!Array.isArray(playerIds) || playerIds.length === 0) return;
    try {
      await Promise.all(
        playerIds.map((id) =>
          pb.collection('dahoot_players').update(id, { is_inactive: true }).catch(() => null)
        )
      );
    } catch (err) {
      console.error('Error soft-booting players:', err);
    }
  };

  return {
    hostRoom,
    hostPlayers,
    questions,
    wrapUpTimeLeft,
    currentLap,
    qrCodeUrl,
    copied,
    joinUrl,
    handleCopyLink,
    loading,
    error,
    isStudentPaced,
    marathonStats,
    startMarathonHosting,
    startVocabMarathonHosting,
    hostStartMarathon,
    hostStartWrapUp,
    hostShowLeaderboard,
    hostShowMarathonLeaderboard: hostShowLeaderboard,
    hostNextQuestion,
    hostCancelTimer,
    hostEndMarathon,
    exitMarathon,
    hostRemovePlayer,
    hostSetPlayerInactive,
    hostSoftBootPlayers,
    gamesList,
    hostPlayAgain,
    hostChangeGame,
    adoptRoom,
    clearRoom
  };
}
