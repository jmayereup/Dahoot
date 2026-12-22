import { useState, useEffect, lazy, Suspense } from 'react';
import { pb } from './pb';
import { useHostGame } from './hooks/useHostGame';
import { useHostGameSetup } from './hooks/useHostGameSetup';
import { usePlayerGame } from './hooks/usePlayerGame';
import { useTeacherDashboard } from './hooks/useTeacherDashboard';
import { usePracticeGame } from './hooks/usePracticeGame';
import { useMarathonGame } from './hooks/useMarathonGame';
import { useMarathonHost } from './hooks/useMarathonHost';
import { useMarathonPlayer } from './hooks/useMarathonPlayer';
import { useVocabLists } from './hooks/useVocabLists';
import { useVocabSoloPractice } from './hooks/useVocabSoloPractice';
import { resolveRoomQuestions } from './utils/roomQuestions';
import { useAdSense } from './hooks/useAdSense';
import { LandingPageView } from './components/LandingPageView';
import { ConfirmModal } from './components/ConfirmModal';

// Lazy load secondary views and heavy modules to optimize chunk size
const HostView = lazy(() => import('./components/HostView').then(m => ({ default: m.HostView })));
const HostGameView = lazy(() => import('./components/HostGameView').then(m => ({ default: m.HostGameView })));
const PlayerView = lazy(() => import('./components/PlayerView').then(m => ({ default: m.PlayerView })));
const TeacherDashboard = lazy(() => import('./components/TeacherDashboard').then(m => ({ default: m.TeacherDashboard })));
const AuthView = lazy(() => import('./components/AuthView').then(m => ({ default: m.AuthView })));
const PracticeView = lazy(() => import('./components/PracticeView').then(m => ({ default: m.PracticeView })));
const MarathonView = lazy(() => import('./components/MarathonView').then(m => ({ default: m.MarathonView })));
const MarathonHostView = lazy(() => import('./components/MarathonHostView').then(m => ({ default: m.MarathonHostView })));
const MarathonPlayerView = lazy(() => import('./components/MarathonPlayerView').then(m => ({ default: m.MarathonPlayerView })));
const VocabHostSetupView = lazy(() => import('./components/VocabHostSetupView').then(m => ({ default: m.VocabHostSetupView })));
const VocabSoloView = lazy(() => import('./components/VocabSoloView').then(m => ({ default: m.VocabSoloView })));
const PrivacyNotice = lazy(() =>
  import('./components/PrivacyNotice')
    .then(m => ({ default: m.PrivacyNotice || m.default }))
    .catch(() => ({ default: () => null }))
);
const CookieConsent = PrivacyNotice;

function ViewLoader({ message = "Loading view..." }) {
  return (
    <div className="app-container">
      <div className="panel">
        <div className="spinner" />
        <h2>{message}</h2>
      </div>
    </div>
  );
}

