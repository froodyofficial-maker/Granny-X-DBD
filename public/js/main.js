// Entry point: menus, loadouts, bot matches, online lobby, match sessions and the main loop.
import * as THREE from 'three';
import { buildMap } from './map.js';
import { Sim } from './sim.js';
import { Bots } from './bots.js';
import { Game } from './game.js';
import { QUALITY, setGfxOverrides, setWinter } from './world.js';
import { CUP, cupState, cupOpen, cupRecord, cupOf, publishCupEntry, renderCup, cupCardHTML, cupAnnounce, watchBoard as watchCupBoard, stopBoard as stopCupBoard, fmtTime, myRank } from './cup.js';
import { THEMES, ownsTheme, themesOwned, themeOf, setTheme, xmasMigrate, applyXmasTheme } from './xmas.js';
import { setDetail } from './models.js';
import { setStyle, realistic, nightEnv, refreshEnvs } from './gfx.js';
import { initPhoto } from './pbr.js';
import { RoomScene } from './rooms.js';
import { loadForeman, onForemanReady, loadBatman } from './foremanGlb.js';
import { loadChucky, onChuckyReady, chuckyReady } from './chuckyGlb.js';
import { loadTed } from './sidekicks.js';
import { loadRealism, realismReady } from './realism.js';
import { HUMANS, loadHuman, humanReady } from './human.js';
import { loadSlappy, slappyReady } from './slappyGlb.js';
import { loadStatic } from './glbModels.js';
import { loadScene, sceneReady } from './sceneGlb.js';
import { loadProps, propsReady } from './props.js';
import { loadHouse, houseReady } from './house.js';
import { loadGranny, grannyReady, onGrannyReady, loadGrandpa, loadSpiderMom, loadSlendrina, slendrinaReady, grandpaReady, loadAngeline, angelineReady, loadNosferatu, nosferatuReady, loadChild, childReady, loadSkinModel, skinModelReady, loadFather } from './grannyGlb.js';
import { SnapWriter, SnapReader, Track } from './snap.js';
import { MAP_NAMES, BIG_MAPS, REGULAR_MAPS } from './themes.js';
import { icon, POWER_ICON, levelEmblem } from './icons.js';
import { sound, loadClip } from './audio.js';
import { showTrailer, trailerPlaying } from './trailer.js';
import { setupMenuUI, openTitle, titleUp, dip, enter } from './menuui.js';
import { showLoading, loadingUp, sceneShownAt, holdLoading, setLoadingCast } from './loadscreen.js';
import { initTouch, MOBILE, mobileText, openTouchEditor } from './touch.js';
import { ACTIONS, bound, keyName, RESERVED } from './keybinds.js';
import { hostRoom, joinRoom, relayAvailable, watchLobbies } from './net.js';
import { CHAR_LEVEL, STATS, ITEMS, KILLERS, SURVIVORS, SURV_PERKS, KILLER_PERKS, DEFAULT_SURV_PERKS, DEFAULT_KILLER_PERKS, BOT_NAMES, SNAP_RATE, NET_PROTOCOL, MODES, LORE, PERK_PRICES, PERK_SLOTS, SIDEKICKS, SKINS, VERSION, CHAPTERS, CHAPTER_OF , NEWSLETTER , PLAY_K, PLAY_S, playable, POWER_LV, powerReach } from './config.js';
import { embersOf } from './rules.js';
import { ADDONS, ADDON_SLOTS, cleanAddons, GIFT_CHARS, modeOpen, nowMs, skinOf, INBOX as INBOX_ALL, CUSTOM_PRICE, CUSTOM_MAX } from './config.js';
const INBOX = INBOX_ALL.filter(m => !m.from || nowMs() >= m.from); // (a season's message shows up when it starts)
import { readCode, makeGift } from './codes.js';
import { art, forget as forgetArt } from './portraits.js';
import { levelOf, rankOf, rankBadge, applyMatch, SEASON, seasonTier, seasonEnds, TIERS, PIPS_PER_GRADE, PASS_PRICE, progOf, seasonRoll, charLv, charOf, statsSpent, freePoints, matchStats, trainOne } from './progress.js';
import { Friends, fmtCode, GIFT_MAX } from './friends.js';
import { VI, viOpen, viDaysLeft, viOf, viHas, viRecord, viBadge, applyViTheme, ownsViTheme, viThemeAvail } from './vi.js';
import { addColl, collShelfHTML, showcaseHTML, bindShelf, boardEntry, publishMe, unpublishMe, openBoard, closeBoard, collCount } from './collect.js';
import { MORI } from './mori.js';
import { openMoriView } from './moriview.js';
import { Awards, AWARD, revealOf } from './awards.js';

window.__nbBooted = true;
for (const id of ['boot-loading', 'boot-error']) { const el = document.getElementById(id); if (el) el.style.display = 'none'; }
const $ = id => document.getElementById(id);

