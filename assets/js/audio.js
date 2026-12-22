/* Lightweight retro Web Audio synthesizer (zero external audio files).
 * Respects user toggle and volume; never autoplays before interaction.
 */
window.AudioManager = (function () {
  let ctx = null;
  let enabled = false;
  let volume = 0.35;
  let ambienceNode = null;
  let ambienceGain = null;

  function ensureContext() {
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, dur, type = "square", gainScale = 0.25, delay = 0, slideTo = null) {
    if (!enabled) return;
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== null) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + dur);
    }
    const peak = Math.max(0.001, volume * gainScale);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(peak, now + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  function updateAmbience() {
    if (!enabled) {
      if (ambienceGain && ctx) {
        ambienceGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.1);
      }
      return;
    }
    const c = ensureContext();
    if (!c) return;
    if (!ambienceNode) {
      const bufSize = c.sampleRate * 2;
      const buf = c.createBuffer(1, bufSize, c.sampleRate);
      const data = buf.getChannelData(0);
      let last = 0;
      for (let i = 0; i < bufSize; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 1.8;
      }
      const src = c.createBufferSource();
      src.buffer = buf;
      src.loop = true;
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 140;
      const g = c.createGain();
      g.gain.value = 0.0001;
      src.connect(filter);
      filter.connect(g);
      g.connect(c.destination);
      src.start();
      ambienceNode = src;
      ambienceGain = g;
    }
    ambienceGain.gain.setTargetAtTime(volume * 0.09, c.currentTime, 0.15);
  }

  return {
    isEnabled() { return enabled; },
    getVolume() { return volume; },
    setEnabled(val) {
      enabled = Boolean(val);
      if (enabled) ensureContext();
      updateAmbience();
    },
    setVolume(val) {
      volume = Math.max(0, Math.min(1, Number(val)));
      updateAmbience();
    },
    playClick() {
      tone(520, 0.055, "square", 0.18);
    },
    playStep() {
      tone(130, 0.05, "triangle", 0.16, 0, 80);
    },
    playSwitch() {
      tone(320, 0.05, "square", 0.2, 0, 180);
      tone(640, 0.06, "square", 0.2, 0.06, 480);
    },
    playDoor() {
      tone(160, 0.16, "sawtooth", 0.14, 0, 95);
    },
    playReward(positive) {
      if (positive) {
        tone(523, 0.08, "square", 0.2, 0);
        tone(659, 0.09, "square", 0.22, 0.07);
        tone(784, 0.14, "square", 0.24, 0.14);
      } else {
        tone(220, 0.12, "sawtooth", 0.2, 0, 160);
        tone(140, 0.18, "sawtooth", 0.22, 0.1, 88);
      }
    },
    playVictory() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, i) => tone(n, 0.18, "square", 0.24, i * 0.1));
    },
    playGameOver() {
      const notes = [294, 262, 220, 147];
      notes.forEach((n, i) => tone(n, 0.24, "sawtooth", 0.22, i * 0.14));
    },
  };
})();
