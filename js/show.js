'use strict';
/* Presentatiescherm: tekent de show op basis van wat de spelleider stuurt. */
injectDefs();
const PREVIEW = new URLSearchParams(location.search).has('preview');
const qid = new URLSearchParams(location.search).get('id');
if (PREVIEW) { document.body.classList.add('preview'); Snd.on = false; $('#startov').hidden = true }
const bc = new BroadcastChannel('bmo-show');
let Q = null, P = null, X = {}, cur = -1, live = { geluid: true, praat: true, spots: true }, started = PREVIEW, endAt = null, timers = [], curtainShown = false;
const stage = $('#stage'), scenes = $('#scenes');

async function loadQuiz(id) { if (!id) return; if (Q && Q.id === id) return; const q = await DB.get('quizzes', id); if (q) { Q = fixQuiz(q); setupLook() } }
function setupLook() {
  const s = Q.show; const t = applyTheme(s.theme);
  live.geluid = s.geluid; live.praat = s.praat; live.spots = s.spots;
  Snd.on = !PREVIEW && s.geluid;
  $('#beams').classList.toggle('off', !s.spots);
  const deco = s.deco === 'auto' || !s.deco ? t.deco : s.deco, D = $('#deco'); let h = '';
  const C = ['#ffd93b', '#ff9fcd', '#8fd3ff', '#c4f06a', '#ffffff'];
  if (deco === 'glitter') for (let i = 0; i < 26; i++) h += `<svg class="gl" viewBox="0 0 20 20" style="left:${Math.random() * 98}%;top:${Math.random() * 96}%;animation-delay:${-Math.random() * 3}s;color:${C[i % C.length]};width:${.8 + Math.random() * 1.4}cqw"><use href="#star"/></svg>`;
  if (deco === 'sneeuw') for (let i = 0; i < 70; i++) { const s = .3 + Math.random() * .7; h += `<i class="sn" style="left:${Math.random() * 100}%;width:${s}cqw;height:${s}cqw;animation-duration:${7 + Math.random() * 9}s;animation-delay:${-Math.random() * 16}s"></i>` }
  if (deco === 'disco') for (let i = 0; i < 6; i++) h += `<i class="dl" style="left:${Math.random() * 70}%;top:${Math.random() * 60}%;background:${C[i % 4]};animation-duration:${4 + Math.random() * 4}s;animation-delay:${-Math.random() * 6}s"></i>`;
  if (deco === 'ballonnen') for (let i = 0; i < 14; i++) h += `<i class="bl" style="left:${Math.random() * 95}%;background:${C[i % 4]};animation-duration:${14 + Math.random() * 12}s;animation-delay:${-Math.random() * 26}s"></i>`;
  D.innerHTML = h;
}

/* ---------- berichten ---------- */
bc.onmessage = async e => {
  const m = e.data || {};
  if (m.type === 'state') {
    $('#conn').hidden = true;
    await loadQuiz(m.P.qid);
    const prev = P; P = m.P; X = m.X || {}; if (X.live) { live = Object.assign(live, X.live); Snd.on = !PREVIEW && live.geluid; $('#beams').classList.toggle('off', !live.spots) }
    endAt = P.left != null ? Date.now() + P.left * 1000 : null;
    if (!prev || P.n !== cur || X.entering) render(); else update();
    if (X.strokes && P.t === 'teken') redraw(X.strokes);
  }
  if (m.type === 'say') { if (!PREVIEW && (live.praat || m.force)) say(m.text) }
  if (m.type === 'fx') { if (m.live) { live = Object.assign(live, m.live); Snd.on = !PREVIEW && live.geluid; $('#beams').classList.toggle('off', !live.spots) } doFx(m.fx) }
  if (m.type === 'draw') { if (m.m.clear) redraw([]); else drawSeg(m.m) }
  if (m.type === 'strokes') redraw(m.L);
};
bc.postMessage({ type: 'hello', started: !PREVIEW && started, preview: PREVIEW });
setTimeout(() => { if (!P) $('#conn').hidden = false }, 2500);

/* ---------- stem van Momo ---------- */
let vv = null; const synth = window.speechSynthesis;
function pickVoice() { try { const v = synth.getVoices().filter(x => /^nl/i.test(x.lang)); vv = v.find(x => /google/i.test(x.name)) || v.find(x => /xander|frank|male|man|guus|maarten/i.test(x.name)) || v[0] || null } catch (e) { } }
if (synth) { pickVoice(); try { synth.onvoiceschanged = pickVoice } catch (e) { } }
function talking(on) { $$('#scenes .momo').forEach(m => m.classList.toggle('talk', on)); if (!PREVIEW) bc.postMessage({ type: 'talk', on }) }
function say(text) {
  const cc = $('#cc');
  const showCC = () => { if (Q && Q.show.ondertitels) { cc.textContent = text; cc.hidden = false } };
  const hideCC = () => { cc.hidden = true };
  if (!synth || !started) { showCC(); clearTimeout(say._t); say._t = setTimeout(hideCC, 3000 + text.length * 55); return }
  try {
    synth.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = 'nl-NL'; if (vv) u.voice = vv;
    u.rate = Number(Q && Q.show.stemSnelheid) || 1; u.pitch = .85;
    u.onstart = () => { talking(true); showCC() }; u.onend = () => { talking(false); hideCC() }; u.onerror = () => { talking(false); hideCC() };
    synth.speak(u);
  } catch (e) { showCC() }
}
function hush() { try { synth && synth.cancel() } catch (e) { } talking(false); $('#cc').hidden = true }

/* ---------- effecten ---------- */
function confetti(n = 90) { if (Q && !Q.show.confetti) return; const C = ['#ffd93b', '#ff9fcd', '#8fd3ff', '#c4f06a', '#fff', '#ff4f9a']; if (matchMedia('(prefers-reduced-motion:reduce)').matches) n = 20; let h = ''; for (let i = 0; i < n; i++) h += `<i class="conf" style="left:${Math.random() * 100}%;background:${C[i % C.length]};animation-duration:${2.2 + Math.random() * 2.4}s;animation-delay:${Math.random() * .8}s;transform:rotate(${Math.random() * 90}deg)"></i>`; const d = document.createElement('div'); d.innerHTML = h; stage.appendChild(d); setTimeout(() => d.remove(), 6000) }
function flash() { if (Q && !Q.show.flits) return; const f = $('#flash'); f.classList.remove('on'); void f.offsetWidth; f.classList.add('on') }
function curtain(mode) {
  const c = $('#curtain');
  if (mode === 'close') { c.classList.remove('inst'); c.classList.add('closed', 'fast') }
  if (mode === 'open') { c.classList.remove('inst', 'fast'); c.classList.remove('closed') }
  if (mode === 'reveal') { c.classList.add('inst', 'closed'); void c.offsetWidth; later(() => { c.classList.remove('inst', 'fast'); c.classList.remove('closed'); Snd.whoosh() }, 700) }
}
/* vuurwerk op canvas */
const fxc = $('#fxc'), ctx = fxc.getContext('2d'); let parts = [], fxRun = false;
function fireworks(bursts = 6) {
  if (Q && !Q.show.vuurwerk) return;
  fxc.width = stage.clientWidth; fxc.height = stage.clientHeight;
  const C = ['#ffd93b', '#ff9fcd', '#8fd3ff', '#c4f06a', '#ffffff', '#ff6a3d'];
  for (let b = 0; b < bursts; b++) setTimeout(() => {
    const x = fxc.width * (.15 + Math.random() * .7), y = fxc.height * (.12 + Math.random() * .4), c = C[Math.floor(Math.random() * C.length)], n = 70;
    for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n, s = (1.5 + Math.random() * 3.5) * fxc.width / 900; parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, c }) }
    Snd.knal();
    if (!fxRun) { fxRun = true; requestAnimationFrame(fxLoop) }
  }, b * 450 + Math.random() * 200);
}
function fxLoop() {
  ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(0, 0, fxc.width, fxc.height); ctx.globalCompositeOperation = 'lighter';
  parts = parts.filter(p => p.life > 0);
  for (const p of parts) { p.x += p.vx; p.y += p.vy; p.vy += .04 * fxc.width / 900; p.vx *= .985; p.life -= .012; ctx.globalAlpha = Math.max(0, p.life); ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, 2.2 * fxc.width / 900, 0, 7); ctx.fill() }
  ctx.globalAlpha = 1;
  if (parts.length) requestAnimationFrame(fxLoop); else { fxRun = false; ctx.clearRect(0, 0, fxc.width, fxc.height) }
}
function doFx(f) {
  const map = { confetti: () => { confetti(); Snd.tada() }, vuurwerk: () => fireworks(), flits: flash, 'gordijn-dicht': () => { curtain('close'); Snd.whoosh() }, 'gordijn-open': () => { curtain('open'); Snd.whoosh() }, applaus: () => Snd.applaus(), drum: () => Snd.drum(2.5), tada: () => Snd.tada(), ooh: () => Snd.ooh(), boe: () => Snd.boe(), knal: () => Snd.knal(), plop: () => Snd.plop(), tick: () => Snd.tick(), goed: () => Snd.goed(), tijd: () => { Snd.fout() }, buzz: () => Snd.buzz(), fout: () => Snd.fout(), hush, spots: () => { }, live: () => { } };
  if (map[f]) map[f]();
  if (f.startsWith('media-')) { const v = $('#scenes .sc:last-child video, #scenes .sc:last-child audio'); if (v) { if (f === 'media-play') v.play().catch(() => { }); if (f === 'media-pause') v.pause(); if (f === 'media-restart') { v.currentTime = 0; v.play().catch(() => { }) } $$('.eq').forEach(e => e.classList.toggle('paused', v.paused)) } }
}

