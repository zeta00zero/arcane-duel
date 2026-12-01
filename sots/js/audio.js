// All sound goes through AudioManager so the volume settings apply everywhere.
(function () {
  const KEY = 'sots_settings_v1';
  const settings = Object.assign({ master: 0.8, music: 0.8, voice: 1.0, sfx: 0.7 }, JSON.parse(localStorage.getItem(KEY) || '{}'));
  let ctx = null, sfxGain = null;
  const music = new Audio(); music.preload = 'auto';
  const voice = new Audio(); voice.preload = 'auto';
  let musicDuck = 1, previewTimer = null, fadeTimer = null, musicGen = 0;
  let musicSource = null, musicAnalyser = null, analyserFailed = false, freqBuf = null;
  const videos = new Set();
  function apply() {
    music.volume = clamp(settings.master * settings.music * musicDuck);
    voice.volume = clamp(settings.master * settings.voice);
    videos.forEach(v => v.volume = clamp(settings.master * settings.voice));
    if (sfxGain) sfxGain.gain.value = settings.master * settings.sfx;
  }
  function clamp(v) { return Math.max(0, Math.min(1, v)); }
  function ensureCtx() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); sfxGain = ctx.createGain(); sfxGain.connect(ctx.destination); apply(); } catch (e) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }
  function noiseBuf(dur) {
    const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b;
  }
  // tiny synth SFX (no files needed)
  const SFX = {
    light: { f: 520, f2: 180, dur: 0.08, type: 'square', noise: 0.25, vol: 0.35 },
    heavy: { f: 260, f2: 60, dur: 0.16, type: 'sawtooth', noise: 0.5, vol: 0.5 },
    launch: { f: 180, f2: 900, dur: 0.2, type: 'sawtooth', noise: 0.4, vol: 0.45 },
    whiff: { f: 900, f2: 400, dur: 0.06, type: 'triangle', noise: 0.3, vol: 0.12 },
    hurt: { f: 300, f2: 90, dur: 0.22, type: 'square', noise: 0.3, vol: 0.5 },
    heal: { f: 523, f2: 1568, dur: 0.45, type: 'triangle', noise: 0, vol: 0.28 },
    dash: { f: 300, f2: 900, dur: 0.16, type: 'sine', noise: 0.5, vol: 0.18 },
    dust: { f: 120, f2: 40, dur: 0.4, type: 'triangle', noise: 0.8, vol: 0.35 },
    select: { f: 880, f2: 1320, dur: 0.07, type: 'square', noise: 0, vol: 0.18 },
    confirm: { f: 660, f2: 1760, dur: 0.18, type: 'square', noise: 0, vol: 0.22 },
    shine: { f: 1200, f2: 2400, dur: 0.6, type: 'sine', noise: 0.05, vol: 0.3 },
    boom: { f: 90, f2: 30, dur: 0.7, type: 'sawtooth', noise: 0.9, vol: 0.7 },
    thump: { f: 120, f2: 34, dur: 0.3, type: 'sine', noise: 0.12, vol: 0.75 },   // low body under heavy hits / finishers
    pick: { seq: [[784, 0, 0.09], [1175, 0.08, 0.1], [1568, 0.16, 0.32]], type: 'triangle', vol: 0.3, sparkle: 0.06 },   // character chosen: rising 3-note chime
    alarm: { f: 700, f2: 950, dur: 0.35, type: 'square', noise: 0, vol: 0.2 }
  };
  // opts.pitch: frequency multiplier (hits use a small random variance so repeats don't sound identical)
  function sfx(name, opts) {
    ensureCtx(); if (!ctx) return; const s = SFX[name]; if (!s) return;
    if (s.seq) {                     // short note sequence: [freq, start offset s, duration s]
      const t0 = ctx.currentTime;
      s.seq.forEach(([f, off, d]) => ['triangle', 'square'].forEach((ty, k) => {
        const g = ctx.createGain(), o = ctx.createOscillator(), t = t0 + off, v = s.vol * (k ? 0.18 : 1);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d); g.connect(sfxGain);
        o.type = ty; o.frequency.setValueAtTime(f * (k ? 2 : 1), t); o.connect(g); o.start(t); o.stop(t + d + 0.02);
      }));
      if (s.sparkle) { const n = ctx.createBufferSource(), ng = ctx.createGain(), hp = ctx.createBiquadFilter(), t = t0 + s.seq[s.seq.length - 1][1];
        n.buffer = noiseBuf(0.35); hp.type = 'highpass'; hp.frequency.value = 6000; ng.gain.setValueAtTime(s.sparkle, t); ng.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        n.connect(hp); hp.connect(ng); ng.connect(sfxGain); n.start(t); }
      return;
    }
    const k = (opts && opts.pitch) || 1, vol = s.vol * ((opts && opts.vol) || 1);
    const t = ctx.currentTime, g = ctx.createGain();
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + s.dur); g.connect(sfxGain);
    const o = ctx.createOscillator(); o.type = s.type; o.frequency.setValueAtTime(s.f * k, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, s.f2 * k), t + s.dur); o.connect(g); o.start(t); o.stop(t + s.dur);
    if (s.noise) {
      const n = ctx.createBufferSource(); n.buffer = noiseBuf(s.dur); const ng = ctx.createGain();
      ng.gain.setValueAtTime(s.vol * s.noise, t); ng.gain.exponentialRampToValueAtTime(0.001, t + s.dur);
      n.connect(ng); ng.connect(sfxGain); n.start(t);
    }
  }
  function stopMusic() {
    musicGen++;
    clearTimeout(previewTimer); clearInterval(fadeTimer);
    music.pause(); music.loop = false; musicDuck = 1; apply();
  }
  function fadeStopMusic(ms) {
    clearTimeout(previewTimer); clearInterval(fadeTimer);
    ms = ms == null ? 400 : ms;
    if (ms <= 0 || music.paused) { stopMusic(); return; }
    musicGen++;            // block in-flight play() callbacks from restarting during the fade
    music.loop = false;
    let v = 1;
    const step = 0.1, dt = Math.max(16, ms * step);
    fadeTimer = setInterval(() => {
      v -= step; musicDuck = Math.max(0, v); apply();
      if (v <= 0) { clearInterval(fadeTimer); fadeTimer = null; stopMusic(); }
    }, dt);
  }
  window.AudioManager = {
    settings, unlock: ensureCtx, sfx,
    set(k, v) { settings[k] = v; localStorage.setItem(KEY, JSON.stringify(settings)); apply(); },
    playMusic(src, { loop = true, start = 0 } = {}) {
      stopMusic(); if (!src) return;
      const gen = musicGen;
      if (!music.src.endsWith(src)) music.src = src;
      music.loop = loop;
      const go = () => { if (gen !== musicGen) return; try { music.currentTime = start; } catch (e) {} music.play().catch(() => {}); };
      if (music.readyState >= 1) go(); else music.addEventListener('loadedmetadata', go, { once: true });
      apply();
    },
    // play a song excerpt: start..start+len, fade out at end
    preview(src, start, len) {
      this.playMusic(src, { loop: false, start });
      previewTimer = setTimeout(() => {
        let v = 1; clearInterval(fadeTimer);
        fadeTimer = setInterval(() => { v -= 0.1; musicDuck = Math.max(0, v); apply(); if (v <= 0) { clearInterval(fadeTimer); music.pause(); musicDuck = 1; } }, 60);
      }, Math.max(0, len - 0.6) * 1000);
    },
    stopMusic, fadeStopMusic,
    pauseMusic() { music.pause(); }, resumeMusic() { if (music.src) music.play().catch(() => {}); },
    duck(v) { musicDuck = v; apply(); },
    get musicEl() { return music; },
    // Hook the preview/fight <audio> into the existing AudioContext (once) so a
    // visualizer can read frequencies. music.volume still drives gain; SFX stay
    // on their own graph. Returns false if we should use a procedural fallback.
    musicLevels(out) {
      this.unlock();
      if (!analyserFailed && ctx && !musicSource) {
        try {
          musicSource = ctx.createMediaElementSource(music);
          musicAnalyser = ctx.createAnalyser();
          musicAnalyser.fftSize = 256;
          musicAnalyser.smoothingTimeConstant = 0.78;
          musicSource.connect(musicAnalyser);
          musicAnalyser.connect(ctx.destination);
          freqBuf = new Uint8Array(musicAnalyser.frequencyBinCount);
        } catch (e) { analyserFailed = true; musicSource = null; musicAnalyser = null; }
      }
      if (!musicAnalyser || music.paused || music.ended) return false;
      const buf = (out && out.length) ? out : freqBuf;
      if (!buf) return false;
      musicAnalyser.getByteFrequencyData(buf);
      if (out && out !== buf) out.set(buf.subarray(0, Math.min(out.length, buf.length)));
      // Ignore a near-silent frame (decoder lag) so the fallback can take over.
      let sum = 0; for (let i = 0; i < buf.length; i++) sum += buf[i];
      return sum > 8;
    },
    playVoice(src) {
      return new Promise(res => {
        voice.src = src; voice.currentTime = 0; apply();
        let done = false; const fin = () => { if (!done) { done = true; res(); } };
        voice.onended = fin; voice.onerror = fin;
        voice.play().catch(fin);
        setTimeout(fin, 15000);
      });
    },
    stopVoice() { voice.pause(); if (voice.onended) voice.onended(); },
    registerVideo(v) { videos.add(v); apply(); }
  };
  apply();
})();