// phones, tablets and the Android app: everything written for a keyboard and mouse names the touch buttons instead
if (MOBILE) {
  for (const D of [SURV_PERKS, KILLER_PERKS, ITEMS]) for (const d of Object.values(D)) if (d && typeof d.desc === 'string') d.desc = mobileText(d.desc, D === KILLER_PERKS ? 'granny' : '');
  for (const [id, K] of Object.entries(KILLERS)) for (const part of ['ability', 'ability2', 'teleport', 'swap', 'feature', 'shotgun']) if (K[part] && K[part].desc) K[part].desc = mobileText(K[part].desc, id);
  const R2 = { Granny: 'HEAR', Grandpa: 'TRAP', Slendrina: 'GAZE', Angeline: 'LULLABY', Nosferatu: 'NIGHTFALL' };
  const KEYS = { Shift: 'RUN', Ctrl: 'CROUCH', E: 'USE', Space: 'VAULT', LMB: 'ATTACK', G: 'CREEP', V: 'SWAP', F: 'EXECUTE', Q: 'DROP' };
  for (const ul of document.querySelectorAll('#p-help ul')) {
    let h = ul.previousElementSibling; while (h && h.tagName !== 'H3') h = h.previousElementSibling;
    const who = h ? h.textContent.trim() : '';
    for (const li of ul.querySelectorAll('li')) {
      const t = li.innerHTML;
      if (t.includes('<kbd>WASD</kbd>')) { li.innerHTML = 'The <kbd>JOYSTICK</kbd> (left side of the screen) moves you; drag anywhere on the right to look around. Push it all the way, or tap <kbd>RUN</kbd>, to run. <kbd>CROUCH</kbd> sneaks. Running is loud: she hears it.'; continue; }
      if (t.includes('hit skill checks. A failed')) { li.innerHTML = '<kbd>VAULT</kbd>: vault and drop barricades on her. Skill checks: tap the dial (or <kbd>HIT!</kbd>) when the needle is in the zone. A failed skill check is heard anywhere.'; continue; }
      if (t.includes('<kbd>A</kbd>')) { li.innerHTML = 'When carried, push the <kbd>JOYSTICK</kbd> left and right, again and again, to struggle free'; continue; }
      for (const k of li.querySelectorAll('kbd')) {
        const x = k.textContent.trim();
        k.textContent = x === 'RMB' ? (who === 'Survivors' ? 'LIGHT' : 'POWER') : x === 'R' ? (R2[who] || 'POWER 2') : KEYS[x] || x;
      }
    }
  }
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Saves live in localStorage, and (1.4.1) also on disk where there is one: the Windows app writes a file in its data
// folder (preload.js), the Android app keeps a copy in its own storage (GameStore). If the browser storage ever comes up
// empty or older (a cleared cache, a reinstall that kept app data, a moved app), the disk copy brings everything back.
// Each profile save is numbered (_sv); the copy with the higher number wins.
const disk = (() => {
  try {
    if (window.gdbdDisk) return window.gdbdDisk;
    if (window.GameStore) return { load: k => window.GameStore.load(k) || null, save: (k, v) => window.GameStore.save(k, v) };
  } catch {}
  return null;
})();
const store = {
  get(k, d) {
    let a = null, b = null;
    try { const v = localStorage.getItem('gdbd_' + k); a = v ? JSON.parse(v) : null; } catch {}
    try { const v = disk && disk.load(k); b = v ? JSON.parse(v) : null; } catch {}
    if (a && b && typeof a === 'object' && typeof b === 'object') return ((b._sv | 0) > (a._sv | 0) ? b : a);
    return a || b || d;
  },
  set(k, v) {
    let j; try { j = JSON.stringify(v); } catch { return; }
    try { localStorage.setItem('gdbd_' + k, j); } catch {}
    try { disk && disk.save(k, j); } catch {}
  },
};

// Pick a sensible default for the machine: integrated / software GPUs start on Low or Very Low.
function detectQuality() {
  try {
    const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return 'potato';
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
    if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'potato';
    if (/intel|uhd|hd graphics|iris|mali|adreno|powervr|apple gpu|vega \d|radeon\(tm\) graphics/i.test(name)) return 'low';
    if (matchMedia('(pointer: coarse)').matches) return 'low';
    return 'medium';
  } catch { return 'low'; }
}

const settings = Object.assign({ name: 'Player' + Math.floor(Math.random() * 900 + 100), sens: 1, fov: 75, vol: 0.8, music: 0.7, invert: false, net: 'auto', dynres: true, showFps: false, matchTimer: true }, store.get('settings', {}));
if (!QUALITY[settings.quality]) settings.quality = detectQuality();
// 1.6.0: a phone on low / very low never uses the photo scans embedded in the offline file: free that memory
if (MOBILE && (settings.quality === 'low' || settings.quality === 'potato')) { const t = document.getElementById('nb-tex'); if (t) t.remove(); }
const profile = Object.assign({
  survivor: { char: 'mara', perks: [...DEFAULT_SURV_PERKS] },
  killer: { char: 'granny', perks: [...DEFAULT_KILLER_PERKS] },
  stats: { matches: 0, escapes: 0, kills: 0, embers: 0 },
  owned: {}, skins: {}, claimed: {}, readInbox: {},
}, store.get('profile', {}));
profile.owned ||= {}; profile.skins ||= {}; profile.claimed ||= {}; profile.readInbox ||= {}; profile.dlc ||= {}; profile.seen ||= {};
// the Scarred Chucky and Chucky DBD outfits were withdrawn (v2.25.1): anyone who bought one gets the embers back
for (const [id, price] of [['scarred', 5500], ['dbd', 6000]]) if (profile.owned['chucky:' + id]) {
  delete profile.owned['chucky:' + id]; profile.stats = profile.stats || {}; profile.stats.embers = (profile.stats.embers || 0) + price;
  if (profile.skins.chucky === id) profile.skins.chucky = 'default';
  setTimeout(() => { try { saveProfile(); } catch (_) {} }, 0);
}
// players who already bought a Foreman outfit before he became a chapter keep him
if (Object.keys(profile.owned).some(k => k.startsWith('foreman:'))) profile.dlc.offal = true;
const skinId = char => (profile.skins[char] && (profile.owned[char + ':' + profile.skins[char]] || profile.skins[char] === 'default' || (SKINS[char] || []).some(k => k.id === profile.skins[char] && k.price === 0))) ? profile.skins[char] : 'default';
if (!PLAY_K.includes(profile.killer.char)) profile.killer.char = 'granny';
if (!PLAY_S.includes(profile.survivor.char)) profile.survivor.char = 'mara';
// drop perks that no longer exist (Death Warrant was removed in 2.4)
profile.killer.perks = (profile.killer.perks || []).filter(k => KILLER_PERKS[k]);
profile.survivor.perks = (profile.survivor.perks || []).filter(k => SURV_PERKS[k]);
// perks are bought with Embers; defaults are free, and anything already equipped stays owned
profile.perksOwned ||= {}; profile.pets ||= {};
profile.addons ||= {}; profile.survivor.addons = cleanAddons(profile.survivor.addons).filter(k => profile.addons[k]); // 1.4.3 item add-ons (owned / equipped)
const petOf = () => '';
// 1.4: the killer's sidekick (only one so far: The Child of Slendrina), and what each character brings into a match
// a new season (every six weeks): rank rewards, ranks drop a tier, a fresh pass
{ const msg = seasonRoll(profile); if (msg) setTimeout(() => toast(msg, 9000), 3000); }
const kidOf = () => profile.pets.child && profile.killer.pet === 'child' ? 'child' : '';
const crowOf = () => profile.pets.crow && profile.survivor.pet === 'crow' ? 'crow' : ''; // (1.6.0: the Tamed Crow)
const extrasOf = (role, char) => ({ stats: matchStats(profile, char, role), ...(role === 'killer' ? { kid: kidOf() } : { addons: cleanAddons(profile.survivor.addons), kid: crowOf() }) });
for (const k of [...profile.survivor.perks, ...profile.killer.perks]) profile.perksOwned[k] = true;
const perkPrice = k => PERK_PRICES[k] || 0;
const ownsPerk = k => !perkPrice(k) || !!profile.perksOwned[k];
const perkFits = (k, char) => { const P = SURV_PERKS[k] || KILLER_PERKS[k]; return !P || !P.only || P.only === char; };
const charName0 = id => (KILLERS[id] || SURVIVORS[id] || {}).name || id;
const saveSettings = () => store.set('settings', settings);
const saveProfile = () => { profile._sv = (profile._sv | 0) + 1; store.set('profile', profile); try { autoBackup(); } catch {} };
saveSettings();
sound.vol = settings.vol; sound.music = settings.music;

const BIOS = {
  mara: 'A field medic who stopped asking why the roads all lead back here.',
  eli: 'Mechanic. Can coax a dead engine back to life with a bent spoon and a prayer.',
  june: 'A photographer chasing the story of the vanished hikers. Now she is one.',
  raghuvir: 'Big, steady and impossible to scare. Carries the heaviest proton pack on the team, and two Ghost Traps.',
  abeer: 'Quick hands, quicker wit. Swears the readings on his PKE meter spell out names. Carries two Ghost Traps.',
  tomas: 'Former park ranger. Knows every trail on the moor, and that none of them lead out.',
  spiderman: 'Fan-made crossover. Fast, agile, and armed with Web Shooters: 4 shots (R) that slow the killer hard or make him drop whoever he is carrying.',
};

// ---------- renderer (recreated when graphics quality changes) ----------
let renderer = null;
function makeRenderer() {
  if (renderer) { renderer.dispose(); renderer.domElement.remove(); }
  const q = QUALITY[settings.quality];
  const lite = settings.quality === 'potato' || settings.quality === 'low';
  renderer = new THREE.WebGLRenderer({ antialias: settings.quality !== 'potato', powerPreference: 'high-performance' }); // (1.6.0: low too: it looked jagged)
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.35 * (settings.brightness || 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = settings.quality === 'high' || settings.quality === 'medium' ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
  renderer.setPixelRatio(Math.min(1.5, q.pixel));
  renderer.setSize(innerWidth, innerHeight);
  $('game').appendChild(renderer.domElement);
  watchContext(renderer.domElement);
  setStyle(settings.style, renderer);
  initPhoto(renderer, settings.quality);
  setDetail(settings.quality);
}
// The graphics driver can drop the WebGL context (a GPU reset after a long freeze, low memory on phones,
// the app sent to the background). three.js uploads models and textures again when it comes back; the
// reflection maps the game draws itself are rebuilt here. If it never comes back the screen would stay
// black, so the game reloads.
let ctxLostAt = 0, ctxT = 0;
// 1.6.0: which graphics chip WebGL runs on (shown in Settings); software graphics in the Windows app = Safe Graphics mode,
// which used to stick forever: say so, and offer to go back to the graphics card
function gpuName() { try { const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'); return String(e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)); } catch { return ''; } }
function checkSoftware() {
  const n = gpuName(); if (!/swiftshader|llvmpipe|software|basic render/i.test(n) || !(window.gdbdDisk && window.gdbdDisk.useGpu) || document.getElementById('safe-gfx')) return;
  const d = document.createElement('div'); d.id = 'safe-gfx';
  d.innerHTML = '<b>Safe Graphics mode</b><span>The game is drawing with software graphics after an earlier graphics-driver crash, so it runs slowly.</span><button class="btn small primary">Use my graphics card</button><button class="btn small" data-x>Not now</button>';
  d.querySelector('.primary').onclick = () => { try { window.gdbdDisk.useGpu(); } catch {} };
  d.querySelector('[data-x]').onclick = () => d.remove();
  document.body.appendChild(d);
}
function stepDown() { const Q = ['high', 'medium', 'low'], i = Q.indexOf(settings.quality), n = (store.get('gfxlost', 0) || 0) + 1; store.set('gfxlost', n); if (n > 1 && i >= 0 && i < 2) { settings.quality = Q[i + 1]; saveSettings(); store.set('gfxlost', 0); } }
function watchContext(canvas) {
  canvas.addEventListener('webglcontextlost', () => {
    ctxLostAt = Date.now(); console.warn('graphics context lost'); canvas.style.visibility = 'hidden'; document.documentElement.classList.add('gfx-lost');
    try { window.gdbdDisk && window.gdbdDisk.gfxLost && window.gdbdDisk.gfxLost(settings.quality); } catch {}
    clearTimeout(ctxT);
    // (2.0.1: one step down before it starts again, so the same thing doesn't just happen twice)
    ctxT = setTimeout(() => { if (ctxLostAt && renderer && renderer.domElement === canvas) { stepDown(); location.reload(); } }, 5000);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    console.warn('graphics context restored after', Date.now() - ctxLostAt, 'ms');
    ctxLostAt = 0; clearTimeout(ctxT); canvas.style.visibility = ''; document.documentElement.classList.remove('gfx-lost');
    if (!renderer || renderer.domElement !== canvas) return;
    refreshEnvs(renderer, [menu && menu.scene, session && session.game && session.game.scene]);
  });
}
makeRenderer();
setTimeout(checkSoftware, 4000);

function toast(msg, ms = 3500) {
  const t = $('toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), ms);
}
function loading(on, text) { showLoading(on, text, settings.quality === 'potato' || settings.quality === 'low', () => renderer); }
window.__showLoading = loading; // (trailer / test capture)
const nextFrame = () => new Promise(r => setTimeout(r, 40));
const warmMsg = msg => loading(true, msg);

// ---------- 3D menu scene ----------
let menu = null;
let menuMode = 'survivor';
function startBG() {
  if (menu) return;
  setDetail(settings.quality);
  menu = new RoomScene(settings.quality); // (2.0: the house itself, rooms.js; the campfire is in menu.js)
  menu.onCut = () => dip(420, 70); if (titleUp()) { menu.setMode('title'); }
  if (realistic() && settings.quality !== 'potato' && settings.quality !== 'low') menu.scene.environment = nightEnv(renderer, 0x1c2438, 0x0a0b10);
  renderer.shadowMap.enabled = settings.quality === 'high';
  renderer.setPixelRatio(Math.min(1.5, QUALITY[settings.quality].pixel));
  renderer.setSize(innerWidth, innerHeight);
  menu.setSurvivor(profile.survivor.char, skinId(profile.survivor.char));
  menu.setKiller(profile.killer.char, skinId(profile.killer.char));
  menu.setMode(menuMode);
  renderShowcase();
}
// Granny x DBD only needs Granny, Grandpa, Spider Mom, her house and the survivors' items
loadStatic('beartrap'); loadStatic('taser');
loadHouse('granny_house', settings.quality === 'low' || settings.quality === 'potato'); loadProps(settings.quality === 'low' || settings.quality === 'potato'); // (2.0: house.js)
// an outfit's own model finished loading: redraw anything showing that character
addEventListener('gdbd-skin', e => {
  const c = e.detail.char; forgetArt(c);
  if (menu && menu.killerChar === c) menu.setKiller(c, menu.killerSkin);
  if (menu && menu.showRig && menu.showFor && menu.showFor.startsWith(c + ':')) menu.showFor = null;
  clearTimeout(window.__skinRedraw); window.__skinRedraw = setTimeout(() => { try { if (!$('store').classList.contains('hidden')) renderStore(); } catch {} }, 150);
});
// the Freddy Fazbear outfit (1.3.2, from a secret Discord code): a 5 MB model, loaded only for players who own it or meet
// someone wearing it
const ownsFreddy = () => !!profile.owned['granny:freddy'];
function loadFreddy() {
  return loadRealism('freddy').then(m => { if (!m) return; forgetArt('granny'); if (menu && menu.killerChar === 'granny') menu.setKiller('granny', menu.killerSkin); try { if (!$('store').classList.contains('hidden')) { if (menu) menu.showFor = null; renderStore(); } } catch {} });
}
if (ownsFreddy()) setTimeout(loadFreddy, 1500);
// 1.9.0: the human survivors (human.js); the picked one first
{ const again = c => { forgetArt(c); if (menu && menu.survChar) menu.setSurvivor(menu.survChar, menu.survSkin); if (menu && menu.showFor) menu.showFor = null; try { if (!$('store').classList.contains('hidden')) renderStore(); } catch {} };
  const first = HUMANS[profile.survivor.char] ? profile.survivor.char : 'mara';
  loadHuman(first).then(() => { again(first); for (const c of ['mara', 'eli', 'june', 'tomas']) if (c !== first) loadHuman(c).then(() => again(c)); }); }
loadGranny().then(m => { if (m) { forgetArt('granny'); if (menu && menu.killerChar === 'granny') menu.setKiller('granny', menu.killerSkin); } });
loadGrandpa().then(m => { if (m) { forgetArt('grandpa'); if (menu && menu.killerChar === 'grandpa') menu.setKiller('grandpa', menu.killerSkin); } });
loadSlendrina().then(m => { if (m) { forgetArt('slendrina'); if (menu && menu.killerChar === 'slendrina') menu.setKiller('slendrina', menu.killerSkin); } });
loadAngeline().then(m => { if (m) { forgetArt('angeline'); if (menu && menu.killerChar === 'angeline') menu.setKiller('angeline', menu.killerSkin); } });
loadNosferatu().then(m => { if (m) { forgetArt('nosferatu'); if (menu && menu.killerChar === 'nosferatu') menu.setKiller('nosferatu', menu.killerSkin); } });
// Season 2: Slendrina's Father (only once he's out)
if (PLAY_K.includes('father')) loadFather().then(m => { if (m) { forgetArt('father'); if (menu && menu.killerChar === 'father') menu.setKiller('father', menu.killerSkin); } });
// a match with Chucky in it waits (on the loading screen) for his real model, up to 20s
const spiderOk = () => !!window.__nbSpiderLoaded;
loadSpiderMom().then(m => { window.__nbSpiderLoaded = !!m; }); loadChild();
async function waitForModels(need) {
  const hs = ['mara', 'eli', 'june', 'tomas'].filter(c => !humanReady(c)); // 1.9.0
  if (hs.length) { loading(true, 'Waking the survivors…'); await Promise.race([Promise.all(hs.map(loadHuman)), new Promise(r => setTimeout(r, 30000))]); }
  // killers wearing an outfit with its own model (1.4.4)
  if (need && need.glbs && need.glbs.includes('freddy') && !realismReady('freddy')) { loading(true, 'Someone brought a friend from the pizzeria…'); await Promise.race([loadRealism('freddy'), new Promise(r => setTimeout(r, 25000))]); }
  const glbs = (need && need.glbs || []).filter(n => n !== 'freddy' && !skinModelReady(n));
  if (glbs.length) { loading(true, glbs.includes('victim_car') ? 'Parking the cars…' : glbs.includes('slenderman') ? 'Something tall is standing in the trees…' : 'Granny is getting changed…'); await Promise.race([Promise.all(glbs.map(loadSkinModel)), new Promise(r => setTimeout(r, 25000))]); }
  if (need && need.spider && !realismReady('spiderman')) { loading(true, 'Spider-Man is swinging in…'); await Promise.race([loadRealism('spiderman'), new Promise(r => setTimeout(r, 25000))]); }
  if (need && need.map === 'xmas') { loading(true, 'Mistletoe Lane is very quiet tonight…'); await Promise.race([Promise.all([...['civ1', 'civ2', 'civ3', 'civ4'].map(loadHuman), loadSkinModel('victim_car')]), new Promise(r => setTimeout(r, 25000))]); } // 1.9.0
  // the Granny's House scenery (a big model) must be in before any match can use the map
  // (1.4.4: only the scenery of the map being played; the others keep loading in the background)
  if ((!need || !need.map || need.map === 'granny') && !houseReady('granny_house')) { loading(true, 'Unlocking Granny\'s front door…'); await Promise.race([loadHouse('granny_house', settings.quality === 'low' || settings.quality === 'potato').then(h => h || loadScene('granny_map')), new Promise(r => setTimeout(r, 25000))]); }
  if (!propsReady()) await Promise.race([loadProps(settings.quality === 'low' || settings.quality === 'potato'), new Promise(r => setTimeout(r, 15000))]);
  const SCN = { granny1: 'granny1_map', forest: 'forest_map' }, scenes = need && need.map ? [SCN[need.map]].filter(Boolean) : REGULAR_MAPS.map(k => SCN[k]).filter(Boolean);
  if (scenes.some(n => !sceneReady(n))) { loading(true, 'Unlocking Granny\'s front door…'); await Promise.race([Promise.all(scenes.map(loadScene)), new Promise(r => setTimeout(r, 25000))]); }
  // Granny and her granddaughter, when she's in the match
  // (1.4.4: only the killers in the match)
  const K = need && need.killers, want = k => !K || K.includes(k);
  if (need === 'granny' || (need && need.granny)) { if ((want('granny') && (!grannyReady() || !spiderOk())) || (want('grandpa') && !grandpaReady()) || (want('slendrina') && !slendrinaReady()) || (want('angeline') && !angelineReady()) || (want('nosferatu') && !nosferatuReady()) || (need.kid && !childReady())) { loading(true, 'Granny is coming down the stairs…'); await Promise.race([Promise.all([want('granny') && loadGranny(), want('grandpa') && loadGrandpa(), want('granny') && loadSpiderMom(), want('slendrina') && loadSlendrina(), want('angeline') && loadAngeline(), want('nosferatu') && loadNosferatu(), need.kid && loadChild()].filter(Boolean)), new Promise(r => setTimeout(r, 25000))]); } }
  if (need && need.granny) need = need.chucky;
  if (!need || (chuckyReady() && slappyReady())) return;
  loading(true, "Waking Chucky up…");
  await Promise.race([Promise.all([loadChucky(), loadSlappy()]), new Promise(r => setTimeout(r, 20000))]);
}
onForemanReady(() => { if (menu && menu.killerChar === 'foreman') menu.setKiller('foreman', menu.killerSkin); });
function stopBG() { if (menu) { menu.dispose(); menu = null; } }
function setScene(mode) { menuMode = mode; if (menu) menu.setMode(mode); renderShowcase(); }

function renderShowcase() {
  if (menuMode === 'killer') {
    const k = KILLERS[profile.killer.char];
    $('showcase').innerHTML = `<div class="role">Killer</div><div class="nm">${esc(k.name)}</div><div class="pw">${icon(POWER_ICON[k.id])}${esc(k.ability.name)} · ${esc(k.feature.name)}</div>`;
  } else {
    const c = SURVIVORS[profile.survivor.char];
    $('showcase').innerHTML = `<div class="role">Survivor</div><div class="nm">${esc(c.name)}</div>`;
  }
  const st = profile.stats;
  const lv = levelOf((profile.prog || {}).xp || 0), rk = rankOf(((profile.prog || {}).ranks || {})[menuMode === 'killer' ? 'killer' : 'survivor'] || 0);
  const tl = titleOf();
  $('profile').style.setProperty('--acc', profile.accent || '#efe6d6');
  $('profile').innerHTML = `<div class="pn">${avatarHTML(36)}<span class="pname">${esc(settings.name)}</span>${viHas(profile) ? viBadge(22) : ''}</div>${tl ? `<div class="ptitle">${esc(tl)}</div>` : ''}<div class="pe">${icon('ember')}${Math.round(st.embers).toLocaleString()}</div><div class="ps">${levelEmblem(lv.lvl, 20, { label: false })} Level ${lv.lvl} · ${rankBadge(rk, 16)} ${esc(rk.name)} ${menuMode === 'killer' ? 'killer' : 'survivor'}</div>`;
}

// ---------- side panel ----------
const SECTIONS = ['p-test', 'p-play', 'p-online', 'p-lobby', 'p-loadout', 'p-settings', 'p-help', 'p-inbox', 'p-pass', 'p-friends', 'p-profile', 'p-vi', 'p-lb', 'p-cup'];
let openSection = null, closeT = 0;
function openPanel(id, title, wide = false) {
  clearTimeout(closeT); $('panel').classList.remove('closing');
  for (const p of SECTIONS) $(p).classList.toggle('hidden', p !== id);
  $('panel').classList.remove('hidden');
  $('panel').classList.toggle('wide', wide && id !== 'p-loadout');
  $('panel').classList.toggle('loadout', id === 'p-loadout');
  $('panel-title').textContent = title;
  $('menu').classList.add('panel-open');
  $('menu').classList.remove('hidden');
  openSection = id;
  if (menu) { menu.setShift(id === 'p-loadout' ? -.12 : wide ? .3 : id === 'p-play' ? .42 : .34); menu.soft = wide && id !== 'p-loadout' ? 1 : 0; }
  if (id === 'p-loadout') renderLoadout($('lo-body'), loTab, false);
  if (id === 'p-play') renderBotsPanel();
  if (id === 'p-settings') renderSettings();
  if (id === 'p-online') { detectModeHint(); startBrowse(); } else stopBrowse();
  if (id === 'p-inbox') renderInbox();
  if (id === 'p-pass') renderPass();
  if (id === 'p-profile') renderProfile();
  if (id === 'p-vi') renderViPanel();
  if (id === 'p-lb') { publishMe(profile, myEntry, true); openBoard($('lb-body'), profile.fid, viBadge, r => openCard(r.id === profile.fid ? myCard() : r)); } else closeBoard();
  if (id === 'p-friends') renderFriends();
  if (id === 'p-cup') openCup(); else stopCupBoard();
}
function closePanel(byPlayer) {
  // closing the lobby panel leaves the room, but only when the player closes it: the weekly awards popping
  // up (or anything else that tidies the panels away) used to throw people out of the lobby they had just
  // joined, e.g. through an invite link while the game was still starting
  if (openSection === 'p-lobby' && lobby) { if (byPlayer) leaveOnline(); return; }
  // (1.9.1: it slides away; anything that opens in the meantime cancels that)
  if (byPlayer && openSection) { $('panel').classList.add('closing'); clearTimeout(closeT); closeT = setTimeout(() => { $('panel').classList.remove('closing', 'loadout'); $('panel').classList.add('hidden'); }, 190); }
  else { clearTimeout(closeT); $('panel').classList.remove('closing', 'loadout'); $('panel').classList.add('hidden'); }
  $('menu').classList.remove('panel-open');
  if (openSection === 'p-loadout' && menu) { menu.setMode(menuMode); menu.showFor = null; }
  if (openSection === 'p-lb') closeBoard();
  openSection = null;
  if (menu) { menu.setShift(0); menu.soft = 0; }
  for (const b of $('mainnav').children) b.classList.remove('on');
  renderShowcase();
}
function show(id) { // compatibility helper used by the online code
  if (id === 'p-main') { $('menu').classList.remove('hidden'); closePanel(); }
  else if (id === 'p-lobby') openPanel('p-lobby', 'Lobby', true);
  else if (id === 'p-join') openPanel('p-online', 'Online Match');
}
$('panel-close').addEventListener('click', () => { sound.play('click'); closePanel(true); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !session && openSection && $('announce').classList.contains('hidden')) closePanel(true); });

const navActions = {
  'play-survivor': () => { botsCfg.role = 'survivor'; setSeg('bots-role', 'survivor'); setScene('survivor'); openPanel('p-play', 'Play as Survivor'); },
  'play-killer': () => { botsCfg.role = 'killer'; setSeg('bots-role', 'killer'); setScene('killer'); openPanel('p-play', 'Play as Killer'); },
  online: () => { if (lobby) openPanel('p-lobby', 'Lobby', true); else openPanel('p-online', 'Online Match'); },
  loadout: () => openPanel('p-loadout', 'Loadout', true),
  settings: () => openPanel('p-settings', 'Settings'),
  help: () => openPanel('p-help', 'How to Play', true),
  store: () => openStore(),
  codes: () => { openStore('codes'); setTimeout(() => { const i = $('cd-in'); if (i && !MOBILE) i.focus(); }, 80); },
  pass: () => openPanel('p-pass', 'Progress', true),
  test: () => { renderTest(); openPanel('p-test', 'Testing Area', true); },
  // the season's headline mode (Season 1: City Mode): a bot match in it, ready to start
  event: () => { const gm = eventMode(); if (!gm) return; navActions['play-survivor'](); botsCfg.gm = gm; $('bots-gm').value = gm; $('bots-gm').dispatchEvent(new Event('change')); },
};
// the event mode that's on right now (the newest one), for the menu's headline button
function eventMode() { const on = Object.keys(MODES).filter(id => MODES[id].event && modeOpen(id)); return on[0] || null; } // (the first one listed is the season's headline)
function renderEventBtn() {
  const b = $('nav-event'), gm = eventMode();
  b.classList.toggle('hidden', !gm); if (!gm) return;
  const m = MODES[gm], left = m.until ? Math.ceil((m.until - nowMs()) / 86400000) : 0;
  b.querySelector('span').textContent = '★ ' + m.name;
  b.querySelector('small').textContent = (m.season ? m.season + ' · ' : 'Season 1 event · ') + (m.until ? (left <= 1 ? 'last day!' : left + ' days left') : 'new this season');
}
renderEventBtn();
// 1.5.1: the season at a glance on the main menu (opens Progress)
function renderSeasonCard() {
  const el = $('season-card'); if (!el) return;
  const P = progOf(profile), tier = seasonTier(P.season.xp || 0), left = Math.max(0, Math.ceil((seasonEnds() - nowMs()) / 864e5));
  const ev = eventMode(), [sn, ...rest] = SEASON.name.split(': ');
  el.innerHTML = `<div class="nc-txt"><span>${esc(sn)} · ${left} day${left === 1 ? '' : 's'} left</span><b>${esc(rest.join(': '))}</b>
    <div class="sc-bar"><i style="width:${Math.round(tier / SEASON.tiers.length * 100)}%"></i></div>
    <small>Pass tier ${tier} / ${SEASON.tiers.length}${P.season.prem ? ' · Premium' : ''}${ev ? ' · ' + esc(MODES[ev].name) + ' is on' : ''}</small></div>`;
  el.classList.remove('hidden');
}
renderSeasonCard();
// ---------- Vice Nights (limited event): theme, the menu card, the VI badge challenge ----------
function renderViCard() {
  const el = $('vi-card'); if (!el) return;
  const on = viOpen(), v = viOf(profile);
  if (!on && !viHas(profile)) { el.classList.add('hidden'); return; }
  if (!on) { el.classList.add('hidden'); return; }
  const G = VI.goals, d = viDaysLeft();
  el.innerHTML = `<div class="vi-c">${viBadge(46)}<div class="nc-txt"><span>Limited event · ${d} day${d === 1 ? '' : 's'} left</span><b>Vice Nights</b>
    ${v.got ? '<small class="vi-got">VI badge earned</small>' : `<div class="vi-bars"><i style="width:${Math.min(100, v.esc / G.esc * 100).toFixed(0)}%"></i><i style="width:${Math.min(100, v.kills / G.kills * 100).toFixed(0)}%"></i></div><small>${Math.min(v.esc, G.esc)}/${G.esc} escapes · ${Math.min(v.kills, G.kills)}/${G.kills} kills</small>`}</div></div>`;
  el.classList.remove('hidden');
}
function renderViPanel() {
  const v = viOf(profile), G = VI.goals, on = viOpen(), d = viDaysLeft(), end = new Date(VI.until - 1).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  const bar = (n, g, lbl) => `<div class="vi-row"><span>${lbl}</span><div class="bar"><div style="width:${Math.min(100, n / g * 100).toFixed(1)}%"></div></div><b>${Math.min(n, g)} / ${g}</b></div>`;
  $('vi-body').innerHTML = `<div class="vi-head">${viBadge(110)}<div><small>${on ? `Limited event · ends ${esc(end)} · ${d} day${d === 1 ? '' : 's'} left` : 'The event is over'}</small><h3>Vice Nights</h3>
    <p>To celebrate the release of GTA VI, the fog turns neon until 30 November. Finish the challenge before the event ends to earn the <b>VI badge</b>: it shows next to your name, on your profile and in online lobbies, and comes with the <b>Vice Legend</b> title.</p>
    <p class="hint">The badge can only be earned while the event runs. When it ends, nobody can get it any more, but if you have it, it's yours for good.</p></div></div>
    ${on ? viPassHTML() : ''}
    ${v.got ? `<div class="vi-done">${viBadge(40)}<b>You earned the VI badge</b><span>${esc(new Date(v.got).toLocaleDateString())}</span></div>` : on ? `<div class="vi-goals"><h4>The challenge</h4>${bar(v.esc, G.esc, 'Escape as a survivor')}${bar(v.kills, G.kills, 'Kill survivors as a killer')}<p class="hint">Bot matches on Normal or Hard and online matches count; Easy doesn't. Kills = survivors sacrificed or killed in your matches as the killer.</p></div>` : '<p class="hint">The challenge is closed.</p>'}`;
  bindViPass($('vi-body'));
}
// 1.5.3: the GTA VI Pass: 50,000 Embers for everything GTA VI (the item, the VI badge + title, both GTA VI collectables)
const hasViPass = () => !!viOf(profile).pass;
function viPassHTML() {
  const own = hasViPass();
  return `<div class="vi-pass ${own ? 'own' : ''}">${viBadge(64)}<div class="vp-b"><small>GTA VI Pass · until 30 November</small><b>Everything GTA VI</b>
    <ul><li><span class="gtaps-art"></span> GTA VI (PlayStation) item</li><li>${viBadge(18)} VI badge + Vice Legend title</li><li>★ GTA VI Monster Can (collectable)</li><li>★ GTA VI Game Case (collectable)</li><li>◆ GTA VI theme, yours to keep</li></ul></div>
    <div class="vp-buy">${own ? '<span class="of-p eq">Owned</span>' : `<span class="ch-price">${price(VI.passPrice)}</span><button class="btn primary" data-vipass>Buy the pass</button>`}</div></div>`;
}
// 1.6.0: the GTA VI theme on its own: neon menus, the GTA-style loading screens (one per character) and the theme music; bought
// during the event (or in the pass), then it can be switched on any time, for good
function viThemeHTML() {
  const own = ownsViTheme(profile);
  if (!own && !viOpen()) return '';
  return `<div class="ad-card vitheme-card legendary"><span class="vitheme-art"></span><div class="ad-b"><small>Theme · ${own ? 'yours for good' : 'until 30 November'}</small><b>GTA VI Theme</b><p>Neon sunset menus, GTA-style loading screens with art of every character, and the GTA VI menu music. Keep it after the event and switch it on whenever you like. Included in the GTA VI Pass.</p></div>
    <div class="ad-buy">${own ? `<button class="btn ${themeOf(settings, profile) === 'vi' ? '' : 'primary'}" data-vithemeon>${themeOf(settings, profile) === 'vi' ? 'Unequip' : 'Equip'}</button><span class="of-p eq">Owned</span>` : `<span class="ch-price">${price(VI.themePrice)}</span><button class="btn primary" data-vithemebuy>Buy</button>`}</div></div>`;
}
function bindViPass(root) {
  root.querySelectorAll('[data-vithemebuy]').forEach(b => b.onclick = () => {
    if (ownsViTheme(profile) || !viOpen() || !spend(VI.themePrice, 'GTA VI Theme')) return;
    (profile.themes ||= {}).vi = true; setTheme(settings, 'vi'); saveSettings(); saveProfile(); sound.play('reward'); applyTheme(); renderThemeRows();
    toast('The GTA VI theme is yours for good. Switch it in Settings.', 5000); try { renderStore(); } catch {}
  });
  root.querySelectorAll('[data-vithemeon]').forEach(b => b.onclick = () => equipTheme(themeOf(settings, profile) === 'vi' ? 'xmas' : 'vi'));
  root.querySelectorAll('[data-vipass]').forEach(b => b.onclick = () => {
    if (hasViPass() || !viOpen()) return;
    if (!spend(VI.passPrice, 'GTA VI Pass')) return;
    const v = viOf(profile), now = Date.now();
    v.pass = now; v.got ||= nowMs(); profile.gtaps = true; profile.survivor.item = 'gtaps'; (profile.themes ||= {}).vi = true;
    addColl(profile, 'monster'); addColl(profile, 'gtacase');
    saveProfile(); publishMe(profile, myEntry, true); sound.play('reward');
    toast('GTA VI Pass: the PlayStation item, the VI badge and two GTA VI collectables are yours!', 6000);
    try { renderViPanel(); } catch {} try { renderViCard(); } catch {} try { if (!$('store').classList.contains('hidden')) renderStore(); } catch {} try { renderShowcase(); } catch {}
  });
}
$('vi-card').addEventListener('click', () => { sound.init(); sound.play('click'); openPanel('p-vi', 'Vice Nights', true); });
if (profile.vi && profile.vi.pass) (profile.themes ||= {}).vi = true; // (1.5.3 pass owners: the pass now includes the theme)
// 1.8.0: themes (xmas.js): one equipped at a time; the first start of 1.8.0 switches everyone to the Christmas theme once
if (xmasMigrate(settings, profile)) { saveSettings(); saveProfile(); }
function applyTheme() {
  const t = themeOf(settings, profile);
  settings.viTheme = t === 'vi';
  applyViTheme(settings, profile); applyXmasTheme(t === 'xmas');
  setWinter(t === 'xmas' && settings.snow !== false);
  return t;
}
function equipTheme(id) {
  if (!THEMES[id] || !ownsTheme(profile, id)) return;
  const was = themeOf(settings, profile);
  setTheme(settings, id); saveSettings(); applyTheme(); sound.play('click');
  if ((was === 'xmas') !== (id === 'xmas') && menu && !session) { stopBG(); startBG(); } // (the 3D menu has its own winter dressing)
  try { renderThemeRows(); } catch {} try { if (!$('store').classList.contains('hidden')) renderStore(); } catch {}
}
function themeCardsHTML() {
  const cur = themeOf(settings, profile);
  return `<div class="th-list">${Object.values(THEMES).filter(T => T.id !== 'vi' || ownsTheme(profile, 'vi')).map(T => { const own = ownsTheme(profile, T.id);
    return `<button class="th-card ${cur === T.id ? 'on' : ''} ${own ? '' : 'locked'}" data-theme="${T.id}"><span class="th-art ${T.id}"></span><em>${cur === T.id ? 'Equipped' : own ? (T.free ? 'Free' : 'Owned') : 'Locked'}</em><b>${esc(T.name)}</b><p>${esc(T.desc)}</p></button>`; }).join('')}</div>`;
}
function bindThemeCards(root) { root.querySelectorAll('[data-theme]').forEach(b => b.onclick = () => equipTheme(b.dataset.theme)); }
applyTheme(); renderViCard();
// ---------- 1.8.0: Granny's Christmas Cup (cup.js) ----------
const cupCtx = { toast: (m, ms) => toast(m, ms), play: () => { closePanel(); navToKillerBots(); }, open: () => openPanel('p-cup', 'Tournament', true) };
function navToKillerBots() { botsCfg.role = 'killer'; setSeg('bots-role', 'killer'); setScene('killer'); openPanel('p-play', 'Play as Killer'); }
function openCup() { renderCup($('cup-body'), profile, cupCtx); watchCupBoard(() => { if (!$('p-cup').classList.contains('hidden')) renderCup($('cup-body'), profile, cupCtx); renderCupCard(); }); publishCupEntry(profile, settings.name, profile.accent); }
function renderCupCard() {
  const el = $('cup-card'); if (!el) return;
  const st = cupState(); el.classList.toggle('hidden', st === 'gone' || st === 'soon');
  if (st === 'live' || st === 'final') el.innerHTML = cupCardHTML(profile);
}
$('cup-card').addEventListener('click', () => { sound.init(); sound.play('click'); openPanel('p-cup', 'Tournament', true); });
renderCupCard(); setInterval(renderCupCard, 30000);
// a board watch in the background keeps the card's rank fresh while the Cup runs
if (cupOpen()) setTimeout(() => { publishCupEntry(profile, settings.name, profile.accent); watchCupBoard(renderCupCard); setTimeout(() => { if ($('p-cup').classList.contains('hidden')) stopCupBoard(); }, 20000); }, 6000);
$('season-card').addEventListener('click', () => { sound.init(); sound.play('click'); openPanel('p-pass', 'Progress', true); });
for (const b of $('mainnav').children) {
  if (b.tagName !== 'BUTTON') continue;
  b.addEventListener('mouseenter', () => { sound.init(); sound.play('hover'); if (b.dataset.scene) setScene(b.dataset.scene); });
  b.addEventListener('click', () => {
    sound.init(); sound.play('click');
    for (const x of $('mainnav').children) x.classList.toggle('on', x === b);
    navActions[b.dataset.act]();
  });
}
document.addEventListener('pointerdown', () => sound.init(), { once: true });
// 1.5.1: menu music. Plays in the menus, the lobby and on the results screen; fades out when a match begins
setInterval(() => { const g = session && session.game; const th = themeOf(settings, profile); sound.menuMusic(!g || !!g.endShown, settings.viMusic !== false && th === 'vi' ? 'vitheme' : settings.viMusic !== false && th === 'xmas' ? 'xmas' : 'menu'); sound.mapMusic(!!g && !g.endShown && !!session.map && session.map !== 'city'); }, 500); // (1.5.3 Granny's House music; 1.6.0: on every map but the city, louder)
document.addEventListener('keydown', () => sound.init(), { once: true });

function seg(id, onChange) {
  const el = $(id);
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    for (const x of el.children) x.classList.toggle('on', x === b);
    sound.play('click');
    onChange(b.dataset.v);
  });
}
function setSeg(id, v) { for (const x of $(id).children) x.classList.toggle('on', x.dataset.v === String(v)); }

// ---------- loadout ----------
let loTab = 'survivor';
seg('lo-tab', v => { loTab = v; menuMode = v; loSel = null; renderLoadout($('lo-body'), loTab, false); });
// a character's story: the title and the first paragraph, the rest behind "Read more"
function loreHTML(id, open = false) {
  const L = LORE[id]; if (!L) return '';
  const name = (KILLERS[id] || SURVIVORS[id] || {}).name || '';
  return `<details class="lore-card" ${open ? 'open' : ''}><summary><span class="lore-k">Lore · ${esc(name)}</span><b>${esc(L.title)}</b><p>${esc(L.story[0])}</p><i>Read more</i></summary>${L.story.slice(1).map(x => `<p>${esc(x)}</p>`).join('')}</details>`;
}
let loSel = null; // perk selected on the full Loadout screen
// ---------- character levels and stats (1.4) ----------
function levelHTML(role, char) {
  const C = charOf(profile, char), L = charLv(C.xp), free = freePoints(profile, char), cost = CHAR_LEVEL.train(L.lvl);
  const rows = (STATS[role] || []).map(d => { const v = C.st[d.id] | 0;
    return `<div class="st-row"><span class="st-n" title="+${(d.per * 100).toFixed(d.per * 100 % 1 ? 1 : 0)}${esc(d.unit)} per point">${esc(d.name)}</span><span class="st-pips">${Array.from({ length: d.max }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span><span class="st-v" title="+${(d.per * 100).toFixed(d.per * 100 % 1 ? 1 : 0)}${esc(d.unit)} per point">+${(v * d.per * 100).toFixed(v * d.per * 100 % 1 ? 1 : 0)}% ${esc(d.short)}</span><button class="st-b" data-stat="${d.id}" data-d="-1" ${v ? '' : 'disabled'}>−</button><button class="st-b" data-stat="${d.id}" data-d="1" ${free > 0 && v < d.max ? '' : 'disabled'}>+</button></div>`; }).join('');
  return `<div class="lv-box"><div class="lv-top"><div class="lv-badge em">${levelEmblem(L.lvl, 88, { max: L.max })}</div><div class="lv-mid"><div class="bar"><div style="width:${L.max ? 100 : (L.into / L.need * 100).toFixed(1)}%"></div></div><span>${L.max ? 'Max level' : `${L.into.toLocaleString()} / ${L.need.toLocaleString()} XP to level ${L.lvl + 1}`} · <b class="${free ? 'pts' : ''}">${free} point${free === 1 ? '' : 's'} to spend</b></span></div>
    <div class="lv-acts">${L.max ? '' : `<button class="btn small" data-train>Train +1 level · ${price(cost)}</button>`}${(profile.lvTokens | 0) && !L.max ? `<button class="btn small primary" data-token>Use level token (${profile.lvTokens})</button>` : ''}${statsSpent(C) ? '<button class="btn small" data-respec>Reset points</button>' : ''}</div></div>
    <div class="st-grid">${rows}</div></div>`;
}
let statHold = null;
function stopStatHold() { if (statHold) clearTimeout(statHold.t); statHold = null; }
addEventListener('pointerup', stopStatHold); addEventListener('pointercancel', stopStatHold); addEventListener('blur', stopStatHold);
function bindLevel(container, role, char, rerender) {
  const C = charOf(profile, char);
  // 1.6.0: hold + or − to keep adding / removing points (the panel is redrawn on every step, so the repeat lives outside it)
  container.querySelectorAll('[data-stat]').forEach(b => {
    const id = b.dataset.stat, dv = +b.dataset.d;
    const step = () => {
      const d = (STATS[role] || []).find(x => x.id === id), v = C.st[d.id] | 0;
      if (dv > 0 && (freePoints(profile, char) <= 0 || v >= d.max)) return false;
      if (dv < 0 && v <= 0) return false;
      C.st[d.id] = v + dv; if (!C.st[d.id]) delete C.st[d.id];
      saveProfile(); sound.play('click'); rerender(); return true;
    };
    b.onpointerdown = e => {
      e.preventDefault(); stopStatHold();
      if (!step()) return;
      const hold = statHold = {}, rep = ms => { hold.t = setTimeout(() => { if (statHold !== hold) return; if (step()) rep(85); else stopStatHold(); }, ms); };
      rep(380);
    };
    b.onclick = e => { if (e.detail === 0) step(); }; // (keyboard: Enter / Space)
  });
  container.querySelectorAll('[data-train]').forEach(b => b.onclick = () => {
    const L = charLv(C.xp); if (L.max || !spend(CHAR_LEVEL.train(L.lvl), `${charName0(char)} level ${L.lvl + 1}`)) return;
    trainOne(profile, char); saveProfile(); sound.play('reward'); toast(`${charName0(char)} reached level ${L.lvl + 1}: a stat point to spend`); rerender();
  });
  container.querySelectorAll('[data-token]').forEach(b => b.onclick = () => {
    if (!(profile.lvTokens > 0) || !trainOne(profile, char)) return;
    profile.lvTokens--; saveProfile(); sound.play('reward'); toast(`${charName0(char)} reached level ${charLv(C.xp).lvl}`); rerender();
  });
  container.querySelectorAll('[data-respec]').forEach(b => b.onclick = () => { C.st = {}; saveProfile(); sound.play('click'); rerender(); });
}
// Season 2: the Teddy. Bought for the season it's bought in (profile.teddy = that season's id); gone after
const teddyOut = () => nowMs() >= Date.UTC(2026, 11, 1);
const ownsTeddy = () => teddyOut() && profile.teddy === SEASON.id;
const ownsPS = () => !!profile.gtaps && viOpen(); // 1.5.3: GTA VI (PlayStation), bought (or from the GTA VI Pass); only until the event ends
const myItem = () => profile.survivor.item === 'teddy' && ownsTeddy() ? 'teddy' : profile.survivor.item === 'gtaps' && ownsPS() ? 'gtaps' : 'flashlight';
function itemRowHTML() {
  if (!teddyOut() && !ownsPS()) return '';
  const it = myItem();
  return `<div class="lo2-row it-row"><span class="lo2-lbl">Item</span><div class="it-pick">
    <button class="it-opt ${it === 'flashlight' ? 'on' : ''}" data-item="flashlight">${icon('flashlight')}<span>Flashlight</span></button>
    ${teddyOut() ? `<button class="it-opt ${it === 'teddy' ? 'on' : ''}" ${ownsTeddy() ? 'data-item="teddy"' : 'data-teddystore'} title="${esc(ITEMS.teddy.desc)}"><span class="teddy-art"></span><span>Teddy${ownsTeddy() ? '' : ' · in the Store'}</span></button>` : ''}${ownsPS() ? `<button class="it-opt ${it === 'gtaps' ? 'on' : ''}" data-item="gtaps" title="${esc(ITEMS.gtaps.desc)}"><span class="gtaps-art"></span><span>GTA VI (PS)</span></button>` : ''}</div></div>`;
}
// 1.4.3 item add-ons: two slots on the survivor's flashlight (taser ones work if you find a taser in a chest)
const RAR = { common: 'common', uncommon: 'uncommon', rare: 'rare', 'very rare': 'veryrare' };
function addonRowHTML() {
  const eq = cleanAddons(profile.survivor.addons), owned = Object.keys(ADDONS).filter(k => profile.addons[k]);
  const slot = i => { const k = eq[i]; return `<button class="ad-slot ${k ? 'full ' + RAR[ADDONS[k].rarity] : ''}" ${k ? `data-adoff="${k}"` : 'data-adstore'} title="${k ? esc(ADDONS[k].name + ': ' + ADDONS[k].desc) : 'Empty: get add-ons in the Store'}">${k ? `${icon(ADDONS[k].item === 'taser' ? 'taser' : 'flashlight')}<span>${esc(ADDONS[k].name)}</span>` : '<span>+ add-on</span>'}</button>`; };
  return `<div class="lo2-row ad-row"><span class="lo2-lbl">Add-ons</span><div class="ad-slots">${slot(0)}${slot(1)}</div></div>
    ${owned.length ? `<div class="ad-own">${owned.map(k => `<button class="ad-chip ${RAR[ADDONS[k].rarity]} ${eq.includes(k) ? 'on' : ''}" data-adon="${k}" title="${esc(ADDONS[k].desc)}">${esc(ADDONS[k].name)}</button>`).join('')}</div>` : '<div class="ad-own hint">No add-ons yet: Store &gt; Add-ons.</div>'}`;
}
function bindAddons(container, rerender) {
  container.querySelectorAll('[data-adon]').forEach(b => b.onclick = () => { const k = b.dataset.adon, L = profile.survivor.addons = cleanAddons(profile.survivor.addons); const i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else { if (L.length >= ADDON_SLOTS) L.shift(); L.push(k); } saveProfile(); sound.play('click'); rerender(); });
  container.querySelectorAll('[data-adoff]').forEach(b => b.onclick = () => { profile.survivor.addons = cleanAddons(profile.survivor.addons).filter(k => k !== b.dataset.adoff); saveProfile(); sound.play('click'); rerender(); });
  container.querySelectorAll('[data-adstore]').forEach(b => b.onclick = () => { sound.play('click'); openStore('addons'); });
}
function crowRowHTML() {
  const D = SIDEKICKS.crow, own = !!profile.pets.crow, on = crowOf() === 'crow';
  return `<div class="kid-row ${on ? 'on' : ''}"><span class="crow-art"></span><div><small>Sidekick</small><b>${esc(D.name)}</b><span>${own ? (on ? 'Rides on your shoulder and watches for the killer' : 'Not equipped') : 'Get it in the Store'}</span></div><button class="btn ${on ? '' : 'primary'}" data-croweq>${own ? (on ? 'Unequip' : 'Equip') : 'Store'}</button></div>`;
}
function kidRowHTML() {
  const D = SIDEKICKS.child, own = !!profile.pets.child, on = kidOf() === 'child';
  return `<div class="kid-row ${on ? 'on' : ''}"><span class="child-art"></span><div><small>Sidekick</small><b>${esc(D.name)}</b><span>${own ? (on ? 'Crawls after you in every match' : 'Not equipped') : 'Get it in the Store'}</span></div><button class="btn ${on ? '' : 'primary'}" data-kideq>${own ? (on ? 'Unequip' : 'Equip') : 'Store'}</button></div>`;
}
// 1.6.0: per-character perks. profile.perkSets[char] = that character's own perks (pin icon over the slots); characters
// without one use the role's shared set (profile[role].shared). profile[role].perks is always the set in use for profile[role].char.
profile.perkSets ||= {};
for (const r of ['survivor', 'killer']) if (profile[r] && !Array.isArray(profile[r].shared)) profile[r].shared = (profile[r].perks || []).slice();
const ownPerks = c => Array.isArray(profile.perkSets[c]);
function syncPerks(lo) { if (ownPerks(lo.char)) profile.perkSets[lo.char] = lo.perks.slice(); else lo.shared = lo.perks.slice(); }
function loadPerks(lo) { lo.perks = (ownPerks(lo.char) ? profile.perkSets[lo.char] : lo.shared || lo.perks || []).slice(); }
function renderLoadout(container, role, compact, onChange) {
  const defs = role === 'killer' ? KILLERS : SURVIVORS;
  const perks = role === 'killer' ? KILLER_PERKS : SURV_PERKS;
  const lo = profile[role];
  loadPerks(lo); // (1.6.0: the set for this character)
  // drop perks this character can't use (an exclusive perk after switching survivor)
  lo.perks = lo.perks.filter(k => perks[k] && perkFits(k, lo.char) && ownsPerk(k)).slice(0, PERK_SLOTS);
  const rerender = () => { renderLoadout(container, role, compact, onChange); onChange && onChange(); };
  const toggle = k => {
    if (!ownsPerk(k) || !perkFits(k, lo.char)) return;
    const i = lo.perks.indexOf(k);
    if (i >= 0) lo.perks.splice(i, 1); else { if (lo.perks.length >= PERK_SLOTS) lo.perks.shift(); lo.perks.push(k); }
    syncPerks(lo); saveProfile(); sound.play('click');
  };
  if (compact) {
    // lobby / bot setup: just the perks you own and can use
    const color = c => '#' + (c.shirt ?? c.color).toString(16).padStart(6, '0');
    const usable = Object.entries(perks).filter(([k]) => ownsPerk(k) && perkFits(k, lo.char));
    container.innerHTML = `<div class="lo-sub"><span>${role === 'killer' ? 'Killer' : 'Survivor'}</span></div>
      <div class="chars">${Object.values(defs).filter(c => shownChar(c.id)).map(c => `<div class="char ${lo.char === c.id ? 'on' : ''} ${ownsChar(c.id) ? '' : 'locked'}" data-c="${c.id}" style="--c:${color(c)}"><b>${esc(c.name)}${ownsChar(c.id) ? '' : ` <span class="newtag">${LIMITED(c.id) ? 'LIMITED' : 'DLC'}</span>`}</b>${c.ability ? `<div class="ab">${icon(POWER_ICON[c.id])}${esc(c.ability.name)}</div>` : ''}</div>`).join('')}</div>
      
      <div class="lo-sub"><span>Level ${charLv(charOf(profile, lo.char).xp).lvl}${freePoints(profile, lo.char) > 0 ? ` · <b class="pts">${freePoints(profile, lo.char)} stat point${freePoints(profile, lo.char) === 1 ? '' : 's'} to spend in Loadout</b>` : ''}</span><span>${role === 'killer' && kidOf() ? 'Sidekick: The Child' : ''}</span></div>
      <div class="lo-sub"><span>Perks</span><span>${lo.perks.length} / ${PERK_SLOTS} · buy more in Loadout</span></div>
      <div class="perkgrid">${usable.map(([k, p]) => `<div class="pk ${lo.perks.includes(k) ? 'on' : ''}" data-p="${k}"><div class="diamond ${role === 'killer' ? 'k' : ''} ${p.only ? 'ex' : ''}">${icon(k)}</div><div><b>${esc(p.name)}</b><small>${esc(p.desc)}</small></div></div>`).join('')}</div>`;
    container.querySelectorAll('.pk').forEach(el => el.onclick = () => { toggle(el.dataset.p); rerender(); });
  } else {
    // full Loadout: character row, equipped slots, the perk inventory and the selected perk;
    // the character stands in the showroom on the right
    if (!loSel || !perks[loSel]) loSel = lo.perks[0] || Object.keys(perks)[0];
    const list = Object.entries(perks).sort(([a, x], [b, y]) => (x.only === lo.char ? -1 : 0) - (y.only === lo.char ? -1 : 0) || (ownsPerk(b) - ownsPerk(a)) || (!!x.only - !!y.only));
    const P = perks[loSel], own = ownsPerk(loSel), fits = perkFits(loSel, lo.char), eq = lo.perks.includes(loSel);
    const act = !fits ? `<span class="pd-note">Only ${esc(charName0(P.only))} can use this perk${own ? '' : ` · ${price(perkPrice(loSel))}`}</span>${!own ? `<button class="btn" data-buyperk="${loSel}">Buy</button>` : ''}`
      : !own ? `<span class="ch-price">${price(perkPrice(loSel))}</span><button class="btn primary" data-buyperk="${loSel}">Buy perk</button>`
      : `<button class="btn ${eq ? '' : 'primary'}" data-eqperk="${loSel}">${eq ? 'Unequip' : 'Equip'}</button>`;
    const slots = Array.from({ length: PERK_SLOTS }, (_, i) => { const k = lo.perks[i]; return `<button class="slot-d ${k ? 'full' : ''}" ${k ? `data-slot="${k}"` : ''} title="${k ? esc(perks[k].name) : 'Empty slot'}"><span class="diamond ${role === 'killer' ? 'k' : ''} ${k && perks[k].only ? 'ex' : ''}">${k ? icon(k) : ''}</span></button>`; }).join('');
    const grid = list.map(([k, p]) => {
      const o = ownsPerk(k), f = perkFits(k, lo.char);
      return `<button class="inv-d ${lo.perks.includes(k) ? 'eq' : ''} ${o ? '' : 'locked'} ${f ? '' : 'other'} ${k === loSel ? 'sel' : ''}" data-perk="${k}" title="${esc(p.name)}"><span class="diamond ${role === 'killer' ? 'k' : ''} ${p.only ? 'ex' : ''}">${icon(k)}</span>${!o ? `<i class="pr">${(perkPrice(k) / 1000).toFixed(1).replace('.0', '')}k</i>` : ''}</button>`;
    }).join('');
    container.innerHTML = `<div class="lo2">
      <div class="lo2-chars">${Object.values(defs).filter(c => shownChar(c.id)).map(c => `<button class="lo2-por ${lo.char === c.id ? 'on' : ''} ${ownsChar(c.id) ? '' : 'locked'}" data-c="${c.id}" title="${esc(c.name)}"><img alt="" src="${art('portrait', c.id, skinId(c.id), 120, 120)}"><span>${esc(c.name.replace(/^The /, ''))}</span>${role === 'killer' ? `<i class="pov ${c.tpv ? 'tp' : 'fp'}" title="${c.tpv ? 'Third person: you see her over the shoulder' : 'First person: you see through their eyes'}">${c.tpv ? '3RD' : '1ST'}</i>` : ''}${ownsChar(c.id) ? '' : `<i class="lock">${LIMITED(c.id) ? 'LIMITED' : 'DLC'}</i>`}</button>`).join('')}</div>
      <div class="lo2-head"><b>${esc(charName0(lo.char))}</b>${role === 'killer' && defs[lo.char] ? `<span>${icon(POWER_ICON[lo.char])}${esc(defs[lo.char].ability.name)}</span><span class="pov-tag ${defs[lo.char].tpv ? 'tp' : 'fp'}">${defs[lo.char].tpv ? 'Third-person killer' : 'First-person killer'}</span>` : ''}</div>
      ${role === 'killer' ? '<p class="pov-legend"><i class="pov fp">1ST</i> first person: you see through the killer\'s eyes, like in Dead by Daylight · <i class="pov tp">3RD</i> third person: the camera is over the killer\'s shoulder</p>' : ''}
      ${levelHTML(role, lo.char)}
      ${role === 'killer' ? kidRowHTML() : itemRowHTML() + addonRowHTML() + crowRowHTML()}
      

      <div class="lo2-row"><span class="lo2-lbl">Perks</span><div class="lo2-slots">${slots}</div><button class="perk-pin ${ownPerks(lo.char) ? 'on' : ''}" data-perkpin title="${ownPerks(lo.char) ? `These perks are only for ${esc(charName0(lo.char))}. Click to use the shared set again.` : `Shared by every ${role}. Click to give ${esc(charName0(lo.char))} its own perks.`}">${ownPerks(lo.char) ? '📌 Own set' : '📌 Shared'}</button></div>
      <div class="lo2-inv-t"><span>Inventory · Perks</span><span>${Object.keys(perks).filter(ownsPerk).length} / ${Object.keys(perks).length} owned · ${price(profile.stats.embers)}</span></div>
      <div class="lo2-inv">${grid}</div>
      <div class="lo2-detail"><span class="diamond ${role === 'killer' ? 'k' : ''} ${P.only ? 'ex' : ''}">${icon(loSel)}</span><div><b>${esc(P.name)}</b>${P.only ? `<em>${esc(charName0(P.only))} only</em>` : ''}<small>${esc(P.desc)}</small><div class="row">${act}</div></div></div>
    </div>`;
    container.querySelectorAll('[data-lvup]').forEach(b => b.onclick = () => {
      const c = b.dataset.lvup, L = POWER_LV[c], cur = myReach(c);
      if (cur >= L.max) return;
      if (!spend(L.cost, `${L.power} +${L.step}m`)) return;
      profile.levels[c] = cur + L.step; saveProfile(); sound.play('reward'); toast(`${L.power} now reaches ${cur + L.step}m`); rerender();
    });
    bindLevel(container, role, lo.char, rerender);
    if (role === 'survivor') bindAddons(container, rerender);
    container.querySelectorAll('[data-croweq]').forEach(b => b.onclick = () => {
      if (!profile.pets.crow) { sound.play('click'); openStore('sidekicks'); return; }
      profile.survivor.pet = crowOf() ? '' : 'crow'; saveProfile(); sound.play('click'); rerender();
    });
    container.querySelectorAll('[data-kideq]').forEach(b => b.onclick = () => {
      if (!profile.pets.child) { sound.play('click'); openStore('sidekicks'); return; }
      profile.killer.pet = profile.killer.pet === 'child' ? '' : 'child'; saveProfile(); sound.play('click'); rerender();
    });
    container.querySelectorAll('[data-gstyle]').forEach(b => b.onclick = () => { profile.grannyStyle = b.dataset.gstyle; saveProfile(); sound.play('click'); rerender(); });
    container.querySelectorAll('.inv-d').forEach(el => {
      el.onclick = () => { loSel = el.dataset.perk; sound.play('hover'); rerender(); };
      el.ondblclick = () => { toggle(el.dataset.perk); rerender(); };
    });
    container.querySelectorAll('[data-slot]').forEach(el => el.onclick = () => { loSel = el.dataset.slot; toggle(el.dataset.slot); rerender(); });
    container.querySelectorAll('[data-eqperk]').forEach(el => el.onclick = () => { toggle(el.dataset.eqperk); rerender(); });
    container.querySelectorAll('[data-buyperk]').forEach(el => el.onclick = () => {
      const k = el.dataset.buyperk;
      if (ownsPerk(k) || !spend(perkPrice(k), perks[k].name)) return;
      profile.perksOwned[k] = true;
      if (perkFits(k, lo.char) && lo.perks.length < PERK_SLOTS) lo.perks.push(k);
      saveProfile(); rerender();
    });
    container.querySelectorAll('[data-petpick]').forEach(el => el.onclick = () => {
      const id = el.dataset.petpick;
      if (id && !profile.pets[id]) { sound.play('click'); openStore('sidekicks'); storePet = id; renderStore(); return; }
      lo.pet = id; saveProfile(); sound.play('click'); rerender();
    });
    if (menu) { menu.setShowcase(lo.char, skinId(lo.char), 0.42, petOf(role)); menu.setMode('show'); }
  }
  container.querySelectorAll('[data-perkpin]').forEach(b => b.onclick = () => {
    if (ownPerks(lo.char)) { delete profile.perkSets[lo.char]; loadPerks(lo); toast(`${charName0(lo.char)} uses the shared perks again.`); }
    else { profile.perkSets[lo.char] = lo.perks.slice(); toast(`${charName0(lo.char)} now has its own perks: change them freely, the others keep theirs.`); }
    saveProfile(); sound.play('click'); rerender();
  });
  container.querySelectorAll('.char, .lo2-por').forEach(el => el.onclick = () => {
    if (!ownsChar(el.dataset.c)) { sound.play('click'); if (LIMITED(el.dataset.c)) openStore('characters', el.dataset.c); else openStore('characters'); return; }
    lo.char = el.dataset.c; loadPerks(lo); saveProfile(); sound.play('click');
    if (menu) { if (role === 'killer') menu.setKiller(lo.char, skinId(lo.char)); else menu.setSurvivor(lo.char, skinId(lo.char)); }
    if (compact) setScene(role);
    rerender();
  });
  container.querySelectorAll('[data-item]').forEach(el => el.onclick = () => { lo.item = el.dataset.item; saveProfile(); sound.play('click'); rerender(); });
  container.querySelectorAll('[data-teddystore]').forEach(el => el.onclick = () => { sound.play('click'); openStore('addons'); });
}

// ---------- settings ----------
const QHINT = {
  potato: (MOBILE ? 'Very Low: for older phones and tablets.' : 'Very Low: for older laptops and integrated graphics.') + ' No shadows or effects, reduced draw distance.',
  low: 'Low: no shadows or post-processing, light foliage. Good for most ' + (MOBILE ? 'phones and tablets' : 'laptops') + '.',
  medium: 'Medium: shadows, bloom, color grading and photo-scanned textures.',
  high: 'High: sharper shadows, denser grass, 4x anti-aliasing and light rays. Needs a dedicated GPU.',
};
function renderSettings() {
  $('set-name').value = settings.name;
  setSeg('set-quality', settings.quality); $('set-quality-hint').textContent = QHINT[settings.quality] + (gpuName() ? ' · Graphics: ' + gpuName().replace(/^ANGLE \((.*)\)$/, '$1').replace(/Direct3D.*$/, '').slice(0, 70) : '');
  setSeg('set-style', settings.style === 'classic' ? 'classic' : 'realistic'); $('set-style-hint').textContent = SHINT[settings.style === 'classic' ? 'classic' : 'realistic'];
  $('set-dynres').checked = settings.dynres !== false; $('set-fps').checked = !!settings.showFps; $('set-mtimer').checked = settings.matchTimer !== false; $('set-afs').checked = settings.autoFs !== false;
  $('set-bright').value = settings.brightness || 1; $('set-bright-v').textContent = Math.round((settings.brightness || 1) * 100) + '%';
  $('set-sens').value = settings.sens; $('set-sens-v').textContent = (+settings.sens).toFixed(2);
  $('set-fov').value = settings.fov; $('set-fov-v').textContent = settings.fov;
  $('set-vol').value = settings.vol; $('set-music').value = settings.music;
  $('set-invert').checked = !!settings.invert;
  $('set-subs').checked = settings.subs !== false;
  $('set-net').value = settings.net;
  renderCam();
  rebinding = null; renderKeybinds();
}
$('tc-edit').addEventListener('click', () => { sound.play('click'); openTouchEditor(); });
$('set-name').addEventListener('input', e => { settings.name = e.target.value.trim().slice(0, 16) || 'Player'; saveSettings(); renderShowcase(); });
const SHINT = {
  realistic: 'Realistic: photo-scanned surfaces, real trees, softer shadows. Use Classic on older ' + (MOBILE ? 'phones' : 'laptops') + '.',
  classic: 'Classic: the original painted look. Lighter on older ' + (MOBILE ? 'phones' : 'laptops') + '.',
};
seg('set-style', v => { settings.style = v; saveSettings(); $('set-style-hint').textContent = SHINT[v]; stopBG(); makeRenderer(); startBG(); });
// 1.6.0: Settings > Advanced graphics (settings.gfx: per-effect overrides of the preset; '' = the preset's own value)
{
  settings.gfx ||= {};
  const parse = (k, v) => v === '' ? null : (k === 'rays' || k === 'beams') ? v === 'on' : +v;
  const shown = (k, v) => v == null ? '' : (k === 'rays' || k === 'beams') ? (v ? 'on' : 'off') : String(v);
  const fill = () => document.querySelectorAll('[data-gfx]').forEach(el => { el.value = shown(el.dataset.gfx, settings.gfx[el.dataset.gfx]); });
  document.querySelectorAll('[data-gfx]').forEach(el => el.addEventListener('change', () => { const k = el.dataset.gfx, v = parse(k, el.value); if (v == null) delete settings.gfx[k]; else settings.gfx[k] = v; saveSettings(); setGfxOverrides(settings.gfx); }));
  const rb = document.getElementById('set-adv-reset'); if (rb) rb.onclick = () => { settings.gfx = {}; saveSettings(); setGfxOverrides(settings.gfx); fill(); };
  setGfxOverrides(settings.gfx); fill();
}
seg('set-quality', v => { settings.quality = v; saveSettings(); $('set-quality-hint').textContent = QHINT[v]; stopBG(); makeRenderer(); startBG(); });
$('set-dynres').addEventListener('change', e => { settings.dynres = e.target.checked; saveSettings(); });
$('set-fps').addEventListener('change', e => { settings.showFps = e.target.checked; saveSettings(); });
// 1.9.0 (the owner): fullscreen by itself on computers. Browsers only allow it on a click or key press, so: the first one, and
// again when a match starts. The Windows app opens fullscreen on its own (tools/electron/main.js). Esc still pauses (keyboard lock).
const inApp = () => !!window.gdbdDisk;
function goFullscreen() {
  if (MOBILE || inApp() || settings.autoFs === false || document.fullscreenElement || !document.documentElement.requestFullscreen) return;
  try { const p = document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (p && p.then) p.then(() => { try { navigator.keyboard && navigator.keyboard.lock && navigator.keyboard.lock(['Escape']).catch(() => {}); } catch {} }).catch(() => {}); } catch {}
}
addEventListener('pointerup', goFullscreen, { once: true }); addEventListener('keyup', goFullscreen, { once: true });
for (const id of ['btn-bots-start', 'btn-lobby-start', 'lobby-start']) { const b = $(id); if (b) b.addEventListener('click', goFullscreen); }
if (!inApp()) addEventListener('keydown', e => { if (e.key === 'F11' && !MOBILE) { e.preventDefault(); if (document.fullscreenElement) document.exitFullscreen(); else { const w = settings.autoFs; settings.autoFs = true; goFullscreen(); settings.autoFs = w; } } });
$('set-afs').addEventListener('change', e => { settings.autoFs = e.target.checked; saveSettings(); if (settings.autoFs) goFullscreen(); else if (document.fullscreenElement) document.exitFullscreen(); });
$('set-mtimer').addEventListener('change', e => { settings.matchTimer = e.target.checked; saveSettings(); });
function renderThemeRows() { const t = themeOf(settings, profile); $('set-themes').innerHTML = themeCardsHTML(); bindThemeCards($('set-themes')); $('set-vimus-row').classList.toggle('hidden', t === 'none'); $('set-snow-row').classList.toggle('hidden', t !== 'xmas'); $('set-vimus').checked = settings.viMusic !== false; $('set-snow').checked = settings.snow !== false; }
renderThemeRows();
$('set-snow').addEventListener('change', e => { settings.snow = e.target.checked; saveSettings(); applyTheme(); });
$('set-vimus').addEventListener('change', e => { settings.viMusic = e.target.checked; saveSettings(); });
$('set-lb').checked = settings.lb !== false;
$('set-lb').addEventListener('change', e => { settings.lb = e.target.checked; saveSettings(); if (settings.lb) publishMe(profile, myEntry, true); else unpublishMe(profile); });
$('set-bright').addEventListener('input', e => { settings.brightness = +e.target.value; saveSettings(); $('set-bright-v').textContent = Math.round(settings.brightness * 100) + '%'; if (renderer) renderer.toneMappingExposure = 1.35 * settings.brightness; if (session && session.game && session.game.W) session.game.W.base = null; });
$('set-sens').addEventListener('input', e => { settings.sens = +e.target.value; $('set-sens-v').textContent = settings.sens.toFixed(2); saveSettings(); });
$('set-fov').addEventListener('input', e => { settings.fov = +e.target.value; $('set-fov-v').textContent = settings.fov; saveSettings(); });
$('set-vol').addEventListener('input', e => { settings.vol = +e.target.value; sound.setVolume(settings.vol); saveSettings(); });
$('set-music').addEventListener('input', e => { settings.music = +e.target.value; sound.setMusic(settings.music); saveSettings(); });
$('set-invert').addEventListener('change', e => { settings.invert = e.target.checked; saveSettings(); });
$('set-subs').addEventListener('change', e => { settings.subs = e.target.checked; saveSettings(); });
// ---------- keybinds ----------
let rebinding = null;
function renderKeybinds() {
  const el = $('keybinds'); if (!el) return;
  el.innerHTML = ACTIONS.map(a => {
    const k = bound(settings, a.id), changed = settings.keys && settings.keys[a.id] && settings.keys[a.id] !== a.def;
    return `<div class="kb-row"><span>${a.label}</span><button class="kb-key${rebinding === a.id ? ' listening' : ''}${changed ? ' changed' : ''}" data-bind="${a.id}">${rebinding === a.id ? 'Press a key…' : keyName(k)}</button></div>`;
  }).join('');
}
$('keybinds').addEventListener('click', e => { const b = e.target.closest('[data-bind]'); if (!b) return; rebinding = rebinding === b.dataset.bind ? null : b.dataset.bind; renderKeybinds(); });
$('keys-reset').addEventListener('click', () => { settings.keys = {}; rebinding = null; saveSettings(); renderKeybinds(); toast('Keybinds reset to defaults.'); });
// capture the next key press for the action being rebound; a key already in use swaps over
addEventListener('keydown', e => {
  if (!rebinding) return;
  e.preventDefault(); e.stopPropagation();
  if (e.code === 'Escape') { rebinding = null; renderKeybinds(); return; }
  if (RESERVED.has(e.code)) { toast(keyName(e.code) + " can't be bound."); return; }
  const keys = settings.keys = { ...(settings.keys || {}) }, old = bound(settings, rebinding);
  const other = ACTIONS.find(a => a.id !== rebinding && bound(settings, a.id) === e.code);
  if (other) { keys[other.id] = old; toast(`${other.label} moved to ${keyName(old)}.`); }
  keys[rebinding] = e.code;
  for (const a of ACTIONS) if (keys[a.id] === a.def) delete keys[a.id];
  rebinding = null; saveSettings(); renderKeybinds();
}, true);
renderKeybinds();
$('set-net').addEventListener('change', e => { settings.net = e.target.value; saveSettings(); });
// ---------- camera placement (settings and pause menu share these controls) ----------
const CAM_DEF = { side: 1, dist: 1, height: 0, angle: 0 };
const camKey = { side: 'camSide', dist: 'camDist', height: 'camHeight', angle: 'camAngle' };
const camFmt = { dist: v => Math.round(v * 100) + '%', height: v => (v > 0 ? '+' : '') + (+v).toFixed(2) + ' m', angle: v => (v > 0 ? '+' : '') + v + '°' };
function renderCam() {
  for (const el of document.querySelectorAll('[data-cam]')) {
    const k = el.dataset.cam; if (k === 'reset') continue;
    const v = settings[camKey[k]] ?? CAM_DEF[k];
    if (k === 'side') { for (const b of el.children) b.classList.toggle('on', +b.dataset.v === v); } else el.value = v;
  }
  for (const el of document.querySelectorAll('[data-camv]')) { const k = el.dataset.camv; el.textContent = camFmt[k](settings[camKey[k]] ?? CAM_DEF[k]); }
}
window.addEventListener('nb-cam', () => { saveSettings(); renderCam(); });
for (const el of document.querySelectorAll('[data-cam]')) {
  const k = el.dataset.cam;
  if (k === 'reset') el.addEventListener('click', () => { for (const [a, b] of Object.entries(camKey)) settings[b] = CAM_DEF[a]; saveSettings(); renderCam(); });
  else if (k === 'side') el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; settings.camSide = +b.dataset.v; saveSettings(); renderCam(); });
  else el.addEventListener('input', () => { settings[camKey[k]] = +el.value; saveSettings(); renderCam(); });
}
renderCam();
$('pause-sens').addEventListener('input', e => { settings.sens = +e.target.value; saveSettings(); });
$('pause-vol').addEventListener('input', e => { settings.vol = +e.target.value; sound.setVolume(settings.vol); saveSettings(); });

