'use strict';
/* De spelleider is de "motor" van de show: houdt de stand bij, praat met de telefoons
   (via de live server) en met het presentatiescherm (via een venster-kanaal in dezelfde browser). */
injectDefs();
const qid = new URLSearchParams(location.search).get('id');
let Q, STEPS, G, client = null, T = null;
const bc = new BroadcastChannel('bmo-show');
const live = { geluid: true, praat: true, spots: null };
const strokes = {}; // tekeningen per onderdeel (alleen in geheugen)
let feed = []; // laatste foute gokken bij tekenen
const miniTimers = [];

const now = () => Date.now();
const gkey = () => 'bmo-game-' + qid;
function saveG() { try { localStorage.setItem(gkey(), JSON.stringify(G)) } catch (e) { } }
function newGame(room) { return { room: room || randomRoom(), bidx: 0, step: 0, players: {}, resp: {}, scored: {}, reveal: {}, adj: {}, drawers: {}, drawn: [], mini: {}, buzz: {}, perm: {}, locked: {}, kicked: [], stepStart: now(), timerEnd: null, auto: true } }

async function init() {
  Q = qid && await DB.get('quizzes', qid);
  if (!Q) { document.body.innerHTML = '<div class="wrap"><div class="card">Deze show is niet gevonden. <a href="index.html">Terug</a></div></div>'; return }
  fixQuiz(Q); STEPS = buildSteps(Q);
  live.geluid = Q.show.geluid; live.praat = Q.show.praat; live.spots = Q.show.spots;
  $('#tgSnd').setAttribute('aria-pressed', live.geluid); $('#tgSnd').textContent = live.geluid ? 'Geluid aan' : 'Geluid uit';
  $('#tgTalk').setAttribute('aria-pressed', live.praat); $('#tgTalk').textContent = live.praat ? 'Momo praat' : 'Momo zwijgt';
  $('#qname').textContent = Q.name;
  try { G = JSON.parse(localStorage.getItem(gkey())) } catch (e) { G = null }
  if (!G || !G.room) G = newGame();
  G.step = clamp(G.step || 0, 0, STEPS.length - 1); G.buzz = G.buzz || {}; G.perm = G.perm || {}; if (G.auto == null) G.auto = true;
  $('#pvf').src = 'show.html?preview=1&id=' + encodeURIComponent(qid);
  fitPreview(); addEventListener('resize', fitPreview);
  drawAll(); drawAuto();
  connect();
  T = setInterval(tick, 250);
}
function fitPreview() { const w = $('#pv').clientWidth; $('#pvf').style.transform = `scale(${w / 1280})` }

/* ---------- verbinding ---------- */
function setNet(s) { $('#net').className = 'dot ' + s; $('#nett').textContent = { online: 'live verbonden', offline: 'offline', verbinden: 'verbinden…', fout: 'verbindingsfout' }[s] || s }
async function connect() {
  setNet('verbinden');
  const order = [G.bidx, ...BROKERS.map((_, i) => i).filter(i => i !== G.bidx)];
  let res = null;
  if (brokerOverride()) res = await connectFirstWorking(setNet);
  else for (const i of order) {
    const c = connectBroker(i, {});
    const ok = await new Promise(r => { const t = setTimeout(() => r(false), 8000); c.once('connect', () => { clearTimeout(t); r(true) }) });
    if (ok) { res = { client: c, idx: i }; c.on('connect', () => { setNet('online'); c.subscribe(topicBase(G.room) + 'in'); c.subscribe(topicBase(G.room) + 'd'); publish(true) }); c.on('offline', () => setNet('offline')); c.on('reconnect', () => setNet('verbinden')); setNet('online'); break }
    c.end(true);
  }
  if (!res) { setNet('fout'); toast('Geen verbinding met de live server. Check het internet; ik probeer het opnieuw.'); setTimeout(connect, 5000); return }
  client = res.client; G.bidx = res.idx; saveG();
  client.subscribe(topicBase(G.room) + 'in'); client.subscribe(topicBase(G.room) + 'd');
  client.on('message', onMsg);
  drawJoin(); publish(true);
}
function drawJoin() {
  const u = joinURL(G.room, G.bidx);
  $('#room').textContent = G.room; $('#jurl').textContent = u; $('#qr').innerHTML = qrSVG(u);
  $('#copy').onclick = () => { navigator.clipboard?.writeText(u).then(() => toast('Link gekopieerd'), () => toast(u)) };
}
function send(pid, msg) { if (client && client.connected) client.publish(topicBase(G.room) + 'u/' + pid, JSON.stringify(msg)) }