/* ---------- hulpjes ---------- */
const later = (fn, ms) => timers.push(setTimeout(fn, ms));
const every = (fn, ms) => timers.push(setInterval(fn, ms));
const players = () => (P && P.players) || [];
const pl = id => players().find(p => p.id === id) || { name: '?', color: '#ccc' };
const ranked = () => [...players()].sort((a, b) => b.score - a.score);
const momo = (w, extra = '', cls = '') => momoSVG(`width:${w}cqw;${extra}`, cls);
const hd = (mid, right = '') => `<div class="hd"><span class="logo">${esc(Q ? Q.name : 'Best Moment Of')}</span><span class="pill">${mid}</span><span>${right}</span></div>`;
const itemOf = () => { if (!Q || !P || !P.round) return null; const st = buildSteps(Q)[P.n]; return st && st.i != null ? Q.rounds[st.r].items[st.i] : null };
const stepOf = () => Q && P ? buildSteps(Q)[P.n] : null;
const timerHTML = () => `<div class="timer" id="timer"><svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17" fill="none" stroke="#ffffff30" stroke-width="4"/><circle id="tring" cx="20" cy="20" r="17" fill="none" stroke="var(--acc)" stroke-width="4" stroke-linecap="round" stroke-dasharray="106.8" stroke-dashoffset="0"/></svg><b id="tnum"></b></div>`;
const ACOL = ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)'];
let lastTick = null, timerTotal = 20;
setInterval(() => {
  const n = $('#tnum'); if (!n) return;
  if (P && P.locked) { n.textContent = '0'; $('#tring').style.strokeDashoffset = 106.8; return }
  if (endAt == null) { n.textContent = ''; return }
  const left = Math.max(0, (endAt - Date.now()) / 1000), s = Math.ceil(left);
  n.textContent = s; $('#timer').classList.toggle('low', s <= 5);
  $('#tring').style.strokeDashoffset = 106.8 * (1 - left / Math.max(1, timerTotal));
  if (s !== lastTick && s <= 5 && s > 0) Snd.tick(); lastTick = s;
}, 200);

/* ---------- scènes ---------- */
async function render() {
  if (!Q || !P) return;
  timers.forEach(t => { clearTimeout(t); clearInterval(t) }); timers = [];
  const st = stepOf(); if (!st) return;
  const firstShow = cur === -1;
  cur = P.n;
  let html = '';
  try { html = await S[P.t](st) } catch (e) { console.error(e); html = `<div class="center"><h2 class="t-m">${esc(st.label)}</h2></div>` }
  if (P.n !== cur) return; // inmiddels alweer verder
  scenes.querySelectorAll('.sc').forEach(o => { o.classList.add('out'); setTimeout(() => o.remove(), 460) });
  const el = document.createElement('div'); el.className = 'sc tr-' + (Q.show.overgang || 'zoom'); el.innerHTML = html; scenes.appendChild(el);
  timerTotal = P.left || (P.item && P.item.t) || 20;
  const g = Q.show.gordijn && ((P.t === 'start' && !curtainShown) || P.t === 'ronde' || P.t === 'finale' || P.t === 'beker');
  if (g && started) { curtain('reveal'); curtainShown = true }
  try { ENTER[P.t] && ENTER[P.t](el, st) } catch (e) { console.error(e) }
  update();
}
function update() {
  const el = scenes.querySelector('.sc:last-child'); if (!el) return;
  const a = $('#acount', el); if (a && P.answered) a.textContent = P.answered.length;
  const tt = $('#atotal', el); if (tt) tt.textContent = players().filter(p => p.on).length;
  const ch = $('#chips', el); if (ch) { const known = new Set($$('[data-pid]', ch).map(x => x.dataset.pid)); const ps = players(); if (ps.length !== known.size || ps.some(p => !known.has(p.id))) ch.innerHTML = ps.map(p => `<span class="chip ${known.has(p.id) ? '' : 'pop'} ${p.on ? '' : 'off'}" data-pid="${esc(p.id)}">${avatar(p)}${esc(p.name)}</span>`).join(''); const n = $('#pn', el); if (n) n.textContent = ps.length }
  if (P.answered) $$('[data-ans]', el).forEach(x => x.classList.toggle('on', P.answered.includes(x.dataset.ans)));
  if (P.t === 'mini') UPD.mini(el);
  if (P.t === 'buzzer') UPD.buzzer(el);
  if (P.t === 'teken') UPD.teken(el);
  if (P.t === 'stemmen') { const v = $('#vb', el); if (v) v.style.width = (P.answered.length / Math.max(1, players().filter(p => p.on).length) * 100) + '%' }
  if (P.locked && ['vraag', 'stemmen', 'teken'].includes(P.t) && !el._locked) { el._locked = true; const s = $('#stopmsg', el); if (s) s.hidden = false; el.querySelectorAll('audio,video').forEach(m => m.pause()) }
}
async function mediaHTML(it, cls = '') {
  if (!it || !it.media) return '';
  const u = await mediaURL(it.media); if (!u) return '';
  if (it.mtype === 'video') return `<video src="${u}" ${PREVIEW ? 'muted' : ''} playsinline preload="auto" class="${cls}"></video>`;
  if (it.mtype === 'audio') return `<audio src="${u}" preload="auto" ${PREVIEW ? 'muted' : ''}></audio><div class="eq">${'<i></i>'.repeat(9).replace(/<i><\/i>/g, () => `<i style="animation-delay:${-Math.random()}s"></i>`)}</div>`;
  return `<img src="${u}" alt="" class="${cls}">`;
}
function autoplay(el, delay = 800) { const m = el.querySelector('video,audio'); if (!m) return; later(() => { m.play().then(() => $$('.eq', el).forEach(e => e.classList.remove('paused'))).catch(() => { $$('.eq', el).forEach(e => e.classList.add('paused')) }) }, delay); m.addEventListener('pause', () => $$('.eq', el).forEach(e => e.classList.add('paused'))); m.addEventListener('play', () => { $$('.eq', el).forEach(e => e.classList.remove('paused')); if (!PREVIEW) bc.postMessage({ type: 'media', state: 'play' }) }); m.addEventListener('ended', () => { if (!PREVIEW) bc.postMessage({ type: 'media', state: 'end' }) }) }
function bars(el) { later(() => $$('[data-w]', el).forEach(b => b.style.width = b.dataset.w + '%'), 300) }
function standRows(list, top = 8) {
  const max = Math.max(1, ...list.map(p => p.score));
  return list.slice(0, top).map((p, i) => `<div class="sr rise ${i ? '' : 'first'}" style="animation-delay:${i * .12}s"><span>${i + 1}</span>${avatar(p)}<span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span><span class="bar" style="background:transparent"><b data-w="${Math.max(2, Math.round(p.score / max * 100))}" style="background:${esc(p.color)}"></b></span><span class="n">${nl(p.score)} punten</span></div>`).join('');
}
function countdownBig(el, from, done) { let n = from; const c = $('#cd', el); const t = setInterval(() => { n--; if (!c.isConnected) return clearInterval(t); if (n > 0) { c.textContent = n; c.classList.remove('tick'); void c.offsetWidth; c.classList.add('tick'); Snd.tick() } else { clearInterval(t); done && done() } }, 1000); timers.push(t) }

