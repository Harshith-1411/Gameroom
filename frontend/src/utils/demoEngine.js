import { THEMES, getDeviceRoomCode, resolveMultiVote } from './constants';

const DEMO_PALETTE = [
  { name: 'Blue', hex: '#5C83E8' },
  { name: 'Purple', hex: '#916CEB' },
  { name: 'Green', hex: '#63B985' },
  { name: 'Orange', hex: '#F0A14B' },
  { name: 'Pink', hex: '#E77DA8' },
  { name: 'Cyan', hex: '#49B9C8' },
  { name: 'Red', hex: '#E66F69' },
  { name: 'Yellow', hex: '#D3B94D' },
  { name: 'Teal', hex: '#48A99B' },
  { name: 'Indigo', hex: '#6570C9' },
];

const BOT_NAMES = ['Mia', 'Jordan', 'Casey', 'Ava', 'Noah', 'Zoe', 'Leo', 'Maya'];

const DEMO_WORDS = [
  { word: 'Pizza', theme: 'food', clues: ['Cheese', 'Crust', 'Slice', 'Italy'] },
  { word: 'Sushi', theme: 'food', clues: ['Rice', 'Ocean', 'Wasabi', 'Roll'] },
  { word: 'Titanic', theme: 'movies', clues: ['Iceberg', 'Ship', '1997', 'Ocean'] },
  { word: 'Inception', theme: 'movies', clues: ['Dream', 'Spinning', 'Layers', 'Heist'] },
  { word: 'Football', theme: 'sports', clues: ['Goal', 'Pitch', 'Cleats', '90 mins'] },
  { word: 'Coffee', theme: 'everyday', clues: ['Morning', 'Beans', 'Mug', 'Awake'] },
  { word: 'Bluetooth', theme: 'technology', clues: ['Wireless', 'Pairing', 'Audio', 'Short-range'] },
  { word: 'Penguin', theme: 'animals', clues: ['Tuxedo', 'Ice', 'Waddle', 'Antarctica'] },
  { word: 'Minecraft', theme: 'gaming', clues: ['Blocks', 'Creeper', 'Pickaxe', 'Craft'] },
  { word: 'Airport', theme: 'travel', clues: ['Boarding', 'Luggage', 'Runway', 'Gate'] },
  { word: 'Exam', theme: 'school', clues: ['Timer', 'Pencil', 'Grade', 'Nervous'] },
  { word: 'Taj Mahal', theme: 'geography', clues: ['Marble', 'Agra', 'Monument', 'River'] },
];

const DEMO_QUESTIONS = [
  {
    id: 'dq1',
    theme: 'everyday',
    type: 'text',
    mainQuestion: 'What is the best thing to eat on a rainy day?',
    imposterQuestion: 'What is your favourite comfort food on a cold day?',
    botAnswers: ['Hot soup', 'Grilled cheese', 'Ramen', 'Masala chai', 'Pancakes'],
  },
  {
    id: 'dq2',
    theme: 'food',
    type: 'rating',
    min: 1,
    max: 10,
    mainQuestion: 'Rate pineapple on pizza from 1 to 10.',
    imposterQuestion: 'Rate your favourite pizza topping from 1 to 10.',
  },
  {
    id: 'dq3',
    theme: 'everyday',
    type: 'number',
    min: 1,
    max: 20,
    mainQuestion: 'How many hours of sleep should an adult get?',
    imposterQuestion: 'Pick a number between 1 and 20.',
  },
  {
    id: 'dq4',
    theme: 'movies',
    type: 'text',
    mainQuestion: 'Which movie can you watch again and again?',
    imposterQuestion: 'Which movie would you recommend to a friend?',
    botAnswers: ['Interstellar', 'Spider-Man', 'Ratatouille', 'The Dark Knight', 'Toy Story'],
  },
  {
    id: 'dq5',
    theme: 'technology',
    type: 'number',
    min: 1,
    max: 24,
    mainQuestion: 'How many hours a day do you spend looking at screens?',
    imposterQuestion: 'Pick a number between 1 and 24.',
  },
];

export function generateDemoRoomCode() {
  return getDeviceRoomCode();
}

