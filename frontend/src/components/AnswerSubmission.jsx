import { useState, useEffect } from 'react';
import socket from '../socket/socket';
import { SecretFlipCard } from './PrivateInfo';

export default function AnswerSubmission({
  room,
  myPlayerId,
  code,
  addToast,
  submittedCount,
  privateInfo,
  onLocalSubmitAnswer,
}) {
  const [answer, setAnswer] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);

  const qType = privateInfo?.questionType;
  const min = privateInfo?.min;
  const max = privateInfo?.max;
  const isNumericType =
    qType === 'number' || qType === 'range' || qType === 'rating' || qType === 'year';

  useEffect(() => {
    const onErr = () => {
      setLoading(false);
      setSubmitted(false);
    };
    socket.on('error', onErr);
    return () => socket.off('error', onErr);
  }, []);

  function handleSubmit() {
    const trimmed = answer.trim();
    if (!trimmed) {
      addToast('Add your answer first.', 'error');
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

    if (onLocalSubmitAnswer) {
      onLocalSubmitAnswer(trimmed);
      setSubmitted(true);
      return;
    }

    setLoading(true);
    socket.emit('submit_answer', { code, playerId: myPlayerId, answer: trimmed });
    setSubmitted(true);
    setLoading(false);
  }

  return (
    <>
      <SecretFlipCard privateInfo={privateInfo} />

      {submitted ? (
        <div className="phase-card center">
          <div style={{ fontSize: 34, marginBottom: 6 }}>✅</div>
          <h3>Answer locked in.</h3>
          <p>
            Your answer: <strong>&ldquo;{answer}&rdquo;</strong>
          </p>
          <div className="waiting" style={{ justifyContent: 'center', marginTop: 14 }}>
            <i className="pulse" />
            <span>
              Waiting for everyone ({submittedCount.submitted} / {submittedCount.total || room.players.length})
            </span>
          </div>
        </div>
      ) : (
        <div className="phase-card">
          <div className="eyebrow">YOUR TURN</div>
          <h3 style={{ marginTop: 6 }}>What&apos;s your answer?</h3>
          <p>Tap the card above to peek at your prompt, then lock in your answer privately.</p>

          <div className="field" style={{ marginTop: 12 }}>
            <label htmlFor="answerInput">
              Your answer
              {isNumericType && min !== undefined && max !== undefined ? ` (${min}–${max})` : ''}
            </label>
            <div className="input-wrap">
              <input
                id="answerInput"
                autoComplete="off"
                type={isNumericType ? 'number' : 'text'}
                min={isNumericType ? min : undefined}
                max={isNumericType ? max : undefined}
                maxLength={60}
                placeholder={isNumericType && min !== undefined ? `Enter a number (${min}–${max})` : 'Type your answer...'}
                value={answer}
                onChange={e => setAnswer(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSubmit()}
              />
              {answer && (
                <button
                  type="button"
                  className="input-clear-btn"
                  onClick={() => setAnswer('')}
                  aria-label="Clear answer"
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
            style={{ marginTop: 16 }}
            onClick={handleSubmit}
            disabled={loading || !answer.trim()}
          >
            {loading ? 'Submitting...' : 'Lock in answer →'}
          </button>
        </div>
      )}
    </>
  );
}
