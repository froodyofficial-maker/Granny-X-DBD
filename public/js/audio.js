// Sound. 1.9.0: every effect is mixed from real recordings (tools/sfx/build.py -> public/audio/sfx.bin; all CC0, see CREDITS.md):
// several takes each, placed in 3D (HRTF on computers), dulled by distance and by walls, with the room's own echo.
import { b64buf } from './heavy.js';
const MOB = typeof document !== 'undefined' && (document.documentElement.classList.contains('mobile') || window.__forceTouch || matchMedia('(pointer: coarse)').matches);
// how far things carry: [full level up to, silent beyond] in metres
const RANGE = { def: [4, 45], board: [2.5, 22], step_dirt: [2.5, 20], owl: [20, 160], wolf: [30, 220], bell: [40, 260], gate: [14, 90], branch: [10, 70], swing: [4, 30], hit: [5, 60], hitdown: [6, 75], scream_f: [7, 75], scream_m: [7, 75], hurt_f: [4, 40], hurt_m: [4, 40], genfail: [8, 95], gen: [10, 140], drop: [6, 70], break: [6, 60], vault: [3, 18], vaultfast: [4, 48], stun: [6, 55], chest: [4, 30], kick: [6, 55], caged: [8, 120], chain: [5, 50], gateopen: [10, 140],
  thunk: [4, 40], thud: [4, 40], roar: [8, 80], screech: [6, 60], step_grass: [2.5, 20], step_stone: [2.5, 24], step_wood: [2.5, 24], step_snow: [2.5, 22], caw: [6, 70], flap: [3, 30], shotgun: [12, 130], trap: [6, 60], laugh: [8, 60], chainsaw: [7, 60], grunt: [3, 25], pickup: [4, 45], creak: [6, 45], metal: [7, 60], chant: [7, 60], gasp: [2, 14], card: [3, 30] };
