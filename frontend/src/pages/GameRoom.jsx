import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import socket from '../socket/socket';
import { PageTop } from '../components/AppShell';
import { regenerateDeviceRoomCode, getSavedPlayerName } from '../utils/constants';
import {
  addLocalDemoBot,
  addLocalNamedPlayer,
  renameLocalPlayer,
  startLocalDemoRound,
  getLocalPrivateInfoForPlayer,
  buildLocalDemoClues,
  buildLocalDemoAnswers,
  buildLocalDemoVotes,
  buildSingleDeviceLocalVote,
  finalizeLocalDemoRound,
} from '../utils/demoEngine';

// Screens
import Lobby from '../components/Lobby';
import PassCards from '../components/PassCards';
import PrivateInfo from '../components/PrivateInfo';
import Discussion from '../components/Discussion';
import ClueSubmission from '../components/ClueSubmission';
import ClueReveal from '../components/ClueReveal';
import Voting from '../components/Voting';
import VoteResults from '../components/VoteResults';
import ImposterGuess from '../components/ImposterGuess';
import RoundResults from '../components/RoundResults';
import GameOver from '../components/GameOver';
import AnswerSubmission from '../components/AnswerSubmission';
import AnswerReveal from '../components/AnswerReveal';
import QuestionReveal from '../components/QuestionReveal';

const PHASE_LABELS = {
  pass_cards: 'PASS & PLAY',
  private_info: 'SECRET CARD',
  private_question: 'SECRET CARD',
  discussion: 'DISCUSSION',
  clue_submission: 'CARD · DISCUSS · CLUE',
  clue_reveal: 'CLUES & VOTING',
  answer_submission: 'CARD & ANSWER',
  answer_reveal: 'ANSWER REVEAL',
  question_reveal: 'QUESTION & VOTING',
  voting: 'REVEAL & VOTING',
  vote_results: 'VOTE REVEAL',
  imposter_guess: 'FINAL GUESS',
  round_results: 'ROUND RESULTS',
  game_over: 'GAME OVER',
};

