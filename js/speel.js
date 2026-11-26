'use strict';
/* Telefoonscherm voor de spelers */
injectDefs();
const qs = new URLSearchParams(location.search);
let room = (qs.get('c') || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 6);
const bParam = qs.get('b');
let pid = null; try { pid = localStorage.getItem('bmo-pid') } catch (e) { }
if (!pid) { pid = 'p_' + uid(); try { localStorage.setItem('bmo-pid', pid) } catch (e) { } }
let me = null, joined = false, client = null, P = null, sig = '', endAt = null;
const sent = {}; // key -> wat ik heb geantwoord
let pending = null;
const scr = $('#scr'), bar = $('#bar');
const ACOL = ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)'];
const loadMe = () => { try { return JSON.parse(localStorage.getItem('bmo-me-' + room)) } catch (e) { return null } };
const saveMe = () => { try { localStorage.setItem('bmo-me-' + room, JSON.stringify(me)) } catch (e) { } };
const buzz = ms => { try { navigator.vibrate && navigator.vibrate(ms) } catch (e) { } };
function stat(t) { const s = $('#stat'); s.hidden = !t; s.textContent = t || '' }

/* ---------- code invoeren ---------- */
function askCode(msg) {
  bar.hidden = true;
  scr.innerHTML = `<div class="center">${momoSVG('', 'bob')}</div><h1 class="center">Doe mee!</h1><p class="sub center">${esc(msg || 'Scan de QR-code op de tv, of typ hier de code die op het scherm staat.')}</p>
  <input class="inp" id="code" maxlength="6" autocomplete="off" autocapitalize="characters" placeholder="CODE" style="text-align:center;letter-spacing:.2em;font-weight:900;font-size:30px"><button class="btn yel xl" id="go">Verder</button>`;
  const go = () => { const c = $('#code').value.toUpperCase().replace(/[^A-Z]/g, ''); if (c.length < 4) return; room = c; history.replaceState(null, '', '?c=' + c + (brokerOverride() ? '&broker=' + encodeURIComponent(brokerOverride()) : '')); start() };
  $('#go').onclick = go; $('#code').addEventListener('keydown', e => { if (e.key === 'Enter') go() });
}

/* ---------- verbinden ---------- */
function start() {
  me = loadMe();
  scr.innerHTML = `<div class="center">${momoSVG('', 'bob')}<h2 style="margin-top:14px">Verbinden…</h2><p class="sub">Even geduld, ik zoek de show.</p></div>`;
  const base = topicBase(room);
  const onMsg = (topic, buf) => {
    let m; try { m = JSON.parse(buf.toString()) } catch (e) { return }
    if (topic === base + 's') onState(m);
    else if (topic === base + 'u/' + pid) onPersonal(m);
  };
  const attach = c => {
    client = c;
    c.on('connect', () => { stat(''); c.subscribe([base + 's', base + 'u/' + pid], { qos: 1 }); if (me) join() });
    c.on('offline', () => stat('Verbinding kwijt, opnieuw verbinden…'));
    c.on('reconnect', () => stat('Opnieuw verbinden…'));
    c.on('message', onMsg);
    if (c.connected) { c.subscribe([base + 's', base + 'u/' + pid], { qos: 1 }); if (me) join() }
  };
  if (brokerOverride() || bParam != null) { attach(connectBroker(Number(bParam) || 0)) }
  else {
    // zonder QR: probeer alle servers en kies de server waar de show draait
    const cs = BROKERS.map((_, i) => connectBroker(i));
    let found = false;
    cs.forEach(c => { c.on('connect', () => c.subscribe(base + 's')); c.on('message', (t) => { if (found || t !== base + 's') return; found = true; cs.forEach(o => { if (o !== c) o.end(true) }); c.removeAllListeners('message'); c.removeAllListeners('connect'); c.unsubscribe(base + 's'); attach(c); c.subscribe([base + 's', base + 'u/' + pid], { qos: 1 }) }) });
    setTimeout(() => { if (!found) { cs.forEach(c => c.end(true)); askCode('Ik kan geen show vinden met code ' + room + '. Klopt de code?') } }, 12000);
  }
  setInterval(() => { if (joined && client && client.connected) pub({ type: 'hb' }) }, 10000);
  setInterval(tickTimer, 250);
}
function pub(m) { if (client && client.connected) client.publish(topicBase(room) + 'in', JSON.stringify(Object.assign({ pid }, m)), { qos: 1 }) }
function join() { pub({ type: 'join', name: me.name, color: me.color }) }
document.addEventListener('visibilitychange', () => { if (!document.hidden && joined) pub({ type: 'hb' }) });

function onPersonal(m) {
  if (m.kicked) { joined = false; me = null; try { localStorage.removeItem('bmo-me-' + room) } catch (e) { } scr.innerHTML = '<div class="center"><h2>Je bent uit het spel gehaald.</h2><p class="sub">Vraag de spelleider als dit niet de bedoeling was.</p></div>'; bar.hidden = true; sig = 'kicked'; return }
  if (m.rejoin) { if (me) join(); return }
  if (m.joined) { joined = true; if (me.name !== m.name) { me.name = m.name; saveMe() } sig = ''; draw(); return }
  if (m.ack) {
    if (pending && pending.key === m.ack) { clearTimeout(pending.t); pending = null }
    if (m.err) { delete sent[m.ack]; toast(m.err); sig = ''; draw() }
    if (m.late) { toast('Te laat!') }
    if (P && P.t === 'teken' && m.ok === false) { const i = $('#guess'); if (i) { i.classList.remove('wobble'); void i.offsetWidth; i.classList.add('wobble'); i.select() } const f = $('#gf'); if (f) f.textContent = 'Nee, nog een keer!'; buzz(120) }
    if (P && P.t === 'buzzer' && m.ok === false) { buzz(200); const b = $('#bzb'); if (b && m.left > 0) { b.disabled = false; b.textContent = 'Verstuur ⚡' } }
    if (P && P.t === 'teken' && m.ok === true) { sent[m.ack] = true; buzz([60, 40, 60]); sig = ''; draw() }
  }
}
function answer(key, v) {
  sent[key] = v; buzz(40);
  const msg = { type: 'ans', key, v };
  const tryS = (n) => { pub(msg); if (n < 3) pending = { key, t: setTimeout(() => tryS(n + 1), 2500) } };
  if (pending) clearTimeout(pending.t);
  tryS(0); sig = ''; draw();
}

