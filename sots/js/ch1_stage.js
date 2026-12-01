// Chapter 1 night-train stage
// Forest roof (waves 1–3 + Flying Armor) → 50% flee → roof-smash into the
// carriages → interior waves 4–6 (3 cars, walk L→R, tunnel in the windows)
// → come out with a plan → existing decouple / tunnel-exit finale.
// Loaded after sprite_meta.js; hooks are called from game.js when stage.kind === 'train'.
(function () {
  'use strict';
  const META = window.SOTS_SPRITE_META = window.SOTS_SPRITE_META || {};
  META['ch1/flying_armor_sheet'] = {
    cell: [560, 360], anchor: [280, 230], cols: 6,
    frames: {
      fly_idle0: 0, fly_idle1: 1, fly_idle2: 2,
      fly_flap0: 3, fly_flap1: 4, fly_flap2: 5,
      swoop0: 6, swoop1: 7, swoop2: 8, swoop3: 9,
      xform0: 10, xform1: 11, xform2: 12, xform3: 13,
      armor_idle: 14, armor_ram0: 15, armor_ram1: 16, armor_ram2: 17,
      hurt: 18, defeat0: 19, defeat1: 20, defeat2: 21
    }
  };

  const W = 1280, H = 720;
  const FRONT_CX = 408, BACK_CX = 420, FRONT_RX = 258;
  const FAR_K = 9 / 6, MID_K = 13 / 6;
  const MOON = { x: 1180, y: 128, r: 58 };
  const INTERIOR_LEN = 3600;
  const CAR_W = 1200;

  // New cutscene lines are marked [DRAFT] so they can be replaced with the user's script.
  const TALK = {
    tunnel_drop: [
      { speaker: 'Hibiki', text: "[DRAFT] The tunnel — we're heading straight in!" },
      { speaker: 'Chris', comms: true, text: "[DRAFT] We can't stay on the roof in there. Hibiki!" },
      { speaker: 'Hibiki', text: "[DRAFT] Then we go through! Hang on, Chris — I'm opening a way in!" }
    ],
    decouple: [
      { speaker: 'Hibiki', text: "Chris! I've got a plan — uncouple the rear cars! Get the Cane clear!" },
      { speaker: 'Chris', comms: true, text: "You're insane— …fine. Do it on my mark!" },
      { speaker: 'Dr. Ver', comms: true, text: 'The relic is in the forward section. If you separate now, it can pull ahead.' },
      { speaker: 'Hibiki', text: 'Leave the Noise to me!' }
    ],
    finale: [
      { speaker: 'Genjuro', comms: true, text: "Exit light ahead. Hibiki, finish it — and don't bring the mountain down on the Cane." },
      { speaker: 'Hibiki', text: "I won't let it follow them. Gungnir—!" }
    ]
  };

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  function img(src) {
    const S = window.SOTS;
    return (S && S.img) ? S.img(src) : null;
  }
  function ctx2d() { return window.SOTS && window.SOTS.ctx; }
  function animFrame(anim, t) {
    if (window.SOTS && window.SOTS.animFrame) return window.SOTS.animFrame(anim, t);
    if (!anim || !anim.frames || !anim.frames.length) return 0;
    const n = anim.frames.length, fps = anim.fps || 8;
    const i = Math.floor(t / (60 / fps));
    return anim.loop === false ? anim.frames[Math.min(n - 1, i)] : anim.frames[((i % n) + n) % n];
  }

  const INTERIOR_PHASES = { interior: 1, interior_drop: 1, comeout: 1 };

  const CH1 = {
    isTrain(st) { return !!(st && st.kind === 'train'); },
    isInterior(F) { return !!(F && INTERIOR_PHASES[F.ch1Phase]); },
    interiorLength(F) { return (F && F.st && F.st.interiorLength) || INTERIOR_LEN; },
    walkLength(F) { return this.isInterior(F) ? this.interiorLength(F) : ((F && F.st && F.st.length) || 0); },

    // Stage counter: forest 1–3, BOSS (not 4/6), interior 4/5/6, come-out/finale 6/6.
    hudLabel(F, alive) {
      const n = (F.st && F.st.waves && F.st.waves.length) || 6;
      if (F.wave) return `${F.wave.boss ? 'BOSS' : F.wave.label}  -  Noisy: ${alive}`;
      const ph = F.ch1Phase || '';
      const end = /^(comeout|decouple|exchange|finale|smash|collapse|emerge)$/.test(ph);
      if (end || (F.waveIdx || 0) >= n) return `Stage ${n} / ${n}`;
      const interior = this.isInterior(F);
      const ev = F.ch1Events || {};
      const bossLive = F.boss && !F.boss.gone && (F.enemies || []).includes(F.boss);
      if (!interior && (bossLive || (ev.boss_arrive && !ev.boss_flee))) return 'BOSS';
      if (!interior && ev.boss_flee) return `Stage 3 / ${n}`;
      return `Stage ${Math.min((F.waveIdx || 0) + 1, n)} / ${n}`;
    },

    segment(F) {
      const segs = (F.st && F.st.segments) || [];
      const x = F.stageX || 0;
      for (const s of segs) if (x >= s.start && x < s.end) return s.id;
      if (x >= (segs[segs.length - 1] && segs[segs.length - 1].end)) return segs[segs.length - 1].id;
      return 'forest';
    },

    enter(F) {
      const st = F.st;
      F.stageX = 0;
      F.worldScroll = 0;
      F.stageHold = false;
      F.scriptLock = false;
      F.ch1Phase = 'run';
      F.ch1Talk = null;
      F.ch1Events = Object.create(null);
      F.gap = 0;
      F.exitBloom = 0;
      F.collapseT = 0;
      F.debris = [];
      F.finaleKill = false;
      F.camX = 0;
      F.lock = null;
      F.roofHole = null;
      F.chrisCut = null;
      F.boss = null;
      if (F.p) { F.p.x = 420; F.p.y = 610; F.p.z = 0; }
    },

    jumpTo(F, where) {
      const st = F.st || {};
      where = String(where || '').toLowerCase();
      if (where === 'ch1boss') where = 'boss';
      if (where === 'ch1finale') where = 'finale';
      if (where === 'ch1smash' || where === 'flee' || where === 'ch1flee') where = 'smash';
      if (where === 'ch1interior') where = 'interior';
      F.ch1Events = F.ch1Events || Object.create(null);
      F.banner = null;
      F.chrisCut = null;
      F.roofHole = null;
      const markPast = (x) => {
        for (const ev of (F.st && F.st.events) || []) {
          if (ev.at < x) F.ch1Events[ev.id] = true;
        }
      };
      if (where === 'boss') {
        F.stageX = 7800;
        F.worldScroll = 7800;
        F.waveIdx = 3;
        F.wave = null; F.pending = []; F.enemies = [];
        F.stageHold = true; F.scriptLock = false;
        F.ch1Phase = 'run';
        F.camX = 0; F.lock = 0;
        markPast(7800);
        F.ch1Events.boss_arrive = true;
        this.spawnBoss(F);
        F.banner = { text: 'WARNING', sub: 'A Flying Armor Noise approaches!', t: 0, dur: 120, warn: true };
      } else if (where === 'smash') {
        F.stageX = 7800;
        F.worldScroll = 7800;
        F.waveIdx = 3;
        F.wave = null; F.pending = []; F.enemies = [];
        F.ch1Phase = 'run';
        F.camX = 0; F.lock = 0;
        markPast(7800);
        F.ch1Events.boss_arrive = true;
        this.spawnBoss(F);
        const b = F.boss;
        if (b) {
          b.hp = Math.max(1, Math.floor(b.hpMax * 0.5));
          b.x = 780; b.y = 600; b.z = 50; b.offscreen = false;
        }
        F.banner = null;
        if (b) this.startBossFlee(F, b);
      } else if (where === 'interior') {
        F.ch1Events.boss_arrive = true;
        F.ch1Events.boss_flee = true;
        F.ch1Events.tunnel_drop = true;
        this.startInterior(F, true);
      } else if (where === 'finale') {
        F.stageX = 17400;
        F.worldScroll = 17400;
        F.waveIdx = 6; F.wave = null; F.pending = []; F.enemies = F.enemies.filter(e => e.def && e.def.flyingArmor);
        F.stageHold = false;
        F.ch1Phase = 'run';
        F.camX = 0; F.lock = null;
        F.ch1Events.boss_arrive = true;
        F.ch1Events.boss_flee = true;
        F.ch1Events.tunnel_drop = true;
        F.ch1Events.decouple = true;
        markPast(17400);
        F.ch1Events.decouple = true; F.ch1Events.finale = true;
        if (!F.boss || F.boss.gone) this.spawnBoss(F);
        const b = F.boss;
        if (b) { b.phase = 'armor'; b.state = 'armor'; b.z = 0; b.x = 900; b.y = 600; b.hp = Math.max(1, Math.floor(b.hpMax * 0.2)); b.fleeing = false; }
        F.banner = null;
        this.startFinale(F);
      } else {
        F.stageX = 0; F.worldScroll = 0;
      }
    },

    update(F) {
      if (!this.isTrain(F.st)) return;
      const st = F.st, speed = st.speed || 6;
      const scrolling = !F.scriptLock && (F.ch1Phase === 'run' || F.ch1Phase === 'approach') && F.state === 'play' && !F.stageHold;
      if (scrolling && !this.isInterior(F)) {
        F.stageX = Math.min((st.length || 19000), (F.stageX || 0) + speed);
      }
      // background / lamps keep moving even during a held wave, so the train never looks parked
      if (F.state === 'play' || F.ch1Phase === 'talk' || F.ch1Phase === 'decouple' || F.ch1Phase === 'exchange'
          || F.ch1Phase === 'approach' || F.ch1Phase === 'roofsmash' || this.isInterior(F)) {
        F.worldScroll = (F.worldScroll || 0) + speed;
      }
      if (!this.isInterior(F)) F.camX = 0;
      this.runEvents(F);
      this.updateTalk(F);
      if (F.ch1Phase === 'approach') this.updateApproach(F);
      if (F.ch1Phase === 'roofsmash') this.updateRoofSmash(F);
      if (F.ch1Phase === 'interior_drop') this.updateInteriorDrop(F);
      if (F.ch1Phase === 'comeout') this.updateComeOut(F);
      if (F.ch1Phase === 'decouple') this.updateDecouple(F);
      if (F.ch1Phase === 'exchange') this.updateExchange(F);
      if (F.ch1Phase === 'finale') this.updateFinale(F);
      if (F.ch1Phase === 'smash') this.updateSmash(F);
      if (F.ch1Phase === 'collapse') this.updateCollapse(F);
      if (F.ch1Phase === 'emerge') this.updateEmerge(F);
    },

    runEvents(F) {
      const evs = (F.st && F.st.events) || [];
      for (const ev of evs) {
        if (F.ch1Events[ev.id] || (F.stageX || 0) < ev.at) continue;
        if (F.scriptLock) continue;
        if (this.isInterior(F)) continue;
        if (ev.id === 'boss_arrive') { F.ch1Events[ev.id] = true; this.spawnBoss(F); continue; }
        if (ev.id === 'decouple') {
          if (F.waveIdx < 6) continue;
          if (F.ch1Phase !== 'run' && F.ch1Phase !== 'exchange' && F.ch1Phase !== 'comeout') continue;
          F.ch1Events[ev.id] = true; this.startDecouple(F); continue;
        }
        if (ev.id === 'finale') {
          if (F.ch1Phase !== 'exchange' && F.ch1Phase !== 'run') continue;
          if (F.waveIdx < 6) continue;
          F.ch1Events[ev.id] = true; this.startFinale(F);
        }
      }
    },

    onLastWaveCleared(F) {
      F.stageHold = false;
      if (this.isInterior(F)) {
        this.startComeOut(F);
        return;
      }
      if ((F.stageX || 0) >= 16400 && !F.ch1Events.decouple) {
        F.ch1Events.decouple = true; this.startDecouple(F);
      }
    },

    startTalk(F, lines, lock) {
      if (!lines || !lines.length) return;
      F.ch1Talk = { lines, i: 0, t: 0, lock: !!lock, done: false };
      if (lock) { F.scriptLock = true; F.ch1Phase = F.ch1Phase === 'run' ? 'talk' : F.ch1Phase; }
    },

    updateTalk(F) {
      const T = F.ch1Talk; if (!T || T.done) return;
      T.t++;
      const line = T.lines[T.i];
      const hold = 90 + Math.min(280, (line.text || '').length * 2.2);
      const Input = window.SOTS && window.SOTS.Input;
      const skip = Input && Input.consume && (Input.consume('confirm') || Input.consume('light'));
      if (T.t > hold || skip) {
        T.i++; T.t = 0;
        if (T.i >= T.lines.length) {
          T.done = true; F.ch1Talk = null;
          if (T.lock && F.ch1Phase === 'talk') { F.scriptLock = false; F.ch1Phase = 'run'; }
          if (F._talkDone) { const fn = F._talkDone; F._talkDone = null; fn(); }
        }
      }
    },

    spawnBoss(F) {
      if (F.boss && !F.boss.gone) return;
      const D = window.SOTS_DATA, def = D.enemies.flying_armor;
      const e = {
        id: (window.SOTS && typeof window.SOTS.nextUid === 'function') ? window.SOTS.nextUid() : (F.t + 9000 + Math.floor(Math.random() * 99)),
        type: 'flying_armor', def, x: W + 160, y: 600, z: 40, vx: 0, vz: 0,
        hp: def.hp, hpMax: def.hp, face: -1, state: 'fly', phase: 'fly',
        t: 0, cd: 40, flash: 0, stun: 0, seed: Math.random() * 100, offscreen: true,
        wd: 0, still: 0, swoop: 0, ramDir: -1, cycleT: 0, fleeing: false
      };
      F.enemies.push(e); F.boss = e;
      F.stageHold = true;   // keep the fight in the forest
      if ((F.ch1Phase === 'run' || F.ch1Phase === 'talk') && !F.banner) {
        F.banner = { text: 'WARNING', sub: 'A Flying Armor Noise approaches!', t: 0, dur: 150, warn: true };
      }
      try { window.AudioManager && AudioManager.sfx('alarm'); } catch (err) {}
    },

    startBossFlee(F, e) {
      if (F.ch1Events.boss_flee) return;
      F.ch1Events.boss_flee = true;
      e.fleeing = true; e.phase = 'armor'; e.state = 'armor'; e.t = 0; e.cd = 0;
      e.face = 1; e.vx = 0;
      F.scriptLock = true; F.stageHold = true;
      F.banner = { text: 'IT\'S FALLING BACK', sub: 'The Armor flees toward the mountains…', t: 0, dur: 120, warn: true };
      try { AudioManager.sfx('alarm'); } catch (err) {}
    },

    updateFlee(F, e) {
      e.phase = 'armor'; e.state = 'armor';
      e.z += (170 - e.z) * 0.08;
      e.x += 9;
      e.y += (560 - e.y) * 0.04;
      e.face = 1;
      if (e.x > W + 220) {
        e.gone = true; e.fleeing = false;
        F.boss = null;
        F.enemies = F.enemies.filter(o => o !== e);
        this.afterBossFlee(F);
      }
    },

    afterBossFlee(F) {
      F.ch1Events.tunnel_drop = true;
      this.startTalk(F, TALK.tunnel_drop, true);
      F._talkDone = () => {
        F.ch1Phase = 'approach';
        F.scriptLock = false;
        F.stageHold = false;
        F.banner = { text: 'TUNNEL AHEAD', sub: 'The mouth is coming up fast!', t: 0, dur: 90 };
      };
    },

    updateApproach(F) {
      const smashAt = (F.st && F.st.smashAt) || 10580;
      if ((F.stageX || 0) >= smashAt && !F.scriptLock) this.startRoofSmash(F);
    },

    startRoofSmash(F) {
      F.ch1Phase = 'roofsmash'; F.scriptLock = true; F.stageHold = true;
      F.roofSmashT = 0;
      F.roofHole = { x: 640, y: 605, r: 0, t: 0 };
      if (F.p) { F.p.face = 1; F.setP && F.setP('idle'); }
      F.chrisCut = { x: 240, y: 610, z: 0, face: 1, visible: true, a: 1 };
      // Decode carriage art now so the dive into the interior does not hitch.
      const bg = (F.st && F.st.background) || {};
      img(bg.interior); img(bg.interiorFg);
    },

    updateRoofSmash(F) {
      F.roofSmashT = (F.roofSmashT || 0) + 1;
      const t = F.roofSmashT, p = F.p, c = F.chrisCut;
      // Continuous cutscene: walk in, jump, smash, drop — no post-impact hold.
      // Don't re-setP every frame (that would reset the anim timer).
      if (p && F.state === 'play') {
        if (t === 1 && F.setP) F.setP('walk');
        if (t < 28) {
          p.x += (600 - p.x) * 0.18;
        } else if (t === 28) {
          p.vz = 16; p.z = 1;
          if (F.setP) F.setP('jump');
        } else if (t < 44) {
          p.x += (640 - p.x) * 0.2;
        } else if (t === 44) {
          p.z = 0; p.vz = 0; p.x = 640;
          if (F.startMove) F.startMove('dive');
          else if (F.setP) F.setP('jump');
          F.flash = 16; F.flashColor = '#fff8d0'; F.shake = 20;
          try { AudioManager.sfx('boom'); } catch (err) {}
          if (F.roofHole) F.roofHole.r = 56;
        } else {
          if (F.roofHole) F.roofHole.r = Math.min(130, F.roofHole.r + 10);
          p.z = 0; p.vz = 0;
          p.y = (p.y || 610) + 16;
          if (F.setP && t === 45) F.setP('jump');
        }
      }
      if (c) {
        if (t < 44) c.x += (540 - c.x) * 0.16;
        else {
          c.z = 0;
          c.y = (c.y || 610) + 16;
          c.a = Math.max(0, 1 - (t - 48) / 16);
        }
      }
      // Cut to the carriage as soon as they have dropped off the roof (no empty-hole hold).
      if (t > 54) this.startInterior(F, false);
    },

    startInterior(F, fromJump) {
      const st = F.st || {};
      F.ch1Phase = fromJump ? 'interior' : 'interior_drop';
      F.interiorDropT = 0;
      F.scriptLock = !fromJump;
      F.stageHold = false;
      F.lock = null;
      F.wave = null; F.pending = []; F.enemies = [];
      F.waveIdx = 3;             // waves 4–6 (interior)
      F.goArrow = 0;
      F.boss = null;
      F.chrisCut = null;
      // We're inside the tunnel now; keep world scrolling for the window view.
      F.stageX = Math.max(F.stageX || 0, (st.entryWorld || 11680) + 40);
      F.worldScroll = Math.max(F.worldScroll || 0, F.stageX);
      const p = F.p;
      if (p) {
        p.x = 280; p.y = 610; p.face = 1; p.vx = 0;
        p.z = fromJump ? 0 : 220; p.vz = fromJump ? 0 : -1;
        if (F.setP) F.setP(fromJump ? 'idle' : 'jump');
      }
      F.camX = 0;
      if (fromJump) {
        F.banner = { text: 'INSIDE THE TRAIN', sub: 'Clear the carriages — move right!', t: 0, dur: 120 };
      }
    },

    updateInteriorDrop(F) {
      F.interiorDropT = (F.interiorDropT || 0) + 1;
      const p = F.p;
      if (p) {
        p.z = Math.max(0, (p.z || 0) - 16);
        if (p.z <= 0) { p.z = 0; p.vz = 0; }
      }
      if (F.interiorDropT === 4) { F.shake = 8; try { AudioManager.sfx('thump'); } catch (e) {} }
      if (F.interiorDropT > 16 && (!p || p.z <= 0)) {
        F.ch1Phase = 'interior';
        F.scriptLock = false;
        if (F.setP) F.setP('idle');
        F.banner = { text: 'INSIDE THE TRAIN', sub: 'Clear the carriages — move right!', t: 0, dur: 120 };
      }
    },

    startComeOut(F) {
      F.ch1Phase = 'comeout';
      F.scriptLock = true;
      F.comeOutT = 0;
      F.waveIdx = Math.max(F.waveIdx || 0, 6);
      F.banner = { text: "HIBIKI'S PLAN", sub: 'Back to the roof!', t: 0, dur: 90 };
    },

    updateComeOut(F) {
      F.comeOutT = (F.comeOutT || 0) + 1;
      const t = F.comeOutT, p = F.p;
      if (t < 40 && p) { p.z = Math.min(160, (p.z || 0) + 5); }
      if (t === 40) { F.flash = 18; F.flashColor = '#000'; }
      if (t > 55) this.finishComeOut(F);
    },

    finishComeOut(F) {
      const st = F.st || {};
      // Back onto the roof, already in the tunnel, at the existing decouple mark.
      F.ch1Phase = 'run';
      F.scriptLock = false;
      F.stageHold = false;
      F.lock = null;
      F.camX = 0;
      F.stageX = 16400;
      F.worldScroll = Math.max(F.worldScroll || 0, 16400);
      F.enemies = [];
      F.boss = null;
      F.gap = 0;
      if (F.p) { F.p.x = 420; F.p.y = 610; F.p.z = 0; F.p.vx = 0; if (F.setP) F.setP('idle'); }
      if (!F.ch1Events.decouple) {
        F.ch1Events.decouple = true;
        this.startDecouple(F);
      }
    },

    startDecouple(F) {
      F.ch1Phase = 'decouple'; F.scriptLock = true; F.gap = 0; F.decoupleT = 0;
      this.startTalk(F, TALK.decouple, true);
      F._talkDone = () => { /* uncouple continues until timer ends */ };
    },

    updateDecouple(F) {
      F.decoupleT = (F.decoupleT || 0) + 1;
      if (F.decoupleT > 40) F.gap = Math.min(520, (F.gap || 0) + 4.2);
      if (F.decoupleT % 4 === 0 && F.decoupleT < 160) {
        F.fx.push({ type: 'spark', x: 40 + (F.gap || 0) * 0.15, y: 500 + rnd(-10, 20), s: 1.2,
          rays: Array.from({ length: 7 }, () => ({ a: rnd(0, Math.PI * 2), l: rnd(20, 50) })), life: 10, max: 10 });
        if (F.decoupleT % 12 === 0) try { AudioManager.sfx('thump', { pitch: rnd(0.8, 1.1), vol: 0.45 }); } catch (e) {}
      }
      if (F.decoupleT > 280 && (!F.ch1Talk || F.ch1Talk.done)) {
        F.ch1Phase = 'exchange'; F.scriptLock = false; F.exchangeT = 0;
        F.banner = { text: "HIBIKI'S PLAN", sub: 'The forward cars pull for the exit!', t: 0, dur: 100 };
      }
    },

    updateExchange(F) {
      F.exchangeT = (F.exchangeT || 0) + 1;
      const exitSx = (F.st.exitWorld || 18880) - (F.stageX || 0);
      if (F.exchangeT > 240 || exitSx < 900) {
        if (!F.ch1Events.finale) { F.ch1Events.finale = true; this.startFinale(F); }
      }
    },

    startFinale(F) {
      F.ch1Phase = 'finale'; F.scriptLock = true; F.finaleT = 0; F.exitBloom = 0.4;
      this.startTalk(F, TALK.finale, true);
      F._talkDone = () => this.playFinaleUlt(F);
    },

    updateFinale(F) {
      F.finaleT = (F.finaleT || 0) + 1;
      F.exitBloom = Math.min(1, (F.exitBloom || 0) + 0.012);
      if ((!F.ch1Talk || F.ch1Talk.done) && F.finaleT > 40 && !F._finaleVid && !F._talkDone) this.playFinaleUlt(F);
    },

    playFinaleUlt(F) {
      if (F._finaleVid) return;
      F._finaleVid = true;
      const c = F.c, u = c && c.ultimate;
      const src = (u && u.video) || 'assets/video/hibiki_ultimate.mp4';
      const playVideo = window.SOTS && window.SOTS.playVideo;
      const after = () => {
        if (window.SOTS && window.SOTS.show) window.SOTS.show(null);
        F.state = 'play'; F.ch1Phase = 'smash'; F.smashT = 0; F.scriptLock = true;
        try { AudioManager.duck(1); } catch (e) {}
      };
      F.state = 'video';
      try { AudioManager.duck(0.85); } catch (e) {}
      if (playVideo) playVideo(src, after); else after();
    },

    updateSmash(F) {
      F.smashT = (F.smashT || 0) + 1;
      if (F.smashT === 1) {
        F.flash = 28; F.flashColor = '#fff8d0'; F.shake = 22;
        try { AudioManager.sfx('boom'); } catch (e) {}
        if (F.boss && !F.boss.gone) {
          F.finaleKill = true;
          F.boss.hp = 0; F.boss.dead = true; F.boss.state = 'dying'; F.boss.t = 0; F.boss.phase = 'defeat';
          F.stats.kills++;
        }
      }
      if (F.smashT > 28) { F.ch1Phase = 'collapse'; F.collapseT = 0; this.seedDebris(F); }
    },

    seedDebris(F) {
      F.debris = [];
      for (let i = 0; i < 46; i++) {
        F.debris.push({
          x: rnd(80, 1200), y: rnd(-80, 200), vx: rnd(-6, 6), vy: rnd(1, 9),
          r: rnd(8, 28), rot: rnd(0, 6), vr: rnd(-0.2, 0.2), life: 180,
          c: Math.random() < 0.5 ? '#3a322c' : '#2a2420'
        });
      }
    },

    updateCollapse(F) {
      F.collapseT = (F.collapseT || 0) + 1;
      F.shake = Math.max(F.shake, 14 - F.collapseT * 0.06);
      if (F.collapseT % 8 === 0) F.flash = Math.max(F.flash, 6);
      F.flashColor = '#f4e6c0';
      for (const d of F.debris) { d.x += d.vx; d.y += d.vy; d.vy += 0.25; d.rot += d.vr; d.life--; }
      if (F.collapseT > 160) { F.ch1Phase = 'emerge'; F.emergeT = 0; F.exitBloom = 0; }
    },

    updateEmerge(F) {
      F.emergeT = (F.emergeT || 0) + 1;
      F.stageX = Math.max(F.stageX, (F.st.exitWorld || 18880) + 200);
      F.shake *= 0.9;
      if (F.emergeT === 20) F.banner = { text: 'MISSION CLEAR!', sub: '', t: 0, dur: 999 };
      if (F.emergeT === 20) try { AudioManager.sfx('confirm'); } catch (e) {}
      if (F.emergeT > 150 && F.state === 'play') {
        F.state = 'clear'; F.endT = 40; F.scriptLock = true;
      }
    },

    updateBoss(F, e) {
      const p = F.p, def = e.def, A = def.attack; e.t++;
      if (e.flash > 0) e.flash--;
      e.x += e.vx; e.vx *= 0.9; if (Math.abs(e.vx) < 0.05) e.vx = 0;
      if (e.state === 'dying' || e.phase === 'defeat') {
        e.z = Math.max(0, (e.z || 0) - 2);
        if (e.t > 90) e.gone = true;
        F.dustFx && F.dustFx(e);
        return true;
      }
      if (e.fleeing) { this.updateFlee(F, e); return true; }
      // Frozen during scripted beats, except hover during talk / exchange / run.
      if (F.scriptLock && F.ch1Phase !== 'exchange' && F.ch1Phase !== 'run' && F.ch1Phase !== 'talk') {
        return true;
      }
      // 50% HP: leave the forest fight and start the tunnel / roof-smash sequence.
      if (!F.ch1Events.boss_flee && F.ch1Phase === 'run' && e.hp <= e.hpMax * 0.5) {
        this.startBossFlee(F, e);
        this.updateFlee(F, e);
        return true;
      }
      if (e.state === 'hit') {
        if (e.t > (e.stun || 16)) { e.state = e.phase === 'armor' ? 'armor' : 'fly'; e.t = 0; e.cd = 30; }
        return true;
      }
      if (e.state === 'xform') {
        e.z += (80 - e.z) * 0.1;
        e.x += (clamp(e.x, 200, W - 200) - e.x) * 0.04;
        if (e.t > 55) {
          e.phase = 'armor'; e.state = 'armor'; e.t = 0; e.cycleT = 0; e.cd = 20;
        }
        return true;
      }
      // Cycle: low "normal" (attackable) for a few seconds, then armor fly + simple
      // attacks for a few seconds, then back. Finale exchange keeps the current phase.
      if (F.ch1Phase === 'run' || F.ch1Phase === 'talk' || F.ch1Phase === 'exchange') {
        e.cycleT = (e.cycleT || 0) + 1;
        if (e.phase === 'fly' && e.state === 'fly' && e.cycleT > 330) {
          e.state = 'xform'; e.t = 0; e.vx = 0;
          F.banner = { text: 'ARMOR MODE', sub: 'It\'s taking the air!', t: 0, dur: 70 };
          return true;
        }
        if (e.phase === 'armor' && (e.state === 'armor' || e.state === 'recover') && e.cycleT > 240) {
          e.phase = 'fly'; e.state = 'fly'; e.t = 0; e.cycleT = 0; e.cd = 30;
          return true;
        }
      }
      if (e.phase === 'fly' || e.state === 'fly' || e.state === 'swoop' || e.state === 'flap') {
        this.aiFly(F, e, p);
        return true;
      }
      if (e.phase === 'armor' || e.state === 'armor' || e.state === 'ram' || e.state === 'recover' || e.state === 'dart') {
        this.aiArmor(F, e, p, A);
        return true;
      }
      return true;
    },

    // Normal phase: stay LOW so the player can actually hit it (hit test requires z <= 90).
    aiFly(F, e, p) {
      const hoverZ = 36;
      const lowZ = 14;
      if (e.state === 'swoop') {
        const dur = 64;
        const k = e.t / dur;
        if (k < 0.55) e.z += (lowZ - e.z) * 0.22;
        else e.z += (hoverZ - e.z) * 0.14;
        e.x += e.face * 6;
        if (k > 0.1 && k < 0.65) {
          const reach = e.def.width * 0.45 + 30;
          if (Math.abs(p.x - e.x) < reach && Math.abs(p.y - e.y) < 50 && p.z < 50 && e.z < 70) {
            F.hurtPlayer(e.def.attack.dmg, e.face, 6, 0.18);
          }
        }
        if (e.t > dur || e.x < 70 || e.x > W - 70) {
          e.state = 'fly'; e.t = 0; e.cd = rnd(50, 90); e.face = e.x > p.x ? -1 : 1;
          e.x = clamp(e.x, 80, W - 80);
        }
        return;
      }
      e.state = 'fly';
      e.z += (hoverZ + Math.sin((F.t + e.seed) * 0.06) * 8 - e.z) * 0.12;
      const tx = clamp(p.x + Math.sin((F.t + e.seed) * 0.02) * 140, 180, W - 180);
      if (Math.abs(tx - e.x) > 8) e.x += Math.sign(tx - e.x) * e.def.speed;
      e.y += (clamp(p.y, F.st.laneTop, F.st.laneBottom) - e.y) * 0.05;
      e.face = e.x > p.x ? -1 : 1;
      e.cd--;
      if (e.cd <= 0 && F.state === 'play' && !F.scriptLock) {
        e.state = 'swoop'; e.t = 0; e.face = e.x > p.x ? -1 : 1;
      }
    },

    // Armor phase: flies around with simple dart / ram attacks for a few seconds.
    aiArmor(F, e, p, A) {
      const hoverZ = 150;
      if (e.state === 'dart' || e.state === 'ram') {
        const dur = 50;
        const k = e.t / dur;
        if (k < 0.35) e.z += (70 - e.z) * 0.16;
        else e.z += (hoverZ - e.z) * 0.1;
        e.vx = e.ramDir * 11;
        const reach = e.def.width * 0.5 + 30;
        if (k > 0.1 && k < 0.55 && Math.abs(p.x - e.x) < reach && Math.abs(p.y - e.y) < 40 && p.z < 40 && e.z < 100) {
          F.hurtPlayer(A.dmg, e.ramDir, A.shake, A.knockdown);
        }
        if (e.x < 50 || e.x > W - 50 || e.t > dur) {
          e.state = 'recover'; e.t = 0; e.vx = 0;
          e.x = clamp(e.x, 70, W - 70);
        }
        return;
      }
      if (e.state === 'recover') {
        e.z += (hoverZ - e.z) * 0.1;
        if (e.t > 36) { e.state = 'armor'; e.t = 0; e.cd = rnd(24, 50); }
        return;
      }
      e.state = 'armor';
      e.z += (hoverZ + Math.sin((F.t + e.seed) * 0.07) * 16 - e.z) * 0.1;
      const tx = clamp(p.x + Math.cos((F.t + e.seed) * 0.025) * 260, 160, W - 160);
      if (Math.abs(tx - e.x) > 8) e.x += Math.sign(tx - e.x) * (e.def.speed + 0.8);
      e.y += (clamp(p.y, F.st.laneTop, F.st.laneBottom) - e.y) * 0.05;
      e.face = e.x > p.x ? -1 : 1;
      e.cd--;
      if (e.cd <= 0 && F.state === 'play' && !F.scriptLock) {
        e.state = 'dart'; e.t = 0; e.ramDir = e.x > p.x ? -1 : 1; e.face = e.ramDir;
      }
    },

    bossFrame(e) {
      const A = e.def.anims || {};
      if (e.state === 'dying' || e.phase === 'defeat') return animFrame(A.defeat || { frames: ['defeat0'] }, e.t);
      if (e.state === 'hit') return 'hurt';
      if (e.state === 'xform') return animFrame(A.xform, e.t);
      if (e.state === 'ram' || e.state === 'dart') return animFrame(A.ram, e.t);
      if (e.phase === 'armor' || e.state === 'armor' || e.state === 'recover' || e.fleeing) return 'armor_idle';
      if (e.state === 'swoop') return animFrame(A.swoop, e.t);
      if (e.t % 80 < 18) return animFrame(A.flap, e.t);
      return animFrame(A.fly, e.t);
    },

    tile(ctx, im, scroll, y, dw, dh) {
      if (!im || !im.naturalWidth) return;
      const w = dw || im.naturalWidth, h = dh || im.naturalHeight;
      let o = -Math.round(scroll) % w; if (o > 0) o -= w;
      for (let x = o; x < W; x += w) ctx.drawImage(im, x, y, w, h);
    },

    placePortal(ctx, im, openingSx, cx, flip) {
      if (!im || !im.naturalWidth) return;
      const acx = flip ? (im.naturalWidth - 1 - cx) : cx;
      const x = openingSx - acx;
      if (x > W || x + im.naturalWidth < 0) return;
      if (!flip) { ctx.drawImage(im, x, 0); return; }
      ctx.save(); ctx.translate(x + im.naturalWidth, 0); ctx.scale(-1, 1); ctx.drawImage(im, 0, 0); ctx.restore();
    },

    // Clip the front portal frame into behind/front bands.
    // behind: only the LEFT solid leg below splitY (x < opening).
    // front: the arch/crown, and the whole RIGHT leg including below the roofline.
    placePortalBand(ctx, im, openingSx, cx, flip, splitY, band) {
      ctx.save();
      ctx.beginPath();
      if (band === 'behind') {
        ctx.rect(0, splitY, openingSx, H - splitY);
      } else {
        ctx.rect(0, 0, W, splitY);
        ctx.rect(openingSx, splitY, W - openingSx, H - splitY);
      }
      ctx.clip();
      this.placePortal(ctx, im, openingSx, cx, flip);
      ctx.restore();
    },

    portalFrameSplitY(F) {
      const top = (F.st && F.st.trainTop != null) ? F.st.trainTop : 430;
      return top - 50; // include the ice cap so pillars don't cut the roofline
    },

    drawPortalFrames(F, ctx, band) {
      const st = F.st, bg = st.background || {}, stageX = F.stageX || 0;
      const frame = img(bg.portalFrame);
      if (!frame || !frame.naturalWidth) return;
      const emerge = F.ch1Phase === 'emerge' || stageX > (st.exitWorld || 18880) + 80;
      if (emerge) return;
      const splitY = this.portalFrameSplitY(F);
      const entrySx = (st.entryWorld || 11680) - stageX;
      const exitSx = (st.exitWorld || 18880) - stageX;
      this.placePortalBand(ctx, frame, entrySx, FRONT_CX, false, splitY, band);
      this.placePortalBand(ctx, frame, exitSx, FRONT_CX, true, splitY, band);
    },

    insideAt(F, sx) {
      const entry = (F.st.entryWorld || 11680) - (F.stageX || 0);
      const exit = (F.st.exitWorld || 18880) - (F.stageX || 0);
      const a = entry - FRONT_RX, b = exit - FRONT_RX;
      return sx >= a && sx < b ? 1 : 0;
    },

    drawMoon(ctx, a) {
      if (a <= 0) return;
      const { x, y, r } = MOON;
      ctx.save(); ctx.globalAlpha = a;
      const g = ctx.createRadialGradient(x, y, r * 0.2, x, y, r * 2.2);
      g.addColorStop(0, 'rgba(255,244,210,0.55)'); g.addColorStop(1, 'rgba(255,244,210,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r * 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6e4'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    },

    drawBG(F) {
      if (this.isInterior(F)) { this.drawInteriorBG(F); return; }
      const ctx = ctx2d(); if (!ctx) return;
      const st = F.st, bg = st.background || {}, world = F.worldScroll || 0, stageX = F.stageX || 0;
      const sky = img(bg.sky), far = img(bg.far), mid = img(bg.mid), tun = img(bg.tunnel), train = img(bg.train);
      const back = img(bg.portalBack);
      const entrySx = (st.entryWorld || 11680) - stageX;
      const exitSx = (st.exitWorld || 18880) - stageX;
      const emerge = F.ch1Phase === 'emerge' || stageX > (st.exitWorld || 18880) + 80;
      const kIn = this.insideAt(F, W * 0.5);

      this.tile(ctx, sky, world * 0.08, 0, sky && sky.naturalWidth, H);
      if (!sky || !sky.naturalWidth) { ctx.fillStyle = '#071018'; ctx.fillRect(0, 0, W, H); }
      this.tile(ctx, far, world * FAR_K, 428 - (far && far.naturalHeight || 220));
      if (!emerge && kIn < 0.95) this.drawMoon(ctx, 1 - kIn);
      this.tile(ctx, mid, world * MID_K, 432 - (mid && mid.naturalHeight || 460));

      const fill0 = entrySx - FRONT_RX, fill1 = exitSx - FRONT_RX;
      if (tun && tun.naturalWidth && fill1 > fill0 && fill1 > 0 && fill0 < W && !emerge) {
        ctx.save();
        ctx.beginPath(); ctx.rect(Math.max(0, fill0), 0, Math.min(W, fill1) - Math.max(0, fill0), H); ctx.clip();
        this.tile(ctx, tun, world, 0);
        ctx.restore();
      }

      if (back && !emerge) {
        this.placePortal(ctx, back, entrySx, BACK_CX, false);
        this.placePortal(ctx, back, exitSx, BACK_CX, true);
      }
      if (F.exitBloom && !emerge) {
        const a = F.exitBloom * 0.55;
        const g = ctx.createRadialGradient(exitSx, 320, 10, exitSx, 320, 520);
        g.addColorStop(0, `rgba(210,230,255,${a})`); g.addColorStop(1, 'rgba(210,230,255,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(exitSx, 320, 520, 0, Math.PI * 2); ctx.fill();
      }

      this.drawPortalFrames(F, ctx, 'behind');
      this.drawTrain(F, ctx, train, kIn, world);
      this.drawWind(F, ctx, kIn);
      this.drawRoofHole(F, ctx);
    },

    drawInteriorBG(F) {
      const ctx = ctx2d(); if (!ctx) return;
      const st = F.st, bg = st.background || {}, world = F.worldScroll || 0;
      // Window-tunnel dungeon layer (roof uses bg_tunnel.png). Both unlit.
      const tun = img(bg.windowTunnel) || img(bg.tunnel), wall = img(bg.interior);
      const cam = Number.isFinite(F.camX) ? F.camX : 0;
      if (tun && tun.naturalWidth) this.tile(ctx, tun, world * 1.45, 0);
      else { ctx.fillStyle = '#1a1b1e'; ctx.fillRect(0, 0, W, H); }
      if (wall && wall.naturalWidth) {
        ctx.drawImage(wall, Math.round(-cam), 0);
      } else {
        ctx.fillStyle = '#26282c'; ctx.fillRect(0, 0, W, H);
      }
    },

    drawTrain(F, ctx, train, kIn, world) {
      const top = (F.st.trainTop != null) ? F.st.trainTop : 430;
      const xoff = (F.st.trainX != null) ? F.st.trainX : 40;
      if (!train || !train.naturalWidth) {
        ctx.fillStyle = '#2a3344'; ctx.fillRect(0, top, W, H - top); return;
      }
      const drawOne = (im, x, alpha) => { ctx.globalAlpha = alpha; ctx.drawImage(im, x, top); ctx.globalAlpha = 1; };
      // Fixed ice cap on the roofline (was scrolling with the mid forest layer).
      const ice = img((F.st.background || {}).trainIce);
      const drawIce = (x) => {
        if (!ice || !ice.naturalWidth) return;
        const iy = top - ((ice.naturalHeight || 48) - 2);
        ctx.drawImage(ice, x, iy);
      };
      drawIce(xoff);
      drawOne(train, xoff, 1);
      if (F.gap > 8) {
        drawIce(xoff - 720 - F.gap);
        drawOne(train, xoff - 720 - F.gap, 1);
      }
      if (kIn > 0.02) {
        // Unlit dungeon: a fixed darkening only. No moving lamp glows on the train.
        ctx.save();
        ctx.globalAlpha = 0.32 * kIn;
        ctx.fillStyle = '#0b0d10';
        ctx.fillRect(0, top, W, H - top);
        ctx.restore();
      }
    },

    drawRoofHole(F, ctx) {
      const h = F.roofHole; if (!h || !h.r) return;
      const x = h.x, y = h.y, rx = h.r * 1.2, ry = h.r * 0.62;
      ctx.save();
      // Warm carriage light leaking out of the hole, then a dark pit.
      const glow = ctx.createRadialGradient(x, y, 4, x, y, rx * 1.6);
      glow.addColorStop(0, 'rgba(255,200,110,0.35)');
      glow.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = glow; ctx.beginPath(); ctx.ellipse(x, y, rx * 1.6, ry * 1.6, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0a0706';
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.08, 0, Math.PI * 2); ctx.fill();
      const pit = ctx.createRadialGradient(x, y - ry * 0.2, 2, x, y, rx);
      pit.addColorStop(0, 'rgba(40,28,20,0.3)');
      pit.addColorStop(1, 'rgba(0,0,0,0.95)');
      ctx.fillStyle = pit; ctx.beginPath(); ctx.ellipse(x, y, rx * 0.92, ry * 0.92, -0.08, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, -0.08, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(210,170,90,0.9)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(x, y, rx + 2, ry + 2, -0.08, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(180,140,80,0.85)'; ctx.lineWidth = 3;
      for (let i = 0; i < 8; i++) {
        const a = i * 0.8 + 0.2;
        ctx.beginPath();
        ctx.moveTo(x + Math.cos(a) * rx * 0.92, y + Math.sin(a) * ry * 0.92);
        ctx.lineTo(x + Math.cos(a) * (rx + 22), y + Math.sin(a) * (ry + 14));
        ctx.stroke();
      }
      ctx.restore();
    },

    drawWind(F, ctx, kIn) {
      if (kIn > 0.8) return;
      ctx.save(); ctx.strokeStyle = `rgba(200,220,255,${0.22})`; ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const y = 60 + ((i * 47 + (F.worldScroll || 0) * 0.2) % 360);
        const x = W - ((F.worldScroll * 3 + i * 160) % (W + 200));
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 70, y + 2); ctx.stroke();
      }
      ctx.restore();
    },

    drawChris(F, ctx) {
      const c = F.chrisCut; if (!c || c.visible === false) return;
      const im = img((F.st.background || {}).chrisChibi);
      const a = c.a == null ? 1 : c.a;
      if (a <= 0) return;
      ctx.save(); ctx.globalAlpha = a;
      const x = c.x, y = (c.y || 610) - (c.z || 0);
      if (im && im.naturalWidth) {
        // Approved Chris chibi: slightly shorter than Hibiki (cell 290 * 0.82).
        const hibH = (((window.SOTS_SPRITE_META || {})['hibiki_anim'] || {}).cell || [284, 290])[1] * 0.82;
        const sc = (hibH * 0.90) / im.naturalHeight;
        const w = im.naturalWidth * sc, h = im.naturalHeight * sc;
        if (c.face < 0) {
          ctx.translate(x, y); ctx.scale(-1, 1);
          ctx.drawImage(im, -w / 2, -h, w, h);
        } else {
          ctx.drawImage(im, x - w / 2, y - h, w, h);
        }
      }
      ctx.restore();
    },

    drawFG(F) {
      const ctx = ctx2d(); if (!ctx) return;
      if (this.isInterior(F)) {
        const fg = img((F.st.background || {}).interiorFg);
        const cam = Number.isFinite(F.camX) ? F.camX : 0;
        if (fg && fg.naturalWidth) ctx.drawImage(fg, Math.round(-cam), 0);
        if (F.ch1Phase === 'comeout' && (F.comeOutT || 0) > 40) {
          ctx.fillStyle = `rgba(0,0,0,${Math.min(1, ((F.comeOutT || 0) - 40) / 16)})`;
          ctx.fillRect(0, 0, W, H);
        }
        this.drawTalk(F, ctx);
        return;
      }
      this.drawChris(F, ctx);
      this.drawPortalFrames(F, ctx, 'front');
      if (F.ch1Phase === 'collapse' || F.ch1Phase === 'emerge') this.drawDebris(F, ctx);
      this.drawTalk(F, ctx);
    },

    drawDebris(F, ctx) {
      const a = F.ch1Phase === 'emerge' ? Math.max(0, 1 - (F.emergeT || 0) / 80) : 1;
      for (const d of (F.debris || [])) {
        ctx.save(); ctx.globalAlpha = a * Math.max(0, d.life / 180);
        ctx.translate(d.x, d.y); ctx.rotate(d.rot);
        ctx.fillStyle = d.c; ctx.fillRect(-d.r, -d.r * 0.6, d.r * 2, d.r * 1.2);
        ctx.restore();
      }
      if (F.ch1Phase === 'collapse') {
        ctx.globalAlpha = Math.min(0.55, (F.collapseT || 0) / 40);
        ctx.fillStyle = '#1a140c'; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = 1;
      }
    },

    drawTalk(F, ctx) {
      const T = F.ch1Talk; if (!T || T.done || !T.lines[T.i]) return;
      const line = T.lines[T.i], name = (line.speaker || '') + (line.comms ? ' (comms)' : '');
      ctx.save();
      ctx.fillStyle = 'rgba(6,8,16,0.78)'; ctx.fillRect(70, 520, 1140, 118);
      ctx.strokeStyle = 'rgba(255,176,74,0.85)'; ctx.lineWidth = 3; ctx.strokeRect(70, 520, 1140, 118);
      ctx.font = "700 22px Pixelify, sans-serif"; ctx.fillStyle = '#ffd36a'; ctx.textAlign = 'left';
      ctx.fillText(name, 96, 552);
      ctx.font = '22px Pixelify, sans-serif'; ctx.fillStyle = '#fff8ea';
      const text = line.text || '';
      const words = text.split(' '), lines = []; let cur = '';
      for (const w of words) {
        const t = cur ? cur + ' ' + w : w;
        if (ctx.measureText(t).width > 1080) { if (cur) lines.push(cur); cur = w; } else cur = t;
      }
      if (cur) lines.push(cur);
      lines.slice(0, 3).forEach((ln, i) => ctx.fillText(ln, 96, 586 + i * 26));
      ctx.restore();
    }
  };

  window.SOTS_CH1 = CH1;
})();