/* ---------- berichten van telefoons ---------- */
function onMsg(topic, buf) {
  let m; try { m = JSON.parse(buf.toString()) } catch (e) { return }
  if (!m || typeof m !== 'object' || typeof m.pid !== 'string' || m.pid.length > 40) return;
  if (topic.endsWith('/d') || m.type === 'draw') return onDraw(m);
  const P = G.players[m.pid], st = STEPS[G.step];
  if (m.type === 'join') {
    if (G.kicked.includes(m.pid)) { send(m.pid, { kicked: true }); return }
    let name = String(m.name || '').trim().slice(0, 16) || 'Speler';
    const taken = Object.values(G.players).filter(p => p.id !== m.pid).map(p => p.name.toLowerCase());
    let n = name, k = 2; while (taken.includes(n.toLowerCase())) n = name + ' ' + k++;
    const color = /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : PCOL[Object.keys(G.players).length % PCOL.length];
    const isNew = !P;
    G.players[m.pid] = Object.assign(P || { id: m.pid, joined: now() }, { name: n, color, seen: now() });
    send(m.pid, { joined: true, name: n });
    if (isNew) { fx('plop'); AUTO.lastJoin = now() }
    changed(); return;
  }
  if (!P) { send(m.pid, { rejoin: true }); return }
  P.seen = now();
  if (m.type === 'hb') { return }
  if (m.key !== st.key) return; // antwoord voor een ander onderdeel
  const key = st.key, R = (G.resp[key] = G.resp[key] || {});
  const ms = now() - G.stepStart;
  if (st.t === 'vraag' || st.t === 'stemmen') {
    if (G.locked[key]) { send(m.pid, { ack: key, late: true }); return }
    if (R[m.pid]) { send(m.pid, { ack: key }); return }
    let v = m.v;
    const it = item(st);
    if (st.t === 'stemmen') { v = Number(v); const mo = Q.finale.moments[v]; if (!mo) return; if (norm(mo.star) && norm(mo.star) === norm(P.name)) { send(m.pid, { ack: key, err: 'Niet op je eigen moment stemmen!' }); return } }
    else {
      const k = itemKind(round(st), it);
      if (k === 'wie') { if (!G.players[v]) return }
      else if (k === 'getal') { v = Number(String(v).replace(',', '.')); if (!isFinite(v)) return }
      else if (k === 'open') { v = String(v || '').trim().slice(0, 60); if (!v) return }
      else if (k === 'volgorde') { if (!Array.isArray(v) || v.length !== it.a.length) return; v = v.map(Number); if (new Set(v).size !== v.length || v.some(x => !(x >= 0 && x < it.a.length))) return }
      else { v = Number(v); if (!(v >= 0 && v < itemAnswers(round(st), it).length)) return }
    }
    R[m.pid] = { v, ms };
    send(m.pid, { ack: key });
    fx('tick'); changed();
    if (Object.keys(R).length >= onlinePlayers().length && onlinePlayers().length) lockNow();
    return;
  }
  if (st.t === 'buzzer') {
    const B = buzzOf(key);
    if (m.type !== 'ans') return;
    if (G.locked[key] || B.winner) { send(m.pid, { ack: key, late: true }); return }
    const tries = B.tries[m.pid] || 0; if (tries >= BUZZ_TRIES) { send(m.pid, { ack: key, ok: false, left: 0 }); return }
    const g = String(m.v || '').trim().slice(0, 60); if (!g) return;
    B.tries[m.pid] = tries + 1;
    if (acceptList(item(st)).some(a => guessOk(g, a))) {
      B.winner = m.pid; B.wv = g; B.ms = ms; G.scored[key] = { [m.pid]: Number(round(st).points) || 500 };
      G.locked[key] = true; G.timerEnd = null; send(m.pid, { ack: key, ok: true }); fx('goed'); fx('applaus');
    } else {
      B.wrong.push({ pid: m.pid, v: g }); B.wrong = B.wrong.slice(-12);
      send(m.pid, { ack: key, ok: false, left: BUZZ_TRIES - tries - 1 }); fx('fout');
      const on = onlinePlayers(); if (on.length && on.every(p => (B.tries[p.id] || 0) >= BUZZ_TRIES)) lockNow();
    }
    changed(); return;
  }
  if (st.t === 'teken') {
    if (G.locked[key] || m.pid === G.drawers[key] || (R[m.pid] && R[m.pid].ok)) return;
    const word = item(st).word, g = String(m.v || '').trim().slice(0, 40); if (!g) return;
    if (guessOk(g, word)) { R[m.pid] = { v: g, ms, ok: true }; send(m.pid, { ack: key, ok: true }); fx('goed'); changed(); const guessers = onlinePlayers().filter(p => p.id !== G.drawers[key]); if (guessers.length && guessers.every(p => R[p.id] && R[p.id].ok)) lockNow() }
    else { send(m.pid, { ack: key, ok: false }); feed.push({ name: P.name, color: P.color, g }); feed = feed.slice(-6); toShow() }
    return;
  }
  if (st.t === 'mini') {
    const M = G.mini[key]; if (!M) return;
    const cat = MINIGAMES[M.game].cat;
    const okPhase = M.phase === 'go' || (M.game === 'reactie' && M.phase === 'wacht') || (cat === 'hold' && M.phase === 'eind' && m.held != null);
    if (!okPhase) return;
    const r = (M.res[m.pid] = M.res[m.pid] || {});
    if (cat === 'prog') { if (r.done != null) return; r.prog = clamp(Number(m.prog) || 0, 0, 100); if (r.prog >= 100) { r.done = now() - M.goAt; fx('knal') } }
    if (cat === 'cnt') { r.n = clamp(Math.floor(Number(m.n) || 0), 0, 999) }
    if (M.game === 'reactie') { if (r.ms != null || r.vals) return; if (m.vals || M.phase === 'wacht') { r.vals = true } else { r.ms = clamp(Number(m.ms) || 9999, 60, 9999) } }
    if (M.game === 'stopklok') { if (r.ms != null) return; r.ms = clamp(Math.round(Number(m.ms)), 0, 99999); if (!isFinite(r.ms)) r.ms = 99999 }
    if (M.game === 'onthoud') { if (r.ms != null || r.vals) return; if (m.fail) r.vals = true; else r.ms = clamp(Math.round(Number(m.ms)) || 99999, 100, 99999) }
    if (cat === 'hold') { if (r.held != null) return; if (m.start) r.holding = 1; if (m.held != null) { r.held = clamp(Math.round(Number(m.held)) || 0, 0, 600000); r.holding = 0 } }
    changedSoft();
    const on = onlinePlayers(); if (!on.length) return;
    const fin = x => x && (cat === 'prog' ? x.done != null : cat === 'ms' ? (x.ms != null || x.vals) : cat === 'hold' ? x.held != null : false);
    if (cat !== 'cnt' && on.every(p => fin(M.res[p.id]))) endMini();
  }
}
function onDraw(m) {
  const st = STEPS[G.step]; if (st.t !== 'teken' || m.key !== st.key || m.pid !== G.drawers[st.key]) return;
  const L = (strokes[st.key] = strokes[st.key] || []);
  if (m.clear) L.length = 0;
  else if (Array.isArray(m.s)) { const seg = { id: String(m.id).slice(0, 20), c: /^#[0-9a-f]{6}$/i.test(m.c) ? m.c : '#1d1838', w: clamp(Number(m.w) || 6, 2, 40), s: m.s.slice(0, 400).map(Number) }; L.push(seg) }
  bc.postMessage({ type: 'draw', key: st.key, m: m.clear ? { clear: true } : L[L.length - 1] });
}

/* ---------- hulpjes ---------- */
const round = st => st.r != null ? Q.rounds[st.r] : null;
const item = st => st.r != null && st.i != null ? Q.rounds[st.r].items[st.i] : null;
function buzzOf(key) { const B = (G.buzz[key] = G.buzz[key] || {}); B.tries = B.tries || {}; B.wrong = B.wrong || []; B.winner = B.winner || null; return B }
const onlinePlayers = () => Object.values(G.players).filter(p => now() - (p.seen || 0) < 30000);
function score(pid) { let s = G.adj[pid] || 0; for (const k in G.scored) s += (G.scored[k][pid] || 0); return s }
const playersPub = () => Object.values(G.players).sort((a, b) => a.joined - b.joined).map(p => ({ id: p.id, name: p.name, color: p.color, score: score(p.id), on: now() - (p.seen || 0) < 30000 ? 1 : 0 }));
const r10 = v => Math.round(v / 10) * 10;
const leftSec = () => G.timerEnd && !G.locked[STEPS[G.step].key] ? Math.max(0, Math.ceil((G.timerEnd - now()) / 1000)) : null;

/* ---------- uitslagen berekenen ---------- */
function rankPts(list, max) { // list al gesorteerd, beste eerst; [{pid, val}]
  const f = [1, .6, .3]; const out = {}; let place = 0;
  list.forEach((x, i) => { if (i > 0 && x.val !== list[i - 1].val) place = i; out[x.pid] = r10(max * (f[place] ?? .1)) });
  return out;
}
function compute(st) {
  const key = st.key, R = G.resp[key] || {}, r = round(st), it = item(st), max = Number(r?.points) || 1000;
  const pts = {}, res = {}; let reveal = {};
  const K = r && it ? itemKind(r, it) : null, T = (Number(it && it.t) || 20) * 1000;
  const speed = x => clamp(1 - x.ms / T, 0, 1);
  const fastest = () => Object.entries(pts).filter(([, p]) => p > 0).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([pid, p]) => ({ pid, pts: p }));
  if (st.t === 'uitslag' && K === 'buzzer') {
    const B = buzzOf(key);
    Object.keys(B.tries).forEach(pid => res[pid] = { ok: false, pts: 0 });
    if (B.winner) { pts[B.winner] = max; res[B.winner] = { ok: true, pts: max } }
    reveal = { ans: acceptList(it)[0] || it.ans || '', winner: B.winner || null, wv: B.wv || '' };
  } else if (st.t === 'uitslag' && K === 'open') {
    const acc = acceptList(it);
    for (const [pid, x] of Object.entries(R)) { const ok = acc.some(a => guessOk(x.v, a)); pts[pid] = ok ? r10(max * (.5 + .5 * speed(x))) : 0; res[pid] = { ok, pts: pts[pid], v: x.v } }
    reveal = { ans: acc[0] || '', fast: fastest(), wrong: Object.entries(R).filter(([pid]) => !res[pid].ok).slice(0, 6).map(([pid, x]) => ({ pid, v: x.v })) };
  } else if (st.t === 'uitslag' && K === 'volgorde') {
    const n = it.a.length;
    for (const [pid, x] of Object.entries(R)) { const pos = x.v.filter((v, i) => v === i).length; const ok = pos === n; pts[pid] = ok ? r10(max * (.5 + .5 * speed(x))) : r10(max * .4 * pos / n); res[pid] = { ok, pts: pts[pid], pos } }
    reveal = { fast: fastest(), perfect: Object.values(res).filter(x => x.ok).length };
  } else if (st.t === 'uitslag' && K === 'nooit') {
    const wel = Object.keys(R).filter(pid => R[pid].v === 0), nooit = Object.keys(R).filter(pid => R[pid].v === 1);
    let win = []; if (wel.length && nooit.length) win = wel.length < nooit.length ? wel : nooit.length < wel.length ? nooit : [];
    const half = wel.length && wel.length === nooit.length;
    for (const pid of Object.keys(R)) { pts[pid] = win.includes(pid) ? max : half ? r10(max / 2) : 0; res[pid] = { ok: pts[pid] > 0, pts: pts[pid], v: R[pid].v } }
    reveal = { wel, nooit, min: win.length ? (win === wel ? 0 : 1) : -1 };
  } else if (st.t === 'uitslag' && r.type === 'wie') {
    const tally = {}; Object.values(R).forEach(x => tally[x.v] = (tally[x.v] || 0) + 1);
    const best = Math.max(0, ...Object.values(tally));
    const top = Object.keys(tally).filter(k => tally[k] === best && best > 0);
    for (const [pid, x] of Object.entries(R)) { const ok = top.includes(x.v); pts[pid] = ok ? max : 0; res[pid] = { ok, pts: pts[pid] } }
    reveal = { tally: Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([pid, n]) => ({ pid, n })), top: top.map(k => G.players[k]?.name || '?'), topIds: top };
  } else if (st.t === 'uitslag' && K === 'getal') {
    const list = Object.entries(R).map(([pid, x]) => ({ pid, val: Math.abs(x.v - it.n), v: x.v })).sort((a, b) => a.val - b.val);
    Object.assign(pts, rankPts(list, max));
    list.forEach(x => res[x.pid] = { ok: pts[x.pid] >= max * .3, pts: pts[x.pid], v: x.v });
    reveal = { n: it.n, rank: list.slice(0, 5).map(x => ({ pid: x.pid, v: x.v, pts: pts[x.pid] })) };
  } else if (st.t === 'uitslag') {
    const dist = itemAnswers(r, it).map(() => 0);
    for (const [pid, x] of Object.entries(R)) { dist[x.v]++; const ok = x.v === it.c; pts[pid] = ok ? r10(max * (.5 + .5 * speed(x))) : 0; res[pid] = { ok, pts: pts[pid] } }
    reveal = { c: it.c, dist, fast: fastest() };
  } else if (st.t === 'mini-uitslag') {
    const M = G.mini[key] || { res: {}, game: it.game }; let list = []; const cat = MINIGAMES[M.game].cat;
    const E = Object.entries(M.res);
    if (cat === 'prog') list = E.filter(([, x]) => x.done != null || x.prog > 0).map(([pid, x]) => ({ pid, val: x.done != null ? x.done : 1e6 + (100 - (x.prog || 0)) * 1000 }));
    if (cat === 'cnt') list = E.filter(([, x]) => x.n > 0).map(([pid, x]) => ({ pid, val: -x.n }));
    if (cat === 'ms') list = E.filter(([, x]) => x.ms != null).map(([pid, x]) => ({ pid, val: x.ms }));
    if (cat === 'hold') list = E.filter(([, x]) => x.held != null).map(([pid, x]) => ({ pid, val: -x.held }));
    list.sort((a, b) => a.val - b.val);
    Object.assign(pts, rankPts(list, max));
    list.forEach((x, i) => res[x.pid] = { ok: i < 3, pts: pts[x.pid], place: i + 1 });
    Object.entries(M.res).forEach(([pid, x]) => { if (x.vals) res[pid] = { ok: false, pts: 0, vals: true } });
    const sec = (v, d = 1) => (v / 1000).toFixed(d).replace('.', ',') + ' s';
    const fmt = x => cat === 'prog' ? (x.val < 1e6 ? sec(x.val) : Math.round(100 - (x.val - 1e6) / 1000) + '%') : cat === 'cnt' ? (-x.val) + ' ' + MINIGAMES[M.game].unit : cat === 'hold' ? sec(-x.val) : M.game === 'stopklok' ? (x.val === 0 ? 'precies!' : sec(x.val, 2) + ' ernaast') : M.game === 'onthoud' ? sec(x.val) : x.val + ' ms';
    reveal = { game: M.game, rank: list.slice(0, 8).map(x => ({ pid: x.pid, name: G.players[x.pid]?.name, txt: fmt(x), pts: pts[x.pid] })) };
  } else if (st.t === 'teken-uitslag') {
    const T = (Number(it.t) || 60) * 1000; let n = 0;
    for (const [pid, x] of Object.entries(R)) if (x.ok) { n++; pts[pid] = r10(max * (.4 + .6 * clamp(1 - x.ms / T, 0, 1))); res[pid] = { ok: true, pts: pts[pid] } }
    const d = G.drawers[key]; if (d) { pts[d] = Math.min(max, n * r10(max * .25)); res[d] = { ok: n > 0, pts: pts[d], drew: true } }
    reveal = { word: it.word, n, drawer: d, list: Object.entries(R).filter(([, x]) => x.ok).sort((a, b) => a[1].ms - b[1].ms).map(([pid]) => ({ pid, pts: pts[pid] })) };
  } else if (st.t === 'envelop' || st.t === 'winnaar') {
    const tally = Q.finale.moments.map(() => 0); Object.values(R).forEach(x => tally[x.v]++);
    const best = Math.max(0, ...tally), win = best > 0 ? tally.map((n, i) => n === best ? i : -1).filter(i => i >= 0) : [];
    for (const [pid, x] of Object.entries(R)) if (win.includes(x.v)) { pts[pid] = (pts[pid] || 0) + Number(Q.finale.bonusVoter || 0); res[pid] = { ok: true, pts: pts[pid], voter: true } }
    win.forEach(i => { const star = Object.values(G.players).find(p => norm(p.name) && norm(p.name) === norm(Q.finale.moments[i].star)); if (star) { pts[star.id] = (pts[star.id] || 0) + Number(Q.finale.bonusStar || 0); res[star.id] = { ok: true, pts: pts[star.id], star: true } } });
    const w = win.length ? Q.finale.moments[win[0]] : null;
    reveal = { tally, win, winner: w ? { title: win.map(i => Q.finale.moments[i].title).join(' én '), star: win.map(i => Q.finale.moments[i].star).filter(Boolean).join(' en '), i: win[0] } : null };
    if (st.t === 'envelop') return; // envelop toont nog niks, punten pas bij winnaar
  } else return;
  G.scored[key] = pts; G.reveal[key] = Object.assign(reveal, { res });
}

