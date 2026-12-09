import { Avatar } from './AppShell';

export default function RoundResults({
  room,
  myPlayerId,
  result,
  isHost,
  advance,
  onEndGame,
  onLeaveRoom,
}) {
  if (!result) {
    return (
      <div className="phase-card center">
        <div className="spinner" />
        <p>Loading round results...</p>
      </div>
    );
  }

  const {
    normalWin,
    imposterWin,
    imposterWonByGuess,
    allowImposterGuess,
    imposterIds,
    word,
    mainQuestion,
    imposterQuestion,
    scoreChanges,
    scores,
    isLastRound,
    caughtImposters,
  } = result;

  const isSingleDevice = room?.settings?.deviceMode === 'single';
  const isUnlimited = room.settings?.numRounds === 0;
  const guessEnabled = allowImposterGuess ?? (room?.settings?.allowImposterGuess !== false);

  function getPlayerById(id) {
    return room.players.find(p => p.id === id) || scores?.find(s => s.id === id);
  }

  const imposterPlayers = (imposterIds || []).map(id => getPlayerById(id)).filter(Boolean);

  // Use active room.players so players who leave mid-results update immediately
  const activeIds = new Set(room.players.map(p => p.id));
  const sortedScores = [...room.players].sort((a, b) => b.score - a.score);
  const leftPlayers = (scores || []).filter(s => !activeIds.has(s.id));

  let description = 'The imposter(s) slipped through the vote.';
  if (normalWin) {
    if (imposterIds?.length === 0) {
      description = 'Everyone saw through the bluff — there was no imposter!';
    } else if (guessEnabled && imposterWonByGuess === false && caughtImposters?.length > 0) {
      description = 'The imposter was caught and guessed wrong!';
    } else {
      description = 'The group correctly exposed the imposter!';
    }
  } else if (imposterWonByGuess) {
    description = 'The caught imposter guessed the secret word and stole the round!';
  }

  return (
    <>
      <div className={`result-banner ${imposterWin ? 'imposter-win' : ''}`}>
        <div className="trophy">{imposterWin ? '🕵️' : '🏆'}</div>
        <h2>{imposterWin ? 'The imposter wins!' : 'The group got them!'}</h2>
        <p>{description}</p>
      </div>

      <div className="phase-card">
        <div className="eyebrow">
          THE IMPOSTER{imposterPlayers.length === 1 ? '' : 'S'}
        </div>
        <div className="clue-list">
          {imposterPlayers.length > 0 ? (
            imposterPlayers.map(p => (
              <div key={p.id} className="clue-row highlighted">
                <Avatar player={p} />
                <strong>{p.name}</strong>
                <span className="clue-val">Imposter</span>
              </div>
            ))
          ) : (
            <p className="muted" style={{ margin: '4px 0' }}>
              There were no imposters this round.
            </p>
          )}
        </div>

        {word ? (
          <div className="notice">
            🔑 Secret word: <b>{word}</b>
          </div>
        ) : (
          <div className="notice">
            💬 Main question: <b>{mainQuestion}</b>
            {imposterQuestion && (
              <>
                <br />
                🕵️ Imposter question: <b>{imposterQuestion}</b>
              </>
            )}
          </div>
        )}
      </div>

      <div className="phase-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div className="eyebrow">SESSION LEADERBOARD</div>
          <span className="muted" style={{ fontSize: 11, fontWeight: 700 }}>
            {room.players.length} in room
          </span>
        </div>

        <div className="leaderboard">
          {sortedScores.map((pl, i) => {
            const delta = scoreChanges?.[pl.id] || 0;
            return (
              <div
                key={pl.id}
                className={`leader-row ${!isSingleDevice && pl.id === myPlayerId ? 'is-me' : ''}`}
              >
                <span className="rank">{String(i + 1).padStart(2, '0')}</span>
                <Avatar player={pl} />
                <strong>
                  {pl.name}
                  {!isSingleDevice && pl.id === myPlayerId ? ' (you)' : ''}
                </strong>
                {delta > 0 && <span className="delta-pill">+{delta}</span>}
                <b>{pl.score} pts</b>
              </div>
            );
          })}

          {leftPlayers.map(lp => (
            <div
              key={lp.id}
              className="leader-row"
              style={{ opacity: 0.55 }}
            >
              <span className="rank">—</span>
              <Avatar player={lp} />
              <strong>{lp.name} (left)</strong>
              <b>{lp.score} pts</b>
            </div>
          ))}
        </div>

        {isHost ? (
          <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={advance}
            >
              {isLastRound ? 'Finish game' : 'Next round'} <span>→</span>
            </button>

            <div style={{ display: 'flex', gap: 10 }}>
              {isUnlimited && onEndGame && (
                <button
                  type="button"
                  className="btn btn-soft"
                  style={{ flex: 1 }}
                  onClick={onEndGame}
                >
                  End game
                </button>
              )}
              {onLeaveRoom && (
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ flex: 1 }}
                  onClick={onLeaveRoom}
                >
                  Leave room
                </button>
              )}
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 18 }}>
            <div className="waiting" style={{ justifyContent: 'center', marginTop: 0, marginBottom: 14 }}>
              <i className="pulse" />
              <span>
                {isLastRound ? 'Waiting for final results...' : 'Waiting for host to start next round...'}
              </span>
            </div>
            {onLeaveRoom && (
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={onLeaveRoom}
              >
                Leave room
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