/* ---------- aanmelden ---------- */
function joinForm() {
  bar.hidden = true;
  const used = new Set((P ? P.players : []).map(p => p.color));
  let col = PCOL.find(c => !used.has(c)) || PCOL[0];
  scr.innerHTML = `<div class="center">${momoSVG('', 'bob')}</div><h1 class="center">${esc(P ? P.name : 'Best Moment Of')}</h1><p class="sub center">Hoe heet je?</p>
  <input class="inp" id="nm" maxlength="16" autocomplete="nickname" placeholder="Je naam" enterkeyhint="done">
  <p class="sub center" style="margin:0">Kies je kleur</p><div class="cols">${PCOL.map(c => `<button style="background:${c}" data-c="${c}" aria-label="Kleur" aria-pressed="${c === col}"></button>`).join('')}</div>
  <button class="btn yel xl" id="jb">Doe mee!</button>`;
  $$('.cols button').forEach(b => b.onclick = () => { col = b.dataset.c; $$('.cols button').forEach(x => x.setAttribute('aria-pressed', x === b)) });
  const go = () => { const n = $('#nm').value.trim(); if (!n) { $('#nm').focus(); return } me = { name: n.slice(0, 16), color: col }; saveMe(); join(); scr.innerHTML = '<div class="center"><h2>Aanmelden…</h2></div>'; sig = 'joining'; wake(); setTimeout(() => { if (!joined) join() }, 3000) };
  $('#jb').onclick = go; $('#nm').addEventListener('keydown', e => { if (e.key === 'Enter') go() });
}
let wl = null; async function wake() { try { wl = await navigator.wakeLock.request('screen') } catch (e) { } }
document.addEventListener('visibilitychange', () => { if (!document.hidden && joined) wake() });

/* ---------- staat van de show ---------- */
function onState(m) {
  if (!m || m.v !== 1) return;
  const prevN = P ? P.n : null;
  P = m; endAt = P.left != null ? Date.now() + P.left * 1000 : null;
  if (P.theme) applyTheme(P.theme);
  if (joined && !P.players.some(p => p.id === pid)) { joined = false; if (me) join() }
  if (!joined && P.players.some(p => p.id === pid)) joined = true;
  if (prevN !== null && prevN !== P.n && ['vraag', 'mini', 'stemmen', 'teken'].includes(P.t)) buzz(80);
  draw();
}
function myP() { return P && P.players.find(p => p.id === pid) }
function rankOf() { const r = [...P.players].sort((a, b) => b.score - a.score); return r.findIndex(p => p.id === pid) + 1 }
function drawBar() {
  const p = myP(); if (!p) { bar.hidden = true; return }
  bar.hidden = false;
  bar.innerHTML = `${avatar(p)}<span class="nm">${esc(p.name)}</span><span class="rk">#${rankOf()} van ${P.players.length}</span><span class="sc">${nl(p.score)}</span>`;
}