const S = {
  start: () => `<div class="center"><div>${momo(16, 'margin:0 auto 1cqw', 'bob')}<h1 class="t-xl rise" style="font-size:${Q.name.length > 18 ? 7 : 9}cqw">${esc(Q.name.replace(/\s*\d{4}$/, ''))} <span class="y">${esc(String(Q.year || ''))}</span></h1><div class="sub rise" style="animation-delay:.2s;margin-top:1.4cqw">${esc(Q.subtitle || '')}</div></div></div>`,
  opening: () => `${hd('Welkom')}<div class="center"><div style="display:flex;align-items:flex-end;gap:3cqw;text-align:left;padding:0 6cqw">${momo(24, '', 'pop')}<div><div class="bub rise" style="font-size:3.2cqw;animation-delay:.4s">Goedenavond, dames en heren!</div><br><div class="bub rise" style="margin-top:1.4cqw;animation-delay:1.2s;font-size:1.9cqw">${esc(Q.opening || '')}</div></div></div></div>`,
  lobby: () => { const u = joinURL(P.room, P.b || 0); return `${hd('Iedereen binnen?', '<b id="pn">0</b> spelers')}<div style="position:absolute;inset:8.5cqw 4cqw 5cqw;display:grid;grid-template-columns:1.35fr 1fr;gap:4cqw;align-items:center">
    <div><h2 class="t-l">Doe mee met<br>je telefoon</h2><div class="sub" style="margin:1.4cqw 0 2.4cqw">Scan de code, typ je naam en kies een kleur.</div><div class="chips" id="chips"></div></div>
    <div class="wcard" style="display:grid;justify-items:center;gap:1.2cqw;text-align:center"><div style="width:22cqw;height:22cqw">${qrSVG(u)}</div><div style="font-size:1.5cqw;color:#6b6488">of ga naar de site en typ de code</div><div class="code">${esc(P.room)}</div></div></div>
    ${momo(8.5, 'position:absolute;right:2cqw;bottom:1cqw', 'bob')}` },
  uitleg: () => { const cards = Q.rounds.map((r, i) => `<div class="wcard pop" style="animation-delay:${.2 + i * .2}s;padding:1.6cqw"><div style="background:${ROUND_TYPES[r.type].col};border-radius:1.6cqw;height:6cqw;display:grid;place-items:center;font-size:3cqw;font-weight:900">${i + 1}</div><div style="font-size:1.9cqw;font-weight:800;margin-top:1cqw;line-height:1.1">${esc(r.title)}</div></div>`);
    if (Q.finale.moments.length) cards.push(`<div class="wcard pop" style="animation-delay:${.2 + cards.length * .2}s;padding:1.6cqw"><div style="background:var(--p2);border-radius:1.6cqw;height:6cqw;display:grid;place-items:center"><svg viewBox="0 0 20 20" style="width:3.4cqw;color:#fff"><use href="#star"/></svg></div><div style="font-size:1.9cqw;font-weight:800;margin-top:1cqw;line-height:1.1">Finale</div></div>`);
    cards.push(`<div class="wcard pop" style="animation-delay:${.2 + cards.length * .2}s;padding:1.6cqw"><div style="background:var(--p3);border-radius:1.6cqw;height:6cqw;display:grid;place-items:center">${cupSVG('width:4cqw')}</div><div style="font-size:1.9cqw;font-weight:800;margin-top:1cqw;line-height:1.1">Meeste punten wint de beker</div></div>`);
    return `${hd('Zo werkt het')}<div class="center"><div style="width:90%"><h2 class="t-l rise" style="margin-bottom:3.4cqw">${Q.rounds.length} rondes${Q.finale.moments.length ? ' en een finale' : ''}</h2><div style="display:grid;grid-template-columns:repeat(${Math.min(cards.length, 7)},1fr);gap:1.6cqw">${cards.join('')}</div></div></div>` },
  ronde: st => { const r = Q.rounds[st.r]; return `<div class="center"><div><div class="sub rise">Ronde ${st.r + 1} van ${Q.rounds.length}</div><h1 class="t-xl pop" style="animation-delay:.3s;margin:1cqw 0;font-size:${r.title.length > 16 ? 7 : 9}cqw">${esc(r.title)}</h1><span class="cat rise" style="animation-delay:.6s;background:${ROUND_TYPES[r.type].col}">${esc(ROUND_TYPES[r.type].label)}</span></div></div>${momo(13, 'position:absolute;left:5cqw;bottom:2cqw', 'bob')}` },
  vraag: async st => {
    const r = Q.rounds[st.r], it = r.items[st.i], k = P.item.kind, zoom = r.type === 'foto' && it.mtype === 'image', md = await mediaHTML(it, zoom ? 'zoomfoto' : '');
    const head = hd(esc(r.title), `Vraag ${st.i + 1}/${r.items.length}`);
    const hasImg = md && it.mtype !== 'audio';
    let body = '';
    if (k === 'nooit') body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:2cqw">${['🙋 Ik wel', '🙅 Ik nooit'].map((a, i) => `<div class="qa pop" style="animation-delay:${.3 + i * .15}s;background:${ACOL[i * 2]};justify-content:center;font-size:3.6cqw">${a}</div>`).join('')}</div>`;
    if (k === 'open') body = `<div class="wcard pop" style="text-align:center;font-size:2.6cqw;font-weight:800;animation-delay:.3s">${it.hint ? `<span class="cat" style="margin-right:1cqw">${esc(it.hint)}</span>` : ''}⌨️ Typ je antwoord op je telefoon</div>`;
    if (k === 'volgorde') body = `<div style="display:grid;grid-template-columns:repeat(${P.item.a.length},1fr);gap:1.4cqw">${P.item.a.map((a, i) => `<div class="qa pop" style="animation-delay:${.3 + i * .12}s;background:${ACOL[i % 4]};flex-direction:column;justify-content:center;text-align:center;font-size:2.4cqw;min-height:12cqw">${esc(a)}</div>`).join('')}</div><div class="sub">Zet ze op je telefoon in de goede volgorde</div>`;
    if (k === 'keuze') body = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:1.6cqw">${P.item.a.map((a, i) => `<div class="qa pop" style="animation-delay:${.3 + i * .12}s;background:${ACOL[i]};${hasImg ? 'font-size:2.2cqw;padding:1.4cqw' : ''}"><span class="l">${'ABCD'[i]}</span>${esc(a)}</div>`).join('')}</div>`;
    if (k === 'getal') body = `<div class="wcard pop" style="text-align:center;font-size:3cqw;font-weight:800;animation-delay:.3s">🔢 Typ je getal op je telefoon</div>`;
    if (k === 'wie') body = `<div class="chips" style="justify-content:center">${players().map(p => `<span class="chip pop" data-ans="${esc(p.id)}">${avatar(p)}${esc(p.name)}</span>`).join('')}</div>`;
    const q = r.type === 'emoji' ? `<div class="pop" style="font-size:11cqw;line-height:1.1">${esc(it.q)}</div>` : `<h2 style="font-size:${(it.q || '').length > 70 ? 3.2 : 3.9}cqw;line-height:1.1">${r.type === 'nooit' && !/^ik heb/i.test(it.q) ? 'Ik heb nog nooit… ' : ''}${esc(it.q)}</h2>`;
    const zt = zoom ? `<style>.zoomfoto{--zt:${Math.max(5, Number(it.t) || 20)}s}</style>` : '';
    const main = zt + (hasImg ? `<div style="position:absolute;left:4cqw;right:4cqw;top:7.5cqw;bottom:13cqw;display:grid;grid-template-columns:1.1fr 1fr;gap:3cqw"><div class="media">${md}</div><div style="display:flex;flex-direction:column;gap:2.4cqw;justify-content:center">${q}${body}</div></div>`
      : `<div style="position:absolute;left:5cqw;right:5cqw;top:8cqw;bottom:13cqw;display:flex;flex-direction:column;justify-content:center;gap:3cqw;text-align:center">${q}${md ? `<div style="display:grid;place-items:center">${md}</div>` : ''}${body}</div>`);
    return `${head}${main}<div class="foot">${momo(6.5)}<span class="bub" style="font-size:1.6cqw" id="stopmsg" hidden>Tijd is om!</span><span style="margin-left:auto"><b id="acount">0</b> van <span id="atotal">0</span> ${k === 'wie' ? 'gekozen' : 'geantwoord'}</span>${timerHTML()}</div>`;
  },
  uitslag: async st => {
    const r = Q.rounds[st.r], it = r.items[st.i], R = P.reveal || {}, k = P.item.kind;
    const head = hd(esc(r.title), `Vraag ${st.i + 1}/${r.items.length}`);
    const bubble = it.momo ? `${momo(8, 'position:absolute;left:4cqw;bottom:1.4cqw')}<div class="bub" style="position:absolute;left:13.5cqw;bottom:4.6cqw;font-size:1.7cqw">${esc(it.momo)}</div>` : momo(8, 'position:absolute;left:4cqw;bottom:1.4cqw');
    const fastChips = (d = 1) => (R.fast || []).map((x, i) => `<div class="chip rise" style="animation-delay:${d + i * .25}s">${avatar(pl(x.pid))}${esc(pl(x.pid).name)} <b class="y">+${x.pts}</b></div>`).join('');
    if (k === 'buzzer') { const w = R.winner ? pl(R.winner) : null;
      return `${head}<div class="center"><div><div class="sub">${esc(it.q)}</div><h1 class="pop y" style="font-size:7cqw;margin:1.4cqw 0">${esc(R.ans || '')}</h1>${w ? `<div class="chip rise" style="display:inline-flex;font-size:2.6cqw;animation-delay:.6s">${avatar(w)}${esc(w.name)} <b class="y">+${(R.res[R.winner] || {}).pts || 0}</b></div>` : '<div class="sub">Niemand had hem goed</div>'}</div></div>${bubble}` }
    if (k === 'open') return `${head}<div class="center"><div style="width:86%"><div class="sub">${r.type === 'emoji' ? `<span style="font-size:6cqw">${esc(it.q)}</span>` : esc(it.q)}</div><h1 class="pop y" style="font-size:6.4cqw;margin:1.4cqw 0">${esc(R.ans || '')}</h1>
      <div style="display:flex;gap:1.4cqw;justify-content:center;flex-wrap:wrap">${fastChips(.8) || '<div class="sub">Niemand had het goed!</div>'}</div>
      <div style="display:flex;gap:1cqw;justify-content:center;flex-wrap:wrap;margin-top:2cqw">${(R.wrong || []).map(x => `<span class="gbub">${avatar(pl(x.pid))}<s>${esc(x.v)}</s></span>`).join('')}</div></div></div>${bubble}`;
    if (k === 'volgorde') return `${head}<div style="position:absolute;left:5cqw;right:5cqw;top:8cqw"><h2 style="font-size:3cqw;margin-bottom:2.4cqw;text-align:center">${esc(it.q)}</h2><div style="display:grid;grid-template-columns:repeat(${P.item.a.length},1fr);gap:1.4cqw">${P.item.a.map((a, i) => `<div class="qa rise" style="animation-delay:${.3 + i * .4}s;background:${ACOL[i % 4]};flex-direction:column;justify-content:center;text-align:center;font-size:2.4cqw;min-height:12cqw"><span class="l">${i + 1}</span>${esc(a)}</div>`).join('')}</div>
      <div style="display:flex;gap:1.4cqw;justify-content:center;margin-top:2.6cqw">${fastChips(2) || '<div class="sub">Niemand had alles goed</div>'}</div></div>${bubble}`;
    if (k === 'nooit') { const col = (ids, t, i) => `<div class="wcard pop" style="animation-delay:${.3 + i * .2}s;${R.min === i ? 'box-shadow:0 0 0 .8cqw var(--acc)' : 'opacity:.85'}"><div style="font-size:3.2cqw;font-weight:900;margin-bottom:1.4cqw">${t} <span style="color:var(--mut)">${ids.length}</span></div><div class="chips">${ids.map(id => `<span class="chip" style="background:#ebe6ff">${avatar(pl(id))}${esc(pl(id).name)}</span>`).join('') || '<span style="color:var(--mut)">niemand</span>'}</div>${R.min === i ? `<div style="margin-top:1.4cqw;font-weight:800">+${nl(r.points)} punten!</div>` : ''}</div>`;
      return `${head}<div style="position:absolute;left:5cqw;right:5cqw;top:8cqw"><h2 style="font-size:3.2cqw;margin-bottom:2.4cqw;text-align:center">${esc(it.q)}</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:3cqw">${col(R.wel || [], '🙋 Ik wel', 0)}${col(R.nooit || [], '🙅 Ik nooit', 1)}</div></div>` }
    if (k === 'keuze') {
      const tot = Math.max(1, (R.dist || []).reduce((a, b) => a + b, 0));
      return `${head}<div style="position:absolute;left:5cqw;right:5cqw;top:7.5cqw"><h2 style="font-size:3cqw;margin-bottom:2cqw;text-align:center">${esc(it.q)}</h2><div style="display:grid;grid-template-columns:1fr 1fr;gap:1.6cqw">${P.item.a.map((a, i) => `<div class="qa ans-r" data-c="${i === it.c ? 1 : 0}" style="background:${ACOL[i]};font-size:2.6cqw"><span class="l">${'ABCD'[i]}</span>${esc(a)}<span class="cnt">${(R.dist || [])[i] || 0}</span></div>`).join('')}</div>
      <div style="display:flex;gap:1.4cqw;justify-content:center;margin-top:2.4cqw">${(R.fast || []).map((x, i) => `<div class="chip rise" style="animation-delay:${1 + i * .25}s">${avatar(pl(x.pid))}${esc(pl(x.pid).name)} <b class="y">+${x.pts}</b></div>`).join('') || `<div class="sub">${tot > 1 || (R.dist || []).some(Boolean) ? 'Niemand had het goed!' : 'Niemand heeft geantwoord.'}</div>`}</div></div>${bubble}`;
    }
    if (k === 'getal') return `${head}<div style="position:absolute;left:5cqw;right:5cqw;top:8cqw;display:grid;grid-template-columns:1fr 1.1fr;gap:4cqw;align-items:center"><div style="text-align:center"><div class="sub">${esc(it.q)}</div><div class="pop y" style="font-size:12cqw;font-weight:900;line-height:1;margin-top:1cqw">${esc(nl(it.n))}</div></div>
      <div style="display:grid;gap:1cqw">${(R.rank || []).map((x, i) => `<div class="sr rise" style="grid-template-columns:3cqw 4.2cqw 1fr 10cqw 8cqw;animation-delay:${.6 + i * .15}s"><span>${i + 1}</span>${avatar(pl(x.pid))}<span>${esc(pl(x.pid).name)}</span><span class="n">${esc(nl(x.v))}</span><b class="y" style="text-align:right">+${x.pts}</b></div>`).join('') || '<div class="sub">Geen antwoorden</div>'}</div></div>${bubble}`;
    /* wie */
    const top = (R.topIds || []).map(pl), tot = Math.max(1, ...(R.tally || []).map(x => x.n));
    return `${head}<div style="position:absolute;left:5cqw;right:5cqw;top:7.5cqw;bottom:4cqw;display:grid;grid-template-columns:1fr 1.1fr;gap:4cqw;align-items:center">
      <div style="text-align:center"><div class="sub" style="margin-bottom:2cqw">${esc(it.q)}</div><div style="display:flex;justify-content:center;gap:2cqw">${top.map(p => `<div class="pop"><span class="av" style="width:${top.length > 1 ? 13 : 20}cqw;height:${top.length > 1 ? 13 : 20}cqw;font-size:${top.length > 1 ? 6 : 10}cqw;background:${esc(p.color)}">${esc(p.name.charAt(0).toUpperCase())}</span><div class="t-m y" style="margin-top:1cqw">${esc(p.name)}</div></div>`).join('') || '<div class="t-m">Geen stemmen</div>'}</div></div>
      <div style="display:grid;gap:1cqw">${(R.tally || []).slice(0, 7).map((x, i) => `<div class="sr rise" style="grid-template-columns:4.2cqw 12cqw 1fr 4cqw;animation-delay:${.4 + i * .12}s">${avatar(pl(x.pid))}<span>${esc(pl(x.pid).name)}</span><span class="bar"><b data-w="${Math.round(x.n / tot * 100)}"></b></span><b>${x.n}</b></div>`).join('')}</div></div>`;
  },
  buzzer: st => { const r = Q.rounds[st.r], it = r.items[st.i];
    return `${hd(esc(r.title), `Vraag ${st.i + 1}/${r.items.length}`)}<div style="position:absolute;left:5cqw;right:5cqw;top:9cqw;text-align:center"><h2 style="font-size:${it.q.length > 70 ? 3.4 : 4.4}cqw;line-height:1.1">${esc(it.q)}</h2></div>
    <div class="center" style="top:16cqw" id="bz"></div><div class="foot">${momo(6.5)}<span class="bub" style="font-size:1.6cqw">Typ het antwoord op je telefoon. Wie het eerst goed heeft, wint!</span><span style="margin-left:auto"></span>${timerHTML()}</div>` },
  mini: st => {
    const it = itemOf(), g = MINIGAMES[it.game], r = Q.rounds[st.r];
    let body = '';
    if (it.game === 'shake') body = `<div id="btl" style="position:absolute;left:5cqw;right:5cqw;top:15cqw;bottom:9cqw;display:grid;grid-template-columns:repeat(${Math.max(1, players().length)},minmax(0,9cqw));justify-content:center;gap:2cqw;align-items:end">${players().map((p, i) => `<div style="display:grid;grid-template-rows:1fr auto;justify-items:center;height:100%;gap:.6cqw;font-size:1.5cqw;font-weight:700"><svg viewBox="0 0 40 120" preserveAspectRatio="xMidYMax meet" style="width:100%;height:100%;overflow:visible"><clipPath id="bc${i}"><path d="M16 4h8v22c0 6 10 10 10 20v64a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V46c0-10 10-14 10-20z"/></clipPath><rect class="lv" data-p="${esc(p.id)}" x="0" y="118" width="40" height="120" fill="${esc(p.color)}" clip-path="url(#bc${i})" style="transition:y .35s"/><use href="#bottle"/><text class="pop-t" data-p="${esc(p.id)}" x="20" y="0" text-anchor="middle" font-size="14" font-weight="900" fill="#fff" opacity="0">KNAL!</text></svg><span style="max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(p.name)}</span></div>`).join('')}</div>`;
    const cat = g.cat;
    if (it.game !== 'shake' && (cat === 'cnt' || cat === 'prog')) body = `<div style="position:absolute;left:6cqw;right:6cqw;top:15cqw;bottom:9cqw;display:grid;gap:.8cqw;align-content:center">${players().slice(0, 12).map(p => `<div style="display:grid;grid-template-columns:4cqw 12cqw 1fr 6cqw;gap:1cqw;align-items:center;font-size:1.7cqw;font-weight:700">${avatar(p)}<span>${esc(p.name)}</span><span class="bar" style="height:2cqw"><b class="tk" data-p="${esc(p.id)}" style="background:${esc(p.color)};transition:width .3s"></b></span><b class="tkn" data-p="${esc(p.id)}">0</b></div>`).join('')}</div>`;
    if (cat === 'hold' || it.game === 'stopklok' || it.game === 'onthoud') body = `<div id="seq" style="position:absolute;left:0;right:0;top:17cqw;display:flex;gap:2cqw;justify-content:center;z-index:3"></div>${it.game === 'stopklok' ? '<div class="center" style="z-index:2"><div><div class="sub">Stop op precies</div><div class="y" style="font-size:16cqw;font-weight:900;line-height:1">10,00</div></div></div>' : ''}${cat === 'hold' ? '<div class="center" style="z-index:2"><div style="font-size:14cqw">👆</div></div>' : ''}<div id="rlist" style="position:absolute;left:4cqw;right:4cqw;bottom:4cqw;display:flex;flex-wrap:wrap;gap:1cqw;justify-content:center;z-index:3"></div>`;
    if (it.game === 'reactie') body = `<div class="react" id="react"></div><div id="rlist" style="position:absolute;left:0;right:0;bottom:4cqw;display:flex;flex-wrap:wrap;gap:1cqw;justify-content:center;z-index:3"></div>`;
    return `${it.game === 'reactie' ? '' : hd(esc(r.title), it.game !== 'reactie' ? 'nog <b id="mt">–</b> s' : '')}${body}<div class="center" id="mtop" style="align-items:start;padding-top:7.5cqw;pointer-events:none;z-index:4"><div><h2 class="t-m">${esc(g.label)}</h2><div class="sub" id="mhint">${esc(g.uitleg)}</div></div></div>
      <div class="center" id="cdw" style="z-index:5"><div class="big tick" id="cd">3</div></div>`;
  },
  'mini-uitslag': st => { const R = P.reveal || { rank: [] }, it = itemOf(), rk = R.rank || [];
    const pod = [1, 0, 2].map(i => rk[i] ? `<div style="display:flex;flex-direction:column;align-items:center;gap:1cqw" class="rise" ><span class="av" style="width:${i ? 8 : 11}cqw;height:${i ? 8 : 11}cqw;font-size:${i ? 4 : 5.5}cqw;background:${esc(pl(rk[i].pid).color)}">${esc((rk[i].name || '?').charAt(0).toUpperCase())}</span><b style="font-size:2.2cqw">${esc(rk[i].name)}</b><span class="sub">${esc(rk[i].txt)}</span><div style="width:16cqw;height:${[14, 9, 6][i]}cqw;background:${['var(--acc)', '#ffffffcc', '#ffffff88'][i]};border-radius:1.4cqw 1.4cqw 0 0;display:grid;place-items:center;color:var(--navy);font-size:4cqw;font-weight:900">${i + 1}</div></div>` : '<div style="width:16cqw"></div>').join('');
    return `${hd(esc(MINIGAMES[it.game].label), 'uitslag')}<div class="center" style="align-items:start;padding-top:7.5cqw"><h2 class="t-m">${rk[0] ? esc(rk[0].name) + ' wint!' : 'Niemand deed mee'}</h2></div><div style="position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:center;align-items:flex-end;gap:2cqw">${pod}</div>${momo(9, 'position:absolute;right:3cqw;bottom:2cqw', 'bob')}` },
  teken: st => { const it = itemOf(), d = pl(P.drawer), r = Q.rounds[st.r];
    return `${hd(esc(r.title), 'Tekening ' + (st.i + 1) + '/' + r.items.length)}<div class="canvas"><canvas id="cv" width="1000" height="750"></canvas></div>
    <div style="position:absolute;left:62cqw;right:3cqw;top:7.5cqw;bottom:3cqw;display:flex;flex-direction:column;gap:1.6cqw">
     <div style="display:flex;align-items:center;gap:1.2cqw">${P.drawer ? avatar(d) : ''}<div><div class="sub">Tekenaar</div><b style="font-size:2.6cqw">${esc(P.drawer ? d.name : 'Niemand')}</b></div><span style="margin-left:auto">${timerHTML()}</span></div>
     <div style="font-size:3.4cqw;font-weight:900;letter-spacing:.3em">${esc(String(it.word || '').replace(/\S/g, '_ ').trim())}</div>
     <div class="sub">Geraden: <b id="acount">0</b></div><div class="chips" id="gok"></div><div id="feed" style="display:flex;flex-direction:column;gap:.8cqw;margin-top:auto;align-items:flex-start"></div></div>
     <div class="bub" id="stopmsg" hidden style="position:absolute;left:20cqw;bottom:3cqw">Tijd is om!</div>` },
  'teken-uitslag': st => { const it = itemOf(), R = P.reveal || {}, d = pl(R.drawer);
    return `${hd('Teken het', 'uitslag')}<div class="canvas"><canvas id="cv" width="1000" height="750"></canvas></div>
    <div style="position:absolute;left:62cqw;right:3cqw;top:8cqw;display:flex;flex-direction:column;gap:1.6cqw"><div class="sub">Het was…</div><h2 class="pop y" style="font-size:6cqw">${esc(it.word)}</h2>
    <div class="sub">${R.n ? R.n + ' keer geraden' : 'Niemand had het'}${R.drawer ? ' · ' + esc(d.name) + ' +' + ((R.res || {})[R.drawer]?.pts || 0) : ''}</div>
    <div style="display:grid;gap:.8cqw">${(R.list || []).slice(0, 6).map((x, i) => `<div class="chip rise" style="animation-delay:${.4 + i * .15}s">${avatar(pl(x.pid))}${esc(pl(x.pid).name)} <b class="y">+${x.pts}</b></div>`).join('')}</div></div>` },
  stand: st => `${hd('Tussenstand', st.r != null ? 'na ronde ' + (st.r + 1) : '')}<div class="center" style="align-items:start;padding-top:7.5cqw"><h2 class="t-m">${ranked()[0] ? esc(ranked()[0].name) + ' aan kop!' : 'Tussenstand'}</h2></div><div style="position:absolute;left:5cqw;right:5cqw;top:14.5cqw;display:grid;gap:1cqw">${standRows(ranked())}</div>${momo(8, 'position:absolute;right:2.4cqw;bottom:1.4cqw')}`,
  finale: () => `<div class="center"><div><div class="sub rise">De finale</div><h1 class="pop" style="font-size:${Q.finale.title.length > 22 ? 6.4 : 8}cqw;animation-delay:.3s;margin:1cqw 0">${esc(Q.finale.title)}</h1><div class="sub rise" style="animation-delay:.8s">Kijken, stemmen, envelop. ${nl(Q.finale.bonusStar)} bonuspunten voor de hoofdrol.</div></div></div>${momo(12, 'position:absolute;left:4cqw;bottom:2cqw', 'bob')}`,
  moment: async st => { const m = Q.finale.moments[st.i], md = await mediaHTML(m, m.mtype === 'image' ? 'kb' : ''), star = players().find(p => norm(p.name) === norm(m.star));
    return `${hd(esc(Q.finale.title), `Moment ${st.i + 1}/${Q.finale.moments.length}`)}<div style="position:absolute;inset:7.5cqw 3cqw 3cqw;display:grid;grid-template-columns:${md ? '1.75fr 1fr' : '1fr'};gap:2.6cqw">
    ${md ? `<div class="media">${md}</div>` : ''}<div style="display:flex;flex-direction:column;gap:1.4cqw;${md ? '' : 'justify-content:center;text-align:center;align-items:center'}"><span class="cat" style="align-self:${md ? 'flex-start' : 'center'}">Moment ${st.i + 1}</span><h3 style="font-size:${md ? 3.6 : 6}cqw" class="pop">${esc(m.title)}</h3>
    ${m.star ? `<div style="display:flex;align-items:center;gap:1cqw;font-size:1.9cqw;color:var(--mut)">${avatar(star || { name: m.star, color: '#ffffff88' })}In de hoofdrol: ${esc(m.star)}</div>` : ''}<div style="font-size:1.6cqw;color:var(--mut)">${esc([m.where, m.by ? 'ingestuurd door ' + m.by : ''].filter(Boolean).join(' · '))}</div>
    ${m.quote ? `<div style="display:flex;align-items:center;gap:1.2cqw;margin-top:auto">${momo(7.5)}<span class="bub" style="font-size:1.6cqw">${esc(m.quote)}</span></div>` : ''}</div></div>` },
  stemmen: async () => { const ms = Q.finale.moments; const th = await Promise.all(ms.map(async m => m.media && m.mtype === 'image' ? `<img src="${await mediaURL(m.media)}" alt="">` : m.media && m.mtype === 'video' ? `<video src="${await mediaURL(m.media)}#t=1" muted preload="metadata"></video>` : `<svg viewBox="0 0 20 20" style="width:5cqw;color:#fff"><use href="#star"/></svg>`));
    return `${hd(esc(Q.finale.title), 'stem nu')}<div class="center" style="align-items:start;padding-top:7.5cqw"><h2 class="t-m">Welk moment wint?</h2></div>
    <div style="position:absolute;left:4cqw;right:4cqw;top:15cqw;display:grid;grid-template-columns:repeat(${Math.min(ms.length, 4)},1fr);gap:2cqw">${ms.map((m, i) => `<div class="vc pop" style="animation-delay:${i * .15}s"><div class="th" style="${ms.length > 4 ? 'aspect-ratio:16/7' : ''}">${th[i]}</div><div class="tt"><span class="nr">${i + 1}</span>${esc(m.title)}</div></div>`).join('')}</div>
    <div class="foot">${momo(6.5)}<span class="bub" style="font-size:1.6cqw">Stem op je telefoon!</span><span><b id="acount">0</b> gestemd</span><span class="bar" style="flex:1"><b id="vb"></b></span>${timerHTML()}</div>` },
  envelop: () => `<div class="center"><div><div class="sub">${esc(Q.finale.title)} is…</div><svg viewBox="0 0 120 90" class="shake" style="width:26cqw;margin:3cqw auto 0;display:block"><use href="#env"/></svg></div></div>${momo(14, 'position:absolute;left:6cqw;bottom:2cqw', 'bob')}<div class="bub" style="position:absolute;left:20cqw;bottom:13cqw">Tromgeroffel, alstublieft!</div>`,
  winnaar: async () => { const R = P.reveal || {}, w = R.winner; if (!w) return `<div class="center"><h2 class="t-l">Er is niet gestemd!</h2></div>`;
    const m = Q.finale.moments[w.i], star = players().find(p => norm(p.name) === norm(m.star)), md = m.media ? await mediaHTML(m, 'kb') : '';
    const max = Math.max(1, ...R.tally);
    return `${hd('Finale', esc(Q.finale.title))}<div style="position:absolute;inset:7cqw 5cqw 4cqw;display:grid;grid-template-columns:1fr 1.2fr;gap:4cqw;align-items:center">
    <div style="display:grid;place-items:center;position:relative">${md && m.mtype === 'image' ? `<div class="media pop" style="width:100%;aspect-ratio:4/3;box-shadow:0 0 0 .8cqw #fff">${md}</div>` : `<span class="av pop" style="width:22cqw;height:22cqw;font-size:11cqw;background:${esc(star ? star.color : 'var(--p2)')}">${esc((m.star || '★').charAt(0).toUpperCase())}</span>`}${cupSVG('width:10cqw;position:absolute;right:0;bottom:-2cqw;transform:rotate(12deg)')}</div>
    <div><div class="sub">${esc(Q.finale.title)}</div><h1 class="pop y" style="font-size:${w.title.length > 30 ? 3.6 : 4.6}cqw;animation-delay:.2s;margin:.6cqw 0 1cqw">${esc(w.title)}</h1><div style="font-size:2.1cqw;font-weight:700;margin-bottom:2.4cqw">${w.star ? `+${nl(Q.finale.bonusStar)} voor ${esc(w.star)} · ` : ''}+${nl(Q.finale.bonusVoter)} voor wie erop stemde</div>
    ${Q.finale.moments.map((mm, i) => `<div style="display:grid;grid-template-columns:18cqw 1fr 3cqw;gap:1.2cqw;align-items:center;font-size:1.6cqw;margin-bottom:1cqw"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(mm.title)}</span><span class="bar"><b data-w="${Math.round((R.tally[i] || 0) / max * 100)}" style="${R.win.includes(i) ? '' : 'background:#ffffff77'}"></b></span><b style="text-align:right">${R.tally[i] || 0}</b></div>`).join('')}</div></div>` },
  eind: () => `${hd('Eindstand', 'na de finale')}<div class="center" style="align-items:start;padding-top:7.5cqw"><h2 class="t-m">Wat een avond!</h2></div><div style="position:absolute;left:5cqw;right:5cqw;top:14.5cqw;display:grid;gap:1cqw">${standRows([...ranked()].reverse().slice(-8).reverse())}</div>${momo(8, 'position:absolute;right:2.4cqw;bottom:1.4cqw')}`,
  beker: () => { const w = ranked()[0]; return `<div style="position:absolute;inset:4cqw 6cqw;display:grid;grid-template-columns:1fr 1fr;gap:3cqw;align-items:center"><div style="position:relative;display:grid;place-items:center">${cupSVG('width:26cqw;filter:drop-shadow(0 0 4cqw #ffd93b88)')}${momo(11, 'position:absolute;left:0;bottom:-1cqw', 'bob')}</div>
    <div><div class="sub">De winnaar van ${esc(Q.name)}</div><h1 class="pop y" id="wname" style="font-size:${w && w.name.length > 8 ? 7 : 9}cqw;animation-delay:2.4s;margin:1cqw 0">${esc(w ? w.name : '…')}!</h1><div style="font-size:2.2cqw;font-weight:700" class="rise" >${w ? nl(w.score) + ' punten' : ''}</div><div class="sub" style="margin-top:2cqw">Neemt de beker een jaar mee naar huis.</div></div></div>` },
  aftellen: () => `<div class="center"><div><div class="sub" id="ct">Nog even…</div><div class="big tick" id="cn">10</div></div></div>${momo(12, 'position:absolute;left:4cqw;bottom:2cqw', 'bob')}`
};

