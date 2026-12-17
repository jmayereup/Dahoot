import { useState, useEffect, useRef } from 'react';
import { pb } from '../pb';
import { isAnswerCorrect } from '../utils/questionSchema';
import { resolveRoomQuestions } from '../utils/roomQuestions';
import { getEffectiveTimerLimit, getRemainingSeconds, isRoomTimerPaused } from '../utils/timer';
import { HEARTBEAT_INTERVAL_MS } from '../utils/playerPresence';

export function usePlayerGame(view, setView, onMarathonRoom) {
  const [joinPin, setJoinPin] = useState('');
  const [playerName, setPlayerName] = useState('');
  
  const [playerRoom, setPlayerRoom] = useState(null);
  const playerRoomRef = useRef(playerRoom);
  useEffect(() => {
    playerRoomRef.current = playerRoom;
  }, [playerRoom]);
  const [playerRecord, setPlayerRecord] = useState(null);
  const [playerQuestions, setPlayerQuestions] = useState([]);
  const [playerTimeLeft, setPlayerTimeLeft] = useState(20);
  const [playerSelectedIdx, setPlayerSelectedIdx] = useState(null);
  const [playerFeedback, setPlayerFeedback] = useState(null); // { correct: boolean, points: number }
  const [removedReason, setRemovedReason] = useState(''); // 'removed' or 'closed'
  const [timerToast, setTimerToast] = useState('');
  const toastTimeoutRef = useRef(null);
  
  const [hasPinFromUrl, setHasPinFromUrl] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const showTimerToast = (message) => {
    setTimerToast(message);
    if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    toastTimeoutRef.current = setTimeout(() => {
      setTimerToast('');
      toastTimeoutRef.current = null;
    }, 2500);
  };

  useEffect(() => {
    return () => {
      if (toastTimeoutRef.current) clearTimeout(toastTimeoutRef.current);
    };
  }, []);

  // Handle URL Pin extraction and Auto-reconnect
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pinParam = params.get('pin');
    if (pinParam) {
      setJoinPin(pinParam.replace(/\D/g, '').substring(0, 4));
      setHasPinFromUrl(true);
    } else {
      if (view === 'player' || view === 'selection') {
        const cachedPlayerId = localStorage.getItem('dahoot_player_id');
        const cachedRoomId = localStorage.getItem('dahoot_room_id');
        if (cachedPlayerId && cachedRoomId && !playerRoom) {
          attemptReconnect(cachedPlayerId, cachedRoomId);
        }
      }
    }
  }, [view]);

  const restoreCachedAnswers = (room, questions) => {
    const cachedFeedbackStr = localStorage.getItem('dahoot_last_feedback');
    if (cachedFeedbackStr) {
      try {
        const cachedFeedback = JSON.parse(cachedFeedbackStr);
        const currentQuestion = questions[room.current_question_index];
        if (currentQuestion && cachedFeedback.questionId === currentQuestion.id) {
          setPlayerFeedback(cachedFeedback.feedback);
        }
      } catch (e) {}
    }
    const cachedSelectedStr = localStorage.getItem('dahoot_last_selected_idx');
    if (cachedSelectedStr) {
      try {
        const cachedSelected = JSON.parse(cachedSelectedStr);
        const currentQuestion = questions[room.current_question_index];
        if (currentQuestion && cachedSelected.questionId === currentQuestion.id) {
          setPlayerSelectedIdx(cachedSelected.selectedIdx);
        }
      } catch (e) {}
    }
  };

  const attemptReconnect = async (playerId, roomId) => {
    try {
      setRemovedReason('');
      setLoading(true);
      const room = await pb.collection('dahoot_rooms').getOne(roomId);
      const player = await pb.collection('dahoot_players').getOne(playerId);
      const finalQuestions = await resolveRoomQuestions(room);
      
      setPlayerRoom(room);
      setPlayerRecord(player);
      setPlayerQuestions(finalQuestions);
      restoreCachedAnswers(room, finalQuestions);
      setView('player');
    } catch (err) {
      console.warn("Could not auto-reconnect to previous session:", err);
      localStorage.removeItem('dahoot_player_id');
      localStorage.removeItem('dahoot_room_id');
    } finally {
      setLoading(false);
    }
  };

  const disconnectSession = () => {
    localStorage.removeItem('dahoot_player_id');
    localStorage.removeItem('dahoot_room_id');
    localStorage.removeItem('dahoot_last_feedback');
    localStorage.removeItem('dahoot_last_selected_idx');
    window.location.reload();
  };

  // Player Real-time updates subscription
  useEffect(() => {
    if (view !== 'player' || !playerRoom || !playerRecord) return;

    // Listen to Room updates
    pb.collection('dahoot_rooms').subscribe(playerRoom.id, async (e) => {
      if (e.action === 'update') {
        const updatedRoom = e.record;
        
        if (updatedRoom.marathon_mode && onMarathonRoom) {
          pb.collection('dahoot_rooms').unsubscribe(playerRoom.id);
          pb.collection('dahoot_players').unsubscribe(playerRecord.id);
          
          setPlayerRoom(null);
          setPlayerRecord(null);
          setPlayerQuestions([]);
          setPlayerSelectedIdx(null);
          setPlayerFeedback(null);
          
          onMarathonRoom(updatedRoom.code, playerRecord.name);
          return;
        }

        // Reset player choice on new question, index change, or lobby transition
        const prevRoom = playerRoomRef.current;
        if (
          updatedRoom.status === 'LOBBY' || 
          (updatedRoom.status === 'QUESTION' && prevRoom?.status !== 'QUESTION') ||
          (updatedRoom.status === 'QUESTION' && updatedRoom.current_question_index !== prevRoom?.current_question_index)
        ) {
          setPlayerSelectedIdx(null);
          setPlayerFeedback(null);
          localStorage.removeItem('dahoot_last_feedback');
          localStorage.removeItem('dahoot_last_selected_idx');
        } else if (updatedRoom.status === 'QUESTION' && prevRoom?.status === 'QUESTION') {
          if (!prevRoom?.timer_paused_at && updatedRoom.timer_paused_at) {
            showTimerToast('⏸ Timer Paused');
          } else if (prevRoom?.timer_paused_at && !updatedRoom.timer_paused_at && updatedRoom.timer_duration > 0) {
            showTimerToast('▶ Timer Resumed');
          } else if ((updatedRoom.timer_bonus_seconds || 0) > (prevRoom?.timer_bonus_seconds || 0)) {
            const added = (updatedRoom.timer_bonus_seconds || 0) - (prevRoom?.timer_bonus_seconds || 0);
            showTimerToast(`⏱ +${added}s added!`);
          }
        }

        setPlayerRoom(updatedRoom);
      } else if (e.action === 'delete') {
        setRemovedReason('closed');
      }
    });

    // Listen to Player updates (e.g. self score updates or kick events)
    pb.collection('dahoot_players').subscribe(playerRecord.id, (e) => {
      if (e.action === 'update') {
        setPlayerRecord(e.record);
      } else if (e.action === 'delete') {
        setRemovedReason('removed');
      }
    });

    return () => {
      pb.collection('dahoot_rooms').unsubscribe(playerRoom.id);
      pb.collection('dahoot_players').unsubscribe(playerRecord.id);
    };
  }, [view, playerRoom?.id, playerRecord?.id]);

  // Dynamically update player questions when the game room changes quiz/questions
  useEffect(() => {
    if (!playerRoom?.id) return;

    let isMounted = true;
    const loadQuestionsForRoom = async () => {
      try {
        const finalQuestions = await resolveRoomQuestions(playerRoom);
        if (isMounted) {
          setPlayerQuestions(finalQuestions);
        }
      } catch (err) {
        console.error("Error updating player questions:", err);
      }
    };

    loadQuestionsForRoom();
    return () => {
      isMounted = false;
    };
  }, [playerRoom?.game_id, playerRoom?.vocab_list_id, JSON.stringify(playerRoom?.question_ids), JSON.stringify(playerRoom?.vocab_questions)]);

  // Player Timer Control
  useEffect(() => {
    if (view !== 'player' || !playerRoom || playerRoom.status !== 'QUESTION') {
      return;
    }

    if (playerRoom.timer_duration === 0) {
      setPlayerTimeLeft(null);
      return;
    }

    const activeQuestion = playerQuestions[playerRoom.current_question_index];

    if (isRoomTimerPaused(playerRoom)) {
      setPlayerTimeLeft(getRemainingSeconds(playerRoom, activeQuestion));
      return;
    }

    if (!playerRoom.current_question_start_time) {
      setPlayerTimeLeft(getEffectiveTimerLimit(playerRoom, activeQuestion));
      return;
    }

    const updateTimer = () => {
      const remaining = getRemainingSeconds(playerRoom, activeQuestion);
      setPlayerTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 200);

    return () => clearInterval(interval);
  }, [
    view,
    playerRoom?.status,
    playerRoom?.current_question_start_time,
    playerRoom?.current_question_index,
    playerRoom?.timer_duration,
    playerRoom?.timer_paused_at,
    playerRoom?.timer_paused_remaining,
    playerRoom?.timer_bonus_seconds,
    playerQuestions
  ]);

  // Live Heartbeat Presence Reporting
  useEffect(() => {
    if (view !== 'player' || !playerRoom || !playerRecord || playerRoom.status === 'FINISHED') {
      return;
    }

    const playerId = playerRecord.id;
    const sendHeartbeat = (stateOverride = null) => {
      const connState =
        stateOverride || (document.visibilityState === 'hidden' ? 'away' : 'online');
      pb.collection('dahoot_players')
        .update(playerId, {
          last_seen_at: new Date().toISOString(),
          connection_state: connState
        })
        .catch(() => {});
    };

    sendHeartbeat();
    const jitter = Math.floor(Math.random() * 2000);
    const interval = setInterval(() => sendHeartbeat(), HEARTBEAT_INTERVAL_MS + jitter);

    const handleVisibilityChange = () => {
      sendHeartbeat(document.visibilityState === 'hidden' ? 'away' : 'online');
    };

    const handlePageHide = () => {
      try {
        const url = `${pb.baseURL}/api/collections/dahoot_players/records/${playerId}`;
        fetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            connection_state: 'offline',
            last_seen_at: new Date().toISOString()
          }),
          keepalive: true
        }).catch(() => {});
      } catch {
        // Ignore errors during unload
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [view, playerRoom?.id, playerRoom?.status, playerRecord?.id]);

  const joinGame = async (e) => {
    e.preventDefault();
    setError('');
    setRemovedReason('');
    if (!joinPin || !playerName) {
      setError('Please fill in both fields.');
      return;
    }

    setLoading(true);
    try {
      let room;
      try {
        room = await pb.collection('dahoot_rooms').getFirstListItem(
          pb.filter("code = {:code}", { code: joinPin.trim() })
        );
      } catch (err) {
        throw new Error('Room not found. Check the code.');
      }

      if (room.marathon_mode && onMarathonRoom) {
        setLoading(false);
        onMarathonRoom(joinPin.trim(), playerName.trim());
        return;
      }

      if (room.status === 'FINISHED') {
        throw new Error('Game already finished.');
      }

      const normalizedName = playerName.trim().substring(0, 15);
      const existing = await pb.collection('dahoot_players').getList(1, 1, {
        filter: pb.filter("room_id = {:roomId} && name = {:name}", { roomId: room.id, name: normalizedName })
      });
      
      let player;
      const nowIso = new Date().toISOString();
      if (existing.totalItems > 0) {
        player = await pb.collection('dahoot_players').update(existing.items[0].id, {
          is_inactive: false,
          last_seen_at: nowIso,
          connection_state: 'online'
        }).catch(() => existing.items[0]);
      } else {
        player = await pb.collection('dahoot_players').create({
          room_id: room.id,
          name: normalizedName,
          score: 0,
          last_answered_index: -1,
          answers: {},
          is_inactive: false,
          last_seen_at: nowIso,
          connection_state: 'online'
        });
      }

      const finalQuestions = await resolveRoomQuestions(room);
      
      localStorage.setItem('dahoot_player_id', player.id);
      localStorage.setItem('dahoot_room_id', room.id);

      setPlayerRoom(room);
      setPlayerRecord(player);
      setPlayerQuestions(finalQuestions);
      restoreCachedAnswers(room, finalQuestions);
      setView('player');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async (userAnswer) => {
    if (!playerRoom || !playerRecord || playerSelectedIdx !== null) return;
    
    const qIndex = playerRoom.current_question_index;
    const activeQuestion = playerQuestions[qIndex];
    if (!activeQuestion) return;

    const duration = playerRoom.timer_duration;
    const isTimerActive = duration !== 0;
    const currentRemaining = isTimerActive ? getRemainingSeconds(playerRoom, activeQuestion) : null;
    if (isTimerActive && currentRemaining !== null && currentRemaining <= 0) {
      setError("Time's up!");
      return;
    }

    setPlayerSelectedIdx(userAnswer);

    const isDiscussion = activeQuestion && activeQuestion.type === 'DISCUSSION';
    const isCorrect = isAnswerCorrect(activeQuestion, userAnswer);

    let points = 0;
    if (isDiscussion) {
      points = 0;
    } else if (isCorrect) {
      const limit = getEffectiveTimerLimit(playerRoom, activeQuestion);
      if (limit <= 0) {
        points = 1000;
      } else {
        const remaining = currentRemaining !== null ? currentRemaining : limit;
        const elapsedSeconds = Math.max(0, limit - remaining);
        points = Math.max(500, Math.round(1000 - (elapsedSeconds / limit) * 500));
      }
    }

    try {
      const currentAnswers = playerRecord.answers || {};
      const answerVal = isDiscussion
        ? { text: typeof userAnswer === 'string' ? userAnswer : (userAnswer?.text || ''), isDiscussion: true }
        : { correct: isCorrect, choice: userAnswer };

      const newAnswers = {
        ...currentAnswers,
        [activeQuestion.id]: answerVal
      };

      const updatedPlayer = await pb.collection('dahoot_players').update(playerRecord.id, {
        score: (parseFloat(playerRecord.score) || 0) + points,
        last_answered_index: qIndex,
        answers: newAnswers,
        is_inactive: false,
        last_seen_at: new Date().toISOString(),
        connection_state: 'online'
      });
      setPlayerRecord(updatedPlayer);
      const feedbackPayload = isDiscussion
        ? { correct: true, isDiscussion: true, points: 0, responseText: typeof userAnswer === 'string' ? userAnswer : (userAnswer?.text || '') }
        : { correct: isCorrect, points };
      setPlayerFeedback(feedbackPayload);

      // Save feedback and selection to localStorage for reconnect support
      localStorage.setItem('dahoot_last_feedback', JSON.stringify({
        questionId: activeQuestion.id,
        feedback: feedbackPayload
      }));
      localStorage.setItem('dahoot_last_selected_idx', JSON.stringify({
        questionId: activeQuestion.id,
        selectedIdx: userAnswer
      }));
    } catch (err) {
      console.error("Error submitting answer:", err);
      setPlayerSelectedIdx(null);
      setError("Failed to submit answer. Try again.");
    }
  };

  const rejoinActive = async () => {
    if (!playerRecord?.id) return;
    try {
      const updated = await pb.collection('dahoot_players').update(playerRecord.id, {
        is_inactive: false,
        last_seen_at: new Date().toISOString(),
        connection_state: 'online'
      });
      setPlayerRecord(updated);
    } catch (err) {
      console.error("Error rejoining active play:", err);
    }
  };

  const exitGame = async () => {
    if (playerRecord?.id) {
      try {
        await pb.collection('dahoot_players').delete(playerRecord.id);
      } catch (err) {
        console.error("Error deleting player record on exit:", err);
      }
    }
    disconnectSession();
  };

  return {
    joinPin,
    setJoinPin,
    playerName,
    setPlayerName,
    playerRoom,
    playerRecord,
    playerQuestions,
    playerTimeLeft,
    playerSelectedIdx,
    playerFeedback,
    timerToast,
    hasPinFromUrl,
    setHasPinFromUrl,
    loading,
    error,
    setError,
    joinGame,
    attemptReconnect,
    submitAnswer,
    rejoinActive,
    disconnectSession,
    exitGame,
    removedReason
  };
}