export function createInitialLocalDemoState({ hostName = 'Rahul', gameType = 'word_imposter', settings = {}, botCount = 3, preferredCode } = {}) {
  const cleanName = hostName.trim() || 'Player 1';
  const myId = 'demo_human';
  const isSingle = settings.deviceMode === 'single';
  const players = [
    {
      id: myId,
      name: cleanName,
      color: DEMO_PALETTE[0],
      score: 0,
      isHost: true,
      connected: true,
      isBot: false,
      isLocalPlayer: isSingle,
    },
  ];

  const actualBots = isSingle ? 0 : botCount;
  for (let i = 0; i < actualBots; i++) {
    const botName = BOT_NAMES.find(n => !players.some(p => p.name.toLowerCase() === n.toLowerCase())) || `Player ${i + 2}`;
    players.push({
      id: `demo_bot_${i + 1}`,
      name: botName,
      color: DEMO_PALETTE[(i + 1) % DEMO_PALETTE.length],
      score: 0,
      isHost: false,
      connected: true,
      isBot: true,
      isLocalPlayer: false,
    });
  }

  const mergedSettings = {
    gameType,
    deviceMode: 'multi',
    numRounds: 3,
    maxPlayers: 10,
    numImposters: 1,
    allowedThemes: ['food', 'movies', 'everyday', 'technology'],
    discussionTime: 90,
    votingTime: 60,
    showClueNames: true,
    clueBoxEnabled: true,
    allowImposterGuess: true,
    ...settings,
  };
  mergedSettings.multiVote = resolveMultiVote(mergedSettings);

  return {
    myPlayerId: myId,
    room: {
      code: preferredCode || generateDemoRoomCode(),
      gameType,
      settings: mergedSettings,
      players,
      phase: 'lobby',
      currentRound: 0,
      totalRounds: settings.numRounds || 3,
      themes: THEMES,
    },
    roundSecret: null,
  };
}

export function addLocalNamedPlayer(room, name) {
  let trimmed = String(name || '').trim().slice(0, 20);
  if (room.players.length >= (room.settings.maxPlayers || 10)) {
    return { error: 'This room is full.' };
  }
  if (!trimmed) {
    const existingLower = new Set(room.players.map(p => p.name.toLowerCase()));
    let n = room.players.length + 1;
    while (existingLower.has(`player ${n}`)) n += 1;
    trimmed = `Player ${n}`;
  }
  if (room.players.some(p => p.name.toLowerCase() === trimmed.toLowerCase())) {
    return { error: 'Name already taken in this room.' };
  }
  const usedColors = new Set(room.players.map(p => p.color?.name));
  const color = DEMO_PALETTE.find(c => !usedColors.has(c.name)) || DEMO_PALETTE[room.players.length % DEMO_PALETTE.length];
  const player = {
    id: `local_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: trimmed,
    color,
    score: 0,
    isHost: false,
    connected: true,
    isBot: false,
    isLocalPlayer: true,
  };
  return {
    room: {
      ...room,
      players: [...room.players, player],
    },
  };
}

export function renameLocalPlayer(room, targetId, newName) {
  const trimmed = String(newName || '').trim().slice(0, 20);
  if (!trimmed) return { error: 'Name cannot be empty.' };
  if (room.players.some(p => p.id !== targetId && p.name.toLowerCase() === trimmed.toLowerCase())) {
    return { error: 'Name already taken in this room.' };
  }
  return {
    room: {
      ...room,
      players: room.players.map(p => (p.id === targetId ? { ...p, name: trimmed } : p)),
    },
  };
}

export function addLocalDemoBot(room) {
  if (room.players.length >= (room.settings.maxPlayers || 10)) return null;
  const used = new Set(room.players.map(p => p.name.toLowerCase()));
  const botName = BOT_NAMES.find(n => !used.has(n.toLowerCase())) || `Bot ${room.players.length + 1}`;
  const color = DEMO_PALETTE[room.players.length % DEMO_PALETTE.length];
  const bot = {
    id: `demo_bot_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
    name: botName,
    color,
    score: 0,
    isHost: false,
    connected: true,
    isBot: true,
  };
  return {
    ...room,
    players: [...room.players, bot],
  };
}

