// Word Imposter game logic
const { words } = require('../../data/words');
const { shuffle, pickRandom } = require('../../utils/helpers');

// Game phases
const PHASES = {
  LOBBY: 'lobby',
  STARTING: 'starting',
  PASS_CARDS: 'pass_cards',
  PRIVATE_INFO: 'private_info',
  DISCUSSION: 'discussion',
  CLUE_SUBMISSION: 'clue_submission',
  CLUE_REVEAL: 'clue_reveal',
  VOTING: 'voting',
  VOTE_RESULTS: 'vote_results',
  IMPOSTER_GUESS: 'imposter_guess',
  ROUND_RESULTS: 'round_results',
  GAME_OVER: 'game_over',
};

function pickWord(allowedThemes, usedWords = []) {
  const pool = words.filter(
    w => allowedThemes.includes(w.theme) && !usedWords.includes(w.word)
  );
  if (pool.length === 0) return pickRandom(words.filter(w => allowedThemes.includes(w.theme)))[0];
  return pickRandom(pool)[0];
}

function assignRoles(players, numImposters) {
  const shuffled = shuffle(players.map(p => p.id));
  const imposterIds = shuffled.slice(0, numImposters);
  return imposterIds;
}

function startRound(room) {
  const { settings, players } = room;
  const { numImposters, allowedThemes } = settings;

  // Resolve number of imposters
  let actualImposters = numImposters;
  if (numImposters === 'random') {
    const max = Math.max(1, Math.floor(players.length / 3));
    actualImposters = Math.floor(Math.random() * (max + 1));
  }
  actualImposters = Math.min(actualImposters, players.length - 1);
  actualImposters = Math.max(0, actualImposters);

  // Pick word
  const usedWords = room.gameState?.usedWords || [];
  const wordObj = pickWord(allowedThemes, usedWords);

  // Assign roles
  const imposterIds = assignRoles(players, actualImposters);

  // Build per-player private info
  const playerRoles = {};
  players.forEach(p => {
    if (imposterIds.includes(p.id)) {
      playerRoles[p.id] = {
        role: 'imposter',
        theme: wordObj.theme,
        word: null, // imposter doesn't know the word
      };
    } else {
      playerRoles[p.id] = {
        role: 'normal',
        theme: wordObj.theme,
        word: wordObj.word,
      };
    }
  });

  return {
    phase: PHASES.PRIVATE_INFO,
    word: wordObj.word,
    theme: wordObj.theme,
    imposterIds,
    playerRoles,
    usedWords: [...usedWords, wordObj.word],
    clues: {}, // playerId -> clue string
    votes: {}, // playerId -> [votedForId, ...]
    imposterGuesses: {}, // imposterId -> guess string
    phaseStartTime: Date.now(),
    phaseEndTime: null,
    roundResult: null,
  };
}

function submitClue(room, playerId, clue) {
  const { gameState, settings } = room;
  const allowPassPhase = settings?.deviceMode === 'single' && gameState?.phase === PHASES.PASS_CARDS;
  if (!gameState || (gameState.phase !== PHASES.CLUE_SUBMISSION && !allowPassPhase)) {
    return { error: 'Not in clue submission phase' };
  }
  if (gameState.clues[playerId] !== undefined) {
    return { error: 'Already submitted a clue' };
  }

  // Validate clue is not the secret word
  const trimmed = clue.trim().toLowerCase();
  if (trimmed === gameState.word.toLowerCase()) {
    return { error: 'You cannot submit the secret word as your clue' };
  }
  if (trimmed.length === 0) {
    return { error: 'Clue cannot be empty' };
  }

  gameState.clues[playerId] = clue.trim();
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

  // votedFor can be an array of player ids or ['no_imposter']
  if (!Array.isArray(votedFor) || votedFor.length === 0) {
    return { error: 'Invalid vote format' };
  }

  const validIds = players.map(p => p.id);
  for (const v of votedFor) {
    if (v !== 'no_imposter' && !validIds.includes(v)) {
      return { error: 'Invalid vote target' };
    }
  }

  // Enforce single vote if single device or multi-vote not enabled
  if ((isSingleDevice || !settings.multiVote) && votedFor.length > 1) {
    return { error: isSingleDevice ? 'Only one group vote is allowed in single-device mode' : 'Multi-vote not enabled' };
  }

  gameState.votes[voteKey] = votedFor;
  return { success: true };
}

