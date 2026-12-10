// 1.8.0: Granny's Christmas Cup, a speedrun tournament (10-12 Dec 2026). The fastest bot match won as a killer:
// any killer, any mode (not Custom Game), every survivor dead, a full team of bot survivors. The time is the match's
// own clock (S.t: simulated time, so lag or a slow device doesn't help or hurt). Each player's best run is a retained
// MQTT message on grannydbd/v1/cup/xmas26/<friend id> on every relay (net.js publishCup / watchCup), so the board is
// global and needs no server. The prize (a Discord profile effect) goes to players who are in the official Discord:
// the panel gives each player a claim code to post there, which the owner checks against the board.
import { MODES, KILLERS, nowMs, VERSION, DISCORD } from './config.js';
import { MAP_NAMES } from './themes.js';
import { sha256 } from './codes.js';
import { publishCup, watchCup } from './net.js';

export const CUP = {
  id: 'xmas26', name: 'Tournament',
  from: Date.UTC(2026, 11, 10),                 // 10 Dec 2026, 00:00 UTC
  until: Date.UTC(2026, 11, 12, 23, 59),        // 12 Dec 2026, 11:59 PM UTC
  showUntil: Date.UTC(2027, 0, 7),              // the final results stay up until 7 Jan
  prize: 'Discord profile effect', prizeNote: 'of your choice, worth under $8',
  minSec: 20,                                   // anything faster is not a real match
};
export const cupState = (t = nowMs()) => t < CUP.from ? 'soon' : t < CUP.until ? 'live' : t < CUP.showUntil ? 'final' : 'gone';
export const cupOpen = () => cupState() === 'live';

const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const fmtTime = ms => { ms = Math.max(0, ms | 0); const m = Math.floor(ms / 60000), s = Math.floor(ms / 1000) % 60, c = Math.floor(ms / 10) % 100; return `${m}:${String(s).padStart(2, '0')}.${String(c).padStart(2, '0')}`; };
export function fmtLeft(ms) {
  ms = Math.max(0, ms); const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60, s = Math.floor(ms / 1000) % 60;
  return d ? `${d}d ${h}h ${m}m` : h ? `${h}h ${m}m ${String(s).padStart(2, '0')}s` : `${m}m ${String(s).padStart(2, '0')}s`;
}
const kName = id => (KILLERS[id] && KILLERS[id].name) || id;
const gmName = id => (MODES[id] && MODES[id].name) || id;
const DIFF = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };
// a light seal on each entry (the relays are open: this keeps hand-typed entries off the board; the owner still checks
// the winners' claim codes before giving out the prize)
const seal = (id, e) => sha256(`gdbd-cup-${CUP.id}:${id}:${e.ms}:${e.k}:${e.gm}:${e.at}`).slice(0, 12);
export const claimCode = (id, e) => e ? `CUP-${id}-${(e.ms | 0).toString(36).toUpperCase()}-${seal(id, e).slice(0, 6).toUpperCase()}` : '';

export const cupOf = profile => { const c = profile.cup ||= {}; if (c.id !== CUP.id) { profile.cup = { id: CUP.id, runs: 0, best: null }; } return profile.cup; };

