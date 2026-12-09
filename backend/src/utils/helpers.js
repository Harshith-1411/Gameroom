// Room and player management utilities
const PLAYER_COLORS = [
  { name: 'Blue', hex: '#3B82F6', emoji: '🔵' },
  { name: 'Purple', hex: '#8B5CF6', emoji: '🟣' },
  { name: 'Green', hex: '#10B981', emoji: '🟢' },
  { name: 'Orange', hex: '#F59E0B', emoji: '🟠' },
  { name: 'Pink', hex: '#EC4899', emoji: '🩷' },
  { name: 'Cyan', hex: '#06B6D4', emoji: '🩵' },
  { name: 'Red', hex: '#EF4444', emoji: '🔴' },
  { name: 'Yellow', hex: '#EAB308', emoji: '🟡' },
  { name: 'Teal', hex: '#14B8A6', emoji: '🫐' },
  { name: 'Indigo', hex: '#6366F1', emoji: '🟤' },
];

// Characters for room code generation (no ambiguous chars)
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode() {
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return code;
}

function generatePlayerId() {
  return Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
}

function pickPlayerColor(usedColors) {
  const available = PLAYER_COLORS.filter(c => !usedColors.includes(c.name));
  if (available.length === 0) return PLAYER_COLORS[Math.floor(Math.random() * PLAYER_COLORS.length)];
  return available[Math.floor(Math.random() * available.length)];
}

// Shuffle array (Fisher-Yates)
function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Pick n random items from array
function pickRandom(arr, n = 1) {
  const shuffled = shuffle(arr);
  return shuffled.slice(0, n);
}

// Safe player info (strip secret fields)
function publicPlayerInfo(player) {
  return {
    id: player.id,
    name: player.name,
    color: player.color,
    score: player.score,
    isHost: player.isHost,
    connected: player.connected,
    isBot: Boolean(player.isBot),
    isLocalPlayer: Boolean(player.isLocalPlayer),
  };
}

module.exports = { generateRoomCode, generatePlayerId, pickPlayerColor, shuffle, pickRandom, publicPlayerInfo, PLAYER_COLORS };