// ---------- store ----------
// ---------- store (full screen, DbD-style) ----------
const RARITY0 = p => p === 0 ? '' : p < 2000 ? 'common' : p < 3500 ? 'rare' : p < 5000 ? 'epic' : 'legendary';
const RARITY = (p, sk) => sk && sk.god ? 'god' : sk && sk.limited ? 'limited' : sk && sk.pass ? 'pass' : RARITY0(p);
let storeTab = 'characters', storeRole = 'survivor', storeChar = null, storePreview = null;
const ownsChapter = id => !!(profile.dlc && profile.dlc[id]);
// ---------- killer power levels (reach in metres, bought with Embers) ----------
profile.levels ||= {};
const myReach = c => powerReach(c); // Granny x DBD: no levelling, everyone plays the standard power
// players who played Granny before her rework keep her original Bat Rush and can switch styles
profile.grannyOg = false; profile.ogChecked = true;
if (false) {
  profile.ogChecked = true;
  if ((profile.played && profile.played.granny) || (profile.killer && profile.killer.char === 'granny' && profile.stats.matches > 0)) { profile.grannyOg = true; profile.grannyStyle = 'og'; }
}
const grannyOgOn = () => !!profile.grannyOg && profile.grannyStyle === 'og';
if (profile.grannyOg && !(profile.perksOwned || {}).extreme) { (profile.perksOwned ||= {}).extreme = true; }
const killerExtras = c => ({ lv: POWER_LV[c] ? myReach(c) : undefined, og: c === 'granny' && grannyOgOn() });
function powerRowHTML(c) {
  const L = POWER_LV[c], cur = myReach(c), full = cur >= L.max, og = c === 'granny' && grannyOgOn();
  const style = c === 'granny' && profile.grannyOg ? `<div class="seg lv-style"><button data-gstyle="new" class="${!og ? 'on' : ''}">Current</button><button data-gstyle="og" class="${og ? 'on' : ''}">Original</button></div>` : '';
  return `<div class="lo2-row lv-row"><span class="lo2-lbl">${esc(L.power)}</span><div class="lv-box">${og ? `<div class="lv-info"><b>No limit</b></div>` : `<div class="lv-info"><b>${cur}m</b><span>of ${L.max}m</span></div><div class="lv-bar"><i style="width:${(cur - L.base) / (L.max - L.base) * 100}%"></i></div>${full ? '<span class="of-p own">Max level</span>' : `<button class="btn primary" data-lvup="${c}">+${L.step}m · ${price(L.cost)}</button>`}`}${style}</div></div>`;
}
const LIMITED = c => SURVIVORS[c] && SURVIVORS[c].limited;
const ownsChar = c => (!LIMITED(c) || !!profile.owned['char:' + c]) && (!CHAPTER_OF[c] || ownsChapter(CHAPTER_OF[c]));
// a limited character leaves the Store for good when the sale ends (owners keep them)
const onSale = c => LIMITED(c) && Date.now() < LIMITED(c).until;
const shownChar = c => playable(c);
const leftTxt = c => { const ms = LIMITED(c).until - Date.now(), h = Math.max(0, Math.floor(ms / 36e5)); return h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h left` : `${h}h ${Math.max(0, Math.floor(ms / 6e4) % 60)}m left`; };
// players who already played a match as Spider-Man keep him
if (!profile.owned['char:spiderman'] && ((profile.played && profile.played.spiderman) || (profile.survivor && profile.survivor.char === 'spiderman' && profile.stats.matches > 0))) { profile.owned['char:spiderman'] = true; }
const charName = c => (KILLERS[c] || SURVIVORS[c]).name;
const ownsSkin = (c, sk) => sk.price === 0 || !!profile.owned[c + ':' + sk.id];
const price = n => `${icon('ember')}${Math.round(n).toLocaleString()}`;
function spend(n, what) {
  if (profile.stats.embers < n) { toast('Not enough Embers. Play matches or claim the gifts in your Inbox.'); sound.play('click'); return false; }
  profile.stats.embers -= n; saveProfile(); sound.play('reward'); toast(`Unlocked ${what}!`); renderShowcase();
  return true;
}
function openStore(tab, char) {
  if (tab) storeTab = tab;
  if (char) { storeChar = char; storeRole = KILLERS[char] ? 'killer' : 'survivor'; storePreview = null; }
  closePanel();
  $('store').classList.remove('hidden'); $('menu').classList.add('store-open');
  if (menu) { menu.setShift(0); menu.soft = 0; }
  renderStore();
}
function closeStore() {
  $('store').classList.add('hidden'); $('menu').classList.remove('store-open');
  if (menu) { menu.setSurvivor(profile.survivor.char, skinId(profile.survivor.char)); menu.setKiller(profile.killer.char, skinId(profile.killer.char)); menu.setMode(menuMode); menu.showFor = null; }
  for (const b of $('mainnav').children) b.classList.remove('on');
  renderShowcase();
}
$('st-close').onclick = () => { sound.play('click'); closeStore(); };
$('st-tabs').querySelectorAll('button').forEach(b => b.onclick = () => { storeTab = b.dataset.t; sound.play('click'); renderStore(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !session && !$('store').classList.contains('hidden')) closeStore(); });

function appHTML() { return ''; }
function renderStore() {
  for (const b of $('st-tabs').children) b.classList.toggle('on', b.dataset.t === storeTab);
  $('st-wallet').innerHTML = price(profile.stats.embers);
  $('store').classList.toggle('wide', storeTab !== 'characters');
  const body = $('st-body');
  if (storeTab === 'chapters') body.innerHTML = chaptersHTML();
  else if (storeTab === 'collections') body.innerHTML = collectionsHTML();
  else if (storeTab === 'sidekicks') body.innerHTML = sidekicksHTML();
  else if (storeTab === 'addons') body.innerHTML = addonsHTML();
  else if (storeTab === 'codes') body.innerHTML = codesHTML();
  else if (storeTab === 'app') body.innerHTML = appHTML();
  else body.innerHTML = charactersHTML();
  bindStore(body);
  if (menu && storeTab === 'sidekicks') { menu.setShowcase(profile.killer.char, skinId(profile.killer.char), 0.3, ''); menu.setMode('show'); menu.showFor = null; }
  else if (menu) { if (storeTab === 'characters') { if (!menu.showRig || menu.showFor !== storeChar + ':' + (storePreview || skinId(storeChar))) { menu.showFor = storeChar + ':' + (storePreview || skinId(storeChar)); previewSkin(storePreview || skinId(storeChar)); } else menu.setMode('show'); } else menu.setMode(menuMode); }
}
function chaptersHTML() { return ''; }
function charactersHTML() {
  const chars = (storeRole === 'killer' ? Object.keys(KILLERS) : Object.keys(SURVIVORS)).filter(shownChar);
  if (!storeChar || !chars.includes(storeChar)) storeChar = profile[storeRole].char;
  const list = (SKINS[storeChar] || []).filter(sk => !sk.secret || ownsSkin(storeChar, sk)); // secret outfits only show once unlocked
  const sel = list.find(x => x.id === (storePreview || skinId(storeChar))) || list[0];
  const grid = chars.map(c => `<button class="cs-por ${c === storeChar ? 'on' : ''}" data-c="${c}"><img alt="" src="${art('portrait', c, skinId(c), 224, 224)}">${ownsChar(c) ? '' : `<i class="lock">${LIMITED(c) ? 'LIMITED' : 'DLC'}</i>`}<span>${esc(charName(c).replace(/^The /, ''))}</span></button>`).join('');
  const outfits = list.map(sk => {
    const own = ownsSkin(storeChar, sk), eq = skinId(storeChar) === sk.id, r = RARITY(sk.price, sk) || 'base';
    const tag = eq ? '<span class="of-p eq">Equipped</span>' : own ? '<span class="of-p own">Owned</span>' : sk.pass ? '<span class="of-p">Season Pass</span>' : `<span class="of-p">${price(sk.price)}</span>`;
    return `<div class="of ${r} ${sel && sel.id === sk.id ? 'on' : ''}" data-s="${sk.id}"><img alt="" src="${art('portrait', storeChar, sk.id, 180, 180)}"><span class="of-n">${esc(sk.name)}</span>${sk.god ? '<span class="of-god">GOD TIER</span>' : ''}${tag}</div>`;
  }).join('');
  let detail = '';
  if (sel) {
    const own = ownsSkin(storeChar, sel), eq = skinId(storeChar) === sel.id, r = RARITY(sel.price, sel) || 'base';
    const locked = !ownsChar(storeChar);
    const act = locked && LIMITED(storeChar) ? `<span class="ch-price">${price(LIMITED(storeChar).price)}</span><button class="btn primary" data-buychar="${storeChar}">Unlock ${esc(charName(storeChar))}</button><span class="lim-left">Limited · ${leftTxt(storeChar)}, then gone forever</span>`
      : locked ? `<button class="btn primary" data-tab="chapters">Get the ${esc(CHAPTERS.find(c => c.killer === storeChar).name)} chapter</button>`
      : eq ? '<span class="of-p eq" style="font-size:16px">Equipped</span>' : own ? `<button class="btn primary" data-eq="${sel.id}">Equip</button>`
      : sel.pass ? '<span class="of-p">Unlocked through the premium Season Pass (Progress)</span>'
      : `<span class="ch-price">${price(sel.price)}</span><button class="btn primary" data-buy="${sel.id}">Buy</button>`;
    detail = `<div class="cs-detail ${r}"><div class="rk">${r === 'base' ? 'Default outfit' : r === 'limited' ? 'Limited edition' : r === 'god' ? 'God tier · changes how you play' : r === 'pass' ? 'Season Pass' : r}</div><h3>${esc(sel.name)}</h3><p>${esc(charName(storeChar))}${sel.desc ? ` · ${esc(sel.desc)}` : ''}</p><div class="row">${act}</div></div>`;
  }
  return `<div class="cs-wrap"><div class="cs-roles"><button data-role="survivor" class="${storeRole === 'survivor' ? 'on' : ''}">Survivors</button><button data-role="killer" class="${storeRole === 'killer' ? 'on' : ''}">Killers</button></div>
    <div class="cs-grid">${grid}</div>
    <div class="cs-sub"><b>${esc(charName(storeChar))}</b><span>Outfits</span></div>
    <div class="cs-outfits">${outfits}</div></div>${detail}`;
}
const bundleOf = c => { const items = (SKINS[c] || []).filter(sk => sk.price > 0 && !sk.secret); const left = items.filter(sk => !ownsSkin(c, sk)); const full = left.reduce((a, sk) => a + sk.price, 0); return { items, left, full, price: Math.round(full * 0.75 / 50) * 50 }; };
function collectionsHTML() {
  const cards = [...Object.keys(KILLERS), ...Object.keys(SURVIVORS)].filter(shownChar).map(c => {
    const b = bundleOf(c), done = !b.left.length, locked = !ownsChar(c);
    const buy = done ? '<span class="of-p own" style="font-size:15px">Complete</span>' : locked ? (LIMITED(c) ? `<button class="btn" data-goto="${c}">Unlock ${esc(charName(c))} first</button>` : '<button class="btn" data-tab="chapters">Requires the chapter</button>')
      : `<span><span class="st-strike">${Math.round(b.full).toLocaleString()}</span> <span class="ch-price">${price(b.price)}</span></span><span class="co-save">-25%</span><button class="btn primary" data-bundle="${c}">Buy Collection</button>`;
    return `<div class="co-card"><div class="ch-img" style="background-image:url(${art('banner', c, b.items.length ? b.items[b.items.length - 1].id : 'default', 760, 333)})"><div class="co-t"><small>${KILLERS[c] ? 'Killer' : 'Survivor'} collection</small>${esc(charName(c))}</div></div>
      <div class="co-body"><div class="co-items">${b.items.map(sk => `<span class="${ownsSkin(c, sk) ? 'own' : ''}">${esc(sk.name)}</span>`).join('')}</div><div class="co-buy">${buy}</div></div></div>`;
  }).join('');
  return `<div class="ch-row-title">Outfit collections · every outfit for one character at 25% off</div><div class="co-grid">${cards}</div>`;
}
// ---------- item add-ons (1.4.3) ----------
function addonsHTML() {
  const card = ([k, A]) => { const own = !!profile.addons[k], on = cleanAddons(profile.survivor.addons).includes(k);
    return `<div class="ad-card ${RAR[A.rarity]}"><div class="ad-ic">${icon(A.item === 'taser' ? 'taser' : 'flashlight')}</div><div class="ad-b"><small>${esc(A.rarity)} · ${A.item === 'taser' ? 'Taser' : 'Flashlight'} add-on</small><b>${esc(A.name)}</b><p>${esc(A.desc)}</p>${A.credit ? '<em class="ad-credit">Idea by Ommm &amp; WolfSpider</em>' : ''}</div>
      <div class="ad-buy">${own ? `<button class="btn ${on ? '' : 'primary'}" data-adeq="${k}">${on ? 'Unequip' : 'Equip'}</button>` : `<span class="ch-price">${price(A.price)}</span><button class="btn primary" data-adbuy="${k}">Buy</button>`}</div></div>`; };
  const T = ITEMS.teddy, tOwn = ownsTeddy();
  const teddy = teddyOut() ? `<div class="ad-card teddy-card veryrare"><span class="teddy-art big"></span><div class="ad-b"><small>Season 2 item · ${esc(SEASON.name)}</small><b>Teddy</b><p>${esc(T.desc)}</p><em class="hint">Yours until the end of this season.</em></div>
      <div class="ad-buy">${tOwn ? `<button class="btn ${myItem() === 'teddy' ? '' : 'primary'}" data-teddyeq>${myItem() === 'teddy' ? 'Carrying it' : 'Carry it'}</button>` : `<span class="ch-price">${price(T.price)}</span><button class="btn primary" data-teddybuy>Buy</button>`}</div></div>` : '';
  const G = ITEMS.gtaps, gOwn = ownsPS();
  const ps = (!viOpen() ? '' : viPassHTML() + `<div class="ad-card gtaps-card legendary"><span class="gtaps-art big"></span><div class="ad-b"><small>Vice Nights · survivor item</small><b>${esc(G.name)}</b><p>${esc(G.desc)}</p><em class="hint">Yours until the event ends (30 November). Carry it from the survivor Loadout (Item). Also in the GTA VI Pass.</em></div>
      <div class="ad-buy">${gOwn ? `<button class="btn ${myItem() === 'gtaps' ? '' : 'primary'}" data-pseq>${myItem() === 'gtaps' ? 'Carrying it' : 'Carry it'}</button>` : `<span class="ch-price">${price(G.price)}</span><button class="btn primary" data-psbuy>Buy</button>`}</div></div>`);
  const cg = `<div class="ad-card cg-card legendary"><span class="cg-art big">${icon('card') || ''}</span><div class="ad-b"><small>Game mode · bot matches</small><b>Custom Game</b><p>Your own rules: any number of killers against any number of survivors (up to ${CUSTOM_MAX.k} killers, ${CUSTOM_MAX.s} survivors, ${CUSTOM_MAX.total} in all), the bot killers' and bot teammates' perks and add-ons, and which items the chests may hold.</p></div>
      <div class="ad-buy">${ownsCustom() ? `<button class="btn primary" data-cgplay>Play it</button>` : `<span class="ch-price">${price(CUSTOM_PRICE)}</span><button class="btn primary" data-cgbuy>Buy</button>`}</div></div>`;
  const themes = `<div class="ch-row-title">Themes · equip one at a time; every theme you own stays yours</div><div class="st-themes">${themeCardsHTML()}</div>`;
  return `${themes}${cg}${ps}${teddy}<div class="ch-row-title">Add-ons · Dead by Daylight style, for your flashlight (and a taser found in a chest). Two slots in the survivor Loadout. <span class="hint">Add-ons idea by Ommm &amp; WolfSpider.</span></div>
    <div class="ad-grid">${Object.entries(ADDONS).map(card).join('')}</div>`;
}
// ---------- codes (1.3.2, back in 1.4.4 with its own main-menu button): secret codes, gift codes, backup codes ----------
let giftChar = 'granny', giftSkin = '', codeMsg = null, codeTyped = ''; // kept across store redraws
const giftable = c => (SKINS[c] || []).filter(sk => sk.price > 0 && !sk.secret);
function codesHTML() {
  const chars = GIFT_CHARS.filter(c => playable(c) && giftable(c).length);
  if (!chars.includes(giftChar)) giftChar = chars[0];
  const skins = giftable(giftChar); if (!skins.some(k => k.id === giftSkin)) giftSkin = skins[0] ? skins[0].id : '';
  const sk = skins.find(k => k.id === giftSkin);
  const mine = (profile.gifts || []).slice().reverse(); // (all of them, newest first: nothing drops off the list)
  return `<div class="cd-wrap">
    <div class="cd-card cd-hero"><h3>Redeem a code</h3><p>Type or paste your code here and press Redeem.</p>
      <div class="cd-row"><input id="cd-in" maxlength="4000" placeholder="XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false" value="${esc(codeTyped)}"><button class="btn primary" id="cd-go">Redeem</button></div><p class="cd-msg ${codeMsg ? (codeMsg.ok ? 'ok' : 'bad') : ''}" id="cd-msg">${codeMsg ? esc(codeMsg.t) : ''}</p></div>
    <div class="cd-card"><h3>Gift an outfit</h3><p>Buy an outfit for someone else: you get a code to send them, and whoever types it in gets the outfit.</p>
      <div class="cd-row"><select id="cd-char">${chars.map(c => `<option value="${c}" ${c === giftChar ? 'selected' : ''}>${esc(charName(c))}</option>`).join('')}</select>
      <select id="cd-skin">${skins.map(k => `<option value="${k.id}" ${k.id === giftSkin ? 'selected' : ''}>${esc(k.name)}</option>`).join('')}</select></div>
      ${sk ? `<div class="cd-gift"><img alt="" src="${art('portrait', giftChar, sk.id, 160, 160)}"><div><b>${esc(sk.name)}</b><small>${esc(charName(giftChar))}</small><div class="cd-buy"><span class="ch-price">${price(sk.price)}</span><button class="btn primary" id="cd-buy">Buy as a gift</button></div></div></div>` : ''}
      ${mine.length ? `<div class="cd-list"><small>Your gift codes</small>${mine.map(g => `<div class="cd-code"><code>${esc(g.code)}</code><span>${esc(g.name)} · ${esc(charName(g.char))}</span><button class="btn" data-copy="${esc(g.code)}">Copy</button></div>`).join('')}</div>` : ''}</div>
  </div>`;
}
function copyText(t) {
  const done = () => toast('Copied ' + t);
  try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(t).then(done, () => fallback()); return; } } catch {}
  fallback();
  function fallback() { const a = document.createElement('textarea'); a.value = t; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch { toast(t); } a.remove(); }
}
function redeem(input) {
  // a backup code (GDBD1:...) pasted here: restore the save it holds, after asking
  if (/^\s*GDBD1:/i.test(input || '')) {
    const o = readBackup(input);
    if (!o) { toast("That isn't a Granny x DBD backup code."); return; }
    if (!confirm(`Restore this backup? (${(o.p.stats.embers | 0).toLocaleString()} Embers, ${o.p.stats.matches | 0} matches.) It replaces the progress on this device.`)) return;
    for (const k of Object.keys(profile)) delete profile[k];
    Object.assign(profile, o.p); if (o.n) { settings.name = String(o.n).slice(0, 16); saveSettings(); }
    saveProfile(); toast('Backup restored.'); setTimeout(() => location.reload(), 600); return;
  }
  const msg = $('cd-msg'), c = readCode(input);
  const say = (t, ok) => { codeMsg = { t, ok }; if (ok) codeTyped = ''; if (msg) { msg.textContent = t; msg.className = 'cd-msg ' + (ok ? 'ok' : 'bad'); } };
  if (!c) { say("That code doesn't work. Check it and try again."); sound.play('click'); return; }
  profile.redeemed ||= {};
  if (profile.redeemed[c.id]) { say('This code was already used on this device.'); return; }
  if (c.kind === 'embers') { // (1.6.0: a developer code worth Embers)
    profile.stats.embers = (profile.stats.embers || 0) + c.amount; profile.redeemed[c.id] = true; saveProfile(); sound.play('reward');
    say(`+${c.amount.toLocaleString()} Embers!`, true); toast(`+${c.amount.toLocaleString()} Embers`); try { renderShowcase(); } catch {} try { renderStore(); } catch {}
    return;
  }
  if (c.kind === 'secret') {
    if (profile.owned['granny:freddy']) { say('You already have the Freddy Fazbear outfit.'); return; }
    profile.owned['granny:freddy'] = true;
    profile.redeemed[c.id] = true; saveProfile(); sound.play('reward');
    say('Legendary outfit unlocked: Freddy Fazbear for Granny! Find it in Characters > Killers > Granny.', true);
    toast('Secret outfit unlocked: Freddy Fazbear');
    loadFreddy();
    return;
  }
  if (profile.owned[c.char + ':' + c.skin]) { say(`You already own ${c.name} for ${charName(c.char)}. Pass the code on to someone else!`); return; }
  profile.owned[c.char + ':' + c.skin] = true; profile.redeemed[c.id] = true; saveProfile(); sound.play('reward');
  say(`Gift unlocked: ${c.name} for ${charName(c.char)}!`, true); toast('Gift unlocked: ' + c.name);
}
function bindCodes(body) {
  const inp = body.querySelector('#cd-in'); if (!inp) return;
  inp.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') redeem(inp.value); };
  inp.oninput = () => { codeTyped = inp.value; };
  body.querySelector('#cd-go').onclick = () => redeem(inp.value);
  const cs = body.querySelector('#cd-char'); if (cs) cs.onchange = () => { giftChar = cs.value; giftSkin = ''; renderStore(); };
  const ss = body.querySelector('#cd-skin'); if (ss) ss.onchange = () => { giftSkin = ss.value; renderStore(); };
  const buy = body.querySelector('#cd-buy'); if (buy) buy.onclick = () => {
    const sk = giftable(giftChar).find(k => k.id === giftSkin); if (!sk) return;
    const code = makeGift(giftChar, sk.id); if (!code) return;
    if (!spend(sk.price, sk.name + ' (gift)')) return;
    (profile.gifts ||= []).push({ code, char: giftChar, skin: sk.id, name: sk.name, at: Date.now() }); saveProfile();
    renderStore(); copyText(code);
  };
  body.querySelectorAll('[data-copy]').forEach(b => b.onclick = () => copyText(b.dataset.copy));
}
// ---------- sidekicks ----------
let storePet = 'ted', storePetRole = 'survivor';
function sidekicksHTML() {
  const D = SIDEKICKS.child, own = !!profile.pets.child, on = kidOf() === 'child';
  const act = !own ? `<span class="ch-price">${price(D.price)}</span><button class="btn primary" data-kidbuy>Buy</button>` : `<button class="btn ${on ? '' : 'primary'}" data-kidtoggle>${on ? 'Unequip' : 'Equip'}</button>${on ? '<span class="of-p eq">Equipped</span>' : ''}`;
  const C = SIDEKICKS.crow, cown = !!profile.pets.crow, con = crowOf() === 'crow';
  const cact = !cown ? `<span class="ch-price">${price(C.price)}</span><button class="btn primary" data-crowbuy>Buy</button>` : `<button class="btn ${con ? '' : 'primary'}" data-crowtoggle>${con ? 'Unequip' : 'Equip'}</button>${con ? '<span class="of-p eq">Equipped</span>' : ''}`;
  return `<div class="ch-row-title">Sidekicks · companions</div>
    <div class="kid-card"><div class="kid-img child-art"></div>
      <div class="kid-body"><small>Killer sidekick</small><h3>${esc(D.name)}</h3><p>${esc(D.desc)}</p><p class="hint">It can't be hurt and never blocks anyone. When it falls behind (a wall, the stairs, a Haunt or a Creep) it catches up out of sight. Equip it in the killer Loadout.</p><div class="row">${act}</div></div></div>`
    + `<div class="kid-card"><div class="kid-img crow-art"></div>
      <div class="kid-body"><small>Survivor sidekick · new</small><h3>${esc(C.name)}</h3><p>${esc(C.desc)}</p><p class="hint">It can't be hurt and the killer can't scare it off. It stays on your shoulder while you're down, hooked or hiding. Equip it in the survivor Loadout.</p><div class="row">${cact}</div></div></div>`;
}