// why a match does or doesn't count (null = it counts)
function why(S, me, sess) {
  const o = sess.opts || {};
  if (sess.kind !== 'bots' || o.sandbox) return 'Only bot matches count.';
  if (o.mode === 'custom' || !MODES[o.mode]) return "Custom Game doesn't count: pick any other mode.";
  if (!me || me.role !== 'killer') return 'Play as a killer to set a time.';
  const surv = S.players.filter(p => p.role === 'survivor'), need = MODES[o.mode].survivors || 4;
  if (surv.length < need) return `Play against a full team (${need} survivors) to set a time.`;
  if (surv.some(p => p.outcome === 'escaped')) return 'Every survivor has to die for the time to count.';
  if (!(S.t >= CUP.minSec)) return 'That match was too short to be real.';
  return null;
}
// called at the end of every match. Returns { ms, best, pb, reason } or null outside the tournament
export function cupRecord(profile, S, me, sess) {
  if (!cupOpen()) return null;
  const c = cupOf(profile), r = why(S, me, sess);
  if (r) return { reason: r, best: c.best };
  const o = sess.opts || {};
  const e = { ms: Math.round(S.t * 1000), k: me.char, gm: o.mode, map: sess.map || o.map || '', d: o.survDifficulty || 'normal', at: nowMs() };
  c.runs = (c.runs | 0) + 1;
  const pb = !c.best || e.ms < c.best.ms;
  if (pb) c.best = e;
  return { ms: e.ms, best: c.best, pb };
}
// the entry on the board (the best run only)
export function cupEntry(profile, name, accent) {
  const c = cupOf(profile), b = c.best; if (!b || !profile.fid) return null;
  return { n: String(name).slice(0, 16), ms: b.ms, k: b.k, gm: b.gm, map: b.map, d: b.d, at: b.at, runs: c.runs | 0, acc: accent || '', v: VERSION, sg: seal(profile.fid, b) };
}
export function publishCupEntry(profile, name, accent) { const e = cupEntry(profile, name, accent); if (e && cupOpen()) publishCup(CUP.id, profile.fid, e); }

