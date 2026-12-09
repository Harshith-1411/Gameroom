import { Avatar } from './AppShell';

export default function AnswerReveal({ room, answers, isHost, advance }) {
  const isSingleDevice = room?.settings?.deviceMode === 'single';
  return (
    <div className="phase-card">
      <div className="eyebrow">THE REVEAL</div>
      <h2 style={{ fontSize: 30 }}>Everyone has spoken.</h2>
      <p>Take a look at everyone&apos;s answers before the real question is revealed.</p>

      <div className="clue-list">
        {answers.map((a, i) => (
          <div key={a.playerId || i} className="clue-row">
            <Avatar color={a.playerColor?.hex} name={a.playerName || '?'} />
            <strong>{a.playerName}</strong>
            <span className="clue-val">{a.answer}</span>
          </div>
        ))}
      </div>

      <div className="notice" style={{ marginBottom: 16 }}>
        {isSingleDevice
          ? '🤔 Next: reveal the real question and discuss who got the odd prompt.'
          : '🤔 Next: reveal the real question and vote directly from these rows.'}
      </div>

      {isHost || isSingleDevice ? (
        <button type="button" className="btn btn-primary btn-block" onClick={advance}>
          {isSingleDevice ? 'Reveal real question & discuss' : 'Reveal real question & vote'}{' '}
          <span>→</span>
        </button>
      ) : (
        <div className="waiting" style={{ justifyContent: 'center' }}>
          <i className="pulse" />
          <span>Waiting for host to reveal the real question...</span>
        </div>
      )}
    </div>
  );
}