/* ---------- stappen ---------- */
function go(i) {
  i = clamp(i, 0, STEPS.length - 1);
  miniTimers.splice(0).forEach(clearTimeout);
  const prevKey = STEPS[G.step].key;
  G.step = i; G.stepStart = now(); G.timerEnd = null; feed = []; AUTO.readyAt = null;
  const st = STEPS[i], it = item(st);
  if (st.t === 'vraag' || st.t === 'stemmen' || st.t === 'teken' || st.t === 'buzzer') {
    if (!(st.t === 'buzzer' && G.buzz[st.key] && G.buzz[st.key].winner)) G.locked[st.key] = false;
    const secs = st.t === 'stemmen' ? Number(Q.finale.voteTime) || 30 : Number(it.t) || 20;
    G.timerEnd = now() + secs * 1000 + (st.t === 'vraag' ? 1500 : 0);
    if (st.t === 'vraag' && itemKind(round(st), it) === 'volgorde' && !G.perm[st.key]) { const a = it.a.map((_, i) => i); do { a.sort(() => Math.random() - .5) } while (a.length > 1 && a.every((v, i) => v === i)); G.perm[st.key] = a }
    if (st.t === 'teken') { if (!G.drawers[st.key] || !G.players[G.drawers[st.key]]) pickDrawer(st); strokes[st.key] = []; delete G.resp[st.key] }
  }
  if (st.t === 'mini') startMini(st);
  if (['uitslag', 'mini-uitslag', 'teken-uitslag', 'envelop', 'winnaar'].includes(st.t)) { if (G.locked[st.key] === false) G.locked[st.key] = true; compute(st) }
  if (st.t === 'mini-uitslag' && G.mini[st.key]) G.mini[st.key].phase = 'eind';
  saveG(); drawAll(); publish(true, true);
}
function pickDrawer(st) {
  const it = item(st), on = onlinePlayers(); if (!on.length) { G.drawers[st.key] = null; return }
  const byName = it.drawer && on.find(p => norm(p.name) === norm(it.drawer));
  let pool = on.filter(p => !G.drawn.includes(p.id)); if (!pool.length) { G.drawn = []; pool = on }
  const d = byName || pool[Math.floor(Math.random() * pool.length)];
  G.drawers[st.key] = d.id; if (!G.drawn.includes(d.id)) G.drawn.push(d.id);
}
function startMini(st) {
  const it = item(st), key = st.key;
  const M = G.mini[key] = { game: it.game, phase: 'klaar', res: {}, goAt: null };
  delete G.resp[key];
  const secs = Number(it.t) || MINIGAMES[it.game].t || 15;
  if (it.game === 'onthoud') {
    M.seq = Array.from({ length: 5 }, () => Math.floor(Math.random() * 4));
    const showMs = M.seq.length * 900 + 800;
    miniTimers.push(setTimeout(() => { M.phase = 'toon'; changed() }, 3000));
    miniTimers.push(setTimeout(() => { M.phase = 'go'; M.goAt = now(); G.timerEnd = now() + secs * 1000; changed() }, 3000 + showMs));
  } else if (it.game === 'reactie') {
    miniTimers.push(setTimeout(() => { M.phase = 'wacht'; changed() }, 3000));
    miniTimers.push(setTimeout(() => { if (M.phase !== 'wacht') return; M.phase = 'go'; M.goAt = now(); fx('flits'); changed(); miniTimers.push(setTimeout(endMini, 5000)) }, 3000 + 2500 + Math.random() * 3500));
  } else {
    miniTimers.push(setTimeout(() => { M.phase = 'go'; M.goAt = now(); G.timerEnd = now() + secs * 1000; changed() }, 3000));
  }
}
function endMini() { const st = STEPS[G.step]; const M = G.mini[st.key]; if (!M || M.phase === 'eind') return; M.phase = 'eind'; G.timerEnd = null; fx('tijd'); changed(); }
function lockNow() { const st = STEPS[G.step]; if (!st.key) return; if (st.t === 'mini') return endMini(); if (G.locked[st.key]) return; G.locked[st.key] = true; G.timerEnd = null; fx('tijd'); changed() }
/* ---------- automatisch doorlopen ---------- */
const AUTO = { readyAt: null, lastJoin: 0, talk: false, talkAt: 0, talkEnd: 0, media: false, mediaEnd: 0, showOn: false };
const HOLD = { start: 1500, opening: 2500, lobby: 0, uitleg: 2500, ronde: 3500, vraag: 2500, buzzer: 3000, stemmen: 2500, teken: 2500, mini: 3000, uitslag: 6500, 'mini-uitslag': 6500, 'teken-uitslag': 6500, stand: 8000, finale: 3500, moment: 7000, envelop: 4500, winnaar: 9000, eind: 9000, beker: 10000 };
function autoState() { // geeft [klaar?, uitleg als we wachten]
  const st = STEPS[G.step], key = st.key, el = now() - G.stepStart, it = item(st);
  switch (st.t) {
    case 'start': return [AUTO.showOn, 'Klik op het tv-scherm op “Start de show”'];
    case 'lobby': { const n = Object.keys(G.players).length; if (!n) return [false, 'Wacht tot er iemand meedoet']; const t = Math.max(30000 - el, 20000 - (now() - AUTO.lastJoin)); return [t <= 0, `Wacht op meer spelers (nog ${Math.ceil(t / 1000)} s)`] }
    case 'vraag': case 'stemmen': case 'teken': case 'buzzer': return [!!G.locked[key], 'Wacht tot iedereen klaar is of de tijd om is'];
    case 'mini': return [G.mini[key] && G.mini[key].phase === 'eind', 'Minigame loopt'];
    case 'moment': { const m = Q.finale.moments[st.i]; if (m && m.mtype === 'video' && AUTO.showOn) { const done = AUTO.mediaEnd > G.stepStart || el > 180000 || (!AUTO.media && el > 15000); return [done, 'Video speelt'] } return [true, ''] }
    case 'aftellen': return [false, 'Laatste stap'];
    default: return [true, ''];
  }
}
function autoTick() {
  const el = $('#autoinfo');
  if (!G.auto) { if (el) el.textContent = 'Automatisch staat uit: klik zelf op Volgende'; return }
  if (G.step >= STEPS.length - 1) { if (el) el.textContent = 'Einde van de show'; return }
  const [ready, why] = autoState();
  if (!ready) { AUTO.readyAt = null; if (el) el.textContent = why; return }
  if (AUTO.readyAt == null) AUTO.readyAt = now();
  const st = STEPS[G.step];
  const talking = AUTO.talk && now() - AUTO.talkAt < 45000;
  const at = Math.max(AUTO.readyAt + (HOLD[st.t] ?? 3000), AUTO.talkEnd + 1200);
  if (talking) { if (el) el.textContent = 'Momo is aan het praten…'; return }
  const left = Math.ceil((at - now()) / 1000);
  if (left > 0) { if (el) el.textContent = `Volgende stap over ${left} s`; return }
  go(G.step + 1);
}
function tick() {
  const st = STEPS[G.step];
  if (G.timerEnd && now() >= G.timerEnd) { if (st.t === 'mini') endMini(); else lockNow() }
  autoTick();
  $('#ttime') && ($('#ttime').textContent = leftSec() ?? '–');
}
let lastSoft = 0, softT = null;
function changed() { saveG(); drawAll(); publish() }
function changedSoft() { if (now() - lastSoft > 300) { lastSoft = now(); changed() } else if (!softT) softT = setTimeout(() => { softT = null; lastSoft = now(); changed() }, 300) }

