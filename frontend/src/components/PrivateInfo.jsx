import { useState } from 'react';
import { Avatar } from './AppShell';

export function SecretFlipCard({ privateInfo, player = null, onFlipChange = null }) {
  const [flipped, setFlipped] = useState(false);

  function handleToggle() {
    setFlipped(prev => {
      const next = !prev;
      if (onFlipChange) onFlipChange(next);
      return next;
    });
  }

  const isWordImposter = privateInfo?.gameType === 'word_imposter';
  const isImposter = isWordImposter ? privateInfo?.role === 'imposter' : false;
  const isNumericType =
    privateInfo?.questionType === 'number' ||
    privateInfo?.questionType === 'range' ||
    privateInfo?.questionType === 'rating' ||
    privateInfo?.questionType === 'year';

  return (
    <div className="flip-scene">
      <button
        type="button"
        className={`flip-card ${flipped ? 'flipped' : ''}`}
        onClick={handleToggle}
        aria-pressed={flipped}
        aria-label={flipped ? 'Hide your secret card' : 'Flip card to reveal your secret'}
      >
        {/* Front (face-down) */}
        <div className="flip-face flip-front">
          {player ? (
            <>
              <div style={{ marginBottom: 10 }}>
                <Avatar player={player} />
              </div>
              <div className="eyebrow">PASS DEVICE TO</div>
              <h3>{player.name}</h3>
              <p>Only {player.name} should look. Tap when ready.</p>
              <span className="flip-pill">↻ Tap to flip card</span>
            </>
          ) : (
            <>
              <div style={{ fontSize: 34, marginBottom: 4 }}>🃏</div>
              <div className="eyebrow">SECRET CARD</div>
              <h3>{isWordImposter ? 'Tap to see your word' : 'Tap to see your question'}</h3>
              <p>Make sure nobody else is looking at your phone.</p>
              <span className="flip-pill">↻ Tap to flip</span>
            </>
          )}
        </div>

        {/* Back (revealed) */}
        <div className="flip-face flip-back">
          {!privateInfo ? (
            <div className="secret-card">
              <div className="spinner" />
              <p>Receiving your secret card...</p>
            </div>
          ) : isWordImposter ? (
            <div className={`secret-card ${isImposter ? 'imposter-card' : ''}`}>
              <div className="role-icon">{isImposter ? '🕵️' : '🔐'}</div>
              <div className="eyebrow">
                {player ? `${player.name.toUpperCase()} · ` : ''}
                {isImposter ? 'YOUR SECRET ROLE' : "YOU'RE IN THE KNOW"}
              </div>
              <h2>{isImposter ? 'You are the imposter' : 'You are a normal player'}</h2>
              {isImposter ? (
                <>
                  <p>You don&apos;t know the secret word. Blend in.</p>
                  <div className="secret-word" style={{ textTransform: 'capitalize' }}>
                    {privateInfo.theme}
                  </div>
                  <p>YOUR CATEGORY</p>
                </>
              ) : (
                <>
                  <p>Your secret word is...</p>
                  <div className="secret-word">{privateInfo.word}</div>
                  <p>THEME · {String(privateInfo.theme || '').toUpperCase()}</p>
                </>
              )}
              <span className="flip-pill" style={{ marginTop: 18 }}>↻ Tap to hide</span>
            </div>
          ) : (
            <div className="secret-card">
              <div className="role-icon">💭</div>
              <div className="eyebrow">
                {player ? `${player.name.toUpperCase()} · ` : ''}YOUR PRIVATE QUESTION
              </div>
              <h2 style={{ fontSize: 25 }}>Answer this prompt</h2>
              <div
                className="secret-word"
                style={{ fontSize: 22, lineHeight: 1.28, letterSpacing: '-0.6px' }}
              >
                {privateInfo.question}
              </div>
              {isNumericType && privateInfo.min !== undefined && privateInfo.max !== undefined && (
                <p style={{ marginBottom: 6 }}>
                  Accepted range: {privateInfo.min} – {privateInfo.max}
                </p>
              )}
              <span className="flip-pill" style={{ marginTop: 14 }}>↻ Tap to hide</span>
            </div>
          )}
        </div>
      </button>
    </div>
  );
}

export default function PrivateInfo({ privateInfo, isHost, advance }) {
  return (
    <>
      <SecretFlipCard privateInfo={privateInfo} />

      <div className="notice">
        🤫 Keep this to yourself. Tap the card to peek, then tap again to hide it before talking.
      </div>

      {isHost ? (
        <button
          type="button"
          className="btn btn-primary btn-block"
          style={{ marginTop: 18 }}
          onClick={advance}
        >
          Continue <span>→</span>
        </button>
      ) : (
        <div className="waiting" style={{ justifyContent: 'center', marginTop: 20 }}>
          <i className="pulse" />
          <span>Waiting for host to continue...</span>
        </div>
      )}
    </>
  );
}