export function getLocalPrivateInfoForPlayer(roundSecret, playerId, gameType, phase = 'pass_cards') {
  if (!roundSecret || !playerId) return null;
  if (gameType === 'word_imposter') {
    const roleData = roundSecret.playerRoles?.[playerId];
    if (roleData) {
      return {
        gameType: 'word_imposter',
        role: roleData.role,
        theme: roleData.theme,
        word: roleData.word,
        phase,
      };
    }
    const isImp = (roundSecret.imposterIds || []).includes(playerId);
    return {
      gameType: 'word_imposter',
      role: isImp ? 'imposter' : 'normal',
      theme: roundSecret.theme,
      word: isImp ? null : roundSecret.word,
      phase,
    };
  }
  const qData = roundSecret.playerQuestions?.[playerId];
  if (qData) {
    return {
      gameType: 'question_imposter',
      question: qData.question,
      questionType: qData.type,
      min: qData.min,
      max: qData.max,
      phase,
    };
  }
  const q = roundSecret.question;
  const isImp = (roundSecret.imposterIds || []).includes(playerId);
  return {
    gameType: 'question_imposter',
    question: isImp ? q.imposterQuestion : q.mainQuestion,
    questionType: q.type,
    min: q.min,
    max: q.max,
    phase,
  };
}

export function startLocalDemoRound(room, myPlayerId, roundNumber) {
  const { settings, players } = room;
  const isSingleDevice = settings.deviceMode === 'single';
  let impCount = settings.numImposters;
  if (impCount === 'random') {
    const max = Math.max(1, Math.floor(players.length / 3));
    impCount = Math.floor(Math.random() * (max + 1));
  }
  impCount = Math.max(0, Math.min(Number(impCount) || 0, players.length - 1));

  const shuffled = [...players].sort(() => Math.random() - 0.5);
  const imposterIds = shuffled.slice(0, impCount).map(p => p.id);
  const allowed = settings.allowedThemes || [];

  if (settings.gameType === 'word_imposter') {
    const pool = DEMO_WORDS.filter(w => allowed.includes(w.theme));
    const chosen = (pool.length ? pool : DEMO_WORDS)[Math.floor(Math.random() * (pool.length || DEMO_WORDS.length))];
    const playerRoles = {};
    players.forEach(p => {
      const isImp = imposterIds.includes(p.id);
      playerRoles[p.id] = {
        role: isImp ? 'imposter' : 'normal',
        theme: chosen.theme,
        word: isImp ? null : chosen.word,
      };
    });

    const roundSecret = {
      word: chosen.word,
      theme: chosen.theme,
      cluesPool: chosen.clues,
      imposterIds,
      playerRoles,
      clues: {},
      passOrder: players.map(p => p.id),
    };

    if (isSingleDevice) {
      const firstId = players[0]?.id;
      return {
        phase: 'pass_cards',
        currentRound: roundNumber,
        passOrder: roundSecret.passOrder,
        privateInfo: getLocalPrivateInfoForPlayer(roundSecret, firstId, 'word_imposter', 'pass_cards'),
        roundSecret,
      };
    }

    const amImposter = imposterIds.includes(myPlayerId);
    const useClueBox = settings.clueBoxEnabled !== false;
    const initialPhase = useClueBox ? 'clue_submission' : 'discussion';

    return {
      phase: initialPhase,
      currentRound: roundNumber,
      privateInfo: {
        gameType: 'word_imposter',
        role: amImposter ? 'imposter' : 'normal',
        theme: chosen.theme,
        word: amImposter ? null : chosen.word,
        phase: initialPhase,
      },
      roundSecret,
    };
  }

  const pool = DEMO_QUESTIONS.filter(q => allowed.includes(q.theme));
  const chosen = (pool.length ? pool : DEMO_QUESTIONS)[Math.floor(Math.random() * (pool.length || DEMO_QUESTIONS.length))];
  const playerQuestions = {};
  players.forEach(p => {
    const isImp = imposterIds.includes(p.id);
    playerQuestions[p.id] = {
      question: isImp ? chosen.imposterQuestion : chosen.mainQuestion,
      type: chosen.type,
      min: chosen.min,
      max: chosen.max,
    };
  });

  const roundSecret = {
    question: chosen,
    imposterIds,
    playerQuestions,
    answers: {},
    passOrder: players.map(p => p.id),
  };

  if (isSingleDevice) {
    const firstId = players[0]?.id;
    return {
      phase: 'pass_cards',
      currentRound: roundNumber,
      passOrder: roundSecret.passOrder,
      privateInfo: getLocalPrivateInfoForPlayer(roundSecret, firstId, 'question_imposter', 'pass_cards'),
      roundSecret,
    };
  }

  const amImposter = imposterIds.includes(myPlayerId);

  return {
    phase: 'answer_submission',
    currentRound: roundNumber,
    privateInfo: {
      gameType: 'question_imposter',
      question: amImposter ? chosen.imposterQuestion : chosen.mainQuestion,
      questionType: chosen.type,
      min: chosen.min,
      max: chosen.max,
      phase: 'answer_submission',
    },
    roundSecret,
  };
}