function bindStore(body) {
  bindCodes(body);
  body.querySelectorAll('[data-cgbuy]').forEach(b => b.onclick = buyCustom);
  body.querySelectorAll('[data-cgplay]').forEach(b => b.onclick = () => { closeStore(); navActions['play-survivor'](); botsCfg.gm = 'custom'; $('bots-gm').value = 'custom'; $('bots-gm').dispatchEvent(new Event('change')); });
  body.querySelectorAll('[data-teddybuy]').forEach(b => b.onclick = () => { if (ownsTeddy() || !spend(ITEMS.teddy.price, 'Teddy (' + SEASON.name + ')')) return; profile.teddy = SEASON.id; profile.survivor.item = 'teddy'; saveProfile(); sound.play('reward'); toast('The Teddy is yours for the rest of ' + SEASON.name + '. Hold it up with RMB.'); renderStore(); });
  bindViPass(body); bindThemeCards(body);
  body.querySelectorAll('[data-psbuy]').forEach(b => b.onclick = () => { if (ownsPS() || !spend(ITEMS.gtaps.price, ITEMS.gtaps.name)) return; profile.gtaps = true; profile.survivor.item = 'gtaps'; saveProfile(); sound.play('reward'); toast('GTA VI (PlayStation) is yours. Throw it at the killer with RMB.'); renderStore(); });
  body.querySelectorAll('[data-pseq]').forEach(b => b.onclick = () => { profile.survivor.item = myItem() === 'gtaps' ? 'flashlight' : 'gtaps'; saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-teddyeq]').forEach(b => b.onclick = () => { profile.survivor.item = myItem() === 'teddy' ? 'flashlight' : 'teddy'; saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-adbuy]').forEach(b => b.onclick = () => { const k = b.dataset.adbuy, A = ADDONS[k]; if (profile.addons[k] || !spend(A.price, A.name)) return; profile.addons[k] = true; const L = profile.survivor.addons = cleanAddons(profile.survivor.addons); if (L.length < ADDON_SLOTS) L.push(k); saveProfile(); sound.play('reward'); renderStore(); });
  body.querySelectorAll('[data-adeq]').forEach(b => b.onclick = () => { const k = b.dataset.adeq, L = profile.survivor.addons = cleanAddons(profile.survivor.addons); const i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else { if (L.length >= ADDON_SLOTS) L.shift(); L.push(k); } saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-kidbuy]').forEach(b => b.onclick = () => { if (profile.pets.child || !spend(SIDEKICKS.child.price, SIDEKICKS.child.name)) return; profile.pets.child = true; profile.killer.pet = 'child'; saveProfile(); sound.play('reward'); renderStore(); });
  body.querySelectorAll('[data-crowbuy]').forEach(b => b.onclick = () => { if (profile.pets.crow || !spend(SIDEKICKS.crow.price, SIDEKICKS.crow.name)) return; profile.pets.crow = true; profile.survivor.pet = 'crow'; saveProfile(); sound.play('reward'); renderStore(); });
  body.querySelectorAll('[data-crowtoggle]').forEach(b => b.onclick = () => { profile.survivor.pet = crowOf() ? '' : 'crow'; saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-kidtoggle]').forEach(b => b.onclick = () => { profile.killer.pet = kidOf() ? '' : 'child'; saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-pet]').forEach(el => el.onclick = e => { if (e.target.closest('button')) return; storePet = el.dataset.pet; sound.play('hover'); renderStore(); });
  body.querySelectorAll('[data-petbuy]').forEach(b => b.onclick = () => { const id = b.dataset.petbuy; if (profile.pets[id] || !spend(SIDEKICKS[id].price, SIDEKICKS[id].name)) return; profile.pets[id] = true; profile.survivor.pet ||= id; saveProfile(); storePet = id; renderStore(); });
  body.querySelectorAll('[data-petequip]').forEach(b => b.onclick = () => { const id = b.dataset.petequip, r = b.dataset.petrole; profile[r].pet = profile[r].pet === id ? '' : id; storePet = id; storePetRole = r; saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-chapter]').forEach(b => b.onclick = () => {
    const c = CHAPTERS.find(x => x.id === b.dataset.chapter);
    if (ownsChapter(c.id) || !spend(c.price, c.name)) return;
    (profile.dlc ||= {})[c.id] = true; saveProfile(); renderStore();
  });
  body.querySelectorAll('[data-goto]').forEach(b => b.onclick = () => { sound.play('click'); openStore('characters', b.dataset.goto); previewSkin(skinId(storeChar)); });
  body.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { sound.play('click'); storeTab = b.dataset.tab; renderStore(); });
  body.querySelectorAll('[data-play]').forEach(b => b.onclick = () => { const k = b.dataset.play; profile.killer.char = k; saveProfile(); closeStore(); navActions['play-killer'](); });
  body.querySelectorAll('[data-role]').forEach(b => b.onclick = () => { storeRole = b.dataset.role; storeChar = null; storePreview = null; sound.play('click'); setScene(storeRole); renderStore(); previewSkin(skinId(profile[storeRole].char)); });
  body.querySelectorAll('.cs-por').forEach(b => b.onclick = () => { storeChar = b.dataset.c; storePreview = null; sound.play('click'); previewSkin(skinId(storeChar)); renderStore(); });
  body.querySelectorAll('.of').forEach(el => el.onclick = () => { storePreview = el.dataset.s; sound.play('hover'); previewSkin(storePreview); renderStore(); });
  body.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
    const sk = SKINS[storeChar].find(x => x.id === b.dataset.buy);
    if (!spend(sk.price, sk.name)) return;
    profile.owned[storeChar + ':' + sk.id] = true; profile.skins[storeChar] = sk.id; saveProfile(); renderStore();
  });
  body.querySelectorAll('[data-buychar]').forEach(b => b.onclick = () => {
    const c = b.dataset.buychar, L = LIMITED(c); if (!L || ownsChar(c)) return;
    if (!onSale(c)) { toast(charName(c) + ' has left the Store.'); renderStore(); return; }
    if (!spend(L.price, charName(c))) return;
    profile.owned['char:' + c] = true; profile.survivor.char = c; saveProfile(); sound.play('reward'); toast(charName(c) + ' unlocked!'); renderStore();
  });
  body.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => { profile.skins[storeChar] = b.dataset.eq; saveProfile(); sound.play('click'); renderStore(); });
  body.querySelectorAll('[data-bundle]').forEach(b => b.onclick = () => {
    const c = b.dataset.bundle, bd = bundleOf(c);
    if (!spend(bd.price, charName(c) + ' Collection')) return;
    for (const sk of bd.left) profile.owned[c + ':' + sk.id] = true;
    saveProfile(); renderStore();
  });
}
// the Store shows the character standing on its own in the showroom clearing
function previewSkin(id) {
  if (!menu || !storeChar) return;
  menu.setShowcase(storeChar, id);
  menu.setMode('show');
}
onForemanReady(() => { forgetArt('foreman'); if (!$('store').classList.contains('hidden')) renderStore(); });

// ---------- inbox ----------
const unreadCount = () => INBOX.filter(m => !profile.readInbox[m.id] || (m.gift && !profile.claimed[m.id])).length;
function renderInboxBadge() {
  const n = unreadCount();
  $('inbox-badge').textContent = n; $('inbox-badge').classList.toggle('hidden', n === 0);
}
function renderInbox() {
  $('inbox-list').innerHTML = INBOX.map(m => {
    const unread = !profile.readInbox[m.id];
    const gift = m.gift ? (profile.claimed[m.id]
      ? `<div class="gift claimed">${icon('check')}${esc(m.gift.label)} · claimed</div>`
      : `<div class="gift">${icon('gift')}${esc(m.gift.label)}<button class="btn primary" data-claim="${m.id}">Claim</button></div>`) : '';
    return `<div class="msg ${unread ? 'unread' : ''}">${m.banner ? `<div class="msg-banner ${m.banner === true ? 'offal' : m.banner}-art" data-announce="${m.banner === true ? 'offal' : m.banner}"></div>` : ''}<div class="mtag">${esc(m.tag)} · v${esc(m.version)} · ${esc(m.date)}</div><h3>${esc(m.title)}</h3><ul>${m.body.map(b => `<li>${esc(b)}</li>`).join('')}</ul>${gift}</div>`;
  }).join('');
  $('inbox-list').querySelectorAll('[data-announce]').forEach(b => b.onclick = () => showAnnounce(b.dataset.announce));
  $('inbox-list').querySelectorAll('[data-claim]').forEach(b => b.onclick = () => {
    const m = INBOX.find(x => x.id === b.dataset.claim);
    if (!m || profile.claimed[m.id]) return;
    profile.claimed[m.id] = true; profile.stats.embers += m.gift.embers; saveProfile();
    sound.play('reward'); toast(`+${m.gift.embers.toLocaleString()} Embers`);
    renderInbox(); renderShowcase();
  });
  for (const m of INBOX) profile.readInbox[m.id] = true;
  saveProfile(); renderInboxBadge();
}
$('inbox-btn').querySelector('.ib-ico').innerHTML = icon('mail');
$('inbox-btn').addEventListener('click', () => { sound.init(); sound.play('click'); for (const x of $('mainnav').children) x.classList.remove('on'); openPanel('p-inbox', 'Inbox'); });
renderInboxBadge();
// showroom turntable: an invisible pad over the showcased character
{
  const pad = $('show-drag'); let drag = null;
  document.body.appendChild(pad); // above the Store overlay
  pad.addEventListener('pointerdown', e => { drag = e.clientX; pad.setPointerCapture(e.pointerId); pad.classList.add('dragging'); });
  pad.addEventListener('pointermove', e => { if (drag == null || !menu) return; menu.spinShow((e.clientX - drag) * 0.012); drag = e.clientX; });
  const end = () => { drag = null; pad.classList.remove('dragging'); };
  pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
  pad.addEventListener('wheel', e => { e.preventDefault(); if (menu) menu.zoomShow(e.deltaY > 0 ? 1.08 : 1 / 1.08); }, { passive: false });
  setInterval(() => {
    const on = !!menu && menu.mode === 'show' && !session && (!$('store').classList.contains('hidden') || openSection === 'p-loadout');
    pad.classList.toggle('hidden', !on);
    pad.classList.toggle('lo', openSection === 'p-loadout');
  }, 200);
}
// "Last updated": the build stamps its time into the page; the dev server reports its newest file
let builtAt = typeof window !== 'undefined' && window.__NB_BUILT__ ? +window.__NB_BUILT__ : 0;
function renderUpdated() {
  if (!builtAt) return;
  const s = Math.max(0, (Date.now() - builtAt) / 1000), m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  const ago = d >= 1 ? `${d}d ${h % 24}h` : h >= 1 ? `${h}h ${m % 60}m` : m >= 1 ? `${m}m` : 'just now';
  $('last-updated').innerHTML = `<span>v${esc(VERSION)}</span> · Last updated <b>${ago}${ago === 'just now' ? '' : ' ago'}</b>`;
  $('last-updated').title = new Date(builtAt).toLocaleString();
}
if (!builtAt && location.protocol !== 'file:') fetch('__built').then(r => r.ok ? r.text() : '').then(t => { builtAt = +t || 0; renderUpdated(); }).catch(() => {});
renderUpdated(); setInterval(renderUpdated, 30000);
if (profile.lastVersion !== VERSION) {
  profile.lastVersion = VERSION; saveProfile();
  const news = () => titleUp() ? setTimeout(news, 1200) : toast('New in v' + VERSION + ': ' + INBOX[0].title + '. Check your Inbox!', 6000); setTimeout(news, 2500);
}
// 1.8.0: the Christmas Cup is announced every time the game starts while it runs (the results once, after it ends);
// not over a lobby someone is joining from an invite link, or the weekly awards
function announceCup(n = 0) {
  if (titleUp() || session || lobby || !$('announce').classList.contains('hidden') || loadingUp() || document.getElementById('boot-loading')?.offsetParent) { if (n < 20) setTimeout(() => announceCup(n + 1), 1500); return; }
  cupAnnounce(profile, saveProfile, cupCtx);
}
setTimeout(announceCup, 1200);

