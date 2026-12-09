export default function QuestionReveal({ data, isHost, advance }) {
  return (
    <>
      <div className="secret-card">
        <div className="eyebrow">THE REAL QUESTION</div>
        <div
          className="secret-word"
          style={{ fontSize: 27, lineHeight: 1.25, letterSpacing: '-0.8px' }}
        >
          {data?.mainQuestion || 'Loading...'}
        </div>
        {data?.theme && (
          <p style={{ marginBottom: 6, textTransform: 'uppercase', letterSpacing: 1.2, fontSize: 10 }}>
            THEME · {data.theme}
          </p>
        )}
        <p>Now the answers make sense... or do they?</p>
      </div>

      {isHost ? (
        <button type="button" className="btn btn-primary btn-block" onClick={advance}>
          Discuss with your friends <span>→</span>
        </button>
      ) : (
        <div className="waiting" style={{ justifyContent: 'center', marginTop: 18 }}>
          <i className="pulse" />
          <span>Waiting for host to start discussion...</span>
        </div>
      )}
    </>
  );
}