// ---------------- the board ----------------
let rows = [], stopW = null, tickT = 0;
const clean = E => ({ id: String(E.id).slice(0, 12), n: String(E.n || 'Player').slice(0, 16), ms: +E.ms | 0, k: String(E.k || ''), gm: String(E.gm || ''), map: String(E.map || ''), d: DIFF[E.d] ? E.d : 'normal', at: +E.at || 0, runs: E.runs | 0, acc: /^#[0-9a-f]{3,8}$/i.test(E.acc || '') ? E.acc : '', sg: String(E.sg || '') });
export function boardRows() {
  const best = new Map();
  for (const r of rows.map(clean)) {
    if (!(r.ms >= CUP.minSec * 1000) || r.at < CUP.from || r.at > CUP.until + 5 * 60e3 || !KILLERS[r.k] || !MODES[r.gm] || r.gm === 'custom') continue;
    if (r.sg !== seal(r.id, r)) continue;
    const o = best.get(r.id); if (!o || r.ms < o.ms) best.set(r.id, r);
  }
  return [...best.values()].sort((a, b) => (a.ms - b.ms) || (a.at - b.at));
}
export const myRank = fid => { const i = boardRows().findIndex(r => r.id === fid); return i < 0 ? 0 : i + 1; };
export function watchBoard(onChange) { if (stopW) stopW(); stopW = watchCup(CUP.id, list => { rows = list; onChange && onChange(); }); return () => { if (stopW) { stopW(); stopW = null; } }; }
export function stopBoard() { if (stopW) { stopW(); stopW = null; } clearInterval(tickT); }

// the panel (p-cup): header, countdown, rules, prize + Discord, your best + claim code, the board
export function renderCup(el, profile, ctx) {
  const st = cupState(), c = cupOf(profile), b = c.best, sorted = boardRows(), me = profile.fid, mine = sorted.findIndex(r => r.id === me);
  const endTxt = new Date(CUP.until).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const startTxt = new Date(CUP.from).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const row = (r, i) => `<div class="cup-row ${r.id === me ? 'me' : ''} ${i < 3 ? 'p' + (i + 1) : ''}"><span class="cr-rk">${i < 3 ? `<i class="cup-medal m${i + 1}">${i + 1}</i>` : i + 1}</span>
    <span class="cr-nm" ${r.acc ? `style="color:${r.acc}"` : ''}>${esc(r.n)}</span><span class="cr-k">${esc(kName(r.k))}</span><span class="cr-gm">${esc(gmName(r.gm))}<small>${esc(MAP_NAMES[r.map] || '')}${r.d !== 'normal' ? ' · ' + DIFF[r.d] : ''}</small></span><span class="cr-t">${fmtTime(r.ms)}</span></div>`;
  el.innerHTML = `<div class="cup-head"><span class="cup-trophy" aria-hidden="true"></span><div class="cup-ht"><small>${st === 'live' ? 'Christmas event · live now' : st === 'soon' ? 'Christmas event · starts ' + esc(startTxt) : 'Final results'}</small><h3>${esc(CUP.name)}</h3>
      <p>The fastest bot match wins. Pick <b>any killer</b> and <b>any mode</b>, kill every survivor as fast as you can, and your best time goes on the global board.</p>
      <div class="cup-clock" id="cup-clock">${st === 'live' ? `Ends in <b>${fmtLeft(CUP.until - nowMs())}</b> · ${esc(endTxt)}` : st === 'soon' ? `Starts in <b>${fmtLeft(CUP.from - nowMs())}</b>` : 'The Cup is over. Thanks for playing!'}</div></div></div>
    <div class="cup-grid">
      <div class="cup-box"><h4>Rules</h4><ul>
        <li>Play a bot match as <b>any killer</b>, in <b>any mode</b> (Custom Game doesn't count).</li>
        <li>Every survivor must die: sacrificed, executed or killed. One escape and the run doesn't count.</li>
        <li>Full team only: 4 bot survivors (8 in Two Killers). Any bot difficulty, it shows on the board.</li>
        <li>The time is the match clock, from the first second of play to the last kill. Your best time counts.</li>
        <li>Runs from ${esc(startTxt)} to ${esc(endTxt)} (your local time).</li></ul></div>
      <div class="cup-box prize"><h4>Prize</h4><span class="cup-fx" aria-hidden="true"></span><p>The fastest player wins a <b>${esc(CUP.prize)}</b> ${esc(CUP.prizeNote)}.</p>
        <p class="hint">Only members of the official Discord server can receive it. Join it now and post your claim code in the tournament channel.</p>
        <a class="btn primary cup-dc" href="${DISCORD}" target="_blank" rel="noopener">Join the Discord</a></div>
    </div>
    <div class="cup-you">${b ? `<div><small>Your best</small><b>${fmtTime(b.ms)}</b><span>${esc(kName(b.k))} · ${esc(gmName(b.gm))} · ${esc(MAP_NAMES[b.map] || '')}${mine >= 0 ? ` · <i>#${mine + 1} of ${sorted.length}</i>` : ''}</span></div>
      <div class="cup-code"><small>Claim code (post it in the Discord)</small><code id="cup-code">${esc(claimCode(me, b))}</code><button class="btn" id="cup-copy">Copy</button></div>`
      : `<div><small>Your best</small><b>--:--.--</b><span>${st === 'live' ? `No time yet. ${c.runs ? '' : 'Your first win as a killer against bots sets one.'}` : 'You did not set a time.'}</span></div>`}
      ${st === 'live' ? '<button class="btn primary" id="cup-play">Play as Killer</button>' : ''}</div>
    <h4 class="cup-bt">Global leaderboard</h4>
    <div class="cup-list">${sorted.length ? sorted.slice(0, 100).map(row).join('') : `<p class="hint">${st === 'soon' ? 'The board opens when the Tournament starts.' : 'Looking for times on the relays… Be the first one on the board!'}</p>`}</div>
    ${mine >= 100 ? `<div class="cup-list mine">${row(sorted[mine], mine)}</div>` : ''}
    <p class="hint">${sorted.length} player${sorted.length === 1 ? '' : 's'} on the board. It updates live: the newest best time of every player, from every relay.</p>`;
  const cp = el.querySelector('#cup-copy'); if (cp) cp.onclick = () => { const t = claimCode(me, b); try { navigator.clipboard.writeText(t).then(() => ctx.toast('Claim code copied. Post it in the Discord!'), () => ctx.toast(t, 8000)); } catch { ctx.toast(t, 8000); } };
  const pl = el.querySelector('#cup-play'); if (pl) pl.onclick = () => ctx.play();
  clearInterval(tickT);
  tickT = setInterval(() => {
    const k = document.getElementById('cup-clock'); if (!k || !el.isConnected || el.closest('.hidden')) { clearInterval(tickT); return; }
    const s = cupState(); if (s !== st) { renderCup(el, profile, ctx); return; }
    if (s === 'live') k.innerHTML = `Ends in <b>${fmtLeft(CUP.until - nowMs())}</b> · ${esc(endTxt)}`; else if (s === 'soon') k.innerHTML = `Starts in <b>${fmtLeft(CUP.from - nowMs())}</b>`;
  }, 1000);
}

// the main-menu card
export function cupCardHTML(profile) {
  const st = cupState(), c = cupOf(profile), rk = myRank(profile.fid);
  return `<div class="cup-c"><span class="cup-trophy sm" aria-hidden="true"></span><div class="nc-txt"><span>${st === 'live' ? 'Live · ends in ' + fmtLeft(CUP.until - nowMs()) : st === 'soon' ? 'Starts in ' + fmtLeft(CUP.from - nowMs()) : 'Final results'}</span><b>Tournament</b>
    <small>${c.best ? `Your best ${fmtTime(c.best.ms)}${rk ? ' · #' + rk : ''}` : st === 'live' ? 'Fastest bot match wins · prize on Discord' : 'See who won'}</small></div></div>`;
}

// the announcement when the game starts (every launch while the Cup runs; the results once afterwards)
export function cupAnnounce(profile, save, ctx) {
  const st = cupState();
  if (st === 'gone' || st === 'soon') return false;
  if (st === 'final') { if (profile.cupSeenFinal) return false; profile.cupSeenFinal = 1; save(); }
  if (document.getElementById('cup-ann')) return true;
  const d = document.createElement('div'); d.id = 'cup-ann'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', CUP.name);
  const endTxt = new Date(CUP.until).toLocaleString(undefined, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
  d.innerHTML = `<div class="ca-snow" aria-hidden="true"><i></i><i></i><i></i></div><div class="ca-box"><div class="ca-lights" aria-hidden="true"></div>
    <span class="cup-trophy big" aria-hidden="true"></span><small>${st === 'live' ? 'New · Christmas event · live now' : 'Final results'}</small><h2>${esc(CUP.name)}</h2>
    ${st === 'live' ? `<p class="ca-lead">Win a bot match <b>as fast as you can</b>. Any killer, any mode: kill every survivor and your time goes on the <b>global leaderboard</b>.</p>
    <div class="ca-facts"><div><b>10 – 12 Dec</b><span>Ends ${esc(endTxt)}</span></div><div><b>${esc(CUP.prize)}</b><span>worth under $8 · for the winner · Discord members only</span></div></div>
    <p class="ca-clock" id="ca-clock">Ends in <b>${fmtLeft(CUP.until - nowMs())}</b></p>`
    : '<p class="ca-lead">The Tournament is over. See the final leaderboard and who takes the prize.</p>'}
    <div class="ca-btns"><button class="btn primary big" id="ca-go">${st === 'live' ? 'Enter the Tournament' : 'See the results'}</button><a class="btn" id="ca-dc" href="${DISCORD}" target="_blank" rel="noopener">Join the Discord</a><button class="btn ghost" id="ca-x">Later</button></div></div>`;
  document.body.appendChild(d);
  const close = () => { clearInterval(t); d.classList.add('out'); setTimeout(() => d.remove(), 300); };
  const t = setInterval(() => { const k = document.getElementById('ca-clock'); if (!k) return clearInterval(t); k.innerHTML = `Ends in <b>${fmtLeft(CUP.until - nowMs())}</b>`; }, 1000);
  d.querySelector('#ca-go').onclick = () => { close(); ctx.open(); };
  d.querySelector('#ca-x').onclick = close;
  d.onclick = e => { if (e.target === d) close(); };
  addEventListener('keydown', function k(e) { if (e.key === 'Escape' && d.isConnected) { close(); removeEventListener('keydown', k, true); } }, true);
  return true;
}
