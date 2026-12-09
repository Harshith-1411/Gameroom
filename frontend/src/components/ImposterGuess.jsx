import { useState, useEffect } from 'react';
import socket from '../socket/socket';
import { Avatar } from './AppShell';

export default function ImposterGuess({
  room,
  myPlayerId,
  code,
  addToast,
  hasCaughtMe,
  privateInfo,
  imposterCaughtData,
  imposterGuessData,
  onLocalSubmitGuess,
}) {
  const [guess, setGuess] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const isSingleDevice = (imposterGuessData?.deviceMode ?? room?.settings?.deviceMode) === 'single';
  const caughtSinglePlayer = imposterCaughtData?.caughtImposter || imposterGuessData?.caughtImposters?.[0] || null;
  const canSubmitGuess = isSingleDevice ? Boolean(caughtSinglePlayer) : hasCaughtMe;
  const guesserId = isSingleDevice ? caughtSinglePlayer?.id : myPlayerId;

  useEffect(() => {
    const onErr = () => setSubmitted(false);
    socket.on('error', onErr);
    return () => socket.off('error', onErr);
  }, []);

  function handleSubmitGuess() {
    const trimmed = guess.trim();
    if (!trimmed) {
      addToast('Enter your guess.', 'error');
      return;
    }

    if (onLocalSubmitGuess) {
      onLocalSubmitGuess(trimmed, guesserId);
      setSubmitted(true);
      return;
    }

    socket.emit('submit_imposter_guess', { code, playerId: guesserId, guess: trimmed });
    setSubmitted(true);
  }

  const hintTheme =
    imposterCaughtData?.theme ||
    imposterGuessData?.theme ||
    privateInfo?.theme;
  const yourClue = imposterCaughtData?.yourClue;
  const tableClues = imposterCaughtData?.clues || imposterGuessData?.clues || [];

  if (canSubmitGuess && !submitted) {
    return (
      <>
        <div className="secret-card imposter-card">
          <div className="role-icon">😳</div>
          <div className="eyebrow">ONE LAST CHANCE</div>
          <h2>
            {isSingleDevice && caughtSinglePlayer
              ? `${caughtSinglePlayer.name} was caught!`
              : 'You were caught!'}
          </h2>
          <p>
            {isSingleDevice && caughtSinglePlayer
              ? `Pass the device to ${caughtSinglePlayer.name} to guess the secret word and steal the win.`
              : 'Guess the secret word to steal the win.'}
          </p>
          {hintTheme && (
            <div
              className="secret-word"
              style={{ fontSize: 28, textTransform: 'capitalize', margin: '18px 0 6px' }}
            >
              {hintTheme}
            </div>
          )}
          {hintTheme && <p>CATEGORY HINT YOU RECEIVED</p>}
        </div>

        {(yourClue || tableClues.length > 0) && (
          <div className="phase-card">
            <div className="eyebrow">CLUES FROM THIS ROUND</div>
            {yourClue && (
              <div className="notice" style={{ marginTop: 10 }}>
                💡 Clue you gave: <b>&ldquo;{yourClue}&rdquo;</b>
              </div>
            )}
            {tableClues.length > 0 && (
              <div className="clue-list" style={{ marginBottom: 0 }}>
                {tableClues.map((c, i) => (
                  <div key={c.playerId || i} className="clue-row">
                    <Avatar color={c.playerColor?.hex} name={c.playerName || '?'} />
                    <strong>{c.playerName || 'Player'}</strong>
                    <span className="clue-val">&ldquo;{c.clue}&rdquo;</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="phase-card">
          <div className="field">
            <label htmlFor="guessInput">Your final guess</label>
            <div className="input-wrap">
              <input
                id="guessInput"
                autoComplete="off"
                placeholder="Enter the secret word..."
                value={guess}
                onChange={e => setGuess(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleSubmitGuess()}
                autoFocus
              />
              {guess && (
                <button
                  type="button"
                  className="input-clear-btn"
                  onClick={() => setGuess('')}
                  aria-label="Clear guess"
                  title="Clear"
                >
                  ×
                </button>
              )}
            </div>
          </div>
          <p style={{ fontSize: 11, marginTop: 10 }}>
            Not case-sensitive — uppercase or lowercase both work.
          </p>
          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ marginTop: 12 }}
            onClick={handleSubmitGuess}
            disabled={!guess.trim()}
          >
            Make my guess →
          </button>
        </div>
      </>
    );
  }

  if (canSubmitGuess && submitted) {
    return (
      <div className="phase-card center">
        <div style={{ fontSize: 38, marginBottom: 8 }}>⏳</div>
        <h2>Guess locked in.</h2>
        <p>Waiting for the final round results...</p>
      </div>
    );
  }

  return (
    <div className="phase-card center">
      <div style={{ fontSize: 38, marginBottom: 8 }}>😬</div>
      <h2>The imposter was caught!</h2>
      <p>The caught imposter(s) have one last chance to guess the secret word.</p>

      {(imposterGuessData?.caughtImposters || []).length > 0 && (
        <div className="clue-list" style={{ textAlign: 'left' }}>
          {imposterGuessData.caughtImposters.map(p => (
            <div key={p.id} className="clue-row highlighted">
              <Avatar color={p.color?.hex} name={p.name || '?'} />
              <strong>{p.name}</strong>
              <span className="clue-val">Guessing...</span>
            </div>
          ))}
        </div>
      )}

      <div className="waiting" style={{ justifyContent: 'center' }}>
        <i className="pulse" />
        <span>Waiting for final guess...</span>
      </div>
    </div>
  );
}
