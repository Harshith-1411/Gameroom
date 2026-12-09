import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import socket from '../socket/socket';
import { PageTop } from '../components/AppShell';
import {
  getSavedPlayerName,
  setSavedPlayerName,
  getSavedJoinCode,
  getRecentJoinCodes,
  saveJoinCode,
  clearRecentJoinCodes,
} from '../utils/constants';

export default function JoinRoom({
  setMyName,
  myPlayerId,
  addToast,
  isConnected,
}) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [name, setName] = useState(() => getSavedPlayerName());
  const [code, setCode] = useState(() => {
    const fromParam = (params.get('code') || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5);
    return fromParam || getSavedJoinCode();
  });
  const [recentCodes, setRecentCodes] = useState(() => getRecentJoinCodes());
  const [loading, setLoading] = useState(false);

  function handleCodeChange(raw) {
    const clean = raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 5);
    setCode(clean);
    if (clean.length === 5) {
      setRecentCodes(saveJoinCode(clean));
    }
  }

  function handleClearRecent() {
    clearRecentJoinCodes();
    setRecentCodes([]);
    setCode('');
  }

  function handleJoin() {
    const trimmedName = name.trim();
    const upperCode = code.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
    if (!trimmedName) {
      addToast('Add your name first.', 'error');
      return;
    }
    if (upperCode.length !== 5) {
      addToast('Room codes have 5 characters.', 'error');
      return;
    }

    setMyName(trimmedName);
    setSavedPlayerName(trimmedName);
    setRecentCodes(saveJoinCode(upperCode));
    sessionStorage.setItem('playerName', trimmedName);

    if (!isConnected) {
      addToast('Server is offline — please check your connection and try again.', 'error', 2800);
      return;
    }

    setLoading(true);
    let settled = false;
    const cleanup = () => {
      socket.off('room_joined', onJoined);
      socket.off('reconnected', onReconnected);
      socket.off('error', onErr);
      clearTimeout(timer);
    };
    const onJoined = ({ code: roomCode }) => {
      if (settled) return;
      settled = true;
      cleanup();
      setRecentCodes(saveJoinCode(roomCode));
      setLoading(false);
      navigate(`/room/${roomCode}`);
    };
    const onReconnected = () => {
      if (settled) return;
      settled = true;
      cleanup();
      setLoading(false);
      navigate(`/room/${upperCode}`);
    };
    const onErr = () => {
      if (settled) return;
      settled = true;
      cleanup();
      setLoading(false);
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      setLoading(false);
      addToast('Could not join room — please check the code and try again.', 'error');
    }, 6000);

    socket.on('room_joined', onJoined);
    socket.on('reconnected', onReconnected);
    socket.on('error', onErr);

    socket.emit('join_room', {
      code: upperCode,
      name: trimmedName,
      playerId: myPlayerId || null,
    });
  }

  return (
    <div className="page-wrap">
      <PageTop label="Home" onBack={() => navigate('/')} />

      <div className="center">
        <div className="eyebrow">YOUR FRIENDS ARE WAITING</div>
        <h2>Jump right in.</h2>
        <p className="lead">Enter the room code your host shared with you.</p>
      </div>

      <div className="panel" style={{ maxWidth: 470, margin: '28px auto 0' }}>
        <div className="field">
          <label htmlFor="joinName">Your name</label>
          <div className="input-wrap">
            <input
              id="joinName"
              placeholder="What should we call you?"
              maxLength={20}
              value={name}
              onChange={e => setName(e.target.value)}
              autoFocus={!name}
            />
            {name && (
              <button
                type="button"
                className="input-clear-btn"
                onClick={() => setName('')}
                aria-label="Clear name"
                title="Clear"
              >
                ×
              </button>
            )}
          </div>
        </div>

        <div className="field" style={{ marginTop: 17 }}>
          <label htmlFor="joinCode">Room code</label>
          <div className="input-wrap centered-input">
            <input
              id="joinCode"
              autoComplete="off"
              placeholder="E.G. M7KPX"
              maxLength={10}
              value={code}
              onChange={e => handleCodeChange(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleJoin()}
              style={{
                textTransform: 'uppercase',
                letterSpacing: 5,
                font: "700 22px 'Space Grotesk', sans-serif",
                textAlign: 'center',
              }}
            />
            {code && (
              <button
                type="button"
                className="input-clear-btn"
                onClick={() => setCode('')}
                aria-label="Clear room code"
                title="Clear"
              >
                ×
              </button>
            )}
          </div>
        </div>

        {recentCodes.length > 0 && (
          <div className="recent-codes-wrap">
            <span className="muted" style={{ fontSize: 10, fontWeight: 800, letterSpacing: 0.7 }}>
              RECENT (24H)
            </span>
            <div className="recent-codes-row">
              {recentCodes.map(rc => (
                <button
                  key={rc}
                  type="button"
                  className={`recent-code-chip ${code === rc ? 'active' : ''}`}
                  onClick={() => setCode(rc)}
                >
                  {rc}
                </button>
              ))}
              <button
                type="button"
                className="text-action"
                onClick={handleClearRecent}
                style={{ marginLeft: 'auto' }}
              >
                CLEAR
              </button>
            </div>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary btn-block"
          style={{ marginTop: 22 }}
          onClick={handleJoin}
          disabled={loading}
        >
          {loading ? 'Joining...' : 'Find my room →'}
        </button>

        <p className="muted center" style={{ fontSize: 10, margin: '14px 0 0' }}>
          Ask your host for the 5-character room code to join their lobby. Recent codes clear after 24 hours.
        </p>
      </div>
    </div>
  );
}
