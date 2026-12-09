import { useNavigate } from 'react-router-dom';

export default function Home() {
  const navigate = useNavigate();

  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">YOUR NEXT GAME NIGHT STARTS HERE</div>
          <h1>
            Trust no one.
            <br />
            <em>Question</em> everyone.
          </h1>
          <p className="lead">
            The party game where your best friends become your biggest suspects. Get in a room, keep a straight face, and let the chaos begin.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => navigate('/create')}>
              ＋ Create a game
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/join')}>
              Join with code <span>↗</span>
            </button>
          </div>
          <div className="hero-note">
            ✦ No accounts. No downloads. <span>•</span> Just your crew and a little suspicion.
          </div>
        </div>

        <div className="hero-art" aria-label="Illustration of the Plot Twist game">
          <div className="art-orbit" />
          <div className="float-chip one">
            🕵️ <b>Who&apos;s bluffing?</b>
          </div>
          <div className="game-card-art">
            <div className="art-top">
              <span>THE PARTY STARTER</span>
              <span>✦ 01</span>
            </div>
            <div>
              <div className="art-stamp">?</div>
              <div className="art-word">
                PLOT
                <br />
                <span>TWIST.</span>
              </div>
            </div>
            <div className="art-bottom">
              <div className="mini-avatars">
                <i className="mini-avatar" style={{ background: '#5c83e8' }}>R</i>
                <i className="mini-avatar" style={{ background: '#916ceb' }}>A</i>
                <i className="mini-avatar" style={{ background: '#63b985' }}>S</i>
                <i className="mini-avatar" style={{ background: '#f0a14b' }}>P</i>
              </div>
              <small>4+ PLAYERS</small>
            </div>
          </div>
          <div className="float-chip two">
            ⚡ <b>One room. Zero trust.</b>
          </div>
        </div>
      </section>

      <div className="section-head">
        <div>
          <div className="eyebrow">PICK YOUR POISON</div>
          <h2>Two ways to cause chaos.</h2>
        </div>
      </div>

      <section className="game-grid">
        <button
          type="button"
          className="game-tile"
          onClick={() => navigate('/create?game=word_imposter')}
        >
          <div className="game-icon word" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 28 28" fill="none">
              <rect x="4" y="3" width="20" height="22" rx="5" fill="#7057e8" />
              <circle cx="14" cy="12" r="4" fill="#d9f36a" />
              <path d="M12.3 15.2L11.5 20.5H16.5L15.7 15.2H12.3Z" fill="#d9f36a" />
              <circle cx="14" cy="12" r="1.5" fill="#242334" />
            </svg>
          </div>
          <div>
            <h3>Word Imposter</h3>
            <p>One secret word. One person who doesn&apos;t know it. Can they blend in?</p>
          </div>
          <span className="tile-arrow">↗</span>
        </button>

        <button
          type="button"
          className="game-tile"
          onClick={() => navigate('/create?game=question_imposter')}
        >
          <div className="game-icon question" aria-hidden="true">
            <svg width="30" height="30" viewBox="0 0 28 28" fill="none">
              <rect x="3" y="4" width="15" height="13" rx="4.5" fill="#242334" />
              <path d="M7 17L5.5 20.5L10.5 17H7Z" fill="#242334" />
              <text x="10.5" y="13.5" textAnchor="middle" fill="#d9f36a" fontSize="9.5" fontWeight="800" fontFamily="Space Grotesk, sans-serif">?</text>
              <rect x="12" y="11" width="13" height="12" rx="4" fill="#7057e8" stroke="#f7f6f2" strokeWidth="1.5" />
              <text x="18.5" y="19.5" textAnchor="middle" fill="#ffffff" fontSize="8.5" fontWeight="800" fontFamily="Space Grotesk, sans-serif">!</text>
            </svg>
          </div>
          <div>
            <h3>Question Imposter</h3>
            <p>Similar questions, suspicious answers. Spot the odd one out.</p>
          </div>
          <span className="tile-arrow">↗</span>
        </button>
      </section>
    </>
  );
}