function draw() {
  if (!P) return;
  if (!joined) { if (!me) { if (sig !== 'form') { sig = 'form'; joinForm() } } return }
  drawBar();
  const st = P.t, key = P.key;
  const mine = key ? sent[key] : undefined;
  const ans = P.answered && P.answered.includes(pid);
  const s = [P.n, st, P.locked, mine !== undefined || ans, P.mini && P.mini.phase, P.drawer, P.reveal ? 1 : 0, P.buzz ? [P.buzz.winner, (P.buzz.tries || {})[pid] || 0].join(',') : '', st === 'lobby' || st === 'stand' || st === 'eind' ? P.players.length : ''].join('|');
  if (s === sig) return;
  sig = s;
  scr.className = 'scr';
  const W = (title, sub = 'Kijk naar het scherm', extra = '') => `<div class="center">${momoSVG('', 'bob')}<h2 style="margin-top:12px">${title}</h2><p class="sub">${sub}</p>${extra}</div>`;
  let h = '';
  switch (st) {
    case 'start': case 'opening': h = W('Je bent binnen! 🎉', 'De show begint zo.'); break;
    case 'lobby': h = W('Je bent binnen! 🎉', `${P.players.length} spelers. Wachten op de rest…`); break;
    case 'uitleg': h = W('Zo werkt het', 'Antwoord op je telefoon, snel en goed = meer punten.'); break;
    case 'ronde': h = W(esc(P.round.title), `Ronde ${P.round.nr} van ${P.round.of}. Maak je klaar!`); break;
    case 'vraag': h = vraag(mine, ans); break;
    case 'buzzer': h = buzzer(); break;
    case 'uitslag': h = uitslag(); break;
    case 'mini': h = mini(); break;
    case 'mini-uitslag': h = miniUitslag(); break;
    case 'teken': h = teken(); break;
    case 'teken-uitslag': { const r = (P.reveal && P.reveal.res || {})[pid]; h = resBox(r && r.pts > 0, r && r.pts > 0 ? (r.drew ? 'Mooi getekend!' : 'Goed geraden!') : 'Helaas', `Het was: <b>${esc(P.word)}</b>`, r && r.pts) } break;
    case 'stand': h = standing('Tussenstand'); break;
    case 'finale': h = W('De finale! ⭐', 'Kijk mee naar de momenten van het jaar. Straks mag je stemmen.'); break;
    case 'moment': h = W('Moment ' + (P.mi + 1), esc(P.finale.moments[P.mi].title)); break;
    case 'stemmen': h = stemmen(mine, ans); break;
    case 'envelop': h = W('Tromgeroffel… 🥁', 'De envelop gaat open!'); break;
    case 'winnaar': { const r = (P.reveal && P.reveal.res || {})[pid], w = P.reveal && P.reveal.winner; h = resBox(!!r, r ? (r.star ? 'Jouw moment wint! 🏆' : 'Goed gestemd!') : 'Helaas', w ? 'Winnaar: <b>' + esc(w.title) + '</b>' : 'Er is niet gestemd', r && r.pts) } break;
    case 'eind': h = standing('Eindstand'); break;
    case 'beker': { const rk = rankOf(); h = rk === 1 ? `<div class="center"><div style="font-size:90px">🏆</div><h1>JIJ WINT!</h1><p class="sub">De beker is een jaar lang van jou.</p></div>` : W(`Je bent #${rk} geworden`, 'Applaus voor de winnaar!'); } break;
    case 'aftellen': h = `<div class="center"><div style="font-size:90px">🥂</div><h1>Proost!</h1><p class="sub">Gelukkig nieuwjaar!</p></div>`; break;
    default: h = W('Kijk naar het scherm');
  }
  scr.innerHTML = h;
  bindScreen();
}
function resBox(ok, title, sub, pts) { return `<div class="res ${ok ? 'ok' : 'no'} pop"><div style="font-size:54px">${ok ? '🎉' : '😬'}</div><h1>${title}</h1>${pts ? `<div class="big" style="margin:8px 0">+${nl(pts)}</div>` : ''}<p style="margin:6px 0 0;font-size:18px">${sub}</p></div>` }
function vraag(mine, ans) {
  const it = P.item, done = mine !== undefined || ans;
  const head = `<p class="sub center" style="margin:0">${esc(P.round ? P.round.title : '')}</p><h2 class="center" style="${P.round && P.round.type === 'emoji' ? 'font-size:56px' : ''}">${esc(it.q)}</h2><div class="ring" id="tm"></div>`;
  if (done) { let what = ''; if ((it.kind === 'keuze' || it.kind === 'nooit') && mine !== undefined) what = `${it.kind === 'keuze' ? `<b>${'ABCD'[mine]}</b> · ` : ''}${esc(it.a[mine])}`; if (it.kind === 'open' && mine !== undefined) what = esc(mine); if (it.kind === 'volgorde' && Array.isArray(mine)) what = mine.map(i => esc(it.a[it.perm.indexOf(i)])).join(' → '); if (it.kind === 'getal' && mine !== undefined) what = esc(mine); if (it.kind === 'wie' && mine !== undefined) what = esc((P.players.find(p => p.id === mine) || {}).name || ''); return `${head}<div class="res mid pop"><div style="font-size:48px">🤞</div><h2>Antwoord binnen!</h2><p style="margin:6px 0 0">${what}</p></div>` }
  if (P.locked) return `${head}<div class="res no pop"><h2>Te laat! ⏰</h2></div>`;
  if (it.kind === 'keuze') return `${head}<div class="ans">${it.a.map((a, i) => `<button style="background:${ACOL[i]}" data-a="${i}"><span class="l">${'ABCD'[i]}</span>${esc(a)}</button>`).join('')}</div>`;
  if (it.kind === 'nooit') return `${head}<div class="ans" style="grid-template-columns:1fr"><button style="background:var(--p1);font-size:26px" data-a="0">🙋 Ik wel</button><button style="background:var(--p3);font-size:26px" data-a="1">🙅 Ik nooit</button></div>`;
  if (it.kind === 'open') return `${head}${it.hint ? `<p class="sub center" style="margin:0">Hint: ${esc(it.hint)}</p>` : ''}<input class="inp" id="open" type="text" maxlength="60" autocomplete="off" autocorrect="off" placeholder="Jouw antwoord" enterkeyhint="send" style="text-align:center;font-weight:800"><button class="btn yel xl" id="openb">Verstuur</button>`;
  if (it.kind === 'volgorde') { vo.key = P.key; vo.pick = []; return `${head}<p class="sub center" style="margin:0">Tik ze aan van eerst naar laatst</p><div class="mlist" id="vol">${it.a.map((a, i) => `<button data-vo="${i}"><span class="nr" data-vn="${i}">·</span><span>${esc(a)}</span></button>`).join('')}</div><button class="btn xl" id="volr" style="background:#ffffff26;color:#fff">Opnieuw</button>` }
  if (it.kind === 'getal') return `${head}<input class="inp" id="num" type="text" inputmode="decimal" placeholder="Jouw getal" style="text-align:center;font-size:30px;font-weight:800"><button class="btn yel xl" id="numb">Verstuur</button>`;
  return `${head}<div class="plist">${P.players.map(p => `<button data-p="${esc(p.id)}">${avatar(p)}<span>${esc(p.name)}</span></button>`).join('')}</div>`;
}
const vo = { key: null, pick: [] };
function buzzer() {
  const B = P.buzz || {}, me = pid, max = B.max || 3, tries = (B.tries || {})[me] || 0, left = max - tries;
  const head = `<p class="sub center" style="margin:0">${esc(P.round ? P.round.title : '')}</p><h2 class="center">${esc(P.item.q)}</h2><div class="ring" id="tm"></div>`;
  if (B.winner) { const w = P.players.find(p => p.id === B.winner); return head + resBox(B.winner === me, B.winner === me ? 'Jij was het snelst!' : `${esc(w ? w.name : '?')} was sneller`, B.wv ? `Het antwoord: <b>${esc(B.wv)}</b>` : '', B.winner === me ? P.round.points : 0) }
  if (P.locked) return `${head}<div class="res no pop"><h2>Tijd is om! ⏰</h2></div>`;
  if (left <= 0) return `${head}<div class="res no pop"><h2>Je kansen zijn op 😬</h2><p>Misschien weet een ander het.</p></div>`;
  const note = tries ? `<b style="color:#ffd93b">Nee, dat is het niet!</b> Nog ${left} ${left === 1 ? 'kans' : 'kansen'}.` : `Wie het als eerste goed intypt, wint. Je hebt ${max} kansen.`;
  return `${head}<p class="sub center" style="margin:0" id="bzf">${note}</p><input class="inp" id="bzi" type="text" maxlength="60" autocomplete="off" autocorrect="off" placeholder="Typ snel je antwoord" enterkeyhint="send" style="text-align:center;font-weight:800"><button class="btn yel xl" id="bzb" style="background:#ff4f5e;color:#fff">Verstuur ⚡</button>`;
}
function uitslag() {
  const R = P.reveal || {}, r = (R.res || {})[pid], it = P.item;
  let sub = '';
  if (it.kind === 'keuze') sub = `Goed antwoord: <b>${'ABCD'[R.c]} · ${esc(it.a[R.c])}</b>`;
  if (it.kind === 'open' || it.kind === 'buzzer') sub = `Het antwoord: <b>${esc(R.ans || '')}</b>`;
  if (it.kind === 'volgorde') sub = 'Goede volgorde: <b>' + it.a.map(esc).join(' → ') + '</b>' + (r && !r.ok ? `<br>Jij had er ${r.pos} op de goede plek` : '');
  if (it.kind === 'nooit') { const mine = r ? r.v : null; sub = `${(R.wel || []).length} wel, ${(R.nooit || []).length} nooit`; if (r) return resBox(r.pts > 0, r.pts > 0 ? 'Jij zat in de kleinste groep!' : 'Jij zat bij de grote groep', sub, r.pts) }
  if (it.kind === 'buzzer' && !r) return resBox(false, R.winner ? 'Iemand anders had hem' : 'Niemand had hem', sub, 0);
  if (it.kind === 'getal') sub = `Het goede antwoord: <b>${esc(nl(R.n))}</b>${r ? ` (jij: ${esc(nl(r.v))})` : ''}`;
  if (it.kind === 'wie') sub = R.top && R.top.length ? `Gekozen: <b>${esc(R.top.join(' en '))}</b>` : 'Niemand gekozen';
  if (!r) return resBox(false, 'Geen antwoord', sub, 0);
  return resBox(r.ok, r.ok ? (it.kind === 'wie' ? 'Met de meerderheid mee!' : 'Goed!') : (r.pts ? 'Bijna!' : 'Helaas'), sub, r.pts);
}
function standing(t) {
  const r = [...P.players].sort((a, b) => b.score - a.score), rk = rankOf();
  return `<h2 class="center">${t}</h2><div class="center"><div class="big">#${rk}</div><p class="sub">van de ${P.players.length} spelers</p></div><div class="top3">${r.slice(0, 5).map((p, i) => `<div class="${p.id === pid ? 'me' : ''}"><span>${i + 1}</span>${avatar(p)}<span>${esc(p.name)}</span><span class="n">${nl(p.score)}</span></div>`).join('')}${rk > 5 ? `<div class="me"><span>${rk}</span>${avatar(myP())}<span>${esc(myP().name)}</span><span class="n">${nl(myP().score)}</span></div>` : ''}</div>`;
}
function stemmen(mine, ans) {
  const ms = P.finale.moments, myName = norm(myP().name);
  if (mine !== undefined || ans) return `<div class="res mid pop"><div style="font-size:48px">🗳️</div><h2>Gestemd!</h2><p style="margin:6px 0 0">${mine !== undefined ? esc(ms[mine].title) : ''}</p></div>`;
  if (P.locked) return `<div class="res no pop"><h2>Stemmen is gesloten</h2></div>`;
  return `<h2 class="center">Welk moment wint?</h2><div class="ring" id="tm"></div><div class="mlist">${ms.map((m, i) => `<button data-v="${i}" ${norm(m.star) && norm(m.star) === myName ? 'disabled' : ''}><span class="nr">${i + 1}</span><span>${esc(m.title)}${norm(m.star) && norm(m.star) === myName ? '<br><small>jouw moment</small>' : ''}</span></button>`).join('')}</div>`;
}

