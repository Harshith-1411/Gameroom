const path = require('path');
const fs = require('fs');
require('dotenv').config({ path: path.resolve(__dirname, '../.env'), quiet: true });
const express = require('express');
const { createServer } = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const {
  generateRoomCode,
  generatePlayerId,
  pickPlayerColor,
  publicPlayerInfo,
} = require('./utils/helpers');
const { THEMES } = require('./data/themes');
const { words: WORD_BANK } = require('./data/words');
const { generateQuestions } = require('./services/openrouter');

// Game modules
const WordImposter = require('./games/wordImposter/game');
const QuestionImposter = require('./games/questionImposter/game');

const app = express();
const httpServer = createServer(app);

const corsOrigin = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map(s => s.trim())
  : '*';

const io = new Server(httpServer, {
  cors: {
    origin: corsOrigin,
    methods: ['GET', 'POST'],
  },
});

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

// In-memory store
const rooms = {}; // roomCode -> room object

// Default settings
function defaultSettings(gameType) {
  return {
    gameType: gameType || 'word_imposter',
    deviceMode: 'multi', // 'multi' | 'single'
    numRounds: 3,
    maxPlayers: 10,
    numImposters: 1,
    allowedThemes: ['food', 'movies', 'everyday'],
    discussionTime: 120, // seconds, 0 = no limit
    votingTime: 60, // seconds, 0 = no limit
    multiVote: false,
    showClueNames: true, // for word imposter
    clueBoxEnabled: true, // whether players type clues on phone or talk live
    allowImposterGuess: true, // whether caught imposter gets a final word guess
  };
}

function resolveMultiVote(settings) {
  if (settings?.deviceMode === 'single') return false;
  const imp = settings?.numImposters;
  return imp === 'random' || Number(imp) > 1;
}

function applyRoomSettings(room, settings) {
  if (!settings || typeof settings !== 'object') return { ok: true };
  if (settings.deviceMode === 'single' || settings.deviceMode === 'multi') {
    if (settings.deviceMode === 'single' && room.settings.deviceMode !== 'single') {
      const remoteHumans = room.players.filter(p => !p.isHost && !p.isBot && !p.isLocalPlayer);
      if (remoteHumans.length > 0) {
        return { error: 'Cannot switch to single device while other players are connected' };
      }
      room.players = room.players.filter(p => !p.isBot);
    } else if (settings.deviceMode === 'multi' && room.settings.deviceMode !== 'multi') {
      if (room.players.some(p => p.isLocalPlayer)) {
        return { error: 'Remove added local players before switching to multi-device' };
      }
    }
    room.settings.deviceMode = settings.deviceMode;
  }
  if (settings.numRounds !== undefined && (settings.numRounds === 0 || (settings.numRounds >= 1 && settings.numRounds <= 20))) {
    room.settings.numRounds = settings.numRounds;
  }
  if (settings.numImposters !== undefined) room.settings.numImposters = settings.numImposters;
  if (Array.isArray(settings.allowedThemes) && settings.allowedThemes.length > 0) {
    room.settings.allowedThemes = settings.allowedThemes;
  }
  if (settings.discussionTime !== undefined) room.settings.discussionTime = settings.discussionTime;
  if (settings.votingTime !== undefined) room.settings.votingTime = settings.votingTime;
  if (settings.gameType) room.settings.gameType = settings.gameType;
  if (settings.showClueNames !== undefined) room.settings.showClueNames = settings.showClueNames;
  if (settings.clueBoxEnabled !== undefined) room.settings.clueBoxEnabled = Boolean(settings.clueBoxEnabled);
  if (settings.allowImposterGuess !== undefined) room.settings.allowImposterGuess = Boolean(settings.allowImposterGuess);
  if (settings.maxPlayers && settings.maxPlayers >= 2 && settings.maxPlayers <= 20) {
    room.settings.maxPlayers = settings.maxPlayers;
  }
  room.settings.multiVote = resolveMultiVote(room.settings);
  return { ok: true };
}

const DEMO_BOT_NAMES = ['Mia', 'Jordan', 'Casey', 'Ava', 'Noah', 'Zoe', 'Leo', 'Maya', 'Eli'];

function createDemoBot(room) {
  if (room.players.length >= room.settings.maxPlayers) return null;
  const existingNames = new Set(room.players.map(p => p.name.toLowerCase()));
  const name = DEMO_BOT_NAMES.find(n => !existingNames.has(n.toLowerCase())) || `Bot ${room.players.length + 1}`;
  const usedColors = room.players.map(p => p.color.name);
  const bot = {
    id: `bot_${generatePlayerId()}`,
    socketId: null,
    name,
    color: pickPlayerColor(usedColors),
    score: 0,
    isHost: false,
    connected: true,
    isBot: true,
  };
  room.players.push(bot);
  return bot;
}

function getPassTurnPayload(room) {
  if (!room.gameState || room.gameState.phase !== 'pass_cards') return null;
  const order = room.gameState.passOrder || [];
  const idx = room.gameState.passIndex || 0;
  const currentId = order[idx];
  const nextId = order[idx + 1];
  const currentPlayer = room.players.find(p => p.id === currentId);
  const nextPlayer = nextId ? room.players.find(p => p.id === nextId) : null;
  return {
    passIndex: idx,
    totalPlayers: order.length,
    currentTurnPlayer: currentPlayer ? publicPlayerInfo(currentPlayer) : null,
    nextTurnPlayer: nextPlayer ? publicPlayerInfo(nextPlayer) : null,
  };
}

function getRoomPublicState(room) {
  return {
    code: room.code,
    gameType: room.settings.gameType,
    settings: room.settings,
    players: room.players.map(publicPlayerInfo),
    phase: room.gameState?.phase || 'lobby',
    currentRound: room.currentRound,
    totalRounds: room.settings.numRounds,
    themes: THEMES,
    passState: getPassTurnPayload(room),
    singleDeviceSupported: true,
  };
}

function broadcastRoomState(room) {
  io.to(room.code).emit('room_state', getRoomPublicState(room));
}

function getRoom(code) {
  if (!code || typeof code !== 'string') return null;
  return rooms[code.trim().toUpperCase()] || null;
}

function applyScoreChanges(room, scoreChanges) {
  room.players.forEach(p => {
    if (scoreChanges[p.id] !== undefined) {
      p.score = (p.score || 0) + scoreChanges[p.id];
    }
  });
}

// Helper to emit phase change
function emitPhaseChange(room, phase, extraData = {}) {
  if (room.gameState) room.gameState.phase = phase;
  io.to(room.code).emit('phase_changed', { phase, ...extraData });
}

// Timer management
function startPhaseTimer(room, durationSec, onExpire) {
  if (room._timer) clearTimeout(room._timer);
  if (!durationSec || durationSec <= 0) return;
  const now = Date.now();
  if (room.gameState) {
    room.gameState.phaseStartTime = now;
    room.gameState.phaseEndTime = now + durationSec * 1000;
  }
  room._timer = setTimeout(onExpire, durationSec * 1000);
}

function clearPhaseTimer(room) {
  if (room._timer) {
    clearTimeout(room._timer);
    room._timer = null;
  }
}

// ==================== SOCKET HANDLERS ====================

