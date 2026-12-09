import { useState, useEffect } from 'react';
import socket from '../socket/socket';
import { Avatar } from './AppShell';

function formatTime(seconds) {
  if (seconds <= 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function Voting({
  room,
  myPlayerId,
  code,
  addToast,
  voteSubmittedCount,
  clues = [],
  answers = [],
  mainQuestionData = null,
  votingData = null,
  onLocalSubmitVote,
}) {
  const [selectedVotes, setSelectedVotes] = useState([]);
  const [submitted, setSubmitted] = useState(false);
  const isSingleDevice = (votingData?.deviceMode ?? room.settings?.deviceMode) === 'single';
  const multiVote = isSingleDevice ? false : Boolean(votingData?.multiVote ?? room.settings?.multiVote);
  const isQuestion = room.settings?.gameType === 'question_imposter';

  const duration = votingData?.duration ?? room.settings?.votingTime ?? 0;
  const [now, setNow] = useState(() => Date.now());
  const [fallbackEnd] = useState(() => (duration > 0 ? Date.now() + duration * 1000 : null));

  useEffect(() => {
    if (!duration || duration <= 0) return;
    const interval = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(interval);
  }, [duration]);

  useEffect(() => {
    const onErr = () => setSubmitted(false);
    socket.on('error', onErr);
    return () => socket.off('error', onErr);
  }, []);

  const endTime = votingData?.phaseEndTime || fallbackEnd;
  const timeLeft = duration > 0 && endTime
    ? Math.max(0, Math.ceil((endTime - now) / 1000))
    : null;

  // Map playerId -> clue or answer text
  const responseMap = {};
  clues.forEach(c => {
    if (c.playerId) responseMap[c.playerId] = c.clue;
  });
  answers.forEach(a => {
    if (a.playerId) responseMap[a.playerId] = a.answer;
  });

  function toggleVote(id) {
    if (!multiVote) {
      setSelectedVotes([id]);
      return;
    }
    if (id === 'no_imposter') {
      setSelectedVotes(prev => (prev.includes('no_imposter') ? [] : ['no_imposter']));
      return;
    }
    setSelectedVotes(prev => {
      const withoutNone = prev.filter(v => v !== 'no_imposter');
      return withoutNone.includes(id)
        ? withoutNone.filter(v => v !== id)
        : [...withoutNone, id];
    });
  }

  function handleSubmit() {
    if (selectedVotes.length === 0) {
      addToast('Choose a suspect or No Imposter.', 'error');
      return;
    }

    if (onLocalSubmitVote) {
      onLocalSubmitVote(selectedVotes);
      setSubmitted(true);
      return;
    }

    socket.emit('submit_vote', { code, playerId: myPlayerId, votedFor: selectedVotes });
    setSubmitted(true);
  }

  return (
    <>
      {/* Voting Timer Banner */}
      <div className="timer-banner">
        <div className="timer-banner-row">
          <div>
            <div className="eyebrow">VOTING TIMER</div>
            <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
              {duration > 0 ? 'Unvoted players default to No Imposter at 0:00' : 'No time limit'}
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

      {/* Main Question Reveal Banner (Question Imposter) */}
      {isQuestion && mainQuestionData?.mainQuestion && (
        <div className="secret-card" style={{ padding: '26px 22px', margin: '16px 0 0' }}>
          <div className="eyebrow">THE REAL QUESTION</div>
          <div
            className="secret-word"
            style={{ fontSize: 22, lineHeight: 1.25, letterSpacing: '-0.6px', margin: '12px 0 6px' }}
          >
            {mainQuestionData.mainQuestion}
          </div>
          <p>Compare the answers below and vote out who got a different prompt.</p>
        </div>
      )}

      {submitted ? (
        <div className="phase-card center">
          <div style={{ fontSize: 38, marginBottom: 8 }}>🗳️</div>
          <h2>Vote locked in.</h2>
          <p>Your vote is secret until everyone in the room has voted.</p>
          <div className="waiting" style={{ justifyContent: 'center', marginTop: 18 }}>
            <i className="pulse" />
            <span>
              Votes submitted: {voteSubmittedCount.submitted} / {voteSubmittedCount.total || room.players.length}
            </span>
          </div>
        </div>
      ) : (
        <div className="phase-card">
          <div className="eyebrow">
            {isSingleDevice
              ? 'GROUP VOTE · SINGLE DEVICE'
              : isQuestion
                ? 'ANSWERS & VOTING'
                : 'CLUES & VOTING'}
          </div>
          <h2 style={{ fontSize: 28 }}>
            {isSingleDevice ? 'Who did the group decide?' : 'Who feels sus?'}
          </h2>
          <p>
            {isSingleDevice
              ? 'Discuss together, pick one player (or No Imposter), and submit the single group vote.'
              : (
                <>
                  Review each player&apos;s {isQuestion ? 'answer' : 'clue'} and select{' '}
                  {multiVote ? 'one or more suspects' : 'one suspect'} in the same row.
                </>
              )}
          </p>

          <div>
            {room.players.map(player => {
              const isMe = !isSingleDevice && player.id === myPlayerId;
              const isSelected = selectedVotes.includes(player.id);
              const responseText = responseMap[player.id];

              if (isMe) {
                return (
                  <div
                    key={player.id}
                    className="vote-option"
                    style={{ cursor: 'default', background: '#fbfafc' }}
                  >
                    <Avatar player={player} />
                    <div className="vote-option-meta">
                      <strong>{player.name} (you)</strong>
                      {responseText && (
                        <span className="answer-chip" title={responseText}>
                          {responseText}
                        </span>
                      )}
                    </div>
                    <span className="host-tag" style={{ background: '#f0eef4', color: '#858395' }}>
                      YOU
                    </span>
                  </div>
                );
              }

              return (
                <button
                  key={player.id}
                  type="button"
                  className={`vote-option ${isSelected ? 'selected' : ''}`}
                  onClick={() => toggleVote(player.id)}
                  aria-pressed={isSelected}
                >
                  <Avatar player={player} />
                  <div className="vote-option-meta">
                    <strong>{player.name}</strong>
                    {responseText && (
                      <span className="answer-chip" title={responseText}>
                        {responseText}
                      </span>
                    )}
                  </div>
                  <span className="vote-check">{isSelected ? '✓' : ''}</span>
                </button>
              );
            })}

            <button
              type="button"
              className={`vote-option ${selectedVotes.includes('no_imposter') ? 'selected' : ''}`}
              onClick={() => toggleVote('no_imposter')}
              aria-pressed={selectedVotes.includes('no_imposter')}
            >
              <div className="avatar" style={{ background: '#aaa8b5' }}>Ø</div>
              <div className="vote-option-meta">
                <strong>No Imposter</strong>
              </div>
              <span className="vote-check">{selectedVotes.includes('no_imposter') ? '✓' : ''}</span>
            </button>
          </div>

          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ marginTop: 18 }}
            onClick={handleSubmit}
            disabled={selectedVotes.length === 0}
          >
            {isSingleDevice ? 'Submit group vote →' : 'Lock my vote →'}
          </button>
        </div>
      )}
    </>
  );
}