/* ---------- minigames ---------- */
let mg = { key: null, prog: 0, n: 0, sendT: null, goSeen: null, done: false, motion: false, lastA: null };
function mini() {
  const M = P.mini || {}, g = M.game, info = MINIGAMES[g] || {};
  if (mg.key !== P.key) { clearInterval(mg.iv); mg = { key: P.key, prog: 0, n: 0, goSeen: null, done: false, motion: mg.motion, lastA: null, holdStart: null } }
  clearInterval(mg.iv);
  if (M.phase === 'eind' && g === 'vasthouden' && mg.holdStart && mg.done === false) { const held = Math.round(performance.now() - mg.holdStart); mg.done = held; pub({ type: 'mini', key: P.key, held }) }
  if (M.phase === 'eind') { const cnt = info.cat === 'cnt' ? `Je had er ${mg.n} ${info.unit}.` : info.cat === 'prog' ? `Je zat op ${Math.round(mg.prog)}%.` : g === 'vasthouden' && mg.done ? `Je hield het ${(mg.done / 1000).toFixed(1).replace('.', ',')} seconden vol.` : ''; return `<div class="center"><h1>Stop! ✋</h1><p class="sub">${cnt} Kijk naar het scherm voor de uitslag.</p></div>` }
  if (M.phase === 'go' && !mg.goSeen) mg.goSeen = performance.now();
  const title = `<h2 class="center">${esc(info.label)}</h2>`;
  if (M.phase === 'klaar' && g !== 'reactie') return `${title}<div class="center"><div style="font-size:90px">⏳</div><p class="sub">${esc(info.uitleg)}</p><h2>Klaar voor de start…</h2></div>`;
  if (g === 'stopklok') {
    if (mg.done !== false) return `<div class="center"><div style="font-size:80px">⏱️</div><h1>${(mg.done / 1000).toFixed(2).replace('.', ',')} s</h1><p class="sub">${Math.abs(mg.done - 10000) < 50 ? 'Bijna perfect!' : 'Je zat er ' + (Math.abs(mg.done - 10000) / 1000).toFixed(2).replace('.', ',') + ' s naast'}</p></div>`;
    return `${title}<div class="center"><div class="big" id="sk" style="font-size:80px">0,00</div><p class="sub">Stop op precies 10,00</p></div><button class="tapbtn" id="skb" style="background:#ff4f5e;color:#fff">STOP</button>`;
  }
  if (g === 'onthoud') {
    if (M.phase === 'toon') return `${title}<div class="center"><div style="font-size:90px">👀</div><h2>Kijk naar de tv!</h2><p class="sub">Onthoud de kleuren</p></div>`;
    if (mg.done !== false) return `<div class="center"><div style="font-size:80px">${mg.done === 'fout' ? '😵' : '🧠'}</div><h1>${mg.done === 'fout' ? 'Fout!' : 'Helemaal goed!'}</h1><p class="sub">${mg.done === 'fout' ? 'Volgende keer beter.' : (mg.done / 1000).toFixed(1).replace('.', ',') + ' seconden'}</p></div>`;
    mg.pick = [];
    return `${title}<p class="sub center">Tik de kleuren in dezelfde volgorde</p><div class="center" id="od" style="font-size:30px;letter-spacing:6px;min-height:40px"></div><div class="ans">${SEQCOL.map((c, i) => `<button style="background:${c}" data-od="${i}" aria-label="Kleur ${i + 1}"></button>`).join('')}</div>`;
  }
  if (g === 'rekenen') return `${title}<div class="center"><div class="big" id="som" style="font-size:54px"></div></div><div class="ans" id="somk" style="grid-template-columns:1fr 1fr 1fr;max-height:160px"></div><p class="center" style="font-size:20px;font-weight:800">Goed: <span id="tn">${mg.n}</span></p>`;
  if (g === 'kleur') return `${title}<div class="center"><div id="kw" style="font-size:64px;font-weight:900;background:#fff;border-radius:24px;padding:16px">…</div></div><div class="ans" id="kk" style="max-height:220px"></div><p class="center" style="font-size:20px;font-weight:800">Goed: <span id="tn">${mg.n}</span></p>`;
  if (g === 'ballon') return `${title}<div id="bal" style="position:relative;flex:1;min-height:55vh;border-radius:24px;background:#ffffff14;overflow:hidden;touch-action:manipulation"><button id="bb" style="position:absolute;font-size:64px;border:0;background:none;padding:0;cursor:pointer;line-height:1">🎈</button></div><p class="center" style="font-size:20px;font-weight:800;margin:0">Geknald: <span id="tn">${mg.n}</span></p>`;
  if (g === 'poets') { if (mg.done) return `<div class="center"><div style="font-size:110px">🏆</div><h1>Blinkt! ✨</h1><p class="sub">Je beker is schoon!</p></div>`; return `${title}<p class="sub center">Wrijf over de beker!</p><div id="pz" style="flex:1;min-height:50vh;border-radius:24px;background:#ffffff14;display:grid;place-items:center;touch-action:none"><div id="pb" style="font-size:150px;filter:grayscale(1) brightness(.6);pointer-events:none">🏆</div></div><div class="prog"><b id="pg" style="width:${mg.prog}%"></b></div>` }
  if (g === 'vasthouden') { if (mg.done !== false) return `<div class="center"><div style="font-size:80px">✋</div><h1>Losgelaten!</h1><p class="sub">${(mg.done / 1000).toFixed(1).replace('.', ',')} seconden</p></div>`; return `${title}<p class="sub center">Houd je vinger op de knop. Loslaten = klaar!</p><button class="tapbtn" id="hold" style="touch-action:none">HOUD<br>VAST</button>` }
  if (g === 'reactie') {
    if (M.phase === 'go' && !mg.goSeen) mg.goSeen = performance.now();
    if (mg.done) return `<div class="center"><h1>${mg.done === 'vals' ? 'Te vroeg! 🙈' : mg.done + ' ms'}</h1><p class="sub">${mg.done === 'vals' ? 'Je was af.' : 'Kijk naar het scherm.'}</p></div>`;
    return `<div class="react ${M.phase}" id="rx">${M.phase === 'klaar' ? 'Maak je klaar…<br><small style="font-size:20px">Tik pas als het groen wordt</small>' : M.phase === 'wacht' ? 'Wacht…' : 'TIK!'}</div>`;
  }
  if (g === 'tik') return `<h2 class="center">${esc(info.label)}</h2><p class="sub center">${M.phase === 'klaar' ? 'Klaar voor de start…' : 'Tik tik tik!'}</p><button class="tapbtn" id="tap" ${M.phase !== 'go' ? 'disabled style="opacity:.5"' : ''}><span id="tn">${mg.n}</span></button>`;
  if (g === 'shake') {
    const needPerm = typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function' && !mg.motion;
    if (mg.done) return `<div class="center"><div style="font-size:90px">🍾</div><h1>KNAL!</h1><p class="sub">Je fles is vol!</p></div>`;
    return `<h2 class="center">${esc(info.label)}</h2><p class="sub center" id="sh">${M.phase === 'klaar' ? 'Pak je telefoon stevig vast…' : 'SCHUDDEN!'}</p><div class="center" style="font-size:110px" id="btl">🍾</div><div class="prog"><b id="pg" style="width:${mg.prog}%"></b></div>
      ${needPerm ? '<button class="btn yel xl" id="perm">Tik hier om schudden aan te zetten</button>' : ''}<button class="btn xl" id="tapsh" hidden style="background:#ffffff26;color:#fff">Schudden werkt niet? Tik hier snel!</button>`;
  }
  return '';
}
function miniUitslag() {
  const R = P.reveal || {}, r = (R.res || {})[pid];
  if (!r) return resBox(false, 'Niet meegedaan', 'Volgende keer beter!', 0);
  if (r.vals) return resBox(false, P.mini && P.mini.game === 'onthoud' ? 'Fout!' : 'Te vroeg!', P.mini && P.mini.game === 'onthoud' ? 'De volgorde klopte niet.' : 'Valse start, geen punten.', 0);
  return resBox(r.place <= 3, r.place === 1 ? 'Je wint! 🥇' : `Plek ${r.place}`, (R.rank || []).find(x => x.pid === pid)?.txt || '', r.pts);
}
function onMotion(e) {
  const a = e.accelerationIncludingGravity || e.acceleration; if (!a || a.x == null) return;
  mg.motion = true;
  if (!P || P.t !== 'mini' || !P.mini || P.mini.game !== 'shake' || P.mini.phase !== 'go' || mg.done) { mg.lastA = a; return }
  if (mg.lastA) { const d = Math.abs(a.x - mg.lastA.x) + Math.abs(a.y - mg.lastA.y) + Math.abs(a.z - mg.lastA.z); if (d > 6) addShake(Math.min(d, 40) / 40 * .32) }
  mg.lastA = { x: a.x, y: a.y, z: a.z };
}
function sendN() { if (!mg.sendT) mg.sendT = setTimeout(() => { mg.sendT = null; pub({ type: 'mini', key: P.key, n: mg.n }) }, 300); const t = $('#tn'); if (t) t.textContent = mg.n }
function bindMini() {
  if (!P || P.t !== 'mini' || !P.mini || P.mini.phase !== 'go') return;
  const g = P.mini.game, key = P.key;
  const skb = $('#skb'); if (skb && mg.done === false) {
    mg.iv = setInterval(() => { const e = (performance.now() - mg.goSeen) / 1000, el = $('#sk'); if (el) el.textContent = e < 3 ? e.toFixed(2).replace('.', ',') : '?,??' }, 30);
    skb.addEventListener('pointerdown', e => { e.preventDefault(); if (mg.done !== false) return; const el = Math.round(performance.now() - mg.goSeen); mg.done = el; pub({ type: 'mini', key, ms: Math.abs(el - 10000) }); buzz(80); sig = ''; draw() });
  }
  $$('[data-od]').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); if (mg.done !== false) return; const c = Number(b.dataset.od), seq = P.mini.seq || []; mg.pick.push(c); $('#od').textContent = '●'.repeat(mg.pick.length); buzz(20);
    if (seq[mg.pick.length - 1] !== c) { mg.done = 'fout'; pub({ type: 'mini', key, fail: true }); buzz(300); sig = ''; draw(); return }
    if (mg.pick.length === seq.length) { mg.done = Math.round(performance.now() - mg.goSeen); pub({ type: 'mini', key, ms: mg.done }); buzz([60, 40, 60]); sig = ''; draw() } }));
  if (g === 'rekenen' && $('#som')) {
    const nieuw = () => { const t = Math.floor(Math.random() * 3); let a, b, r, txt; if (t === 0) { a = 3 + Math.floor(Math.random() * 40); b = 2 + Math.floor(Math.random() * 30); r = a + b; txt = `${a} + ${b}` } else if (t === 1) { a = 20 + Math.floor(Math.random() * 60); b = 2 + Math.floor(Math.random() * 19); r = a - b; txt = `${a} − ${b}` } else { a = 2 + Math.floor(Math.random() * 9); b = 2 + Math.floor(Math.random() * 9); r = a * b; txt = `${a} × ${b}` }
      const opts = new Set([r]); while (opts.size < 3) { const d = r + (Math.floor(Math.random() * 11) - 5); if (d !== r && d >= 0) opts.add(d) }
      $('#som').textContent = txt; $('#somk').innerHTML = [...opts].sort(() => Math.random() - .5).map((o, i) => `<button style="background:${ACOL[i]};font-size:30px;min-height:90px" data-sv="${o}" data-ok="${o === r ? 1 : 0}">${o}</button>`).join('') };
    $('#somk').addEventListener('pointerdown', e => { const b = e.target.closest('[data-sv]'); if (!b) return; e.preventDefault(); if (b.dataset.ok === '1') { mg.n++; buzz(15) } else { mg.n = Math.max(0, mg.n - 1); buzz(150) } sendN(); nieuw() });
    nieuw();
  }
  if (g === 'kleur' && $('#kw')) {
    const K = [['ROOD', '#e8445a'], ['BLAUW', '#3d8bff'], ['GEEL', '#f5b400'], ['GROEN', '#2fbf71']];
    const nieuw = () => { const w = Math.floor(Math.random() * 4); let ink = Math.floor(Math.random() * 4); if (Math.random() < .75) while (ink === w) ink = Math.floor(Math.random() * 4); const kw = $('#kw'); kw.textContent = K[w][0]; kw.style.color = K[ink][1]; kw.dataset.ink = ink;
      $('#kk').innerHTML = K.map((k, i) => [k, i]).sort(() => Math.random() - .5).map(([k, i]) => `<button style="background:#fff;font-size:22px;min-height:80px" data-kv="${i}">${k[0]}</button>`).join('') };
    $('#kk').addEventListener('pointerdown', e => { const b = e.target.closest('[data-kv]'); if (!b) return; e.preventDefault(); if (b.dataset.kv === $('#kw').dataset.ink) { mg.n++; buzz(15) } else { mg.n = Math.max(0, mg.n - 1); buzz(150) } sendN(); nieuw() });
    nieuw();
  }
  if (g === 'ballon' && $('#bb')) {
    const area = $('#bal'), bb = $('#bb'), E = ['🎈', '🎈', '🎈', '🎉', '🫧'];
    const move = () => { bb.style.left = Math.random() * Math.max(10, area.clientWidth - 70) + 'px'; bb.style.top = Math.random() * Math.max(10, area.clientHeight - 80) + 'px'; bb.textContent = E[Math.floor(Math.random() * E.length)] };
    bb.addEventListener('pointerdown', e => { e.preventDefault(); mg.n++; buzz(15); sendN(); move() }); move();
  }
  if (g === 'poets' && $('#pz') && !mg.done) {
    let last = null; const pz = $('#pz');
    pz.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; pz.setPointerCapture(e.pointerId) });
    pz.addEventListener('pointermove', e => { if (!last || mg.done) return; const d = Math.hypot(e.clientX - last[0], e.clientY - last[1]); last = [e.clientX, e.clientY]; addProg(d / 60); const pb = $('#pb'); if (pb) pb.style.filter = `grayscale(${1 - mg.prog / 100}) brightness(${.6 + mg.prog / 250})` });
    pz.addEventListener('pointerup', () => last = null);
  }
  const hold = $('#hold'); if (hold && mg.done === false) {
    const up = () => { if (!mg.holdStart || mg.done !== false) return; const held = Math.round(performance.now() - mg.holdStart); mg.done = held; pub({ type: 'mini', key, held }); buzz(200); sig = ''; draw() };
    hold.addEventListener('pointerdown', e => { e.preventDefault(); if (mg.holdStart) return; hold.setPointerCapture(e.pointerId); mg.holdStart = performance.now(); hold.style.transform = 'scale(.94)'; hold.innerHTML = 'BLIJF<br>DRUKKEN'; pub({ type: 'mini', key, start: true }); buzz(40) });
    hold.addEventListener('pointerup', up); hold.addEventListener('pointercancel', up); hold.addEventListener('lostpointercapture', up);
    hold.addEventListener('contextmenu', e => e.preventDefault());
  }
}
const addProg = v => addShake(v);
function addShake(v) {
  mg.prog = Math.min(100, mg.prog + v);
  const pg = $('#pg'); if (pg) pg.style.width = mg.prog + '%';
  const b = $('#btl'); if (b && !b.classList.contains('shake')) b.classList.add('shake');
  if (mg.prog >= 100 && !mg.done) { mg.done = true; pub({ type: 'mini', key: P.key, prog: 100 }); buzz([100, 50, 200]); sig = ''; draw(); return }
  if (!mg.sendT) mg.sendT = setTimeout(() => { mg.sendT = null; pub({ type: 'mini', key: P.key, prog: mg.prog }) }, 250);
}
addEventListener('devicemotion', onMotion);

