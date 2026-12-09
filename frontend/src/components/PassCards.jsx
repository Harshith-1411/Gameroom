import { useState } from 'react';
import socket from '../socket/socket';
import { SecretFlipCard } from './PrivateInfo';
import { Avatar } from './AppShell';

export default function PassCards({
  room,
  myPlayerId,
  code,
  passState,
  privateInfo,
  addToast,
  onClearPrivateInfo,
  onLocalPassNext,
}) {
  const players = room?.players || [];
  const passIndex = passState?.passIndex ?? 0;
  const totalPlayers = passState?.totalPlayers ?? players.length;
  const currentTurnPlayer = passState?.currentTurnPlayer || players[passIndex] || players[0];
  const nextTurnPlayer = passState?.nextTurnPlayer || players[passIndex + 1] || null;
  const isLastPlayer = passIndex + 1 >= totalPlayers;

  const isQuestion = room?.settings?.gameType === 'question_imposter';
  const needsClueInput = !isQuestion && room?.settings?.clueBoxEnabled !== false;
  const needsInput = isQuestion || needsClueInput;

  const [hasFlipped, setHasFlipped] = useState(false);
  const [isFlipped, setIsFlipped] = useState(false);
  const [clue, setClue] = useState('');
  const [answer, setAnswer] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const qType = privateInfo?.questionType;
  const min = privateInfo?.min;
  const max = privateInfo?.max;
  const isNumericType =
    qType === 'number' || qType === 'range' || qType === 'rating' || qType === 'year';

  function handleFlipChange(flipped) {
    setIsFlipped(flipped);
    if (flipped) setHasFlipped(true);
  }

  function handleNextPlayer() {
    if (!hasFlipped) {
      addToast(`Let ${currentTurnPlayer?.name || 'the player'} flip their card first.`, 'error');
      return;
    }

    let payload = {};
    if (isQuestion) {
      const trimmed = answer.trim();
      if (!trimmed) {
        addToast('Enter your answer before passing the device.', 'error');
        return;
      }
      if (isNumericType && min !== undefined && max !== undefined) {
        const num = parseFloat(trimmed);
        if (Number.isNaN(num)) {
          addToast('Enter a valid number.', 'error');
          return;
        }
        if (num < min || num > max) {
          addToast(`Enter a number between ${min} and ${max}.`, 'error');
          return;
        }
      }
      payload = { answer: trimmed };
    } else if (needsClueInput) {
      const trimmed = clue.trim();
      if (!trimmed) {
        addToast('Enter a short clue before passing the device.', 'error');
        return;
      }
      if (trimmed.split(/\s+/).length > 3) {
        addToast('Keep your clue to 1–3 words.', 'error');
        return;
      }
      payload = { clue: trimmed };
    }

    if (onLocalPassNext) {
      onLocalPassNext(payload);
      return;
    }

    setSubmitting(true);
    socket.emit(
      'pass_next_player',
      { code, playerId: myPlayerId, ...payload },
      (res) => {
        setSubmitting(false);
        if (res?.ok) {
          if (res.done && onClearPrivateInfo) onClearPrivateInfo();
        } else if (res?.error) {
          addToast(res.error, 'error');
        }
      }
    );
  }

  const nextLabel = isLastPlayer
    ? (isQuestion ? 'Lock answer & reveal all →' : 'Hide card & start discussion →')
    : `Hide card & pass to ${nextTurnPlayer?.name || 'next player'} →`;

  return (
    <>
      <div className="timer-banner">
        <div className="timer-banner-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Avatar player={currentTurnPlayer} />
            <div>
              <div className="eyebrow">
                PLAYER {passIndex + 1} OF {totalPlayers}
              </div>
              <div style={{ fontSize: 13, fontWeight: 700, marginTop: 2 }}>
                {currentTurnPlayer?.name}&apos;s turn
              </div>
            </div>
          </div>
          <div className="pass-dots" aria-hidden="true">
            {players.map((p, i) => (
              <span
                key={p.id}
                className={`pass-dot ${i < passIndex ? 'done' : i === passIndex ? 'active' : ''}`}
              />
            ))}
          </div>
        </div>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${Math.round(((passIndex + 1) / Math.max(1, totalPlayers)) * 100)}%` }}
          />
        </div>
      </div>

      {/* Key forces fresh unflipped card for each player so the next player's secret never flashes */}
      <SecretFlipCard
        key={currentTurnPlayer?.id || passIndex}
        privateInfo={privateInfo}
        player={currentTurnPlayer}
        onFlipChange={handleFlipChange}
      />

      {needsInput && hasFlipped && (
        <div className="phase-card">
          <div className="eyebrow">
            {isQuestion ? `${currentTurnPlayer?.name}'S ANSWER` : `${currentTurnPlayer?.name}'S CLUE`}
          </div>
          <h3 style={{ marginTop: 6 }}>
            {isQuestion ? 'Lock in your answer.' : 'Drop a 1–3 word clue.'}
          </h3>
          <p>
            {isQuestion
              ? 'Tap the card again to hide your question, type your answer, then pass the device.'
              : 'Do not enter the secret word itself.'}
          </p>

          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="passInput">
              {isQuestion
                ? `Your answer${isNumericType && min !== undefined && max !== undefined ? ` (${min}–${max})` : ''}`
                : 'Your clue (1–3 words)'}
            </label>
            <div className="input-wrap">
              <input
                id="passInput"
                autoComplete="off"
                type={isQuestion && isNumericType ? 'number' : 'text'}
                min={isQuestion && isNumericType ? min : undefined}
                max={isQuestion && isNumericType ? max : undefined}
                maxLength={isQuestion ? 60 : 30}
                placeholder={
                  isQuestion
                    ? (isNumericType && min !== undefined ? `Enter a number (${min}–${max})` : 'Type your answer...')
                    : 'One word or short phrase...'
                }
                value={isQuestion ? answer : clue}
                onChange={e => (isQuestion ? setAnswer(e.target.value) : setClue(e.target.value))}
                onKeyDown={e => e.key === 'Enter' && handleNextPlayer()}
              />
              {(isQuestion ? answer : clue) && (
                <button
                  type="button"
                  className="input-clear-btn"
                  onClick={() => (isQuestion ? setAnswer('') : setClue(''))}
                  aria-label="Clear input"
                  title="Clear"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="phase-card center" style={{ marginTop: 15 }}>
        {!hasFlipped ? (
          <p style={{ marginBottom: 0 }}>
            Hand the device to <strong>{currentTurnPlayer?.name}</strong> and tap the card above to peek.
          </p>
        ) : (
          <>
            {isFlipped && (
              <p style={{ marginBottom: 12 }}>
                Tap the card to hide it, or tap below to hide and pass to{' '}
                <strong>{isLastPlayer ? 'the group' : nextTurnPlayer?.name}</strong>.
              </p>
            )}
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handleNextPlayer}
              disabled={
                submitting ||
                (isQuestion && !answer.trim()) ||
                (needsClueInput && !clue.trim())
              }
            >
              {submitting ? 'Passing...' : nextLabel}
            </button>
          </>
        )}
      </div>
    </>
  );
}
