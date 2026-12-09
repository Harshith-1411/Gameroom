import { useState, useEffect } from 'react';
import { SecretFlipCard } from './PrivateInfo';
import { Avatar } from './AppShell';

function formatTime(seconds) {
  if (seconds <= 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Discussion({
  room,
  myPlayerId,
  isHost,
  advance,
  discussionData,
  privateInfo,
  readyToVoteState,
  onReadyToVote,
  clues = [],
  answers = [],
  mainQuestionData = null,
}) {
  const duration = discussionData?.duration ?? room?.settings?.discussionTime ?? 0;
  const [now, setNow] = useState(() => Date.now());
  const [fallbackEnd] = useState(() => (duration > 0 ? Date.now() + duration * 1000 : null));
  const [localReady, setLocalReady] = useState(false);

  useEffect(() => {
    if (!duration || duration <= 0) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [duration]);

  const endTime = discussionData?.phaseEndTime || fallbackEnd;
  const timeLeft = duration > 0 && endTime
    ? Math.max(0, Math.ceil((endTime - now) / 1000))
    : null;

  const isSingleDevice = room?.settings?.deviceMode === 'single';
  const isQuestion = room?.settings?.gameType === 'question_imposter';
  const isLiveOnly = room?.settings?.clueBoxEnabled === false;
  const amReady = localReady || (readyToVoteState?.readyIds || []).includes(myPlayerId);

  const displayClues = discussionData?.clues || clues || [];
  const displayAnswers = discussionData?.answers || answers || [];
  const displayMainQuestion = discussionData?.mainQuestion || mainQuestionData?.mainQuestion;

  function handleReadyClick() {
    if (isHost || isSingleDevice) {
      advance();
      return;
    }
    setLocalReady(true);
    if (onReadyToVote) onReadyToVote();
  }

  return (
    <>
      <div className="timer-banner">
        <div className="timer-banner-row">
          <div>
            <div className="eyebrow">
              {isSingleDevice ? 'GROUP DISCUSSION' : isLiveOnly ? 'LIVE DISCUSSION' : 'DISCUSSION'}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
              {isSingleDevice
                ? 'Talk it out face-to-face, then head to voting together.'
                : isLiveOnly
                  ? 'Clue box is off — share clues out loud in person.'
                  : 'Phones down. Eyes up. Talk it out with your crew.'}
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

      {!isSingleDevice && privateInfo && <SecretFlipCard privateInfo={privateInfo} />}

      {isSingleDevice && isQuestion && displayMainQuestion && (
        <div className="secret-card" style={{ padding: '26px 22px', margin: '16px 0 0' }}>
          <div className="eyebrow">THE REAL QUESTION</div>
          <div
            className="secret-word"
            style={{ fontSize: 22, lineHeight: 1.25, letterSpacing: '-0.6px', margin: '12px 0 6px' }}
          >
            {displayMainQuestion}
          </div>
          <p>Now the answers make sense... or do they?</p>
        </div>
      )}

      {isSingleDevice && !isQuestion && displayClues.length > 0 && (
        <div className="phase-card">
          <div className="eyebrow">CLUES ON THE TABLE</div>
          <div className="clue-list" style={{ marginBottom: 0 }}>
            {displayClues.map((c, i) => (
              <div key={c.playerId || i} className="clue-row">
                <Avatar color={c.playerColor?.hex} name={c.playerName || '?'} />
                <strong>{c.playerName || 'Player'}</strong>
                <span className="clue-val">&ldquo;{c.clue}&rdquo;</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {isSingleDevice && isQuestion && displayAnswers.length > 0 && (
        <div className="phase-card">
          <div className="eyebrow">SUBMITTED ANSWERS</div>
          <div className="clue-list" style={{ marginBottom: 0 }}>
            {displayAnswers.map((a, i) => (
              <div key={a.playerId || i} className="clue-row">
                <Avatar color={a.playerColor?.hex} name={a.playerName || '?'} />
                <strong>{a.playerName}</strong>
                <span className="clue-val">{a.answer}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="phase-card center">
        <div style={{ fontSize: 36, marginBottom: 8 }}>🗣️</div>
        <h3>
          {isSingleDevice
            ? 'Discuss who the imposter is!'
            : isLiveOnly
              ? 'Talk to each other live!'
              : 'Discuss with your friends.'}
        </h3>
        <p>
          {isSingleDevice
            ? 'Everyone has seen their card. Debate out loud, then tap Next to cast the group vote.'
            : isLiveOnly
              ? 'Give your clues out loud face-to-face, then tap Ready to vote when your group is done.'
              : 'Share clues, read the room, and figure out who is bluffing.'}
        </p>

        {isHost || isSingleDevice ? (
          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ marginTop: 14 }}
            onClick={handleReadyClick}
          >
            {isSingleDevice ? 'Next: Go to voting' : 'Ready to vote'} <span>→</span>
          </button>
        ) : (
          <div style={{ marginTop: 14 }}>
            <button
              type="button"
              className={`btn ${amReady ? 'btn-soft' : 'btn-primary'} btn-block`}
              onClick={handleReadyClick}
              disabled={amReady}
            >
              {amReady ? '✓ Ready to vote' : 'Ready to vote →'}
            </button>
            {readyToVoteState?.total > 0 && (
              <p className="muted" style={{ fontSize: 11, margin: '10px 0 0' }}>
                {readyToVoteState.ready} / {readyToVoteState.total} players ready
              </p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
