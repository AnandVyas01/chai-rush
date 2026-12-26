// All sound is synthesised, so there are no audio files to download.
const Sound = (() => {
  let ac, master, pourGain, pourFilter, noise, muted = false, adMute = false, beat = 0, nextBeat = 0;
  const apply = () => { if (master) master.gain.setTargetAtTime(muted || adMute ? 0 : 0.5, ac.currentTime, 0.02); };
  function unlock() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ac = new AC();
      master = ac.createGain(); master.gain.value = 0; master.connect(ac.destination);
      noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
      pourFilter = ac.createBiquadFilter(); pourFilter.type = 'bandpass'; pourFilter.Q.value = 4;
      pourGain = ac.createGain(); pourGain.gain.value = 0;
      src.connect(pourFilter).connect(pourGain).connect(master); src.start();
      apply();
    }
    if (ac.state === 'suspended') ac.resume();
  }
  function tone(f, dur, type = 'triangle', vol = 0.25, when = 0, to = f) {
    if (!ac) return;
    const t = ac.currentTime + when, o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
  }
  function hiss(dur, vol, freq, when = 0) {
    if (!ac) return;
    const t = ac.currentTime + when, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise; f.type = 'bandpass'; f.frequency.value = freq;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f).connect(g).connect(master); s.start(t, Math.random() * 0.5); s.stop(t + dur);
  }
  const TUNE = [0, 4, 7, 9, 7, 4, 2, 4, 0, 2, 4, 7, 12, 9, 7, 4];
  return {
    unlock,
    setMuted(m) { muted = m; apply(); },
    setAd(m) { adMute = m; apply(); },
    pour(on, fill) {
      if (!ac) return;
      pourFilter.frequency.setTargetAtTime(500 + fill * 1500, ac.currentTime, 0.03);
      pourGain.gain.setTargetAtTime(on ? 0.5 : 0, ac.currentTime, 0.03);
    },
    perfect(c) { const b = 660 * Math.pow(2, Math.min(c, 10) / 12); tone(b, 0.18); tone(b * 1.5, 0.25, 'triangle', 0.2, 0.07); },
    ok() { tone(440, 0.12); },
    serve() { hiss(0.15, 0.25, 1400); },
    coin() { tone(988, 0.07, 'square', 0.07); tone(1319, 0.2, 'square', 0.07, 0.06); },
    spill() { hiss(0.4, 0.6, 700); tone(220, 0.3, 'sawtooth', 0.1, 0, 90); },
    miss() { tone(330, 0.2, 'sawtooth', 0.1, 0, 240); tone(240, 0.35, 'sawtooth', 0.1, 0.18, 150); },
    nope() { tone(160, 0.12, 'square', 0.08); },
    monkey() { for (let i = 0; i < 3; i++) tone(700, 0.08, 'sawtooth', 0.07, i * 0.1, 1100); },
    whistle() { tone(523, 0.6, 'triangle', 0.15); tone(659, 0.6, 'triangle', 0.15); tone(784, 0.6, 'triangle', 0.12); },
    win() { [0, 4, 7, 12].forEach((n, i) => tone(523 * Math.pow(2, n / 12), 0.3, 'triangle', 0.25, i * 0.1)); },
    buy() { tone(600, 0.1); tone(900, 0.15, 'triangle', 0.25, 0.08); },
    // Soft tune over a train clack; speeds up with the train.
    music(bpm) {
      if (!ac || ac.state !== 'running') return;
      if (nextBeat < ac.currentTime) nextBeat = ac.currentTime + 0.05;
      while (nextBeat < ac.currentTime + 0.12) {
        const w = nextBeat - ac.currentTime, b = beat++ % 16;
        tone(294 * Math.pow(2, TUNE[b] / 12), 0.22, 'triangle', 0.05, w);
        if (b % 4 === 0) tone(110, 0.16, 'sine', 0.22, w, 55);
        if (b % 4 > 1) hiss(0.05, 0.08, 3200, w);
        nextBeat += 30 / bpm;
      }
    },
  };
})();