// what you hear now and then and can't place
const ODD_IN = ['creak', 'creak', 'board', 'board', 'creak', 'metal', 'chant', 'branch', 'wolf', 'owl'], ODD_OUT = ['owl', 'owl', 'branch', 'branch', 'gate', 'gate', 'caw', 'wolf', 'bell', 'creak', 'metal', 'chant'];
// the sound bank: decoded once, in the background, most-needed first (phones: at half the sample rate, two takes each)
let BANK = null, bankP = null;
const ORDER = ['click', 'hover', 'back', 'reward', 'heart', 'step_grass', 'step_wood', 'hit', 'swing', 'chase', 'amb_night'];
export function loadBank() {
  return bankP ||= (async () => {
    const el = document.getElementById('nb-sfx-bin'); let ab = el && el.textContent.trim() ? await b64buf(el.textContent.trim()) : null;
    if (el) el.textContent = '';
    if (!ab) for (const u of document.querySelector('script[type=importmap]') ? ['audio/sfx.bin', 'public/audio/sfx.bin'] : ['public/audio/sfx.bin', 'audio/sfx.bin']) { try { const r = await fetch(u); if (r.ok) { ab = await r.arrayBuffer(); break; } } catch {} }
    if (!ab) { console.warn('sound bank missing'); return; }
    const n = new DataView(ab).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(ab, 4, n))), base = 4 + n;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext, dec = new OAC(1, 1, MOB ? 24000 : 44100);
    BANK = { clips: {}, loops: {} };
    const jobs = []; for (const k in h) h[k].forEach((o, i) => { if (MOB && i > 2 && !k.startsWith('step')) return; jobs.push([k, o]); });
    jobs.sort((a, b) => (ORDER.includes(a[0]) ? ORDER.indexOf(a[0]) : 99) - (ORDER.includes(b[0]) ? ORDER.indexOf(b[0]) : 99));
    const run = async () => { for (let j; (j = jobs.shift());) { const [k, o] = j; try { const b = await new Promise((res, rej) => dec.decodeAudioData(ab.slice(base + o[0], base + o[0] + o[1]), res, rej)); if (o.length > 2) BANK.loops[k] = { b, a: o[2], z: o[3] }; else (BANK.clips[k] ||= []).push(b); } catch (e) { console.warn('sound', k, e); } } };
    await Promise.all(MOB ? [run()] : [run(), run(), run()]); BANK.ready = true;
  })();
}
export const bankInfo = () => BANK && { ready: !!BANK.ready, clips: Object.keys(BANK.clips).length, loops: Object.keys(BANK.loops).length };
function take(name, S) { const T = BANK && BANK.clips[name]; if (!T || !T.length) return null; let i = Math.floor(Math.random() * T.length); if (T.length > 1 && i === S.lastTake[name]) i = (i + 1) % T.length; S.lastTake[name] = i; return T[i]; }
export class Sound {
  constructor() { this.ctx = null; this.vol = 0.8; this.music = 0.7; this.lx = 0; this.lz = 0; this.lyaw = 0; this.vf = 1; this.vv = 1; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.gain.value = this.vol; this.master.connect(c.destination);
    this.musicBus = c.createGain(); this.musicBus.gain.value = this.music; this.musicBus.connect(this.master);
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18; comp.connect(this.master); this.sfx = comp;
    this.loops = {}; this.nextBeat = 0; this.live = 0; this.lastAt = {}; this.lastTake = {};
    // echo: a small wooden room indoors, a long thin one outside (not on phones: a convolver is the dearest thing here)
    if (!MOB) {
      const mk = (sec, dark, gap) => { const n = Math.floor(sec * c.sampleRate), b = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); let lp = 0; for (let i = Math.floor(gap * c.sampleRate); i < n; i++) { const t = i / n; lp += ((Math.random() * 2 - 1) - lp) * (dark + (1 - dark) * 0.5 * (1 - t)); d[i] = lp * Math.pow(1 - t, 3.2); } } const v = c.createConvolver(); v.buffer = b; const g = c.createGain(); v.connect(g); g.connect(this.sfx); return { v, g }; };
      this.room = mk(0.9, 0.35, 0.006); this.open = mk(2.4, 0.16, 0.05); this.room.g.gain.value = 0; this.open.g.gain.value = 0.5;
    }
    loadBank();
  }
  // where the listener is (game.js, a few times a second): indoors or out
  space(indoors) { if (!this.room || this.isIn === indoors) return; this.isIn = indoors; const t = this.ctx.currentTime; this.room.g.gain.setTargetAtTime(indoors ? 0.7 : 0, t, 0.25); this.open.g.gain.setTargetAtTime(indoors ? 0.1 : 0.5, t, 0.25); }
  // 1.5.1: background music in the menus (public/audio/menu.mp3; the offline builds carry it in #nb-music-mp3). Fades in
  // and out; follows the Music volume setting (it goes through musicBus).
  async loadMusic() {
    if (this.musicBuf || this.musicLoading || !this.ctx) return this.musicBuf;
    this.musicLoading = true;
    try {
      const el = document.getElementById('nb-music-mp3');
      let ab = el && el.textContent.trim() ? await b64buf(el.textContent.trim()) : null;
      if (!ab) for (const u of ['audio/menu.mp3', 'public/audio/menu.mp3']) { try { const r = await fetch(u); if (r.ok) { ab = await r.arrayBuffer(); break; } } catch {} }
      if (ab) this.musicBuf = await this.ctx.decodeAudioData(ab);
    } catch (e) { console.warn('music', e); }
    this.musicLoading = false;
    return this.musicBuf;
  }
  // id: 'menu' (public/audio/menu.mp3) or a theme track ('vitheme': the GTA VI theme, played from 0:50 (the file starts at 0:49) with a 1.2 s fade-in,
  // looping from there). A theme track that isn't there falls back to the menu music.
  menuMusic(on, id = 'menu') {
    this.wantMenu = on;
    if (id !== 'menu' && this.tracks && this.tracks[id] === null) id = 'menu';
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    const stop = () => { const src = this.menuSrc, g = this.menuGain; this.menuSrc = null; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.2); src.stop(t + 1.3); };
    if (on && this.menuSrc && this.menuId !== id) stop();
    if (on && !this.menuSrc) {
      const buf = id === 'menu' ? this.musicBuf : this.tracks && this.tracks[id];
      if (!buf) {
        if (id === 'menu') this.loadMusic().then(() => { if (this.wantMenu && !this.menuSrc && this.musicBuf) this.menuMusic(true, 'menu'); });
        else if (!this.tracks || this.tracks[id] === undefined) this.loadTrack(id).then(() => { if (this.wantMenu && !this.menuSrc) this.menuMusic(true, id); });
        return;
      }
      const off = id === 'vitheme' ? Math.min(1, buf.duration * 0.5) : 0, fade = id === 'vitheme' ? 1.2 : 2.5; // (1.6.0: vitheme.mp3 is stored from 0:49 of the song, so 1 s in = 0:50; quick fade)
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true; src.loopStart = off; src.loopEnd = buf.duration;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.55, t + fade);
      src.connect(g); g.connect(this.musicBus); src.start(t, off); this.menuSrc = src; this.menuGain = g; this.menuId = id;
    } else if (!on && this.menuSrc) stop();
  }
  // 1.5.3: Granny's House background music during a match there (public/audio/granny3.mp3, offline: #nb-granny3-mp3)
  async loadTrack(id) {
    this.tracks ||= {}; this.trackWait ||= {};
    if (this.tracks[id] !== undefined || !this.ctx) return this.tracks[id];
    if (this.trackWait[id]) return this.trackWait[id];
    return (this.trackWait[id] = this.loadTrack0(id));
  }
  async loadTrack0(id) {
    let buf = null;
    try {
      const el = document.getElementById('nb-' + id + '-mp3');
      let ab = el && el.textContent.trim() ? await b64buf(el.textContent.trim()) : null;
      if (!ab) for (const u of [`audio/${id}.mp3`, `public/audio/${id}.mp3`]) { try { const r = await fetch(u); if (r.ok) { ab = await r.arrayBuffer(); break; } } catch {} }
      if (ab) buf = await this.ctx.decodeAudioData(ab);
    } catch (e) { console.warn('track', id, e); }
    this.tracks[id] = buf; // (null: not there, the menu music plays instead)
    return buf;
  }
  mapMusic(on, id = 'granny3', vol = 0.8) {
    this.wantMap = on;
    if (!this.ok) return;
    const c = this.ctx, t = c.currentTime;
    if (on && !this.mapSrc) {
      const buf = this.tracks && this.tracks[id];
      if (!buf) { if (!this.tracks || this.tracks[id] === undefined) this.loadTrack(id).then(() => { if (this.wantMap && !this.mapSrc) this.mapMusic(true, id, vol); }); return; }
      const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 3);
      src.connect(g); g.connect(this.musicBus); src.start(); this.mapSrc = src; this.mapGain = g;
    } else if (!on && this.mapSrc) {
      const src = this.mapSrc, g = this.mapGain; this.mapSrc = null;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), t); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.5);
      src.stop(t + 1.6);
    }
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setMusic(v) { this.music = v; if (this.musicBus) this.musicBus.gain.value = v; }
  get ok() { return !!this.ctx && this.ctx.state === 'running'; }

  listener(x, z, yaw) { this.lx = x; this.lz = z; this.lyaw = yaw; }

  // simple panning + distance attenuation (cheaper and more robust than PannerNode)
  spatial(x, z, ref = 4, maxD = 45) {
    const dx = x - this.lx, dz = z - this.lz, d = Math.hypot(dx, dz);
    if (d > maxD) return null;
    const g = ref / Math.max(ref, d) * Math.max(0, 1 - d / maxD);
    // listener right vector for yaw (forward = sin,cos ; right = -cos, sin)
    const rx = -Math.cos(this.lyaw), rz = Math.sin(this.lyaw);
    const pan = d > 0.5 ? Math.max(-1, Math.min(1, (dx * rx + dz * rz) / d)) : 0;
    return { g, pan, d, fwd: d > 0.5 ? (dx * Math.sin(this.lyaw) + dz * Math.cos(this.lyaw)) / d : 1 };
  }
  out(x, z, ref, maxD) {
    const c = this.ctx;
    const gain = c.createGain();
    if (x === undefined) { gain.connect(this.sfx); return gain; }
    const s = this.spatial(x, z, ref, maxD);
    if (!s) return null;
    const p = c.createStereoPanner(); p.pan.value = s.pan;
    const g2 = c.createGain(); g2.gain.value = s.g;
    gain.connect(g2); g2.connect(p); p.connect(this.sfx);
    return gain;
  }
  // name, world position (none: in your head), opt: vol, rate, pitch (a survivor's voice: above 1 = a woman), surf (footsteps)...
  play(name, x, z, opt = {}) {
    if (!this.ok) return;
    let vol = opt.vol ?? 1, rate = opt.rate || 1, n = name;
    const P = opt.pitch, voice = (kind, delay = 0) => { const f = (P || 1) > 1; this.one(kind + (f ? '_f' : '_m'), x, z, { vol: opt.vol ?? 1, delay, rate: f ? 0.96 + ((P - 1.15) * 0.5) : 0.94 + ((P || 1) - 0.75) }); };
    switch (name) {
      case 'hit': this.one(opt.down ? 'hitdown' : 'hit', x, z, { vol }); if (P) voice(opt.down ? 'scream' : 'hurt', 0.07); return;
      case 'scream':
        if (P > 1.9) { this.one('screech', x, z, { vol: vol * 0.8, rate: Math.min(1.5, P / 2) }); return; } // (the Child, the crow's scares)
        if (P < 0.72) { this.one('screech', x, z, { vol, rate: 0.75 }); return; } // (something that isn't human)
        voice((opt.len || 1.4) < 1 ? 'hurt' : 'scream'); return;
      case 'pickup': this.one('pickup', x, z, { vol }); if (P) voice('hurt', 0.15); return;
      case 'fade': n = opt.on ? 'fadeon' : 'fadeoff'; break;
      case 'vault': n = opt.fast ? 'vaultfast' : 'vault'; break;
      case 'step': n = 'step_' + (opt.surf || 'grass'); vol = (opt.vol || 0.25) * 4 * (opt.run ? 1.25 : 0.8); if (opt.surf === 'wood' && Math.random() < 0.13) this.one('board', x, z, { vol: vol * 0.8, rate: rate * (0.9 + Math.random() * 0.2), delay: 0.03 }); break;
      case 'shotgun': this.one('shotgun', x, z, { vol }); this.one('rack', x, z, { vol, delay: 0.75 }); return;
      case 'whisper': rate = P ? Math.max(0.75, Math.min(1.25, P)) : 1; break;
      case 'roar': case 'grunt': case 'throw': case 'snuff': rate = P ? Math.max(0.8, Math.min(1.3, P)) : 1; break;
      case 'bearset': n = 'trapset'; break;
    }
    this.one(n, x, z, { ...opt, vol, rate });
  }
  // one clip: a take that isn't the last one, a slightly different speed and level each time
  one(name, x, z, { vol = 1, rate = 1, delay = 0 } = {}) {
    const b = take(name, this); if (!b) return null;
    const c = this.ctx, t = c.currentTime, R = RANGE[name] || RANGE.def, ui = name === 'click' || name === 'hover' || name === 'back';
    if (t - (this.lastAt[name] || -1) < 0.025 || this.live > (MOB ? 14 : 36)) return null;
    const src = c.createBufferSource(); src.buffer = b; src.playbackRate.value = rate * (ui ? 1 : 0.95 + Math.random() * 0.1);
    const g = c.createGain(); g.gain.value = vol * (ui ? 1 : 0.88 + Math.random() * 0.24);
    if (x === undefined) { src.connect(g); g.connect(this.sfx); if (this.room && !ui) { g.connect(this.isIn ? this.room.v : this.open.v); } }
    else {
      const s = this.spatial(x, z, R[0], R[1]); if (!s) return null;
      const wall = this.occ ? this.occ(x, z) : 0; // 0 clear .. 1 behind walls (game.js)
      const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = Math.max(420, 19000 * Math.exp(-s.d / 24) * (1 - wall * 0.86));
      g.gain.value *= s.g * (1 - wall * 0.4); src.connect(f); f.connect(g); g.connect(this.pan(s));
      if (this.room) { const w = c.createGain(); w.gain.value = 0.35 + Math.min(1.1, s.d / 18); g.connect(w); w.connect(this.isIn ? this.room.v : this.open.v); } // (far sounds are mostly echo)
    }
    this.lastAt[name] = t; this.live++; src.onended = () => { this.live--; };
    src.start(t + delay); return src;
  }
  pan(s) {
    const c = this.ctx;
    if (MOB || !c.createPanner) { const p = c.createStereoPanner(); p.pan.value = s.pan * 0.9; p.connect(this.sfx); return p; }
    const p = c.createPanner(); p.panningModel = s.d < 0.6 ? 'equalpower' : 'HRTF'; p.distanceModel = 'linear'; p.rolloffFactor = 0;
    p.positionX.value = s.d < 0.6 ? 0 : s.pan; p.positionY.value = 0; p.positionZ.value = s.d < 0.6 ? -1 : -s.fwd; p.connect(this.sfx); return p;
  }

  // ---------- continuous layers ----------
  loop(name, dest) {
    const L = this.loops[name]; if (L) return L;
    const it = BANK && BANK.loops[name]; if (!it) return null;
    const c = this.ctx, src = c.createBufferSource(); src.buffer = it.b; src.loop = true; src.loopStart = it.a; src.loopEnd = it.z;
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 20000; const g = c.createGain(); g.gain.value = 0; src.connect(f); f.connect(g);
    let pan = null; if (dest === 'pan') { pan = c.createStereoPanner(); g.connect(pan); pan.connect(this.sfx); } else g.connect(dest || this.musicBus);
    src.start(0, it.a + Math.random() * (it.z - it.a)); return (this.loops[name] = { g, f, pan, src });
  }
  fadeTo(name, v, tc = 1, dest) { const L = v > 0.0005 ? this.loop(name, dest) : this.loops[name]; if (L) L.g.gain.setTargetAtTime(v, this.ctx.currentTime, tc); return L; }
  // the night around you: wind and crickets (snow: just wind), the house's own air inside, a low drone under everything,
  // and now and then something you can't place
  ambience(on, o = {}) {
    if (!this.ok) return; this.ambOn = on; const inn = on && this.isIn, out = o.snow ? 'amb_snow' : 'amb_night', other = o.snow ? 'amb_night' : 'amb_snow';
    // (2.0: the air goes with the effects volume, not the music's, and round the squeezer: loud hits don't suck the wind out)
    const air = this.air ||= (() => { const g = this.ctx.createGain(); g.connect(this.master); return g; })();
    const L = this.fadeTo(out, on ? (inn ? 0.3 : 1) : 0, 1.2, air); if (L) L.f.frequency.setTargetAtTime(inn ? 480 : 18000, this.ctx.currentTime, 0.4);
    this.fadeTo(other, 0, 1, air); this.fadeTo('amb_house', inn ? 1 : 0, 1.4, air); this.fadeTo('drone', on ? 0.55 : 0, 3);
    const t = this.ctx.currentTime; if (!on) { this.nextOdd = 0; return; }
    if (!this.nextOdd) this.nextOdd = t + 8 + Math.random() * 10;
    if (t > this.nextOdd) {
      this.nextOdd = t + 11 + Math.random() * 22; const k = (inn ? ODD_IN : ODD_OUT).filter(n => n !== this.lastOdd && BANK && BANK.clips[n]); if (!k.length) return;
      const n = this.lastOdd = k[Math.floor(Math.random() * k.length)], far = n === 'owl' || n === 'wolf' || n === 'bell', a = Math.random() * 6.283, d = far ? 26 + Math.random() * 30 : inn ? 6 + Math.random() * 9 : 13 + Math.random() * 14, oc = this.occ; if (far) this.occ = null;
      this.one(n, this.lx + Math.cos(a) * d, this.lz + Math.sin(a) * d, { vol: far ? (inn ? 0.45 : 1) : 1.1 }); this.occ = oc;
    }
  }
  // something that goes on sounding in one place (the clock in the hall)
  spot(name, x, z, vol, ref = 2, max = 16) {
    if (!this.ok) return; const s = vol > 0 ? this.spatial(x, z, ref, max) : null, w = s && this.occ ? this.occ(x, z) : 0, L = this.fadeTo(name, s ? s.g * vol * (1 - w * 0.55) : 0, 0.25, 'pan'); if (L && s) { L.pan.pan.setTargetAtTime(s.pan * 0.8, this.ctx.currentTime, 0.12); L.f.frequency.setTargetAtTime(w > 0.2 ? 900 : 9000, this.ctx.currentTime, 0.2); }
  }
  // your own breath: hurt, or with her right behind you
  breath(v, high) { if (!this.ok) return; const L = this.fadeTo('pant', v, v > 0 ? 0.8 : 1.6, this.sfx); if (L && L.src) L.src.playbackRate.setTargetAtTime((high ? 1.04 : 0.88) + v * 0.12, this.ctx.currentTime, 0.5); }
  // terror radius: the heart (faster and harder the closer it is) and the chase music; a hit of brass when a chase starts
  terror(intensity, chase) {
    if (!this.ok) return;
    const t = this.ctx.currentTime;
    if (intensity > 0.02 && t >= this.nextBeat) {
      const b = take('heart', this);
      if (b) { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.playbackRate.value = 0.92 + intensity * 0.3; g.gain.value = 0.3 + intensity * 0.95; src.connect(g); g.connect(this.musicBus); src.start(); }
      this.nextBeat = t + 1.2 - intensity * 0.74;
    }
    if (chase > 0.35) { if (!this.chaseT) { this.chaseT = t; if (t - (this.stingT || -99) > 22) { this.stingT = t; this.one('spotted', undefined, undefined, { vol: 0.9 }); } } this.chaseEnd = t; }
    else if (this.chaseT && t - this.chaseEnd > 2.5) this.chaseT = 0;
    const L = this.fadeTo('chase', this.chaseT ? 0.55 + 0.35 * Math.min(1, chase) : 0, this.chaseT ? 0.5 : 1.6);
    if (L) L.f.frequency.setTargetAtTime(this.chaseT ? 5000 + 12000 * Math.min(1, chase) : 1200, t, 0.6);
  }
  // nearest generator: someone's tools at work, and the engine once it runs. list: [{ x, z, rep, done }]
  gens(list) {
    if (!this.ok) return;
    const best = { rep: null, done: null };
    for (const g of list) for (const k of ['rep', 'done']) if (g[k]) { const s = this.spatial(g.x, g.z, 3, k === 'rep' ? 30 : 26); if (s && (!best[k] || s.g > best[k].g)) best[k] = { ...s, x: g.x, z: g.z }; }
    for (const [k, n, v] of [['rep', 'gen_fix', 1], ['done', 'gen_run', 0.9]]) {
      const b = best[k], w = b && this.occ ? this.occ(b.x, b.z) : 0, L = this.fadeTo(n, b ? b.g * v * (1 - w * 0.4) : 0, 0.2, 'pan');
      if (L && b) { L.pan.pan.setTargetAtTime(b.pan * 0.85, this.ctx.currentTime, 0.1); L.f.frequency.setTargetAtTime(Math.max(400, 16000 * Math.exp(-b.d / 20) * (1 - w * 0.85)), this.ctx.currentTime, 0.15); }
    }
  }
  noiseLoop(v) { if (this.ok) this.fadeTo('static', v, 0.12, this.sfx); } // Slendrina's Father: static when you look at him
  stopAll() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