/* ---------- versturen ---------- */
function pubState() {
  const st = STEPS[G.step], r = round(st), it = item(st);
  const P = { v: 1, qid, room: G.room, b: G.bidx, theme: Q.show.theme, n: G.step, total: STEPS.length, t: st.t, key: st.key || null, name: Q.name, year: Q.year, players: playersPub(), left: leftSec(), locked: !!(st.key && G.locked[st.key]), at: now() };
  if (r) P.round = { nr: st.r + 1, of: Q.rounds.length, title: r.title, type: r.type, points: r.points };
  const kind = r && it ? itemKind(r, it) : null;
  if (st.t === 'vraag') {
    P.item = { q: it.q, t: it.t, kind };
    if (kind === 'keuze' || kind === 'nooit') P.item.a = itemAnswers(r, it);
    if (kind === 'volgorde') { const pm = G.perm[st.key] || it.a.map((_, i) => i); P.item.a = pm.map(i => it.a[i]); P.item.perm = pm }
    if (kind === 'open' && it.hint) P.item.hint = it.hint;
    if (it.media) P.item.media = 1;
  }
  if (st.t === 'buzzer') { const B = buzzOf(st.key); P.item = { q: it.q, t: it.t, kind }; P.buzz = { winner: B.winner, wv: B.winner ? (acceptList(it)[0] || B.wv) : null, tries: B.tries, wrong: B.wrong.slice(-8), max: BUZZ_TRIES } }
  if (st.t === 'vraag' || st.t === 'stemmen' || st.t === 'teken') P.answered = Object.keys(G.resp[st.key] || {}).filter(pid => st.t !== 'teken' || G.resp[st.key][pid].ok);
  if (st.t === 'teken') { P.drawer = G.drawers[st.key] || null; P.word = it.word; P.item = { t: it.t } }
  if (st.t === 'mini' || st.t === 'mini-uitslag') { const M = G.mini[st.key] || { game: it.game, phase: 'eind', res: {} }; P.mini = { game: it.game, phase: M.phase, res: M.res }; if (M.seq && M.phase !== 'klaar') P.mini.seq = M.seq }
  if (['uitslag', 'mini-uitslag', 'teken-uitslag', 'winnaar'].includes(st.t)) P.reveal = G.reveal[st.key] || null;
  if (st.t === 'uitslag') { P.item = { q: it.q, kind }; if (kind === 'keuze' || kind === 'nooit' || kind === 'volgorde') P.item.a = itemAnswers(r, it); if (kind === 'getal') P.item.n = it.n }
  if (['finale', 'moment', 'stemmen', 'envelop', 'winnaar'].includes(st.t)) { P.finale = { title: Q.finale.title, moments: Q.finale.moments.map(m => ({ title: m.title, star: m.star })) }; if (st.t === 'moment') P.mi = st.i }
  if (st.t === 'teken-uitslag') P.word = it.word;
  return P;
}
let pubT = null, lastPub = 0;
function publish(force, entering) {
  const P = pubState();
  bc.postMessage({ type: 'state', P, X: { feed, live, entering: !!entering, strokes: STEPS[G.step].t === 'teken' ? strokes[STEPS[G.step].key] || [] : null } });
  if (entering && live.praat) { const line = momoLine(Q, STEPS[G.step], P); if (line) bc.postMessage({ type: 'say', text: line }) }
  const doPub = () => { lastPub = now(); if (client && client.connected) client.publish(topicBase(G.room) + 's', JSON.stringify(pubState()), { retain: true, qos: 1 }) };
  clearTimeout(pubT);
  if (force || now() - lastPub > 400) doPub(); else pubT = setTimeout(doPub, 400 - (now() - lastPub));
}
function toShow() { publish() }
function fx(name) { bc.postMessage({ type: 'fx', fx: name, live }) }
bc.onmessage = e => {
  const d = e.data || {};
  if (d.type === 'talk') { AUTO.talk = !!d.on; if (d.on) AUTO.talkAt = now(); else AUTO.talkEnd = now() }
  if (d.type === 'media') { AUTO.media = d.state === 'play'; if (d.state === 'end') AUTO.mediaEnd = now() }
  if (d.type === 'started') AUTO.showOn = true;
  if (d.type === 'hello' && !d.preview) AUTO.showOn = !!d.started;
  if (d.type === 'hello') { publish(true); if (STEPS[G.step].t === 'teken') bc.postMessage({ type: 'strokes', key: STEPS[G.step].key, L: strokes[STEPS[G.step].key] || [] }) } };
