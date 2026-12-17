import { useState, useEffect, useCallback, useRef } from 'react';
import { pb } from '../pb';
import { SAMPLE_GAMES } from '../constants';
import { generateUniquePin } from '../utils/roomPin';
import { generateVocabQuestions } from '../utils/vocabQuestionGenerator';
import { getEffectiveTimerLimit, getRemainingSeconds, isRoomTimerPaused } from '../utils/timer';
import { playTimerTick } from '../utils/soundEffects';

function sortPlayersStable(list) {
  return [...list].sort((a, b) => {
    if ((b.score || 0) !== (a.score || 0)) return (b.score || 0) - (a.score || 0);
    return (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id);
  });
}

function buildRoundBaseline(players) {
  const sorted = sortPlayersStable(players);
  const baseline = {};
  sorted.forEach((p, idx) => {
    baseline[p.id] = { score: p.score || 0, rank: idx + 1 };
  });
  return baseline;
}

export function useHostGame(view, setView) {
  const [gamesList, setGamesList] = useState([]);
  const [hostRoom, setHostRoom] = useState(null);
  const [hostPlayers, setHostPlayers] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [hostTimeLeft, setHostTimeLeft] = useState(20);
  const [roundBaseline, setRoundBaseline] = useState({});
  const [qrCodeUrl, setQrCodeUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [currentOptions, setCurrentOptions] = useState({});

  const hostRoomRef = useRef(hostRoom);
  const hostPlayersRef = useRef(hostPlayers);
  const transitioningRef = useRef(false);
  const lastTickSecondRef = useRef(null);
  const nextTimerOverriddenRef = useRef(false);

  useEffect(() => {
    hostRoomRef.current = hostRoom;
  }, [hostRoom]);

  useEffect(() => {
    hostPlayersRef.current = hostPlayers;
  }, [hostPlayers]);

  // Fetch games list
  const fetchGames = async () => {
    try {
      const list = await pb.collection('dahoot_games').getFullList({
        sort: '-created'
      });
      setGamesList(list);
    } catch (err) {
      console.error("Error fetching games list for host:", err);
    }
  };

  useEffect(() => {
    fetchGames();
  }, []);

  // Generate QR code whenever the host room code is generated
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

  // Subscribe to players when hosting a room
  useEffect(() => {
    if (view !== 'host' || !hostRoom) return;

    const fetchPlayers = async () => {
      try {
        const list = await pb.collection('dahoot_players').getFullList({
          filter: pb.filter("room_id = {:roomId}", { roomId: hostRoom.id }),
          sort: '-score'
        });
        setHostPlayers(sortPlayersStable(list));
      } catch (err) {
        console.error("Error fetching players:", err);
      }
    };

    fetchPlayers();

    // Patch hostPlayers in-place on realtime events to avoid full-list refetches on heartbeats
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

    // Subscribe to room updates to keep state synced if changed elsewhere
    pb.collection('dahoot_rooms').subscribe(hostRoom.id, (e) => {
      if (e.action === 'update') {
        setHostRoom(e.record);
      }
    });

    return () => {
      pb.collection('dahoot_players').unsubscribe('*');
      pb.collection('dahoot_rooms').unsubscribe(hostRoom.id);
    };
  }, [view, hostRoom?.id]);

  // Host Timer Control
  useEffect(() => {
    if (view !== 'host' || !hostRoom || hostRoom.status !== 'QUESTION') {
      lastTickSecondRef.current = null;
      return;
    }

    if (hostRoom.timer_duration === 0) {
      setHostTimeLeft(null);
      lastTickSecondRef.current = null;
      return;
    }

    const activeQuestion = questions[hostRoom.current_question_index];

    if (isRoomTimerPaused(hostRoom)) {
      setHostTimeLeft(getRemainingSeconds(hostRoom, activeQuestion));
      lastTickSecondRef.current = null;
      return;
    }

    if (!hostRoom.current_question_start_time) {
      setHostTimeLeft(getEffectiveTimerLimit(hostRoom, activeQuestion));
      return;
    }

    const updateTimer = () => {
      const remaining = getRemainingSeconds(hostRoom, activeQuestion);
      setHostTimeLeft(remaining);

      if (remaining > 0 && remaining <= 5 && lastTickSecondRef.current !== remaining) {
        lastTickSecondRef.current = remaining;
        playTimerTick(remaining <= 3);
      }

      if (remaining <= 0) {
        lastTickSecondRef.current = null;
        hostShowLeaderboard();
      }
    };

    updateTimer();
    const interval = setInterval(updateTimer, 200);

    return () => clearInterval(interval);
  }, [
    view,
    hostRoom?.status,
    hostRoom?.current_question_start_time,
    hostRoom?.current_question_index,
    hostRoom?.timer_duration,
    hostRoom?.timer_paused_at,
    hostRoom?.timer_paused_remaining,
    hostRoom?.timer_bonus_seconds,
    questions
  ]);

  // Host Auto-skip: If all active (non-away) players have answered, trigger leaderboard
  useEffect(() => {
    if (view !== 'host' || !hostRoom || hostRoom.status !== 'QUESTION') {
      return;
    }

    const activePlayers = hostPlayers.filter((p) => !p.is_inactive);
    if (activePlayers.length === 0) return;

    const currentIdx = hostRoom.current_question_index;
    const allAnswered = activePlayers.every((p) => p.last_answered_index === currentIdx);

    if (allAnswered) {
      hostShowLeaderboard();
    }
  }, [view, hostRoom?.status, hostPlayers, hostRoom?.current_question_index]);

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

  const startHosting = async (gameId, options = {}) => {
    setError('');
    if (!gameId) {
      setError('Please select a game to host.');
      return;
    }
    setLoading(true);
    try {
      setCurrentOptions(options);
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
      if (options.randomize) {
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

      // Generate a unique 4-digit PIN across all rooms
      const pin = await generateUniquePin();

      const questionIds = activeQuestions.map(q => q.id);

      const timerDuration = options.timerDuration !== undefined ? options.timerDuration : 20;

      const room = await pb.collection('dahoot_rooms').create({
        code: pin,
        game_id: gameId,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: questionIds,
        timer_duration: timerDuration,
        configured_timer_duration: timerDuration,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });

      setHostRoom(room);
      localStorage.setItem('dahoot_host_room_id', room.id);
      setView('host');
    } catch (err) {
      console.error(err);
      setError('Failed to create hosting room: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const startVocabHosting = async (vocabList, options = {}) => {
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
        timerDuration: options.timerDuration !== undefined ? options.timerDuration : 20
      };
      setCurrentOptions(vocabConfig);

      const activeQuestions = generateVocabQuestions(vocabList.entries, vocabConfig);
      if (activeQuestions.length === 0) {
        throw new Error('This vocabulary list needs at least 2 terms to host a game.');
      }

      setQuestions(activeQuestions);

      const pin = await generateUniquePin();
      const questionIds = activeQuestions.map(q => q.id);
      const timerDuration = vocabConfig.timerDuration;

      const room = await pb.collection('dahoot_rooms').create({
        code: pin,
        vocab_list_id: vocabList.id,
        vocab_questions: activeQuestions,
        vocab_config: vocabConfig,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: questionIds,
        timer_duration: timerDuration,
        configured_timer_duration: timerDuration,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });

      setHostRoom(room);
      localStorage.setItem('dahoot_host_room_id', room.id);
      setView('host');
    } catch (err) {
      console.error(err);
      setError('Failed to create vocabulary hosting room: ' + err.message);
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
        configured_timer_duration: options.marathonMode ? 0 : (options.timerDuration !== undefined ? options.timerDuration : 20),
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0,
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
          console.warn(`Failed to update player ${p.id} during vocab restart:`, err);
          return null;
        });
      });
      await Promise.all(playerUpdates);

      const timerDuration = mergedOptions.marathonMode ? 0 : (mergedOptions.timerDuration !== undefined ? mergedOptions.timerDuration : 20);
      const updatedRoom = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        game_id: '',
        vocab_list_id: vocabListId,
        vocab_questions: activeQuestions,
        vocab_config: mergedOptions,
        current_question_index: 0,
        status: 'LOBBY',
        current_question_start_time: '',
        question_ids: questionIds,
        timer_duration: timerDuration,
        configured_timer_duration: timerDuration,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0,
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
      setError('Failed to restart vocabulary game: ' + err.message);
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

  const hostStartGame = async () => {
    const room = hostRoomRef.current;
    if (!room) return;
    try {
      setRoundBaseline(buildRoundBaseline(hostPlayersRef.current));
      nextTimerOverriddenRef.current = false;
      const firstQuestion = questions[0];
      const baseConfigured =
        room.configured_timer_duration !== undefined && room.configured_timer_duration !== null
          ? room.configured_timer_duration
          : (room.timer_duration !== undefined ? room.timer_duration : 20);
      const firstDuration = firstQuestion?.type === 'DISCUSSION' ? 0 : baseConfigured;

      const updated = await pb.collection('dahoot_rooms').update(room.id, {
        status: 'QUESTION',
        current_question_index: 0,
        current_question_start_time: new Date().toISOString(),
        timer_duration: firstDuration,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error starting game:", err);
      setError("Failed to start game: " + err.message);
    }
  };

  const hostShowLeaderboard = async () => {
    const room = hostRoomRef.current;
    if (!room || room.status !== 'QUESTION' || transitioningRef.current) return;
    transitioningRef.current = true;
    try {
      const updated = await pb.collection('dahoot_rooms').update(room.id, {
        status: 'LEADERBOARD',
        timer_paused_at: '',
        timer_paused_remaining: 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error transitioning to leaderboard:", err);
    } finally {
      transitioningRef.current = false;
    }
  };

  const hostNextQuestion = async () => {
    const room = hostRoomRef.current;
    if (!room) return;
    const nextIdx = room.current_question_index + 1;
    let updated;
    if (nextIdx >= questions.length) {
      updated = await pb.collection('dahoot_rooms').update(room.id, {
        status: 'FINISHED',
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });
    } else {
      setRoundBaseline(buildRoundBaseline(hostPlayersRef.current));
      const nextQuestion = questions[nextIdx];
      const baseConfigured =
        room.configured_timer_duration !== undefined && room.configured_timer_duration !== null
          ? room.configured_timer_duration
          : (room.timer_duration || 20);
      const nextDuration =
        nextQuestion?.type === 'DISCUSSION' && !nextTimerOverriddenRef.current
          ? 0
          : baseConfigured;
      nextTimerOverriddenRef.current = false;

      updated = await pb.collection('dahoot_rooms').update(room.id, {
        status: 'QUESTION',
        current_question_index: nextIdx,
        current_question_start_time: new Date().toISOString(),
        timer_duration: nextDuration,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });
    }
    if (updated) setHostRoom(updated);
  };

  const hostEndGame = async () => {
    if (!hostRoom) return;
    try {
      const updated = await pb.collection('dahoot_rooms').update(hostRoom.id, {
        status: 'FINISHED'
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error ending game:", err);
    }
  };

  const hostCloseRoom = async () => {
    if (!hostRoom) return;
    try {
      await pb.collection('dahoot_rooms').delete(hostRoom.id);
      setHostRoom(null);
      setHostPlayers([]);
      setView('selection');
      localStorage.removeItem('dahoot_host_room_id');
    } catch (err) {
      console.error("Error closing room:", err);
      setView('selection');
      localStorage.removeItem('dahoot_host_room_id');
    }
  };

  const seedQuestions = async () => {
    try {
      setLoading(true);
      const list = await pb.collection('dahoot_games').getList(1, 1);
      if (list.totalItems === 0) {
        for (const gameEntry of SAMPLE_GAMES) {
          const { questions, ...gameData } = gameEntry;
          const newGame = await pb.collection('dahoot_games').create(gameData);
          if (Array.isArray(questions)) {
            for (const q of questions) {
              await pb.collection('dahoot_questions').create({
                ...q,
                game_id: newGame.id
              });
            }
          }
        }
        alert("Sample games and questions seeded successfully!");
      } else {
        alert("Games database already has data.");
      }
      await fetchGames();
    } catch (err) {
      alert("Failed to seed questions: " + err.message);
    } finally {
      setLoading(false);
    }
  };

  const hostCancelTimer = async () => {
    const room = hostRoomRef.current;
    if (!room) return;
    try {
      const updated = await pb.collection('dahoot_rooms').update(room.id, {
        timer_duration: 0,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error cancelling timer:", err);
    }
  };

  const hostRestoreTimer = async (overrideDuration) => {
    const room = hostRoomRef.current;
    if (!room) return;
    const targetDuration = overrideDuration !== undefined
      ? overrideDuration
      : (room.configured_timer_duration || 20);
    try {
      const updatePayload = {
        timer_duration: targetDuration,
        configured_timer_duration: targetDuration,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      };
      if (room.status === 'QUESTION') {
        updatePayload.current_question_start_time = new Date().toISOString();
      }
      const updated = await pb.collection('dahoot_rooms').update(room.id, updatePayload);
      setHostRoom(updated);
    } catch (err) {
      console.error("Error restoring timer:", err);
    }
  };

  const hostToggleTimer = async () => {
    const room = hostRoomRef.current;
    if (!room) return;
    if (room.timer_duration > 0) {
      await hostCancelTimer();
    } else {
      await hostRestoreTimer();
    }
  };

  const hostPauseTimer = async () => {
    const room = hostRoomRef.current;
    if (!room || room.status !== 'QUESTION' || room.timer_duration === 0 || isRoomTimerPaused(room)) return;
    const activeQuestion = questions[room.current_question_index];
    const remaining = getRemainingSeconds(room, activeQuestion);
    try {
      const updated = await pb.collection('dahoot_rooms').update(room.id, {
        timer_paused_at: new Date().toISOString(),
        timer_paused_remaining: remaining ?? 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error pausing timer:", err);
    }
  };

  const hostResumeTimer = async () => {
    const room = hostRoomRef.current;
    if (!room || room.status !== 'QUESTION' || !isRoomTimerPaused(room)) return;
    const activeQuestion = questions[room.current_question_index];
    const limit = getEffectiveTimerLimit(room, activeQuestion);
    const pausedRem = Number(room.timer_paused_remaining ?? 0);
    const elapsedMs = Math.max(0, limit - pausedRem) * 1000;
    const newStart = new Date(Date.now() - elapsedMs).toISOString();
    try {
      const updated = await pb.collection('dahoot_rooms').update(room.id, {
        current_question_start_time: newStart,
        timer_paused_at: '',
        timer_paused_remaining: 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error resuming timer:", err);
    }
  };

  const hostAddTime = async (seconds = 15) => {
    const room = hostRoomRef.current;
    if (!room || room.status !== 'QUESTION' || room.timer_duration === 0) return;
    const nextBonus = (Number(room.timer_bonus_seconds) || 0) + seconds;
    const payload = {
      timer_bonus_seconds: nextBonus
    };
    if (isRoomTimerPaused(room)) {
      payload.timer_paused_remaining = Math.max(0, Number(room.timer_paused_remaining ?? 0) + seconds);
    }
    try {
      const updated = await pb.collection('dahoot_rooms').update(room.id, payload);
      setHostRoom(updated);
    } catch (err) {
      console.error("Error adding time:", err);
    }
  };

  const hostSetNextTimer = async (seconds) => {
    const room = hostRoomRef.current;
    if (!room) return;
    nextTimerOverriddenRef.current = true;
    try {
      const updated = await pb.collection('dahoot_rooms').update(room.id, {
        timer_duration: seconds,
        configured_timer_duration: seconds,
        timer_paused_at: '',
        timer_paused_remaining: 0,
        timer_bonus_seconds: 0
      });
      setHostRoom(updated);
    } catch (err) {
      console.error("Error setting next question timer:", err);
    }
  };

  const hostRemovePlayer = async (playerId) => {
    try {
      await pb.collection('dahoot_players').delete(playerId);
    } catch (err) {
      console.error("Error removing player:", err);
    }
  };

  const hostSetPlayerInactive = async (playerId, isInactive) => {
    try {
      await pb.collection('dahoot_players').update(playerId, {
        is_inactive: Boolean(isInactive)
      });
    } catch (err) {
      console.error("Error updating player inactive state:", err);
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
      console.error("Error soft-booting players:", err);
    }
  };

  return {
    gamesList,
    hostRoom,
    hostPlayers,
    questions,
    hostTimeLeft,
    roundBaseline,
    qrCodeUrl,
    copied,
    loading,
    error,
    joinUrl,
    handleCopyLink,
    startHosting,
    startVocabHosting,
    hostStartGame,
    hostShowLeaderboard,
    hostNextQuestion,
    hostEndGame,
    hostCloseRoom,
    hostCancelTimer,
    hostRestoreTimer,
    hostToggleTimer,
    hostPauseTimer,
    hostResumeTimer,
    hostAddTime,
    hostSetNextTimer,
    seedQuestions,
    refreshGames: fetchGames,
    hostRemovePlayer,
    hostSetPlayerInactive,
    hostSoftBootPlayers,
    hostPlayAgain,
    hostChangeGame,
    adoptRoom,
    clearRoom
  };
}