export function buildLocalDemoClues(room, myPlayerId, myClue, roundSecret) {
  const imposterIds = roundSecret?.imposterIds || [];
  const pool = roundSecret?.cluesPool || ['Classic', 'Familiar', 'Popular', 'Interesting'];
  const imposterBluffs = ['Interesting', 'Depends', 'Classic', 'Unique', 'Hard to say'];
  let idx = 0;

  return room.players.map(p => {
    if (p.id === myPlayerId) {
      return {
        playerId: p.id,
        playerName: room.settings.showClueNames ? p.name : null,
        playerColor: p.color,
        clue: myClue,
      };
    }
    const isImp = imposterIds.includes(p.id);
    const list = isImp ? imposterBluffs : pool;
    const clue = list[idx++ % list.length];
    return {
      playerId: p.id,
      playerName: room.settings.showClueNames ? p.name : null,
      playerColor: p.color,
      clue,
    };
  });
}

export function buildLocalDemoAnswers(room, myPlayerId, myAnswer, roundSecret) {
  const q = roundSecret?.question;
  const imposterIds = roundSecret?.imposterIds || [];

  return room.players.map((p, idx) => {
    if (p.id === myPlayerId) {
      return {
        playerId: p.id,
        playerName: p.name,
        playerColor: p.color,
        answer: myAnswer,
      };
    }
    let answer;
    if (q?.type === 'number' || q?.type === 'rating' || q?.type === 'range' || q?.type === 'year') {
      const min = q.min ?? 1;
      const max = q.max ?? 10;
      const base = imposterIds.includes(p.id)
        ? max - Math.floor(Math.random() * 3)
        : Math.floor((min + max) / 2) + ((idx % 3) - 1);
      answer = String(Math.max(min, Math.min(max, base)));
    } else {
      const pool = q?.botAnswers || ['Definitely', 'Usually evenings', 'Pizza', 'Maybe 7'];
      answer = pool[idx % pool.length];
    }
    return {
      playerId: p.id,
      playerName: p.name,
      playerColor: p.color,
      answer,
    };
  });
}

export function buildSingleDeviceLocalVote(room, selectedVotes, roundSecret) {
  const imposterIds = roundSecret?.imposterIds || [];
  const allVotes = [
    {
      playerId: 'group_vote',
      playerName: 'Group Vote',
      playerColor: { hex: '#7057e8' },
      votes: selectedVotes,
      isGroupVote: true,
    },
  ];

  const voteCounts = {};
  room.players.forEach(p => { voteCounts[p.id] = 0; });
  let noImposterVotes = 0;

  selectedVotes.forEach(t => {
    if (t === 'no_imposter') noImposterVotes++;
    else voteCounts[t] = (voteCounts[t] || 0) + 1;
  });

  const sorted = Object.entries(voteCounts).sort(([, a], [, b]) => b - a);
  const maxVotes = sorted[0]?.[1] || 0;
  const votedOut = maxVotes > noImposterVotes
    ? sorted.filter(([, c]) => c === maxVotes).map(([id]) => id)
    : [];
  const choseNoImposter = noImposterVotes > maxVotes;
  const caughtImposters = votedOut.filter(id => imposterIds.includes(id));

  return {
    votes: allVotes,
    voteCounts,
    noImposterVotes,
    votedOut,
    choseNoImposter,
    caughtImposters,
    deviceMode: 'single',
  };
}