// ---------- bot match ----------
const botsCfg = { role: 'survivor', team: 3, surv: 4, killer: 'granny', killer2: 'random', diff: 'normal', sdiff: 'normal', map: 'granny', gm: 'classic' };
// game mode pickers (bot match and lobby)
const gmOptions = lob => Object.entries(MODES).filter(([id, m]) => modeOpen(id) && !(lob && m.botsOnly)).map(([id, m]) => `<option value="${id}">${m.event ? '★ ' : ''}${m.name} (${m.short})</option>`).join('');
$('bots-gm').innerHTML = gmOptions(); $('lobby-gm').innerHTML = gmOptions(true);
const gmDesc = gm => (MODES[gm] || MODES.classic).desc;
$('bots-gm-desc').textContent = gmDesc('classic');
$('bots-gm').addEventListener('change', e => { botsCfg.gm = e.target.value; $('bots-gm-desc').textContent = gmDesc(botsCfg.gm); renderBotsPanel(); });
seg('bots-role', v => { botsCfg.role = v; setScene(v); $('panel-title').textContent = v === 'killer' ? 'Play as Killer' : 'Play as Survivor'; renderBotsPanel(); });
seg('bots-team', v => { botsCfg.team = +v; });
seg('bots-surv', v => { botsCfg.surv = +v; });
seg('bots-diff', v => { botsCfg.diff = v; });
seg('bots-sdiff', v => { botsCfg.sdiff = v; }); // (1.6.0: survivor bots have their own difficulty)
$('bots-map').addEventListener('change', e => { botsCfg.map = e.target.value; });
// (killers who aren't out yet, like Slendrina's Father before Season 2, aren't on the lists)
for (const id of ['bots-killer', 'bots-killer2']) for (const o of [...$(id).options]) if (KILLERS[o.value] && !PLAY_K.includes(o.value)) o.remove();
$('bots-killer').addEventListener('change', e => { botsCfg.killer = e.target.value; });
$('bots-killer2').addEventListener('change', e => { botsCfg.killer2 = e.target.value; });
// ---------- 1.7.0: Custom Game (bought once in the Store, bot matches) ----------
const ownsCustom = () => !!profile.customGame;
function customCfg() {
  const C = profile.customCfg ||= {};
  const d = { k: 1, s: 4, kPerks: 'random', kPick: [], sPerks: 'random', sPick: [], sAddons: 'random', aPick: [], sItem: 'random', ban: [], kSame: false };
  for (const key in d) if (C[key] === undefined) C[key] = Array.isArray(d[key]) ? d[key].slice() : d[key];
  C.k = Math.max(1, Math.min(CUSTOM_MAX.k, C.k | 0)); C.s = Math.max(1, Math.min(CUSTOM_MAX.s, C.s | 0));
  while (C.k + C.s > CUSTOM_MAX.total) { if (C.s > 1) C.s--; else C.k--; }
  return C;
}
function renderCustom() {
  const box = $('bots-custom'), on = botsCfg.gm === 'custom';
  box.classList.toggle('hidden', !on); if (!on) return;
  if (!ownsCustom()) {
    box.innerHTML = `<div class="cg-buy"><div><b>Custom Game</b><span>Set every rule yourself: up to ${CUSTOM_MAX.k} killers or ${CUSTOM_MAX.s} survivors (${CUSTOM_MAX.total} in all), the bots' perks and add-ons, and which items the chests may hold. Yours for good.</span></div><span class="ch-price">${price(CUSTOM_PRICE)}</span><button class="btn primary" data-cgbuy>Buy</button></div>`;
    box.querySelector('[data-cgbuy]').onclick = buyCustom; return;
  }
  const C = customCfg(), num = (id, v, max) => `<div class="cg-num"><button class="btn small" data-cgn="${id}" data-d="-1">−</button><b>${v}</b><button class="btn small" data-cgn="${id}" data-d="1">+</button><small>max ${max}</small></div>`;
  const seg3 = (id, v, opts) => `<div class="seg cg-seg">${opts.map(([k, l]) => `<button data-cgs="${id}" data-v="${k}" class="${v === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  const pick = (id, list, pool, max) => `<div class="cg-pick">${Object.entries(pool).map(([k, P]) => `<button class="cg-chip ${list.includes(k) ? 'on' : ''}" data-cgp="${id}" data-k="${k}" title="${esc(P.desc || '')}">${icon(k) || ''}<span>${esc(P.name)}</span></button>`).join('')}<small>${list.length} / ${max}</small></div>`;
  const flashAddons = Object.fromEntries(Object.entries(ADDONS).filter(([, a]) => a.item === 'flashlight'));
  const me = botsCfg.role, kTot = C.k, sTot = C.s;
  box.innerHTML = `
    <div class="cg-row"><label>Killers</label>${num('k', C.k, CUSTOM_MAX.k)}</div><div class="cg-row"><label>Survivors</label>${num('s', C.s, CUSTOM_MAX.s)}</div>
    <p class="hint">${kTot} killer${kTot > 1 ? 's' : ''} against ${sTot} survivor${sTot > 1 ? 's' : ''} (you are one of the ${me === 'killer' ? 'killers' : 'survivors'}; everyone else is a bot). Up to ${CUSTOM_MAX.total} players in all.</p>
    <div class="cg-row"><label>Bot killers' perks</label>${seg3('kPerks', C.kPerks, [['random', 'Random'], ['none', 'None'], ['pick', 'Pick']])}</div>
    ${C.kPerks === 'pick' ? pick('kPick', C.kPick, Object.fromEntries(Object.entries(KILLER_PERKS).filter(([, P]) => !P.only)), PERK_SLOTS) : ''}
    <div class="cg-row"><label>Bot survivors' perks</label>${seg3('sPerks', C.sPerks, [['random', 'Random'], ['none', 'None'], ['pick', 'Pick']])}</div>
    ${C.sPerks === 'pick' ? pick('sPick', C.sPick, Object.fromEntries(Object.entries(SURV_PERKS).filter(([, P]) => !P.only)), PERK_SLOTS) : ''}
    <div class="cg-row"><label>Bot survivors' add-ons</label>${seg3('sAddons', C.sAddons, [['random', 'Random'], ['none', 'None'], ['pick', 'Pick']])}</div>
    ${C.sAddons === 'pick' ? pick('aPick', C.aPick, flashAddons, ADDON_SLOTS) : ''}
    <div class="cg-row"><label>Bot survivors' item</label>${seg3('sItem', C.sItem, [['random', 'Random'], ['flashlight', 'Flashlight']])}</div>
    <div class="cg-row"><label>Banned from chests</label><div class="cg-pick">${[['taser', 'Taser'], ['pepper', 'Pepper Spray'], ['flashlight', 'Flashlight']].map(([k, l]) => `<button class="cg-chip ban ${C.ban.includes(k) ? 'on' : ''}" data-cgban="${k}">${icon(k) || ''}<span>${l}</span></button>`).join('')}</div></div>`;
  const save = () => { saveProfile(); renderCustom(); };
  box.querySelectorAll('[data-cgn]').forEach(b => b.onclick = () => { const id = b.dataset.cgn, d = +b.dataset.d; C[id] = Math.max(1, Math.min(CUSTOM_MAX[id], C[id] + d)); if (C.k + C.s > CUSTOM_MAX.total) { toast(`At most ${CUSTOM_MAX.total} players in a match.`); C[id] -= d; } sound.play('click'); save(); });
  box.querySelectorAll('[data-cgs]').forEach(b => b.onclick = () => { C[b.dataset.cgs] = b.dataset.v; sound.play('click'); save(); });
  box.querySelectorAll('[data-cgp]').forEach(b => b.onclick = () => { const L = C[b.dataset.cgp], k = b.dataset.k, max = b.dataset.cgp === 'aPick' ? ADDON_SLOTS : PERK_SLOTS; const i = L.indexOf(k); if (i >= 0) L.splice(i, 1); else if (L.length < max) L.push(k); else { toast(`At most ${max}.`); return; } sound.play('click'); save(); });
  box.querySelectorAll('[data-cgban]').forEach(b => b.onclick = () => { const k = b.dataset.cgban, i = C.ban.indexOf(k); if (i >= 0) C.ban.splice(i, 1); else C.ban.push(k); sound.play('click'); save(); });
}
function buyCustom() {
  if (ownsCustom()) return;
  if (!spend(CUSTOM_PRICE, 'Custom Game')) return;
  profile.customGame = true; saveProfile(); sound.play('reward'); toast('Custom Game is yours. Pick it under Game mode in Play.', 5000);
  renderCustom(); try { renderStore(); } catch (e) {}
}
// the bots' loadouts in a Custom Game
function customBot(r) {
  const C = customCfg();
  if (r.role === 'killer') { if (C.kPerks === 'none') r.perks = []; else if (C.kPerks === 'pick') r.perks = C.kPick.filter(k => KILLER_PERKS[k] && perkFits(k, r.char)).slice(0, PERK_SLOTS); }
  else {
    if (C.sPerks === 'none') r.perks = []; else if (C.sPerks === 'pick') r.perks = C.sPick.filter(k => SURV_PERKS[k] && perkFits(k, r.char)).slice(0, PERK_SLOTS);
    if (C.sAddons === 'none') r.addons = []; else if (C.sAddons === 'pick') r.addons = C.aPick.filter(k => ADDONS[k]).slice(0, ADDON_SLOTS);
    if (C.sItem === 'flashlight') r.item = 'flashlight';
  }
  return r;
}
function renderBotsPanel() {
  const k = botsCfg.role === 'killer', duo = botsCfg.gm === 'duo' || botsCfg.gm === 'custom';
  renderCustom();
  $('bots-teammates-row').classList.toggle('hidden', k || duo);
  $('bots-killer-row').classList.toggle('hidden', k);
  $('bots-survivors-row').classList.toggle('hidden', !k || duo);
  // Two Killers: pick the other killer too (as a survivor: both bot killers; as a killer: your partner)
  $('bots-killer2-row').classList.toggle('hidden', !duo);
  $('bots-killer2-l').textContent = k ? 'Your partner killer' : 'Second bot killer';
  $('bots-map-row').classList.toggle('hidden', REGULAR_MAPS.length < 2 || !!(MODES[botsCfg.gm] && MODES[botsCfg.gm].map)); // (City Mode: its own map)
  renderLoadout($('bots-loadout'), botsCfg.role, true);
}
const randomPerks = (pool, n = PERK_SLOTS, char) => Object.keys(pool).filter(k => perkFits(k, char)).sort(() => Math.random() - 0.5).slice(0, n);
function botSurvivor(i, used) {
  const free = PLAY_S.filter(c => !used.includes(c));
  const char = free.length ? free[Math.floor(Math.random() * free.length)] : PLAY_S[i % 4];
  used.push(char);
  const r = Math.random(), item = window.__botItem || (teddyOut() && r < 0.2 ? 'teddy' : r > 0.85 && viOpen() ? 'gtaps' : 'flashlight'); // (__botItem: tests) // (Season 2: a bot brings a Teddy now and then; 1.5.3: GTA VI (PlayStation))
  used.names ||= [];
  const pool = BOT_NAMES.filter(n => !used.names.includes(n));
  const nm = pool[Math.floor(Math.random() * pool.length)] || 'Bot ' + i;
  used.names.push(nm);
  const sk = SKINS[char].slice(1).filter(k => !k.secret && !k.pass); const skin = Math.random() < 0.5 || !sk.length ? 'default' : sk[Math.floor(Math.random() * sk.length)].id; // (never a secret outfit)
  // bots bring an add-on or two now and then (1.4.3)
  const ak = Object.keys(ADDONS).filter(k => ADDONS[k].item === 'flashlight'), addons = Math.random() < 0.5 ? [ak[Math.floor(Math.random() * ak.length)]] : [];
  return { id: 'bot' + i, name: nm + ' (bot)', role: 'survivor', char, skin, perks: randomPerks(SURV_PERKS, PERK_SLOTS, char), item, pet: '', bot: true, addons, kid: Math.random() < 0.2 ? 'crow' : '' }; // (1.6.0: one in five brings a Tamed Crow)
}
function botKiller(char, n = 0, avoid = []) {
  const pool = PLAY_K.filter(k => !avoid.includes(k));
  const c = PLAY_K.includes(char) ? char : (pool.length ? pool : PLAY_K)[Math.floor(Math.random() * (pool.length || PLAY_K.length))];
  // a killer you picked keeps their usual look; random bots may wear an outfit, but never a god-tier one
  // (Grandpa is a whole different character)
  const picked = char && char !== 'random' && c === char, outfits = SKINS[c].slice(1).filter(k => !k.god && !k.secret);
  const skin = picked || !outfits.length || Math.random() < 0.5 ? 'default' : outfits[Math.floor(Math.random() * outfits.length)].id;
  if (window.__killerSkin) return { id: 'botk' + (n || ''), name: KILLERS[c].name, role: 'killer', char: c, skin: window.__killerSkin, perks: randomPerks(KILLER_PERKS), bot: true }; // trailer capture
  return { id: 'botk' + (n || ''), name: KILLERS[c].name, role: 'killer', char: c, skin, perks: randomPerks(KILLER_PERKS, PERK_SLOTS, c), bot: true, kid: Math.random() < 0.35 ? 'child' : '' };
}
// ---------- Testing Area: everything unlocked, nothing earned ----------
const testCfg = { role: 'survivor', char: { survivor: 'mara', killer: 'granny' }, skin: {}, item: 'flashlight', reach: {}, perks: { survivor: [], killer: [] }, opp: 'random', surv: 4, map: 'granny', gm: 'classic', bots: 'normal', diff: 'normal' };
function renderTest() {
  const T = testCfg, role = T.role, defs = role === 'killer' ? KILLERS : SURVIVORS, pool = role === 'killer' ? KILLER_PERKS : SURV_PERKS;
  if (!defs[T.char[role]] || !playable(T.char[role])) T.char[role] = role === 'killer' ? 'granny' : 'mara';
  const c = T.char[role], skins = SKINS[c] || [{ id: 'default', name: 'Default' }];
  if (!skins.some(k => k.id === T.skin[c])) T.skin[c] = skins[0].id;
  setSeg('test-role', role); setSeg('test-surv', String(T.surv)); setSeg('test-bots', T.bots); setSeg('test-diff', T.diff);
  $('test-char').innerHTML = Object.values(defs).filter(d => playable(d.id)).map(d => `<option value="${d.id}" ${d.id === c ? 'selected' : ''}>${esc(d.name)}</option>`).join('');
  $('test-skin').innerHTML = skins.map(k => `<option value="${k.id}" ${k.id === T.skin[c] ? 'selected' : ''}>${esc(k.name)}</option>`).join('');
  $('test-item-row').classList.toggle('hidden', role !== 'survivor'); $('test-item').value = T.item;
  $('test-opp-row').classList.toggle('hidden', role !== 'survivor'); $('test-surv-row').classList.toggle('hidden', role !== 'killer');
  $('test-opp').innerHTML = Object.values(KILLERS).filter(d => playable(d.id)).map(d => `<option value="${d.id}" ${d.id === T.opp ? 'selected' : ''}>${esc(d.name)}</option>`).join('');
  $('test-map').innerHTML = REGULAR_MAPS.map(m => `<option value="${m}" ${m === T.map ? 'selected' : ''}>${m === 'random' ? 'Random' : esc(MAP_NAMES[m])}</option>`).join('');
  $('test-gm').innerHTML = Object.entries(MODES).filter(([id]) => modeOpen(id)).map(([id, m]) => `<option value="${id}" ${id === T.gm ? 'selected' : ''}>${m.name} (${m.short})</option>`).join('');
  const L = role === 'killer' && POWER_LV[c];
  $('test-reach-row').classList.toggle('hidden', !L);
  if (L) { const r = $('test-reach'); r.min = L.base; r.max = L.max; r.step = L.step; r.value = T.reach[c] ?? L.max; $('test-reach-l').textContent = `${L.power} reach: ${r.value}m`; }
  T.perks[role] = T.perks[role].filter(k => pool[k] && perkFits(k, c));
  $('test-perk-n').textContent = `${T.perks[role].length} / ${PERK_SLOTS}`;
  $('test-perks').innerHTML = Object.entries(pool).filter(([k]) => perkFits(k, c)).map(([k, P]) => `<button class="tp ${T.perks[role].includes(k) ? 'on' : ''}" data-tp="${k}" title="${esc(P.desc)}"><span class="diamond ${role === 'killer' ? 'k' : ''} ${P.only ? 'ex' : ''}">${icon(k)}</span><b>${esc(P.name)}</b></button>`).join('');
  $('test-perks').querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { const l = T.perks[role], k = b.dataset.tp, i = l.indexOf(k); if (i >= 0) l.splice(i, 1); else { if (l.length >= PERK_SLOTS) l.shift(); l.push(k); } sound.play('click'); renderTest(); });
  if (menu) { if (role === 'killer') menu.setKiller(c, T.skin[c]); else menu.setSurvivor(c, T.skin[c]); }
}
seg('test-role', v => { testCfg.role = v; renderTest(); });
seg('test-surv', v => { testCfg.surv = +v; });
seg('test-bots', v => { testCfg.bots = v; });
seg('test-diff', v => { testCfg.diff = v; });
$('test-char').onchange = e => { testCfg.char[testCfg.role] = e.target.value; renderTest(); };
$('test-skin').onchange = e => { testCfg.skin[testCfg.char[testCfg.role]] = e.target.value; renderTest(); };
$('test-item').onchange = e => { testCfg.item = e.target.value; };
$('test-opp').onchange = e => { testCfg.opp = e.target.value; };
$('test-map').onchange = e => { testCfg.map = e.target.value; };
$('test-gm').onchange = e => { testCfg.gm = e.target.value; };
$('test-reach').oninput = e => { const c = testCfg.char.killer; testCfg.reach[c] = +e.target.value; $('test-reach-l').textContent = `${POWER_LV[c].power} reach: ${e.target.value}m`; };
$('btn-test-start').addEventListener('click', () => {
  sound.init(); sound.play('click');
  const T = testCfg, role = T.role, c = T.char[role], gm = MODES[T.gm] ? T.gm : 'classic', nk = MODES[gm].killers || 1, ns = MODES[gm].survivors;
  const me = { id: 'me', name: settings.name, role, char: c, skin: T.skin[c] || 'default', perks: T.perks[role].slice(), item: T.item === 'taser' ? 'flashlight' : T.item, pet: '', bot: false };
  if (role === 'killer' && POWER_LV[c]) me.lv = T.reach[c] ?? POWER_LV[c].max;
  const roster = [me], used = role === 'survivor' ? [c] : [];
  if (role === 'survivor') {
    for (let i = 0; i < (ns ? ns - 1 : 3); i++) roster.push(botSurvivor(i + 1, used));
    for (let i = 0; i < nk; i++) roster.push(botKiller(i ? 'random' : T.opp, i, roster.filter(r => r.role === 'killer').map(r => r.char)));
  } else {
    for (let i = 1; i < nk; i++) roster.push(botKiller('random', i, [c]));
    for (let i = 0; i < (ns || T.surv); i++) roster.push(botSurvivor(i + 1, used));
  }
  startHostMatch(roster, { myId: 'me', difficulty: T.diff, net: null, kind: 'bots', map: T.map, mode: gm, sandbox: true, passive: T.bots === 'passive', taser: role === 'survivor' && T.item === 'taser' });
});

$('btn-bots-start').addEventListener('click', () => dip(700, 160));
$('btn-bots-start').addEventListener('click', () => {
  sound.init(); sound.play('click');
  const roster = [];
  const meRole = botsCfg.role;
  if (meRole === 'survivor' && !ownsChar(profile.survivor.char)) { toast(`${charName(profile.survivor.char)} is locked. Unlock them in the Store, or pick another survivor.`, 5000); profile.survivor.char = 'mara'; saveProfile(); return; }
  if (meRole === 'killer' && !ownsChar(profile.killer.char)) { toast(`${charName(profile.killer.char)} is part of a chapter. Get it in the Store, or pick another killer.`, 5000); openStore('chapters'); return; }
  roster.push({ id: 'me', name: settings.name, role: meRole, char: profile[meRole].char, skin: skinId(profile[meRole].char), perks: (loadPerks(profile[meRole]), profile[meRole].perks), item: meRole === 'survivor' ? myItem() : 'flashlight', pet: petOf(meRole), bot: false, ...(meRole === 'killer' ? killerExtras(profile.killer.char) : {}), ...extrasOf(meRole, profile[meRole].char) });
  const used = meRole === 'survivor' ? [profile.survivor.char] : [];
  const gm = MODES[botsCfg.gm] ? botsCfg.gm : 'classic';
  if (gm === 'custom' && !ownsCustom()) { toast(`Custom Game is in the Store (${CUSTOM_PRICE.toLocaleString()} Embers).`, 5000); return; }
  const CC = gm === 'custom' ? customCfg() : null, nk = CC ? CC.k : MODES[gm].killers || 1, ns = CC ? CC.s : MODES[gm].survivors;
  if (meRole === 'survivor') {
    for (let i = 0; i < (ns ? ns - 1 : botsCfg.team); i++) roster.push(botSurvivor(i + 1, used));
    for (let i = 0; i < nk; i++) roster.push(botKiller(i ? botsCfg.killer2 : botsCfg.killer, i, roster.filter(r => r.role === 'killer').map(r => r.char)));
  } else {
    for (let i = 1; i < nk; i++) roster.push(botKiller(i === 1 ? botsCfg.killer2 : 'random', i, [profile.killer.char]));
    for (let i = 0; i < (ns || botsCfg.surv); i++) roster.push(botSurvivor(i + 1, used));
  }
  if (CC) for (const r of roster) if (r.bot) customBot(r);
  const go = map => startHostMatch(roster, { myId: 'me', difficulty: botsCfg.diff, survDifficulty: botsCfg.sdiff, net: null, kind: 'bots', map, mode: gm, custom: CC ? { ban: CC.ban.slice() } : null });
  botsCfg.map = $('bots-map').value || botsCfg.map; // what the dropdown shows is what you get
  if (MODES[gm].map) go(MODES[gm].map); else if (botsCfg.map === 'vote' && REGULAR_MAPS.length > 1) botVote(gm, roster.filter(r => r.bot).length, go); else go(botsCfg.map);
});
// ---------- map select screen (Rivals style): pictures, live tallies, a countdown ----------
const MAP_IMG = id => (window.__MAPIMG && window.__MAPIMG[id]) || (document.querySelector('script[type=importmap]') ? '' : 'public/') + 'img/maps/' + id + '.jpg';
const mapName = c => c === 'random' ? 'Random' : MAP_NAMES[c] || c;
function voteCands(gm) {
  const pool = MODES[gm] && MODES[gm].bigMap ? Object.keys(BIG_MAPS) : REGULAR_MAPS.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.length > 1 ? [...pool.slice(0, 3), 'random'] : pool;
}
function voteWinnerOf(cands, votes) {
  const v = Object.values(votes || {}); if (!v.length) return cands[Math.floor(Math.random() * cands.length)];
  const n = c => v.filter(x => x === c).length, top = Math.max(...cands.map(n)), tied = cands.filter(c => n(c) === top);
  return tied[Math.floor(Math.random() * tied.length)];
}
const MS = { st: null, timer: null };
// st: { cands, votes {voter: map}, mine, ends (ms), voters, winner, onVote }
function mapSelect(st) {
  MS.st = st;
  const A = $('announce'), v = Object.values(st.votes || {}), n = c => v.filter(x => x === c).length;
  A.innerHTML = `<div class="an-bg"></div><div class="an-inner ms"><div class="an-kicker">Map vote</div>
    <div class="ms-title">${st.winner ? `Next map: <b>${esc(mapName(st.winner))}</b>` : st.mine ? 'Waiting for the others…' : 'Vote for the next map'}</div>
    <div class="ms-timer"><i></i><span></span></div>
    <div class="ms-grid">${st.cands.map(c => `<button class="ms-card ${st.mine === c ? 'on' : ''} ${st.winner === c ? 'win' : ''} ${st.winner && st.winner !== c ? 'lose' : ''}" data-ms="${c}" ${st.winner ? 'disabled' : ''}>
      <div class="ms-img ${c === 'random' ? 'rnd' : ''}" ${c !== 'random' ? `style="background-image:url('${MAP_IMG(c)}')"` : ''}>${c === 'random' ? '<span>?</span>' : ''}<em>${n(c)}</em></div>
      <b>${esc(mapName(c))}</b><div class="ms-dots">${Array.from({ length: n(c) }, () => '<i></i>').join('')}</div></button>`).join('')}</div>
    <p class="hint">${v.length} / ${st.voters} voted · most votes wins, ties are settled at random</p></div>`;
  A.querySelectorAll('[data-ms]').forEach(b => b.onclick = () => { if (st.winner || st.mine === b.dataset.ms) return; sound.play('click'); st.onVote(b.dataset.ms); });
  A.classList.remove('hidden');
  const tick = () => {
    if (MS.st !== st) return;
    const left = Math.max(0, st.ends - Date.now()), bar = A.querySelector('.ms-timer i'), lab = A.querySelector('.ms-timer span');
    if (bar) bar.style.width = (st.winner ? 0 : left / st.total * 100) + '%'; if (lab) lab.textContent = st.winner ? '' : Math.ceil(left / 1000) + 's';
  };
  clearInterval(MS.timer); MS.timer = setInterval(tick, 100); tick();
}
function closeMapSelect() { clearInterval(MS.timer); MS.st = null; $('announce').classList.add('hidden'); }

// bot matches: you and the bots vote; the bots trickle their votes in during the countdown
function botVote(gm, nBots, done) {
  const total = 10000, st = { cands: voteCands(gm), votes: {}, mine: null, ends: Date.now() + total, total, voters: nBots + 1, winner: null };
  const finish = () => {
    if (st.winner) return; st.winner = voteWinnerOf(st.cands, st.votes); mapSelect(st); sound.play('powered');
    setTimeout(() => { closeMapSelect(); done(st.winner); }, 2200);
  };
  st.onVote = c => { st.mine = c; st.votes.me = c; mapSelect(st); if (Object.keys(st.votes).length >= st.voters) setTimeout(finish, 900); };
  for (let i = 0; i < nBots; i++) setTimeout(() => { if (st.winner) return; st.votes['bot' + i] = st.cands[Math.floor(Math.random() * st.cands.length)]; if (MS.st === st) mapSelect(st); if (st.mine && Object.keys(st.votes).length >= st.voters) setTimeout(finish, 900); }, 1200 + Math.random() * 5500);
  setTimeout(finish, total);
  closePanel(); mapSelect(st);
}

// ---------- sessions ----------
let session = null;

const MAPS = MAP_NAMES;
// Infection is played on its own big maps; the other modes on the regular ones (unless picked by name)
// (an event mode with its own map, like City Mode, always plays there)
function resolveMap(m, mode) { if (MODES[mode] && MODES[mode].map) return MODES[mode].map; return REGULAR_MAPS.includes(m) ? m : REGULAR_MAPS[Math.floor(Math.random() * REGULAR_MAPS.length)]; }

class HostSession {
  constructor(roster, opts) {
    this.roster = roster; this.opts = opts; this.net = opts.net; this.myId = opts.myId; this.isHost = true;
    this.snapT = 0; this.kfT = 0; this.pending = []; this.snapDue = false;
    this.writer = new SnapWriter();
    this.tracks = new Map(); // player id -> Track (smoothed view of remote players on the host's screen)
    this.lastSim = performance.now();
  }
  async start() {
    this.seed = Math.floor(Math.random() * 1e9);
    this.map = resolveMap(this.opts.map, this.opts.mode);
    holdLoading(true); await nextFrame(); await nextFrame(); // (the reel holds still while the match is built: no stutter)
    this.M = buildMap(this.seed, this.map);
    await nextFrame();
    this.sim = new Sim(this.M, this.roster, { difficulty: this.opts.difficulty, survDifficulty: this.opts.survDifficulty, mode: this.opts.mode, custom: this.opts.custom || null });
    if (this.opts.passive) for (const q of this.sim.S.players) if (q.bot && q.role === 'killer') q.harmless = true;
    if (this.opts.taser) { const q = this.sim.S.players.find(x => x.id === this.myId); if (q) { q.item = 'taser'; q.tasers = 3; q.flash = 0; q.traps = 0; } }
    this.bots = new Bots(this.sim);
    if (this.net) this.net.broadcast({ t: 'start', seed: this.seed, map: this.map, roster: this.roster, difficulty: this.opts.difficulty, mode: this.opts.mode });
    await nextFrame();
    this.game = new Game({ renderer, M: this.M, myId: this.myId, isHost: true, session: this, settings, onEnd: (S, me) => onMatchEnd(S, me, this) });
    await nextFrame();
    this.game.start();
    // textures + shaders before the loading screen goes (the first frame used to freeze for seconds)
    await this.game.warmUp(nextFrame, warmMsg);
    this.lastSim = performance.now(); // the warm-up is not match time
  }
  state() { return this.sim.S; }
  send(m) {
    // lag compensation for the host too: remote players are drawn slightly in the past
    if (m.t === 'act' && this.tracks.size) { let d = 0; for (const t of this.tracks.values()) d = Math.max(d, t.delay()); m.rt = this.sim.S.t - d - 0.02; }
    this.sim.onMsg(this.myId, m);
  }
  // connection id -> the player it controls (changes when a fallen survivor takes over a bot)
  pidOf(peer) { return (this.ctrl && this.ctrl.get(peer)) || peer; }
  remote(id, m) {
    if (!m || (m.t !== 'pos' && m.t !== 'in' && m.t !== 'act')) return;
    const pid = this.pidOf(id);
    if (m.t !== 'pos') {
      // clients stamp actions with the host wall-clock moment they were looking at: convert to sim time
      if (m.t === 'act' && typeof m.rt === 'number') m.rt = this.sim.S.t - (performance.now() / 1000 - m.rt);
      this.sim.onMsg(pid, m);
      return;
    }
    let tr = this.tracks.get(pid);
    if (!tr) this.tracks.set(pid, tr = new Track());
    if (!tr.fresh(m.ct)) return; // an older position that arrived late (unordered channel)
    this.sim.onMsg(pid, m);
    const p = this.sim.P(pid);
    if (p) tr.push(m.ct, p.x, p.z, p.yaw, p.tp);
  }
  // where to draw a remote human on the host's screen (null: use the simulation position)
  viewPos(p) {
    if (p.bot || p.id === this.myId || p.reel || p.pull || (p.role === 'survivor' && p.st !== 'ok' && p.st !== 'down')) return null;
    const tr = this.tracks.get(p.id);
    return tr ? tr.sample(p.tp) : null;
  }
  // advance the simulation to "now"; called every frame and from a background timer
  pump(minGap = 0) {
    if (!this.sim || !this.bots) return; // (still setting the match up: start() is async)
    const now = performance.now(), el = (now - this.lastSim) / 1000;
    if (el <= minGap) return;
    this.lastSim = now;
    this.simTick(Math.min(0.25, el));
  }
  simTick(dt) {
    // fixed-size sub-steps keep the simulation real-time even at low frame rates
    const n = Math.max(1, Math.ceil(dt / 0.034)), h = dt / n;
    for (let i = 0; i < n; i++) this.step(h);
    // at most one snapshot per tick: after a slow frame, send the newest state, not a burst of old ones
    if (this.net && this.snapDue) {
      this.snapDue = false;
      // a full keyframe every second, while the match isn't in play, and whenever someone joins or
      // leaves the field mid-match (a ghost appears or vanishes)
      const n = this.sim.S.players.length;
      const kf = this.kfT <= 0 || this.sim.S.phase !== 'play' || n !== this.lastN;
      this.lastN = n;
      if (kf) this.kfT = 1;
      // events must not be lost: they go on the reliable channel; the snapshot may be dropped
      if (this.pending.length) { this.net.broadcast({ t: 'ev', e: this.pending }); this.pending = []; }
      this.net.broadcast({ t: 's', s: this.writer.pack(this.sim.S, kf) }, true);
    }
  }
  step(dt) {
    this.bots.update(dt);
    this.sim.update(dt);
    const ev = this.sim.takeEvents();
    if (ev.length) {
      // a player moves to another body: taking over a bot, or Chucky's Possession (silent 'swap')
      for (const e of ev) if (e.k === 'takeover' || e.k === 'swap') {
        this.ctrl ||= new Map();
        let peer = e.from;
        for (const [k, v] of this.ctrl) if (v === e.from) peer = k;
        this.ctrl.set(peer, e.to);
        this.tracks.delete(e.from); this.tracks.delete(e.to);
      }
      this.bots.onEvents(ev); this.game.onEvents(ev);
    }
    if (this.net) {
      if (ev.length) this.pending.push(...ev);
      this.snapT -= dt;
      this.kfT -= dt;
      if (this.snapT <= 0) {
        // keep the cadence steady; a full keyframe (ids, names, perks, scores) goes out every second
        this.snapT = Math.max(0, this.snapT + 1 / SNAP_RATE);
        this.snapDue = true;
      }
    }
  }
  tick(dt) { this.pump(); this.game.frame(dt); }
  playerLeft(id) {
    id = this.pidOf(id);
    const p = this.sim.P(id);
    if (!p) return;
    p.bot = true;
    this.tracks.delete(id);
    this.sim.inputs.get(id).e = false;
    this.sim.ev({ k: 'msg', text: p.name + ' disconnected, a bot took over.' });
  }
  dispose() { this.game && this.game.dispose(); }
}

