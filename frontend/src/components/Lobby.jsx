import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket/socket';
import { THEMES, resolveMultiVote } from '../utils/constants';
import { Avatar } from './AppShell';

export default function Lobby({
  room,
  myPlayerId,
  isHost,
  code,
  addToast,
  isLocalDemo,
  onAddDemoPlayer,
  onRemoveDemoPlayer,
  onAddLocalPlayer,
  onRenamePlayer,
  onRemoveLocalPlayer,
  onUpdateSettings,
  onChangeRoomCode,
  onStartGame,
  onFallbackToLocalDemo,
  onLeaveRoom,
}) {
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [starting, setStarting] = useState(false);
  const [optimisticPatch, setOptimisticPatch] = useState({});
  const [addingPlayer, setAddingPlayer] = useState(false);
  const [editingPlayerId, setEditingPlayerId] = useState(null);
  const [editingNameVal, setEditingNameVal] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const settings = { ...(room.settings || {}), ...optimisticPatch };
  const isQuestion = settings.gameType === 'question_imposter';
  const isSingleDevice = settings.deviceMode === 'single';
  const maxPlayers = settings.maxPlayers || 10;

  function copyCode() {
    navigator.clipboard?.writeText(code)
      .then(() => {
        setCopiedCode(true);
        addToast('Room code copied!', 'success', 1600);
        setTimeout(() => setCopiedCode(false), 1800);
      })
      .catch(() => addToast(`Room code: ${code}`, 'info', 2000));
  }

  function handleChangeRoomCode() {
    if (onChangeRoomCode) {
      onChangeRoomCode();
      return;
    }
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      addToast('Restart the backend server to change room codes.', 'error', 3200);
    }, 1200);
    socket.emit('change_room_code', { code, playerId: myPlayerId }, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res?.ok) {
        addToast(`Room code changed to ${res.code}`, 'success', 2000);
      } else if (res?.error) {
        addToast(res.error, 'error');
      }
    });
  }

  function handleStart() {
    if ((settings.allowedThemes || []).length === 0) {
      addToast('Select at least one theme.', 'error');
      return;
    }
    if (room.players.length < 2) {
      addToast('Need at least 2 players to start.', 'error');
      return;
    }
    setStarting(true);
    if (onStartGame) {
      onStartGame();
    } else {
      socket.emit('start_game', { code, playerId: myPlayerId });
    }
    setTimeout(() => setStarting(false), 2500);
  }

  function handleKickPlayer(targetId) {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      addToast('Backend server needs a restart to kick players.', 'error', 3200);
    }, 1500);
    socket.emit('kick_player', { code: room.code || code, playerId: myPlayerId, targetId }, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res?.error) addToast(res.error, 'error');
    });
  }

  function handleAddBot() {
    if (room.players.length >= maxPlayers) {
      addToast('This room is full.', 'error');
      return;
    }
    if (onAddDemoPlayer) {
      onAddDemoPlayer();
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      if (room.players.length === 1 && onFallbackToLocalDemo) {
        onFallbackToLocalDemo();
      } else {
        addToast('Restart the backend server to add bots to a live room.', 'error', 3500);
      }
    }, 900);

    socket.emit('add_demo_player', { code, playerId: myPlayerId }, () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
    });
  }

  function handleRemoveBot(targetId) {
    if (onRemoveDemoPlayer) {
      onRemoveDemoPlayer(targetId);
    } else {
      socket.emit('remove_demo_player', { code, playerId: myPlayerId, targetId });
    }
  }

  function nextDefaultPlayerName() {
    const existingLower = new Set(room.players.map(p => p.name.toLowerCase()));
    let n = room.players.length + 1;
    while (existingLower.has(`player ${n}`)) n += 1;
    return `Player ${n}`;
  }

  function handleAddLocalPlayer() {
    if (room.players.length >= maxPlayers) {
      addToast('This room is full.', 'error');
      return;
    }

    const defaultName = nextDefaultPlayerName();

    if (onAddLocalPlayer) {
      onAddLocalPlayer(defaultName);
      return;
    }

    setAddingPlayer(true);
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      setAddingPlayer(false);
      addToast('Backend server needs a restart to add local players.', 'error', 3200);
    }, 1200);

    socket.emit('add_local_player', { code, playerId: myPlayerId, name: defaultName }, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      setAddingPlayer(false);
      if (res?.error) {
        addToast(res.error, 'error');
      }
    });
  }

  function startEditPlayer(player) {
    setEditingPlayerId(player.id);
    setEditingNameVal(player.name);
  }

  function cancelEditPlayer() {
    setEditingPlayerId(null);
    setEditingNameVal('');
  }

  function savePlayerName(targetId) {
    const trimmed = editingNameVal.trim();
    const current = room.players.find(p => p.id === targetId);
    if (!trimmed) {
      cancelEditPlayer();
      return;
    }
    if (current && current.name === trimmed) {
      cancelEditPlayer();
      return;
    }
    if (room.players.some(p => p.id !== targetId && p.name.toLowerCase() === trimmed.toLowerCase())) {
      addToast('That name is already taken.', 'error');
      return;
    }

    if (onRenamePlayer) {
      const ok = onRenamePlayer(targetId, trimmed);
      if (ok !== false) cancelEditPlayer();
      return;
    }

    socket.emit('rename_player', { code, playerId: myPlayerId, targetId, name: trimmed }, (res) => {
      if (res?.ok) {
        cancelEditPlayer();
      } else if (res?.error) {
        addToast(res.error, 'error');
      }
    });
  }

  function handleRemoveLocalPlayer(targetId) {
    if (onRemoveLocalPlayer) {
      onRemoveLocalPlayer(targetId);
      return;
    }
    socket.emit('remove_local_player', { code, playerId: myPlayerId, targetId }, (res) => {
      if (res?.error) addToast(res.error, 'error');
    });
  }

  function updateSetting(key, val) {
    if (key === 'deviceMode' && val === 'single') {
      const remoteHumans = room.players.filter(p => !p.isHost && !p.isBot && !p.isLocalPlayer);
      if (remoteHumans.length > 0) {
        addToast('Cannot switch to single device while other players are connected.', 'error');
        return;
      }
    }
    if (key === 'deviceMode' && val === 'multi') {
      if (room.players.some(p => p.isLocalPlayer && !p.isHost)) {
        addToast('Remove added local players before switching to multi-device.', 'error');
        return;
      }
    }

    setOptimisticPatch(prev => {
      const next = { ...prev, [key]: val };
      next.multiVote = resolveMultiVote({ ...settings, ...next });
      return next;
    });
    if (onUpdateSettings) {
      const nextSettings = { ...settings, [key]: val };
      nextSettings.multiVote = resolveMultiVote(nextSettings);
      onUpdateSettings(nextSettings);
      setOptimisticPatch({});
      return;
    }

    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      addToast('Backend server needs a restart to save this setting.', 'error', 3200);
    }, 900);

    socket.emit('change_settings', { code, playerId: myPlayerId, settings: { [key]: val } }, (res) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (res?.ok) {
        setOptimisticPatch(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      } else if (res?.error) {
        setOptimisticPatch(prev => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        addToast(res.error, 'error');
      }
    });
  }

  function toggleTheme(id) {
    const current = settings.allowedThemes || [];
    const next = current.includes(id) ? current.filter(t => t !== id) : [...current, id];
    if (next.length === 0) {
      addToast('Keep at least one theme selected.', 'error');
      return;
    }
    updateSetting('allowedThemes', next);
  }

  function handleLeave() {
    if (onLeaveRoom) {
      onLeaveRoom();
    } else {
      socket.emit('leave_room', { code, playerId: myPlayerId });
      sessionStorage.removeItem('roomCode');
      navigate('/');
    }
  }

  const hasBots = room.players.some(p => p.isBot);

  return (
    <div className="page-wrap">
      <div className="lobby-head">
        <div>
          <div className="eyebrow">
            ROOM LOBBY · {isQuestion ? 'QUESTION IMPOSTER' : 'WORD IMPOSTER'}
            {isSingleDevice ? ' · SINGLE DEVICE' : ''}
            {isLocalDemo && !isSingleDevice ? ' · LOCAL DEMO' : ''}
          </div>
          <h2>{isSingleDevice ? 'Pass & play crew.' : 'All eyes on the room.'}</h2>
          <p className="muted" style={{ fontSize: 12 }}>
            {isSingleDevice
              ? 'Add everyone’s names below, then pass this device around to play.'
              : 'Waiting for your crew to get suspicious.'}
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {isSingleDevice ? (
            <div className="room-code" style={{ letterSpacing: 1, fontSize: 13, padding: '10px 14px' }}>
              <span>📱 1 DEVICE</span>
            </div>
          ) : (
            <div className="room-code">
              <span>{code}</span>
              <button
                type="button"
                onClick={copyCode}
                aria-label="Copy room code"
                title={copiedCode ? 'Copied!' : 'Copy room code'}
              >
                {copiedCode ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#2b6f4a" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                  </svg>
                )}
              </button>
              {isHost && (
                <button
                  type="button"
                  onClick={handleChangeRoomCode}
                  aria-label="Change room code"
                  title="Change room code"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="23 4 23 10 17 10" />
                    <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                  </svg>
                </button>
              )}
            </div>
          )}
          <button type="button" className="btn btn-secondary btn-small" onClick={handleLeave}>
            Leave
          </button>
        </div>
      </div>

      <div className="lobby-layout">
        {/* Players panel */}
        <section className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ marginBottom: 0 }}>
              Players <span className="muted">({room.players.length}/{maxPlayers})</span>
            </h3>
            {isSingleDevice ? (
              <span className="host-tag">PASS &amp; PLAY</span>
            ) : isHost ? (
              <span className="host-tag">YOU&apos;RE HOST</span>
            ) : (
              <span className="host-tag" style={{ background: '#f5f4f8', color: '#777487' }}>IN LOBBY</span>
            )}
          </div>

          <div className="player-list">
            {room.players.map((p, idx) => {
              const isEditingThis = editingPlayerId === p.id;
              return (
                <div key={p.id} className="player-row">
                  <Avatar player={p} />
                  <div className="player-meta">
                    {isEditingThis ? (
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <input
                          value={editingNameVal}
                          maxLength={20}
                          onChange={e => setEditingNameVal(e.target.value)}
                          onBlur={() => savePlayerName(p.id)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') savePlayerName(p.id);
                            if (e.key === 'Escape') cancelEditPlayer();
                          }}
                          style={{ padding: '7px 10px', fontSize: 13 }}
                          autoFocus
                        />
                        <button
                          type="button"
                          className="btn btn-primary btn-small"
                          style={{ minHeight: 34, padding: '6px 10px' }}
                          onMouseDown={e => e.preventDefault()}
                          onClick={() => savePlayerName(p.id)}
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <>
                        {isHost && isSingleDevice ? (
                          <button
                            type="button"
                            className="editable-name-btn"
                            onClick={() => startEditPlayer(p)}
                            title="Tap to edit player name"
                          >
                            <span>{p.name}</span>
                            <span className="edit-pill">✎ Edit</span>
                          </button>
                        ) : (
                          <strong>
                            {p.name}
                            {!isSingleDevice && p.id === myPlayerId ? ' (you)' : ''}
                          </strong>
                        )}
                        <small>
                          {isSingleDevice
                            ? `Player ${idx + 1} · Tap name to rename`
                            : p.isHost
                              ? 'Room host'
                              : p.isBot
                                ? 'Demo player'
                                : p.connected === false
                                  ? 'Reconnecting...'
                                  : 'Ready to play'}
                        </small>
                      </>
                    )}
                  </div>

                  {!isEditingThis && (
                    <>
                      {!isSingleDevice && p.isHost && <span className="host-tag">HOST</span>}
                      {!isSingleDevice && p.isBot && <span className="bot-tag">DEMO</span>}
                      {(isSingleDevice || !p.isHost) && <span className="score">{p.score || 0} pts</span>}
                      {isHost && !isSingleDevice && p.id === myPlayerId && (
                        <button
                          type="button"
                          className="remove-bot-btn"
                          onClick={() => startEditPlayer(p)}
                          aria-label={`Rename ${p.name}`}
                          title="Rename player"
                          style={{ color: '#777487' }}
                        >
                          ✎
                        </button>
                      )}
                      {isHost && !p.isHost && (
                        <button
                          type="button"
                          className="remove-bot-btn"
                          onClick={() => {
                            if (isSingleDevice) handleRemoveLocalPlayer(p.id);
                            else if (p.isBot) handleRemoveBot(p.id);
                            else handleKickPlayer(p.id);
                          }}
                          aria-label={isSingleDevice ? `Remove ${p.name}` : p.isBot ? `Remove ${p.name}` : `Kick ${p.name}`}
                          title={isSingleDevice ? 'Remove player' : p.isBot ? 'Remove demo player' : 'Kick player'}
                        >
                          ×
                        </button>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>

          {isHost && isSingleDevice && (
            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ marginTop: 15 }}
              onClick={handleAddLocalPlayer}
              disabled={room.players.length >= maxPlayers || addingPlayer}
            >
              {addingPlayer ? 'Adding...' : '＋ Add player'}
            </button>
          )}

          {isHost && !isSingleDevice && (
            <button
              type="button"
              className="btn btn-secondary btn-block"
              style={{ marginTop: 15 }}
              onClick={handleAddBot}
              disabled={room.players.length >= maxPlayers}
            >
              ＋ Add demo player
            </button>
          )}

          <div className="waiting">
            <i className="pulse" />
            <span>
              {isSingleDevice
                ? 'Each player will flip their card in turn and pass the device.'
                : hasBots
                  ? 'Demo players will automatically submit clues, answers & votes'
                  : 'Your friends can join with the room code'}
            </span>
          </div>
        </section>

        {/* Settings panel */}
        <aside className="panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div className="eyebrow">GAME SETTINGS</div>
              <h3 style={{ marginTop: 8, marginBottom: 0 }}>The ground rules.</h3>
            </div>
            {isHost && (
              <button
                type="button"
                className="text-action"
                onClick={() => setEditing(v => !v)}
              >
                {editing ? 'DONE' : 'EDIT'}
              </button>
            )}
          </div>

          {!editing ? (
            <div className="settings-list">
              <div className="setting-row">
                <span>Play mode</span>
                <b>{isSingleDevice ? 'Single device (Pass & Play)' : 'Multi-device'}</b>
              </div>
              <div className="setting-row">
                <span>Game mode</span>
                <b>{isQuestion ? 'Question Imposter' : 'Word Imposter'}</b>
              </div>
              <div className="setting-row">
                <span>Rounds</span>
                <b>{settings.numRounds === 0 ? 'No limit' : (settings.numRounds || 3)}</b>
              </div>
              <div className="setting-row">
                <span>Imposters</span>
                <b>{settings.numImposters === 'random' ? 'Random' : settings.numImposters ?? 1}</b>
              </div>
              <div className="setting-row">
                <span>Discussion</span>
                <b>{settings.discussionTime ? `${settings.discussionTime} sec` : 'No limit'}</b>
              </div>
              <div className="setting-row">
                <span>Voting timer</span>
                <b>{settings.votingTime ? `${settings.votingTime} sec` : 'No limit'}</b>
              </div>
              <div className="setting-row">
                <span>Voting</span>
                <b>
                  {isSingleDevice
                    ? 'Single group vote'
                    : (resolveMultiVote(settings) ? 'Multiple suspects (auto)' : 'Single suspect (auto)')}
                </b>
              </div>
              {!isQuestion && (
                <>
                  <div className="setting-row">
                    <span>Clue box</span>
                    <b>{settings.clueBoxEnabled === false ? 'Off (talk live)' : 'On (typed clues)'}</b>
                  </div>
                  <div className="setting-row">
                    <span>Caught imposter guess</span>
                    <b>{settings.allowImposterGuess === false ? 'Off (instant loss)' : 'On (final guess)'}</b>
                  </div>
                </>
              )}
              <div className="setting-row">
                <span>Themes</span>
                <b>{(settings.allowedThemes || []).length} selected</b>
              </div>
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 12, marginTop: 16 }}>
              <div className="setting-row" style={{ paddingTop: 0 }}>
                <span>Game mode</span>
                <b>{isQuestion ? 'Question Imposter' : 'Word Imposter'}</b>
              </div>

              <div className="field">
                <label>Play mode</label>
                <div className="segmented">
                  <button
                    type="button"
                    className={!isSingleDevice ? 'active' : ''}
                    onClick={() => updateSetting('deviceMode', 'multi')}
                  >
                    Multi-device
                  </button>
                  <button
                    type="button"
                    className={isSingleDevice ? 'active' : ''}
                    onClick={() => updateSetting('deviceMode', 'single')}
                  >
                    Single device
                  </button>
                </div>
              </div>

              <div className="field">
                <label htmlFor="lobby-rounds">Rounds</label>
                <select
                  id="lobby-rounds"
                  value={settings.numRounds ?? 3}
                  onChange={e => updateSetting('numRounds', Number(e.target.value))}
                >
                  <option value={0}>No limit</option>
                  {[1, 2, 3, 5, 7, 10].map(n => (
                    <option key={n} value={n}>{n} rounds</option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="lobby-imp">Imposters</label>
                <select
                  id="lobby-imp"
                  value={settings.numImposters ?? 1}
                  onChange={e => updateSetting('numImposters', e.target.value === 'random' ? 'random' : Number(e.target.value))}
                >
                  <option value={0}>0 (Zero imposter)</option>
                  <option value={1}>1 imposter</option>
                  <option value={2}>2 imposters</option>
                  <option value={3}>3 imposters</option>
                  <option value="random">Random</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="lobby-disc">Discussion timer</label>
                <select
                  id="lobby-disc"
                  value={settings.discussionTime ?? 120}
                  onChange={e => updateSetting('discussionTime', Number(e.target.value))}
                >
                  <option value={0}>No limit</option>
                  <option value={60}>1 minute</option>
                  <option value={90}>1 min 30 sec</option>
                  <option value={120}>2 minutes</option>
                  <option value={180}>3 minutes</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="lobby-vote-time">Voting timer</label>
                <select
                  id="lobby-vote-time"
                  value={settings.votingTime ?? 60}
                  onChange={e => updateSetting('votingTime', Number(e.target.value))}
                >
                  <option value={0}>No limit</option>
                  <option value={30}>30 seconds</option>
                  <option value={60}>1 minute</option>
                  <option value={90}>1 min 30 sec</option>
                  <option value={120}>2 minutes</option>
                </select>
              </div>

              {!isQuestion && (
                <>
                  <div className="field">
                    <label>Discussion clue box</label>
                    <div className="segmented">
                      <button
                        type="button"
                        className={settings.clueBoxEnabled !== false ? 'active' : ''}
                        onClick={() => updateSetting('clueBoxEnabled', true)}
                      >
                        On (type clues)
                      </button>
                      <button
                        type="button"
                        className={settings.clueBoxEnabled === false ? 'active' : ''}
                        onClick={() => updateSetting('clueBoxEnabled', false)}
                      >
                        Off (talk live)
                      </button>
                    </div>
                  </div>

                  <div className="field">
                    <label>Caught imposter guess</label>
                    <div className="segmented">
                      <button
                        type="button"
                        className={settings.allowImposterGuess !== false ? 'active' : ''}
                        onClick={() => updateSetting('allowImposterGuess', true)}
                      >
                        On (final guess)
                      </button>
                      <button
                        type="button"
                        className={settings.allowImposterGuess === false ? 'active' : ''}
                        onClick={() => updateSetting('allowImposterGuess', false)}
                      >
                        Off (instant loss)
                      </button>
                    </div>
                  </div>
                </>
              )}

              <div className="field">
                <label>Themes ({(settings.allowedThemes || []).length})</label>
                <div className="theme-grid" style={{ gridTemplateColumns: 'repeat(2, 1fr)' }}>
                  {THEMES.map(t => {
                    const active = (settings.allowedThemes || []).includes(t.id);
                    return (
                      <button
                        key={t.id}
                        type="button"
                        className={`theme-chip ${active ? 'active' : ''}`}
                        onClick={() => toggleTheme(t.id)}
                      >
                        {active ? '✓ ' : ''}{t.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {isHost ? (
            <>
              <button
                type="button"
                className="btn btn-primary btn-block"
                style={{ marginTop: 20 }}
                onClick={handleStart}
                disabled={starting || room.players.length < 2}
              >
                {starting ? 'Starting...' : <>Start game <span>→</span></>}
              </button>
              <p className="muted center" style={{ fontSize: 10, margin: '10px 0 0' }}>
                {room.players.length < 2
                  ? (isSingleDevice
                      ? 'Add at least 1 more player to start.'
                      : 'Add at least 1 more player (or demo player) to start.')
                  : 'Ready! 3+ players recommended for best deduction.'}
              </p>
            </>
          ) : (
            <div className="waiting" style={{ justifyContent: 'center', marginTop: 22 }}>
              <i className="pulse" />
              <span>Waiting for host to start the game...</span>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