function App() {
  const [view, setView] = useState('selection');
  const [selectedGameId, setSelectedGameId] = useState('');
  const [selectedVocabId, setSelectedVocabId] = useState('');
  const [activeLibraryTab, setActiveLibraryTab] = useState('quizzes');
  const [pocketbaseStatus, setPocketbaseStatus] = useState('checking');
  const [availableSubjects, setAvailableSubjects] = useState(['Math', 'Science', 'English', 'History', 'Geography', 'Foreign Languages', 'Other']);
  const [availableCefrLevels, setAvailableCefrLevels] = useState(['A1', 'A2', 'B1', 'B2', 'C1', 'C2']);
  const [availableLanguages, setAvailableLanguages] = useState(['English', 'Thai', 'Spanish', 'French', 'German', 'Chinese', 'Japanese', 'Korean', 'Russian', 'Other']);
  
  const [isAuthenticated, setIsAuthenticated] = useState(pb.authStore.isValid && !!pb.authStore.record);
  const [currentUser, setCurrentUser] = useState(pb.authStore.record);
  const [showSyncReset, setShowSyncReset] = useState(false);

  // Extract shared quiz or vocab list ID on mount to deep-link directly into setup view
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const quizParam = params.get('quiz');
    const vocabParam = params.get('vocab');
    if (quizParam) {
      setSelectedGameId(quizParam);
      setView('hostGame');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (vocabParam) {
      setSelectedVocabId(vocabParam);
      setActiveLibraryTab('vocab');
      setView('vocabSetup');
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  useAdSense();

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowSyncReset(true);
    }, 8000);
    return () => clearTimeout(timer);
  }, []);

  // Sync auth state, refresh auth token on mount, and listen to auth changes
  useEffect(() => {
    if (pb.authStore.isValid && pb.authStore.record) {
      pb.collection('users').authRefresh()
        .then((authData) => {
          setIsAuthenticated(true);
          setCurrentUser(authData.record);
        })
        .catch((err) => {
          console.warn("[App] Auto authRefresh on mount failed:", err);
          if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
            pb.authStore.clear();
            setIsAuthenticated(false);
            setCurrentUser(null);
          }
        });
    }

    return pb.authStore.onChange((token, record) => {
      setIsAuthenticated(pb.authStore.isValid && !!record);
      setCurrentUser(record);
    });
  }, []);

  const handleLogout = () => {
    pb.authStore.clear();
    setSelectedGameId('');
    hostGameSetup.reset();
    setView('selection');
  };

  // Check PocketBase connection and fetch options on mount
  useEffect(() => {
    pb.collection('dahoot_rooms').getList(1, 1)
      .then(() => {
        setPocketbaseStatus('connected');
        pb.collection('dahoot_options').getFullList()
          .then((records) => {
            const subjects = records.filter(r => r.type === 'subject').map(r => r.value);
            const cefr = records.filter(r => r.type === 'cefr_level').map(r => r.value);
            const langs = records.filter(r => r.type === 'language').map(r => r.value);
            if (subjects.length > 0) setAvailableSubjects(subjects);
            if (cefr.length > 0) setAvailableCefrLevels(cefr);
            if (langs.length > 0) setAvailableLanguages(langs);
          })
          .catch((err) => {
            console.error("Failed to load options from dahoot_options collection:", err);
          });
      })
      .catch((err) => {
        console.error("PocketBase connection check failed:", err);
        setPocketbaseStatus('disconnected');
      });
  }, []);

  // Initialize hooks
  const playerGame = usePlayerGame(view, setView, (pin, name) => {
    marathonPlayer.joinMarathon(pin, name);
  });
  const hostGame = useHostGame(view, setView, playerGame.hasPinFromUrl);
  const hostGameSetup = useHostGameSetup();
  const teacherDashboard = useTeacherDashboard(view, currentUser);
  const practiceGame = usePracticeGame(view, setView);
  const marathonGame = useMarathonGame(view, setView);
  const marathonHost = useMarathonHost(view, setView);
  const marathonPlayer = useMarathonPlayer(view, setView, (roomId, playerId) => {
    playerGame.attemptReconnect(playerId, roomId);
  });
  const vocabListsHook = useVocabLists(currentUser, teacherDashboard.userInfo);
  const vocabSolo = useVocabSoloPractice(setView);

  const [editingReturnView, setEditingReturnView] = useState(null);
  const [editingVocabTarget, setEditingVocabTarget] = useState(null);

  const handleEditGameFromHost = async (gameToEdit) => {
    if (!gameToEdit) return;
    setEditingReturnView('hostGame');
    await teacherDashboard.startEditingGame(gameToEdit);
    setView('teacher');
  };

  const handleEditVocabFromSetup = (vocabToEdit) => {
    if (!vocabToEdit) return;
    setEditingReturnView('vocabSetup');
    setEditingVocabTarget(vocabToEdit);
    setView('teacher');
  };

  const handleFinishEditingGame = () => {
    if (editingReturnView) {
      const returnTo = editingReturnView;
      setEditingReturnView(null);
      setEditingVocabTarget(null);
      hostGame.refreshGames();
      hostGameSetup.reloadQuestions();
      vocabListsHook.fetchVocabLists();
      setView(returnTo);
    }
  };

  // Sync room state between standard host and marathon host when view transitions
  useEffect(() => {
    if (view === 'host' && marathonHost.hostRoom && !hostGame.hostRoom) {
      hostGame.adoptRoom(marathonHost.hostRoom, marathonHost.questions, marathonHost.hostPlayers);
      marathonHost.clearRoom();
    } else if (view === 'marathonHost' && hostGame.hostRoom && !marathonHost.hostRoom) {
      marathonHost.adoptRoom(hostGame.hostRoom, hostGame.questions, hostGame.hostPlayers);
      hostGame.clearRoom();
    }
  }, [
    view,
    hostGame.hostRoom,
    marathonHost.hostRoom,
    hostGame.adoptRoom,
    hostGame.clearRoom,
    hostGame.questions,
    hostGame.hostPlayers,
    marathonHost.adoptRoom,
    marathonHost.clearRoom,
    marathonHost.questions,
    marathonHost.hostPlayers
  ]);

  // Host Reconnection Effect
  useEffect(() => {
    if (view !== 'selection') return;

    const cachedHostRoomId = localStorage.getItem('dahoot_host_room_id');
    if (!cachedHostRoomId) return;

    let isMounted = true;

    const reconnectHost = async () => {
      try {
        const room = await pb.collection('dahoot_rooms').getOne(cachedHostRoomId);
        
        // Don't auto-reconnect if the room is finished or older than 4 hours
        const createdTime = new Date(room.created).getTime();
        const ageMs = Date.now() - createdTime;
        if (room.status === 'FINISHED' || ageMs > 4 * 60 * 60 * 1000) {
          localStorage.removeItem('dahoot_host_room_id');
          return;
        }

        // Fetch players currently in the room
        const players = await pb.collection('dahoot_players').getFullList({
          filter: pb.filter("room_id = {:roomId}", { roomId: room.id }),
          sort: '-score'
        });
        players.sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return (a.name || '').localeCompare(b.name || '') || a.id.localeCompare(b.id);
        });

        // Fetch questions for the hosted game or vocabulary list
        const finalQuestions = await resolveRoomQuestions(room);

        if (!isMounted) return;

        // Restore host state
        if (room.marathon_mode) {
          marathonHost.adoptRoom(room, finalQuestions, players);
          setView('marathonHost');
        } else {
          hostGame.adoptRoom(room, finalQuestions, players);
          setView('host');
        }
      } catch (err) {
        console.warn("Could not auto-reconnect to host session:", err);
        localStorage.removeItem('dahoot_host_room_id');
      }
    };

    reconnectHost();

    return () => {
      isMounted = false;
    };
  }, [view, hostGame.adoptRoom, marathonHost.adoptRoom]);

  // Handle player kicked/removed or room closed modals
  if (playerGame.removedReason) {
    const isClosed = playerGame.removedReason === 'closed';
    return (
      <div className="app-container">
        <ConfirmModal
          isOpen={true}
          onClose={playerGame.disconnectSession}
          onConfirm={playerGame.disconnectSession}
          title={isClosed ? "Room Closed" : "Removed from Game"}
          message={isClosed 
            ? "The game room has been closed by the host/teacher." 
            : "You have been removed from the game room by the teacher/host."}
          confirmText="OK"
          cancelText={null}
          variant="warning"
          icon={isClosed ? "🛑" : "🚪"}
        />
      </div>
    );
  }

  if (marathonPlayer.removedReason) {
    const isClosed = marathonPlayer.removedReason === 'closed';
    return (
      <div className="app-container">
        <ConfirmModal
          isOpen={true}
          onClose={marathonPlayer.disconnectSession}
          onConfirm={marathonPlayer.disconnectSession}
          title={isClosed ? "Marathon Closed" : "Removed from Marathon"}
          message={isClosed 
            ? "The marathon room has been closed by the host/teacher." 
            : "You have been removed from the marathon by the teacher/host."}
          confirmText="OK"
          cancelText={null}
          variant="warning"
          icon={isClosed ? "🛑" : "🚪"}
        />
      </div>
    );
  }

  // 1. SELECTION VIEW
  if (view === 'selection') {
    const loading = hostGame.loading || playerGame.loading;
    const error = playerGame.error || hostGame.error;

    const handleGameClick = (gameId) => {
      setSelectedGameId(gameId);
      setView('hostGame');
    };

    const handleVocabClick = (vocabId) => {
      setSelectedVocabId(vocabId);
      setView('vocabSetup');
    };

    return (
      <>
        <LandingPageView
          hasPinFromUrl={playerGame.hasPinFromUrl}
          joinPin={playerGame.joinPin}
          setJoinPin={playerGame.setJoinPin}
          playerName={playerGame.playerName}
          setPlayerName={playerGame.setPlayerName}
          loading={loading}
          pocketbaseStatus={pocketbaseStatus}
          error={error}
          joinGame={playerGame.joinGame}
          startMarathon={marathonGame.startMarathon}
          setHasPinFromUrl={playerGame.setHasPinFromUrl}
          setView={setView}
          gamesList={hostGame.gamesList}
          vocabLists={vocabListsHook.vocabLists}
          availableSubjects={availableSubjects}
          availableCefrLevels={availableCefrLevels}
          isAuthenticated={isAuthenticated}
          currentUser={currentUser}
          userInfo={teacherDashboard.userInfo}
          onLogout={handleLogout}
          selectedGameId={selectedGameId}
          setSelectedGameId={setSelectedGameId}
          onGameClick={handleGameClick}
          onVocabClick={handleVocabClick}
          activeLibraryTab={activeLibraryTab}
          setActiveLibraryTab={setActiveLibraryTab}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </>
    );
  }

  // 1b. HOST GAME SETUP VIEW
  if (view === 'hostGame' && selectedGameId) {
    const game = hostGame.gamesList.find(g => g.id === selectedGameId) || null;
    return (
      <Suspense fallback={<ViewLoader message="Loading host setup..." />}>
        <HostGameView
          selectedGameId={selectedGameId}
          game={game}
          loading={hostGame.loading}
          pocketbaseStatus={pocketbaseStatus}
          onBack={() => setView('selection')}
          startHosting={hostGame.startHosting}
          startMarathonHosting={marathonHost.startMarathonHosting}
          startSoloPractice={practiceGame.startSoloPractice}
          currentUser={currentUser}
          userInfo={teacherDashboard.userInfo}
          setup={hostGameSetup}
          setActiveGame={hostGameSetup.setActiveGame}
          randomize={hostGameSetup.randomize}
          setRandomize={hostGameSetup.setRandomize}
          gameQuestions={hostGameSetup.gameQuestions}
          totalQuestions={hostGameSetup.totalQuestions}
          availableQuestionTypes={hostGameSetup.availableQuestionTypes}
          selectedQuestionTypes={hostGameSetup.selectedQuestionTypes}
          toggleQuestionType={hostGameSetup.toggleQuestionType}
          getQuestionTypeLabel={hostGameSetup.getQuestionTypeLabel}
          getQuestionTypeCount={hostGameSetup.getQuestionTypeCount}
          maxQuestions={hostGameSetup.maxQuestions}
          setMaxQuestions={hostGameSetup.setMaxQuestions}
          timerDuration={hostGameSetup.timerDuration}
          setTimerDuration={hostGameSetup.setTimerDuration}
          copied={hostGameSetup.copied}
          handleCopyShareLink={hostGameSetup.handleCopyShareLink}
          handleOpenPreview={hostGameSetup.handleOpenPreview}
          isPreviewModalOpen={hostGameSetup.isPreviewModalOpen}
          closePreview={hostGameSetup.closePreview}
          settingsRef={hostGameSetup.settingsRef}
          onEditGame={handleEditGameFromHost}
          reloadQuestions={hostGameSetup.reloadQuestions}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 1c. VOCABULARY SETUP VIEW
  if (view === 'vocabSetup' && selectedVocabId) {
    const vocabList = vocabListsHook.vocabLists.find(v => v.id === selectedVocabId) || null;
    return (
      <Suspense fallback={<ViewLoader message="Loading vocabulary setup..." />}>
        <VocabHostSetupView
          selectedVocabId={selectedVocabId}
          vocabList={vocabList}
          loading={hostGame.loading || marathonHost.loading}
          error={hostGame.error || marathonHost.error || practiceGame.error}
          pocketbaseStatus={pocketbaseStatus}
          onBack={() => setView('selection')}
          startVocabHosting={hostGame.startVocabHosting}
          startVocabMarathonHosting={marathonHost.startVocabMarathonHosting}
          startVocabPracticeQuiz={practiceGame.startVocabPracticeQuiz}
          startVocabSoloMode={vocabSolo.startVocabSoloMode}
          currentUser={currentUser}
          userInfo={teacherDashboard.userInfo}
          onEditVocab={handleEditVocabFromSetup}
          onUpdateVocab={vocabListsHook.updateVocabList}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 1d. VOCABULARY SOLO PRACTICE VIEW
  if (view === 'vocabSolo' && vocabSolo.vocabList) {
    return (
      <Suspense fallback={<ViewLoader message="Loading vocabulary practice..." />}>
        <VocabSoloView
          vocabList={vocabSolo.vocabList}
          soloMode={vocabSolo.soloMode}
          soloConfig={vocabSolo.soloConfig}
          sessionEntries={vocabSolo.sessionEntries}
          sessionKey={vocabSolo.sessionKey}
          onSwitchMode={vocabSolo.switchSoloMode}
          onStartQuizMode={practiceGame.startVocabPracticeQuiz}
          onRestart={vocabSolo.restartSoloSession}
          onExit={vocabSolo.exitVocabSolo}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 2. HOST VIEW
  if (view === 'host' && hostGame.hostRoom) {
    return (
      <Suspense fallback={<ViewLoader message="Loading Host View..." />}>
        <HostView
          hostRoom={hostGame.hostRoom}
          hostPlayers={hostGame.hostPlayers}
          questions={hostGame.questions}
          hostTimeLeft={hostGame.hostTimeLeft}
          roundBaseline={hostGame.roundBaseline}
          qrCodeUrl={hostGame.qrCodeUrl}
          copied={hostGame.copied}
          joinUrl={hostGame.joinUrl}
          handleCopyLink={hostGame.handleCopyLink}
          hostStartGame={hostGame.hostStartGame}
          hostShowLeaderboard={hostGame.hostShowLeaderboard}
          hostNextQuestion={hostGame.hostNextQuestion}
          hostEndGame={hostGame.hostEndGame}
          hostCloseRoom={hostGame.hostCloseRoom}
          hostCancelTimer={hostGame.hostCancelTimer}
          hostRestoreTimer={hostGame.hostRestoreTimer}
          hostToggleTimer={hostGame.hostToggleTimer}
          hostPauseTimer={hostGame.hostPauseTimer}
          hostResumeTimer={hostGame.hostResumeTimer}
          hostAddTime={hostGame.hostAddTime}
          hostSetNextTimer={hostGame.hostSetNextTimer}
          hostRemovePlayer={hostGame.hostRemovePlayer}
          hostSetPlayerInactive={hostGame.hostSetPlayerInactive}
          hostSoftBootPlayers={hostGame.hostSoftBootPlayers}
          hostPlayAgain={hostGame.hostPlayAgain}
          hostChangeGame={hostGame.hostChangeGame}
          gamesList={hostGame.gamesList}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 3. PLAYER VIEW
  if (view === 'player' && playerGame.playerRoom && playerGame.playerRecord) {
    return (
      <Suspense fallback={<ViewLoader message="Loading Player View..." />}>
        <PlayerView
          playerRoom={playerGame.playerRoom}
          playerRecord={playerGame.playerRecord}
          playerQuestions={playerGame.playerQuestions}
          playerTimeLeft={playerGame.playerTimeLeft}
          playerSelectedIdx={playerGame.playerSelectedIdx}
          playerFeedback={playerGame.playerFeedback}
          timerToast={playerGame.timerToast}
          error={playerGame.error}
          submitAnswer={playerGame.submitAnswer}
          rejoinActive={playerGame.rejoinActive}
          disconnectSession={playerGame.disconnectSession}
          exitGame={playerGame.exitGame}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 4. TEACHER/ADMIN VIEW
  if (view === 'teacher') {
    if (!isAuthenticated || !currentUser?.dahoot_info) {
      return (
        <Suspense fallback={<ViewLoader message="Loading Authentication..." />}>
          <AuthView 
            onSuccess={() => setView('teacher')}
            onCancel={() => {
              const ret = editingReturnView || 'selection';
              setEditingReturnView(null);
              setView(ret);
            }}
            pocketbaseStatus={pocketbaseStatus}
          />
          <Suspense fallback={null}>
            <CookieConsent />
          </Suspense>
        </Suspense>
      );
    }

    return (
      <Suspense fallback={<ViewLoader message="Loading Teacher Dashboard..." />}>
        <TeacherDashboard
          gamesList={teacherDashboard.gamesList}
          selectedGame={teacherDashboard.selectedGame}
          setSelectedGame={teacherDashboard.setSelectedGame}
          isEditingGame={teacherDashboard.isEditingGame}
          selectedGameForEdit={teacherDashboard.selectedGameForEdit}
          gameTitle={teacherDashboard.gameTitle}
          setGameTitle={teacherDashboard.setGameTitle}
          gameDescription={teacherDashboard.gameDescription}
          setGameDescription={teacherDashboard.setGameDescription}
          gameCreator={teacherDashboard.gameCreator}
          setGameCreator={teacherDashboard.setGameCreator}
          gameLanguage={teacherDashboard.gameLanguage}
          setGameLanguage={teacherDashboard.setGameLanguage}
          gameCefrLevel={teacherDashboard.gameCefrLevel}
          setGameCefrLevel={teacherDashboard.setGameCefrLevel}
          gameSubject={teacherDashboard.gameSubject}
          setGameSubject={teacherDashboard.setGameSubject}
          startCreatingGame={teacherDashboard.startCreatingGame}
          startEditingGame={teacherDashboard.startEditingGame}
          cancelEditingGame={teacherDashboard.cancelEditingGame}
          saveGame={teacherDashboard.saveGame}
          deleteGame={teacherDashboard.deleteGame}
          copyGame={teacherDashboard.copyGame}

          questionsList={teacherDashboard.questionsList}
          loading={teacherDashboard.loading}
          error={teacherDashboard.error}
          setError={teacherDashboard.setError}
          isEditing={teacherDashboard.isEditing}
          selectedQuestion={teacherDashboard.selectedQuestion}
          questionType={teacherDashboard.questionType}
          setQuestionType={teacherDashboard.setQuestionType}
          questionText={teacherDashboard.questionText}
          setQuestionText={teacherDashboard.setQuestionText}

          mcCorrectAnswer={teacherDashboard.mcCorrectAnswer}
          setMcCorrectAnswer={teacherDashboard.setMcCorrectAnswer}
          mcDistractors={teacherDashboard.mcDistractors}
          updateMcDistractor={teacherDashboard.updateMcDistractor}
          sortingItems={teacherDashboard.sortingItems}
          updateSortingItem={teacherDashboard.updateSortingItem}
          dragSentence={teacherDashboard.dragSentence}
          setDragSentence={teacherDashboard.setDragSentence}
          dragDistractors={teacherDashboard.dragDistractors}
          updateDragDistractor={teacherDashboard.updateDragDistractor}
          dropdownSentence={teacherDashboard.dropdownSentence}
          setDropdownSentence={teacherDashboard.setDropdownSentence}
          categorizeGrid={teacherDashboard.categorizeGrid}
          setCategorizeGrid={teacherDashboard.setCategorizeGrid}

          startCreating={teacherDashboard.startCreating}
          startEditing={teacherDashboard.startEditing}
          cancelEditing={teacherDashboard.cancelEditing}
          saveQuestion={teacherDashboard.saveQuestion}
          deleteQuestion={teacherDashboard.deleteQuestion}

          isImporting={teacherDashboard.isImporting}
          importText={teacherDashboard.importText}
          setImportText={teacherDashboard.setImportText}
          startImporting={teacherDashboard.startImporting}
          cancelImporting={teacherDashboard.cancelImporting}
          saveImportedQuestions={teacherDashboard.saveImportedQuestions}
          parseImportPayload={teacherDashboard.parseImportPayload}
          parseAndValidateQuestions={teacherDashboard.parseAndValidateQuestions}

          availableSubjects={availableSubjects}
          availableCefrLevels={availableCefrLevels}
          setAvailableSubjects={setAvailableSubjects}
          setAvailableCefrLevels={setAvailableCefrLevels}
          availableLanguages={availableLanguages}
          setAvailableLanguages={setAvailableLanguages}
          setView={setView}
          currentUser={currentUser}
          userInfo={teacherDashboard.userInfo}
          setUserInfo={teacherDashboard.setUserInfo}
          onLogout={handleLogout}
          startHosting={(gameId) => {
            setSelectedGameId(gameId);
            setView('hostGame');
          }}
          onFinishEditing={handleFinishEditingGame}
          vocabLists={vocabListsHook.vocabLists}
          vocabLoading={vocabListsHook.loading}
          vocabError={vocabListsHook.error}
          setVocabError={vocabListsHook.setError}
          createVocabList={vocabListsHook.createVocabList}
          updateVocabList={vocabListsHook.updateVocabList}
          deleteVocabList={vocabListsHook.deleteVocabList}
          duplicateVocabList={vocabListsHook.duplicateVocabList}
          startHostingVocab={(vocabId) => {
            setSelectedVocabId(vocabId);
            setView('vocabSetup');
          }}
          editingVocabTarget={editingVocabTarget}
          clearEditingVocabTarget={() => setEditingVocabTarget(null)}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 5. PRACTICE VIEW (SOLO SELF-PACED MASTERY)
  if (view === 'practice') {
    return (
      <Suspense fallback={<ViewLoader message="Loading Practice View..." />}>
        <PracticeView
          practiceState={practiceGame.practiceState}
          selectedGame={practiceGame.selectedGame}
          nickname={practiceGame.nickname}
          setNickname={practiceGame.setNickname}
          questionsQueue={practiceGame.questionsQueue}
          currentQuestionIdx={practiceGame.currentQuestionIdx}
          failedQuestions={practiceGame.failedQuestions}
          masteredCount={practiceGame.masteredCount}
          totalCount={practiceGame.totalCount}
          roundNumber={practiceGame.roundNumber}
          score={practiceGame.score}
          playerSelectedIdx={practiceGame.playerSelectedIdx}
          playerFeedback={practiceGame.playerFeedback}
          error={practiceGame.error}
          loading={practiceGame.loading}
          firstTryCorrectCount={practiceGame.firstTryCorrectCount}
          streak={practiceGame.streak}
          bestStreak={practiceGame.bestStreak}
          startPractice={practiceGame.startPractice}
          submitAnswer={practiceGame.submitAnswer}
          nextQuestion={practiceGame.nextQuestion}
          startNextRound={practiceGame.startNextRound}
          exitPractice={practiceGame.exitPractice}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 6. MARATHON HOST VIEW
  if (view === 'marathonHost' && marathonHost.hostRoom) {
    return (
      <Suspense fallback={<ViewLoader message="Loading Marathon Host..." />}>
        <MarathonHostView
          hostRoom={marathonHost.hostRoom}
          hostPlayers={marathonHost.hostPlayers}
          questions={marathonHost.questions}
          wrapUpTimeLeft={marathonHost.wrapUpTimeLeft}
          currentLap={marathonHost.currentLap}
          qrCodeUrl={marathonHost.qrCodeUrl}
          copied={marathonHost.copied}
          joinUrl={marathonHost.joinUrl}
          handleCopyLink={marathonHost.handleCopyLink}
          isStudentPaced={marathonHost.isStudentPaced}
          marathonStats={marathonHost.marathonStats}
          hostStartMarathon={marathonHost.hostStartMarathon}
          hostStartWrapUp={marathonHost.hostStartWrapUp}
          hostShowLeaderboard={marathonHost.hostShowLeaderboard}
          hostShowMarathonLeaderboard={marathonHost.hostShowMarathonLeaderboard}
          hostNextQuestion={marathonHost.hostNextQuestion}
          hostCancelTimer={marathonHost.hostCancelTimer}
          hostEndMarathon={marathonHost.hostEndMarathon}
          exitMarathon={marathonHost.exitMarathon}
          hostRemovePlayer={marathonHost.hostRemovePlayer}
          hostSetPlayerInactive={marathonHost.hostSetPlayerInactive}
          hostSoftBootPlayers={marathonHost.hostSoftBootPlayers}
          hostPlayAgain={marathonHost.hostPlayAgain}
          hostChangeGame={marathonHost.hostChangeGame}
          gamesList={marathonHost.gamesList}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 7. MARATHON PLAYER VIEW
  if (view === 'marathonPlayer' && marathonPlayer.playerRoom && marathonPlayer.playerRecord) {
    return (
      <Suspense fallback={<ViewLoader message="Loading Marathon Player..." />}>
        <MarathonPlayerView
          playerRoom={marathonPlayer.playerRoom}
          playerRecord={marathonPlayer.playerRecord}
          currentQuestion={marathonPlayer.currentQuestion}
          playerQuestionIndex={marathonPlayer.playerQuestionIndex}
          totalQuestions={marathonPlayer.allQuestions.length}
          currentLap={marathonPlayer.currentLap}
          playerSelectedIdx={marathonPlayer.playerSelectedIdx}
          playerFeedback={marathonPlayer.playerFeedback}
          isStudentPaced={marathonPlayer.isStudentPaced}
          hasMoreQuestions={marathonPlayer.hasMoreQuestions}
          isFinished={marathonPlayer.isFinished}
          submitAnswer={marathonPlayer.submitAnswer}
          advanceToNextQuestion={marathonPlayer.advanceToNextQuestion}
          rejoinActive={marathonPlayer.rejoinActive}
          exitGame={marathonPlayer.exitMarathon}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // 6. MARATHON VIEW (ENDLESS PRACTICE)
  if (view === 'marathon') {
    return (
      <Suspense fallback={<ViewLoader message="Loading Marathon View..." />}>
        <MarathonView
          marathonState={marathonGame.marathonState}
          selectedGame={marathonGame.selectedGame}
          nickname={marathonGame.nickname}
          setNickname={marathonGame.setNickname}
          currentQuestion={marathonGame.currentQuestion}
          totalAnswered={marathonGame.totalAnswered}
          correctCount={marathonGame.correctCount}
          currentStreak={marathonGame.currentStreak}
          bestStreak={marathonGame.bestStreak}
          elapsedTime={marathonGame.elapsedTime}
          formattedTime={marathonGame.formattedTime}
          accuracy={marathonGame.accuracy}
          playerSelectedIdx={marathonGame.playerSelectedIdx}
          playerFeedback={marathonGame.playerFeedback}
          error={marathonGame.error}
          questionHistory={marathonGame.questionHistory}
          startSession={marathonGame.startSession}
          submitAnswer={marathonGame.submitAnswer}
          nextQuestion={marathonGame.nextQuestion}
          pauseSession={marathonGame.pauseSession}
          resumeSession={marathonGame.resumeSession}
          finishSession={marathonGame.finishSession}
          exitMarathon={marathonGame.exitMarathon}
          restartMarathon={marathonGame.restartMarathon}
        />
        <Suspense fallback={null}>
          <CookieConsent />
        </Suspense>
      </Suspense>
    );
  }

  // Fallback loading / unexpected state
  return (
    <div className="app-container">
      <div className="panel">
        <div className="spinner" />
        <h2>Synchronizing...</h2>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '16px' }}>Setting up connection to PocketBase backend.</p>
        {showSyncReset && (
          <div className="flex flex-col gap-2 mt-4 w-full">
            <button 
              onClick={() => window.location.reload()} 
              className="btn btn-primary w-full cursor-pointer"
            >
              Retry Connection
            </button>
            <button 
              onClick={() => setView('selection')} 
              className="btn btn-secondary w-full cursor-pointer"
            >
              Go to Home Screen
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

export default App;
