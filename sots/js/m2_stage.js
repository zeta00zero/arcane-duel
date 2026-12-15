// ============================================================
//  MISSION 2 - "Queens of Music" concert stage. Tsubasa vs Maria (Black Gungnir).
//  Beats: concert intro -> Noise + hostages -> declaration -> Maria's chant +
//  transformation cutscene -> Maria frees the hostages (against Nastassja's orders) and confronts Tsubasa ->
//  Tsubasa tries to escape and Maria kicks her off the stage -> Tsubasa resolves to transform anyway ->
//  Shinji cuts the live stream and the stage lights (blackout) -> Tsubasa transforms -> boss fight
//  (Maria 600 HP, all 5 moves) -> win. The earlier phase-1 survival section was removed.
//  Loaded after ch1_stage.js; hooks are called from game.js when stage.kind === 'concert'.
//  Genjuro is comms/portrait text only (no sprite).
// ============================================================
(function () {
  'use strict';
  const META = window.SOTS_SPRITE_META = window.SOTS_SPRITE_META || {};
  META['m2/maria_anim'] = {
    cell: [512, 290], anchor: [146, 285], cols: 15,
    frames: { idle0: 0, idle1: 1, idle2: 2, idle3: 3, idle4: 4, idle5: 5, idle6: 6, idle7: 7, walk0: 8, walk1: 9,
      atk_thrust: 10, atk_horizon_charge: 11, atk_horizon_fire: 12, atk_cape: 13, atk_raise: 14 }
  };
  const W = 1280, H = 720;
  const IDLE = ['idle0', 'idle1', 'idle2', 'idle3', 'idle4', 'idle5', 'idle6', 'idle7'];
  const XF = [1, 2, 3, 4, 5, 6, 7, 8].map(i => `assets/img/m2/maria_xf${i}.webp`);
  // cutscene beat lengths (s) from the plan: total ~9.5 s
  const XF_DURS = [90, 72, 60, 60, 72, 72, 66, 78];
  const CHANT = 'assets/audio/maria_chant.mp3';
  const PORTRAIT = { Maria: 'assets/img/m2/maria_portrait.webp', Genjuro: 'assets/img/m2/genjuro_portrait.webp',
    TsubasaConcert: 'assets/img/m2/tsubasa_concert_portrait.webp' };   // Tsubasa in her concert costume: used before she transforms

  const rnd = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const S = () => window.SOTS || {};
  const img = src => (S().img ? S().img(src) : null);
  const D = () => window.SOTS_DATA;

  // Dialogue: placeholder lines written for this build; swap for the real script later.
  const TALK = {
    intro: [
      { speaker: 'Narrator', text: "Tsubasa's concert with the diva Maria reaches its climax at the Queens of Music stage." },
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: 'Maria... your voice is beautiful tonight.' }
    ],
    noise: [
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'Thank you, everyone. But the show is not over yet.' },
      { speaker: 'Announcement', text: 'Noise! Noise have appeared on the stage! Nobody move!' },
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: 'Noise?! Here, in the middle of the concert?!' },
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'The audience stays where it is. They are my hostages now, and the whole world is watching this broadcast.' },
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: 'Maria, stop this! Let them go!' }
    ],
    declare: [
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'I am Maria. This is Black Gungnir.' },
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'We are the successors of Finé. World leaders: you have 24 hours.' },
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'Now then... let me sing.' }
    ],
    confront: [
      { speaker: 'Nastassja', comms: true, text: 'Maria. Keep the hostages. That is an order.' },
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'Forgive me, Nastassja. The hostages are free. Go, all of you!' },
      { speaker: 'Narrator', text: 'The audience flees the hall. Maria turns to face Tsubasa.' },
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'Now it is just you and me, Tsubasa.' },
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: 'Maria... why? We sang on this stage together!' }
    ],
    escape: [
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: 'I have to get away from here... somewhere I can transform without being seen!' }
    ],
    kicked: [
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: 'Running away, Tsubasa? There is nowhere on this stage for you to hide.' }
    ],
    resolve: [
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: '...No. I cannot run. Not while Maria is here.' },
      { speaker: 'Tsubasa', portrait: PORTRAIT.TsubasaConcert, text: 'Even if the whole world sees me... even if it ends my career as an idol, I will transform and fight!' }
    ],
    lights: [
      { speaker: 'Shinji', comms: true, text: 'Tsubasa, wait! I am cutting the live stream and the stage lights. Now!' },
      { speaker: 'Narrator', text: 'The live broadcast is interrupted. The stage lights go out. In the darkness, nobody can see Tsubasa transform.' },
      { speaker: 'Shinji', comms: true, text: 'The stream is cut and the lights are out. Your secret is safe. Now is your chance. Transform, Tsubasa!' }
    ],
    fightstart: [
      { speaker: 'Tsubasa', portrait: 'transformed', text: 'Imyuteus Ame-no-Habakiri tron! ...Maria. Now I can fight you!' }
    ],
    outro: [
      { speaker: 'Maria', portrait: PORTRAIT.Maria, text: '...Impressive, Tsubasa. But this is only the beginning.' },
      { speaker: 'Narrator', text: 'Maria withdraws from the stage. To be continued.' }
    ]
  };

  const MOVES = {
    thrust:  { tele: [30, 24], active: 8,  rec: 26, cd: [70, 55],  dmg: [8, 10],  pose: 'atk_thrust' },
    pains:   { tele: [40, 32], active: 30, rec: 30, cd: [150, 110], dmg: [10, 14], pose: 'atk_thrust' },
    cape:    { tele: [34, 28], active: 10, rec: 28, cd: [130, 100], dmg: [9, 12],  pose: 'atk_cape' },
    horizon: { tele: [60, 60], active: 26, rec: 36, cd: [240, 240], dmg: [0, 18],  pose: 'atk_horizon_charge' },
    summon:  { tele: [45, 40], active: 12, rec: 30, cd: [420, 360], dmg: [0, 0],   pose: 'atk_raise' }
  };

  const M2 = {
    isConcert(st) { return !!(st && st.kind === 'concert'); },
    assets() {
      const b = ['assets/img/m2/m2_stage_back.png', 'assets/img/m2/m2_stage_floor.png', 'assets/img/m2/m2_stage_fg.png',
        'assets/img/m2/maria_anim.png', PORTRAIT.Maria, PORTRAIT.Genjuro, PORTRAIT.TsubasaConcert];
      return b.concat(XF);
    },

    // ---------------- lifecycle ----------------
    enter(F) {
      const st = F.st;
      F.m2 = { phase: 'intro', pt: 0, talk: null, after: null, dark: 0,
        xf: null, esc: null, bcast: 0, offstage: false, chant: false, hint: null, hintT: 0, beam: null, flick: 0, noiseSpawned: false };
      F.boss = null; F.scriptLock = true; F.lock = 0; F.camX = 0;
      F.p.x = 380; F.p.y = 620; F.p.face = 1;
      F.banner = null; F.songT = 0;
      this.spawnMaria(F, 900, 615);
      F.boss.state = 'm_idle';
      this.startTalk(F, TALK.intro, () => this.beginNoise(F));
    },
    exit(F) { this.stopChant(); },

    spawnMaria(F, x, y) {
      const def = D().enemies.maria;
      const e = { id: S().nextUid ? S().nextUid() : 9001, type: 'maria', def, x, y, z: 0, vx: 0, vz: 0, hp: def.hp, hpMax: def.hp,
        face: -1, state: 'm_idle', t: 0, cd: 60, flash: 0, stun: 0, seed: 0, offscreen: false, wd: 0, still: 0,
        mv: null, mvT: 0, cds: { thrust: 40, pains: 150, cape: 200, horizon: 120, summon: 260 }, dashing: false, hitDone: false };
      F.enemies.push(e); F.boss = e;
      return e;
    },
    spawnNoise(F, x, y) {
      const type = Math.random() < 0.35 ? 'blob' : 'noisy', def = D().enemies[type];
      const e = { id: S().nextUid ? S().nextUid() : 9100, type, def, x, y, z: 0, vx: 0, vz: 0, hp: def.hp, hpMax: def.hp,
        face: x > F.p.x ? -1 : 1, state: 'walk', t: 0, cd: rnd(40, 90), flash: 0, stun: 0, seed: Math.random() * 100, offscreen: false, wd: 0, still: 0, m2add: true };
      F.enemies.push(e); return e;
    },
    noiseAlive(F) { return F.enemies.filter(e => e.m2add && !e.dead && !e.gone).length; },

    // ---------------- dialogue ----------------
    startTalk(F, lines, after) {
      const M = F.m2; M.talk = { lines, i: 0, t: 0, n: 0 }; M.after = after || null;
      F.scriptLock = true;
    },
    updateTalk(F) {
      const M = F.m2, T = M.talk; if (!T) return;
      const line = T.lines[T.i], Input = S().Input;
      T.t++; T.n = Math.min((line.text || '').length, T.n + 1.4);
      const full = T.n >= (line.text || '').length;
      const press = Input && (Input.consume('confirm') || Input.consume('light'));
      const auto = T.t > 150 + (line.text || '').length * 2.4;
      if ((press && T.t > 6) || auto) {
        if (press && !full) { T.n = (line.text || '').length; return; }
        T.i++; T.t = 0; T.n = 0;
        if (T.i >= T.lines.length) { M.talk = null; const fn = M.after; M.after = null; if (fn) fn(); }
      }
    },

    // ---------------- beat flow ----------------
    beginNoise(F) {
      const M = F.m2; M.phase = 'noise'; M.pt = 0;
      [[120, 560], [1160, 560], [1160, 690], [140, 690]].forEach(([x, y], i) => { const e = this.spawnNoise(F, x, y); e.delayShow = i; });
      F.banner = { text: 'NOISE!', sub: 'The audience is being held hostage', t: 0, dur: 110, warn: true };
      try { AudioManager.sfx('alarm'); } catch (e) {}
      this.startTalk(F, TALK.noise, () => this.beginDeclare(F));
    },
    beginDeclare(F) {
      const M = F.m2; M.phase = 'declare';
      this.startTalk(F, TALK.declare, () => this.beginCutscene(F));
      this.playChant(true);
    },
    playChant(loop) {
      try { AudioManager.playMusic(CHANT, { loop: !!loop, start: 0 }); this._chant = true; } catch (e) {}
    },
    stopChant() { if (this._chant) { try { AudioManager.stopMusic(); } catch (e) {} this._chant = false; } },
    beginCutscene(F) {
      const M = F.m2; M.phase = 'cutscene'; M.pt = 0; M.xf = { t: 0 }; F.scriptLock = true;
      F.banner = null;
      try { AudioManager.sfx('shine'); } catch (e) {}
    },
    endCutscene(F) {
      const M = F.m2; M.xf = null; M.phase = 'confront';
      this.stopChant();
      F.flash = 20; F.flashColor = '#fff';
      F.enemies.filter(e => e.m2add && !e.dead).forEach(e => { e.dead = true; e.state = 'dying'; e.t = 0; });
      if (G_song(F)) { try { AudioManager.playMusic(G_song(F), { loop: true, start: 0 }); } catch (e) {} }
      this.startTalk(F, TALK.confront, () => this.beginEscapeTalk(F));
    },
    // Tsubasa tries to slip away to transform; Maria kicks her off the stage
    beginEscapeTalk(F) {
      const M = F.m2; M.phase = 'escape'; M.pt = 0;
      this.startTalk(F, TALK.escape, () => this.beginEscape(F));
    },
    beginEscape(F) {
      const M = F.m2, b = F.boss, p = F.p; M.phase = 'escape'; M.pt = 0; M.talk = null;
      F.scriptLock = true;
      M.esc = { t: 0, hit: false, shot: false, lane: p.y, mx: b ? b.x : 900 };
      p.face = -1; F.setP('walk');
    },
    updateEscape(F) {
      const M = F.m2, E = M.esc, p = F.p, b = F.boss; if (!E) return;
      if (M.talk && M.phase !== 'escape') return;
      E.t++;
      if (!E.hit) {
        // Tsubasa runs for the left wing
        if (p.state !== 'walk') F.setP('walk');
        p.face = -1; p.x = Math.max(150, p.x - 4.2); p.wd = (p.wd || 0) + 4.2;
        if (b) {
          b.face = -1;
          if (E.t < 34) { b.x -= 3.2; b.state = 'm_walk'; b.wd = (b.wd || 0) + 3.2; }
          else if (E.t < 62) { b.state = 'm_tele'; b.mv = 'pains'; b.mvT = E.t - 34; }
          else {   // PAINS thrust: Maria dashes after her
            if (b.state !== 'm_active') { b.state = 'm_active'; b.mvT = 0; try { AudioManager.sfx('dash'); } catch (e) {} }
            b.x -= 13;
            if (b.x - p.x < 95) {
              E.hit = true; E.t = 0;
              F.flash = 8; F.flashColor = '#fff'; F.shake = Math.max(F.shake, 12);
              try { AudioManager.sfx('heavy'); } catch (e) {}
              try { AudioManager.sfx('hurt'); } catch (e) {}
              F.setP('down'); p.z = 1; p.vz = 12; p.vx = -6; M.freeMove = true;
              F.texts.push({ x: p.x, y: p.y - 200, s: 'KICKED OFF!', life: 60, c: '#ffd36a', sz: 36 });
              b.state = 'm_recover'; b.mvT = 0;
            }
          }
          b.x = Math.max(60, b.x);
        }
        return;
      }
      // airborne after the hit: keep flying left, off the stage edge
      if (!M.offstage) { p.vx = -6; }   // slow arc so the knock-off reads on screen
      if (b && b.state === 'm_recover' && b.mvT > 30) { b.state = 'm_idle'; b.mv = null; b.t = 0; }
      if (!E.shot && p.x < 120 && p.z > 20) { E.shot = true; M.kickShot = true; }
      if (M.offstage) { p.x = -300; p.vx = 0; p.z = 0; }   // stays out of sight until she returns transformed
      if (p.x < -140) {
        M.offstage = true;
        if (E.t > 40 && !M.talk) {
          M.phase = 'kicked';
          this.startTalk(F, TALK.kicked, () => this.beginResolve(F));
        }
      }
    },
    beginResolve(F) {
      const M = F.m2; M.phase = 'resolve';
      this.startTalk(F, TALK.resolve, () => this.beginLightsOut(F));
    },
    beginLightsOut(F) {
      const M = F.m2; M.phase = 'lights'; M.pt = 0; M.flick = 50;
      F.scriptLock = true; F.banner = null; M.bcast = 0;
      F.enemies.filter(e => e.m2add && !e.dead).forEach(e => { e.dead = true; e.state = 'dying'; e.t = 0; });
      try { AudioManager.sfx('thump', { pitch: 0.6 }); } catch (e) {}
      setTimeout(() => { try { AudioManager.sfx('alarm', { vol: 0.5 }); } catch (e) {} }, 350);
      this.startTalk(F, TALK.lights, () => this.beginTransform(F));
    },
    beginTransform(F) {
      const M = F.m2; M.phase = 'transform';
      const v = F.c.transform && F.c.transform.video, pv = S().playVideo;
      const done = () => {
        if (S().show) S().show(null);
        F.flash = 30; F.flashColor = '#bfe0ff';
        try { AudioManager.sfx('boom'); } catch (e) {}
        M.phase = 'fightintro'; M.dark = 0; M.bcast = 0;   // lights come back up as Tsubasa appears transformed
        if (M.offstage) { M.offstage = false; M.freeMove = false; F.p.x = 380; F.p.y = 620; F.p.z = 0; F.p.vz = 0; F.p.vx = 0; F.p.face = 1; F.setP('idle'); }
        this.startTalk(F, TALK.fightstart, () => this.beginFight(F));
      };
      if (v && pv) pv(v, done); else done();
    },
    beginFight(F) {
      const M = F.m2, b = F.boss; M.phase = 'fight'; M.pt = 0; F.scriptLock = false; M.dark = 0; M.esc = null;
      if (M.offstage || F.p.x < 40) { M.offstage = false; M.freeMove = false; F.p.x = 380; F.p.y = 620; F.p.z = 0; F.setP('idle'); }
      b.hp = b.hpMax = b.def.hp; b.state = 'm_idle'; b.t = 0;
      b.cds = { thrust: 30, pains: 120, cape: 160, horizon: 150, summon: 240 };
      F.banner = { text: 'FIGHT!', sub: 'Maria - Black Gungnir', t: 0, dur: 120 };
    },
    beginWin(F) {
      const M = F.m2; M.phase = 'win'; M.pt = 0; F.scriptLock = true;
      F.enemies.filter(e => e.m2add && !e.dead).forEach(e => { e.dead = true; e.state = 'dying'; e.t = 0; });
      F.setP && F.setP('victory');
      F.banner = { text: 'MARIA DEFEATED', sub: '', t: 0, dur: 150 };
      M.winWait = 110;
    },

    // ---------------- per-frame ----------------
    update(F) {
      const M = F.m2; if (!M) return;
      M.pt++;
      if (M.hintT > 0) M.hintT--;
      if (M.phase === 'escape') this.updateEscape(F);
      if (M.phase === 'lights') M.bcast++;
      if (M.phase === 'lights' || M.phase === 'transform') {
        if (M.flick > 0) {   // lights sputter, then blackout
          M.flick--;
          M.dark = M.flick > 14 ? (Math.floor(M.flick / 5) % 2 ? 0.85 : 0.25) : 0.85 + 0.11 * (1 - M.flick / 14);
        } else M.dark = 0.96;
      }
      if (M.talk) this.updateTalk(F);
      if (M.phase === 'cutscene') {
        const X = M.xf; X.t++;
        const total = XF_DURS.reduce((a, b) => a + b, 0);
        const Input = S().Input;
        if (X.t === XF_DURS[0]) { try { AudioManager.sfx('shine'); } catch (e) {} }
        if (X.t >= total || (Input && X.t > 30 && (Input.consume('pause')))) this.endCutscene(F);
        return;
      }
      if (M.phase === 'win') {
        if (M.winWait > 0 && --M.winWait === 0) this.startTalk(F, TALK.outro, () => {
          F.scriptLock = false; F.state = 'clear'; F.endT = 60; F.banner = { text: 'MISSION CLEAR!', sub: '', t: 0, dur: 999 };
        });
      }
      // beam lifetime
      if (M.beam) { M.beam.t++; if (M.beam.t > M.beam.dur) M.beam = null; }
    },

    // ---------------- Maria AI ----------------
    updateMaria(F, e) {
      const M = F.m2, p = F.p, def = e.def;
      e.t++; if (e.flash > 0) e.flash--;
      const P2 = true;          // one boss fight (former phase-2 tuning)
      const pi = 1;
      const lowHp = P2 && e.hp < e.hpMax * 0.3;
      e.x += e.vx; e.vx *= 0.86; if (Math.abs(e.vx) < 0.05) e.vx = 0;
      e.x = clamp(e.x, 60, W - 60); e.y = clamp(e.y, F.st.laneTop, F.st.laneBottom);
      if (e.state === 'dying') { if (e.t > 80) e.gone = true; return; }
      const fighting = M && M.phase === 'fight' && !F.scriptLock && F.state === 'play';
      if (!fighting || M.phase === 'win') {
        if (M && M.phase === 'escape' && M.esc) return;   // scripted chase/thrust keeps its pose
        if (e.state !== 'dying' && !['m_idle'].includes(e.state)) { e.state = 'm_idle'; e.t = 0; e.mv = null; }
        if (M && M.phase !== 'fight') e.face = p.x < e.x ? -1 : 1;
        return;
      }
      const dx = p.x - e.x, dy = p.y - e.y, adx = Math.abs(dx);
      for (const k in e.cds) if (e.cds[k] > 0) e.cds[k]--;

      if (e.state === 'm_idle' || e.state === 'm_walk') {
        e.face = dx >= 0 ? 1 : -1;
        // choose a move
        const pick = this.pickMove(F, e, adx, Math.abs(dy), pi);
        if (pick) { this.startMove(F, e, pick, pi); return; }
        // reposition: keep mid range, line up the lane
        const want = 150;
        let moving = false;
        if (adx > want + 30) { e.x += Math.sign(dx) * def.speed * (lowHp ? 1.25 : 1); moving = true; }
        else if (adx < 80) { e.x -= Math.sign(dx || 1) * def.speed * 0.8; moving = true; }
        if (Math.abs(dy) > 6 && !(e.mv === 'horizon')) { e.y += Math.sign(dy) * def.speed * 0.7; moving = true; }
        e.state = moving ? 'm_walk' : 'm_idle';
        if (moving) e.wd = (e.wd || 0) + def.speed;
        return;
      }
      const mv = MOVES[e.mv]; if (!mv) { e.state = 'm_idle'; return; }
      e.mvT++;
      const tele = mv.tele[pi], act = mv.active;
      if (e.state === 'm_tele') {
        if (e.mv !== 'pains' && e.mv !== 'horizon') e.face = dx >= 0 ? 1 : -1;
        if (e.mv === 'pains' && e.mvT > tele - 8) { /* lane locked */ }
        if (e.mvT >= tele) {
          e.state = 'm_active'; e.mvT = 0; e.hitDone = false;
          if (e.mv === 'pains') { e.dashDir = e.face; e.dashLeft = 330; try { AudioManager.sfx('dash'); } catch (er) {} }
          if (e.mv === 'horizon') { M.beam = { x: e.x + e.face * 118, y: e.y, dir: e.face, t: 0, dur: act }; F.shake = Math.max(F.shake, 10); try { AudioManager.sfx('boom', { vol: 0.6 }); } catch (er) {} }
          if (e.mv === 'summon') this.doSummon(F, e, P2);
          if (e.mv === 'cape') { try { AudioManager.sfx('dash'); } catch (er) {} }
        }
        return;
      }
      if (e.state === 'm_active') {
        const dir = e.face;
        if (e.mv === 'thrust') {
          const fx = (p.x - e.x) * dir;
          if (!e.hitDone && fx > -10 && fx < 170 + 20 && Math.abs(p.y - e.y) < 26 + 14 && p.z < 50) { e.hitDone = true; F.hurtPlayer(mv.dmg[pi], dir, 6, 0.15); }
        } else if (e.mv === 'pains') {
          const sp = 12; e.x += e.dashDir * sp; e.dashLeft -= sp;
          e.x = clamp(e.x, 60, W - 60);
          if (!e.hitDone && Math.abs(p.x - e.x) < 80 && Math.abs(p.y - e.y) < 30 && p.z < 50) {
            e.hitDone = true;
            const before = p.hp;
            F.hurtPlayer(mv.dmg[pi], e.dashDir, 10, 0.3);
            if (p.hp < before || p.inv > 0) p.vx = e.dashDir * 16;
          }
          if (e.dashLeft <= 0 || e.x <= 60 || e.x >= W - 60) e.mvT = act;
        } else if (e.mv === 'cape') {
          const fx = (p.x - e.x) * dir;
          if (!e.hitDone && fx > -60 && fx < 150 && Math.abs(p.y - e.y) < 40 + 10 && p.z < 60) { e.hitDone = true; F.hurtPlayer(mv.dmg[pi], fx >= 0 ? dir : -dir, 8, 0.35); }
        } else if (e.mv === 'horizon') {
          const fx = (p.x - e.x) * dir;
          if (!e.hitDone && fx > 60 && Math.abs(p.y - e.y) < 26 + 12 && p.z < 45) { e.hitDone = true; F.hurtPlayer(mv.dmg[pi], dir, 12, 0.6); }
        }
        if (e.mvT >= act) { e.state = 'm_recover'; e.mvT = 0; }
        return;
      }
      if (e.state === 'm_recover') {
        if (e.mvT >= mv.rec) { e.cds[e.mv] = Math.round(mv.cd[pi] * (lowHp ? 0.8 : 1)); e.mv = null; e.state = 'm_idle'; e.t = 0; }
      }
    },
    pickMove(F, e, adx, ady, pi) {
      const P2 = pi === 1;
      const c = e.cds;
      if (c.summon <= 0 && this.noiseAlive(F) <= 1) return 'summon';
      if (P2 && c.horizon <= 0 && adx > 220) return 'horizon';
      if (c.cape <= 0 && adx < 120) return 'cape';
      if (c.pains <= 0 && adx > 170 && adx < 520 && ady < 40) return 'pains';
      if (c.thrust <= 0 && adx < 175 && ady < 34) return 'thrust';
      if (P2 && c.horizon <= 0 && adx > 120 && ady < 60 && Math.random() < 0.02) return 'horizon';
      return null;
    },
    startMove(F, e, mv, pi) {
      e.mv = mv; e.mvLast = mv; e.state = 'm_tele'; e.mvT = 0; e.t = 0;
      e.face = F.p.x >= e.x ? 1 : -1;
    },
    doSummon(F, e, P2) {
      const n = 3, room = Math.max(0, 4 - this.noiseAlive(F)), k = Math.min(n, room);
      const spots = [[70, 570], [1210, 690], [1210, 570], [70, 690]];
      for (let i = 0; i < k; i++) { const [x, y] = spots[i % spots.length]; this.spawnNoise(F, x, y + rnd(-10, 10)); }
      for (let i = 0; i < 3; i++) F.fx.push({ type: 'burst', x: e.x, y: e.y - 20, life: 14 + i * 4, max: 22 });
      try { AudioManager.sfx('shine', { vol: 0.5 }); } catch (er) {}
    },

    // ---------------- hooks for hits ----------------
    frozenAdds(F) { const M = F.m2; return !!(M && (F.scriptLock || M.phase !== 'fight')); },
    onKill(F, e) {
      if (e.def && e.def.maria && F.m2) { this.beginWin(F); }
    },

    // ---------------- drawing ----------------
    drawBG(F) {
      const ctx = S().ctx; if (!ctx) return;
      const back = img('assets/img/m2/m2_stage_back.png'), floor = img('assets/img/m2/m2_stage_floor.png');
      ctx.fillStyle = '#07060f'; ctx.fillRect(0, 0, W, H);
      if (back && back.naturalWidth) ctx.drawImage(back, 0, 0, W, H);
      if (floor && floor.naturalWidth) ctx.drawImage(floor, 0, 0, W, H);
      const M = F.m2;
      if (M) this.drawTelegraphs(F, ctx);
    },
    drawTelegraphs(F, ctx) {
      const e = F.boss; if (!e || e.gone || e.state !== 'm_tele' || !e.mv) return;
      const mv = MOVES[e.mv], pi = 1, k = e.mvT / mv.tele[pi];
      ctx.save();
      if (e.mv === 'pains') {
        ctx.fillStyle = `rgba(255,40,60,${0.18 + 0.25 * k})`;
        const x0 = e.dashDir === 1 || e.face === 1 ? e.x : e.x - 420, w = 420;
        ctx.fillRect(e.face === 1 ? e.x : e.x - w, e.y - 26, w, 52);
      } else if (e.mv === 'horizon') {
        ctx.fillStyle = `rgba(190,90,255,${0.25 + 0.35 * k})`;
        ctx.fillRect(e.face === 1 ? e.x + 60 : 0, e.y - 28, e.face === 1 ? W - e.x - 60 : e.x - 60, 56);
        ctx.globalCompositeOperation = 'lighter';
        const gx = e.x + e.face * 118, gy = e.y - 88, r = 10 + 34 * k;
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, r); g.addColorStop(0, 'rgba(255,230,255,0.95)'); g.addColorStop(0.5, 'rgba(190,90,255,0.6)'); g.addColorStop(1, 'rgba(120,40,220,0)');
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(gx, gy, r, 0, 7); ctx.fill();
      } else if (e.mv === 'summon') {
        ctx.strokeStyle = `rgba(200,110,255,${0.3 + 0.5 * k})`; ctx.lineWidth = 4;
        [[70, 570], [1210, 690], [1210, 570]].forEach(([x, y]) => { ctx.beginPath(); ctx.ellipse(x, y, 30 + 40 * k, 10 + 14 * k, 0, 0, 7); ctx.stroke(); });
      } else if (e.mv === 'cape') {
        ctx.strokeStyle = `rgba(255,120,160,${0.25 + 0.4 * k})`; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(e.x + e.face * 40, e.y, 150 * k + 10, 40 * k + 6, 0, 0, 7); ctx.stroke();
      } else if (e.mv === 'thrust') {
        ctx.fillStyle = `rgba(255,240,180,${0.5 + 0.5 * Math.sin(e.mvT * 0.8)})`;
        ctx.beginPath(); ctx.arc(e.x + e.face * 120, e.y - 70, 5 + 3 * k, 0, 7); ctx.fill();
      }
      ctx.restore();
    },
    drawFG(F) {
      const ctx = S().ctx; if (!ctx) return;
      const M = F.m2;
      this.drawBeam(F, ctx);
      const fg = img('assets/img/m2/m2_stage_fg.png');
      if (fg && fg.naturalWidth) ctx.drawImage(fg, 0, 0, W, H);
      if (!M) return;
      if (M.dark > 0) { ctx.fillStyle = `rgba(2,2,10,${M.dark})`; ctx.fillRect(0, 0, W, H); }
      if (M.phase === 'cutscene') this.drawCutscene(F, ctx);
    },
    drawBeam(F, ctx) {
      const M = F.m2, B = M && M.beam; if (!B) return;
      const a = Math.min(1, (B.dur - B.t) / 8 + 0.2, B.t / 3 + 0.3);
      const x0 = B.x, x1 = B.dir === 1 ? W + 20 : -20, y = B.y - 86;
      const flick = 1 + 0.12 * Math.sin(B.t * 1.3);
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = clamp(a, 0, 1);
      const band = (h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.min(x0, x1), y - h / 2, Math.abs(x1 - x0), h); };
      ctx.globalCompositeOperation = 'source-over';
      band(64 * flick, 'rgba(110,30,210,0.55)'); band(42 * flick, 'rgba(175,70,255,0.8)'); band(22 * flick, 'rgba(225,150,255,0.95)');
      ctx.globalCompositeOperation = 'lighter'; band(8, 'rgba(255,240,255,0.9)');
      ctx.restore();
    },
    mariaFrame(F, e) {
      if (e.state === 'dying') return 'idle0';
      if (e.state === 'm_walk') return Math.floor((e.wd || 0) / 26) % 2 ? 'walk1' : 'walk0';
      if (e.mv && (e.state === 'm_tele' || e.state === 'm_active' || e.state === 'm_recover')) {
        if (e.mv === 'horizon') return e.state === 'm_active' ? 'atk_horizon_fire' : 'atk_horizon_charge';
        if (e.mv === 'pains') return e.state === 'm_tele' ? 'walk0' : 'atk_thrust';
        if (e.mv === 'cape') return e.state === 'm_tele' && e.mvT < 12 ? 'idle0' : 'atk_cape';
        if (e.mv === 'summon') return 'atk_raise';
        if (e.mv === 'thrust') return e.state === 'm_tele' && e.mvT < 10 ? 'idle2' : 'atk_thrust';
      }
      return IDLE[Math.floor(e.t / 9) % IDLE.length];
    },
    drawCutscene(F, ctx) {
      const X = F.m2.xf; if (!X) return;
      let t = X.t, i = 0;
      while (i < XF_DURS.length - 1 && t >= XF_DURS[i]) { t -= XF_DURS[i]; i++; }
      const total = XF_DURS.reduce((a, b) => a + b, 0);
      ctx.save();
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
      const draw = (idx, alpha, zoom) => {
        const im = img(XF[idx]); if (!im || !im.naturalWidth) return;
        ctx.globalAlpha = alpha; const z = zoom || 1, w = W * z, h = H * z;
        ctx.drawImage(im, (W - w) / 2, (H - h) / 2, w, h); ctx.globalAlpha = 1;
      };
      const zoom = 1 + 0.04 * (t / XF_DURS[i]);
      if (t < 8 && i > 0) { draw(i - 1, 1, 1); draw(i, t / 8, zoom); } else draw(i, 1, zoom);
      // beats 2-4: pink geometric flashes (armour pieces locking on)
      if (i >= 1 && i <= 3 && t < 10) { ctx.fillStyle = `rgba(255,120,220,${0.55 * (1 - t / 10)})`; ctx.fillRect(0, 0, W, H); }
      if (i === 0 && X.t < 20) { ctx.fillStyle = `rgba(255,255,255,${1 - X.t / 20})`; ctx.fillRect(0, 0, W, H); }
      // beat 8: glow shatters like glass
      if (i === 7 && t > XF_DURS[7] - 22) {
        const k = (t - (XF_DURS[7] - 22)) / 22;
        ctx.strokeStyle = `rgba(255,255,255,${0.8 * (1 - k * 0.5)})`; ctx.lineWidth = 2;
        for (let s = 0; s < 14; s++) {
          const a = s * 2.399, r0 = 40 + k * 520, cx = 640 + Math.cos(a) * r0 * 0.6, cy = 380 + Math.sin(a) * r0 * 0.5;
          ctx.beginPath(); ctx.moveTo(640, 380); ctx.lineTo(cx + Math.cos(a * 1.7) * 160 * k, cy + Math.sin(a * 2.3) * 160 * k); ctx.stroke();
        }
        ctx.fillStyle = `rgba(255,255,255,${Math.max(0, k - 0.6) * 2.2})`; ctx.fillRect(0, 0, W, H);
      }
      // letterbox
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, 54); ctx.fillRect(0, H - 54, W, 54);
      if (X.t > total - 1) {}
      ctx.restore();
    },

    // ---------------- HUD ----------------
    hudLabel(F, alive) {
      const M = F.m2; if (!M) return '';
      const n = F.enemies.filter(e => e.m2add && !e.dead).length;
      const lab = { intro: 'CONCERT', noise: 'NOISE!', declare: 'MARIA', cutscene: '', confront: 'MARIA', escape: 'ESCAPE', kicked: 'MARIA', resolve: 'TSUBASA',
        lights: 'BROADCAST CUT', transform: '', fightintro: 'BOSS', fight: 'BOSS', win: 'CLEAR' }[M.phase] || '';
      return lab + (n ? `  -  Noise: ${n}` : '');
    },
    showBossBar(F) { const M = F.m2; return !!(M && F.boss && !F.boss.gone && M.phase !== 'cutscene' && !M.talk); },
    drawHUD(F) {
      const ctx = S().ctx, M = F.m2; if (!ctx || !M) return;
      if (M.phase === 'cutscene') return;
      if (M.dark > 0) { ctx.fillStyle = `rgba(2,2,10,${M.dark})`; ctx.fillRect(0, 0, W, H); }   // blackout covers the HUD too
      if (M.phase === 'lights') this.drawBroadcastCut(F, ctx);
      ctx.save();
      if (M.hint && M.hintT > 0 && !M.talk) {
        ctx.globalAlpha = Math.min(1, M.hintT / 30);
        ctx.textAlign = 'center'; ctx.font = '700 22px Pixelify';
        const hw = ctx.measureText(M.hint).width + 36;
        ctx.fillStyle = 'rgba(6,4,16,0.72)'; ctx.fillRect(640 - hw / 2, 126, hw, 34);
        F.txt(M.hint, 640, 150, '#ffe9c2', 4);
      }
      ctx.restore();
      if (M.talk) this.drawTalk(F, ctx);
    },
    // Shinji cuts the live stream: no-signal "BROADCAST INTERRUPTED" card over the blackout
    drawBroadcastCut(F, ctx) {
      const M = F.m2, t = M.bcast;
      if (t < 12) return;
      const a = Math.min(1, (t - 12) / 14);
      ctx.save(); ctx.globalAlpha = a;
      const x = 300, y = 96, w = 680, h = 300;
      ctx.fillStyle = '#0b0d14'; ctx.fillRect(x, y, w, h);
      // static noise bars
      for (let k = 0; k < 70; k++) {
        const yy = y + ((k * 53 + t * 7) % h), xx = x + ((k * 97 + t * 13) % w), ww = 20 + (k * 31) % 120;
        ctx.fillStyle = `rgba(${120 + (k * 17) % 120},${120 + (k * 29) % 120},${130 + (k * 11) % 120},${0.10 + ((k + t) % 5) * 0.05})`;
        ctx.fillRect(xx, yy, Math.min(ww, x + w - xx), 3 + k % 4);
      }
      for (let yy = y; yy < y + h; yy += 6) { ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, yy, w, 2); }
      ctx.strokeStyle = '#c9ced8'; ctx.lineWidth = 4; ctx.strokeRect(x, y, w, h);
      // colour bars strip
      const cols = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];
      cols.forEach((c, k) => { ctx.fillStyle = c; ctx.globalAlpha = a * 0.55; ctx.fillRect(x + 20 + k * (w - 40) / 7, y + h - 46, (w - 40) / 7, 26); });
      ctx.globalAlpha = a;
      ctx.textAlign = 'center'; ctx.font = '700 52px Pixelify, sans-serif';
      ctx.lineWidth = 8; ctx.strokeStyle = '#000'; ctx.strokeText('BROADCAST INTERRUPTED', 640, y + 130); ctx.fillStyle = '#ffffff'; ctx.fillText('BROADCAST INTERRUPTED', 640, y + 130);
      ctx.font = '700 26px Pixelify, sans-serif'; ctx.fillStyle = Math.floor(t / 20) % 2 ? '#ff5a5a' : '#ffb0b0';
      ctx.fillText('\u25CF NO SIGNAL  -  LIVE STREAM OFFLINE', 640, y + 180);
      ctx.restore();
    },
    drawTalk(F, ctx) {
      const T = F.m2.talk; if (!T || !T.lines[T.i]) return;
      const line = T.lines[T.i];
      const nm = (line.speaker || '') + (line.comms ? ' (comms)' : '');
      ctx.save();
      const por = line.portrait && /[\/.]/.test(line.portrait) ? img(line.portrait) : null;
      let tx = 96;
      ctx.fillStyle = 'rgba(6,8,16,0.84)'; ctx.fillRect(70, 440, 1140, 150);
      ctx.strokeStyle = 'rgba(255,176,74,0.85)'; ctx.lineWidth = 3; ctx.strokeRect(70, 440, 1140, 150);
      if (por && por.naturalWidth) {
        const h = 140, w = por.width * h / por.height;
        ctx.drawImage(por, 84, 448, w, h); tx = 84 + w + 18;
      } else if (line.portrait) {
        // character portrait key (e.g. Tsubasa 'uniform' / 'transformed')
        const c = F.c, src = c && c.portraits && (c.portraits[line.portrait] || c.portraits.uniform), im = src && img(src);
        if (im && im.naturalWidth) { const h = 140, w = im.width * h / im.height; ctx.save(); ctx.beginPath(); ctx.rect(84, 448, Math.min(w, 150), h); ctx.clip(); ctx.drawImage(im, 84, 448, w, h); ctx.restore(); tx = 84 + Math.min(w, 150) + 18; }
      }
      ctx.font = '700 22px Pixelify, sans-serif'; ctx.fillStyle = line.comms ? '#8fd0ff' : '#ffd36a'; ctx.textAlign = 'left';
      ctx.fillText(nm, tx, 474);
      ctx.font = '22px Pixelify, sans-serif'; ctx.fillStyle = '#fff8ea';
      const text = (line.text || '').slice(0, Math.floor(T.n));
      const words = text.split(' '), lines = []; let cur = '';
      const maxW = 1190 - tx;
      for (const w of words) { const t = cur ? cur + ' ' + w : w; if (ctx.measureText(t).width > maxW) { if (cur) lines.push(cur); cur = w; } else cur = t; }
      if (cur) lines.push(cur);
      lines.slice(0, 4).forEach((ln, i) => ctx.fillText(ln, tx, 508 + i * 26));
      ctx.font = '16px Pixelify'; ctx.fillStyle = '#ffffff99'; ctx.textAlign = 'right'; ctx.fillText('Enter / Space / J  \u25BC', 1190, 580);
      ctx.restore();
    },

    // debug jump: ?scene=m2cut|m2kick|m2lights|m2fight (m2p1 -> lights-out, m2p2 -> fight, kept as aliases) &mission=m2&char=tsubasa
    jumpTo(F, what) {
      if (!this.isConcert(F.st) || !F.m2) return;
      const M = F.m2; M.talk = null; M.after = null;
      if (what === 'm2cut') { this.beginCutscene(F); M.xf.t = 300; return; }
      this.stopChant();
      F.enemies = F.enemies.filter(e => e.def && e.def.maria);
      if (what === 'm2kick') { F.p.x = 520; if (F.boss) F.boss.x = 900; this.beginEscape(F); }
      if (what === 'm2lights' || what === 'm2p1') { F.p.x = -200; M.offstage = true; this.beginLightsOut(F); }
      if (what === 'm2fight' || what === 'm2p2') { this.beginFight(F); F.banner = null; }
    }
  };
  function G_song(F) { const g = S().G; return g && g.song && g.song.file; }

  window.SOTS_M2 = M2;
})();