class ClientSession {
  get tickWhileLoading() { return !this.game; }
  constructor(net, start, myId) { this.net = net; this.myId = myId; this.isHost = false; this.map = start.map; this.M = buildMap(start.seed, start.map); this.S = null; this.game = null; this.queued = []; this.reader = new SnapReader(); }
  onMsg(m) {
    if (m.t === 's') { const s = this.reader.read(m.s); if (s) this.S = s; }
    // events arrive separately (reliably); they still count before the first keyframe
    const e = m.e;
    if (e && e.length) { if (this.game) this.game.onEvents(e); else this.queued.push(...e); }
  }
  state() { if (this.S) this.reader.interpolate(this.S, this.myId); return this.S; }
  send(m) {
    if (m.t === 'act') {
      if (this.reader.rt != null) m.rt = +this.reader.rt.toFixed(3);
      m.aid = this.aid = (this.aid || 0) + 1;
      // the public relay can drop a message now and then: send key presses twice more (the host
      // acts on each one once)
      if (String(this.net.label || '').includes('relay')) for (const ms of [120, 300]) setTimeout(() => { try { this.net.send(m, false); } catch (_) {} }, ms);
    }
    this.net.send(m, m.t === 'pos');
  }
  tick(dt) {
    if (!this.S) return;
    if (!this.game) {
      if (!this.S.players.some(p => p.id === this.myId)) return;
      this.game = new Game({ renderer, M: this.M, myId: this.myId, isHost: false, session: this, settings, onEnd: (S, me) => onMatchEnd(S, me, this) });
      this.game.start();
      this.queued = [];
      // textures + shaders while the loading screen is still up, then the match
      this.warming = true;
      this.game.warmUp(nextFrame, warmMsg).catch(e => console.warn(e)).finally(() => { this.warming = false; if (session === this) loading(false); });
      return;
    }
    if (this.warming) return;
    this.game.frame(dt);
  }
  dispose() { this.game && this.game.dispose(); }
}

// 1.6.0: the GTA-style loading screen shows your character first, then the match's killers, then the rest
function castOf(roster, myId) { const me = roster.find(r => r.id === myId) || roster.find(r => !r.bot); return [...new Set([me && me.char, ...roster.filter(r => r.role === 'killer').map(r => r.char), ...roster.map(r => r.char)].filter(Boolean))]; }
async function startHostMatch(roster, opts) {
  setLoadingCast(castOf(roster, roster.some(r => r.id === 'me') ? 'me' : 'host'));
  loading(true, 'Entering the fog…');
  await nextFrame();
  // Chucky can appear in any match (picked, random bot killer, or an Infection turn)
  opts.map = resolveMap(opts.map, opts.mode); // (known now, so only its scenery is waited for)
  await waitForModels({ map: opts.map, killers: roster.filter(r => r.role === 'killer').map(r => r.char), kid: roster.some(r => r.kid === 'child' || r.pet === 'child'), spider: roster.some(r => r.char === 'spiderman'), glbs: [...roster.map(r => r.role === 'killer' && skinOf(r.char, r.skin).glb).filter(Boolean), ...(MODES[opts.mode] && MODES[opts.mode].map === 'city' ? ['victim_car'] : []), ...(roster.some(r => r.char === 'father') ? ['slenderman'] : []), ...(roster.some(r => r.item === 'teddy') ? ['teddy'] : [])], granny: true, chucky: roster.some(r => r.char === 'chucky') || opts.mode === 'infection' });
  loading(true, 'Entering the fog…');
  stopBG();
  $('menu').classList.add('hidden');
  $('panel').classList.add('hidden'); $('menu').classList.remove('panel-open');
  session = new HostSession(roster, opts);
  session.kind = opts.kind;
  try { await session.start(); } catch (e) { console.error(e); toast('Failed to start: ' + e.message); endSession(); show('p-main'); }
  loading(false);
}

function endSession() {
  if (session) { session.dispose(); session = null; }
  $('results').classList.add('hidden');
  startBG();
}

function onMatchEnd(S, me, sess) {
  if (sess.opts && sess.opts.sandbox) {
    $('results-list').insertAdjacentHTML('beforeend', '<div class="prog-sum"><div class="ps-xp"><b>Testing Area</b><span>No XP, Embers or rank in test matches</span></div></div>');
    me = null; // nothing below is recorded
  }
  if (me) {
    const r = applyMatch(profile, S, me);
    const pipTxt = r.pips > 0 ? `+${r.pips} pip${r.pips > 1 ? 's' : ''}` : r.pips < 0 ? `${r.pips} pip` : 'no change';
    $('results-list').insertAdjacentHTML('beforeend', `<div class="prog-sum"><div class="ps-xp"><b>+${r.xp} XP</b><span>Level ${r.level}${r.levelUp ? ' <i>Level up!</i>' : ''}</span></div><div class="ps-rank">${rankBadge(r.rank, 40)}<div><b>${r.rank.name}</b><span>${r.role === 'killer' ? 'Killer' : 'Survivor'} rank · ${pipTxt}${r.rankChanged ? ' · new grade!' : ''}</span></div></div><div class="ps-pass">${esc(charName0(r.char))} · level ${r.charLevel}${r.charUp ? ` <i>+${r.charUp} level${r.charUp > 1 ? 's' : ''}: stat point${r.charUp > 1 ? 's' : ''} to spend in Loadout</i>` : ''}<br>Season tier ${seasonTier(profile.prog.season.xp)} / ${SEASON.tiers.length}</div></div>`);
  }
  if (me) {
    profile.stats.matches++;
    (profile.played ||= {})[me.char] = (profile.played[me.char] || 0) + 1;
    awards.record(me, S);
    const tot = embersOf(me); // (1.5.1: at most 4,000 a match)
    profile.stats.embers += tot;
    if (me.role === 'survivor' && me.outcome === 'escaped') profile.stats.escapes++;
    if (me.role === 'killer') profile.stats.kills += S.players.filter(p => p.role === 'survivor' && p.outcome !== 'escaped').length;
    // Vice Nights: the VI badge challenge (only while the event runs, not on Easy)
    const vr = viRecord(profile, S, me, sess.opts && sess.opts.difficulty);
    if (vr) {
      const G = VI.goals;
      $('results-list').insertAdjacentHTML('beforeend', vr.earned
        ? `<div class="prog-sum vi-sum">${viBadge(44)}<div><b>VI badge earned!</b><span>Vice Nights: you finished the challenge. The badge and the Vice Legend title are yours for good.</span></div></div>`
        : vr.skipped ? `<div class="prog-sum vi-sum">${viBadge(30)}<div><b>Vice Nights</b><span>Easy matches don't count towards the VI badge.</span></div></div>`
        : `<div class="prog-sum vi-sum">${viBadge(30)}<div><b>Vice Nights</b><span>${Math.min(vr.esc, G.esc)}/${G.esc} escapes · ${Math.min(vr.kills, G.kills)}/${G.kills} kills</span></div></div>`);
      if (vr.earned) { sound.play('reward'); toast('You earned the VI badge!', 6000); }
    }
    // 1.8.0: Granny's Christmas Cup: the fastest bot-match win as a killer
    const cr = cupRecord(profile, S, me, sess);
    if (cr) {
      const tr = '<span class="cup-trophy" aria-hidden="true"></span>';
      $('results-list').insertAdjacentHTML('beforeend', cr.reason
        ? `<div class="prog-sum cup-sum">${tr}<div><b>Tournament</b><span>${esc(cr.reason)}${cr.best ? ` Your best: ${fmtTime(cr.best.ms)}.` : ''}</span></div></div>`
        : `<div class="prog-sum cup-sum">${tr}<div><b>${cr.pb ? 'New Tournament record: ' : 'Tournament time: '}${fmtTime(cr.ms)}</b><span>${cr.pb ? 'Your best time so far. It is on the global leaderboard now.' : `Your best is still ${fmtTime(cr.best.ms)}.`} <a href="#" data-opencup>See the board</a></span></div></div>`);
      const oc = $('results-list').querySelector('[data-opencup]'); if (oc) oc.onclick = e => { e.preventDefault(); sound.play('click'); endSession(); openPanel('p-cup', 'Tournament', true); };
      if (cr.pb) { sound.play('reward'); toast(`New Tournament record: ${fmtTime(cr.ms)}!`, 6000); publishCupEntry(profile, settings.name, profile.accent); }
      try { renderCupCard(); } catch {}
    }
    saveProfile();
    publishMe(profile, myEntry, true); // 1.5.3: the leaderboard
    try { renderViCard(); } catch {}
    try { renderSeasonCard(); } catch {}
  }
  const A = $('results-actions');
  A.innerHTML = '';
  const btn = (label, cls, fn) => { const b = document.createElement('button'); b.textContent = label; b.className = 'btn ' + (cls === 'primary' ? 'primary big' : ''); b.onclick = () => { sound.play('click'); fn(); }; A.appendChild(b); };
  if (sess.kind === 'bots') {
    btn('Main Menu', 'back', () => { endSession(); show('p-main'); });
    btn('Play Again', 'primary', () => { endSession(); $(sess.opts && sess.opts.sandbox ? 'btn-test-start' : 'btn-bots-start').click(); });
  } else if (sess.isHost) {
    btn('Close Room', 'back', () => { leaveOnline(); });
    btn('Back to Lobby', 'primary', () => returnToLobby());
  } else {
    btn('Leave', 'back', () => { leaveOnline(); });
    const w = document.createElement('span'); w.className = 'hint'; w.textContent = 'Waiting for the host to return to the lobby…'; A.appendChild(w);
  }
}

$('btn-resume').addEventListener('click', () => { if (session && session.game) session.game.pause(false); });
$('btn-bench').addEventListener('click', () => { if (session && session.game) { session.game.pause(false); session.game.runBench(); } });
$('btn-quit').addEventListener('click', () => {
  if (!session) return;
  if (session.kind === 'bots') { endSession(); show('p-main'); }
  else if (session.isHost) returnToLobby();
  else leaveOnline();
});
const _pauseObs = new MutationObserver(() => { if (!$('pause').classList.contains('hidden')) { $('pause-sens').value = settings.sens; $('pause-vol').value = settings.vol; } });
_pauseObs.observe($('pause'), { attributes: true });

// ---------- online ----------
let lobby = null;
async function resolveMode() {
  if (settings.net === 'relay') return 'relay';
  if (settings.net === 'p2p') return 'online';
  return (await relayAvailable()) ? 'relay' : 'online';
}
async function detectModeHint() {
  $('join-mode').textContent = 'Checking connection…';
  const m = await resolveMode();
  $('join-mode').textContent = m === 'relay' ? 'Connecting through this game server.' : 'Online: direct WebRTC connection, with an automatic relay fallback.';
}
const modeText = (m, label) => m === 'relay' ? 'Connected through the game server. Friends join at this same address with the code.' : `Online room (${label || 'direct + relay'}). Friends anywhere can join with this code from their copy of the game or the shared link.`;

$('btn-host').addEventListener('click', async () => {
  sound.init(); sound.play('click');
  loading(true, 'Opening a room…');
  try {
    const mode = await resolveMode();
    const net = await hostRoom(mode);
    lobby = { isHost: true, net, code: net.code, mode, myId: 'host', players: [], fill: true, diff: 'normal', gm: 'classic', inGame: false, chat: [], vis: hostVis }; lobby.map = 'granny';
    const lo = profile.survivor;
    lobby.players.push({ id: 'host', name: settings.name, role: 'survivor', char: lo.char, skin: skinId(lo.char), perks: lo.perks.slice(), pet: petOf('survivor'), host: true, loadouts: myLoadouts(), vi: viHas(profile), card: myCard() });
    net.on('msg', (id, m) => hostMsg(id, m));
    net.on('leave', id => {
      const p = lobby && lobby.players.find(x => x.id === id);
      if (!p) return;
      lobby.players = lobby.players.filter(x => x.id !== id);
      if (session && session.isHost && lobby.inGame) session.playerLeft(id);
      addChat(null, p.name + ' left.');
      broadcastLobby();
    });
    net.on('closed', r => { toast(r); leaveOnline(true); });
    showLobby();
    advertise();
    if (lobby.vis === 'public' && !net.advertise) toast('Public lobbies need the online relay: share the code with your friends instead.');
  } catch (e) { console.error(e); toast(e.message || String(e)); }
  loading(false);
});

// ---- public / private lobbies ----
let hostVis = 'public';
for (const b of $('host-vis').children) b.addEventListener('click', () => { hostVis = b.dataset.v; setSeg('host-vis', hostVis); sound.play('click'); });
for (const b of $('lobby-vis').children) b.addEventListener('click', () => {
  if (!lobby || !lobby.isHost) return;
  lobby.vis = b.dataset.v; sound.play('click');
  addChat(null, lobby.vis === 'public' ? 'The lobby is public: anyone can find it in the lobby list.' : 'The lobby is private: only players with the code can join.');
  broadcastLobby();
});
// the host's entry in the public list (kept fresh while the lobby is open; taken down when private, full or closed)
let advT = 0;
function advertise() {
  clearTimeout(advT);
  if (!lobby || !lobby.isHost || !lobby.net.advertise) return;
  const cap = lobbyCaps();
  if (lobby.vis !== 'public') lobby.net.advertise(null);
  else lobby.net.advertise({ name: settings.name, n: lobby.players.length, max: cap.k + cap.s, gm: lobby.gm || 'classic', map: lobby.map || 'vote', ing: lobby.inGame ? 1 : 0, v: VERSION, p: NET_PROTOCOL });
  advT = setTimeout(advertise, 60000);
}
// the lobby browser on the Online screen
let browseStop = null, browseList = [];
function startBrowse() {
  if (browseStop) return;
  $('lb-list').innerHTML = '<p class="hint">Looking for lobbies…</p>'; $('lb-count').textContent = '';
  browseStop = watchLobbies(list => { browseList = list; renderBrowse(); });
}
function stopBrowse() { if (browseStop) { browseStop(); browseStop = null; } }
const joinable = L => !L.ing && L.n < L.max && L.p === NET_PROTOCOL;
function renderBrowse() {
  const el = $('lb-list'); if (!el) return;
  const open = browseList.filter(joinable).length;
  $('lb-count').textContent = browseList.length ? `${browseList.length} online · ${open} open` : '';
  if (!browseList.length) { el.innerHTML = '<p class="hint">No public lobbies right now. Create one, and it will show up here for everyone.</p>'; return; }
  el.innerHTML = browseList.map(L => {
    const st = L.p !== NET_PROTOCOL ? (L.p > NET_PROTOCOL ? 'Update your game' : 'Older version') : L.ing ? 'In a match' : L.n >= L.max ? 'Full' : '';
    const mp = REGULAR_MAPS.length < 2 ? mapName(REGULAR_MAPS[0]) : L.map === 'vote' ? 'Map vote' : mapName(L.map) || 'Map vote';
    return `<div class="lb-row${L.ing ? ' ing' : ''}${L.n >= L.max ? ' full' : ''}${L.p !== NET_PROTOCOL ? ' old' : ''}"><div><span class="lb-name">${esc(L.name)}'s lobby</span><span class="lb-sub">${esc((MODES[L.gm] || MODES.classic).name)} · ${esc(mp)}${L.v ? ' · v' + esc(L.v) : ''}</span></div>
      <span class="lb-n">${L.n}/${L.max}</span>${st ? `<span class="lb-st">${st}</span>` : `<button class="btn small primary" data-join="${esc(L.code)}">Join</button>`}</div>`;
  }).join('');
  for (const b of el.querySelectorAll('[data-join]')) b.addEventListener('click', () => doJoin(b.dataset.join));
}
$('btn-quick').addEventListener('click', () => {
  // the fullest open lobby: the match starts sooner
  const L = browseList.filter(joinable).sort((a, b) => b.n - a.n)[0];
  if (L) doJoin(L.code);
  else { toast('No open public lobbies right now: creating one for you.'); hostVis = 'public'; setSeg('host-vis', 'public'); $('btn-host').click(); }
});

function sanitizeLoadout(role, char, perks) {
  const defs = role === 'killer' ? KILLERS : SURVIVORS, pool = role === 'killer' ? KILLER_PERKS : SURV_PERKS;
  const c = defs[char] ? char : Object.keys(defs)[0];
  return { char: c, perks: (Array.isArray(perks) ? perks : []).filter(k => pool[k] && perkFits(k, c)).slice(0, PERK_SLOTS) };
}
function cleanSkin(char, skin) { return (SKINS[char] || []).some(s => s.id === skin) ? skin : 'default';
}
function hostMsg(id, m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'ping') { lobby.net.send(id, { t: 'pong', c: m.c }, true); return; }
  if (m.t === 'vote' && lobby.voting) { if (lobby.players.some(x => x.id === id)) lobby.voting.cast(id, String(m.map)); return; }
  if (lobby.inGame && session && session.isHost) {
    if (m.t === 'hello') lobby.net.send(id, { t: 'reject', reason: 'A match is in progress. Try again when it ends.' });
    else session.remote(id, m);
    return;
  }
  if (m.t === 'hello') {
    if (m.proto !== NET_PROTOCOL) {
      const newer = typeof m.proto === 'number' && m.proto > NET_PROTOCOL;
      lobby.net.send(id, { t: 'reject', reason: newer
        ? `The host is on an older version of Granny x DBD (${VERSION}). Ask them to refresh the page or update.`
        : `This room runs Granny x DBD ${VERSION}. Refresh the page (or download the latest copy) and join again.` });
      return;
    }
    const cap = lobbyCaps();
    if (lobby.players.length >= cap.k + cap.s) { lobby.net.send(id, { t: 'reject', reason: 'The lobby is full.' }); return; }
    const killerTaken = lobby.players.filter(p => p.role === 'killer').length >= cap.k;
    const survCount = lobby.players.filter(p => p.role === 'survivor').length;
    let role = m.role === 'killer' && !killerTaken ? 'killer' : 'survivor';
    if (role === 'survivor' && survCount >= cap.s) role = 'killer';
    const lo = sanitizeLoadout(role, m.loadouts?.[role]?.char, m.loadouts?.[role]?.perks);
    lobby.players.push({ id, name: String(m.name || 'Player').slice(0, 16), role, ...lo, skin: cleanSkin(lo.char, m.loadouts?.[role]?.skin), pet: '', loadouts: m.loadouts || {}, vi: m.vi === true, card: cleanCard(m.card) });
    lobby.net.send(id, { t: 'welcome', id });
    addChat(null, String(m.name || 'Player').slice(0, 16) + ' joined.');
    broadcastLobby();
  } else if (m.t === 'vote') {
    if (lobby.voting && lobby.players.some(x => x.id === id)) lobby.voting.cast(id, String(m.map));
  } else if (m.t === 'loadout') {
    const p = lobby.players.find(x => x.id === id);
    if (!p) return;
    applyLoadout(p, m);
    broadcastLobby();
  } else if (m.t === 'chat') {
    const p = lobby.players.find(x => x.id === id);
    if (p) { const text = String(m.text || '').slice(0, 120); lobby.net.broadcast({ t: 'chat', name: p.name, text }); addChat(p.name, text); }
  }
}
// player slots for the lobby's game mode
// map voting: three maps that suit the mode, plus Random; most votes wins (ties: a random one of the tied)
function newVote() {
  if (!lobby) return;
  const pool = MODES[lobby.gm] && MODES[lobby.gm].bigMap ? Object.keys(BIG_MAPS) : REGULAR_MAPS.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  lobby.cands = pool.length > 1 ? [...pool.slice(0, 3), 'random'] : pool; lobby.votes = {};
}
function showVote(m) {
  if (!lobby) return;
  if (lobby.isHost) { const V = lobby.voting; if (!V) return; mapSelect({ cands: V.cands, votes: V.votes, mine: V.votes.host || null, ends: V.ends, total: V.total, voters: V.voters, winner: V.winner, onVote: c => V.cast('host', c) }); return; }
  mapSelect({ cands: m.cands, votes: m.votes || {}, mine: (m.votes || {})[lobby.myId] || null, ends: Date.now() + (m.left || 0), total: m.total || 10000, voters: m.voters || 1, winner: m.winner || null,
    onVote: c => { lobby.net.send({ t: 'vote', map: c }); const st = MS.st; if (st) { st.mine = c; st.votes = { ...st.votes, [lobby.myId]: c }; mapSelect(st); } } });
}
function voteWinner() {
  const votes = Object.values(lobby.votes || {}), cands = lobby.cands || ['random'];
  if (!votes.length) return 'random';
  const n = c => votes.filter(v => v === c).length, top = Math.max(...cands.map(n));
  const tied = cands.filter(c => n(c) === top);
  return tied[Math.floor(Math.random() * tied.length)];
}
function lobbyCaps() { const m = MODES[lobby && lobby.gm] || MODES.classic; return { k: m.killers || 1, s: m.survivors || 4 }; }
function applyLoadout(p, m) {
  let role = m.role === 'killer' ? 'killer' : 'survivor';
  const cap = lobbyCaps();
  if (role === 'killer' && p.role !== 'killer' && lobby.players.filter(x => x !== p && x.role === 'killer').length >= cap.k) role = p.role;
  if (role === 'survivor' && p.role !== 'survivor' && lobby.players.filter(x => x.role === 'survivor').length >= cap.s) role = p.role;
  if (m.loadouts) p.loadouts = m.loadouts;
  const lo = sanitizeLoadout(role, m.char ?? p.loadouts?.[role]?.char, m.perks ?? p.loadouts?.[role]?.perks);
  p.item = (m.item === 'teddy' || m.item === 'gtaps') && role === 'survivor' ? m.item : 'flashlight'; // (Season 2: the Teddy; 1.5.3: GTA VI)
  p.role = role; p.char = lo.char; p.perks = lo.perks; p.skin = cleanSkin(lo.char, m.skin ?? p.loadouts?.[role]?.skin);
  p.pet = '';
}
function broadcastLobby() {
  if (!lobby || !lobby.isHost) return;
  advertise();
  lobby.net.broadcast({ t: 'lobby', vis: lobby.vis, players: lobby.players.map(({ loadouts, ...p }) => p), fill: lobby.fill, diff: lobby.diff, map: lobby.map || 'vote', gm: lobby.gm || 'classic', code: lobby.code, cands: lobby.cands || [], votes: lobby.votes || {} });
  renderLobby();
}

$('btn-join').addEventListener('click', () => doJoin($('join-code').value));
$('join-code').addEventListener('keydown', e => { if (e.key === 'Enter') doJoin($('join-code').value); });
async function doJoin(code) {
  sound.init(); sound.play('click');
  code = String(code || '').toUpperCase().trim();
  if (code.length < 4) { toast('Enter the room code.'); return; }
  loading(true, 'Joining room ' + code + '…');
  try {
    const mode = await resolveMode();
    const net = await joinRoom(mode, code);
    lobby = { isHost: false, net, code, mode, myId: net.id, players: [], fill: true, diff: 'normal', gm: 'classic', inGame: false, chat: [] };
    net.on('msg', m => clientMsg(m));
    net.on('closed', r => { toast(r); leaveOnline(true); });
    const role = 'survivor';
    net.send({ t: 'hello', name: settings.name, role, loadouts: myLoadouts(), proto: NET_PROTOCOL, ver: VERSION, vi: viHas(profile), card: myCard() });
    showLobby();
  } catch (e) { console.error(e); toast(e.message || String(e)); }
  loading(false);
}
function clientMsg(m) {
  if (!m || typeof m !== 'object' || !lobby) return;
  switch (m.t) {
    case 'welcome': lobby.myId = m.id; break;
    case 'lobby': lobby.vis = m.vis === 'public' || m.vis === 'private' ? m.vis : ''; lobby.players = m.players; lobby.fill = m.fill; lobby.diff = m.diff; lobby.map = m.map; lobby.gm = MODES[m.gm] ? m.gm : 'classic'; lobby.cands = Array.isArray(m.cands) ? m.cands : []; lobby.votes = m.votes || {}; renderLobby(); break;
    case 'reject': toast(m.reason); leaveOnline(true); break;
    case 'chat': addChat(m.name, m.text); break;
    case 'mapvote': showVote(m); break;
    case 'start': closeMapSelect(); startClientMatch(m); break;
    case 's': case 'ev': if (session && !session.isHost) session.onMsg(m); break;
    case 'pong': if (typeof m.c === 'number') { const rtt = performance.now() - m.c; netStat.ping = netStat.ping == null ? rtt : netStat.ping + (rtt - netStat.ping) * 0.3; } break;
    case 'tolobby': if (session) { endSession(); stopBG(); } lobby.inGame = false; showLobby(); break;
  }
}
// connection quality for players who joined: round-trip time to the host and how we're connected
const netStat = { ping: null };
setInterval(() => {
  const el = $('netstat');
  if (!lobby || !lobby.net || lobby.isHost) { if (el) el.classList.add('hidden'); netStat.ping = null; return; }
  try { lobby.net.send({ t: 'ping', c: performance.now() }, true); } catch {}
  if (!el) return;
  const relay = (lobby.net.label || '').includes('relay') || lobby.net.mode === 'relay';
  const ms = netStat.ping == null ? '…' : Math.round(netStat.ping) + ' ms';
  el.className = 'netstat' + (netStat.ping > 180 || (relay && lobby.net.mode !== 'relay') ? ' bad' : netStat.ping > 100 ? ' warn' : '');
  el.textContent = `${lobby.net.mode === 'relay' ? 'Game server' : relay ? 'Relay (slower)' : 'Direct'} · ${ms}`;
  el.title = relay && lobby.net.mode !== 'relay' ? "A direct connection to the host couldn't be made, so the game is going through a public relay, which adds delay. A different network, or the host running node server.js, usually fixes this." : '';
}, 2000);

async function startClientMatch(m) {
  setLoadingCast(castOf(m.roster || [], lobby && lobby.myId));
  loading(true, 'Entering the fog…');
  await nextFrame();
  await waitForModels({ map: m.map, killers: (m.roster || []).filter(r => r.role === 'killer').map(r => r.char), kid: (m.roster || []).some(r => r.kid === 'child' || r.pet === 'child'), spider: (m.roster || []).some(r => r.char === 'spiderman'), glbs: [...(m.roster || []).map(r => r.role === 'killer' && skinOf(r.char, r.skin).glb).filter(Boolean), ...(MODES[m.mode] && MODES[m.mode].map === 'city' ? ['victim_car'] : []), ...((m.roster || []).some(r => r.char === 'father') ? ['slenderman'] : []), ...((m.roster || []).some(r => r.item === 'teddy') ? ['teddy'] : [])], granny: true, chucky: (m.roster || []).some(r => r.char === 'chucky') || m.mode === 'infection' });
  loading(true, 'Entering the fog…');
  stopBG();
  $('menu').classList.add('hidden');
  lobby.inGame = true;
  holdLoading(true); await nextFrame(); await nextFrame(); // (the reel holds still while the match is built)
  session = new ClientSession(lobby.net, m, lobby.myId);
  session.kind = 'online';
}

