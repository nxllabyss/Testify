/* ============================================================
   TESTIFY — AUDIO MODULE
   Web Audio API — no external files
   ============================================================ */

window.Audio = (function () {
  'use strict';

  let ctx = null;
  let enabled = true;

  function getCtx() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch(e) { return null; }
    }
    return ctx;
  }

  function setEnabled(val) { enabled = val; }

  function beep(frequency, duration, type = 'sine', gain = 0.15) {
    if (!enabled) return;
    const c = getCtx();
    if (!c) return;
    try {
      const osc = c.createOscillator();
      const g   = c.createGain();
      osc.connect(g);
      g.connect(c.destination);
      osc.type = type;
      osc.frequency.setValueAtTime(frequency, c.currentTime);
      g.gain.setValueAtTime(gain, c.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
      osc.start(c.currentTime);
      osc.stop(c.currentTime + duration);
    } catch(e) { /* ignore */ }
  }

  function playCorrect() {
    beep(523, 0.08, 'sine', 0.12);
    setTimeout(() => beep(659, 0.12, 'sine', 0.10), 80);
    setTimeout(() => beep(784, 0.18, 'sine', 0.08), 160);
  }

  function playWrong() {
    beep(300, 0.10, 'sawtooth', 0.08);
    setTimeout(() => beep(220, 0.15, 'sawtooth', 0.06), 100);
  }

  return { setEnabled, playCorrect, playWrong };
})();
