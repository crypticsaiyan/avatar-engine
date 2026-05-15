import React from "react";
import { motion } from "framer-motion";
import { AvatarScene } from "./AvatarScene";
import "./LandingPage.css";

const GITHUB_URL = "https://github.com/HackIndiaXYZ/conversation-ai-hackathon-2026-rtconvai";

export function LandingPage({ onStart }) {
  return (
    <div className="landing-layout">
      {/* Navigation */}
      <motion.nav 
        className="landing-nav"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.6 }}
      >
        <div className="nav-logo">Proxa Avatar Engine</div>
        <div className="nav-links">
          <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub</a>
          <a href={`${GITHUB_URL}/blob/main/ARCHITECTURE.md`} target="_blank" rel="noopener noreferrer">Architecture</a>
          <a href={`${GITHUB_URL}/blob/main/TECHNICAL_APPROACH.md`} target="_blank" rel="noopener noreferrer">Technical Approach</a>
          <motion.button 
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="nav-signin" 
            onClick={onStart}
          >
            Start Demo
          </motion.button>
        </div>
      </motion.nav>

      {/* Hero Section */}
      <section className="hero-section">
        <motion.div 
          className="hero-badge"
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          Conversation AI Hackathon 2026 <span>✧</span> Team RTconvAI
        </motion.div>
        <motion.h1 
          className="hero-title"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          Real-time conversational AI avatars<br />
          <span className="hero-title-muted">with phoneme-timed lip sync</span>
        </motion.h1>
        <motion.div 
          className="hero-actions"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
        >
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn-primary" onClick={onStart}>Try Interactive Demo</motion.button>
          <motion.a
            href={GITHUB_URL}
            target="_blank"
            rel="noopener noreferrer"
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className="btn-secondary"
            style={{ textDecoration: "none", textAlign: "center" }}
          >
            View Source on GitHub
          </motion.a>
        </motion.div>

        <motion.div 
          className="avatar-carousel"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
        >
          {[
            { url: "/avatars/dr_chen.glb", id: "dr_chen", label: "Dr. Chen - Skeptical" },
            { url: "/avatars/dr_morrison.glb", id: "dr_morrison", label: "Dr. Morrison - Thoughtful" },
            { url: "/avatars/dr_patel.glb", id: "dr_patel", label: "Dr. Patel - Engaged" },
            { url: "/avatars/dr_williams.glb", id: "dr_williams", label: "Dr. Williams - Positive" }
          ].map((avatar, index) => (
            <motion.div 
              key={index}
              className="avatar-card"
              initial={{ opacity: 0, x: 50 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.6, delay: 0.5 + index * 0.1 }}
              whileHover={{ y: -10, boxShadow: "0 20px 40px rgba(0,0,0,0.1)" }}
            >
              <AvatarScene avatarUrl={avatar.url} persona={{ id: avatar.id }} />
              <div className="avatar-card-label">{avatar.label}</div>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* Feature Section */}
      <section className="feature-section">
        <motion.div 
          className="feature-text"
          initial={{ opacity: 0, x: -30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6 }}
        >
          <h2><span className="bold-text">Phoneme-timed lip sync.</span> Persona-specific expressions. Sub-300ms warm latency. All in the browser.</h2>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn-primary start-building" onClick={onStart}>Launch Conversation</motion.button>

          <motion.div 
            className="feature-tabs"
            initial="hidden"
            whileInView="visible"
            viewport={{ once: true, margin: "-50px" }}
            variants={{
              visible: {
                transition: {
                  staggerChildren: 0.2
                }
              }
            }}
          >
            <motion.div 
              className="tab active" 
              variants={{ hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0 } }}
              whileHover={{ x: 5 }}
            >
              <h3>Conversational Realism</h3>
              <p>Cartesia word timestamps projected to ARKit 52 blendshapes via a digraph-aware grapheme heuristic. Mouth shapes match phoneme content, not just loudness.</p>
            </motion.div>
            <motion.div 
              className="tab" 
              variants={{ hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0 } }}
              whileHover={{ x: 5 }}
            >
              <h3>Expressive Personas</h3>
              <p>Each HCP has a distinct resting expression (skeptical, engaged, positive, thinking) that stays visible at idle and during speech through a Math.max blend with the viseme map.</p>
            </motion.div>
            <motion.div 
              className="tab" 
              variants={{ hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0 } }}
              whileHover={{ x: 5 }}
            >
              <h3>Barge-in Interruption</h3>
              <p>Dedicated mic VAD during avatar speech. User voice cancels TTS playback within ~150ms, just like interrupting a real person mid-sentence.</p>
            </motion.div>
          </motion.div>
        </motion.div>
        
        <motion.div 
          className="feature-visual"
          initial={{ opacity: 0, x: 30 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, margin: "-100px" }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          <div className="visual-container">
            <video 
              className="main-video" 
              src="/landingdemo.mp4" 
              poster="/face_tracking_1778836110009.png"
              autoPlay 
              loop 
              muted 
              playsInline 
            />
          </div>
        </motion.div>
      </section>

      {/* Performance Section */}
      <section className="performance-section">
        <div className="perf-header">
          <motion.div 
            className="perf-title-col"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6 }}
          >
            <h2><span className="bold-text">Open-source. No vendor lock-in.</span> Every component is swappable: LLM, TTS, STT, avatar rig.</h2>
            <motion.a
              href={GITHUB_URL}
              target="_blank"
              rel="noopener noreferrer"
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              className="btn-primary dark-btn"
              style={{ textDecoration: "none", display: "inline-block", textAlign: "center" }}
            >
              View GitHub Repo
            </motion.a>
            <div className="stat-large">
              <motion.span 
                className="stat-num"
                initial={{ opacity: 0, scale: 0.5 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ type: "spring", stiffness: 100, delay: 0.3 }}
              >
                240<span className="percent">ms</span>
              </motion.span>
              <p>warm p50 latency from mic-release<br/>to first visible mouth movement</p>
            </div>
          </motion.div>
          <motion.div 
            className="perf-chart-col"
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-100px" }}
            transition={{ duration: 0.6, delay: 0.2 }}
          >
            <div className="chart-tabs">
              <button className="chart-tab active">Latency Pipeline</button>
              <button className="chart-tab">Architecture</button>
            </div>
            <div className="bar-chart">
              <div className="bar-row">
                <span className="bar-label">STT</span>
                <motion.div 
                  className="bar anam-bar"
                  initial={{ width: 0 }}
                  whileInView={{ width: "30%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, ease: "easeOut", delay: 0.4 }}
                ></motion.div>
                <span className="bar-value">~130ms</span>
              </div>
              <div className="bar-row">
                <span className="bar-label">LLM</span>
                <motion.div 
                  className="bar anam-bar"
                  initial={{ width: 0 }}
                  whileInView={{ width: "20%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, ease: "easeOut", delay: 0.5 }}
                ></motion.div>
                <span className="bar-value">~90ms</span>
              </div>
              <div className="bar-row">
                <span className="bar-label">TTS</span>
                <motion.div 
                  className="bar anam-bar"
                  initial={{ width: 0 }}
                  whileInView={{ width: "40%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, ease: "easeOut", delay: 0.6 }}
                ></motion.div>
                <span className="bar-value">~180ms</span>
              </div>
            </div>
            <p className="chart-caption">Streaming at every stage. Sentence-parallel TTS with sequential delivery eliminates inter-sentence gaps. Partial-transcript path kicks off LLM before mic-release for sub-300ms total.</p>
          </motion.div>
        </div>

        <motion.div 
          className="latency-footer"
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-50px" }}
          transition={{ duration: 0.8 }}
        >
          <div className="latency-text">
            <h2><span className="bold-text">Drop-in React SDK.</span><br/><span className="latency-muted">&lt;ProxaAvatar /&gt; component + useProxaSession() hook. ESM + CJS bundles.</span></h2>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <h3>Proxa Avatar Engine</h3>
            <p>Real-time conversational AI avatars. MIT licensed. Built by Team RTconvAI.</p>
          </div>
          <div className="footer-links">
            <div className="link-group">
              <h4>Project</h4>
              <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer">GitHub Repository</a>
              <a href={`${GITHUB_URL}/blob/main/ARCHITECTURE.md`} target="_blank" rel="noopener noreferrer">Architecture</a>
              <a href={`${GITHUB_URL}/blob/main/TECHNICAL_APPROACH.md`} target="_blank" rel="noopener noreferrer">Technical Approach</a>
              <a href={`${GITHUB_URL}/blob/main/docs/INTEGRATION_GUIDE.md`} target="_blank" rel="noopener noreferrer">Integration Guide</a>
            </div>
            <div className="link-group">
              <h4>Stack</h4>
              <a href="https://groq.com" target="_blank" rel="noopener noreferrer">Groq (LLM + STT)</a>
              <a href="https://cartesia.ai" target="_blank" rel="noopener noreferrer">Cartesia (TTS)</a>
              <a href="https://deepgram.com" target="_blank" rel="noopener noreferrer">Deepgram (Streaming STT)</a>
              <a href="https://threejs.org" target="_blank" rel="noopener noreferrer">Three.js + R3F</a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>&copy; {new Date().getFullYear()} Team RTconvAI. MIT License. Conversation AI Hackathon 2026.</p>
        </div>
      </footer>
    </div>
  );
}
