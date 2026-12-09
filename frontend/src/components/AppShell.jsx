import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

function initials(name = '') {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts.map(p => p[0]).join('').slice(0, 2).toUpperCase();
}

export function Avatar({ player, color, name, className = '' }) {
  const displayName = name || player?.name || '?';
  const bg = color || player?.color?.hex || '#7057e8';
  return (
    <div className={`avatar ${className}`.trim()} style={{ background: bg }} aria-hidden="true">
      {initials(displayName)}
    </div>
  );
}

export function PageTop({ label = 'Back', onBack, tag = 'PLOT TWIST ✦' }) {
  return (
    <div className="page-top">
      <button type="button" className="back-link" onClick={onBack}>
        ← {label}
      </button>
      <span className="eyebrow">{tag}</span>
    </div>
  );
}

const GUIDE_DECKS = {
  word: {
    label: 'Word Imposter',
    cards: [
      {
        step: '01',
        emoji: '📱',
        title: 'Pick a mode & add players',
        body: 'Choose Single Device (pass one phone around and tap Add player) or Multi-Device (share the 5-letter room code so everyone joins on their own phone).',
        tip: 'Tap any player name in a Single Device lobby to rename them.',
      },
      {
        step: '02',
        emoji: '🃏',
        title: 'Flip your secret card',
        body: 'Normal players see the same secret word and theme. The Imposter sees only the theme — not the word! Tap the card again to hide it before passing the device.',
        tip: 'Keep a straight face so nobody spots your reaction.',
      },
      {
        step: '03',
        emoji: '🗣️',
        title: 'Discuss & drop subtle clues',
        body: 'Talk face-to-face or drop a 1–3 word clue. Prove you know the secret word without making it too obvious for the Imposter to copy.',
        tip: 'Never say the secret word itself as a clue!',
      },
      {
        step: '04',
        emoji: '🗳️',
        title: 'Vote out the suspect',
        body: 'In Single Device mode, discuss together and cast 1 group vote for the suspect (or No Imposter). In Multi-Device mode, everyone votes privately.',
        tip: 'Zero-imposter rounds are possible — watch out for No Imposter!',
      },
      {
        step: '05',
        emoji: '🎯',
        title: 'Final comeback guess',
        body: 'If the Imposter is caught and the Final Guess option is enabled, they get one shot to guess the secret word and steal the round. Otherwise, the crew wins +1 pt each!',
        tip: 'You can turn Final Guess on or off when creating a room.',
      },
    ],
  },
  question: {
    label: 'Question Imposter',
    cards: [
      {
        step: '01',
        emoji: '📱',
        title: 'Set up your crew',
        body: 'Pick Single Device (Pass & Play) or Multi-Device, select your question themes, and add everyone to the lobby.',
        tip: 'Works with 2+ players, best with 3 or more!',
      },
      {
        step: '02',
        emoji: '💭',
        title: 'Answer your secret prompt',
        body: 'Flip your card to see your question and lock in an answer. Most players get the main question — the Imposter gets a subtly different prompt without being told!',
        tip: 'Wait until you pass the device before showing the group.',
      },
      {
        step: '03',
        emoji: '👀',
        title: 'Reveal all answers first',
        body: 'Everyone’s answers appear together on screen BEFORE the real question is revealed. Watch who starts sweating when the numbers or words look wildly different.',
        tip: 'No peeking at anyone’s phone during answer turns!',
      },
      {
        step: '04',
        emoji: '⚡',
        title: 'Unveil the real question & debate',
        body: 'Now the true main question appears! Suddenly one answer won’t quite fit — discuss out loud and grill whoever sounds suspicious.',
        tip: 'Imposters have to bluff and defend their answer live.',
      },
      {
        step: '05',
        emoji: '🏆',
        title: 'Vote & score points',
        body: 'Vote out who you think had the odd question. Catch the Imposter and all normal players earn +1 point; if the Imposter survives, they take the point!',
        tip: 'Highest score across all rounds takes the crown.',
      },
    ],
  },
};

