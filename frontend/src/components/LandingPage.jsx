import React from "react";
import "./LandingPage.css";

export function LandingPage({ onStart }) {
  return (
    <div className="landing-layout">
      {/* Navigation */}
      <nav className="landing-nav">
        <div className="nav-logo">Proxa</div>
        <div className="nav-links">
          <a href="#">Documentation</a>
          <a href="#">Examples</a>
          <a href="#">GitHub</a>
          <button className="nav-signin" onClick={onStart}>Start Building</button>
        </div>
      </nav>

      {/* Hero Section */}
      <section className="hero-section">
        <div className="hero-badge">
          Introducing Proxa Avatar Engine with sub-200ms latency <span>✧</span>
        </div>
        <h1 className="hero-title">
          Real-time conversational avatars for<br />
          <span className="hero-title-muted">your React apps</span>
        </h1>
        <div className="hero-actions">
          <button className="btn-primary" onClick={onStart}>View Documentation</button>
          <button className="btn-secondary" onClick={onStart}>Try Demo</button>
        </div>

        <div className="avatar-carousel">
          <div className="avatar-card">
            <img src="/avatar_man_1778836013936.png" alt="Avatar 1" />
          </div>
          <div className="avatar-card">
            <img src="/avatar_woman_1778836034217.png" alt="Avatar 2" />
          </div>
          <div className="avatar-card">
            <img src="/avatar_black_woman_1778836049074.png" alt="Avatar 3" />
          </div>
          <div className="avatar-card">
            <img src="/avatar_older_man_1778836093337.png" alt="Avatar 4" />
          </div>
        </div>
      </section>

      {/* Feature Section */}
      <section className="feature-section">
        <div className="feature-text">
          <h2><span className="bold-text">Drop-in React component.</span> Streaming Claude, Kokoro TTS, and phoneme-timed visemes.</h2>
          <button className="btn-primary start-building" onClick={onStart}>Try Interactive Demo</button>

          <div className="feature-tabs">
            <div className="tab active">
              <h3>Ultra-low Latency</h3>
              <p>Optimized pipeline with Web Speech / Whisper, streaming LLM, and fast TTS for seamless real-time conversation.</p>
            </div>
            <div className="tab">
              <h3>Barge-in Support</h3>
            </div>
            <div className="tab">
              <h3>Plug-and-play Component</h3>
            </div>
          </div>
        </div>
        
        <div className="feature-visual">
          <div className="visual-container">
            <div className="stats-overlay">
              <p>Engine: <span className="highlight-orange">Proxa Avatar Engine</span></p>
              <p>LLM: <span className="highlight-orange">Claude 3.5 Haiku</span></p>
              <p>TTS: <span className="highlight-orange">Kokoro TTS</span></p>
              <p>STT: <span className="highlight-orange">Deepgram / Whisper</span></p>
              <p>Visemes: <span className="highlight-orange">Phoneme-timed</span></p>
              <p>Barge-in: <span className="highlight-orange">Enabled</span></p>
              <p>Latency: <span className="highlight-orange">Sub-200ms</span></p>
            </div>
            <img className="main-tracking-img" src="/face_tracking_1778836110009.png" alt="AI Face Tracking" />
            <div className="video-thumb">
              <img src="/sophie_thumb_1778836128489.png" alt="Talk with Avatar" />
              <div className="thumb-label">
                <span className="play-icon">▶</span> Talk with Proxa
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Performance Section */}
      <section className="performance-section">
        <div className="perf-header">
          <div className="perf-title-col">
            <h2><span className="bold-text">Powered by Proxa.</span> The most responsive open-source avatar component.</h2>
            <button className="btn-primary dark-btn" onClick={onStart}>View on GitHub</button>
            <div className="stat-large">
              <span className="stat-num">24<span className="percent">%</span></span>
              <p>better overall experience<br/>than the nearest competitor</p>
            </div>
          </div>
          <div className="perf-chart-col">
            <div className="chart-tabs">
              <button className="chart-tab active">End-to-End Latency</button>
              <button className="chart-tab">STT Speed</button>
              <button className="chart-tab">LLM TTFT</button>
              <button className="chart-tab">TTS Speed</button>
            </div>
            <div className="bar-chart">
              <div className="bar-row">
                <span className="bar-label">Proxa</span>
                <div className="bar anam-bar"></div>
              </div>
              <div className="bar-row">
                <span className="bar-label">Comp A</span>
                <div className="bar other-bar" style={{width: '60%'}}></div>
              </div>
              <div className="bar-row">
                <span className="bar-label">Comp B</span>
                <div className="bar other-bar" style={{width: '50%'}}></div>
              </div>
              <div className="bar-row">
                <span className="bar-label">Comp C</span>
                <div className="bar other-bar" style={{width: '40%'}}></div>
              </div>
            </div>
            <p className="chart-caption">Proxa Avatar Engine achieves state-of-the-art responsiveness through highly optimized <span className="highlight-orange">audio streaming and phoneme processing</span>.</p>
          </div>
        </div>

        <div className="latency-footer">
          <div className="latency-text">
            <h2><span className="bold-text">Sub-200ms latency.</span><br/><span className="latency-muted">Our avatars respond faster than you blink.</span></h2>
          </div>
          <div className="latency-stats">
            <div className="stat-large">
              <span className="stat-num">33<span className="percent">%</span></span>
              <p>faster than next-<br/>best competitor</p>
            </div>
            <div className="stat-large">
              <span className="stat-num">180<span className="percent">ms</span></span>
              <p>avg. agent<br/>response</p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
