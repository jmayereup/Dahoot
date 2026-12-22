import { useState, useEffect, useCallback, useRef } from 'react';
import { pb } from '../pb';
import { shuffleArray } from '../utils/shuffle';
import { isAnswerCorrect } from '../utils/questionSchema';
import { HEARTBEAT_INTERVAL_MS } from '../utils/playerPresence';
import { calculateSpeedPoints, getMarathonSpeedWindowSeconds } from '../utils/timer';

export function useMarathonPlayer(view, setView, onStandardRoom) {
  const [playerRoom, setPlayerRoom] = useState(null);
  const [playerRecord, setPlayerRecord] = useState(null);
  const playerRoomRef = useRef(playerRoom);
  const playerRecordRef = useRef(playerRecord);
  useEffect(() => {
    playerRoomRef.current = playerRoom;
  }, [playerRoom]);
  useEffect(() => {
    playerRecordRef.current = playerRecord;
  }, [playerRecord]);
  const [allQuestions, setAllQuestions] = useState([]);
  const [playerSelectedIdx, setPlayerSelectedIdx] = useState(null);
  const [playerFeedback, setPlayerFeedback] = useState(null);
  const [currentLapQuestions, setCurrentLapQuestions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [removedReason, setRemovedReason] = useState(''); // 'removed' or 'closed'
  const questionStartMetaRef = useRef({ key: null, startedAt: null });

  const isStudentPaced = playerRoom?.pacing_mode === 'student';

  const playerQuestionIndex = playerRecord
    ? (playerRecord.last_answered_index ?? -1) + 1
    : 0;

  const totalLapQuestions = currentLapQuestions.length;
  const hasMoreQuestions = totalLapQuestions > 0 && (
    playerQuestionIndex < totalLapQuestions ||
    (isStudentPaced && playerQuestionIndex >= totalLapQuestions)
  );
  const isRoomFinished = playerRoom?.status === 'FINISHED';
  const isFinished = isRoomFinished;
  const currentLap = (playerRecord?.marathon_stats?.lap || 0) + 1;

  const currentQuestion = (currentLapQuestions.length > 0 && playerQuestionIndex < currentLapQuestions.length)
    ? currentLapQuestions[playerQuestionIndex]
    : null;

  const isPlayableStatus = playerRoom?.status === 'QUESTION' || playerRoom?.status === 'WRAP_UP';
  const currentQuestionKey = (playerRoom?.id && currentQuestion?.id)
    ? `${playerRoom.id}:${currentLap}:${playerQuestionIndex}:${currentQuestion.id}`
    : null;
  const isQuestionActive = view === 'marathonPlayer' && isPlayableStatus && Boolean(currentQuestionKey) && !playerFeedback && playerSelectedIdx === null;

  useEffect(() => {
    if (view !== 'marathonPlayer' || !isPlayableStatus) {
      questionStartMetaRef.current = { key: null, startedAt: null };
      return;
    }
    if (isQuestionActive && questionStartMetaRef.current.key !== currentQuestionKey) {
      questionStartMetaRef.current = { key: currentQuestionKey, startedAt: Date.now() };
    }
  }, [view, isPlayableStatus, isQuestionActive, currentQuestionKey]);

  const loadAllQuestions = useCallback(async (questionIds, roomOverride = null) => {
    if (!questionIds || questionIds.length === 0) return;
    try {
      const targetRoom = roomOverride || playerRoomRef.current;
      if (targetRoom?.vocab_list_id && Array.isArray(targetRoom?.vocab_questions) && targetRoom.vocab_questions.length > 0) {
        const ordered = questionIds
          .map(id => targetRoom.vocab_questions.find(q => q.id === id))
          .filter(Boolean);
        const finalList = ordered.length > 0 ? ordered : [...targetRoom.vocab_questions];
        setAllQuestions(finalList);
        setCurrentLapQuestions(finalList);
        return;
      }

      const filter = questionIds.map(id => pb.filter("id = {:id}", { id })).join(' || ');
      const questions = await pb.collection('dahoot_questions').getFullList({
        filter,
        sort: 'created'
      });
      const ordered = questionIds.map(id => questions.find(q => q.id === id)).filter(Boolean);
      setAllQuestions(ordered);
      setCurrentLapQuestions(ordered);
    } catch (err) {
      console.error('Error loading questions:', err);
    }
  }, []);

  const joinMarathon = async (pin, playerName) => {
    setError('');
    setRemovedReason('');
    setLoading(true);
    try {
      const room = await pb.collection('dahoot_rooms').getFirstListItem(
        pb.filter("code = {:code} && marathon_mode = true", { code: pin })
      );

      if (!room) {
        throw new Error('Invalid marathon PIN or room not found.');
      }

      if (room.status === 'FINISHED') {
        throw new Error('This marathon has already ended.');
      }

      const normalizedName = playerName.trim().substring(0, 15);
      const playerFilter = pb.filter("room_id = {:roomId} && name = {:name}", { roomId: room.id, name: normalizedName });
      let existingPlayer = null;
      try {
        existingPlayer = await pb.collection('dahoot_players').getFirstListItem(playerFilter);
      } catch (_e) {
      }

      let player;
      const nowIso = new Date().toISOString();
      if (existingPlayer) {
        player = await pb.collection('dahoot_players').update(existingPlayer.id, {
          is_inactive: false,
          last_seen_at: nowIso,
          connection_state: 'online'
        }).catch(() => existingPlayer);
        localStorage.setItem('dahoot_marathon_player_id', player.id);
      } else {
        const initialLapIds = room.randomize_questions
          ? shuffleArray(room.question_ids)
          : [...room.question_ids];

        player = await pb.collection('dahoot_players').create({
          room_id: room.id,
          name: normalizedName,
          score: 0,
          last_answered_index: -1,
          answers: {},
          is_inactive: false,
          last_seen_at: nowIso,
          connection_state: 'online',
          lap_question_ids: initialLapIds,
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
          session_start_time: nowIso,
          last_answer_time: null
        });
        localStorage.setItem('dahoot_marathon_player_id', player.id);
      }

      setPlayerRoom(room);
      setPlayerRecord(player);

      const lapIds = player.lap_question_ids || room.question_ids;
      if (lapIds?.length > 0) {
        await loadAllQuestions(lapIds, room);
      }

      setView('marathonPlayer');
    } catch (err) {
      console.error(err);
      setError('Failed to join marathon: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = async (userAnswer) => {
    if (playerSelectedIdx !== null || !playerRoom || !playerRecord || !currentQuestion) return;
    if (playerRoom.status === 'LOBBY' || playerRoom.status === 'FINISHED') return;

    const submittedAt = Date.now();
    setPlayerSelectedIdx(userAnswer);

    try {
      const question = currentLapQuestions[playerQuestionIndex];
      if (!question) return;

      const isDiscussion = question.type === 'DISCUSSION';
      const isCorrect = isAnswerCorrect(question, userAnswer);

      const startedAt = (questionStartMetaRef.current.key === currentQuestionKey && typeof questionStartMetaRef.current.startedAt === 'number')
        ? questionStartMetaRef.current.startedAt
        : submittedAt;
      const answerTime = Math.max(0, submittedAt - startedAt);

      const speedWindowSeconds = getMarathonSpeedWindowSeconds(playerRoom, question);
      const points = isDiscussion ? 0 : (isCorrect ? calculateSpeedPoints(answerTime, speedWindowSeconds) : 0);
      const currentStats = playerRecord.marathon_stats || {};
      const newStreak = isCorrect ? (currentStats.current_streak || 0) + 1 : 0;
      const bestStreak = Math.max(currentStats.best_streak || 0, newStreak);
      const longestStreak = Math.max(currentStats.longest_streak || 0, newStreak);

      const fastestCorrect = isCorrect
        ? (typeof currentStats.fastest_correct === 'number'
            ? Math.min(currentStats.fastest_correct, answerTime)
            : answerTime)
        : currentStats.fastest_correct;

      const updatedStats = {
        ...currentStats,
        total_answered: (currentStats.total_answered || 0) + 1,
        correct_count: isCorrect ? (currentStats.correct_count || 0) + 1 : currentStats.correct_count || 0,
        current_streak: newStreak,
        best_streak: bestStreak,
        longest_streak: longestStreak,
        fastest_correct: fastestCorrect,
        question_history: [
          ...(currentStats.question_history || []),
          {
            question_id: question.id,
            is_correct: isCorrect,
            answer_time: answerTime,
            timestamp: Date.now()
          }
        ].slice(-50)
      };

      const newIndex = playerQuestionIndex;

      const answerVal = isDiscussion
        ? { text: typeof userAnswer === 'string' ? userAnswer : (userAnswer?.text || ''), isDiscussion: true }
        : isCorrect;

      const updatedPlayer = await pb.collection('dahoot_players').update(playerRecord.id, {
        score: (parseFloat(playerRecord.score) || 0) + points,
        last_answered_index: newIndex,
        answers: {
          ...playerRecord.answers,
          [question.id]: answerVal
        },
        marathon_stats: updatedStats,
        last_answer_time: new Date().toISOString(),
        is_inactive: false,
        last_seen_at: new Date().toISOString(),
        connection_state: 'online'
      });

      setPlayerRecord(updatedPlayer);
      setPlayerFeedback(
        isDiscussion
          ? { correct: true, isDiscussion: true, points: 0, responseText: answerVal.text }
          : { correct: isCorrect, points, answerTimeMs: answerTime }
      );
    } catch (err) {
      console.error('Error submitting answer:', err.message);
      setPlayerSelectedIdx(null);
      setError('Failed to submit answer: ' + err.message);
    }
  };

  const advanceToNextQuestion = async () => {
    if (!playerRoom || playerRoom.status === 'LOBBY' || playerRoom.status === 'FINISHED') return;
    if (isStudentPaced && currentLapQuestions.length > 0 && playerQuestionIndex >= currentLapQuestions.length) {
      try {
        const newIds = shuffleArray(currentLapQuestions.map(q => q.id));
        const newLap = (playerRecord.marathon_stats?.lap || 0) + 1;

        const updatedPlayer = await pb.collection('dahoot_players').update(playerRecord.id, {
          lap_question_ids: newIds,
          last_answered_index: -1,
          marathon_stats: {
            ...playerRecord.marathon_stats,
            lap: newLap
          }
        });

        let ordered = [];
        const currentRoom = playerRoomRef.current;
        if (currentRoom?.vocab_list_id && Array.isArray(currentRoom?.vocab_questions) && currentRoom.vocab_questions.length > 0) {
          ordered = newIds
            .map(id => currentRoom.vocab_questions.find(q => q.id === id))
            .filter(Boolean);
        } else {
          const filter = newIds.map(id => pb.filter("id = {:id}", { id })).join(' || ');
          const questions = await pb.collection('dahoot_questions').getFullList({ filter });
          ordered = newIds.map(id => questions.find(q => q.id === id)).filter(Boolean);
        }

        setPlayerRecord(updatedPlayer);
        setAllQuestions(ordered);
        setCurrentLapQuestions(ordered);
        setPlayerSelectedIdx(null);
        setPlayerFeedback(null);
      } catch (err) {
        console.error('Error advancing to next lap:', err);
        setError('Failed to load next lap. Please try again.');
      }
    } else {
      setPlayerSelectedIdx(null);
      setPlayerFeedback(null);
    }
  };

  const disconnectSession = async () => {
    try {
      localStorage.removeItem('dahoot_marathon_player_id');
    } catch (err) {
      console.error('Error disconnecting:', err);
    }
    setPlayerRoom(null);
    setPlayerRecord(null);
    setAllQuestions([]);
    setCurrentLapQuestions([]);
    setPlayerSelectedIdx(null);
    setPlayerFeedback(null);
    questionStartMetaRef.current = { key: null, startedAt: null };
    setView('selection');
  };

  const exitMarathon = async () => {
    await disconnectSession();
  };

  useEffect(() => {
    if (view !== 'marathonPlayer' || !playerRoom || !playerRecord) return;

    const roomId = playerRoom.id;
    const playerId = playerRecord.id;
    let isMounted = true;
    let roomUnsub = null;
    let playerUnsub = null;

    pb.collection('dahoot_rooms').subscribe(roomId, async (e) => {
      if (!isMounted) return;
      if (e.action === 'update') {
        const updatedRoom = e.record;
        const prevRoom = playerRoomRef.current;

        if (!updatedRoom.marathon_mode) {
          setPlayerRoom(null);
          setPlayerRecord(null);
          setAllQuestions([]);
          setCurrentLapQuestions([]);
          setPlayerSelectedIdx(null);
          setPlayerFeedback(null);
          questionStartMetaRef.current = { key: null, startedAt: null };
          if (onStandardRoom) {
            onStandardRoom(updatedRoom.id, playerId);
          } else {
            setView('player');
          }
          return;
        }

        if (updatedRoom.status === 'LOBBY') {
          setPlayerSelectedIdx(null);
          setPlayerFeedback(null);
        }

        if (updatedRoom.question_ids && JSON.stringify(updatedRoom.question_ids) !== JSON.stringify(prevRoom?.question_ids)) {
          const lapIds = updatedRoom.status === 'LOBBY'
            ? updatedRoom.question_ids
            : (playerRecordRef.current?.lap_question_ids || updatedRoom.question_ids);
          await loadAllQuestions(lapIds, updatedRoom);
        }

        setPlayerRoom(updatedRoom);
      } else if (e.action === 'delete') {
        setRemovedReason('closed');
      }
    }).then(unsub => {
      if (!isMounted) {
        if (typeof unsub === 'function') unsub();
      } else {
        roomUnsub = unsub;
      }
    });

    pb.collection('dahoot_players').subscribe(playerId, (e) => {
      if (!isMounted) return;
      if (e.action === 'update') {
        setPlayerRecord(e.record);
      } else if (e.action === 'delete') {
        setRemovedReason('removed');
      }
    }).then(unsub => {
      if (!isMounted) {
        if (typeof unsub === 'function') unsub();
      } else {
        playerUnsub = unsub;
      }
    });

    return () => {
      isMounted = false;
      if (typeof roomUnsub === 'function') roomUnsub();
      if (typeof playerUnsub === 'function') playerUnsub();
    };
  }, [view, playerRoom?.id, playerRecord?.id]);

  // Live Heartbeat Presence Reporting
  useEffect(() => {
    if (view !== 'marathonPlayer' || !playerRoom || !playerRecord || playerRoom.status === 'FINISHED') {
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
      console.error('Error rejoining marathon active play:', err);
    }
  };

  return {
    playerRoom,
    playerRecord,
    allQuestions,
    currentLapQuestions,
    currentQuestion,
    playerQuestionIndex,
    currentLap,
    playerSelectedIdx,
    playerFeedback,
    error,
    loading,
    isStudentPaced,
    hasMoreQuestions,
    isFinished,
    joinMarathon,
    submitAnswer,
    advanceToNextQuestion,
    rejoinActive,
    disconnectSession,
    exitMarathon,
    removedReason
  };
}