function showLobby() {
  show('p-lobby');
  $('lobby-code').textContent = lobby.code;
  $('lobby-mode').textContent = modeText(lobby.mode, lobby.net.label);
  $('lobby-host-opts').classList.toggle('hidden', !lobby.isHost);
  $('btn-lobby-start').classList.toggle('hidden', !lobby.isHost);
  $('lobby-wait').classList.toggle('hidden', lobby.isHost);
  $('lobby-fill').checked = lobby.fill;
  setSeg('lobby-diff', lobby.diff);
  $('lobby-map').value = lobby.map || 'vote'; $('lobby-map').disabled = !lobby.isHost;
  renderLobby();
}
function myLobbyPlayer() { return lobby && lobby.players.find(p => p.id === lobby.myId); }
// 1.7.0: invite online friends straight from the lobby
const invitedAt = new Map();
function renderLobbyInvite() {
  const box = $('lobby-invite'); if (!box) return;
  if (!lobby || !lobby.code || lobby.inGame || !lobby.net) { box.innerHTML = ''; return; }
  const on = profile.friends.filter(f => friends.online(f.id));
  const inLobby = f => lobby.players.some(p => p.name === f.name && !p.bot);
  box.innerHTML = `<div class="lo-sub"><span>Invite friends</span><span>${on.length} online</span></div>` + (on.length
    ? on.map(f => { const s = friends.status.get(f.id) || {}, here = inLobby(f), sent = invitedAt.has(f.id) && Date.now() - invitedAt.get(f.id) < 30000; return `<div class="fr-row"><span class="dot on"></span><b>${esc(f.name)}</b><small>${here ? 'In your lobby' : s.state === 'match' ? 'In a match' : s.state === 'lobby' ? 'In a lobby' : 'In the menu'}</small>${here ? '' : `<button class="btn ${sent ? '' : 'primary'}" data-linv="${f.id}">${sent ? 'Sent ✓' : 'Invite'}</button>`}</div>`; }).join('')
    : `<p class="hint">${profile.friends.length ? 'None of your friends are online right now.' : 'Add friends with their friend code (the people button, top right) to invite them here.'}</p>`);
  box.querySelectorAll('[data-linv]').forEach(b => b.onclick = () => { friends.invite(b.dataset.linv, lobby.code); invitedAt.set(b.dataset.linv, Date.now()); toast('Invite sent'); sound.play('click'); renderLobbyInvite(); });
}
function renderLobby() {
  if (!lobby || $('p-lobby').classList.contains('hidden')) return;
  const ps = lobby.players, cap = lobbyCaps();
  const vis = lobby.vis || '';
  $('lobby-vis-tag').textContent = vis === 'public' ? 'Public' : vis === 'private' ? 'Private' : '';
  $('lobby-vis-tag').className = 'vis-tag' + (vis ? ' ' + vis : ' hidden');
  if (lobby.isHost) setSeg('lobby-vis', lobby.vis);
  const killers = ps.filter(p => p.role === 'killer');
  const survs = ps.filter(p => p.role === 'survivor');
  $('lobby-gm').value = lobby.gm || 'classic'; $('lobby-gm').disabled = !lobby.isHost;
  $('lobby-gm-desc').innerHTML = `<b>${esc(MODES[lobby.gm || 'classic'].name)}:</b> ${esc(gmDesc(lobby.gm))}`;
  const charName = p => (p.role === 'killer' ? KILLERS[p.char] : SURVIVORS[p.char])?.name || '';
  const slot = (p, role) => p
    ? `<div class="slot ${role}" data-pc="${esc(p.id)}" title="See ${esc(p.name)}'s profile"><span class="si">${icon(role === 'killer' ? POWER_ICON[p.char] : 'healthy')}</span><span class="nm">${esc(p.name)}${p.vi === true ? ' ' + viBadge(18) : ''}${p.host ? ' · Host' : ''}${p.id === lobby.myId ? ' (you)' : ''}</span><span class="ch">${esc(charName(p))}</span></div>`
    : `<div class="slot ${role} empty"><span class="si">${icon(role === 'killer' ? 'warrant' : 'healthy')}</span><span class="nm">${lobby.fill ? (role === 'killer' ? 'Bot killer' : 'Bot survivor') : 'Empty slot'}</span></div>`;
  let html = '';
  for (let i = 0; i < cap.k; i++) html += slot(killers[i], 'killer');
  for (let i = 0; i < cap.s; i++) html += slot(survs[i], 'survivor');
  $('lobby-slots').innerHTML = html;
  // 1.7.0: click a player to see their card
  $('lobby-slots').querySelectorAll('[data-pc]').forEach(el => el.onclick = () => { const p = lobby.players.find(x => x.id === el.dataset.pc); if (p) openCard(p.id === lobby.myId ? myCard() : p.card || { n: p.name, av: p.char }); });
  renderLobbyInvite();
  // the map vote happens on its own screen when the host starts the match
  const forced = MODES[lobby.gm] && MODES[lobby.gm].map;
  $('map-vote').classList.toggle('hidden', (REGULAR_MAPS.length < 2 || lobby.map !== 'vote') && !forced);
  $('lobby-map').disabled = !lobby.isHost || !!forced;
  $('map-vote').innerHTML = forced ? `<p class="hint">Map: ${esc(MAP_NAMES[forced] || forced)} (${esc(MODES[lobby.gm].name)} is always played there).</p>` : '<p class="hint">Map: everyone votes on a map screen right before the match starts.</p>';
  const me = myLobbyPlayer();
  if (me) {
    setSeg('lobby-role', me.role);
    renderLoadout($('lobby-loadout'), me.role, true, sendMyLoadout);
  }
}
const playableSurvivor = () => ownsChar(profile.survivor.char) ? profile.survivor.char : 'mara';
const playableKiller = () => PLAY_K.includes(profile.killer.char) ? profile.killer.char : 'granny';
function myLoadouts() { loadPerks(profile.survivor); loadPerks(profile.killer); return { survivor: { ...profile.survivor, char: playableSurvivor(), skin: skinId(playableSurvivor()), pet: petOf('survivor'), ...extrasOf('survivor', playableSurvivor()) }, killer: { ...profile.killer, char: playableKiller(), skin: skinId(playableKiller()), pet: petOf('killer'), ...killerExtras(playableKiller()), ...extrasOf('killer', playableKiller()) } }; }
function sendMyLoadout(role) {
  const me = myLobbyPlayer();
  if (!me) return;
  role = role || me.role;
  const lo = profile[role], ch = role === 'killer' ? playableKiller() : lo.char;
  const m = { t: 'loadout', role, char: ch, skin: skinId(ch), perks: lo.perks, item: role === 'survivor' ? myItem() : 'flashlight', loadouts: myLoadouts() };
  if (lobby.isHost) { applyLoadout(me, m); broadcastLobby(); }
  else lobby.net.send(m);
}
seg('lobby-role', v => sendMyLoadout(v));
seg('lobby-diff', v => { if (lobby && lobby.isHost) { lobby.diff = v; broadcastLobby(); } });
$('lobby-map').addEventListener('change', e => { if (lobby && lobby.isHost) { lobby.map = e.target.value; if (lobby.map === 'vote') newVote(); broadcastLobby(); } });
$('lobby-gm').addEventListener('change', e => {
  if (!lobby || !lobby.isHost) return;
  lobby.gm = MODES[e.target.value] ? e.target.value : 'classic'; if (lobby.map === 'vote') newVote();
  // players beyond the new mode's slots move to the other side (or are told the lobby is full)
  const cap = lobbyCaps();
  const ks = lobby.players.filter(p => p.role === 'killer');
  for (const p of ks.slice(cap.k)) if (lobby.players.filter(x => x.role === 'survivor').length < cap.s) { p.role = 'survivor'; Object.assign(p, sanitizeLoadout('survivor', p.loadouts?.survivor?.char, p.loadouts?.survivor?.perks)); p.skin = cleanSkin(p.char, p.loadouts?.survivor?.skin); }
  broadcastLobby();
});
$('lobby-fill').addEventListener('change', e => { if (lobby && lobby.isHost) { lobby.fill = e.target.checked; broadcastLobby(); } });
$('btn-copy').addEventListener('click', async () => {
  if (location.protocol === 'file:') {
    try { await navigator.clipboard.writeText(lobby.code); } catch {}
    toast('Room code ' + lobby.code + ' copied. Friends open Granny x DBD → Online Match → Join and enter it.', 7000);
    return;
  }
  const url = location.origin + location.pathname + '?join=' + lobby.code;
  try { await navigator.clipboard.writeText(url); toast('Invite link copied: ' + url); } catch { toast(url, 8000); }
});
$('chat-in').addEventListener('keydown', e => {
  if (e.key !== 'Enter' || !lobby) return;
  const text = e.target.value.trim().slice(0, 120); e.target.value = '';
  if (!text) return;
  if (lobby.isHost) { lobby.net.broadcast({ t: 'chat', name: settings.name, text }); addChat(settings.name, text); }
  else lobby.net.send({ t: 'chat', text });
});
function addChat(name, text) {
  const el = document.createElement('div');
  el.innerHTML = name ? `<b>${esc(name)}:</b> ${esc(text)}` : `<i>${esc(text)}</i>`;
  $('chat-log').appendChild(el); $('chat-log').scrollTop = 1e6;
}
$('btn-leave-lobby').addEventListener('click', () => leaveOnline());
$('btn-lobby-start').addEventListener('click', () => {
  if (!lobby || !lobby.isHost) return;
  const ps = lobby.players;
  // (stats: each player's own character stats for the character they play; the simulation clamps them)
  const roster = ps.map(p => { const L = p.loadouts?.[p.role] || {}; return { id: p.id, name: p.name, role: p.role, char: p.char, skin: p.skin || 'default', perks: p.perks, item: p.item, pet: p.pet || '', bot: false, stats: L.char === p.char ? L.stats : {}, addons: p.role === 'survivor' ? cleanAddons(L.addons) : [], ...(p.role === 'killer' ? { lv: +(p.loadouts?.killer?.lv) || undefined, og: !!p.loadouts?.killer?.og, kid: L.kid === 'child' ? 'child' : '' } : { kid: L.kid === 'crow' ? 'crow' : '' }) }; });
  const used = roster.filter(r => r.role === 'survivor').map(r => r.char);
  const cap = lobbyCaps();
  if (!roster.some(r => r.role === 'killer')) {
    if (!lobby.fill) { toast('Someone needs to be the killer (or enable bots).'); return; }
  }
  for (let nk = roster.filter(r => r.role === 'killer').length, i = 0; nk < cap.k && (lobby.fill || nk === 0); nk++, i++) roster.push(botKiller('random', i, roster.filter(r => r.role === 'killer').map(r => r.char)));
  let ns = roster.filter(r => r.role === 'survivor').length;
  if (lobby.fill) for (let i = 1; ns < cap.s; i++, ns++) roster.push(botSurvivor(i, used));
  if (ns === 0) { toast('At least one survivor is needed (or enable bots).'); return; }
  lobby.inGame = true; advertise();
  const go = map => startHostMatch(roster, { myId: 'host', difficulty: lobby.diff, net: lobby.net, kind: 'online', map, mode: lobby.gm || 'classic' });
  if (MODES[lobby.gm] && MODES[lobby.gm].map) { go(MODES[lobby.gm].map); return; } // (City Mode: its own map)
  if (REGULAR_MAPS.length < 2) { go(REGULAR_MAPS[0]); return; }
  if ((lobby.map || 'vote') !== 'vote') { go(lobby.map); return; }
  // everyone (and the bots filling empty slots) votes on the map screen first
  const total = 10000, nBots = roster.filter(r => r.bot).length, V = lobby.voting = { cands: voteCands(lobby.gm), votes: {}, ends: Date.now() + total, total, voters: ps.length + nBots, winner: null };
  const share = () => { lobby.net.broadcast({ t: 'mapvote', cands: V.cands, votes: V.votes, left: Math.max(0, V.ends - Date.now()), total, voters: V.voters, winner: V.winner }); showVote(); };
  const finish = () => {
    if (V.winner) return; V.winner = voteWinnerOf(V.cands, V.votes); share();
    addChat(null, `The vote picked ${mapName(V.winner)}.`);
    setTimeout(() => { lobby.voting = null; closeMapSelect(); go(V.winner); }, 2200);
  };
  V.cast = (who, c) => { if (V.winner || !V.cands.includes(c)) return; V.votes[who] = c; share(); if (Object.keys(V.votes).length >= V.voters) setTimeout(finish, 900); };
  for (let i = 0; i < nBots; i++) setTimeout(() => V.cast('bot' + i, V.cands[Math.floor(Math.random() * V.cands.length)]), 1200 + Math.random() * 5500);
  setTimeout(finish, total);
  share();
});
function returnToLobby() {
  if (!lobby) { endSession(); show('p-main'); return; }
  lobby.net.broadcast({ t: 'tolobby' });
  endSession(); stopBG(); startBG();
  lobby.inGame = false;
  if (lobby.isHost && lobby.map === 'vote') newVote();
  advertise();
  showLobby();
  broadcastLobby();
}
function leaveOnline(silent) {
  clearTimeout(advT);
  if (lobby) { try { lobby.net.close(); } catch {} lobby = null; }
  if (session) endSession();
  $('chat-log').innerHTML = '';
  loading(false);
  show('p-main');
}

// ---------- progress: level, ranks, season pass ----------
function renderPass(keep) {
  const P = progOf(profile);
  const lv = levelOf(P.xp), tier = seasonTier(P.season.xp), left = Math.max(0, Math.ceil((seasonEnds() - Date.now()) / 864e5));
  const rankCard = role => { const r = rankOf(P.ranks[role] || 0); return `<div class="rk-card">${rankBadge(r, 64)}<div><small>${role === 'killer' ? 'Killer' : 'Survivor'} rank</small><b style="color:${r.tier.color}">${r.name}</b><div class="pips">${Array.from({ length: PIPS_PER_GRADE }, (_, i) => `<i class="${i < r.into || r.top ? 'on' : ''}"></i>`).join('')}</div><span>${r.top ? 'Top rank' : `${PIPS_PER_GRADE - r.into} pip${PIPS_PER_GRADE - r.into === 1 ? '' : 's'} to the next grade`}</span></div></div>`; };
  const cell = (t, track) => {
    const rw = t[track], got = tier >= t.t && (track === 'free' || P.season.prem), key = (track === 'prem' ? 'p' : '') + t.t, claimed = !!P.season.claimed[key];
    const ic = rw.kind === 'badge' ? icon('gift') : rw.kind === 'skin' ? icon('gift') : rw.kind === 'token' ? '<span class="tok">+1</span>' : icon('ember');
    return `<div class="sp-tier ${track} ${got ? 'got' : ''} ${claimed ? 'claimed' : ''} ${rw.kind === 'embers' ? '' : 'big'}"><b>${ic}</b><span>${esc(rw.label)}</span>${claimed ? '<em>Claimed</em>' : got ? `<button class="btn primary" data-claim="${key}">Claim</button>` : `<em>${track === 'prem' && !P.season.prem ? 'Premium' : 'Locked'}</em>`}</div>`;
  };
  const cols = SEASON.tiers.map(t => `<div class="sp-col ${tier >= t.t ? 'reached' : ''}"><small>Tier ${t.t}</small>${cell(t, 'free')}${cell(t, 'prem')}</div>`).join('');
  // 1.7.0: keep the reward list where it was (claiming used to redraw it scrolled back to tier 1), and a Collect all button
  const oldScroll = keep && document.querySelector('#pass-body .sp-scroll'), keepX = oldScroll ? oldScroll.scrollLeft : null, pageY = keep && $('pass-body').closest('.panel-body') ? $('pass-body').closest('.panel-body').scrollTop : null;
  const ready = SEASON.tiers.flatMap(t => ['free', 'prem'].filter(tr => tier >= t.t && (tr === 'free' || P.season.prem) && !P.season.claimed[(tr === 'prem' ? 'p' : '') + t.t]).map(tr => (tr === 'prem' ? 'p' : '') + t.t));
  $('pass-body').innerHTML = `
    <div class="pr-top"><div class="lv-ring em">${levelEmblem(lv.lvl, 104)}</div><div class="lv-info"><b>${esc(settings.name)}</b><div class="bar"><div style="width:${(lv.into / lv.need * 100).toFixed(1)}%"></div></div><span>${lv.into.toLocaleString()} / ${lv.need.toLocaleString()} XP to level ${lv.lvl + 1}${profile.lvTokens ? ` · ${profile.lvTokens} level token${profile.lvTokens > 1 ? 's' : ''} (use them in Loadout)` : ''}</span>${Object.keys(P.badges || {}).length ? `<div class="badges">${Object.keys(P.badges).map(b => `<i>${/-final$/.test(b) ? 'Season ' + b.replace(/^s|-.*$/g, '') + ' finale' : 'Season ' + b.replace(/^s|-.*$/g, '')}</i>`).join('')}</div>` : ''}</div></div>
    <div class="rk-row">${rankCard('survivor')}${rankCard('killer')}</div>
    <p class="hint">Ranks go up with good matches (escaping, a high score, or killing most of the survivors) and down with bad ones: Ash, Bronze, Silver, Gold and Iridescent, IV to I. When a season ends you get Embers for your ranks, and they drop one tier.</p>
    <div class="sp-head"><div><b>${esc(SEASON.name)}</b><span>${left} day${left === 1 ? '' : 's'} left · tier ${tier} / ${SEASON.tiers.length}</span></div><div class="bar"><div style="width:${(tier >= SEASON.tiers.length ? 100 : (P.season.xp % SEASON.tierXp) / SEASON.tierXp * 100).toFixed(1)}%"></div></div>
      <span class="hint">Every match earns season XP; ${SEASON.tierXp.toLocaleString()} XP per tier. The free track is for everyone. The premium track adds bigger Ember rewards, level tokens and two outfits (Gilded Mother for Angeline, The Long Night for Granny).</span>
      ${P.season.prem ? '<div class="sp-prem own">Premium pass unlocked for this season</div>' : `<div class="sp-prem"><span>Premium pass · ${price(PASS_PRICE)}</span><button class="btn primary" data-buypass>Unlock premium</button></div>`}</div>
    <div class="sp-collect">${ready.length ? `<button class="btn primary" data-claimall>Collect all (${ready.length})</button>` : '<span class="hint">Nothing to collect right now.</span>'}</div>
    <div class="sp-tracks"><div class="sp-scroll">${cols}</div></div><p class="hint">Top row: free track. Bottom row: premium track.</p>`;
  const sc = $('pass-body').querySelector('.sp-scroll');
  if (keepX != null) sc.scrollLeft = keepX;
  else { const first = sc.querySelector('[data-claim]') || [...sc.querySelectorAll('.sp-col.reached')].pop(); if (first) sc.scrollLeft = Math.max(0, first.closest('.sp-col').offsetLeft - 40); }
  if (pageY != null) $('pass-body').closest('.panel-body').scrollTop = pageY;
  const claim = key => {
    const prem = key[0] === 'p', t = SEASON.tiers.find(x => x.t === +key.replace('p', '')); if (!t || P.season.claimed[key]) return null;
    if (prem && !P.season.prem) return null;
    const rw = prem ? t.prem : t.free;
    P.season.claimed[key] = true;
    if (rw.embers) profile.stats.embers += rw.embers;
    if (rw.kind === 'badge') P.badges[rw.id] = true;
    if (rw.kind === 'token') profile.lvTokens = (profile.lvTokens | 0) + (rw.n || 1);
    if (rw.kind === 'skin') { profile.owned[rw.char + ':' + rw.skin] = true; }
    return rw;
  };
  $('pass-body').querySelectorAll('[data-claim]').forEach(b => b.onclick = () => {
    const rw = claim(b.dataset.claim); if (!rw) return;
    saveProfile(); sound.play('reward'); toast(`Claimed: ${rw.label}`); renderPass(true); renderShowcase();
  });
  $('pass-body').querySelectorAll('[data-claimall]').forEach(b => b.onclick = () => {
    let n = 0, em = 0;
    for (const key of ready) { const rw = claim(key); if (rw) { n++; em += rw.embers || 0; } }
    if (!n) return;
    saveProfile(); sound.play('reward'); toast(`Collected ${n} reward${n > 1 ? 's' : ''}${em ? ` · +${em.toLocaleString()} Embers` : ''}`); renderPass(true); renderShowcase();
  });
  $('pass-body').querySelectorAll('[data-buypass]').forEach(b => b.onclick = () => {
    if (P.season.prem || !spend(PASS_PRICE, SEASON.name + ' premium pass')) return;
    P.season.prem = true; saveProfile(); sound.play('reward'); renderPass(true);
  });
}

// ---------- profile (1.4.1): name, avatar, title, name colour, stats, backup code ----------
const ACCENTS = ['#efe6d6', '#e8241c', '#e0b84a', '#7ed08a', '#8b98ff', '#d070ff', '#60d0e0'];
function titlesList() {
  const P = progOf(profile), st = profile.stats, rs = rankOf(P.ranks.survivor || 0), rk = rankOf(P.ranks.killer || 0), lv = levelOf(P.xp).lvl;
  const T = [
    { id: '', label: 'No title', ok: true },
    { id: 'lvl', label: `Level ${lv}`, ok: true },
    { id: 'rank-s', label: `${rs.name} Survivor`, ok: true },
    { id: 'rank-k', label: `${rk.name} Killer`, ok: true },
    { id: 'esc', label: 'Escape Artist', ok: st.escapes >= 25, need: '25 escapes' },
    { id: 'kills', label: 'Night Terror', ok: st.kills >= 50, need: '50 kills' },
    { id: 'vet', label: 'Regular Guest', ok: st.matches >= 100, need: '100 matches' },
    { id: 'child', label: "The Child's Keeper", ok: !!profile.pets.child, need: 'own The Child of Slendrina' },
    { id: 'pass', label: 'Season Pass Holder', ok: !!P.season.prem, need: 'the premium Season Pass' },
  ];
  if (viHas(profile) || viOpen()) T.push({ id: 'vi', label: 'Vice Legend', ok: viHas(profile), need: 'the VI badge (Vice Nights)' });
  for (const b of Object.keys(P.badges || {})) T.push({ id: 'b:' + b, label: /-final$/.test(b) ? `Season ${b.replace(/^s|-.*$/g, '')} Finisher` : `Season ${b.replace(/^s|-.*$/g, '')} Veteran`, ok: true });
  return T;
}
const titleOf = () => { const t = titlesList().find(x => x.id === (profile.title || '') && x.ok); return t && t.id ? t.label : ''; };
function avatarHTML(size) {
  const c = KILLERS[profile.avatar] || SURVIVORS[profile.avatar] ? profile.avatar : profile.survivor.char;
  const src = art('portrait', c, skinId(c), 96, 96); if (!src) { clearTimeout(avatarHTML.t); avatarHTML.t = setTimeout(() => { if (!session) renderShowcase(); }, 900); } // (the model is still loading: an empty ring, then the face)
  return `<img class="pav" alt="" width="${size}" height="${size}" src="${src || 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw=='}">`;
}
// ---------- 1.7.0: executions collection, stats, player cards ----------
const MORI_K = () => Object.keys(MORI).filter(k => KILLERS[k]);
function moriStats(p) { const M = p.moris || {}; let mg = 0, mf = 0; const mo = []; for (const k of Object.keys(M)) { if (!MORI[k]) continue; mg += M[k].given | 0; mf += M[k].faced | 0; if ((M[k].given | 0) + (M[k].faced | 0) > 0) mo.push(k); } return { mg, mf, mo }; }
// what other players see about you (lobby, leaderboard)
function myCard() { const st = profile.stats || {}, ms = moriStats(profile); return { n: settings.name, lv: levelOf(progOf(profile).xp).lvl, m: st.matches | 0, e: st.escapes | 0, k: st.kills | 0, ...ms, c: collCount(profile), ti: titleOf(), acc: profile.accent || '', av: KILLERS[profile.avatar] || SURVIVORS[profile.avatar] ? profile.avatar : profile.survivor.char, vi: viHas(profile) }; }
function cleanCard(C) {
  if (!C || typeof C !== 'object') return null;
  const n = v => Math.max(0, Math.min(1e7, v | 0));
  return { n: String(C.n || 'Player').slice(0, 16), lv: n(C.lv), m: n(C.m), e: n(C.e), k: n(C.k), mg: n(C.mg), mf: n(C.mf), mo: (Array.isArray(C.mo) ? C.mo : []).filter(k => MORI[k]).slice(0, 12), c: n(C.c), ti: String(C.ti || '').slice(0, 40), acc: /^#[0-9a-f]{3,8}$/i.test(C.acc || '') ? C.acc : '', av: KILLERS[C.av] || SURVIVORS[C.av] ? C.av : 'mara', vi: C.vi === true };
}
function statsHTML(C) {
  const cell = (v, l) => `<div><b>${(v | 0).toLocaleString()}</b><span>${l}</span></div>`;
  return `<div class="pf-stats">${cell(C.lv, 'Level')}${cell(C.m, 'Matches')}${cell(C.e, 'Escapes')}${cell(C.k, 'Kills')}${cell(C.mg, 'Executions given')}${cell(C.mf, 'Executions faced')}${cell(C.mo.length, 'Executions collected')}${cell(C.c, 'Collectables')}</div>`;
}
function morisHTML() {
  const M = profile.moris || {};
  return MORI_K().map(k => {
    const r = M[k] || {}, got = (r.given | 0) + (r.faced | 0) > 0;
    return `<div class="pf-mori ${got ? '' : 'locked'}"><img alt="" src="${art('portrait', k, skinId(k), 96, 96)}"><div><b>${esc(MORI[k].title)}</b><small>${esc(KILLERS[k].name)}</small><span>${got ? `Given ${r.given | 0} · Faced ${r.faced | 0}` : 'Not seen yet: give or face it in a match'}</span></div>${got ? `<button class="btn small primary" data-mori="${k}">Watch</button>` : '<i class="lock">?</i>'}</div>`;
  }).join('');
}
const MORI_LOAD = { granny: () => loadGranny(), grandpa: () => loadGrandpa(), slendrina: () => loadSlendrina(), angeline: () => loadAngeline(), nosferatu: () => loadNosferatu(), father: () => loadFather() };
let moriV = null;
async function watchMori(k) {
  if (!MORI[k]) return;
  let ov = $('mori-view');
  if (!ov) { ov = document.createElement('div'); ov.id = 'mori-view'; ov.className = 'overlay'; document.body.appendChild(ov); }
  ov.innerHTML = `<div class="mv-box"><div class="mv-stage" id="mv-stage"><div class="mv-load">Loading…</div></div><div class="mv-cap" id="mv-cap"></div><div class="mv-bar"><div><small>Execution</small><b>${esc(MORI[k].title)}</b><span>${esc(KILLERS[k].name)} · ${esc(KILLERS[k].exec ? KILLERS[k].exec.desc : '')}</span></div><button class="btn" id="mv-replay">Replay</button><button class="btn primary" id="mv-close">Close</button></div></div>`;
  ov.classList.remove('hidden');
  const close = () => { if (moriV) { moriV.close(); moriV = null; } ov.classList.add('hidden'); ov.innerHTML = ''; };
  $('mv-close').onclick = () => { sound.play('click'); close(); };
  ov.onclick = e => { if (e.target === ov) close(); };
  try { await Promise.race([MORI_LOAD[k] ? MORI_LOAD[k]() : null, new Promise(r => setTimeout(r, 20000))]); } catch (e) {}
  if (ov.classList.contains('hidden')) return;
  const st = $('mv-stage'); st.innerHTML = '';
  const r = (profile.moris || {})[k] || {}, vic = r.victim && SURVIVORS[r.victim] ? r.victim : (SURVIVORS[profile.survivor.char] ? profile.survivor.char : 'mara');
  let capT = 0;
  moriV = openMoriView(st, k, vic, skinOf(k, skinId(k)), t => { const c = $('mv-cap'); if (!c) return; c.textContent = t; c.classList.add('on'); clearTimeout(capT); capT = setTimeout(() => c.classList.remove('on'), 2200); }, renderer); // (the game's own renderer: the main loop drives it while it's open)
  $('mv-replay').onclick = () => { sound.play('click'); moriV && moriV.replay(); };
}
addEventListener('gdbd-mori', e => {
  const d = e.detail || {}; if (!MORI[d.k]) return;
  const M = profile.moris ||= {}, r = M[d.k] ||= { given: 0, faced: 0 };
  const first = (r.given | 0) + (r.faced | 0) === 0;
  if (d.role === 'given') r.given = (r.given | 0) + 1; else r.faced = (r.faced | 0) + 1;
  if (d.victim && SURVIVORS[d.victim]) r.victim = d.victim;
  r.at = Date.now();
  saveProfile();
  if (first) setTimeout(() => toast(`New execution collected: ${MORI[d.k].title}. Watch it again on your Profile.`, 6000), 6500);
});
// another player's card: name, title, level, stats, the executions they have collected
function openCard(C0) {
  const C = cleanCard(C0); if (!C) return;
  let ov = $('pcard'); if (!ov) { ov = document.createElement('div'); ov.id = 'pcard'; ov.className = 'overlay'; document.body.appendChild(ov); }
  ov.innerHTML = `<div class="pc-box" style="--acc:${C.acc || '#efe6d6'}"><div class="pc-top"><img class="pav" alt="" width="72" height="72" src="${art('portrait', C.av, skinId(C.av), 96, 96)}"><div><b class="pf-name">${esc(C.n)}${C.vi ? ' ' + viBadge(22) : ''}</b><span class="pf-tl">${esc(C.ti || 'No title')}</span></div>${levelEmblem(C.lv, 54)}</div>
    ${statsHTML(C)}
    <div class="lo-sub"><span>Executions collected</span><span>${C.mo.length} / ${MORI_K().length}</span></div>
    <div class="pc-moris">${MORI_K().map(k => `<span class="${C.mo.includes(k) ? '' : 'locked'}" title="${esc(MORI[k].title)} (${esc(KILLERS[k].name)})"><img alt="" src="${art('portrait', k, skinId(k), 96, 96)}"><small>${esc(MORI[k].title)}</small></span>`).join('')}</div>
    <div class="row"><button class="btn primary" id="pc-close">Close</button></div></div>`;
  ov.classList.remove('hidden');
  $('pc-close').onclick = () => { sound.play('click'); ov.classList.add('hidden'); };
  ov.onclick = e => { if (e.target === ov) ov.classList.add('hidden'); };
}
// a backup code: the whole profile (and name), so progress can be carried to another device or restored after a reinstall
const backupCode = () => 'GDBD1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: settings.name, p: profile }))));
function readBackup(code) {
  const m = String(code || '').trim().replace(/\s+/g, '').match(/^GDBD1:([A-Za-z0-9+/=]+)$/);
  if (!m) return null;
  try { const o = JSON.parse(decodeURIComponent(escape(atob(m[1])))); return o && o.p && o.p.stats && o.p.killer && o.p.survivor ? o : null; } catch { return null; }
}
function renderProfile() {
  const P = progOf(profile), st = profile.stats, lv = levelOf(P.xp);
  const chars = [...PLAY_K, ...PLAY_S];
  const av = KILLERS[profile.avatar] || SURVIVORS[profile.avatar] ? profile.avatar : profile.survivor.char;
  const titles = titlesList().map(t => `<button class="pf-title ${(profile.title || '') === t.id ? 'on' : ''} ${t.ok ? '' : 'locked'}" ${t.ok ? `data-title="${esc(t.id)}"` : 'disabled'} title="${t.ok ? '' : 'Unlock: ' + esc(t.need)}">${esc(t.label)}${t.ok ? '' : `<small>${esc(t.need)}</small>`}</button>`).join('');
  const levels = chars.map(c => { const L = charLv(charOf(profile, c).xp); return `<span>${levelEmblem(L.lvl, 30, { label: false, max: L.max })}<b>${esc(charName0(c).replace(/^The /, ''))}</b></span>`; }).join('');
  $('profile-body').innerHTML = `
    <div class="pf-top" style="--acc:${profile.accent || '#efe6d6'}">${avatarHTML(84)}<div><b class="pf-name">${esc(settings.name)}${viHas(profile) ? ' ' + viBadge(28) : ''}</b><span class="pf-tl">${esc(titleOf() || 'No title')}</span>${showcaseHTML(profile)}<span class="hint">Level ${lv.lvl} · ${st.matches} matches · ${st.escapes} escapes · ${st.kills} kills · ${price(st.embers)}</span></div></div>
    <div class="field"><label>Name <span class="hint-inline">(what other players see online)</span></label><input id="pf-name" maxlength="16" value="${esc(settings.name)}" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label>Avatar</label><div class="pf-avs">${chars.map(c => `<button class="pf-av ${av === c ? 'on' : ''}" data-av="${c}" title="${esc(charName0(c))}"><img alt="" src="${art('portrait', c, skinId(c), 96, 96)}"></button>`).join('')}</div></div>
    <div class="field"><label>Title</label><div class="pf-titles">${titles}</div></div>
    ${collShelfHTML(profile)}
    <div class="field"><label>Name colour</label><div class="pf-accs">${ACCENTS.map(a => `<button class="pf-acc ${(profile.accent || ACCENTS[0]) === a ? 'on' : ''}" data-acc="${a}" style="background:${a}"></button>`).join('')}</div></div>
    <div class="field"><label>Stats</label>${statsHTML(myCard())}</div>
    <div class="field"><label>Executions <span class="hint-inline">(every execution you have given or faced in a match: watch it again)</span></label><div class="pf-moris">${morisHTML()}</div></div>
    <div class="field"><label>Character levels</label><div class="pf-lvls">${levels}</div></div>
    <div class="field"><label>Backup <span class="hint-inline">(keep your progress: copy the code somewhere safe, or paste it on another device)</span></label>
      <div class="pf-bk"><button class="btn small" id="pf-copy">Copy backup code</button><button class="btn small" id="pf-show">Show code</button><button class="btn small" id="pf-restore">Restore from a code…</button></div>
      <div class="pf-bk"><button class="btn small" id="pf-fsave">Save backup file</button><button class="btn small" id="pf-fload">Load backup file…</button><span class="hint">${esc(backupWhere())}</span></div>
      <textarea id="pf-code" class="hidden" rows="3" spellcheck="false"></textarea><div class="pf-bk hidden" id="pf-apply-row"><button class="btn small primary" id="pf-apply">Restore this backup</button><span class="hint">Replaces everything on this device with the backup.</span></div></div>`;
  const B = $('profile-body');
  bindShelf(B, profile, saveProfile, renderProfile);
  B.querySelectorAll('[data-mori]').forEach(b => b.onclick = () => { sound.play('click'); watchMori(b.dataset.mori); });
  $('pf-name').oninput = e => { settings.name = e.target.value.trim().slice(0, 16) || 'Player'; saveSettings(); $('set-name').value = settings.name; renderShowcase(); B.querySelector('.pf-name').textContent = settings.name; };
  B.querySelectorAll('[data-av]').forEach(b => b.onclick = () => { profile.avatar = b.dataset.av; saveProfile(); sound.play('click'); renderProfile(); renderShowcase(); });
  B.querySelectorAll('[data-title]').forEach(b => b.onclick = () => { profile.title = b.dataset.title; saveProfile(); sound.play('click'); renderProfile(); renderShowcase(); });
  B.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { profile.accent = b.dataset.acc; saveProfile(); sound.play('click'); renderProfile(); renderShowcase(); });
  const code = $('pf-code');
  $('pf-show').onclick = () => { code.classList.remove('hidden'); code.readOnly = true; code.value = backupCode(); code.focus(); code.select(); $('pf-apply-row').classList.add('hidden'); };
  $('pf-copy').onclick = async () => {
    const c = backupCode();
    try { await navigator.clipboard.writeText(c); toast('Backup code copied. Keep it somewhere safe.'); }
    catch { code.classList.remove('hidden'); code.readOnly = true; code.value = c; code.focus(); code.select(); try { document.execCommand('copy'); toast('Backup code copied.'); } catch { toast('Select the code and copy it.'); } }
  };
  $('pf-restore').onclick = () => { code.classList.remove('hidden'); code.readOnly = false; code.value = ''; code.placeholder = 'Paste a backup code (GDBD1:...)'; code.focus(); $('pf-apply-row').classList.remove('hidden'); };
  $('pf-apply').onclick = () => restoreBackup(code.value, true);
  $('pf-fsave').onclick = () => { sound.play('click'); saveBackupFile(true); };
  $('pf-fload').onclick = () => { sound.play('click'); loadBackupFile(); };
}
function restoreBackup(text, ask) {
  const o = readBackup(text);
  if (!o) { toast("That isn't a Granny x DBD backup."); return false; }
  if (ask && !confirm(`Restore this backup? (${(o.p.stats.embers | 0).toLocaleString()} Embers, ${o.p.stats.matches | 0} matches.) It replaces the progress on this device.`)) return false;
  for (const k of Object.keys(profile)) delete profile[k];
  Object.assign(profile, o.p); profile._sv = Math.max(profile._sv | 0, 0);
  if (o.n) { settings.name = String(o.n).slice(0, 16); saveSettings(); }
  saveProfile(); toast('Backup restored.'); setTimeout(() => location.reload(), 600);
  return true;
}
// 1.5.1 (Ommm's idea): a backup FILE outside the game, kept up to date by itself, so deleting and downloading the game again
// doesn't lose anything. Windows app: Documents\Granny x DBD (found and loaded by itself on a fresh start). Android:
// Download/Granny x DBD (Android only lets a reinstalled app read it once you pick it: Load backup file). Browser: a
// download, when asked.
const backupWhere = () => window.gdbdDisk && window.gdbdDisk.backup ? 'Kept up to date by itself in Documents\\Granny x DBD.'
  : window.GameStore && window.GameStore.writeBackup ? 'Kept up to date by itself in Download/Granny x DBD on this phone.' : 'Saves a small text file you can load later.';