/* ---------- tekenen ---------- */
let tk = { key: null, color: '#1d1838', w: 8, pts: [], id: null, flushT: null };
function teken() {
  const drawer = P.drawer === pid, done = P.answered && P.answered.includes(pid) || sent[P.key] === true;
  if (drawer) {
    if (tk.key !== P.key) tk = { key: P.key, color: '#1d1838', w: 8, pts: [], id: null };
    return `<p class="sub center" style="margin:0">Jij tekent! Niet praten 🤐</p><div class="word">${esc(P.word)}</div><div class="cvw"><canvas id="pad" width="800" height="600"></canvas></div>
    <div class="pal">${['#1d1838', '#ff4f9a', '#3d8bff', '#2fbf71', '#ffb02e', '#8b5a2b', '#ffffff'].map(c => `<button style="background:${c}" data-col="${c}" aria-label="${c === '#ffffff' ? 'Gum' : 'Kleur'}" aria-pressed="${c === tk.color}"></button>`).join('')}<span style="flex:1"></span><button class="btn sm" id="wsz">Dikte</button><button class="btn sm danger" id="clr">Wis</button></div><div class="ring" id="tm" style="width:64px;height:64px;font-size:26px"></div>`;
  }
  if (done) return `<div class="res ok pop"><div style="font-size:54px">🎉</div><h1>Goed geraden!</h1><p>Kijk hoe de rest het doet.</p></div>`;
  if (P.locked) return `<div class="res no pop"><h2>Tijd is om!</h2></div>`;
  const d = P.players.find(p => p.id === P.drawer);
  return `<h2 class="center">Wat tekent ${esc(d ? d.name : 'de tekenaar')}?</h2><div class="ring" id="tm"></div><p class="sub center" style="margin:0">Kijk naar de tv en raad zo vaak je wilt</p><input class="inp" id="guess" maxlength="40" autocomplete="off" autocorrect="off" placeholder="Jouw gok" enterkeyhint="send"><button class="btn yel xl" id="gb">Gok!</button><p class="center" id="gf" style="margin:0;font-weight:700"></p>`;
}
function bindPad() {
  const c = $('#pad'); if (!c) return; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round';
  const pos = e => { const r = c.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 1000), Math.round((e.clientY - r.top) / r.height * 1000)] };
  let down = false, last = null;
  const flush = () => { if (tk.pts.length >= 2) { pub({ type: 'draw', key: P.key, id: tk.id, c: tk.color, w: tk.color === '#ffffff' ? tk.w * 3 : tk.w, s: tk.pts }); tk.pts = tk.pts.slice(-2) } };
  c.onpointerdown = e => { e.preventDefault(); c.setPointerCapture(e.pointerId); down = true; tk.id = uid(); last = pos(e); tk.pts = [...last]; g.strokeStyle = tk.color; g.lineWidth = (tk.color === '#ffffff' ? tk.w * 3 : tk.w) * .8; g.beginPath(); g.moveTo(last[0] * .8, last[1] * .6); g.lineTo(last[0] * .8 + .1, last[1] * .6); g.stroke(); tk.flushT = setInterval(flush, 90) };
  c.onpointermove = e => { if (!down) return; const p = pos(e); if (Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) < 4) return; g.beginPath(); g.moveTo(last[0] * .8, last[1] * .6); g.lineTo(p[0] * .8, p[1] * .6); g.stroke(); last = p; tk.pts.push(p[0], p[1]) };
  const up = () => { if (!down) return; down = false; clearInterval(tk.flushT); flush(); tk.pts = [] };
  c.onpointerup = up; c.onpointercancel = up;
  $$('[data-col]').forEach(b => b.onclick = () => { tk.color = b.dataset.col; $$('[data-col]').forEach(x => x.setAttribute('aria-pressed', x === b)) });
  $('#wsz').onclick = () => { tk.w = tk.w === 8 ? 16 : tk.w === 16 ? 4 : 8; toast('Dikte: ' + { 4: 'dun', 8: 'normaal', 16: 'dik' }[tk.w], 1000) };
  $('#clr').onclick = () => { g.clearRect(0, 0, c.width, c.height); pub({ type: 'draw', key: P.key, clear: true }) };
}