for (const k in this.loops) this.loops[k].g.gain.setTargetAtTime(0, t, 0.3);
    this.ambOn = false; this.nextOdd = 0; this.chaseT = 0;
  }
}
// ---------- recorded voice clips (sidekick lines) ----------
// Clips are decoded with an offline context so they're ready before the first user gesture;
// AudioBuffers work in any context.
const clips = {}, clipLoading = {};
async function clipBytes(name) {
  const el = document.getElementById('nb-voice-' + name);
  if (el && el.textContent.trim()) { return b64buf(el.textContent.trim()); }
  const dev = !!document.querySelector('script[type=importmap]');
  for (const url of dev ? [`audio/${name}.mp3`, `public/audio/${name}.mp3`] : [`public/audio/${name}.mp3`, `audio/${name}.mp3`]) {
    try { const r = await fetch(url); if (r.ok) return await r.arrayBuffer(); } catch (_) {}
  }
  throw new Error('voice clip ' + name + ' unavailable');
}
export function loadClip(name) {
  if (clipLoading[name]) return clipLoading[name];
  const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
  clipLoading[name] = clipBytes(name).then(buf => new Promise((res, rej) => new OAC(1, 1, 44100).decodeAudioData(buf, res, rej))).then(b => (clips[name] = b)).catch(e => { console.warn(e.message || e); return null; });
  return clipLoading[name];
}
// play a clip from a spot in the world; returns its length in seconds (0: not heard / not loaded)
Sound.prototype.clip = function (name, x, z, opt = {}) {
  const b = clips[name];
  if (!b || !this.ok) return 0;
  const out = this.out(x, z, opt.ref ?? 7, opt.maxD ?? 40);
  if (!out) return 0;
  out.gain.value = opt.vol ?? 1;
  const src = this.ctx.createBufferSource(); src.buffer = b; src.connect(out); src.start();
  return b.duration;
};
export const sound = new Sound();
