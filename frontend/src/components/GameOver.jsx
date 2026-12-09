import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import socket from '../socket/socket';
import { Avatar } from './AppShell';

export default function GameOver({
  room,
  myPlayerId,
  data,
  isHost,
  code,
  onLocalPlayAgain,
  onLeaveRoom,
}) {
  const navigate = useNavigate();
  const [resetScores, setResetScores] = useState(false);

  const isSingleDevice = room?.settings?.deviceMode === 'single';
  const scores = data?.scores || [...room.players].sort((a, b) => b.score - a.score);
  const winner = data?.winner || scores[0];
  const isWinner = !isSingleDevice && winner?.id === myPlayerId;

  function handlePlayAgain() {
    if (onLocalPlayAgain) {
      onLocalPlayAgain(resetScores);
      return;
    }
    socket.emit('play_again', { code, playerId: myPlayerId, resetScores });
  }

  function handleLeave() {
    if (onLeaveRoom) {
      onLeaveRoom();
      return;
    }
    socket.emit('leave_room', { code, playerId: myPlayerId });
    sessionStorage.removeItem('roomCode');
    navigate('/');
  }

  return (
    <>
      <div className="result-banner">
        <div className="trophy">👑</div>
        <h2>{isWinner ? 'You win the night!' : `${winner?.name || 'Winner'} wins!`}</h2>
        <p>
          Final champion with {winner?.score || 0} {winner?.score === 1 ? 'point' : 'points'}
        </p>
      </div>

      <div className="phase-card">
        <div className="eyebrow">FINAL LEADERBOARD</div>
        <div className="leaderboard">
          {scores.map((p, i) => (
            <div
              key={p.id}
              className={`leader-row ${!isSingleDevice && p.id === myPlayerId ? 'is-me' : ''}`}
            >
              <span className="rank">
                {i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : String(i + 1).padStart(2, '0')}
              </span>
              <Avatar player={p} />
              <strong>
                {p.name}
                {!isSingleDevice && p.id === myPlayerId ? ' (you)' : ''}
              </strong>
              <b>{p.score} pts</b>
            </div>
          ))}
        </div>
      </div>

      {isHost ? (
        <div className="phase-card">
          <h3>Play another set?</h3>
          <label className="checkbox-row" style={{ margin: '12px 0 18px' }}>
            <input
              type="checkbox"
              checked={resetScores}
              onChange={e => setResetScores(e.target.checked)}
            />
            <span>Reset everyone&apos;s scores to 0</span>
          </label>
          <div style={{ display: 'flex', gap: 10 }}>
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={handleLeave}>
              Leave room
            </button>
            <button type="button" className="btn btn-primary" style={{ flex: 2 }} onClick={handlePlayAgain}>
              Back to lobby →
            </button>
          </div>
        </div>
      ) : (
        <div className="phase-card center">
          <div className="waiting" style={{ justifyContent: 'center', marginTop: 0, marginBottom: 16 }}>
            <i className="pulse" />
            <span>Waiting for host to start a new game...</span>
          </div>
          <button type="button" className="btn btn-secondary btn-block" onClick={handleLeave}>
            Leave room
          </button>
        </div>
      )}
    </>
  );
}
