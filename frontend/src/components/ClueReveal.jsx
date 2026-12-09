import { Avatar } from './AppShell';

export default function ClueReveal({ clues, isHost, advance }) {
  return (
    <div className="phase-card">
      <div className="eyebrow">THE REVEAL</div>
      <h2 style={{ fontSize: 30 }}>Clues are on the table.</h2>
      <p>Read between the lines. Does anyone sound a little off?</p>

      <div className="clue-list">
        {clues.map((c, i) => (
          <div key={c.playerId || i} className="clue-row">
            <Avatar color={c.playerColor?.hex} name={c.playerName || '?'} />
            <strong>{c.playerName || 'Player'}</strong>
            <span className="clue-val">&ldquo;{c.clue}&rdquo;</span>
          </div>
        ))}
      </div>

      {isHost ? (
        <button type="button" className="btn btn-primary btn-block" onClick={advance}>
          Continue to voting <span>→</span>
        </button>
      ) : (
        <div className="waiting" style={{ justifyContent: 'center' }}>
          <i className="pulse" />
          <span>Waiting for host to start voting...</span>
        </div>
      )}
    </div>
  );
}