setInterval(() => { if (G) publish(true) }, 5000); // houdt telefoons bij en ververst de tijd

/* ---------- scherm van de spelleider ---------- */
function drawAll() { drawSteps(); drawNow(); drawPlayers() }
function drawSteps() {
  const el = $('#steps');
  el.innerHTML = STEPS.map((s, i) => `<button class="st ${i === G.step ? 'cur' : ''} ${i < G.step ? 'done' : ''} ${s.t === 'ronde' || s.t === 'finale' ? 'rd' : ''}" data-go="${i}"><i>${i + 1}</i><span>${esc(s.label)}</span></button>`).join('');
  const c = el.querySelector('.cur'); if (c && !el._scrolled) { c.scrollIntoView({ block: 'center' }); }
}
$('#steps').addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b) go(+b.dataset.go) });
function drawNow() {
  const st = STEPS[G.step], r = round(st), it = item(st), key = st.key, R = G.resp[key] || {};
  $('#nlbl').textContent = `Stap ${G.step + 1} van ${STEPS.length}` + (r ? ` · ronde ${st.r + 1}: ${r.title}` : '');
  $('#ntitle').textContent = st.label;
  const on = onlinePlayers().length, info = [`<span class="tag">👥 ${on} online</span>`];
  const ctl = []; let h0 = '';
  if (['vraag', 'stemmen', 'teken'].includes(st.t)) {
    const n = st.t === 'teken' ? Object.values(R).filter(x => x.ok).length : Object.keys(R).length;
    info.push(`<span class="tag" style="background:#d9f7e6">✔ ${n} ${st.t === 'teken' ? 'geraden' : 'geantwoord'}</span>`, `<span class="tag">⏱ <b id="ttime">${leftSec() ?? '–'}</b> s</span>`);
    if (G.locked[key]) info.push('<span class="tag" style="background:#ffe1e5">Tijd is om</span>');
    else ctl.push('<button class="btn sm" data-c="lock">⏹ Stop de tijd</button>', '<button class="btn sm" data-c="plus">+10 seconden</button>');
    if (G.locked[key]) ctl.push('<button class="btn sm" data-c="reopen">Opnieuw openen</button>');
  }
  if (st.t === 'buzzer') {
    const B = buzzOf(key);
    info.push(`<span class="tag" style="background:#fff4c4">Goed: <b>${esc(acceptList(it).join(' / ') || '⚠️ geen antwoord ingevuld')}</b></span>`, `<span class="tag">⏱ <b id="ttime">${leftSec() ?? '–'}</b> s</span>`);
    if (B.winner) info.push(`<span class="tag" style="background:#d9f7e6">✔ ${esc(G.players[B.winner]?.name || '?')} was het snelst</span>`);
    else info.push(`<span class="tag">${B.wrong.length ? B.wrong.length + ' foute pogingen' : 'Wachten op antwoorden…'}</span>`);
    if (!G.locked[key]) ctl.push('<button class="btn sm" data-c="lock">⏹ Stop de tijd</button>', '<button class="btn sm" data-c="plus">+10 seconden</button>');
    if (B.wrong.length || B.winner) ctl.push('<button class="btn sm" data-c="breset">Opnieuw</button>');
    h0 = B.wrong.slice(-8).reverse().map(x => `<div class="r"><span style="width:180px">${esc(G.players[x.pid]?.name || '?')}</span><s>${esc(x.v)}</s></div>`).join('');
  }
  if (st.t === 'teken') { const d = G.players[G.drawers[key]]; info.push(`<span class="tag" style="background:var(--p4)">✏️ Tekenaar: ${esc(d ? d.name : 'niemand online')}</span>`, `<span class="tag">Woord: <b>${esc(it.word)}</b></span>`); ctl.push('<button class="btn sm" data-c="drawer">Andere tekenaar</button>') }
  if (st.t === 'mini') { const M = G.mini[key]; info.push(`<span class="tag">${esc(MINIGAMES[it.game].label)}: ${{ klaar: 'aftellen…', wacht: 'wachten op groen…', go: 'bezig!', eind: 'klaar' }[M?.phase] || ''}</span>`); if (M && M.phase === 'go' && G.timerEnd) info.push(`<span class="tag">⏱ <b id="ttime">${leftSec() ?? '–'}</b> s</span>`); if (M && M.phase !== 'eind') ctl.push('<button class="btn sm" data-c="lock">⏹ Stop het spel</button>'); ctl.push('<button class="btn sm" data-c="restart">Opnieuw beginnen</button>') }
  if ((st.t === 'vraag' && r.type === 'hit') || st.t === 'moment' || (st.t === 'vraag' && it.media)) ctl.push('<button class="btn sm" data-c="m-play">▶ Afspelen</button>', '<button class="btn sm" data-c="m-pause">⏸ Pauze</button>', '<button class="btn sm" data-c="m-restart">⏮ Opnieuw</button>');
  const K = r && it ? itemKind(r, it) : null;
  if (st.t === 'vraag' && K === 'keuze') info.push(`<span class="tag" style="background:#fff4c4">Goed: ${'ABCD'[it.c]} · ${esc(itemAnswers(r, it)[it.c])}</span>`);
  if (st.t === 'vraag' && K === 'getal') info.push(`<span class="tag" style="background:#fff4c4">Goed: ${esc(it.n)}</span>`);
  if (st.t === 'vraag' && K === 'open') info.push(`<span class="tag" style="background:#fff4c4">Goed: ${esc(acceptList(it).join(' / '))}</span>`);
  if (st.t === 'vraag' && K === 'volgorde') info.push(`<span class="tag" style="background:#fff4c4">Volgorde: ${esc(it.a.join(' → '))}</span>`);
  $('#ninfo').innerHTML = info.join(''); $('#nctl').innerHTML = ctl.join('');
  /* uitslag */
  const rv = G.reveal[key]; let h = h0;
  const nm = pid => esc(G.players[pid]?.name || '?');
  if (st.t === 'uitslag' && rv) {
    if (rv.dist) h = rv.dist.map((n, k) => `<div class="r"><b style="width:24px">${'ABCD'[k]}</b><span style="width:180px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${esc(itemAnswers(r, it)[k])}${k === it.c ? ' ✔' : ''}</span><span class="bar"><b style="width:${n / Math.max(1, Object.keys(R).length) * 100}%;${k === it.c ? 'background:var(--ok)' : ''}"></b></span><b>${n}</b></div>`).join('');
    if (rv.tally) h = rv.tally.map(x => `<div class="r"><span style="width:180px">${nm(x.pid)}</span><span class="bar"><b style="width:${x.n / Math.max(1, Object.keys(R).length) * 100}%"></b></span><b>${x.n}</b></div>`).join('') || '<span class="mut">Geen stemmen</span>';
    if (rv.wel) h = `<div class="r">Ik wel: ${rv.wel.map(nm).join(', ') || '–'}</div><div class="r">Ik nooit: ${rv.nooit.map(nm).join(', ') || '–'}</div>`;
    if (rv.fast && !rv.dist) h = rv.fast.map(x => `<div class="r"><span style="width:180px">${nm(x.pid)}</span><b style="margin-left:auto">+${x.pts}</b></div>`).join('') || '<span class="mut">Niemand had het goed</span>';
    if (rv.rank) h = rv.rank.map(x => `<div class="r"><span style="width:180px">${nm(x.pid)}</span><span>${esc(x.v)}</span><b style="margin-left:auto">+${x.pts}</b></div>`).join('') || '<span class="mut">Geen antwoorden</span>';
  }
  if (st.t === 'mini-uitslag' && rv) h = rv.rank.map((x, i) => `<div class="r"><b>${i + 1}.</b><span style="width:160px">${esc(x.name)}</span><span>${esc(x.txt)}</span><b style="margin-left:auto">+${x.pts}</b></div>`).join('') || '<span class="mut">Niemand deed mee</span>';
  if (st.t === 'winnaar' && rv) h = Q.finale.moments.map((m, i) => `<div class="r"><span style="width:240px">${esc(m.title)}</span><span class="bar"><b style="width:${(rv.tally[i] || 0) / Math.max(1, ...rv.tally) * 100}%"></b></span><b>${rv.tally[i] || 0}</b></div>`).join('');
  if (st.t === 'stemmen') { const tl = Q.finale.moments.map(() => 0); Object.values(R).forEach(x => tl[x.v]++); h = Q.finale.moments.map((m, i) => `<div class="r"><span style="width:240px">${esc(m.title)}</span><span class="bar"><b style="width:${tl[i] / Math.max(1, Object.keys(R).length) * 100}%"></b></span><b>${tl[i]}</b></div>`).join('') + '<div class="small mut">Alleen jij ziet dit.</div>' }
  $('#nres').innerHTML = h;
  $('#prev').disabled = G.step === 0; $('#next').disabled = G.step === STEPS.length - 1;
}
$('#nctl').addEventListener('click', e => {
  const b = e.target.closest('[data-c]'); if (!b) return; const c = b.dataset.c, st = STEPS[G.step];
  if (c === 'lock') lockNow();
  if (c === 'plus') { G.timerEnd = (G.timerEnd || now()) + 10000; changed() }
  if (c === 'reopen') { G.locked[st.key] = false; G.timerEnd = now() + 15000; changed() }
  if (c === 'drawer') { delete G.drawers[st.key]; pickDrawer(st); strokes[st.key] = []; bc.postMessage({ type: 'draw', key: st.key, m: { clear: true } }); changed() }
  if (c === 'restart') go(G.step);
  if (c === 'breset') { G.buzz[st.key] = {}; delete G.scored[st.key]; G.locked[st.key] = false; G.timerEnd = now() + (Number(item(st).t) || 30) * 1000; changed() }
  if (c.startsWith('m-')) fx('media-' + c.slice(2));
});
function drawPlayers() {
  const ps = playersPub().sort((a, b) => b.score - a.score), st = STEPS[G.step], R = G.resp[st.key] || {};
  $('#pcount').textContent = ps.length; $('#pempty').hidden = ps.length > 0;
  $('#plist').innerHTML = ps.map(p => `<div class="pl ${p.on ? '' : 'off'}">${st.key && ['vraag', 'stemmen', 'teken'].includes(st.t) ? `<span class="ans ${R[p.id] && (st.t !== 'teken' || R[p.id].ok) ? 'y' : ''}"></span>` : ''}${avatar(p)}<span class="nm" title="${esc(p.name)}">${esc(p.name)}</span><span class="sc">${nl(p.score)}</span>
   <button class="btn ghost" data-adj="${esc(p.id)}" data-v="-100" aria-label="100 punten eraf">−</button><button class="btn ghost" data-adj="${esc(p.id)}" data-v="100" aria-label="100 punten erbij">+</button><button class="btn ghost" data-kick="${esc(p.id)}" aria-label="Verwijder ${esc(p.name)}">✕</button></div>`).join('');
}
$('#plist').addEventListener('click', e => {
  const a = e.target.closest('[data-adj]'), k = e.target.closest('[data-kick]');
  if (a) { G.adj[a.dataset.adj] = (G.adj[a.dataset.adj] || 0) + Number(a.dataset.v); changed() }
  if (k) { const p = G.players[k.dataset.kick]; if (p && confirm(`${p.name} uit het spel halen?`)) { delete G.players[p.id]; G.kicked.push(p.id); send(p.id, { kicked: true }); changed() } }
});
setInterval(() => G && drawPlayers(), 5000);

