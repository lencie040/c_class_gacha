/* =========================================================
 * 効果音（WebAudioで合成。音声ファイル不要）
 * ========================================================= */
(function () {
  let ctx = null, master = null, enabled = true;
  function ac() {
    if (!enabled) return null;
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function tone(freq, dur, { type = 'sine', gain = 0.25, when = 0, slide = 0, attack = 0.005 } = {}) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noise(dur, { when = 0, gain = 0.3, type = 'bandpass', f0 = 800, f1 = 3000, q = 1 } = {}) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + when;
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t); s.stop(t + dur);
  }
  const N = n => 440 * Math.pow(2, (n - 69) / 12); // MIDI→Hz

  const SFX = {
    setEnabled(v) { enabled = !!v; if (!v && ctx) ctx.suspend(); },
    unlock() { ac(); },
    tap() { tone(880, 0.06, { type: 'triangle', gain: 0.12 }); },
    whoosh() { noise(0.45, { type: 'lowpass', f0: 300, f1: 2400, gain: 0.25 }); },
    tear() {
      noise(0.08, { f0: 2500, f1: 1200, gain: 0.35, q: 2 });
      noise(0.35, { when: 0.05, f0: 1800, f1: 5000, gain: 0.3, q: 1.5 });
      tone(220, 0.25, { type: 'sawtooth', gain: 0.05, slide: 2, when: 0.05 });
    },
    open(level) {
      noise(0.6, { type: 'highpass', f0: 2000, f1: 8000, gain: 0.15 });
      const base = [60, 62, 64, 67, 72, 76][Math.min(5, level)];
      tone(N(base), 0.5, { type: 'triangle', gain: 0.15 });
      tone(N(base + 7), 0.6, { type: 'triangle', gain: 0.12, when: 0.08 });
    },
    upgrade() {
      [0, 4, 7, 12, 16].forEach((s, i) => tone(N(72 + s), 0.25, { type: 'square', gain: 0.06, when: i * 0.06 }));
      noise(0.5, { type: 'highpass', f0: 3000, f1: 9000, gain: 0.12 });
    },
    pop() { tone(660, 0.09, { type: 'sine', gain: 0.18, slide: 1.5 }); },
    slide() { noise(0.18, { type: 'bandpass', f0: 1200, f1: 600, gain: 0.12 }); },
    charge(level) {
      const d = 0.6 + level * 0.15;
      tone(N(48), d, { type: 'sawtooth', gain: 0.05, slide: 4, attack: 0.1 });
      noise(d, { type: 'bandpass', f0: 300, f1: 4000, gain: 0.08, q: 4 });
    },
    reveal(level) {
      // level: 0=N 1=R 2=SR 3=SSR 4=UR 5=LR
      if (level <= 0) { tone(N(76), 0.15, { type: 'triangle', gain: 0.15 }); return; }
      if (level === 1) { tone(N(76), 0.12, { type: 'triangle', gain: 0.15 }); tone(N(83), 0.25, { type: 'triangle', gain: 0.15, when: 0.08 }); return; }
      const chords = {
        2: [72, 76, 79, 84],
        3: [72, 76, 79, 84, 88, 91],
        4: [69, 73, 76, 81, 85, 88, 93],
        5: [72, 76, 79, 84, 88, 91, 96, 100],
      }[level];
      chords.forEach((n, i) => tone(N(n), 0.6, { type: 'triangle', gain: 0.12, when: i * 0.06 }));
      chords.forEach((n, i) => tone(N(n + 12), 0.4, { type: 'sine', gain: 0.05, when: i * 0.06 + 0.02 }));
      noise(0.9, { type: 'highpass', f0: 4000, f1: 10000, gain: 0.08 + level * 0.02 });
      if (level >= 4) {
        const t = chords.length * 0.06 + 0.15;
        [60, 64, 67, 72].forEach(n => tone(N(n), 1.4, { type: 'sawtooth', gain: 0.035, when: t, attack: 0.05 }));
        [72, 76, 79, 84].forEach(n => tone(N(n), 1.4, { type: 'triangle', gain: 0.07, when: t, attack: 0.05 }));
      }
    },
    shiny() {
      [88, 91, 96, 100, 103, 108].forEach((n, i) => tone(N(n), 0.3, { type: 'sine', gain: 0.1, when: i * 0.05 }));
      [96, 103].forEach((n, i) => tone(N(n), 0.8, { type: 'triangle', gain: 0.06, when: 0.35 + i * 0.1 }));
    },
    cutin() {
      tone(N(36), 1.2, { type: 'sawtooth', gain: 0.08, slide: 0.5, attack: 0.02 });
      noise(0.8, { type: 'lowpass', f0: 4000, f1: 200, gain: 0.3 });
    },
    coin() { tone(N(88), 0.08, { type: 'square', gain: 0.06 }); tone(N(95), 0.25, { type: 'square', gain: 0.06, when: 0.07 }); },
    newCard() { tone(N(84), 0.1, { type: 'triangle', gain: 0.1 }); tone(N(91), 0.18, { type: 'triangle', gain: 0.1, when: 0.07 }); },
  };
  window.SFX = SFX;
})();
