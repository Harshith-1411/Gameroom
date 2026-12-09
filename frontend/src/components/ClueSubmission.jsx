import { useState, useEffect } from 'react';
import socket from '../socket/socket';
import { SecretFlipCard } from './PrivateInfo';

function formatTime(seconds) {
  if (seconds <= 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function ClueSubmission({
  room,
  myPlayerId,
  code,
  isHost,
  advance,
  addToast,
  submittedCount,
  privateInfo,
  discussionData,
  onLocalSubmitClue,
}) {
  const [clue, setClue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const duration = discussionData?.duration ?? room?.settings?.discussionTime ?? 0;
  const [now, setNow] = useState(() => Date.now());
  const [fallbackEnd] = useState(() => (duration > 0 ? Date.now() + duration * 1000 : null));

  useEffect(() => {
    if (!duration || duration <= 0) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [duration]);

  useEffect(() => {
    const onErr = () => {
      setLoading(false);
      setSubmitted(false);
    };
    socket.on('error', onErr);
    return () => socket.off('error', onErr);
  }, []);

  const endTime = discussionData?.phaseEndTime || fallbackEnd;
  const timeLeft = duration > 0 && endTime
    ? Math.max(0, Math.ceil((endTime - now) / 1000))
    : null;

  function handleSubmit() {
    const trimmed = clue.trim();
    if (!trimmed) {
      addToast('Add a clue first.', 'error');
      return;
    }
    if (trimmed.split(/\s+/).length > 3) {
      addToast('Keep it to 1–3 words.', 'error');
      return;
    }

    if (onLocalSubmitClue) {
      const ok = onLocalSubmitClue(trimmed);
      if (ok) setSubmitted(true);
      return;
    }

    setLoading(true);
    socket.emit('submit_clue', { code, playerId: myPlayerId, clue: trimmed });
    setSubmitted(true);
    setLoading(false);
  }

  return (
    <>
      {/* Top Discussion Timer Bar */}
      <div className="timer-banner">
        <div className="timer-banner-row">
          <div>
            <div className="eyebrow">DISCUSSION &amp; CLUES</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
              Flip your card, talk it out, then drop a clue.
            </div>
          </div>
          <div className={`timer-banner-clock ${timeLeft !== null && timeLeft <= 10 ? 'urgent' : ''}`}>
            {timeLeft !== null ? formatTime(timeLeft) : '∞'}
          </div>
        </div>
        {timeLeft !== null && duration > 0 && (
          <div className="progress-track">
            <div
              className="progress-fill"
              style={{ width: `${Math.max(0, Math.min(100, (timeLeft / duration) * 100))}%` }}
            />
          </div>
        )}
      </div>

      {/* Interactive 3D Flip Card */}
      <SecretFlipCard privateInfo={privateInfo} />

      {/* Clue Box */}
      {submitted ? (
        <div className="phase-card center">
          <div style={{ fontSize: 34, marginBottom: 6 }}>✅</div>
          <h3>Clue locked in.</h3>
          <p>
            Your clue: <strong>&ldquo;{clue}&rdquo;</strong>
          </p>
          <div className="waiting" style={{ justifyContent: 'center', marginTop: 14 }}>
            <i className="pulse" />
            <span>
              Waiting for everyone ({submittedCount.submitted} / {submittedCount.total || room.players.length})
            </span>
          </div>
          {isHost && advance && (
            <button
              type="button"
              className="btn btn-soft btn-block btn-small"
              style={{ marginTop: 14 }}
              onClick={advance}
            >
              Skip wait &amp; move to voting →
            </button>
          )}
        </div>
      ) : (
        <div className="phase-card">
          <div className="eyebrow">DROP YOUR CLUE</div>
          <h3 style={{ marginTop: 6 }}>Discuss &amp; submit a clue.</h3>
          <p>Keep it subtle — don&apos;t say the actual secret word.</p>

          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="clueInput">Your clue (1–3 words)</label>
            <div className="input-wrap">
              <input
                id="clueInput"
                autoComplete="off"
                maxLength={30}
                placeholder="One word or a short phrase..."
                value={clue}
                onChange={e => setClue(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              />
              {clue && (
                <button
                  type="button"
                  className="input-clear-btn"
                  onClick={() => setClue('')}
                  aria-label="Clear clue"
                  title="Clear"
                >
                  ×
                </button>
              )}
            </div>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ marginTop: 14 }}
            onClick={handleSubmit}
            disabled={loading || !clue.trim()}
          >
            {loading ? 'Submitting...' : 'Submit clue →'}
          </button>
        </div>
      )}
    </>
  );
}