export default function AppShell({ children, isConnected, isLocalDemo, isSingleDevice, onBrandClick }) {
  const navigate = useNavigate();
  const [showHelp, setShowHelp] = useState(false);
  const [guideTab, setGuideTab] = useState('word');
  const [cardIdx, setCardIdx] = useState(0);

  function handleBrandClick(e) {
    e.preventDefault();
    if (onBrandClick) {
      onBrandClick();
    } else {
      navigate('/');
    }
  }

  function openHelp() {
    setCardIdx(0);
    setShowHelp(true);
  }

  function switchDeck(tab) {
    setGuideTab(tab);
    setCardIdx(0);
  }

  const deck = GUIDE_DECKS[guideTab] || GUIDE_DECKS.word;
  const activeCard = deck.cards[cardIdx] || deck.cards[0];

  const statusLabel = isSingleDevice
    ? 'PASS & PLAY'
    : isLocalDemo
      ? 'LOCAL DEMO'
      : isConnected
        ? 'PARTY MODE'
        : 'OFFLINE';

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="/" onClick={handleBrandClick} aria-label="Plot Twist home">
          <span className="brand-mark">
            <span />
            <span />
            <span />
          </span>
          <span>
            plot<span className="brand-accent">twist</span>
          </span>
        </a>

        <div className="topbar-right">
          <span className={`online-pill ${!isConnected && !isLocalDemo && !isSingleDevice ? 'offline' : ''}`}>
            <i />
            {statusLabel}
          </span>
          <button
            type="button"
            className="icon-button"
            onClick={openHelp}
            aria-label="How to play"
          >
            ?
          </button>
        </div>
      </header>

      <main className="main-content" aria-live="polite">
        {children}
      </main>

      <footer className="footer">
        <span>GOOD FRIENDS. BAD LIARS. GREAT STORIES.</span>
        <span><b>✦</b></span>
      </footer>

      {showHelp && (
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="help-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowHelp(false);
          }}
        >
          <div className="modal how-modal">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div className="eyebrow">HOW IT WORKS</div>
              <button
                type="button"
                className="remove-bot-btn"
                onClick={() => setShowHelp(false)}
                aria-label="Close guide"
                style={{ fontSize: 18, lineHeight: 1 }}
              >
                ×
              </button>
            </div>

            <h2 id="help-title" style={{ fontSize: 26, margin: '8px 0 14px' }}>
              Learn in 5 quick cards.
            </h2>

            <div className="segmented" style={{ marginBottom: 16 }}>
              <button
                type="button"
                className={guideTab === 'word' ? 'active' : ''}
                onClick={() => switchDeck('word')}
              >
                Word Imposter
              </button>
              <button
                type="button"
                className={guideTab === 'question' ? 'active' : ''}
                onClick={() => switchDeck('question')}
              >
                Question Imposter
              </button>
            </div>

            <div className="flashcard">
              <div className="flashcard-top">
                <span className="flashcard-num">STEP {activeCard.step} / 0{deck.cards.length}</span>
                <span className="flashcard-emoji" aria-hidden="true">{activeCard.emoji}</span>
              </div>
              <h3>{activeCard.title}</h3>
              <p className="flashcard-body">{activeCard.body}</p>
              <div className="flashcard-tip">
                <strong>Tip:</strong> {activeCard.tip}
              </div>
            </div>

            <div className="flashcard-steps" role="tablist" aria-label="Guide steps">
              {deck.cards.map((c, idx) => (
                <button
                  key={c.step}
                  type="button"
                  role="tab"
                  aria-selected={idx === cardIdx}
                  className={`flashcard-step-pill ${idx === cardIdx ? 'active' : ''}`}
                  onClick={() => setCardIdx(idx)}
                >
                  {idx + 1}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ flex: 1 }}
                disabled={cardIdx === 0}
                onClick={() => setCardIdx(i => Math.max(0, i - 1))}
              >
                ← Prev
              </button>
              {cardIdx < deck.cards.length - 1 ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 2 }}
                  onClick={() => setCardIdx(i => Math.min(deck.cards.length - 1, i + 1))}
                >
                  Next card ({cardIdx + 2}/{deck.cards.length}) →
                </button>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  style={{ flex: 2 }}
                  onClick={() => setShowHelp(false)}
                >
                  Got it — let&apos;s play! ✓
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
