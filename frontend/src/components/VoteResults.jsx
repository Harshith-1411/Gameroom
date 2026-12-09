import { Avatar } from './AppShell';

export default function VoteResults({ room, voteData, onLocalContinue }) {
  if (!voteData) {
    return (
      <div className="phase-card center">
        <div className="spinner" />
        <p>Tallying votes...</p>
      </div>
    );
  }

  const { votes, voteCounts, noImposterVotes, votedOut } = voteData;
  const isSingleDevice = (voteData.deviceMode ?? room?.settings?.deviceMode) === 'single';

  function getPlayerById(id) {
    return room.players.find(p => p.id === id);
  }

  function getVoteLabel(v) {
    if (v === 'no_imposter') return 'No Imposter';
    const p = getPlayerById(v);
    return p ? p.name : v;
  }

  const votedOutPlayer = votedOut?.[0] ? getPlayerById(votedOut[0]) : null;

  return (
    <>
      <div className="phase-card">
        <div className="eyebrow">{isSingleDevice ? 'GROUP DECISION' : 'VOTE TALLY'}</div>
        <h3>{isSingleDevice ? 'The group has voted.' : 'The votes are in.'}</h3>

        {isSingleDevice ? (
          <div className="clue-list">
            {votedOutPlayer ? (
              <div className="clue-row highlighted">
                <Avatar player={votedOutPlayer} name={votedOutPlayer.name} />
                <strong>{votedOutPlayer.name}</strong>
                <span className="clue-val">Voted out by the group</span>
              </div>
            ) : (
              <div className="clue-row">
                <div className="avatar" style={{ background: '#aaa8b5' }}>Ø</div>
                <strong>No Imposter</strong>
                <span className="clue-val">Group decision</span>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="clue-list">
              {Object.entries(voteCounts || {})
                .sort(([, a], [, b]) => b - a)
                .map(([pid, count]) => {
                  const player = getPlayerById(pid);
                  const isOut = votedOut?.includes(pid);
                  return (
                    <div key={pid} className={`clue-row ${isOut ? 'highlighted' : ''}`}>
                      <Avatar player={player} name={player?.name || '?'} />
                      <strong>
                        {player?.name || pid}
                        {isOut ? ' · Voted out' : ''}
                      </strong>
                      <span className="clue-val">
                        {count} {count === 1 ? 'vote' : 'votes'}
                      </span>
                    </div>
                  );
                })}

              {noImposterVotes > 0 && (
                <div className="clue-row">
                  <div className="avatar" style={{ background: '#aaa8b5' }}>Ø</div>
                  <strong>No Imposter</strong>
                  <span className="clue-val">
                    {noImposterVotes} {noImposterVotes === 1 ? 'vote' : 'votes'}
                  </span>
                </div>
              )}
            </div>

            <div className="eyebrow" style={{ marginTop: 20 }}>WHO VOTED FOR WHOM</div>
            <div className="clue-list">
              {(votes || []).map((v, i) => (
                <div key={v.playerId || i} className="clue-row">
                  <Avatar color={v.playerColor?.hex} name={v.playerName || '?'} />
                  <strong>{v.playerName}</strong>
                  <span className="clue-val">{(v.votes || []).map(getVoteLabel).join(', ')}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {onLocalContinue ? (
          <button
            type="button"
            className="btn btn-primary btn-block"
            style={{ marginTop: 10 }}
            onClick={onLocalContinue}
          >
            See outcome →
          </button>
        ) : (
          <div className="waiting" style={{ justifyContent: 'center' }}>
            <i className="pulse" />
            <span>Calculating round results...</span>
          </div>
        )}
      </div>
    </>
  );
}