function submitImposterGuess(room, imposterId, guess) {
  const { gameState } = room;
  if (!gameState || gameState.phase !== PHASES.IMPOSTER_GUESS) {
    return { error: 'Not in imposter guess phase' };
  }
  if (!gameState.imposterIds.includes(imposterId)) {
    return { error: 'Not an imposter' };
  }
  if (!gameState.caughtImposters?.includes(imposterId)) {
    return { error: 'You were not caught' };
  }
  if (gameState.imposterGuesses[imposterId] !== undefined) {
    return { error: 'Already submitted guess' };
  }

  gameState.imposterGuesses[imposterId] = guess.trim();
  return { success: true };
}

function calculateRoundResult(room) {
  const { gameState, players } = room;
  const { votes, imposterIds, word, caughtImposters, imposterGuesses } = gameState;

  // Tally votes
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

  // Determine who was voted out (highest votes, must be majority)
  const totalVoters = players.length;
  const sortedByVotes = Object.entries(voteCounts).sort(([, a], [, b]) => b - a);
  const maxVotes = sortedByVotes[0]?.[1] || 0;

  // Players who got the most votes (tie handling: all tied players are "voted out")
  const votedOut = maxVotes > noImposterVotes
    ? sortedByVotes.filter(([, v]) => v === maxVotes).map(([id]) => id)
    : [];

  // Did they vote "no imposter" (no_imposter votes > any single player votes)
  const choseNoImposter = noImposterVotes > maxVotes;

  // Determine caught imposters
  const caught = votedOut.filter(id => imposterIds.includes(id));

  // Check imposter guesses (case-insensitive & whitespace/hyphen normalized)
  let imposterWonByGuess = false;
  if (caught.length > 0 && imposterGuesses) {
    const normalize = (s) => String(s || '').toLowerCase().replace(/[\s-]+/g, ' ').trim();
    const normalizedWord = normalize(word);
    imposterWonByGuess = caught.some(
      id => normalize(imposterGuesses[id]) === normalizedWord
    );
  }

  // Scoring
  let normalWin = false;
  let imposterWin = false;

  if (imposterIds.length === 0) {
    // Zero imposter mode
    if (choseNoImposter || (votedOut.length > 0 && !imposterIds.includes(votedOut[0]))) {
      // No real imposter, and players chose no imposter or voted a non-imposter
      normalWin = choseNoImposter;
    } else {
      normalWin = choseNoImposter;
    }
  } else {
    if (caught.length > 0) {
      // At least one imposter caught
      if (imposterWonByGuess) {
        imposterWin = true;
      } else {
        normalWin = true;
      }
    } else {
      // No imposter caught
      imposterWin = true;
    }
  }

  // Calculate score changes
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
    imposterWonByGuess,
    scoreChanges,
    word,
    imposterIds,
  };
}

function allCluesSubmitted(room) {
  const { gameState, players } = room;
  return players.every(p => gameState.clues[p.id] !== undefined);
}

function allVotesSubmitted(room) {
  const { gameState, players, settings } = room;
  if (settings?.deviceMode === 'single') {
    return gameState.votes['group_vote'] !== undefined;
  }
  return players.every(p => gameState.votes[p.id] !== undefined);
}

function allImposterGuessesSubmitted(room) {
  const { gameState } = room;
  const { caughtImposters, imposterGuesses } = gameState;
  if (!caughtImposters || caughtImposters.length === 0) return true;
  return caughtImposters.every(id => imposterGuesses[id] !== undefined);
}

module.exports = {
  PHASES,
  startRound,
  submitClue,
  submitVote,
  submitImposterGuess,
  calculateRoundResult,
  allCluesSubmitted,
  allVotesSubmitted,
  allImposterGuessesSubmitted,
};
