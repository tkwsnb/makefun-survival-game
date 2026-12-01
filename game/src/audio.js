// Procedural WebAudio synth with 5 sounds: gather, pickup, hurt, craft, nightfall.

export function createAudio() {
  let ctx = null;
  let noiseBuf = null;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    try {
      ctx = new AudioCtx();
      const length = Math.floor(ctx.sampleRate * 0.25);
      noiseBuf = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
      return ctx;
    } catch {
      return null;
    }
  }

  function tone(c, type, f0, f1, dur, vol, delay = 0) {
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  function noise(c, freq, q, dur, vol, delay = 0) {
    if (!noiseBuf) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const filter = c.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.setValueAtTime(q, t0);
    const gain = c.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    src.start(t0);
    src.stop(t0 + dur + 0.02);
  }

  function play(name) {
    const c = ensure();
    if (!c) return;
    if (name === 'gather') {
      tone(c, 'triangle', 175, 72, 0.09, 0.22);
      noise(c, 920, 2.2, 0.07, 0.14);
    } else if (name === 'pickup') {
      tone(c, 'sine', 520, 660, 0.09, 0.14, 0);
      tone(c, 'sine', 780, 920, 0.11, 0.12, 0.05);
    } else if (name === 'hurt') {
      tone(c, 'sawtooth', 165, 58, 0.22, 0.22);
      noise(c, 340, 1.4, 0.14, 0.18);
    } else if (name === 'craft') {
      tone(c, 'triangle', 260, 330, 0.08, 0.18, 0);
      tone(c, 'triangle', 390, 520, 0.15, 0.18, 0.07);
      noise(c, 1250, 3.0, 0.05, 0.09, 0.06);
    } else if (name === 'nightfall') {
      tone(c, 'sawtooth', 146.8, 110, 0.85, 0.11, 0);
      tone(c, 'triangle', 220, 164.8, 0.95, 0.12, 0.08);
      tone(c, 'sine', 110, 82.4, 1.1, 0.14, 0.16);
    }
  }

  return { play, unlock: ensure };
}
