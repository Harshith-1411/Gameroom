// Question Imposter game logic
const { questions } = require('../../data/questions');
const { getCachedQuestions } = require('../../services/openrouter');
const { shuffle, pickRandom } = require('../../utils/helpers');

const PHASES = {
  LOBBY: 'lobby',
  STARTING: 'starting',
  PASS_CARDS: 'pass_cards',
  PRIVATE_QUESTION: 'private_question',
  ANSWER_SUBMISSION: 'answer_submission',
  ANSWER_REVEAL: 'answer_reveal',
  QUESTION_REVEAL: 'question_reveal',
  DISCUSSION: 'discussion',
  VOTING: 'voting',
  VOTE_RESULTS: 'vote_results',
  ROUND_RESULTS: 'round_results',
  GAME_OVER: 'game_over',
};

function pickQuestion(allowedThemes, usedIds = []) {
  // Combine built-in and cached AI questions
  const allQuestions = [...questions, ...getCachedQuestions(allowedThemes)];
  const pool = allQuestions.filter(
    q => allowedThemes.includes(q.theme) && !usedIds.includes(q.id)
  );
  if (pool.length === 0) {
    // Fallback: reuse from all matching themes
    const fallback = allQuestions.filter(q => allowedThemes.includes(q.theme));
    return fallback.length > 0 ? pickRandom(fallback)[0] : allQuestions[0];
  }
  return pickRandom(pool)[0];
}

function assignRoles(players, numImposters) {
  const shuffled = shuffle(players.map(p => p.id));
  return shuffled.slice(0, numImposters);
}

function startRound(room) {
  const { settings, players } = room;
  const { numImposters, allowedThemes } = settings;

  let actualImposters = numImposters;
  if (numImposters === 'random') {
    const max = Math.max(1, Math.floor(players.length / 3));
    actualImposters = Math.floor(Math.random() * (max + 1));
  }
  actualImposters = Math.min(actualImposters, players.length - 1);
  actualImposters = Math.max(0, actualImposters);

  const usedIds = room.gameState?.usedQuestionIds || [];
  const questionObj = pickQuestion(allowedThemes, usedIds);
  const imposterIds = assignRoles(players, actualImposters);

  // In Question Imposter, imposters do NOT see "you are the imposter"
  // They just get a different question
  const playerQuestions = {};
  players.forEach(p => {
    if (imposterIds.includes(p.id)) {
      playerQuestions[p.id] = {
        isImposter: true,
        question: typeof questionObj.imposterQuestion === 'string'
          ? questionObj.imposterQuestion
          : `Pick a number between ${questionObj.imposterQuestion?.min} and ${questionObj.imposterQuestion?.max}`,
        type: questionObj.type,
        min: questionObj.min,
        max: questionObj.max,
      };
    } else {
      playerQuestions[p.id] = {
        isImposter: false,
        question: questionObj.mainQuestion,
        type: questionObj.type,
        min: questionObj.min,
        max: questionObj.max,
      };
    }
  });

  return {
    phase: PHASES.PRIVATE_QUESTION,
    questionId: questionObj.id,
    mainQuestion: questionObj.mainQuestion,
    imposterQuestion: typeof questionObj.imposterQuestion === 'string'
      ? questionObj.imposterQuestion
      : `Pick a number between ${questionObj.min} and ${questionObj.max}`,
    theme: questionObj.theme,
    questionType: questionObj.type,
    min: questionObj.min,
    max: questionObj.max,
    imposterIds,
    playerQuestions,
    usedQuestionIds: [...usedIds, questionObj.id],
    answers: {}, // playerId -> answer string
    votes: {},
    phaseStartTime: Date.now(),
    phaseEndTime: null,
    roundResult: null,
  };
}