/* ---------- knoppen ---------- */
$('#next').onclick = () => go(G.step + 1);
function drawAuto() { const b = $('#auto'); b.setAttribute('aria-pressed', G.auto); b.textContent = G.auto ? '⏩ Automatisch: aan' : '⏸ Automatisch: uit' }
$('#auto').onclick = () => { G.auto = !G.auto; AUTO.readyAt = null; saveG(); drawAuto(); autoTick() };
$('#prev').onclick = () => go(G.step - 1);
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (e.key === ' ' || e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); go(G.step + 1) }
  if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); go(G.step - 1) }
});
$$('[data-fx]').forEach(b => b.onclick = () => { const f = b.dataset.fx; if (f === 'spots') { live.spots = !live.spots; b.setAttribute('aria-pressed', live.spots) } fx(f) });
$('#tgSnd').onclick = e => { live.geluid = !live.geluid; e.currentTarget.setAttribute('aria-pressed', live.geluid); e.currentTarget.textContent = live.geluid ? 'Geluid aan' : 'Geluid uit'; fx('live') };
$('#tgTalk').onclick = e => { live.praat = !live.praat; e.currentTarget.setAttribute('aria-pressed', live.praat); e.currentTarget.textContent = live.praat ? 'Momo praat' : 'Momo zwijgt'; fx(live.praat ? 'live' : 'hush') };
$('#again').onclick = () => { const l = momoLine(Q, STEPS[G.step], pubState()); if (l) bc.postMessage({ type: 'say', text: l, force: true }) };
$('#hush').onclick = () => fx('hush');
const sayIt = () => { const t = $('#sayT').value.trim(); if (!t) return; bc.postMessage({ type: 'say', text: t, force: true }); $('#sayT').value = '' };
$('#sayB').onclick = sayIt; $('#sayT').addEventListener('keydown', e => { if (e.key === 'Enter') sayIt() });
let showWin = null;
$('#openShow').onclick = () => { showWin = window.open('show.html?id=' + encodeURIComponent(qid), 'bmo-show', 'popup,width=1280,height=760'); if (!showWin) location.href = 'show.html?id=' + encodeURIComponent(qid) };
$('#reset').onclick = () => {
  if (!confirm('Nieuw spel beginnen? Alle spelers en punten worden gewist. De QR-code blijft hetzelfde.')) return;
  const room = G.room, b = G.bidx; G = newGame(room); G.bidx = b; saveG(); drawAuto(); go(0); toast('Nieuw spel gestart');
};
init();