io.on('connection', (socket) => {

  // --- CREATE ROOM ---
  socket.on('create_room', ({ name, gameType, playerId: existingPlayerId, settings, demoPlayers, localPlayers, preferredCode }) => {
    try {
      const playerId = existingPlayerId || generatePlayerId();
      const requested = typeof preferredCode === 'string' ? preferredCode.trim().toUpperCase() : '';
      let code = '';

      if (/^[A-Z0-9]{5}$/.test(requested)) {
        const existing = rooms[requested];
        if (!existing) {
          code = requested;
        } else {
          const anyConnected = existing.players.some(
            p => !p.isBot && !p.isLocalPlayer && p.connected
          );
          const otherConnected = existing.players.some(
            p => !p.isBot && !p.isLocalPlayer && p.connected && p.id !== playerId && p.socketId !== socket.id
          );
          const sameOwner = existing.players.some(p => p.id === playerId || p.socketId === socket.id);
          if (!anyConnected || (!otherConnected && sameOwner)) {
            clearPhaseTimer(existing);
            delete rooms[requested];
            code = requested;
          }
        }
      }

      if (!code) {
        do { code = generateRoomCode(); } while (rooms[code]);
      }

      const color = pickPlayerColor([]);
      const player = {
        id: playerId,
        socketId: socket.id,
        name: name?.trim().substring(0, 20) || 'Player 1',
        color,
        score: 0,
        isHost: true,
        connected: true,
        isLocalPlayer: settings?.deviceMode === 'single',
      };

      rooms[code] = {
        code,
        settings: defaultSettings(gameType || 'word_imposter'),
        players: [player],
        currentRound: 0,
        gameState: null,
        _timer: null,
      };

      if (settings) {
        applyRoomSettings(rooms[code], settings);
      }

      if (rooms[code].settings.deviceMode === 'single') {
        if (Array.isArray(localPlayers)) {
          localPlayers.forEach(lpName => {
            const trimmed = String(lpName || '').trim().substring(0, 20);
            if (!trimmed) return;
            if (rooms[code].players.length >= rooms[code].settings.maxPlayers) return;
            if (rooms[code].players.some(p => p.name.toLowerCase() === trimmed.toLowerCase())) return;
            const usedColors = rooms[code].players.map(p => p.color.name);
            rooms[code].players.push({
              id: `local_${generatePlayerId()}`,
              socketId: null,
              name: trimmed,
              color: pickPlayerColor(usedColors),
              score: 0,
              isHost: false,
              connected: true,
              isBot: false,
              isLocalPlayer: true,
            });
          });
        }
      } else {
        const botCount = Math.min(Number(demoPlayers) || 0, rooms[code].settings.maxPlayers - 1);
        for (let i = 0; i < botCount; i++) {
          createDemoBot(rooms[code]);
        }
      }

      socket.join(code);
      socket.emit('room_created', {
        code,
        playerId,
        player: publicPlayerInfo(player),
        themes: THEMES,
        demoSupported: true,
        singleDeviceSupported: true,
        preferredCodeSupported: true,
      });
      broadcastRoomState(rooms[code]);
    } catch (err) {
      console.error('[create_room] Error:', err.message);
      socket.emit('error', { message: 'Failed to create room' });
    }
  });

  // --- JOIN ROOM ---
  socket.on('join_room', ({ code, name, playerId: existingPlayerId }) => {
    try {
      const room = getRoom(code);
      if (!room) return socket.emit('error', { message: 'Room not found' });

      const canonicalCode = room.code;
      const trimmedName = name?.trim().substring(0, 20) || 'Player';

      // Check if reconnecting (only hijack if disconnected or matching player name)
      const existingPlayer = existingPlayerId
        ? room.players.find(p => p.id === existingPlayerId)
        : null;
      const canReconnect = existingPlayer && (
        !existingPlayer.connected ||
        existingPlayer.socketId === socket.id ||
        existingPlayer.name.toLowerCase() === trimmedName.toLowerCase()
      );
      if (canReconnect) {
        // Reconnect
        existingPlayer.socketId = socket.id;
        existingPlayer.connected = true;
        socket.join(canonicalCode);

        // Send private info if game is running
        let privateData = null;
        if (room.gameState) {
          if (room.gameState.phase === 'pass_cards') {
            const turnId = room.gameState.passOrder?.[room.gameState.passIndex];
            if (turnId) privateData = getPrivateDataForPlayer(room, turnId);
          } else {
            privateData = getPrivateDataForPlayer(room, existingPlayer.id);
          }
        }

        socket.emit('reconnected', {
          playerId: existingPlayer.id,
          player: publicPlayerInfo(existingPlayer),
          roomState: getRoomPublicState(room),
          privateData,
          demoSupported: true,
        });
        broadcastRoomState(room);
        return;
      }

      if (room.settings.deviceMode === 'single') {
        return socket.emit('error', { message: 'This is a single-device pass-and-play room' });
      }

      // Check if game is running (late join only allowed in lobby)
      if (room.gameState && room.gameState.phase !== 'lobby') {
        return socket.emit('error', { message: 'Game already in progress' });
      }
      if (room.players.length >= room.settings.maxPlayers) {
        return socket.emit('error', { message: 'Room is full' });
      }

      // Check name uniqueness
      if (room.players.some(p => p.name.toLowerCase() === trimmedName.toLowerCase())) {
        return socket.emit('error', { message: 'Name already taken in this room' });
      }

      const playerId = generatePlayerId();
      const usedColors = room.players.map(p => p.color.name);
      const color = pickPlayerColor(usedColors);
      const player = {
        id: playerId,
        socketId: socket.id,
        name: trimmedName,
        color,
        score: 0,
        isHost: false,
        connected: true,
      };

      room.players.push(player);
      socket.join(canonicalCode);

      socket.emit('room_joined', {
        code: canonicalCode,
        playerId,
        player: publicPlayerInfo(player),
        themes: THEMES,
        demoSupported: true,
      });

      broadcastRoomState(room);
      io.to(canonicalCode).emit('player_joined', { player: publicPlayerInfo(player) });
    } catch (err) {
      console.error('[join_room] Error:', err.message);
      socket.emit('error', { message: 'Failed to join room' });
    }
  });

  // --- LEAVE ROOM ---
  socket.on('leave_room', ({ code, playerId }) => {
    handlePlayerLeave(socket, code, playerId, true);
  });

  // --- CHANGE SETTINGS ---
  socket.on('change_settings', ({ code, playerId, settings }, ack) => {
    const room = getRoom(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can change settings' });
      return socket.emit('error', { message: 'Only the host can change settings' });
    }
    if (room.gameState && room.gameState.phase !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot change settings during a game' });
      return socket.emit('error', { message: 'Cannot change settings during a game' });
    }

    const res = applyRoomSettings(room, settings);
    if (res?.error) {
      if (typeof ack === 'function') ack({ ok: false, error: res.error });
      return socket.emit('error', { message: res.error });
    }
    broadcastRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, settings: room.settings });
  });

  // --- CHANGE ROOM CODE (Host, lobby only) ---
  socket.on('change_room_code', ({ code, playerId, newCode }, ack) => {
    const oldCode = typeof code === 'string' ? code.trim().toUpperCase() : '';
    const room = getRoom(oldCode);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can change the room code' });
      return socket.emit('error', { message: 'Only the host can change the room code' });
    }
    if (room.gameState && room.gameState.phase !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot change room code during a game' });
      return socket.emit('error', { message: 'Cannot change room code during a game' });
    }

    let nextCode = typeof newCode === 'string' ? newCode.trim().toUpperCase() : '';
    if (nextCode) {
      if (!/^[A-Z0-9]{5}$/.test(nextCode)) {
        if (typeof ack === 'function') ack({ ok: false, error: 'Room code must be 5 letters/numbers' });
        return socket.emit('error', { message: 'Room code must be 5 letters/numbers' });
      }
      if (rooms[nextCode] && nextCode !== oldCode) {
        if (typeof ack === 'function') ack({ ok: false, error: 'That room code is already in use' });
        return socket.emit('error', { message: 'That room code is already in use' });
      }
    } else {
      do { nextCode = generateRoomCode(); } while (nextCode === oldCode || rooms[nextCode]);
    }

    if (nextCode !== oldCode) {
      delete rooms[oldCode];
      room.code = nextCode;
      rooms[nextCode] = room;

      const roomSockets = io.sockets.adapter.rooms.get(oldCode);
      if (roomSockets) {
        for (const sid of Array.from(roomSockets)) {
          const s = io.sockets.sockets.get(sid);
          if (s) {
            s.leave(oldCode);
            s.join(nextCode);
          }
        }
      }
    }

    io.to(nextCode).emit('room_code_changed', { oldCode, newCode: nextCode });
    broadcastRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, code: nextCode });
  });

  // --- ADD / RENAME / REMOVE LOCAL PLAYER (Single-device mode) ---
  socket.on('add_local_player', ({ code, playerId, name }, ack) => {
    const room = getRoom(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can add players' });
      return socket.emit('error', { message: 'Only the host can add players' });
    }
    if (room.gameState && room.gameState.phase !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot add players during a game' });
      return socket.emit('error', { message: 'Cannot add players during a game' });
    }
    if (room.players.length >= room.settings.maxPlayers) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room is full' });
      return socket.emit('error', { message: 'Room is full' });
    }

    let trimmedName = String(name || '').trim().substring(0, 20);
    if (!trimmedName) {
      const existingLower = new Set(room.players.map(p => p.name.toLowerCase()));
      let n = room.players.length + 1;
      while (existingLower.has(`player ${n}`)) n += 1;
      trimmedName = `Player ${n}`;
    }
    if (room.players.some(p => p.name.toLowerCase() === trimmedName.toLowerCase())) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Name already taken in this room' });
      return socket.emit('error', { message: 'Name already taken in this room' });
    }

    const usedColors = room.players.map(p => p.color.name);
    const localPlayer = {
      id: `local_${generatePlayerId()}`,
      socketId: null,
      name: trimmedName,
      color: pickPlayerColor(usedColors),
      score: 0,
      isHost: false,
      connected: true,
      isBot: false,
      isLocalPlayer: true,
    };
    room.players.push(localPlayer);
    broadcastRoomState(room);
    io.to(room.code).emit('player_joined', { player: publicPlayerInfo(localPlayer) });
    if (typeof ack === 'function') ack({ ok: true, player: publicPlayerInfo(localPlayer) });
  });

  socket.on('rename_player', ({ code, playerId, targetId, name }, ack) => {
    const room = getRoom(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    if (room.gameState && room.gameState.phase !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot rename players during a game' });
      return socket.emit('error', { message: 'Cannot rename players during a game' });
    }
    const requester = room.players.find(p => p.id === playerId);
    const target = room.players.find(p => p.id === (targetId || playerId));
    if (!requester || !target) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Player not found' });
      return socket.emit('error', { message: 'Player not found' });
    }
    if (!requester.isHost && requester.id !== target.id) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can rename other players' });
      return socket.emit('error', { message: 'Only the host can rename other players' });
    }

    const trimmedName = String(name || '').trim().substring(0, 20);
    if (!trimmedName) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Name cannot be empty' });
      return socket.emit('error', { message: 'Name cannot be empty' });
    }
    if (room.players.some(p => p.id !== target.id && p.name.toLowerCase() === trimmedName.toLowerCase())) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Name already taken in this room' });
      return socket.emit('error', { message: 'Name already taken in this room' });
    }

    target.name = trimmedName;
    broadcastRoomState(room);
    if (typeof ack === 'function') ack({ ok: true, player: publicPlayerInfo(target) });
  });

  socket.on('remove_local_player', ({ code, playerId, targetId }, ack) => {
    const room = getRoom(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can remove players' });
      return socket.emit('error', { message: 'Only the host can remove players' });
    }
    if (room.gameState && room.gameState.phase !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot remove players during a game' });
      return socket.emit('error', { message: 'Cannot remove players during a game' });
    }

    const target = room.players.find(p => p.id === targetId && !p.isHost && (p.isLocalPlayer || p.isBot));
    if (!target) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Player not found' });
      return;
    }
    room.players = room.players.filter(p => p.id !== targetId);
    broadcastRoomState(room);
    io.to(room.code).emit('player_left', { playerId: targetId, playerName: target.name });
    if (typeof ack === 'function') ack({ ok: true });
  });

  // --- KICK PLAYER (Host) ---
  socket.on('kick_player', ({ code, playerId, targetId }, ack) => {
    const room = getRoom(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    const requester = room.players.find(p => p.id === playerId || p.socketId === socket.id);
    if (!requester?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can kick players' });
      return socket.emit('error', { message: 'Only the host can kick players' });
    }

    const target = room.players.find(p => p.id === targetId);
    if (!target || target.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot kick this player' });
      return;
    }

    room.players = room.players.filter(p => p.id !== targetId);

    if (target.socketId) {
      const targetSocket = io.sockets.sockets.get(target.socketId);
      if (targetSocket) {
        targetSocket.emit('kicked_from_room', {
          code: room.code,
          message: 'You were removed from the room by the host.',
        });
        targetSocket.leave(room.code);
      }
    }

    broadcastRoomState(room);
    io.to(room.code).emit('player_left', {
      playerId: targetId,
      playerName: target.name,
      kicked: true,
    });

    if (room.gameState) {
      if (room.gameState.phase === WordImposter.PHASES.CLUE_SUBMISSION && WordImposter.allCluesSubmitted(room)) {
        clearPhaseTimer(room);
        moveToClueReveal(room);
      } else if (room.gameState.phase === QuestionImposter.PHASES.ANSWER_SUBMISSION && QuestionImposter.allAnswersSubmitted(room)) {
        clearPhaseTimer(room);
        moveToAnswerReveal(room);
      } else if (room.gameState.phase === 'voting') {
        const allVoted = room.settings.gameType === 'word_imposter'
          ? WordImposter.allVotesSubmitted(room)
          : QuestionImposter.allVotesSubmitted(room);
        if (allVoted) {
          clearPhaseTimer(room);
          moveToVoteResults(room);
        }
      }
    }

    if (typeof ack === 'function') ack({ ok: true });
  });

  // --- ADD / REMOVE DEMO PLAYER ---
  socket.on('add_demo_player', ({ code, playerId }, ack) => {
    const room = getRoom(code);
    if (!room) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room not found' });
      return socket.emit('error', { message: 'Room not found' });
    }
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can add demo players' });
      return socket.emit('error', { message: 'Only the host can add demo players' });
    }
    if (room.gameState && room.gameState.phase !== 'lobby') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Cannot add players during a game' });
      return socket.emit('error', { message: 'Cannot add players during a game' });
    }

    const bot = createDemoBot(room);
    if (!bot) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Room is full' });
      return socket.emit('error', { message: 'Room is full' });
    }

    broadcastRoomState(room);
    io.to(room.code).emit('player_joined', { player: publicPlayerInfo(bot) });
    if (typeof ack === 'function') ack({ ok: true, bot: publicPlayerInfo(bot) });
  });

  socket.on('remove_demo_player', ({ code, playerId, targetId }) => {
    const room = getRoom(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) return socket.emit('error', { message: 'Only the host can remove demo players' });
    if (room.gameState && room.gameState.phase !== 'lobby') {
      return socket.emit('error', { message: 'Cannot remove players during a game' });
    }

    const target = room.players.find(p => p.id === targetId && p.isBot);
    if (!target) return;
    room.players = room.players.filter(p => p.id !== targetId);
    broadcastRoomState(room);
    io.to(room.code).emit('player_left', { playerId: targetId });
  });

  // --- START GAME ---
  socket.on('start_game', ({ code, playerId }) => {
    try {
      const room = getRoom(code);
      if (!room) return socket.emit('error', { message: 'Room not found' });
      const player = room.players.find(p => p.id === playerId);
      if (!player?.isHost) return socket.emit('error', { message: 'Only the host can start the game' });
      if (room.players.length < 2) return socket.emit('error', { message: 'Need at least 2 players' });
      if (!room.settings.allowedThemes || room.settings.allowedThemes.length === 0) {
        return socket.emit('error', { message: 'Select at least one theme' });
      }

      room.currentRound = 1;
      startNewRound(room);
    } catch (err) {
      console.error('[start_game] Error:', err.message);
      socket.emit('error', { message: 'Failed to start game' });
    }
  });

  // --- ADVANCE PHASE (Host) ---
  socket.on('advance_phase', ({ code, playerId }) => {
    const room = getRoom(code);
    if (!room) return;
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) return socket.emit('error', { message: 'Only the host can advance the phase' });
    advancePhase(room);
  });

  // --- READY TO VOTE (Live discussion without clue box) ---
  socket.on('ready_to_vote', ({ code, playerId }) => {
    const room = getRoom(code);
    if (!room || !room.gameState || room.gameState.phase !== 'discussion') return;
    if (!room.gameState.readyToVote) room.gameState.readyToVote = {};
    room.gameState.readyToVote[playerId] = true;

    const humans = room.players.filter(p => !p.isBot && !p.isLocalPlayer && p.connected);
    const readyIds = Object.keys(room.gameState.readyToVote);
    const readyCount = humans.filter(h => room.gameState.readyToVote[h.id]).length;

    io.to(code).emit('ready_to_vote_updated', {
      ready: readyCount,
      total: humans.length,
      readyIds,
    });

    if (humans.length > 0 && readyCount >= humans.length) {
      clearPhaseTimer(room);
      if (room.settings.gameType === 'word_imposter') {
        moveToVoting(room, { clues: room.gameState.revealedClues || [] });
      } else {
        moveToVoting(room, {
          answers: room.gameState.revealedAnswers || [],
          mainQuestion: room.gameState.mainQuestion,
          theme: room.gameState.theme,
        });
      }
    }
  });

  // --- SUBMIT CLUE (Word Imposter) ---
  socket.on('submit_clue', ({ code, playerId, clue }) => {
    const room = getRoom(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });

    const result = WordImposter.submitClue(room, playerId, clue);
    if (result.error) return socket.emit('error', { message: result.error });

    const submitted = Object.keys(room.gameState.clues).length;
    io.to(code).emit('clue_submitted', { submitted, total: room.players.length });

    if (WordImposter.allCluesSubmitted(room)) {
      clearPhaseTimer(room);
      moveToClueReveal(room);
    }
  });

  // --- SUBMIT ANSWER (Question Imposter) ---
  socket.on('submit_answer', ({ code, playerId, answer }) => {
    const room = getRoom(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });

    const result = QuestionImposter.submitAnswer(room, playerId, answer);
    if (result.error) return socket.emit('error', { message: result.error });

    const submitted = Object.keys(room.gameState.answers).length;
    io.to(code).emit('answer_submitted', { submitted, total: room.players.length });

    if (QuestionImposter.allAnswersSubmitted(room)) {
      clearPhaseTimer(room);
      moveToAnswerReveal(room);
    }
  });

  // --- PASS & PLAY: NEXT PLAYER (Single-device mode) ---
  socket.on('pass_next_player', ({ code, playerId, clue, answer }, ack) => {
    const room = getRoom(code);
    if (!room || !room.gameState || room.gameState.phase !== 'pass_cards') {
      if (typeof ack === 'function') ack({ ok: false, error: 'Not in pass-and-play turn' });
      return socket.emit('error', { message: 'Not in pass-and-play turn' });
    }
    const requester = room.players.find(p => p.id === playerId);
    if (!requester?.isHost) {
      if (typeof ack === 'function') ack({ ok: false, error: 'Only the device host can advance turns' });
      return socket.emit('error', { message: 'Only the device host can advance turns' });
    }

    const order = room.gameState.passOrder || [];
    const currentId = order[room.gameState.passIndex];
    if (!currentId) return;

    if (room.settings.gameType === 'word_imposter') {
      if (room.settings.clueBoxEnabled !== false) {
        const res = WordImposter.submitClue(room, currentId, String(clue || ''));
        if (res.error) {
          if (typeof ack === 'function') ack({ ok: false, error: res.error });
          return socket.emit('error', { message: res.error });
        }
      }
    } else {
      const res = QuestionImposter.submitAnswer(room, currentId, String(answer || ''));
      if (res.error) {
        if (typeof ack === 'function') ack({ ok: false, error: res.error });
        return socket.emit('error', { message: res.error });
      }
    }

    room.gameState.passIndex += 1;

    if (room.gameState.passIndex < order.length) {
      const nextId = order[room.gameState.passIndex];
      const nextPriv = getPrivateDataForPlayer(room, nextId);
      const passPayload = getPassTurnPayload(room);
      if (requester.socketId && nextPriv) {
        io.to(requester.socketId).emit('private_info', nextPriv);
      }
      io.to(room.code).emit('pass_turn_updated', passPayload);
      broadcastRoomState(room);
      if (typeof ack === 'function') ack({ ok: true, done: false, passState: passPayload });
      return;
    }

    // All players have flipped their cards
    if (requester.socketId) {
      io.to(requester.socketId).emit('private_info', null);
    }

    if (room.settings.gameType === 'word_imposter') {
      if (room.settings.clueBoxEnabled !== false) {
        const cluesWithPlayers = Object.entries(room.gameState.clues).map(([pid, c]) => {
          const pl = room.players.find(p => p.id === pid);
          return {
            playerId: pid,
            playerName: room.settings.showClueNames ? pl?.name : null,
            playerColor: pl?.color,
            clue: c,
          };
        });
        room.gameState.revealedClues = cluesWithPlayers;
        io.to(room.code).emit('clues_revealed', { clues: cluesWithPlayers });
      } else {
        room.gameState.revealedClues = [];
      }
      moveToSingleDeviceDiscussion(room);
    } else {
      moveToAnswerReveal(room);
    }

    if (typeof ack === 'function') ack({ ok: true, done: true });
  });

  // --- SUBMIT VOTE ---
  socket.on('submit_vote', ({ code, playerId, votedFor }) => {
    const room = getRoom(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });

    if (room.settings.deviceMode === 'single') {
      const player = room.players.find(p => p.id === playerId);
      if (!player?.isHost) {
        return socket.emit('error', { message: 'Only the device host can submit the group vote' });
      }
    }

    let result;
    if (room.settings.gameType === 'word_imposter') {
      result = WordImposter.submitVote(room, playerId, votedFor);
    } else {
      result = QuestionImposter.submitVote(room, playerId, votedFor);
    }

    if (result.error) return socket.emit('error', { message: result.error });

    const submitted = Object.keys(room.gameState.votes).length;
    const total = room.settings.deviceMode === 'single' ? 1 : room.players.length;
    io.to(code).emit('vote_submitted', { submitted, total });

    const allVoted = room.settings.gameType === 'word_imposter'
      ? WordImposter.allVotesSubmitted(room)
      : QuestionImposter.allVotesSubmitted(room);

    if (allVoted) {
      clearPhaseTimer(room);
      moveToVoteResults(room);
    }
  });

  // --- SUBMIT IMPOSTER GUESS (Word Imposter) ---
  socket.on('submit_imposter_guess', ({ code, playerId, guess }) => {
    const room = getRoom(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });

    if (room.settings.deviceMode === 'single') {
      const host = room.players.find(p => p.isHost);
      if (!host || host.socketId !== socket.id) {
        return socket.emit('error', { message: 'Only the device host can submit the imposter guess' });
      }
    }

    const result = WordImposter.submitImposterGuess(room, playerId, guess);
    if (result.error) return socket.emit('error', { message: result.error });

    socket.emit('guess_submitted');

    if (WordImposter.allImposterGuessesSubmitted(room)) {
      clearPhaseTimer(room);
      finalizeWordImposterRound(room);
    }
  });

  // --- NEXT ROUND ---
  socket.on('next_round', ({ code, playerId }) => {
    const room = getRoom(code);
    if (!room) return;
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) return socket.emit('error', { message: 'Only the host can proceed' });

    if (room.settings.numRounds === 0 || room.currentRound < room.settings.numRounds) {
      room.currentRound++;
      startNewRound(room);
    } else {
      endGame(room);
    }
  });

  // --- END GAME (Host) ---
  socket.on('end_game', ({ code, playerId }) => {
    const room = getRoom(code);
    if (!room) return;
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) return socket.emit('error', { message: 'Only the host can end the game' });
    clearPhaseTimer(room);
    endGame(room);
  });

  // --- PLAY AGAIN ---
  socket.on('play_again', ({ code, playerId, resetScores }) => {
    const room = getRoom(code);
    if (!room) return;
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) return socket.emit('error', { message: 'Only the host can restart' });

    if (resetScores) {
      room.players.forEach(p => { p.score = 0; });
    }
    room.currentRound = 0;
    room.gameState = null;
    clearPhaseTimer(room);
    broadcastRoomState(room);
    io.to(code).emit('phase_changed', { phase: 'lobby' });
  });

  // --- GENERATE AI QUESTIONS ---
  socket.on('generate_questions', async ({ code, playerId, themes, difficulty, quantity }) => {
    const room = getRoom(code);
    if (!room) return socket.emit('error', { message: 'Room not found' });
    const player = room.players.find(p => p.id === playerId);
    if (!player?.isHost) return socket.emit('error', { message: 'Only the host can generate questions' });

    socket.emit('ai_generating', { status: 'started' });
    const result = await generateQuestions({
      themes: themes || room.settings.allowedThemes,
      difficulty: difficulty || 'medium',
      quantity: Math.min(quantity || 10, 30),
    });

    if (result.success) {
      socket.emit('ai_generating', { status: 'done', count: result.questions.length });
    } else {
      socket.emit('ai_generating', { status: 'failed', reason: result.reason });
    }
  });

  // --- DISCONNECT ---
  socket.on('disconnect', () => {
    // Find which room this socket was in
    for (const code in rooms) {
      const room = rooms[code];
      const player = room.players.find(p => p.socketId === socket.id);
      if (player) {
        player.connected = false;

        // Check if all remote human players disconnected
        const anyConnected = room.players.some(p => !p.isBot && !p.isLocalPlayer && p.connected);
        if (!anyConnected) {
          // Schedule room cleanup after 10 minutes
          setTimeout(() => {
            if (rooms[code] && !rooms[code].players.some(p => !p.isBot && !p.isLocalPlayer && p.connected)) {
              delete rooms[code];
            }
          }, 10 * 60 * 1000);
        }

        // Transfer host if host disconnected
        if (player.isHost) {
          const newHost = room.players.find(p => !p.isBot && !p.isLocalPlayer && p.connected && p.id !== player.id);
          if (newHost) {
            player.isHost = false;
            newHost.isHost = true;
            io.to(code).emit('host_changed', { newHostId: newHost.id });
          }
        }

        broadcastRoomState(room);
        io.to(room.code).emit('player_left', { playerId: player.id, playerName: player.name });

        // If disconnected while still in lobby, remove after a short grace period (tab closed / navigated away)
        if (!room.gameState || room.gameState.phase === 'lobby') {
          const disconnectedId = player.id;
          const roomCode = room.code;
          setTimeout(() => {
            const activeRoom = rooms[roomCode];
            if (!activeRoom) return;
            if (activeRoom.gameState && activeRoom.gameState.phase !== 'lobby') return;
            const target = activeRoom.players.find(p => p.id === disconnectedId);
            if (!target || target.connected) return;

            activeRoom.players = activeRoom.players.filter(p => p.id !== disconnectedId);
            const humansLeft = activeRoom.players.filter(p => !p.isBot && !p.isLocalPlayer);
            if (humansLeft.length === 0) {
              clearPhaseTimer(activeRoom);
              delete rooms[roomCode];
              return;
            }
            if (target.isHost) {
              const nextHost = activeRoom.players.find(p => !p.isBot && !p.isLocalPlayer && p.connected);
              if (nextHost) {
                nextHost.isHost = true;
                io.to(roomCode).emit('host_changed', { newHostId: nextHost.id });
              }
            }
            broadcastRoomState(activeRoom);
          }, 3500);
        }
        break;
      }
    }
  });

  // ==================== HELPER FUNCTIONS ====================

  function getPrivateDataForPlayer(room, playerId) {
    if (!room.gameState) return null;
    const gameType = room.settings.gameType;

    if (gameType === 'word_imposter') {
      const roleData = room.gameState.playerRoles?.[playerId];
      return roleData ? {
        gameType: 'word_imposter',
        role: roleData.role,
        theme: roleData.theme,
        word: roleData.word,
        phase: room.gameState.phase,
      } : null;
    } else {
      const qData = room.gameState.playerQuestions?.[playerId];
      return qData ? {
        gameType: 'question_imposter',
        question: qData.question,
        questionType: qData.type,
        min: qData.min,
        max: qData.max,
        phase: room.gameState.phase,
      } : null;
    }
  }

  function startNewRound(room) {
    clearPhaseTimer(room);
    const isSingleDevice = room.settings.deviceMode === 'single';
    let gameState;

    if (isSingleDevice) {
      gameState = room.settings.gameType === 'word_imposter'
        ? WordImposter.startRound(room)
        : QuestionImposter.startRound(room);
      gameState.phase = 'pass_cards';
      gameState.passIndex = 0;
      gameState.passOrder = room.players.map(p => p.id);
      room.gameState = gameState;

      const passPayload = getPassTurnPayload(room);

      io.to(room.code).emit('game_started', {
        round: room.currentRound,
        totalRounds: room.settings.numRounds,
        gameType: room.settings.gameType,
        deviceMode: 'single',
        phase: 'pass_cards',
        duration: 0,
        phaseEndTime: null,
        passState: passPayload,
        clueBoxEnabled: room.settings.clueBoxEnabled !== false,
      });

      broadcastRoomState(room);

      const host = room.players.find(p => p.isHost);
      const firstId = gameState.passOrder[0];
      if (host?.socketId && firstId) {
        const privateData = getPrivateDataForPlayer(room, firstId);
        if (privateData) {
          io.to(host.socketId).emit('private_info', privateData);
        }
      }
      return;
    }

    if (room.settings.gameType === 'word_imposter') {
      gameState = WordImposter.startRound(room);
      const useClueBox = room.settings.clueBoxEnabled !== false;
      // Merged flow: either Flip Card + Timer + Clue Box, or (if clue box is off) Flip Card + Timer + Live Discussion -> Voting
      gameState.phase = useClueBox ? WordImposter.PHASES.CLUE_SUBMISSION : WordImposter.PHASES.DISCUSSION;
      room.gameState = gameState;

      if (room.settings.discussionTime > 0) {
        startPhaseTimer(room, room.settings.discussionTime, () => {
          if (useClueBox && room.gameState?.phase === WordImposter.PHASES.CLUE_SUBMISSION) {
            room.players.forEach(p => {
              if (room.gameState.clues[p.id] === undefined) {
                room.gameState.clues[p.id] = '(no clue)';
              }
            });
            moveToClueReveal(room);
          } else if (!useClueBox && room.gameState?.phase === WordImposter.PHASES.DISCUSSION) {
            moveToVoting(room, { clues: [] });
          }
        });
      }

      io.to(room.code).emit('game_started', {
        round: room.currentRound,
        totalRounds: room.settings.numRounds,
        gameType: room.settings.gameType,
        phase: gameState.phase,
        duration: room.settings.discussionTime,
        phaseEndTime: gameState.phaseEndTime,
      });

      broadcastRoomState(room);

      room.players.forEach(p => {
        if (p.isBot || !p.socketId) return;
        const privateData = getPrivateDataForPlayer(room, p.id);
        if (privateData) {
          io.to(p.socketId).emit('private_info', privateData);
        }
      });

      if (useClueBox) {
        io.to(room.code).emit('clue_submission_started', {
          players: room.players.map(publicPlayerInfo),
          duration: room.settings.discussionTime,
          phaseEndTime: gameState.phaseEndTime,
        });
        scheduleBotClues(room);
      } else {
        io.to(room.code).emit('discussion_started', {
          duration: room.settings.discussionTime,
          phaseEndTime: gameState.phaseEndTime,
        });
      }
    } else {
      gameState = QuestionImposter.startRound(room);
      // Merged flow: start directly in answer_submission (Flip Card + Answer Box)
      gameState.phase = QuestionImposter.PHASES.ANSWER_SUBMISSION;
      room.gameState = gameState;

      io.to(room.code).emit('game_started', {
        round: room.currentRound,
        totalRounds: room.settings.numRounds,
        gameType: room.settings.gameType,
        phase: gameState.phase,
        duration: 0,
        phaseEndTime: null,
      });

      broadcastRoomState(room);

      room.players.forEach(p => {
        if (p.isBot || !p.socketId) return;
        const privateData = getPrivateDataForPlayer(room, p.id);
        if (privateData) {
          io.to(p.socketId).emit('private_info', privateData);
        }
      });

      io.to(room.code).emit('answer_phase_started', {
        players: room.players.map(publicPlayerInfo),
        duration: room.settings.discussionTime,
      });

      scheduleBotAnswers(room);
    }
  }

  function moveToSingleDeviceDiscussion(room) {
    clearPhaseTimer(room);
    const isWord = room.settings.gameType === 'word_imposter';
    const phase = isWord ? WordImposter.PHASES.DISCUSSION : QuestionImposter.PHASES.DISCUSSION;

    if (!isWord) {
      io.to(room.code).emit('question_revealed', {
        mainQuestion: room.gameState.mainQuestion,
        theme: room.gameState.theme,
      });
    }

    emitPhaseChange(room, phase);

    if (room.settings.discussionTime > 0) {
      startPhaseTimer(room, room.settings.discussionTime, () => {
        if (room.gameState?.phase !== 'discussion') return;
        if (isWord) {
          moveToVoting(room, { clues: room.gameState.revealedClues || [] });
        } else {
          moveToVoting(room, {
            answers: room.gameState.revealedAnswers || [],
            mainQuestion: room.gameState.mainQuestion,
            theme: room.gameState.theme,
          });
        }
      });
    }

    io.to(room.code).emit('discussion_started', {
      duration: room.settings.discussionTime,
      phaseEndTime: room.gameState?.phaseEndTime || null,
      clues: isWord ? (room.gameState.revealedClues || []) : undefined,
      answers: !isWord ? (room.gameState.revealedAnswers || []) : undefined,
      mainQuestion: !isWord ? room.gameState.mainQuestion : undefined,
      theme: room.gameState?.theme,
    });
    broadcastRoomState(room);
  }

  function moveToDiscussion(room) {
    if (room.settings.gameType === 'word_imposter') {
      emitPhaseChange(room, WordImposter.PHASES.DISCUSSION);
      if (room.settings.discussionTime > 0) {
        startPhaseTimer(room, room.settings.discussionTime, () => {
          if (room.gameState?.phase === 'discussion') {
            moveToClueSubmission(room);
          }
        });
      }
      io.to(room.code).emit('discussion_started', {
        duration: room.settings.discussionTime,
        phaseEndTime: room.gameState?.phaseEndTime,
      });
    } else {
      emitPhaseChange(room, QuestionImposter.PHASES.DISCUSSION);
      if (room.settings.discussionTime > 0) {
        startPhaseTimer(room, room.settings.discussionTime, () => {
          if (room.gameState?.phase === 'discussion') {
            moveToVoting(room);
          }
        });
      }
      io.to(room.code).emit('discussion_started', {
        duration: room.settings.discussionTime,
        phaseEndTime: room.gameState?.phaseEndTime,
      });
    }
  }

  function generateBotClue(room, bot) {
    const word = room.gameState.word || '';
    const isImposter = room.gameState.imposterIds.includes(bot.id);
    const normalClues = ['Classic', 'Popular', 'Familiar', 'Iconic', 'Favorite', 'Everyday', 'Memorable', 'Trending'];
    const imposterClues = ['Interesting', 'Depends', 'Sometimes', 'Classic', 'Unique', 'Hard to say', 'Fun'];
    const pool = (isImposter ? imposterClues : normalClues).filter(c => c.toLowerCase() !== word.toLowerCase());
    return pool[Math.floor(Math.random() * pool.length)] || 'Interesting';
  }

  function generateBotAnswer(room, bot) {
    const qData = room.gameState.playerQuestions?.[bot.id];
    const qType = qData?.type || room.gameState.questionType || 'text';
    const min = qData?.min ?? room.gameState.min;
    const max = qData?.max ?? room.gameState.max;

    if (qType === 'number' || qType === 'range' || qType === 'rating' || qType === 'year') {
      const lo = Number.isFinite(min) ? min : 1;
      const hi = Number.isFinite(max) ? max : 10;
      const val = Math.floor(Math.random() * (hi - lo + 1)) + lo;
      return String(val);
    }
    const textAnswers = ['Honestly, pizza', 'Definitely at night', 'About 8', 'Depends on the mood', 'Usually weekends', 'My best friend', 'Coffee first', 'Classic choice'];
    return textAnswers[Math.floor(Math.random() * textAnswers.length)];
  }

  function scheduleBotClues(room) {
    const bots = room.players.filter(p => p.isBot);
    bots.forEach((bot, idx) => {
      setTimeout(() => {
        if (!rooms[room.code] || room.gameState?.phase !== WordImposter.PHASES.CLUE_SUBMISSION) return;
        const clue = generateBotClue(room, bot);
        const res = WordImposter.submitClue(room, bot.id, clue);
        if (res.success) {
          const submitted = Object.keys(room.gameState.clues).length;
          io.to(room.code).emit('clue_submitted', { submitted, total: room.players.length });
          if (WordImposter.allCluesSubmitted(room)) {
            clearPhaseTimer(room);
            moveToClueReveal(room);
          }
        }
      }, 650 + idx * 450);
    });
  }

  function scheduleBotAnswers(room) {
    const bots = room.players.filter(p => p.isBot);
    bots.forEach((bot, idx) => {
      setTimeout(() => {
        if (!rooms[room.code] || room.gameState?.phase !== QuestionImposter.PHASES.ANSWER_SUBMISSION) return;
        const answer = generateBotAnswer(room, bot);
        const res = QuestionImposter.submitAnswer(room, bot.id, answer);
        if (res.success) {
          const submitted = Object.keys(room.gameState.answers).length;
          io.to(room.code).emit('answer_submitted', { submitted, total: room.players.length });
          if (QuestionImposter.allAnswersSubmitted(room)) {
            clearPhaseTimer(room);
            moveToAnswerReveal(room);
          }
        }
      }, 650 + idx * 450);
    });
  }

  function scheduleBotVotes(room) {
    const bots = room.players.filter(p => p.isBot);
    bots.forEach((bot, idx) => {
      setTimeout(() => {
        if (!rooms[room.code] || room.gameState?.phase !== 'voting') return;
        const others = room.players.filter(p => p.id !== bot.id);
        const imposters = room.gameState.imposterIds || [];
        let target;
        if (imposters.length === 0 && Math.random() < 0.7) {
          target = 'no_imposter';
        } else if (imposters.includes(bot.id)) {
          const nonImposters = others.filter(p => !imposters.includes(p.id));
          target = (nonImposters[Math.floor(Math.random() * nonImposters.length)] || others[0])?.id || 'no_imposter';
        } else {
          // 50% chance to suspect an imposter, 50% random player so demo rounds stay lively
          const imposterTargets = others.filter(p => imposters.includes(p.id));
          if (imposterTargets.length && Math.random() < 0.5) {
            target = imposterTargets[Math.floor(Math.random() * imposterTargets.length)].id;
          } else {
            target = (others[Math.floor(Math.random() * others.length)])?.id || 'no_imposter';
          }
        }

        const submitFn = room.settings.gameType === 'word_imposter'
          ? WordImposter.submitVote
          : QuestionImposter.submitVote;
        const res = submitFn(room, bot.id, [target]);
        if (res.success) {
          const submitted = Object.keys(room.gameState.votes).length;
          io.to(room.code).emit('vote_submitted', { submitted, total: room.players.length });
          const allVoted = room.settings.gameType === 'word_imposter'
            ? WordImposter.allVotesSubmitted(room)
            : QuestionImposter.allVotesSubmitted(room);
          if (allVoted) {
            clearPhaseTimer(room);
            moveToVoteResults(room);
          }
        }
      }, 650 + idx * 450);
    });
  }

  function scheduleBotGuesses(room, caughtImposters) {
    caughtImposters.forEach((id, idx) => {
      const bot = room.players.find(p => p.id === id && p.isBot);
      if (!bot) return;
      setTimeout(() => {
        if (!rooms[room.code] || room.gameState?.phase !== WordImposter.PHASES.IMPOSTER_GUESS) return;
        const themeWords = WORD_BANK.filter(w => w.theme === room.gameState.theme);
        const guess = themeWords.length
          ? themeWords[Math.floor(Math.random() * themeWords.length)].word
          : 'Pizza';
        const res = WordImposter.submitImposterGuess(room, bot.id, guess);
        if (res.success && WordImposter.allImposterGuessesSubmitted(room)) {
          clearPhaseTimer(room);
          finalizeWordImposterRound(room);
        }
      }, 1200 + idx * 400);
    });
  }

  function moveToClueSubmission(room) {
    emitPhaseChange(room, WordImposter.PHASES.CLUE_SUBMISSION);
    io.to(room.code).emit('clue_submission_started', {
      players: room.players.map(publicPlayerInfo),
    });
    scheduleBotClues(room);
  }

  function moveToClueReveal(room) {
    // Build clues with player info
    const cluesWithPlayers = Object.entries(room.gameState.clues).map(([pid, clue]) => {
      const player = room.players.find(p => p.id === pid);
      return {
        playerId: pid,
        playerName: room.settings.showClueNames ? player?.name : null,
        playerColor: player?.color,
        clue,
      };
    });
    room.gameState.revealedClues = cluesWithPlayers;

    io.to(room.code).emit('clues_revealed', { clues: cluesWithPlayers });
    // Combined Clue Reveal + Voting screen
    moveToVoting(room, { clues: cluesWithPlayers });
  }

  function moveToAnswerReveal(room) {
    emitPhaseChange(room, QuestionImposter.PHASES.ANSWER_REVEAL);

    const answersWithPlayers = Object.entries(room.gameState.answers).map(([pid, answer]) => {
      const player = room.players.find(p => p.id === pid);
      return {
        playerId: pid,
        playerName: player?.name,
        playerColor: player?.color,
        answer,
      };
    });
    room.gameState.revealedAnswers = answersWithPlayers;

    io.to(room.code).emit('answers_revealed', { answers: answersWithPlayers });
  }

  function moveToQuestionReveal(room) {
    io.to(room.code).emit('question_revealed', {
      mainQuestion: room.gameState.mainQuestion,
      theme: room.gameState.theme,
    });
    // Combined Answers + Real Question + Voting screen
    moveToVoting(room, {
      answers: room.gameState.revealedAnswers || [],
      mainQuestion: room.gameState.mainQuestion,
      theme: room.gameState.theme,
    });
  }

  function moveToVoting(room, extra = {}) {
    clearPhaseTimer(room);
    const phase = room.settings.gameType === 'word_imposter'
      ? WordImposter.PHASES.VOTING
      : QuestionImposter.PHASES.VOTING;

    if (room.gameState) {
      room.gameState.phase = phase;
      room.gameState.phaseStartTime = null;
      room.gameState.phaseEndTime = null;
    }

    if (room.settings.votingTime > 0) {
      startPhaseTimer(room, room.settings.votingTime, () => {
        // Force all non-voted players (or group vote in single device) to "no_imposter"
        if (room.settings.deviceMode === 'single') {
          if (room.gameState.votes['group_vote'] === undefined) {
            room.gameState.votes['group_vote'] = ['no_imposter'];
          }
        } else {
          room.players.forEach(p => {
            if (room.gameState.votes[p.id] === undefined) {
              room.gameState.votes[p.id] = ['no_imposter'];
            }
          });
        }
        moveToVoteResults(room);
      });
    }

    emitPhaseChange(room, phase);

    io.to(room.code).emit('voting_started', {
      players: room.players.map(publicPlayerInfo),
      multiVote: room.settings.deviceMode === 'single' ? false : room.settings.multiVote,
      deviceMode: room.settings.deviceMode,
      duration: room.settings.votingTime,
      phaseEndTime: room.gameState?.phaseEndTime || null,
      ...extra,
    });

    if (room.settings.deviceMode !== 'single') {
      scheduleBotVotes(room);
    }
  }

  function buildVoteReveal(room) {
    return Object.entries(room.gameState.votes).map(([pid, votes]) => {
      if (pid === 'group_vote') {
        return {
          playerId: 'group_vote',
          playerName: 'Group Vote',
          playerColor: { hex: '#7057e8' },
          votes,
          isGroupVote: true,
        };
      }
      const player = room.players.find(p => p.id === pid);
      return {
        playerId: pid,
        playerName: player?.name,
        playerColor: player?.color,
        votes,
      };
    });
  }

  function moveToVoteResults(room) {
    const phase = room.settings.gameType === 'word_imposter'
      ? WordImposter.PHASES.VOTE_RESULTS
      : QuestionImposter.PHASES.VOTE_RESULTS;
    emitPhaseChange(room, phase);

    let result;
    if (room.settings.gameType === 'word_imposter') {
      result = WordImposter.calculateRoundResult(room);
      room.gameState.roundResult = result;
      room.gameState.caughtImposters = result.caughtImposters;

      const voteReveal = buildVoteReveal(room);

      io.to(room.code).emit('vote_results', {
        votes: voteReveal,
        voteCounts: result.voteCounts,
        noImposterVotes: result.noImposterVotes,
        votedOut: result.votedOut,
        deviceMode: room.settings.deviceMode,
      });

      // Check if any imposters were caught — move to imposter guess phase if allowed
      if (result.caughtImposters.length > 0 && room.settings.allowImposterGuess !== false) {
        setTimeout(() => {
          if (rooms[room.code]) moveToImposterGuess(room, result);
        }, 3000);
      } else {
        setTimeout(() => {
          if (rooms[room.code]) finalizeWordImposterRound(room);
        }, 3000);
      }
    } else {
      result = QuestionImposter.calculateRoundResult(room);
      room.gameState.roundResult = result;

      const voteReveal = buildVoteReveal(room);

      io.to(room.code).emit('vote_results', {
        votes: voteReveal,
        voteCounts: result.voteCounts,
        noImposterVotes: result.noImposterVotes,
        votedOut: result.votedOut,
        deviceMode: room.settings.deviceMode,
      });

      setTimeout(() => {
        if (rooms[room.code]) finalizeQuestionImposterRound(room, result);
      }, 3000);
    }
  }

  function moveToImposterGuess(room, result) {
    emitPhaseChange(room, WordImposter.PHASES.IMPOSTER_GUESS);
    room.gameState.imposterGuesses = {};

    if (room.settings.deviceMode === 'single') {
      const host = room.players.find(p => p.isHost);
      const firstCaughtId = result.caughtImposters[0];
      const caughtPlayer = room.players.find(p => p.id === firstCaughtId);
      if (host?.socketId && caughtPlayer) {
        io.to(host.socketId).emit('imposter_caught', {
          message: `${caughtPlayer.name} was caught! Guess the secret word for a chance to win.`,
          theme: room.gameState.theme,
          yourClue: room.gameState.clues?.[firstCaughtId] || null,
          clues: room.gameState.revealedClues || [],
          caughtImposter: publicPlayerInfo(caughtPlayer),
        });
      }
    } else {
      // Tell each caught imposter they were caught (include their category hint & submitted clue)
      result.caughtImposters.forEach(id => {
        const imposter = room.players.find(p => p.id === id);
        if (imposter && !imposter.isBot && imposter.socketId) {
          io.to(imposter.socketId).emit('imposter_caught', {
            message: 'You were caught! Guess the secret word for a chance to win.',
            theme: room.gameState.theme,
            yourClue: room.gameState.clues?.[id] || null,
            clues: room.gameState.revealedClues || [],
          });
        }
      });
    }

    io.to(room.code).emit('imposter_guess_started', {
      theme: room.gameState.theme,
      clues: room.gameState.revealedClues || [],
      deviceMode: room.settings.deviceMode,
      caughtImposters: result.caughtImposters.map(id => {
        const p = room.players.find(pl => pl.id === id);
        return { id, name: p?.name, color: p?.color };
      }),
    });

    if (room.settings.deviceMode !== 'single') {
      scheduleBotGuesses(room, result.caughtImposters);
    }
  }

  function finalizeWordImposterRound(room) {
    const result = WordImposter.calculateRoundResult(room);
    room.gameState.roundResult = result;

    // Apply scores
    applyScoreChanges(room, result.scoreChanges);

    emitPhaseChange(room, WordImposter.PHASES.ROUND_RESULTS);

    io.to(room.code).emit('round_results', {
      word: result.word,
      imposterIds: result.imposterIds,
      imposterNames: result.imposterIds.map(id => room.players.find(p => p.id === id)?.name),
      normalWin: result.normalWin,
      imposterWin: result.imposterWin,
      imposterWonByGuess: result.imposterWonByGuess,
      caughtImposters: result.caughtImposters,
      imposterGuesses: room.gameState.imposterGuesses,
      allowImposterGuess: room.settings.allowImposterGuess !== false,
      scoreChanges: result.scoreChanges,
      scores: room.players.map(p => ({ id: p.id, name: p.name, color: p.color, score: p.score })),
      isLastRound: room.settings.numRounds > 0 && room.currentRound >= room.settings.numRounds,
    });

    broadcastRoomState(room);
  }

  function finalizeQuestionImposterRound(room, result) {
    applyScoreChanges(room, result.scoreChanges);
    emitPhaseChange(room, QuestionImposter.PHASES.ROUND_RESULTS);

    io.to(room.code).emit('round_results', {
      imposterIds: result.imposterIds,
      imposterNames: result.imposterIds.map(id => room.players.find(p => p.id === id)?.name),
      mainQuestion: result.mainQuestion,
      imposterQuestion: result.imposterQuestion,
      normalWin: result.normalWin,
      imposterWin: result.imposterWin,
      caughtImposters: result.caughtImposters,
      scoreChanges: result.scoreChanges,
      scores: room.players.map(p => ({ id: p.id, name: p.name, color: p.color, score: p.score })),
      isLastRound: room.settings.numRounds > 0 && room.currentRound >= room.settings.numRounds,
    });

    broadcastRoomState(room);
  }

  function advancePhase(room) {
    const phase = room.gameState?.phase;
    const gameType = room.settings.gameType;

    if (gameType === 'word_imposter') {
      if (phase === WordImposter.PHASES.PRIVATE_INFO) {
        moveToDiscussion(room);
      } else if (phase === WordImposter.PHASES.DISCUSSION) {
        clearPhaseTimer(room);
        if (room.settings.deviceMode === 'single') {
          moveToVoting(room, { clues: room.gameState.revealedClues || [] });
        } else if (room.settings.clueBoxEnabled === false) {
          moveToVoting(room, { clues: [] });
        } else {
          moveToClueSubmission(room);
        }
      } else if (phase === WordImposter.PHASES.CLUE_SUBMISSION) {
        clearPhaseTimer(room);
        room.players.forEach(p => {
          if (room.gameState.clues[p.id] === undefined) {
            room.gameState.clues[p.id] = '(no clue)';
          }
        });
        moveToClueReveal(room);
      } else if (phase === WordImposter.PHASES.CLUE_REVEAL) {
        moveToVoting(room, { clues: room.gameState.revealedClues || [] });
      } else if (phase === WordImposter.PHASES.ROUND_RESULTS) {
        if (room.settings.numRounds === 0 || room.currentRound < room.settings.numRounds) {
          room.currentRound++;
          startNewRound(room);
        } else {
          endGame(room);
        }
      }
    } else {
      if (phase === QuestionImposter.PHASES.PRIVATE_QUESTION) {
        emitPhaseChange(room, QuestionImposter.PHASES.ANSWER_SUBMISSION);
        io.to(room.code).emit('answer_phase_started', {
          players: room.players.map(publicPlayerInfo),
          duration: room.settings.discussionTime,
        });
        scheduleBotAnswers(room);
      } else if (phase === QuestionImposter.PHASES.ANSWER_REVEAL) {
        if (room.settings.deviceMode === 'single') {
          moveToSingleDeviceDiscussion(room);
        } else {
          moveToQuestionReveal(room);
        }
      } else if (phase === QuestionImposter.PHASES.QUESTION_REVEAL) {
        moveToVoting(room, {
          answers: room.gameState.revealedAnswers || [],
          mainQuestion: room.gameState.mainQuestion,
          theme: room.gameState.theme,
        });
      } else if (phase === QuestionImposter.PHASES.DISCUSSION) {
        clearPhaseTimer(room);
        moveToVoting(room, {
          answers: room.gameState.revealedAnswers || [],
          mainQuestion: room.gameState.mainQuestion,
          theme: room.gameState.theme,
        });
      } else if (phase === QuestionImposter.PHASES.ROUND_RESULTS) {
        if (room.settings.numRounds === 0 || room.currentRound < room.settings.numRounds) {
          room.currentRound++;
          startNewRound(room);
        } else {
          endGame(room);
        }
      }
    }
  }

  function endGame(room) {
    emitPhaseChange(room, 'game_over');
    const sortedPlayers = [...room.players].sort((a, b) => b.score - a.score);
    io.to(room.code).emit('game_over', {
      scores: sortedPlayers.map(p => ({ id: p.id, name: p.name, color: p.color, score: p.score })),
      winner: sortedPlayers[0],
    });
  }

  function handlePlayerLeave(socket, code, playerId, explicit) {
    let room = getRoom(code);
    if (!room) {
      room = Object.values(rooms).find(r =>
        r.players.some(p => (playerId && p.id === playerId) || p.socketId === socket.id)
      ) || null;
    }
    if (!room) return;
    const player = room.players.find(p => p.id === playerId || p.socketId === socket.id);
    if (!player) return;

    const canonicalCode = room.code;
    const leavingId = player.id;

    if (explicit) {
      room.players = room.players.filter(p => p.id !== leavingId);
    } else {
      player.connected = false;
    }

    socket.leave(canonicalCode);

    const humansLeft = room.players.filter(p => !p.isBot && !p.isLocalPlayer);
    if (humansLeft.length === 0) {
      clearPhaseTimer(room);
      delete rooms[canonicalCode];
      return;
    }

    if (player.isHost) {
      const newHost = room.players.find(p => !p.isBot && !p.isLocalPlayer && p.connected);
      if (newHost) {
        if (explicit) player.isHost = false;
        newHost.isHost = true;
        io.to(canonicalCode).emit('host_changed', { newHostId: newHost.id });
      }
    }

    broadcastRoomState(room);
    io.to(canonicalCode).emit('player_left', { playerId: leavingId, playerName: player.name });

    // If a player explicitly left mid-phase, avoid stalling remaining players
    if (explicit && room.gameState) {
      if (room.gameState.phase === WordImposter.PHASES.CLUE_SUBMISSION && WordImposter.allCluesSubmitted(room)) {
        clearPhaseTimer(room);
        moveToClueReveal(room);
      } else if (room.gameState.phase === QuestionImposter.PHASES.ANSWER_SUBMISSION && QuestionImposter.allAnswersSubmitted(room)) {
        clearPhaseTimer(room);
        moveToAnswerReveal(room);
      } else if (room.gameState.phase === 'voting') {
        const allVoted = room.settings.gameType === 'word_imposter'
          ? WordImposter.allVotesSubmitted(room)
          : QuestionImposter.allVotesSubmitted(room);
        if (allVoted) {
          clearPhaseTimer(room);
          moveToVoteResults(room);
        }
      }
    }
  }
});

// REST endpoint to check server health
app.get('/health', (req, res) => {
  res.json({ status: 'ok', rooms: Object.keys(rooms).length });
});

// Get themes
app.get('/themes', (req, res) => {
  res.json({ themes: THEMES });
});

// Serve built frontend in single-server production mode (if frontend/dist exists)
const frontendDistPath = path.resolve(__dirname, '../../frontend/dist');
const frontendIndexPath = path.join(frontendDistPath, 'index.html');
if (fs.existsSync(frontendIndexPath)) {
  app.use(express.static(frontendDistPath));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/socket.io')) {
      return next();
    }
    return res.sendFile(frontendIndexPath);
  });
}

const PORT = process.env.PORT || 3001;
httpServer.listen(PORT, () => {
  console.log(`[Server] Running on http://localhost:${PORT}`);
});
