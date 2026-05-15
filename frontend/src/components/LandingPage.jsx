import React from "react";
import { motion } from "framer-motion";
import { AvatarScene } from "./AvatarScene";
import "./LandingPage.css";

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
        <div className="nav-logo">Proxa Labs</div>
        <div className="nav-links">
          <a href="#">GitHub Repo</a>
          <a href="#">Architecture</a>
          <a href="#">Demo Video</a>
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
          Conversation AI Hackathon 2026 Submission <span>✧</span>
        </motion.div>
        <motion.h1 
          className="hero-title"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
        >
          Open-source, low-latency avatars for<br />
          <span className="hero-title-muted">Proxa Echo</span>
        </motion.h1>
        <motion.div 
          className="hero-actions"
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
        >
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn-primary" onClick={onStart}>Try Interactive Demo</motion.button>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn-secondary">Watch Demo Video</motion.button>
        </motion.div>

        <motion.div 
          className="avatar-carousel"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.8, delay: 0.5 }}
        >
          {[
            { url: "/avatars/dr_morrison.glb", id: "dr_morrison" },
            { url: "/avatars/dr_chen.glb", id: "dr_chen" },
            { url: "/avatars/dr_patel.glb", id: "dr_patel" },
            { url: "/avatars/dr_williams.glb", id: "dr_williams" }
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
          <h2><span className="bold-text">Lifelike HCP Personas.</span> Web-based delivery with expressive facial animation and sub-300ms latency.</h2>
          <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn-primary start-building" onClick={onStart}>Launch Roleplay</motion.button>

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
              <p>Speech synchronized to audio in real time. Latency under 300ms for natural face-to-face interaction.</p>
            </motion.div>
            <motion.div 
              className="tab" 
              variants={{ hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0 } }}
              whileHover={{ x: 5 }}
            >
              <h3>Persona Configuration</h3>
              <p>Configure the HCP's name, specialty, and dialogue behavior through dynamic system prompts.</p>
            </motion.div>
            <motion.div 
              className="tab" 
              variants={{ hidden: { opacity: 0, x: -20 }, visible: { opacity: 1, x: 0 } }}
              whileHover={{ x: 5 }}
            >
              <h3>Web-Based Delivery</h3>
              <p>Runs directly in Chrome, Safari, and mobile browsers without requiring local software installation.</p>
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
            <h2><span className="bold-text">Open-source & Enterprise-ready.</span> Built to scale without prohibitive token costs.</h2>
            <motion.button whileHover={{ scale: 1.05 }} whileTap={{ scale: 0.95 }} className="btn-primary dark-btn">View GitHub Repo</motion.button>
            <div className="stat-large">
              <motion.span 
                className="stat-num"
                initial={{ opacity: 0, scale: 0.5 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ type: "spring", stiffness: 100, delay: 0.3 }}
              >
                300<span className="percent">ms</span>
              </motion.span>
              <p>latency target met for<br/>natural conversational feel</p>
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
              <button className="chart-tab active">Latency Breakdown</button>
              <button className="chart-tab">Integration Quality</button>
            </div>
            <div className="bar-chart">
              <div className="bar-row">
                <span className="bar-label">Proxa</span>
                <motion.div 
                  className="bar anam-bar"
                  initial={{ width: 0 }}
                  whileInView={{ width: "100%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, ease: "easeOut", delay: 0.4 }}
                ></motion.div>
              </div>
              <div className="bar-row">
                <span className="bar-label">Third-party</span>
                <motion.div 
                  className="bar other-bar"
                  initial={{ width: 0 }}
                  whileInView={{ width: "70%" }}
                  viewport={{ once: true }}
                  transition={{ duration: 1, ease: "easeOut", delay: 0.6 }}
                ></motion.div>
              </div>
            </div>
            <p className="chart-caption">Designed to eliminate reliance on closed third-party platforms, mitigating product risk and controlling costs for <span className="highlight-orange">Proxa Echo</span>.</p>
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
            <h2><span className="bold-text">Sub-300ms latency.</span><br/><span className="latency-muted">Optimized for realistic clinical roleplay.</span></h2>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="landing-footer">
        <div className="footer-content">
          <div className="footer-brand">
            <h3>Proxa Labs</h3>
            <p>Open-source conversational AI avatars for clinical roleplay.</p>
          </div>
          <div className="footer-links">
            <div className="link-group">
              <h4>Project</h4>
              <a href="#">GitHub Repository</a>
              <a href="#">Architecture Doc</a>
              <a href="#">Demo Video</a>
            </div>
            <div className="link-group">
              <h4>Hackathon</h4>
              <a href="#">Conversation AI 2026</a>
              <a href="#">Submission Details</a>
            </div>
          </div>
        </div>
        <div className="footer-bottom">
          <p>&copy; {new Date().getFullYear()} Proxa Labs. Built for Proxa Echo.</p>
        </div>
      </footer>
    </div>
  );
}