/* ---------- wat er gebeurt bij binnenkomst ---------- */
const ENTER = {
  start: () => { },
  opening: () => { later(() => Snd.plop(), 400); later(() => Snd.plop(), 1200) },
  lobby: () => { },
  uitleg: el => { $$('.wcard', el).forEach((_, i) => later(() => Snd.plop(), 200 + i * 200)) },
  ronde: () => later(() => Snd.fanfare(), 600),
  vraag: el => { $$('.qa', el).forEach((_, i) => later(() => Snd.plop(), 300 + i * 120)); autoplay(el, 900) },
  uitslag: el => {
    later(() => { $$('.ans-r', el).forEach(a => a.classList.add(a.dataset.c === '1' ? 'yes' : 'no')); Snd.goed(); flash(); if ((P.reveal?.fast || []).length || P.item.kind !== 'keuze') confetti(50) }, 700);
    bars(el); if (P.item.kind === 'wie') { later(() => { Snd.tada(); confetti(60) }, 400) }
  },
  mini: el => { const M = P.mini || {}; if (M.phase === 'klaar') { Snd.tick(); countdownBig(el, 3, () => { const c = $('#cdw', el); if (c) c.hidden = true }) } else { const c = $('#cdw', el); if (c) c.hidden = true } },
  'mini-uitslag': () => { Snd.tada(); confetti(80); flash() },
  teken: () => { },
  'teken-uitslag': () => { Snd.tada(); confetti(50) },
  stand: el => { bars(el); [0, 120, 240, 360, 480].forEach(t => later(() => Snd.plop(), t)) },
  finale: () => { Snd.drum(1); later(() => { Snd.tada(); flash() }, 1000) },
  moment: el => autoplay(el, 1200),
  stemmen: () => { },
  envelop: () => Snd.drum(4.5),
  winnaar: el => { Snd.tada(); flash(); confetti(140); bars(el); later(() => Snd.applaus(3), 600) },
  eind: el => { bars(el); [0, 150, 300, 450, 600].forEach(t => later(() => Snd.plop(), t)) },
  beker: el => { Snd.drum(2.2); later(() => { Snd.fanfare(); flash(); confetti(160); fireworks(7); Snd.applaus(4) }, 2400) },
  aftellen: el => {
    const toMidnight = Q.show.aftellen === 'klok';
    const fin = () => { const c = $('.center', el); if (!c) return; c.innerHTML = `<div><h1 class="pop" style="font-size:11cqw">Gelukkig<br><span class="y">nieuwjaar!</span></h1><div class="sub" style="margin-top:2cqw">Tot volgend jaar bij ${esc(Q.name.replace(/\d{4}/, (Q.year || 0) + 1))}</div></div>`; Snd.tada(); confetti(200); fireworks(10); later(() => fireworks(8), 4000); later(() => confetti(150), 1500); say('Gelukkig nieuwjaar!') };
    const cn = $('#cn', el), ct = $('#ct', el);
    if (!toMidnight) { let n = 10; every(() => { n--; if (n > 0) { cn.textContent = n; cn.classList.remove('tick'); void cn.offsetWidth; cn.classList.add('tick'); Snd.tick(); if (n <= 5 && !PREVIEW && live.praat) say(String(n)) } else if (n === 0) fin() }, 1000); return }
    const target = new Date(); target.setHours(24, 0, 0, 0);
    let done = false;
    const upd = () => { const s = Math.ceil((target - Date.now()) / 1000); if (done) return; if (s <= 0) { done = true; return fin() } if (s > 10) { ct.textContent = 'Nog tot middernacht'; const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), ss = s % 60; cn.style.fontSize = '16cqw'; cn.textContent = (h ? h + ':' : '') + String(m).padStart(h ? 2 : 1, '0') + ':' + String(ss).padStart(2, '0') } else { cn.style.fontSize = ''; ct.textContent = 'Tel mee!'; if (cn.textContent !== String(s)) { cn.textContent = s; cn.classList.remove('tick'); void cn.offsetWidth; cn.classList.add('tick'); Snd.tick(); if (!PREVIEW && live.praat) say(String(s)) } } };
    upd(); every(upd, 250);
  }
};
let lastPhase = null;
let lastBuzz = null;
const UPD = {
  buzzer(el) {
    const B = P.buzz || {}, z = $('#bz', el); if (!z) return;
    const W = B.wrong || [], sig = [B.winner, W.length, W.length && W[W.length - 1].v].join('|'); if (z._sig === sig) return; z._sig = sig;
    const wrong = `<div style="display:flex;gap:1cqw;justify-content:center;flex-wrap:wrap;margin-top:2cqw">${W.map((x, i) => `<span class="gbub ${i === W.length - 1 && !B.winner ? 'pop' : ''}">${avatar(pl(x.pid))}<s>${esc(x.v)}</s></span>`).join('')}</div>`;
    if (B.winner) { const w = pl(B.winner); z.innerHTML = `<div class="pop"><span class="av" style="width:16cqw;height:16cqw;font-size:8cqw;background:${esc(w.color)}">${esc(w.name.charAt(0).toUpperCase())}</span><h2 class="t-m y" style="margin-top:1cqw">${esc(w.name)} was het snelst!</h2></div>`; if (lastBuzz !== B.winner) { confetti(80); flash() } }
    else z.innerHTML = `<div><div class="sub blink" style="font-size:3cqw">Wie typt hem als eerste goed?</div>${wrong}</div>`;
    lastBuzz = B.winner;
  },
  mini(el) {
    const M = P.mini || {}, res = M.res || {};
    const mt = $('#mt', el); if (mt) mt.textContent = M.phase === 'go' && endAt ? Math.max(0, Math.ceil((endAt - Date.now()) / 1000)) : '–';
    if (M.phase !== lastPhase) {
      if (M.phase === 'go') { const c = $('#cdw', el); if (c) c.hidden = true; Snd.knal(); $('#mhint', el) && ($('#mhint', el).textContent = 'NU!') }
      if (M.phase === 'eind') { Snd.fout(); const h = $('#mhint', el); if (h) h.textContent = 'Stop!' }
      lastPhase = M.phase;
    }
    if (M.game === 'shake') $$('.lv', el).forEach(r => { const x = res[r.dataset.p] || {}; const v = x.done != null ? 100 : (x.prog || 0); r.setAttribute('y', 118 - v / 100 * 114); const t = el.querySelector(`.pop-t[data-p="${CSS.escape(r.dataset.p)}"]`); if (t && x.done != null && t.getAttribute('opacity') === '0') { t.setAttribute('opacity', '1'); confetti(20) } });
    const cat = (MINIGAMES[M.game] || {}).cat;
    if (cat === 'cnt') { const mx = Math.max(10, ...Object.values(res).map(x => x.n || 0)); $$('.tk', el).forEach(b => { const n = (res[b.dataset.p] || {}).n || 0; b.style.width = n / mx * 100 + '%' }); $$('.tkn', el).forEach(b => b.textContent = (res[b.dataset.p] || {}).n || 0) }
    if (cat === 'prog' && M.game !== 'shake') { $$('.tk', el).forEach(b => { const x = res[b.dataset.p] || {}; b.style.width = (x.done != null ? 100 : x.prog || 0) + '%' }); $$('.tkn', el).forEach(b => { const x = res[b.dataset.p] || {}; b.textContent = x.done != null ? '✨' : Math.round(x.prog || 0) + '%' }) }
    if (M.game === 'onthoud') {
      const sq = $('#seq', el);
      if (sq && M.phase === 'toon' && M.seq && !sq._shown) { sq._shown = 1; $('#mtop', el).hidden = true; M.seq.forEach((c, i) => later(() => { sq.innerHTML = `<div class="pop" style="width:24cqw;height:24cqw;border-radius:4cqw;background:${SEQCOL[c]};box-shadow:0 0 6cqw ${SEQCOL[c]}"></div>`; Snd.tone([523, 659, 784, 988][c], .35, 'triangle', .14) }, 300 + i * 900)); later(() => { sq.innerHTML = '<div class="pop t-m">Nu jullie!</div>' }, 300 + M.seq.length * 900) }
      if (sq && M.phase === 'go' && !sq._go) { sq._go = 1; $('#mtop', el).hidden = false; sq.innerHTML = '' }
      if (sq && M.phase === 'eind' && M.seq) sq.innerHTML = M.seq.map(c => `<div style="width:8cqw;height:8cqw;border-radius:2cqw;background:${SEQCOL[c]}"></div>`).join('');
    }
    if (M.game === 'stopklok' || M.game === 'onthoud' || cat === 'hold') {
      const L = $('#rlist', el), done = M.phase === 'eind';
      const txt = x => M.game === 'stopklok' ? (done ? (x.ms === 0 ? 'precies!' : '±' + (x.ms / 1000).toFixed(2).replace('.', ',') + ' s') : 'gestopt ✔') : M.game === 'onthoud' ? (x.vals ? 'fout ✘' : (x.ms / 1000).toFixed(1).replace('.', ',') + ' s') : x.held != null ? (x.held / 1000).toFixed(1).replace('.', ',') + ' s' : x.holding ? 'houdt vast 👆' : '';
      if (L) L.innerHTML = Object.entries(res).filter(([, x]) => x.ms != null || x.vals || x.held != null || x.holding).map(([pid, x]) => `<span class="chip">${avatar(pl(pid))}${esc(pl(pid).name)} <b>${txt(x)}</b></span>`).join('');
    }
    if (M.game === 'reactie') {
      const r = $('#react', el); if (r) { r.className = 'react ' + (M.phase === 'wacht' ? 'wacht' : M.phase === 'go' ? 'go' : ''); r.textContent = M.phase === 'wacht' ? 'Wacht…' : M.phase === 'go' ? 'NU!' : M.phase === 'eind' ? '' : '' }
      const top = $('#mtop', el); if (top) top.hidden = M.phase === 'wacht' || M.phase === 'go';
      const L = $('#rlist', el); if (L) L.innerHTML = Object.entries(res).filter(([, x]) => x.ms != null || x.vals).sort((a, b) => (a[1].ms ?? 1e9) - (b[1].ms ?? 1e9)).map(([pid, x]) => `<span class="chip">${avatar(pl(pid))}${esc(pl(pid).name)} <b>${x.vals ? 'te vroeg!' : x.ms + ' ms'}</b></span>`).join('');
    }
  },
  teken(el) {
    const g = $('#gok', el); if (g) g.innerHTML = (P.answered || []).map(pid => `<span class="chip pop">${avatar(pl(pid))}${esc(pl(pid).name)} ✔</span>`).join('');
    const f = $('#feed', el); if (f) f.innerHTML = (X.feed || []).map(x => `<span class="gbub">${avatar(x)}<s>${esc(x.g)}</s></span>`).join('');
  }
};