let backupT = 0;
function autoBackup(force) {
  const now = Date.now();
  if (!force && now - backupT < 60000) return;
  if (!(profile.stats && profile.stats.matches > 0)) return; // (nothing worth keeping yet)
  backupT = now;
  try { if (window.gdbdDisk && window.gdbdDisk.backup) window.gdbdDisk.backup(backupCode()); else if (window.GameStore && window.GameStore.writeBackup) window.GameStore.writeBackup(backupCode()); } catch (e) { console.warn('backup', e); }
}
function saveBackupFile(say) {
  if ((window.gdbdDisk && window.gdbdDisk.backup) || (window.GameStore && window.GameStore.writeBackup)) { autoBackup(true); if (say) toast('Backup saved: ' + backupWhere().replace('Kept up to date by itself in ', '').replace(/\.$/, '')); return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([backupCode()], { type: 'text/plain' })); a.download = 'Granny x DBD backup.txt'; document.body.appendChild(a); a.click(); a.remove();
  if (say) toast('Backup file saved to your downloads.');
}
function loadBackupFile() {
  if (window.GameStore && window.GameStore.pickBackup) { window.GameStore.pickBackup(); return; } // (answers through __gdbdBackupFile)
  const i = document.createElement('input'); i.type = 'file'; i.accept = '.txt,text/plain';
  i.onchange = () => { const f = i.files && i.files[0]; if (!f) return; f.text().then(t => restoreBackup(t, true)); };
  i.click();
}
window.__gdbdBackupFile = text => restoreBackup(text, true);
// a fresh start (nothing played on this device) with a backup file from before: bring it back
{
  const fresh = !(profile.stats && profile.stats.matches > 0);
  const old = fresh && window.gdbdDisk && window.gdbdDisk.loadBackup ? window.gdbdDisk.loadBackup() : null;
  const o = old && readBackup(old);
  if (o && o.p.stats.matches > 0) { setTimeout(() => { toast(`Found your backup (${o.p.stats.matches} matches). Restoring it…`, 4000); restoreBackup(old, false); }, 1200); }
  else if (fresh && window.GameStore && window.GameStore.pickBackup) setTimeout(() => toast('Played before? Profile > Load backup file brings your progress back from Download/Granny x DBD.', 7000), 4000);
}
$('profile').addEventListener('click', () => { sound.init(); sound.play('click'); openPanel('p-profile', 'Profile', true); });
$('set-backup').addEventListener('click', () => { sound.play('click'); openPanel('p-profile', 'Profile', true); const b = $('pf-copy'); if (b) b.scrollIntoView({ block: 'center' }); });

// ---------- friends ----------
const friends = new Friends(profile, saveProfile, () => settings.name);
friends.stateFn = () => session ? { state: 'match' } : lobby ? { state: 'lobby', code: lobby.inGame ? null : lobby.code } : { state: 'menu' };
let chatWith = null, chatFocus = false;
function chatHTML(f) {
  const msgs = friends.chats.get(f.id) || [];
  return `<div class="fr-chat"><div id="fr-chat-log">${msgs.length ? msgs.map(m => `<div class="cm ${m.me ? 'me' : ''}"><b>${m.me ? 'You' : esc(f.name)}</b> ${esc(m.text)}</div>`).join('') : `<p class="hint">Say hi to ${esc(f.name)}. Messages only reach them while they are online.</p>`}</div><div class="fr-chat-row"><input id="fr-chat-in" maxlength="300" placeholder="Message ${esc(f.name)}…"><button class="btn primary" id="fr-chat-send">Send</button></div></div>`;
}
function renderFriendsBadge() { const n = friends.onlineCount(), r = friends.requests.size + [...friends.unread.values()].reduce((a, b) => a + b, 0); $('friends-badge').textContent = r ? r : n; $('friends-badge').classList.toggle('hidden', !n && !r); $('friends-badge').classList.toggle('req', !!r); }
function renderFriends() {
  if ($('p-friends').classList.contains('hidden')) return;
  const ae = document.activeElement; chatFocus = !!(ae && ae.id === 'fr-chat-in'); const draft = ae && ae.id === 'fr-chat-in' ? ae.value : (document.getElementById('fr-chat-in') || {}).value;
  const st = id => { const s = friends.status.get(id); if (!friends.online(id)) return { on: false, txt: 'Offline' }; return { on: true, txt: s.state === 'match' ? 'In a match' : s.state === 'lobby' ? 'In a lobby' : 'In the menu', code: s.state === 'lobby' ? s.code : null }; };
  const list = profile.friends.slice().sort((a, b) => (friends.online(b.id) ? 1 : 0) - (friends.online(a.id) ? 1 : 0));
  const canInvite = !!(lobby && lobby.code && !lobby.inGame);
  $('friends-body').innerHTML = `
    <div class="fr-me"><small>Your friend code</small><b>${fmtCode(friends.id)}</b><button class="btn" id="fr-copy">Copy</button><span class="fr-conn ${friends.mq ? 'on' : ''}">${friends.mq ? 'Online' : 'Connecting…'}</span></div>
    <div class="fr-add"><input id="fr-code" maxlength="9" placeholder="Friend's code, e.g. ABCD-2345"><button class="btn primary" id="fr-send">Add friend</button></div>
    ${friends.requests.size ? `<div class="lo-sub"><span>Friend requests</span></div>${[...friends.requests].map(([id, nm]) => `<div class="fr-row"><span class="dot on"></span><b>${esc(nm)}</b><small>${fmtCode(id)}</small><button class="btn primary" data-acc="${id}">Accept</button><button class="btn" data-dec="${id}">Decline</button></div>`).join('')}` : ''}
    ${profile.outgoing.length ? `<div class="lo-sub"><span>Sent requests</span></div>${profile.outgoing.map(o => `<div class="fr-row"><span class="dot"></span><b>${fmtCode(o.id)}</b><small>waiting for them to accept</small><button class="btn" data-cancel="${o.id}">Cancel</button></div>`).join('')}` : ''}
    <div class="lo-sub"><span>Friends</span><span>${friends.onlineCount()} online</span></div>
    ${list.length ? list.map(f => { const s = st(f.id); return `<div class="fr-row"><span class="dot ${s.on ? 'on' : ''}"></span><b>${esc(f.name)}</b><small>${s.txt}</small>${s.code ? `<button class="btn" data-join="${s.code}">Join</button>` : ''}${s.on && canInvite ? `<button class="btn primary" data-inv="${f.id}">Invite</button>` : ''}<button class="btn" data-gift="${f.id}" title="Gift Embers">${icon('gift')} Gift</button><button class="btn" data-chat="${f.id}">Chat${friends.unread.get(f.id) ? ` <span class="newtag">${friends.unread.get(f.id)}</span>` : ''}</button><button class="btn x" data-rm="${f.id}" title="Remove friend">×</button></div>${chatWith === f.id ? chatHTML(f) : ''}`; }).join('') : '<p class="hint">No friends yet. Send them your code, or add theirs above.</p>'}
    <p class="hint">${canInvite ? 'You are in a lobby: invite online friends straight in.' : 'Host or join an Online Match to invite friends into your lobby. Friends in a lobby can be joined directly.'}</p>`;
  const B = $('friends-body');
  $('fr-copy').onclick = async () => { try { await navigator.clipboard.writeText(fmtCode(friends.id)); toast('Friend code copied'); } catch { toast(fmtCode(friends.id)); } };
  $('fr-send').onclick = () => { const err = friends.request($('fr-code').value); if (err) toast(err); else { toast('Friend request sent'); sound.play('click'); } };
  B.querySelectorAll('[data-acc]').forEach(b => b.onclick = () => { friends.accept(b.dataset.acc); toast('Friend added'); });
  B.querySelectorAll('[data-dec]').forEach(b => b.onclick = () => friends.decline(b.dataset.dec));
  B.querySelectorAll('[data-cancel]').forEach(b => b.onclick = () => friends.cancel(b.dataset.cancel));
  B.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => friends.remove(b.dataset.rm));
  B.querySelectorAll('[data-inv]').forEach(b => b.onclick = () => { friends.invite(b.dataset.inv, lobby.code); toast('Invite sent'); sound.play('click'); });
  B.querySelectorAll('[data-join]').forEach(b => b.onclick = () => { closePanel(); doJoin(b.dataset.join); });
  B.querySelectorAll('[data-gift]').forEach(b => b.onclick = () => giftDialog(b.dataset.gift));
  B.querySelectorAll('[data-chat]').forEach(b => b.onclick = () => { chatWith = chatWith === b.dataset.chat ? null : b.dataset.chat; friends.unread.delete(chatWith); renderFriends(); renderFriendsBadge(); });
  const ci = $('fr-chat-in');
  if (ci) {
    if (draft) ci.value = draft;
    const send = () => { if (friends.say(chatWith, ci.value)) { ci.value = ''; } else if (ci.value.trim()) toast('Not connected to the online relay yet.'); };
    $('fr-chat-send').onclick = send; ci.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') send(); };
    const log = $('fr-chat-log'); log.scrollTop = 1e6; if (chatFocus) ci.focus();
  }
}
friends.on('change', () => { renderFriendsBadge(); renderFriends(); if (lobby && !$('p-lobby').classList.contains('hidden')) renderLobbyInvite(); });
// gifting Embers to a friend: pick an amount, confirm, and they arrive even if the friend is offline
function giftDialog(id) {
  const f = profile.friends.find(x => x.id === id); if (!f) return;
  const have = profile.stats.embers, c = $('invite-card');
  c.innerHTML = `<b>Gift Embers to ${esc(f.name)}</b><small class="gift-have">You have ${price(have)}</small>
    <div class="gift-amts">${[100, 500, 1000, 2500, 5000].map(a => `<button class="btn" data-amt="${a}" ${a > have ? 'disabled' : ''}>${a.toLocaleString()}</button>`).join('')}</div>
    <div class="gift-row"><input id="gift-amt" type="number" min="1" max="${Math.min(have, GIFT_MAX)}" placeholder="Other amount"><button class="btn primary" id="gift-send">Send</button><button class="btn" id="gift-no">Cancel</button></div>`;
  c.classList.remove('hidden');
  const inp = $('gift-amt'); inp.onkeydown = e => e.stopPropagation();
  c.querySelectorAll('[data-amt]').forEach(b => b.onclick = () => { inp.value = b.dataset.amt; c.querySelectorAll('[data-amt]').forEach(x => x.classList.toggle('on', x === b)); });
  $('gift-no').onclick = () => c.classList.add('hidden');
  $('gift-send').onclick = () => {
    const amt = Math.floor(+inp.value || 0);
    if (amt < 1) { toast('Pick how many Embers to send.'); return; }
    if (amt > profile.stats.embers) { toast('You do not have that many Embers.'); return; }
    const err = friends.gift(id, amt);
    if (err) { toast(err); return; }
    profile.stats.embers -= amt; saveProfile(); renderShowcase();
    c.classList.add('hidden'); sound.play('reward');
    toast(`Sent ${amt.toLocaleString()} Embers to ${f.name}${friends.online(id) ? '' : ' (they will get them next time they are online)'}`, 5000);
  };
}
friends.on('gift', (id, name, amount) => {
  profile.stats.embers += amount; saveProfile(); renderShowcase();
  sound.play('reward'); toast(`🎁 ${name} gifted you ${amount.toLocaleString()} Embers!`, 7000);
  if (!$('store').classList.contains('hidden')) renderStore();
});
friends.on('chat', (id, name, text) => { if (chatWith === id && !$('p-friends').classList.contains('hidden')) { friends.unread.delete(id); return; } toast(`${name || 'Friend'}: ${String(text).slice(0, 80)}`, 5000); sound.play('click'); });
friends.on('request', (id, name) => toast(`${name || 'Someone'} sent you a friend request`, 5000));
friends.on('accepted', (id, name) => toast(`${name || 'A player'} accepted your friend request`, 5000));
friends.on('invite', (id, name, code) => {
  const c = $('invite-card');
  c.innerHTML = `<b>${esc(name || 'A friend')}</b> invited you to their lobby<div><button class="btn primary" id="inv-join">Join</button><button class="btn" id="inv-no">Not now</button></div>`;
  c.classList.remove('hidden'); sound.play('click');
  $('inv-no').onclick = () => c.classList.add('hidden');
  $('inv-join').onclick = () => { c.classList.add('hidden'); if (session) { toast('Finish or leave your match first.'); return; } if (lobby) leaveOnline(true); doJoin(code); };
  clearTimeout(c.hideT); c.hideT = setTimeout(() => c.classList.add('hidden'), 30000);
});
$('friends-btn').onclick = () => { sound.init(); sound.play('click'); openPanel('p-friends', 'Friends'); };
// 1.5.3: the leaderboard (trophy button) and collectables found in a match
function myEntry() { if (settings.lb === false) return null; const e = boardEntry(profile, settings.name, levelOf(progOf(profile).xp).lvl, viHas(profile)), C = myCard(); return { ...e, mg: C.mg, mf: C.mf, mo: C.mo, ti: C.ti, av: C.av }; }
$('lb-btn').onclick = () => { sound.init(); sound.play('click'); openPanel('p-lb', 'Leaderboard', true); };
addEventListener('gdbd-coll', e => { const id = e.detail && e.detail.c; if (addColl(profile, id)) toast('New collectable! See it in 3D on your Profile.'); saveProfile(); publishMe(profile, myEntry, true); });
setTimeout(() => { if (settings.lb !== false) publishMe(profile, myEntry, true); }, 8000);
// ---------- weekly awards: Best Survivor and Best Killer of the whole player base ----------
const awards = new Awards(profile, saveProfile, friends);
function awardsHTML() {
  const W = awards.ensureWeek(), next = revealOf(W.w), ms = next - Date.now(), h = Math.max(0, Math.floor(ms / 36e5));
  const when = h >= 24 ? `${Math.floor(h / 24)}d ${h % 24}h` : `${h}h ${Math.max(0, Math.floor(ms / 6e4) % 60)}m`;
  const T = awards.top(3), row = (r, i, k) => `<li class="${r.fid === friends.id ? 'me' : ''}"><i>${i + 1}</i><b>${esc(r.n)}</b><span>${k === 's' ? `${r.se} escape${r.se === 1 ? '' : 's'}` : `${r.kk} kill${r.kk === 1 ? '' : 's'}`}</span></li>`;
  const lastW = Object.keys(profile.awards || {}).map(Number).sort((a, b) => b - a)[0], last = lastW != null ? profile.awards[lastW] : null;
  return `<div class="aw-box"><div class="aw-head"><b>Weekly Awards</b><span>Revealed in ${when} · ${AWARD.prize.toLocaleString()} Embers to each winner</span></div>
    <div class="aw-cols">
      <div><small>Best Survivor (most escapes)</small><ol>${T.s.map((r, i) => row(r, i, 's')).join('') || '<li class="none">Nobody yet</li>'}</ol></div>
      <div><small>Best Killer (most kills)</small><ol>${T.k.map((r, i) => row(r, i, 'k')).join('') || '<li class="none">Nobody yet</li>'}</ol></div>
    </div>
    <p class="hint">Your week: ${W.se} escape${W.se === 1 ? '' : 's'} in ${W.ms} survivor match${W.ms === 1 ? '' : 'es'} · ${W.kk} kill${W.kk === 1 ? '' : 's'} in ${W.mk} killer match${W.mk === 1 ? '' : 'es'}. Ties go to the higher score. ${friends.mq ? '' : 'Connecting to the online relay…'}</p>
    ${last ? `<p class="hint">Last winners: ${last.s ? `Best Survivor <b>${esc(last.s.n)}</b>` : 'no Best Survivor'} · ${last.k ? `Best Killer <b>${esc(last.k.n)}</b>` : 'no Best Killer'}</p>` : ''}</div>`;
}
let awT = 0;
awards.on('live', () => { if ($('p-pass').classList.contains('hidden') || Date.now() - awT < 1500) return; awT = Date.now(); renderPass(true); });
awards.on('reveal', (w, r) => showAwards(w, r));
function showAwards(w, r) {
  closePanel(); sound.play('reward');
  const card = (t, x, stat) => `<div class="aw-card"><small>${t}</small>${x ? `<b>${esc(x.n)}</b><span>${stat}</span>` : '<b>No winner</b><span>nobody qualified this week</span>'}</div>`;
  const A = $('announce');
  A.innerHTML = `<div class="an-bg"></div><div class="an-inner aw-an"><div class="an-kicker">Weekly Awards · week ending ${new Date(revealOf(w)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</div>
    <div class="an-x" style="font-size:clamp(40px,7vw,80px)">The best <span>of the fog</span></div>
    <div class="aw-cards">${card('Best Survivor', r.s, r.s ? `${r.s.se} escapes${r.s.sp ? ` · ${r.s.sp.toLocaleString()} pts` : ""}` : '')}${card('Best Killer', r.k, r.k ? `${r.k.kk} kills${r.k.kp ? ` · ${r.k.kp.toLocaleString()} pts` : ""}` : '')}</div>
    ${r.prize ? `<div class="aw-you">That's you! +${r.prize.toLocaleString()} Embers</div>` : `<p class="hint">Each winner gets ${AWARD.prize.toLocaleString()} Embers. A new week starts now: escape and kill to top the board.</p>`}
    <div class="an-actions"><button class="btn primary big" id="aw-ok">Nice</button></div></div>`;
  A.classList.remove('hidden');
  $('aw-ok').onclick = () => { sound.play('click'); hideAnnounce(); };
  renderShowcase();
}
friends.connect();

// ---------- main loop ----------
let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  const real = Math.min(0.25, Math.max(0, (now - last) / 1000));
  const dt = Math.min(0.05, real);
  last = now;
  try {
    // while the loading screen is up it owns the canvas: the menu and the match wait behind it
    // (an online client still ticks, as that is where its match gets built)
    if (loadingUp()) { if (session && session.tickWhileLoading) session.tick(dt, real); }
    else if (session) session.tick(dt, real);
    else if (moriV) moriV.tick(dt); // (1.7.0: an execution replay is open: it draws with the game's renderer)
    else if (menu) menu.update(dt, renderer);
  } catch (e) { console.error(e); }
}
// Keep the host simulation and its snapshots on schedule between frames and while the tab is in
// the background. Browsers stop requestAnimationFrame and slow main-thread timers to ~1/s in hidden
// tabs (a host alt-tabbing used to freeze everyone); timers inside a Worker are not throttled.
function hostPump() {
  // online hosts only (a bot match simply pauses in the background, as before)
  if (!session || !session.isHost || !session.net || !session.pump) return;
  try { session.pump(0.014); } catch (e) { console.error(e); }
}
try {
  const src = 'setInterval(function(){postMessage(0)},16)';
  const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
  w.onmessage = hostPump;
} catch { setInterval(hostPump, 16); }
addEventListener('resize', () => { if (!session) renderer.setSize(innerWidth, innerHeight); });

const AN_OFFAL = '';
const AN_GB = '';
const AN_GRANNY = `<div class="an-bg granny"></div><div class="an-inner">
  <div class="an-kicker">Fan-made · What it could look like</div>
  <div class="an-banner"><div class="an-img granny-art"></div><div class="an-scan"></div></div>
  <div class="an-x">× <span>DBD</span></div>
  <p class="an-sub">You wake up in her house. Four survivors, seven generators, two exit gates and one Granny. She hears every creak of the floorboards, appears at any generator or hook she likes, <b>Spider Mom</b> crawls the generators looking for you, and Granny can switch bodies with her in an instant. Grandpa takes the shift with his shotgun, and Slendrina comes up from the cellar.</p>
  <ul class="an-list"><li>Killers: <b>Granny</b> (Bat Rush, I Hear You, Creep, Body Swap), <b>Grandpa</b> (Shotgun, Bear Traps), <b>Slendrina</b> (Haunt, Cursed Gaze), <b>Angeline</b> (Yellow Eyes, Lullaby), <b>Nosferatu</b> (Night Leap, Nightfall)</li><li>Survivors: <b>Mara, Eli, June, Tomás</b></li><li>Maps: <b>Granny's House</b>, <b>Granny's Old House</b> · bots or online with friends</li></ul>
  <div class="an-actions"><button class="btn primary big" id="an-play">Play as Survivor</button><button class="btn big" id="an-store">Play as Granny</button><button class="btn" id="an-trailer">Watch Trailer</button><button class="btn" id="an-close">Close</button></div>
  <p class="gb-note">Fan-made. Granny, Grandpa, Slendrina, Angeline and Spider Mom are characters by DVloper; Dead by Daylight is by Behaviour Interactive. Not affiliated with or endorsed by either.</p></div>`;
function showAnnounce(kind = 'offal') {
  closePanel();
  const A = $('announce'); A.innerHTML = kind === 'gb' ? AN_GB : kind === 'granny' ? AN_GRANNY : AN_OFFAL; A.classList.remove('hidden');
  if (kind === 'granny') {
    $('an-store').onclick = () => { sound.play('click'); hideAnnounce(); navActions['play-killer'](); };
    $('an-play').onclick = () => { sound.play('click'); hideAnnounce(); navActions['play-survivor'](); };
    $('an-trailer').onclick = () => { sound.play('click'); hideAnnounce(); showTrailer(() => showAnnounce('granny'), true); };
    $('an-close').onclick = () => { sound.play('click'); hideAnnounce(); };
    profile.seen.granny = true; saveProfile(); return;
  }
  $('an-close').onclick = () => { sound.play('click'); hideAnnounce(); };
  saveProfile(); sound.init(); sound.play('caged');
}
function hideAnnounce() { $('announce').classList.add('hidden'); }

addEventListener('keydown', e => { if (e.key === 'Escape' && !$('announce').classList.contains('hidden')) hideAnnounce(); });
// new chapter: everyone is greeted with its trailer once, then the announcement
{
  loading(true, 'Entering the fog…');
  const t0 = Date.now();
  Promise.race([Promise.all([loadHouse('granny_house', settings.quality === 'low' || settings.quality === 'potato'), loadGranny(), loadGrandpa()]), new Promise(r => setTimeout(r, 30000))])
    // then a few seconds of Granny on screen before the menu
    .then(() => new Promise(r => { const iv = setInterval(() => { const s = sceneShownAt(); if ((s && Date.now() - s > 4500) || Date.now() - t0 > 40000) { clearInterval(iv); r(); } }, 200); }))
    .then(() => { if (!session && !window.__gdHold) loading(false); });
}

startBG();
requestAnimationFrame(loop);
initTouch();
const qj = new URLSearchParams(location.search).get('join');
if (qj) { openPanel('p-online', 'Online Match'); $('join-code').value = qj.toUpperCase(); setTimeout(() => doJoin(qj), 300); }
// ---------- email updates (Buttondown newsletter) ----------
// The address goes straight from this page to Buttondown (double opt-in); the game never stores it.
if (NEWSLETTER && $('news-opt')) {
  $('news-opt').classList.remove('hidden');
  const st = profile.news || {};
  $('news-on').checked = !!st.on; $('news-form').classList.toggle('hidden', !st.on);
  if (st.done) $('news-msg').textContent = 'Subscribed. Check your inbox for the confirmation email if you have not yet.';
  $('news-on').onchange = e => { profile.news = { ...(profile.news || {}), on: e.target.checked }; saveProfile(); $('news-form').classList.toggle('hidden', !e.target.checked); };
  $('news-email').onkeydown = e => e.stopPropagation();
  $('news-send').onclick = async () => {
    const email = $('news-email').value.trim(), msg = $('news-msg');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { msg.textContent = 'That does not look like an email address.'; return; }
    if (!$('news-age').checked) { msg.textContent = 'You need to be 13 or older to sign up.'; return; }
    msg.textContent = 'Subscribing…';
    try {
      await fetch('https://buttondown.com/api/emails/embed-subscribe/' + encodeURIComponent(NEWSLETTER), { method: 'POST', mode: 'no-cors', body: new URLSearchParams({ email, tag: 'game' }) });
      profile.news = { on: true, done: true }; saveProfile(); $('news-email').value = '';
      msg.textContent = 'Almost done: check your inbox and click the confirmation link.';
    } catch { msg.textContent = 'Could not reach the newsletter right now. Try again later.'; }
  };
}
window.__THREE = THREE; // trailer capture tools
window.__nb = { get session() { return session; }, get lobby() { return lobby; }, settings, profile, friends, get awards() { return awards; } };

// ---------- 1.9.1: the front end (menuui.js) ----------
setupMenuUI({ mapImg: MAP_IMG, killers: KILLERS, modes: MODES });
// the title screen, unless you came through an invite link or a test asks for the menu straight away
if (!window.__noTitle && !/[?#&](join|code|room|j|l)=/i.test(location.href) && !session && !lobby) { if (menu) menu.setMode('title'); openTitle({ version: VERSION, onGo: () => { setScene('killer'); if (menu) { menu.flick(); menu.push = .5; } } }); } else enter();