export default function GameRoom({
  room,
  setRoom,
  myPlayerId,
  myName,
  privateInfo,
  setPrivateInfo,
  addToast,
  isLocalDemo,
  localDemoSecret,
  setLocalDemoSecret,
  convertToLocalDemoWithBot,
  exitLocalDemo,
}) {
  const { code } = useParams();
  const navigate = useNavigate();

  const [phase, setPhase] = useState(() => room?.phase || 'lobby');
  const [clueData, setClueData] = useState(null);
  const [answerData, setAnswerData] = useState(null);
  const [questionRevealData, setQuestionRevealData] = useState(null);
  const [voteData, setVoteData] = useState(null);
  const [localVoteEval, setLocalVoteEval] = useState(null);
  const [roundResult, setRoundResult] = useState(null);
  const [gameOverData, setGameOverData] = useState(null);
  const [imposterGuessData, setImposterGuessData] = useState(null);
  const [submittedCount, setSubmittedCount] = useState({ submitted: 0, total: 0 });
  const [discussionData, setDiscussionData] = useState(null);
  const [votingData, setVotingData] = useState(null);
  const [voteSubmittedCount, setVoteSubmittedCount] = useState({ submitted: 0, total: 0 });
  const [readyToVoteState, setReadyToVoteState] = useState({ ready: 0, total: 0, readyIds: [] });
  const [hasCaughtMe, setHasCaughtMe] = useState(false);
  const [imposterCaughtData, setImposterCaughtData] = useState(null);
  const [localMyClue, setLocalMyClue] = useState(null);
  const [passState, setPassState] = useState(() => room?.passState || null);
  const [currentRound, setCurrentRound] = useState(() => ({
    current: room?.currentRound || 1,
    total: room?.totalRounds ?? room?.settings?.numRounds ?? 3,
  }));

  const me = room?.players?.find(p => p.id === myPlayerId);
  const isHost = me?.isHost || false;
  const isSingleDevice = room?.settings?.deviceMode === 'single';

  // Reconnect if needed for live server rooms
  useEffect(() => {
    if (isLocalDemo) return;
    const savedPlayerId = sessionStorage.getItem('playerId');
    const savedCode = sessionStorage.getItem('roomCode');

    if (!room && savedPlayerId && savedCode === code?.toUpperCase()) {
      socket.emit('join_room', {
        code: code.toUpperCase(),
        name: myName || sessionStorage.getItem('playerName') || getSavedPlayerName() || 'Player',
        playerId: savedPlayerId,
      });
    }
  }, [isLocalDemo, room, code, myName]);

  useEffect(() => {
    if (isLocalDemo) return;

    const resetRoundUI = () => {
      setClueData(null);
      setAnswerData(null);
      setQuestionRevealData(null);
      setVoteData(null);
      setVotingData(null);
      setRoundResult(null);
      setImposterGuessData(null);
      setHasCaughtMe(false);
      setImposterCaughtData(null);
      setPassState(null);
      setSubmittedCount({ submitted: 0, total: 0 });
      setVoteSubmittedCount({ submitted: 0, total: 0 });
      setReadyToVoteState({ ready: 0, total: 0, readyIds: [] });
    };

    const onRoomState = (state) => {
      if (!state) return;
      setPhase(state.phase || 'lobby');
      if (state.passState !== undefined) setPassState(state.passState);
      if (state.currentRound) {
        setCurrentRound({
          current: state.currentRound,
          total: state.totalRounds ?? state.settings?.numRounds ?? 3,
        });
      }
    };

    const onPhaseChanged = ({ phase: newPhase }) => {
      setPhase(newPhase);
      if (newPhase === 'lobby') {
        resetRoundUI();
        setGameOverData(null);
      }
    };
    const onGameStarted = ({ round, totalRounds, phase: startPhase, duration, phaseEndTime, passState: initialPass }) => {
      resetRoundUI();
      setCurrentRound({ current: round, total: totalRounds ?? 0 });
      if (initialPass) setPassState(initialPass);
      if (duration !== undefined || phaseEndTime) {
        setDiscussionData({ duration: duration || 0, phaseEndTime: phaseEndTime || null });
      }
      setPhase(startPhase || 'clue_submission');
    };
    const onPassTurnUpdated = (data) => {
      setPassState(data);
    };
    const onDiscussionStarted = (data) => {
      setDiscussionData(data);
      if (data?.clues) setClueData({ clues: data.clues });
      if (data?.answers) setAnswerData({ answers: data.answers });
      if (data?.mainQuestion) {
        setQuestionRevealData({ mainQuestion: data.mainQuestion, theme: data.theme });
      }
      setPhase('discussion');
    };
    const onClueSubStarted = (data) => {
      setSubmittedCount({ submitted: 0, total: data?.players?.length || 0 });
      if (data?.duration !== undefined || data?.phaseEndTime) {
        setDiscussionData({ duration: data.duration || 0, phaseEndTime: data.phaseEndTime || null });
      }
      setPhase('clue_submission');
    };
    const onCluesRevealed = (data) => {
      setClueData(data);
    };
    const onAnswerSubStarted = (data) => {
      setSubmittedCount({ submitted: 0, total: data?.players?.length || 0 });
      setPhase('answer_submission');
    };
    const onAnswersRevealed = (data) => {
      setAnswerData(data);
      setPhase('answer_reveal');
    };
    const onQuestionRevealed = (data) => {
      setQuestionRevealData(data);
    };
    const onVotingStarted = (data) => {
      if (data?.clues) setClueData({ clues: data.clues });
      if (data?.answers) setAnswerData({ answers: data.answers });
      if (data?.mainQuestion) {
        setQuestionRevealData({ mainQuestion: data.mainQuestion, theme: data.theme });
      }
      setVotingData({
        duration: data?.duration ?? 0,
        phaseEndTime: data?.phaseEndTime || null,
        multiVote: data?.multiVote,
        deviceMode: data?.deviceMode,
      });
      setPhase('voting');
      setVoteSubmittedCount({
        submitted: 0,
        total: data?.deviceMode === 'single' ? 1 : (data.players?.length || 0),
      });
    };
    const onVoteSubmitted = (data) => {
      setVoteSubmittedCount({ submitted: data.submitted, total: data.total });
    };
    const onVoteResults = (data) => {
      setVoteData(data);
      setPhase('vote_results');
    };
    const onImposterCaught = (data) => {
      setHasCaughtMe(true);
      setImposterCaughtData(data || null);
    };
    const onImposterGuessStarted = (data) => {
      setImposterGuessData(data);
      setPhase('imposter_guess');
    };
    const onRoundResults = (data) => {
      setRoundResult(data);
      setPhase('round_results');
    };
    const onGameOver = (data) => {
      setGameOverData(data);
      setPhase('game_over');
    };
    const onClueSubmitted = (data) => setSubmittedCount({ submitted: data.submitted, total: data.total });
    const onAnswerSubmitted = (data) => setSubmittedCount({ submitted: data.submitted, total: data.total });
    const onReadyToVoteUpdated = (data) => setReadyToVoteState(data);
    const onRoomCodeChanged = ({ newCode }) => {
      if (newCode) {
        navigate(`/room/${newCode}`, { replace: true });
      }
    };

    socket.on('room_state', onRoomState);
    socket.on('room_code_changed', onRoomCodeChanged);
    socket.on('phase_changed', onPhaseChanged);
    socket.on('game_started', onGameStarted);
    socket.on('pass_turn_updated', onPassTurnUpdated);
    socket.on('discussion_started', onDiscussionStarted);
    socket.on('clue_submission_started', onClueSubStarted);
    socket.on('clues_revealed', onCluesRevealed);
    socket.on('answer_phase_started', onAnswerSubStarted);
    socket.on('answers_revealed', onAnswersRevealed);
    socket.on('question_revealed', onQuestionRevealed);
    socket.on('voting_started', onVotingStarted);
    socket.on('vote_submitted', onVoteSubmitted);
    socket.on('vote_results', onVoteResults);
    socket.on('imposter_caught', onImposterCaught);
    socket.on('imposter_guess_started', onImposterGuessStarted);
    socket.on('round_results', onRoundResults);
    socket.on('game_over', onGameOver);
    socket.on('clue_submitted', onClueSubmitted);
    socket.on('answer_submitted', onAnswerSubmitted);
    socket.on('ready_to_vote_updated', onReadyToVoteUpdated);

    return () => {
      socket.off('room_state', onRoomState);
      socket.off('room_code_changed', onRoomCodeChanged);
      socket.off('phase_changed', onPhaseChanged);
      socket.off('game_started', onGameStarted);
      socket.off('pass_turn_updated', onPassTurnUpdated);
      socket.off('discussion_started', onDiscussionStarted);
      socket.off('clue_submission_started', onClueSubStarted);
      socket.off('clues_revealed', onCluesRevealed);
      socket.off('answer_phase_started', onAnswerSubStarted);
      socket.off('answers_revealed', onAnswersRevealed);
      socket.off('question_revealed', onQuestionRevealed);
      socket.off('voting_started', onVotingStarted);
      socket.off('vote_submitted', onVoteSubmitted);
      socket.off('vote_results', onVoteResults);
      socket.off('imposter_caught', onImposterCaught);
      socket.off('imposter_guess_started', onImposterGuessStarted);
      socket.off('round_results', onRoundResults);
      socket.off('game_over', onGameOver);
      socket.off('clue_submitted', onClueSubmitted);
      socket.off('answer_submitted', onAnswerSubmitted);
      socket.off('ready_to_vote_updated', onReadyToVoteUpdated);
    };
  }, [isLocalDemo, room?.settings?.discussionTime, room?.settings?.votingTime, navigate]);

  // Local Demo helpers
  const beginLocalRound = useCallback((targetRoom, roundNum) => {
    const started = startLocalDemoRound(targetRoom, myPlayerId, roundNum);
    setClueData(null);
    setAnswerData(null);
    setQuestionRevealData(null);
    setVoteData(null);
    setVotingData(null);
    setLocalVoteEval(null);
    setRoundResult(null);
    setImposterGuessData(null);
    setHasCaughtMe(false);
    setImposterCaughtData(null);
    setLocalMyClue(null);
    setPrivateInfo(started.privateInfo);
    setLocalDemoSecret(started.roundSecret);
    setCurrentRound({ current: roundNum, total: targetRoom.settings.numRounds });

    if (started.phase === 'clue_submission' || started.phase === 'discussion') {
      const dur = targetRoom.settings.discussionTime || 0;
      setDiscussionData({ duration: dur, phaseEndTime: dur > 0 ? Date.now() + dur * 1000 : null });
    } else {
      setDiscussionData(null);
    }

    setSubmittedCount({ submitted: 0, total: targetRoom.players.length });
    setReadyToVoteState({ ready: 0, total: 0, readyIds: [] });
    if (started.phase === 'pass_cards') {
      setPassState({
        passIndex: 0,
        totalPlayers: targetRoom.players.length,
        currentTurnPlayer: targetRoom.players[0] || null,
        nextTurnPlayer: targetRoom.players[1] || null,
      });
    } else {
      setPassState(null);
    }
    setRoom(prev => ({
      ...prev,
      phase: started.phase,
      currentRound: roundNum,
      totalRounds: prev.settings.numRounds,
    }));
    setPhase(started.phase);
  }, [myPlayerId, setLocalDemoSecret, setPrivateInfo, setRoom]);

  const enterLocalVoting = useCallback((targetRoom) => {
    const vDur = targetRoom.settings.votingTime || 0;
    const single = targetRoom.settings.deviceMode === 'single';
    setVotingData({
      duration: vDur,
      phaseEndTime: vDur > 0 ? Date.now() + vDur * 1000 : null,
      multiVote: single ? false : targetRoom.settings.multiVote,
      deviceMode: targetRoom.settings.deviceMode,
    });
    setVoteSubmittedCount({ submitted: 0, total: single ? 1 : targetRoom.players.length });
    setPhase('voting');
    setRoom(prev => ({ ...prev, phase: 'voting' }));
  }, [setRoom]);

  const handleLocalAddBot = useCallback(() => {
    setRoom(prev => {
      const next = addLocalDemoBot(prev);
      if (!next) {
        addToast('This room is full.', 'error');
        return prev;
      }
      return next;
    });
  }, [addToast, setRoom]);

  const handleLocalRemoveBot = useCallback((targetId) => {
    setRoom(prev => ({
      ...prev,
      players: prev.players.filter(p => p.id !== targetId),
    }));
  }, [setRoom]);

  const handleLocalAddPlayer = useCallback((playerName) => {
    let added = true;
    setRoom(prev => {
      const res = addLocalNamedPlayer(prev, playerName);
      if (res.error) {
        addToast(res.error, 'error');
        added = false;
        return prev;
      }
      return res.room;
    });
    return added;
  }, [addToast, setRoom]);

  const handleLocalRenamePlayer = useCallback((targetId, newName) => {
    let ok = true;
    setRoom(prev => {
      const res = renameLocalPlayer(prev, targetId, newName);
      if (res.error) {
        addToast(res.error, 'error');
        ok = false;
        return prev;
      }
      return res.room;
    });
    return ok;
  }, [addToast, setRoom]);

  const handleLocalUpdateSettings = useCallback((newSettings) => {
    setRoom(prev => ({
      ...prev,
      gameType: newSettings.gameType,
      totalRounds: newSettings.numRounds,
      settings: newSettings,
    }));
  }, [setRoom]);

  const handleLocalChangeRoomCode = useCallback(() => {
    if (!room) return;
    const nextCode = regenerateDeviceRoomCode(room.code);
    setRoom(prev => ({ ...prev, code: nextCode }));
    addToast(`Room code changed to ${nextCode}`, 'success', 2000);
    navigate(`/room/${nextCode}`, { replace: true });
  }, [room, setRoom, addToast, navigate]);

  const handleLocalStartGame = useCallback(() => {
    if (!room) return;
    beginLocalRound(room, 1);
  }, [room, beginLocalRound]);

  const handleLocalEndGame = useCallback(() => {
    if (!room) return;
    const sorted = [...room.players].sort((a, b) => b.score - a.score);
    setGameOverData({ scores: sorted, winner: sorted[0] });
    setPhase('game_over');
    setRoom(prev => ({ ...prev, phase: 'game_over' }));
  }, [room, setRoom]);

  const handleLocalPassNext = useCallback(({ clue, answer } = {}) => {
    if (!room || !passState || !localDemoSecret) return;
    const isWord = room.settings.gameType === 'word_imposter';
    const order = localDemoSecret.passOrder || room.players.map(p => p.id);
    const currentId = order[passState.passIndex];

    let updatedSecret = localDemoSecret;
    if (isWord && room.settings.clueBoxEnabled !== false) {
      if (localDemoSecret.word && clue?.trim().toLowerCase() === localDemoSecret.word.toLowerCase()) {
        addToast('You cannot submit the secret word as your clue.', 'error');
        return;
      }
      updatedSecret = {
        ...localDemoSecret,
        clues: { ...localDemoSecret.clues, [currentId]: clue.trim() },
      };
      setLocalDemoSecret(updatedSecret);
    } else if (!isWord) {
      updatedSecret = {
        ...localDemoSecret,
        answers: { ...localDemoSecret.answers, [currentId]: answer.trim() },
      };
      setLocalDemoSecret(updatedSecret);
    }

    const nextIdx = passState.passIndex + 1;
    if (nextIdx < order.length) {
      const nextId = order[nextIdx];
      const nextPlayer = room.players.find(p => p.id === nextId) || null;
      const followingPlayer = order[nextIdx + 1]
        ? room.players.find(p => p.id === order[nextIdx + 1]) || null
        : null;
      setPrivateInfo(getLocalPrivateInfoForPlayer(updatedSecret, nextId, room.settings.gameType, 'pass_cards'));
      setPassState({
        passIndex: nextIdx,
        totalPlayers: order.length,
        currentTurnPlayer: nextPlayer,
        nextTurnPlayer: followingPlayer,
      });
      return;
    }

    setPrivateInfo(null);
    setPassState(null);
    const dur = room.settings.discussionTime || 0;
    const discTimer = { duration: dur, phaseEndTime: dur > 0 ? Date.now() + dur * 1000 : null };

    if (isWord) {
      const clues = room.settings.clueBoxEnabled !== false
        ? order.map(pid => {
            const p = room.players.find(pl => pl.id === pid);
            return {
              playerId: pid,
              playerName: room.settings.showClueNames ? p?.name : null,
              playerColor: p?.color,
              clue: updatedSecret.clues[pid] || '',
            };
          })
        : [];
      setClueData({ clues });
      setDiscussionData({ ...discTimer, clues });
      setPhase('discussion');
      setRoom(prev => ({ ...prev, phase: 'discussion' }));
    } else {
      const answers = order.map(pid => {
        const p = room.players.find(pl => pl.id === pid);
        return {
          playerId: pid,
          playerName: p?.name,
          playerColor: p?.color,
          answer: updatedSecret.answers[pid] || '',
        };
      });
      setAnswerData({ answers });
      setPhase('answer_reveal');
      setRoom(prev => ({ ...prev, phase: 'answer_reveal' }));
    }
  }, [room, passState, localDemoSecret, setLocalDemoSecret, addToast, setPrivateInfo, setRoom]);

  const handleLocalAdvance = useCallback(() => {
    if (!room) return;
    const isWord = room.settings.gameType === 'word_imposter';
    const single = room.settings.deviceMode === 'single';

    if (isWord) {
      if (phase === 'discussion') {
        if (!single) setClueData({ clues: [] });
        enterLocalVoting(room);
      } else if (phase === 'clue_submission') {
        const clues = buildLocalDemoClues(room, myPlayerId, '(no clue)', localDemoSecret);
        setClueData({ clues });
        enterLocalVoting(room);
      } else if (phase === 'round_results') {
        if (room.settings.numRounds === 0 || room.currentRound < room.settings.numRounds) {
          beginLocalRound(room, room.currentRound + 1);
        } else {
          handleLocalEndGame();
        }
      }
    } else {
      if (phase === 'answer_reveal') {
        const qInfo = {
          mainQuestion: localDemoSecret?.question?.mainQuestion,
          theme: localDemoSecret?.question?.theme,
        };
        setQuestionRevealData(qInfo);
        if (single) {
          const dur = room.settings.discussionTime || 0;
          setDiscussionData({
            duration: dur,
            phaseEndTime: dur > 0 ? Date.now() + dur * 1000 : null,
            answers: answerData?.answers || [],
            mainQuestion: qInfo.mainQuestion,
            theme: qInfo.theme,
          });
          setPhase('discussion');
          setRoom(prev => ({ ...prev, phase: 'discussion' }));
        } else {
          enterLocalVoting(room);
        }
      } else if (phase === 'discussion') {
        enterLocalVoting(room);
      } else if (phase === 'round_results') {
        if (room.settings.numRounds === 0 || room.currentRound < room.settings.numRounds) {
          beginLocalRound(room, room.currentRound + 1);
        } else {
          handleLocalEndGame();
        }
      }
    }
  }, [room, phase, myPlayerId, localDemoSecret, answerData?.answers, enterLocalVoting, beginLocalRound, handleLocalEndGame, setRoom]);

  const handleLocalSubmitClue = useCallback((clue) => {
    if (localDemoSecret?.word && clue.trim().toLowerCase() === localDemoSecret.word.toLowerCase()) {
      addToast('You cannot submit the secret word as your clue.', 'error');
      return false;
    }
    setLocalMyClue(clue);
    const clues = buildLocalDemoClues(room, myPlayerId, clue, localDemoSecret);
    setTimeout(() => {
      setClueData({ clues });
      enterLocalVoting(room);
    }, 550);
    return true;
  }, [room, myPlayerId, localDemoSecret, addToast, enterLocalVoting]);

  const handleLocalSubmitAnswer = useCallback((answer) => {
    const answers = buildLocalDemoAnswers(room, myPlayerId, answer, localDemoSecret);
    setTimeout(() => {
      setAnswerData({ answers });
      setPhase('answer_reveal');
      setRoom(prev => ({ ...prev, phase: 'answer_reveal' }));
    }, 550);
  }, [room, myPlayerId, localDemoSecret, setRoom]);

  const finalizeLocal = useCallback((evalObj, guesses = {}) => {
    const { updatedPlayers, roundResult: res } = finalizeLocalDemoRound(room, evalObj, localDemoSecret, guesses);
    setRoom(prev => ({ ...prev, players: updatedPlayers, phase: 'round_results' }));
    setRoundResult(res);
    setPhase('round_results');
  }, [room, localDemoSecret, setRoom]);

  const handleLocalVoteOutcome = useCallback((evalObj) => {
    const caught = evalObj?.caughtImposters || [];
    const single = room.settings.deviceMode === 'single';
    const guessAllowed = room.settings.allowImposterGuess !== false;
    if (room.settings.gameType === 'word_imposter' && caught.length > 0 && guessAllowed) {
      const meCaught = caught.includes(myPlayerId);
      setHasCaughtMe(meCaught);
      if (single) {
        const caughtPlayer = room.players.find(p => p.id === caught[0]) || null;
        setImposterCaughtData({
          theme: localDemoSecret?.theme,
          yourClue: localDemoSecret?.clues?.[caught[0]] || null,
          clues: clueData?.clues || [],
          caughtImposter: caughtPlayer,
        });
      } else if (meCaught) {
        setImposterCaughtData({
          theme: localDemoSecret?.theme,
          yourClue: localMyClue,
          clues: clueData?.clues || [],
        });
      }
      setImposterGuessData({
        theme: localDemoSecret?.theme,
        clues: clueData?.clues || [],
        deviceMode: room.settings.deviceMode,
        caughtImposters: caught.map(id => room.players.find(p => p.id === id)).filter(Boolean),
      });
      setPhase('imposter_guess');
      setRoom(prev => ({ ...prev, phase: 'imposter_guess' }));

      if (!single && !meCaught) {
        const botGuesses = {};
        caught.forEach(id => { botGuesses[id] = Math.random() < 0.25 ? localDemoSecret?.word : 'Something else'; });
        setTimeout(() => finalizeLocal(evalObj, botGuesses), 1400);
      }
    } else {
      finalizeLocal(evalObj, {});
    }
  }, [room, myPlayerId, localDemoSecret, localMyClue, clueData?.clues, finalizeLocal, setRoom]);

  const handleLocalSubmitVote = useCallback((selectedVotes) => {
    const single = room.settings.deviceMode === 'single';
    const evalObj = single
      ? buildSingleDeviceLocalVote(room, selectedVotes, localDemoSecret)
      : buildLocalDemoVotes(room, myPlayerId, selectedVotes, localDemoSecret);
    setLocalVoteEval(evalObj);
    setTimeout(() => {
      setVoteData(evalObj);
      setPhase('vote_results');
      setRoom(prev => ({ ...prev, phase: 'vote_results' }));
    }, 350);
  }, [room, myPlayerId, localDemoSecret, setRoom]);

  const handleLocalSubmitGuess = useCallback((guess, guesserId) => {
    const guesses = { [guesserId || myPlayerId]: guess };
    setTimeout(() => finalizeLocal(localVoteEval, guesses), 450);
  }, [myPlayerId, localVoteEval, finalizeLocal]);

  const handleLocalPlayAgain = useCallback((resetScores) => {
    setRoom(prev => ({
      ...prev,
      currentRound: 0,
      phase: 'lobby',
      players: resetScores ? prev.players.map(p => ({ ...p, score: 0 })) : prev.players,
    }));
    setGameOverData(null);
    setPhase('lobby');
  }, [setRoom]);

  // Auto-expire timers in local demo mode
  useEffect(() => {
    if (!isLocalDemo || !room) return;
    if (phase === 'discussion' && discussionData?.phaseEndTime) {
      const ms = Math.max(0, discussionData.phaseEndTime - Date.now());
      const t = setTimeout(() => {
        if (room.settings.deviceMode !== 'single') setClueData({ clues: [] });
        enterLocalVoting(room);
      }, ms);
      return () => clearTimeout(t);
    }
    if (phase === 'clue_submission' && discussionData?.phaseEndTime) {
      const ms = Math.max(0, discussionData.phaseEndTime - Date.now());
      const t = setTimeout(() => {
        const clues = buildLocalDemoClues(room, myPlayerId, '(no clue)', localDemoSecret);
        setClueData({ clues });
        enterLocalVoting(room);
      }, ms);
      return () => clearTimeout(t);
    }
    if (phase === 'voting' && votingData?.phaseEndTime) {
      const ms = Math.max(0, votingData.phaseEndTime - Date.now());
      const t = setTimeout(() => {
        const evalObj = room.settings.deviceMode === 'single'
          ? buildSingleDeviceLocalVote(room, ['no_imposter'], localDemoSecret)
          : buildLocalDemoVotes(room, myPlayerId, ['no_imposter'], localDemoSecret);
        setLocalVoteEval(evalObj);
        setVoteData(evalObj);
        setPhase('vote_results');
        setRoom(prev => ({ ...prev, phase: 'vote_results' }));
      }, ms);
      return () => clearTimeout(t);
    }
  }, [isLocalDemo, room, phase, discussionData, votingData, myPlayerId, localDemoSecret, enterLocalVoting, setRoom]);

  const handleLeaveRoom = useCallback(() => {
    if (isLocalDemo) {
      exitLocalDemo();
      navigate('/');
    } else {
      socket.emit('leave_room', { code: code?.toUpperCase(), playerId: myPlayerId });
      sessionStorage.removeItem('roomCode');
      setRoom(null);
      navigate('/');
    }
  }, [isLocalDemo, exitLocalDemo, navigate, code, myPlayerId, setRoom]);

  const handleEndGame = useCallback(() => {
    if (isLocalDemo) {
      handleLocalEndGame();
    } else {
      socket.emit('end_game', { code: code?.toUpperCase(), playerId: myPlayerId });
    }
  }, [isLocalDemo, handleLocalEndGame, code, myPlayerId]);

  const handleReadyToVote = useCallback(() => {
    if (isLocalDemo) {
      setClueData({ clues: [] });
      enterLocalVoting(room);
    } else {
      socket.emit('ready_to_vote', { code: code.toUpperCase(), playerId: myPlayerId });
    }
  }, [isLocalDemo, enterLocalVoting, room, code, myPlayerId]);

  const advance = useCallback(() => {
    if (isLocalDemo) {
      handleLocalAdvance();
    } else {
      socket.emit('advance_phase', { code: code.toUpperCase(), playerId: myPlayerId });
    }
  }, [isLocalDemo, handleLocalAdvance, code, myPlayerId]);

  if (!room) {
    return (
      <div className="phase-card center" style={{ maxWidth: 460, margin: '30px auto' }}>
        <div className="spinner" />
        <h3>Connecting to room...</h3>
        <p>Looking for room {code?.toUpperCase()}.</p>
        <button type="button" className="btn btn-secondary" style={{ marginTop: 12 }} onClick={() => navigate('/')}>
          ← Back home
        </button>
      </div>
    );
  }

  const roomCode = (code || room.code || '').toUpperCase();
  const commonProps = {
    room,
    myPlayerId,
    isHost,
    me,
    code: roomCode,
    addToast,
    advance,
    currentRound,
  };

  if (phase === 'lobby' || phase === 'starting') {
    return (
      <Lobby
        {...commonProps}
        isLocalDemo={isLocalDemo}
        onAddDemoPlayer={isLocalDemo ? handleLocalAddBot : null}
        onRemoveDemoPlayer={isLocalDemo ? handleLocalRemoveBot : null}
        onAddLocalPlayer={isLocalDemo ? handleLocalAddPlayer : null}
        onRenamePlayer={isLocalDemo ? handleLocalRenamePlayer : null}
        onRemoveLocalPlayer={isLocalDemo ? handleLocalRemoveBot : null}
        onUpdateSettings={isLocalDemo ? handleLocalUpdateSettings : null}
        onChangeRoomCode={isLocalDemo ? handleLocalChangeRoomCode : null}
        onStartGame={isLocalDemo ? handleLocalStartGame : null}
        onFallbackToLocalDemo={() => {
          socket.emit('leave_room', { code: roomCode, playerId: myPlayerId });
          convertToLocalDemoWithBot(room, me?.name || myName);
          addToast('Switched to solo demo mode!', 'info', 2200);
        }}
        onLeaveRoom={handleLeaveRoom}
      />
    );
  }

  const gameTitle = room.settings?.gameType === 'question_imposter'
    ? 'Question Imposter'
    : 'Word Imposter';
  const phaseLabel = PHASE_LABELS[phase] || phase.toUpperCase();
  const roundText = currentRound.total > 0
    ? `ROUND ${currentRound.current} OF ${currentRound.total}`
    : `ROUND ${currentRound.current}`;

  let screenContent = null;
  switch (phase) {
    case 'pass_cards':
      screenContent = (
        <PassCards
          key={passState?.currentTurnPlayer?.id || passState?.passIndex || 0}
          {...commonProps}
          passState={passState}
          privateInfo={privateInfo}
          onClearPrivateInfo={() => setPrivateInfo(null)}
          onLocalPassNext={isLocalDemo ? handleLocalPassNext : null}
        />
      );
      break;
    case 'private_info':
    case 'private_question':
      screenContent = <PrivateInfo {...commonProps} privateInfo={privateInfo} />;
      break;
    case 'discussion':
      screenContent = (
        <Discussion
          {...commonProps}
          discussionData={discussionData}
          privateInfo={privateInfo}
          readyToVoteState={readyToVoteState}
          onReadyToVote={handleReadyToVote}
          clues={clueData?.clues || []}
          answers={answerData?.answers || []}
          mainQuestionData={questionRevealData}
        />
      );
      break;
    case 'clue_submission':
      if (room.settings?.clueBoxEnabled === false) {
        screenContent = (
          <Discussion
            {...commonProps}
            discussionData={discussionData}
            privateInfo={privateInfo}
            readyToVoteState={readyToVoteState}
            onReadyToVote={handleReadyToVote}
          />
        );
      } else {
        screenContent = (
          <ClueSubmission
            {...commonProps}
            submittedCount={submittedCount}
            privateInfo={privateInfo}
            discussionData={discussionData}
            onLocalSubmitClue={isLocalDemo ? handleLocalSubmitClue : null}
          />
        );
      }
      break;
    case 'clue_reveal':
      screenContent = <ClueReveal {...commonProps} clues={clueData?.clues || []} />;
      break;
    case 'answer_submission':
      screenContent = (
        <AnswerSubmission
          {...commonProps}
          submittedCount={submittedCount}
          privateInfo={privateInfo}
          onLocalSubmitAnswer={isLocalDemo ? handleLocalSubmitAnswer : null}
        />
      );
      break;
    case 'answer_reveal':
      screenContent = <AnswerReveal {...commonProps} answers={answerData?.answers || []} />;
      break;
    case 'question_reveal':
      screenContent = <QuestionReveal {...commonProps} data={questionRevealData} />;
      break;
    case 'voting':
      screenContent = (
        <Voting
          {...commonProps}
          voteSubmittedCount={voteSubmittedCount}
          clues={clueData?.clues || []}
          answers={answerData?.answers || []}
          mainQuestionData={questionRevealData}
          votingData={votingData}
          onLocalSubmitVote={isLocalDemo ? handleLocalSubmitVote : null}
        />
      );
      break;
    case 'vote_results':
      screenContent = (
        <VoteResults
          {...commonProps}
          voteData={voteData}
          onLocalContinue={isLocalDemo ? () => handleLocalVoteOutcome(localVoteEval) : null}
        />
      );
      break;
    case 'imposter_guess':
      screenContent = (
        <ImposterGuess
          {...commonProps}
          hasCaughtMe={hasCaughtMe}
          privateInfo={privateInfo}
          imposterCaughtData={imposterCaughtData}
          imposterGuessData={imposterGuessData}
          onLocalSubmitGuess={isLocalDemo ? handleLocalSubmitGuess : null}
        />
      );
      break;
    case 'round_results':
      screenContent = (
        <RoundResults
          {...commonProps}
          result={roundResult}
          onEndGame={handleEndGame}
          onLeaveRoom={handleLeaveRoom}
        />
      );
      break;
    case 'game_over':
      screenContent = (
        <GameOver
          {...commonProps}
          data={gameOverData}
          onLocalPlayAgain={isLocalDemo ? handleLocalPlayAgain : null}
          onLeaveRoom={handleLeaveRoom}
        />
      );
      break;
    default:
      screenContent = <Lobby {...commonProps} onLeaveRoom={handleLeaveRoom} />;
  }

  return (
    <div className="game-screen">
      <PageTop
        label="Leave room"
        onBack={handleLeaveRoom}
        tag={`ROOM ${roomCode}${isSingleDevice ? ' · 1 DEVICE' : isLocalDemo ? ' · DEMO' : ''}`}
      />
      <div className="center">
        <span className="phase-label">
          <i className="phase-dot" />
          {roundText} · {phaseLabel}
        </span>
        <h2 style={{ marginTop: 15 }}>{gameTitle}</h2>
      </div>
      {screenContent}
    </div>
  );
}
