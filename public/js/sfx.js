/* Festive sound effects synthesised with the Web Audio API, so there are no audio files to load. */
(function () {
  'use strict';

  const SFX = (window.SFX = { enabled: localStorage.getItem('np_sound') !== 'off' });
  let ctx = null;
  let master = null;

  SFX.unlock = function unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.7;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
  };

  SFX.toggle = function toggle() {
    SFX.enabled = !SFX.enabled;
    localStorage.setItem('np_sound', SFX.enabled ? 'on' : 'off');
    if (SFX.enabled) SFX.unlock();
    return SFX.enabled;
  };

  function tone(freq, start, dur, { type = 'sine', gain = 0.2, attack = 0.004 } = {}) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  function bell(freq, t, dur = 1.1, gain = 0.16) {
    [1, 2.01, 3.02, 4.17].forEach((m, i) => tone(freq * m, t, dur / (1 + i * 0.6), { gain: gain / (1 + i * 1.4) }));
  }

  const NOTE = { C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, E6: 1318.5, G4: 392 };

  function melody(notes, beat, start, voice = bell) {
    let t = start;
    for (const [n, len] of notes) {
      if (n) voice(NOTE[n], t, Math.max(0.4, len * beat * 1.4), 0.14);
      t += len * beat;
    }
  }

  // "Jingle Bells" (1857, public domain) opening phrase.
  const JINGLE = [['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4]];

  const SOUNDS = {
    join: (t) => { bell(NOTE.G5, t, 0.6, 0.1); bell(NOTE.C6, t + 0.09, 0.8, 0.1); },
    start: (t) => melody(JINGLE, 0.17, t),
    win: (t) => {
      melody(JINGLE, 0.15, t);
      [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => bell(f, t + 2.3 + i * 0.12, 1.6, 0.12));
    },
    correct: (t) => { bell(NOTE.A5, t, 0.7); bell(NOTE.E6, t + 0.11, 1); },
    ding: (t) => bell(NOTE.C6 * 1.5, t, 0.5, 0.09),
    wrong: (t) => {
      tone(233, t, 0.22, { type: 'square', gain: 0.05 });
      tone(185, t + 0.2, 0.4, { type: 'square', gain: 0.05 });
    },
    skip: (t) => tone(440, t, 0.15, { type: 'triangle', gain: 0.07 }),
    hint: (t) => { tone(1318, t, 0.12, { type: 'triangle', gain: 0.06 }); tone(1760, t + 0.08, 0.2, { type: 'triangle', gain: 0.05 }); },
    tick: (t) => tone(1500, t, 0.05, { type: 'triangle', gain: 0.06 }),
    go: (t) => [NOTE.C5, NOTE.E5, NOTE.G5, NOTE.C6].forEach((f, i) => bell(f, t + i * 0.07, 0.6, 0.1)),
    whoosh: (t) => {
      const noise = ctx.createBufferSource();
      const buf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / ch.length);
      noise.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(3000, t + 0.45);
      const g = ctx.createGain();
      g.gain.value = 0.12;
      noise.connect(f);
      f.connect(g);
      g.connect(master);
      noise.start(t);
    },
    roundEnd: (t) => [NOTE.G5, NOTE.C6, NOTE.E6].forEach((f, i) => bell(f, t + i * 0.14, 1.2, 0.12)),
    fanfare: (t) => [NOTE.C5, NOTE.G5, NOTE.C6, NOTE.E6].forEach((f, i) => bell(f, t + i * 0.1, 1.2, 0.12)),
    pause: (t) => tone(NOTE.G4, t, 0.3, { type: 'triangle', gain: 0.08 }),
    resume: (t) => tone(NOTE.C5, t, 0.3, { type: 'triangle', gain: 0.08 }),
  };

  // Slow, soft background loop: the "Jingle Bells" chorus, scheduled a little ahead of time.
  const CHORUS_A = [['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['E5', 1], ['E5', 2], ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4]];
  const CHORUS = [
    ...CHORUS_A,
    ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5], ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
    ...CHORUS_A,
    ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5], ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5], ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
    [null, 4],
  ];
  const MUSIC_BEAT = 0.38;
  let musicTimer = null;
  let musicNext = 0;
  let musicIdx = 0;

  function musicTick() {
    if (!ctx || ctx.state !== 'running' || !SFX.enabled) { musicNext = 0; return; }
    if (musicNext < ctx.currentTime) musicNext = ctx.currentTime + 0.1;
    while (musicNext < ctx.currentTime + 1.5) {
      const [n, len] = CHORUS[musicIdx];
      if (n) bell(NOTE[n], musicNext, Math.max(0.8, len * MUSIC_BEAT * 1.6), 0.05);
      musicNext += len * MUSIC_BEAT;
      musicIdx = (musicIdx + 1) % CHORUS.length;
    }
  }

  /** Call once on the big screen: the loop starts as soon as the browser allows audio. */
  SFX.startMusic = function startMusic() {
    if (!musicTimer) musicTimer = setInterval(musicTick, 400);
  };

  SFX.play = function play(name) {
    if (!SFX.enabled || !ctx || ctx.state !== 'running') return;
    const fn = SOUNDS[name];
    if (fn) fn(ctx.currentTime + 0.02);
  };
})();