/* ---------- knoppen koppelen ---------- */
function bindScreen() {
  $$('[data-a]').forEach(b => b.onclick = () => answer(P.key, Number(b.dataset.a)));
  $$('.plist [data-p]').forEach(b => b.onclick = () => answer(P.key, b.dataset.p));
  $$('.mlist [data-v]').forEach(b => b.onclick = () => answer(P.key, Number(b.dataset.v)));
  const nb = $('#numb'); if (nb) { const go = () => { const v = $('#num').value.replace(',', '.').trim(); if (v === '' || !isFinite(Number(v))) { $('#num').focus(); return } answer(P.key, Number(v)) }; nb.onclick = go; $('#num').addEventListener('keydown', e => { if (e.key === 'Enter') go() }) }
  const gb = $('#gb'); if (gb) { const go = () => { const v = $('#guess').value.trim(); if (!v) return; pub({ type: 'ans', key: P.key, v }); $('#guess').value = ''; $('#gf').textContent = '…'; $('#guess').focus() }; gb.onclick = go; $('#guess').addEventListener('keydown', e => { if (e.key === 'Enter') go() }) }
  bindPad();
  bindMini();
  const bzb = $('#bzb'); if (bzb) { const go = () => { const v = $('#bzi').value.trim(); if (!v) { $('#bzi').focus(); return } bzb.disabled = true; bzb.textContent = '…'; buzz(40); pub({ type: 'ans', key: P.key, v }) }; bzb.onclick = go; $('#bzi').addEventListener('keydown', e => { if (e.key === 'Enter') go() }) }
  const ob = $('#openb'); if (ob) { const go = () => { const v = $('#open').value.trim(); if (!v) { $('#open').focus(); return } answer(P.key, v) }; ob.onclick = go; $('#open').addEventListener('keydown', e => { if (e.key === 'Enter') go() }) }
  $$('[data-vo]').forEach(b => b.onclick = () => { const i = Number(b.dataset.vo); if (vo.pick.includes(i)) return; vo.pick.push(i); b.disabled = true; $(`[data-vn="${i}"]`).textContent = vo.pick.length; buzz(20); if (vo.pick.length === P.item.a.length) answer(P.key, vo.pick.map(k => P.item.perm[k])) });
  const vr = $('#volr'); if (vr) vr.onclick = () => { vo.pick = []; $$('[data-vo]').forEach(b => b.disabled = false); $$('[data-vn]').forEach(n => n.textContent = '·') };
  const tap = $('#tap'); if (tap) tap.addEventListener('pointerdown', e => { e.preventDefault(); if (P.mini.phase !== 'go') return; mg.n++; $('#tn').textContent = mg.n; if (!mg.sendT) mg.sendT = setTimeout(() => { mg.sendT = null; pub({ type: 'mini', key: P.key, n: mg.n }) }, 300) });
  const rx = $('#rx'); if (rx) rx.addEventListener('pointerdown', e => { e.preventDefault(); const ph = P.mini.phase; if (mg.done) return; if (ph === 'wacht') { mg.done = 'vals'; pub({ type: 'mini', key: P.key, vals: true }); buzz(300); sig = ''; draw() } else if (ph === 'go') { const ms = Math.round(performance.now() - (mg.goSeen || performance.now())); mg.done = ms; pub({ type: 'mini', key: P.key, ms }); buzz(60); sig = ''; draw() } });
  const perm = $('#perm'); if (perm) perm.onclick = async () => { try { const r = await DeviceMotionEvent.requestPermission(); if (r === 'granted') { mg.motion = true; perm.remove() } else toast('Geen toegang tot bewegen. Gebruik de tikknop.') } catch (e) { toast('Gebruik de tikknop') } $('#tapsh').hidden = false };
  const tsh = $('#tapsh'); if (tsh) { tsh.addEventListener('pointerdown', e => { e.preventDefault(); if (P.mini.phase === 'go') addShake(2.2) }); setTimeout(() => { if (!mg.motion && $('#tapsh')) $('#tapsh').hidden = false }, 1200) }
}
function tickTimer() {
  const t = $('#tm'); if (!t) return;
  if (!endAt || (P && P.locked)) { t.textContent = '⏱'; return }
  t.textContent = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
}

if (room) start(); else askCode();