function submitAnswer(room, playerId, answer) {
  const { gameState, settings } = room;
  const allowPassPhase = settings?.deviceMode === 'single' && gameState?.phase === PHASES.PASS_CARDS;
  if (!gameState || (gameState.phase !== PHASES.ANSWER_SUBMISSION && !allowPassPhase)) {
    return { error: 'Not in answer submission phase' };
  }
  if (gameState.answers[playerId] !== undefined) {
    return { error: 'Already submitted an answer' };
  }
  if (!answer || answer.trim().length === 0) {
    return { error: 'Answer cannot be empty' };
  }

  gameState.answers[playerId] = answer.trim();
  return { success: true };
}

function submitVote(room, playerId, votedFor) {
  const { gameState, players, settings } = room;
  if (!gameState || gameState.phase !== PHASES.VOTING) {
    return { error: 'Not in voting phase' };
  }

  const isSingleDevice = settings?.deviceMode === 'single';
  const voteKey = isSingleDevice ? 'group_vote' : playerId;
  if (gameState.votes[voteKey] !== undefined) {
    return { error: 'Already voted' };
  }
  if (!Array.isArray(votedFor) || votedFor.length === 0) {
    return { error: 'Invalid vote format' };
  }

  const validIds = players.map(p => p.id);
  for (const v of votedFor) {
    if (v !== 'no_imposter' && !validIds.includes(v)) {
      return { error: 'Invalid vote target' };
    }
  }

  if ((isSingleDevice || !settings.multiVote) && votedFor.length > 1) {
    return { error: isSingleDevice ? 'Only one group vote is allowed in single-device mode' : 'Multi-vote not enabled' };
  }

  gameState.votes[voteKey] = votedFor;
  return { success: true };
}

function calculateRoundResult(room) {
  const { gameState, players } = room;
  const { votes, imposterIds } = gameState;

  const voteCounts = {};
  players.forEach(p => { voteCounts[p.id] = 0; });
  let noImposterVotes = 0;

  Object.values(votes).forEach(playerVotes => {
    playerVotes.forEach(v => {
      if (v === 'no_imposter') {
        noImposterVotes++;
      } else {
        voteCounts[v] = (voteCounts[v] || 0) + 1;
      }
    });
  });

  const sortedByVotes = Object.entries(voteCounts).sort(([, a], [, b]) => b - a);
  const maxVotes = sortedByVotes[0]?.[1] || 0;

  const votedOut = maxVotes > noImposterVotes
    ? sortedByVotes.filter(([, v]) => v === maxVotes).map(([id]) => id)
    : [];

  const choseNoImposter = noImposterVotes > maxVotes;
  const caught = votedOut.filter(id => imposterIds.includes(id));

  let normalWin = false;
  let imposterWin = false;

  if (imposterIds.length === 0) {
    normalWin = choseNoImposter;
  } else {
    if (caught.length > 0) {
      normalWin = true;
    } else {
      imposterWin = true;
    }
  }

  const scoreChanges = {};
  players.forEach(p => { scoreChanges[p.id] = 0; });

  if (normalWin) {
    players.filter(p => !imposterIds.includes(p.id)).forEach(p => {
      scoreChanges[p.id] = 1;
    });
  } else if (imposterWin) {
    imposterIds.forEach(id => {
      if (scoreChanges[id] !== undefined) scoreChanges[id] = 1;
    });
  }

  return {
    voteCounts,
    noImposterVotes,
    choseNoImposter,
    votedOut,
    caughtImposters: caught,
    normalWin,
    imposterWin,
    scoreChanges,
    imposterIds,
    mainQuestion: gameState.mainQuestion,
    imposterQuestion: gameState.imposterQuestion,
  };
}

function allAnswersSubmitted(room) {
  const { gameState, players } = room;
  return players.every(p => gameState.answers[p.id] !== undefined);
}

function allVotesSubmitted(room) {
  const { gameState, players, settings } = room;
  if (settings?.deviceMode === 'single') {
    return gameState.votes['group_vote'] !== undefined;
  }
  return players.every(p => gameState.votes[p.id] !== undefined);
}

module.exports = {
  PHASES,
  startRound,
  submitAnswer,
  submitVote,
  calculateRoundResult,
  allAnswersSubmitted,
  allVotesSubmitted,
};
