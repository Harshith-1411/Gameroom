import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import socket from '../socket/socket';
import {
  THEMES,
  ONE_DAY_MS,
  getDeviceRoomCode,
  setDeviceRoomCode,
  regenerateDeviceRoomCode,
  resolveMultiVote,
  getWithTTL,
  setWithTTL,
  getSavedPlayerName,
  setSavedPlayerName,
} from '../utils/constants';
import { PageTop } from '../components/AppShell';

const PREFS_KEY = 'plotTwistCreatePrefs';

function loadSavedPrefs() {
  const saved = getWithTTL(PREFS_KEY);
  return saved && typeof saved === 'object' ? saved : {};
}

export default function CreateRoom({
  setMyName,
  myPlayerId,
  addToast,
  isConnected,
  startLocalDemo,
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const gameParam = params.get('game');
  const modeParam = params.get('mode');
  const hasPreselectedGame = gameParam === 'word_imposter' || gameParam === 'question_imposter';

  const [saved] = useState(() => loadSavedPrefs());

  const initialGame = hasPreselectedGame
    ? gameParam
    : (saved.gameType === 'question_imposter' ? 'question_imposter' : 'word_imposter');

  const initialMode = (modeParam === 'single' || modeParam === 'multi')
    ? modeParam
    : (saved.deviceMode === 'single' ? 'single' : 'multi');

  const [gameType, setGameType] = useState(initialGame);
  const [deviceMode, setDeviceMode] = useState(initialMode);
  const [name, setName] = useState(() => getSavedPlayerName());
  const [numRounds, setNumRounds] = useState(() =>
    saved.numRounds !== undefined ? Number(saved.numRounds) : 5
  );
  const [numImposters, setNumImposters] = useState(() =>
    saved.numImposters !== undefined ? String(saved.numImposters) : '1'
  );
  const [discussionTime, setDiscussionTime] = useState(() =>
    saved.discussionTime !== undefined ? Number(saved.discussionTime) : 90
  );
  const [votingTime, setVotingTime] = useState(() =>
    saved.votingTime !== undefined ? Number(saved.votingTime) : 60
  );
  const [deviceRoomCode, setDeviceCodeState] = useState(() => getDeviceRoomCode());
  const [clueBoxEnabled, setClueBoxEnabled] = useState(() =>
    initialMode === 'single'
      ? false
      : (saved.clueBoxEnabled !== undefined ? Boolean(saved.clueBoxEnabled) : true)
  );
  const [allowImposterGuess, setAllowImposterGuess] = useState(() =>
    saved.allowImposterGuess !== undefined ? Boolean(saved.allowImposterGuess) : true
  );
  const [selectedThemes, setSelectedThemes] = useState(() =>
    Array.isArray(saved.selectedThemes) && saved.selectedThemes.length > 0
      ? saved.selectedThemes
      : ['food', 'movies', 'everyday', 'technology']
  );
  const [loading, setLoading] = useState(false);

  function handleSelectDeviceMode(nextMode) {
    setDeviceMode(nextMode);
    if (nextMode === 'single') {
      setClueBoxEnabled(false);
    }
  }

  function handleChangeDeviceCode() {
    const next = regenerateDeviceRoomCode(deviceRoomCode);
    setDeviceCodeState(next);
  }

  // Remember chosen room settings across Create Room visits (1-day TTL)
  useEffect(() => {
    setWithTTL(
      PREFS_KEY,
      {
        gameType,
        deviceMode,
        numRounds,
        numImposters,
        discussionTime,
        votingTime,
        clueBoxEnabled,
        allowImposterGuess,
        selectedThemes,
      },
      ONE_DAY_MS
    );
  }, [
    gameType,
    deviceMode,
    numRounds,
    numImposters,
    discussionTime,
    votingTime,
    clueBoxEnabled,
    allowImposterGuess,
    selectedThemes,
  ]);

  function toggleTheme(id) {
    setSelectedThemes(prev =>
      prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]
    );
  }

  function handleCreate() {
    const isSingle = deviceMode === 'single';
    const trimmedName = isSingle ? 'Player 1' : (name || '').trim();
    if (!isSingle && !trimmedName) {
      addToast('Enter your player name first.', 'error');
      return;
    }
    if (selectedThemes.length === 0) {
      addToast('Choose at least one theme to continue.', 'error');
      return;
    }

    setMyName(trimmedName);
    if (!isSingle) setSavedPlayerName(trimmedName);
    sessionStorage.setItem('playerName', trimmedName);

    const parsedImposters = numImposters === 'random' ? 'random' : Number(numImposters);
    const settings = {
      gameType,
      deviceMode,
      numRounds: Number(numRounds),
      numImposters: parsedImposters,
      discussionTime: Number(discussionTime),
      votingTime: Number(votingTime),
      multiVote: resolveMultiVote({ deviceMode, numImposters: parsedImposters }),
      clueBoxEnabled,
      allowImposterGuess,
      allowedThemes: selectedThemes,
    };

    if (!isConnected) {
      if (!isSingle) {
        addToast('Server is offline — start the backend server for multi-device rooms, or switch to Single device.', 'error', 3400);
        return;
      }
      const code = startLocalDemo({
        hostName: trimmedName,
        gameType,
        settings,
        botCount: 0,
        preferredCode: deviceRoomCode,
      });
      setDeviceRoomCode(code);
      addToast('Single-device room ready — add your players!', 'info', 2500);
      navigate(`/room/${code}`);
      return;
    }

    setLoading(true);
    let settled = false;
    const cleanup = () => {
      socket.off('room_created', onCreated);
      socket.off('error', onErr);
    };
    const onCreated = ({ code, playerId, singleDeviceSupported, preferredCodeSupported }) => {
      if (settled) return;
      settled = true;
      cleanup();
      setLoading(false);
      if (preferredCodeSupported) {
        setDeviceRoomCode(code);
      } else if (!isSingle && code !== deviceRoomCode) {
        addToast('Restart the backend server to keep your device room code.', 'info', 3500);
      }
      if (isSingle && !singleDeviceSupported) {
        socket.emit('leave_room', { code, playerId });
        const localCode = startLocalDemo({
          hostName: trimmedName,
          gameType,
          settings,
          botCount: 0,
          preferredCode: deviceRoomCode,
        });
        navigate(`/room/${localCode}`);
        return;
      }
      navigate(`/room/${code}`);
    };
    const onErr = () => {
      if (settled) return;
      settled = true;
      cleanup();
      setLoading(false);
    };

    socket.on('room_created', onCreated);
    socket.on('error', onErr);

    socket.emit('create_room', {
      name: trimmedName,
      gameType,
      playerId: myPlayerId || null,
      settings,
      preferredCode: deviceRoomCode,
      demoPlayers: 0,
    });
  }

  const gameLabel = gameType === 'question_imposter' ? 'QUESTION IMPOSTER' : 'WORD IMPOSTER';

  return (
    <div className="page-wrap">
      <PageTop label="Home" onBack={() => navigate('/')} />

      <div className="center">
        <div className="eyebrow">
          SET THE SCENE{hasPreselectedGame ? ` · ${gameLabel}` : ''}
        </div>
        <h2>Make it a game night.</h2>
        <p className="lead">A few quick settings, then invite your favourite suspects.</p>
      </div>

      <div className="panel" style={{ marginTop: 26 }}>
        <div className="form-grid">
          {!hasPreselectedGame && (
            <div className="field full">
              <label>Choose your game</label>
              <div className="segmented">
                <button
                  type="button"
                  className={gameType === 'word_imposter' ? 'active' : ''}
                  onClick={() => setGameType('word_imposter')}
                >
                  🗝️ Word Imposter
                </button>
                <button
                  type="button"
                  className={gameType === 'question_imposter' ? 'active' : ''}
                  onClick={() => setGameType('question_imposter')}
                >
                  💬 Question Imposter
                </button>
              </div>
            </div>
          )}

          <div className="field full">
            <label>Play mode</label>
            <div className="segmented">
              <button
                type="button"
                className={deviceMode === 'multi' ? 'active' : ''}
                onClick={() => handleSelectDeviceMode('multi')}
              >
                🌐 Multi-device (everyone&apos;s phone)
              </button>
              <button
                type="button"
                className={deviceMode === 'single' ? 'active' : ''}
                onClick={() => handleSelectDeviceMode('single')}
              >
                📱 Single device (pass &amp; play)
              </button>
            </div>
          </div>

          {deviceMode !== 'single' && (
            <div className="field">
              <label htmlFor="hostName">Your player name</label>
              <div className="input-wrap">
                <input
                  id="hostName"
                  maxLength={20}
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="e.g. Akshay"
                  onKeyDown={e => e.key === 'Enter' && handleCreate()}
                  autoFocus={!name}
                />
                {name && (
                  <button
                    type="button"
                    className="input-clear-btn"
                    onClick={() => setName('')}
                    aria-label="Clear player name"
                    title="Clear"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          )}

          <div className="field">
            <label htmlFor="rounds">Number of rounds</label>
            <select
              id="rounds"
              value={numRounds}
              onChange={e => setNumRounds(Number(e.target.value))}
            >
              <option value={0}>No limit</option>
              <option value={3}>3 rounds</option>
              <option value={5}>5 rounds</option>
              <option value={7}>7 rounds</option>
              <option value={10}>10 rounds</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="imposters">Imposters</label>
            <select
              id="imposters"
              value={numImposters}
              onChange={e => setNumImposters(e.target.value)}
            >
              <option value="0">Zero imposters</option>
              <option value="1">1 imposter</option>
              <option value="2">2 imposters</option>
              <option value="3">3 imposters</option>
              <option value="random">Random</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="discussion">Discussion timer</label>
            <select
              id="discussion"
              value={discussionTime}
              onChange={e => setDiscussionTime(Number(e.target.value))}
            >
              <option value={0}>No limit</option>
              <option value={60}>1 minute</option>
              <option value={90}>1 min 30 sec</option>
              <option value={120}>2 minutes</option>
              <option value={180}>3 minutes</option>
            </select>
          </div>

          <div className="field">
            <label htmlFor="votingTime">Voting timer</label>
            <select
              id="votingTime"
              value={votingTime}
              onChange={e => setVotingTime(Number(e.target.value))}
            >
              <option value={0}>No limit</option>
              <option value={30}>30 seconds</option>
              <option value={60}>1 minute</option>
              <option value={90}>1 min 30 sec</option>
              <option value={120}>2 minutes</option>
            </select>
          </div>

          {deviceMode !== 'single' && (
            <div className="field full">
              <label>Your device room code</label>
              <div className="device-code-bar">
                <span className="device-code-val">{deviceRoomCode}</span>
                <span className="muted" style={{ fontSize: 12 }}>
                  Saved on this device for 3 days
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-small"
                  onClick={handleChangeDeviceCode}
                  title="Generate a new room code for this device"
                >
                  ↻ Change code
                </button>
              </div>
            </div>
          )}

          {gameType === 'word_imposter' && (
            <>
              <div className="field full">
                <label>Discussion clue box</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={clueBoxEnabled ? 'active' : ''}
                    onClick={() => setClueBoxEnabled(true)}
                  >
                    On — type clues on phone
                  </button>
                  <button
                    type="button"
                    className={!clueBoxEnabled ? 'active' : ''}
                    onClick={() => setClueBoxEnabled(false)}
                  >
                    Off — talk live (no clue box)
                  </button>
                </div>
              </div>

              <div className="field full">
                <label>Caught imposter word guess</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={allowImposterGuess ? 'active' : ''}
                    onClick={() => setAllowImposterGuess(true)}
                  >
                    On — caught imposter gets 1 final guess
                  </button>
                  <button
                    type="button"
                    className={!allowImposterGuess ? 'active' : ''}
                    onClick={() => setAllowImposterGuess(false)}
                  >
                    Off — caught imposter loses immediately
                  </button>
                </div>
              </div>
            </>
          )}

          <div className="field full">
            <label>
              Choose your themes <span className="muted">(at least one)</span>
            </label>
            <div className="theme-grid">
              {THEMES.map(theme => {
                const active = selectedThemes.includes(theme.id);
                return (
                  <button
                    key={theme.id}
                    type="button"
                    className={`theme-chip ${active ? 'active' : ''}`}
                    onClick={() => toggleTheme(theme.id)}
                    aria-pressed={active}
                  >
                    {active ? '✓ ' : ''}{theme.label}
                  </button>
                );
              })}
            </div>
            <div className="theme-tools">
              <button
                type="button"
                className="text-action"
                onClick={() => setSelectedThemes([])}
              >
                CLEAR ALL
              </button>
              <button
                type="button"
                className="text-action"
                onClick={() => setSelectedThemes(THEMES.map(t => t.id))}
              >
                SELECT ALL
              </button>
            </div>
          </div>

          {deviceMode === 'single' && (
            <div className="field full" style={{ marginTop: 4 }}>
              <div className="notice">
                👥 <strong>Pass &amp; play:</strong> Next, you&apos;ll add all your friends&apos; names in the lobby. Each player will flip their own card and pass the device.
              </div>
            </div>
          )}
        </div>

        <div className="form-actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/')}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleCreate}
            disabled={loading}
          >
            {loading ? 'Creating...' : <>Create room <span>→</span></>}
          </button>
        </div>
      </div>
    </div>
  );
}
