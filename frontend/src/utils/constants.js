// Shared theme/constants for frontend
export const THEMES = [
  { id: 'food', label: 'Food', emoji: '🍕' },
  { id: 'movies', label: 'Movies', emoji: '🎬' },
  { id: 'sports', label: 'Sports', emoji: '⚽' },
  { id: 'everyday', label: 'Everyday Life', emoji: '🏠' },
  { id: 'history', label: 'History', emoji: '📜' },
  { id: 'science', label: 'Science', emoji: '🔬' },
  { id: 'technology', label: 'Technology', emoji: '💻' },
  { id: 'geography', label: 'Geography', emoji: '🌍' },
  { id: 'animals', label: 'Animals', emoji: '🐘' },
  { id: 'gaming', label: 'Gaming', emoji: '🎮' },
  { id: 'school', label: 'School', emoji: '📚' },
  { id: 'college', label: 'College', emoji: '🎓' },
  { id: 'internet', label: 'Internet / Memes', emoji: '🌐' },
  { id: 'relationships', label: 'Relationships', emoji: '❤️' },
  { id: 'travel', label: 'Travel', emoji: '✈️' },
  { id: 'weird', label: 'Weird / Random', emoji: '🌀' },
];

export const GAME_TYPES = {
  WORD_IMPOSTER: 'word_imposter',
  QUESTION_IMPOSTER: 'question_imposter',
};

const DEVICE_ROOM_CODE_KEY = 'plotTwistDeviceRoomCode';
const JOIN_CODE_KEY = 'plotTwistJoinRoomCode';
const RECENT_JOIN_CODES_KEY = 'plotTwistRecentJoinCodes';
const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const ONE_DAY_MS = 24 * 60 * 60 * 1000;
export const DEVICE_CODE_TTL_MS = 3 * 24 * 60 * 60 * 1000; // 3 days

export function setWithTTL(key, value, ttlMs = ONE_DAY_MS) {
  try {
    localStorage.setItem(key, JSON.stringify({
      value,
      expiresAt: Date.now() + ttlMs,
    }));
  } catch {
    // Ignore storage errors
  }
}

export function getWithTTL(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.expiresAt !== 'number' || !('value' in parsed)) {
      localStorage.removeItem(key);
      return null;
    }
    if (Date.now() > parsed.expiresAt) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed.value;
  } catch {
    try {
      localStorage.removeItem(key);
    } catch {
      // Ignore storage errors
    }
    return null;
  }
}

export function removeStoredItem(key) {
  try {
    localStorage.removeItem(key);
  } catch {
    // Ignore storage errors
  }
}

export function cleanupExpiredStorage() {
  try {
    [
      DEVICE_ROOM_CODE_KEY,
      JOIN_CODE_KEY,
      RECENT_JOIN_CODES_KEY,
      'plotTwistCreatePrefs',
      'roomCode',
      'playerId',
    ].forEach(k => {
      getWithTTL(k);
    });
  } catch {
    // Ignore storage errors
  }
}

export function getSavedJoinCode() {
  const saved = getWithTTL(JOIN_CODE_KEY);
  return typeof saved === 'string' && /^[A-Z0-9]{5}$/.test(saved) ? saved : '';
}

export function getRecentJoinCodes() {
  const saved = getWithTTL(RECENT_JOIN_CODES_KEY);
  return Array.isArray(saved)
    ? saved.filter(c => typeof c === 'string' && /^[A-Z0-9]{5}$/.test(c))
    : [];
}

export function saveJoinCode(code, ttlMs = ONE_DAY_MS) {
  const clean = String(code || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5);
  if (!/^[A-Z0-9]{5}$/.test(clean)) return [];
  setWithTTL(JOIN_CODE_KEY, clean, ttlMs);
  const prev = getRecentJoinCodes().filter(c => c !== clean);
  const next = [clean, ...prev].slice(0, 5);
  setWithTTL(RECENT_JOIN_CODES_KEY, next, ttlMs);
  return next;
}

export function clearRecentJoinCodes() {
  removeStoredItem(JOIN_CODE_KEY);
  removeStoredItem(RECENT_JOIN_CODES_KEY);
}

export function getSavedPlayerName() {
  try {
    return localStorage.getItem('playerName') || '';
  } catch {
    return '';
  }
}

export function setSavedPlayerName(name) {
  try {
    const trimmed = String(name || '').trim().slice(0, 20);
    if (trimmed) {
      localStorage.setItem('playerName', trimmed);
    }
  } catch {
    // Ignore storage errors
  }
}

export function generateRandomRoomCode() {
  let out = '';
  for (let i = 0; i < 5; i++) {
    out += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
  }
  return out;
}

export function getDeviceRoomCode() {
  const saved = getWithTTL(DEVICE_ROOM_CODE_KEY);
  if (typeof saved === 'string' && /^[A-Z0-9]{5}$/.test(saved)) {
    return saved;
  }
  const fresh = generateRandomRoomCode();
  setWithTTL(DEVICE_ROOM_CODE_KEY, fresh, DEVICE_CODE_TTL_MS);
  return fresh;
}

export function setDeviceRoomCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (/^[A-Z0-9]{5}$/.test(clean)) {
    setWithTTL(DEVICE_ROOM_CODE_KEY, clean, DEVICE_CODE_TTL_MS);
    return clean;
  }
  return null;
}

export function regenerateDeviceRoomCode(excludeCode = '') {
  const prev = String(excludeCode || '').trim().toUpperCase();
  let next = generateRandomRoomCode();
  while (next === prev) {
    next = generateRandomRoomCode();
  }
  setDeviceRoomCode(next);
  return next;
}

export function resolveMultiVote(settings) {
  if (settings?.deviceMode === 'single') return false;
  const imp = settings?.numImposters;
  return imp === 'random' || Number(imp) > 1;
}