/* ---------- tekening ---------- */
function cv() { return $('#scenes .sc:last-child #cv') }
function drawSeg(s) { const c = cv(); if (!c) return; const g = c.getContext('2d'); g.lineCap = g.lineJoin = 'round'; g.strokeStyle = s.c; g.lineWidth = s.w; const a = s.s; if (a.length < 2) return; g.beginPath(); g.moveTo(a[0], a[1] * .75); if (a.length === 2) g.lineTo(a[0] + .1, a[1] * .75); for (let i = 2; i < a.length; i += 2) g.lineTo(a[i], a[i + 1] * .75); g.stroke() }
function redraw(L) { const c = cv(); if (!c) return; c.getContext('2d').clearRect(0, 0, c.width, c.height); (L || []).forEach(drawSeg) }

/* ---------- starten en volledig scherm ---------- */
function toggleFs() { try { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => { }) } catch (e) { } }
$('#startb').onclick = () => { started = true; bc.postMessage({ type: 'started' }); $('#startov').hidden = true; Snd.A(); toggleFs(); try { synth && synth.speak(new SpeechSynthesisUtterance('')) } catch (e) { } if (P) { cur = -1; render() } };
$('#fsb').onclick = toggleFs;
addEventListener('keydown', e => { if (e.key === 'f' || e.key === 'F') toggleFs() });