export function buildLocalDemoVotes(room, myPlayerId, myVotes, roundSecret) {
  const imposterIds = roundSecret?.imposterIds || [];
  const allVotes = [];

  room.players.forEach(p => {
    if (p.id === myPlayerId) {
      allVotes.push({ playerId: p.id, playerName: p.name, playerColor: p.color, votes: myVotes });
    } else {
      const others = room.players.filter(o => o.id !== p.id);
      let target;
      if (imposterIds.length === 0) {
        target = Math.random() < 0.75 ? 'no_imposter' : others[0].id;
      } else if (imposterIds.includes(p.id)) {
        const normals = others.filter(o => !imposterIds.includes(o.id));
        target = (normals[Math.floor(Math.random() * normals.length)] || others[0]).id;
      } else {
        const imps = others.filter(o => imposterIds.includes(o.id));
        target = imps.length && Math.random() < 0.6
          ? imps[0].id
          : others[Math.floor(Math.random() * others.length)].id;
      }
      allVotes.push({ playerId: p.id, playerName: p.name, playerColor: p.color, votes: [target] });
    }
  });

  const voteCounts = {};
  room.players.forEach(p => { voteCounts[p.id] = 0; });
  let noImposterVotes = 0;

  allVotes.forEach(v => {
    v.votes.forEach(t => {
      if (t === 'no_imposter') noImposterVotes++;
      else voteCounts[t] = (voteCounts[t] || 0) + 1;
    });
  });

  const sorted = Object.entries(voteCounts).sort(([, a], [, b]) => b - a);
  const maxVotes = sorted[0]?.[1] || 0;
  const votedOut = maxVotes > noImposterVotes
    ? sorted.filter(([, c]) => c === maxVotes).map(([id]) => id)
    : [];
  const choseNoImposter = noImposterVotes > maxVotes;
  const caughtImposters = votedOut.filter(id => imposterIds.includes(id));

  return {
    votes: allVotes,
    voteCounts,
    noImposterVotes,
    votedOut,
    choseNoImposter,
    caughtImposters,
  };
}

export function finalizeLocalDemoRound(room, voteEval, roundSecret, imposterGuesses = {}) {
  const imposterIds = roundSecret?.imposterIds || [];
  const isWord = room.settings.gameType === 'word_imposter';
  const word = roundSecret?.word;
  const caught = voteEval.caughtImposters || [];

  let imposterWonByGuess = false;
  if (isWord && caught.length > 0) {
    const normalize = (s) => String(s || '').toLowerCase().replace(/[\s-]+/g, ' ').trim();
    const targetWord = normalize(word);
    imposterWonByGuess = caught.some(
      id => normalize(imposterGuesses[id]) === targetWord
    );
  }

  let normalWin = false;
  let imposterWin = false;
  if (imposterIds.length === 0) {
    normalWin = voteEval.choseNoImposter;
  } else if (caught.length > 0) {
    if (imposterWonByGuess) imposterWin = true;
    else normalWin = true;
  } else {
    imposterWin = true;
  }

  const scoreChanges = {};
  room.players.forEach(p => { scoreChanges[p.id] = 0; });
  if (normalWin) {
    room.players.filter(p => !imposterIds.includes(p.id)).forEach(p => { scoreChanges[p.id] = 1; });
  } else if (imposterWin) {
    imposterIds.forEach(id => {
      if (scoreChanges[id] !== undefined) scoreChanges[id] = 1;
    });
  }

  const updatedPlayers = room.players.map(p => ({
    ...p,
    score: (p.score || 0) + (scoreChanges[p.id] || 0),
  }));

  return {
    updatedPlayers,
    roundResult: {
      word,
      mainQuestion: roundSecret?.question?.mainQuestion,
      imposterQuestion: roundSecret?.question?.imposterQuestion,
      imposterIds,
      imposterNames: imposterIds.map(id => room.players.find(p => p.id === id)?.name),
      normalWin,
      imposterWin,
      imposterWonByGuess,
      caughtImposters: caught,
      imposterGuesses,
      allowImposterGuess: room.settings.allowImposterGuess !== false,
      scoreChanges,
      scores: updatedPlayers.map(p => ({ id: p.id, name: p.name, color: p.color, score: p.score })),
      isLastRound: room.settings.numRounds > 0 && room.currentRound >= room.settings.numRounds,
    },
  };
}
