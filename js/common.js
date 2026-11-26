/* Best Moment Of — gedeelde code voor alle schermen */
'use strict';

/* ---------- kleine hulpjes ---------- */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nl = n => Number(n || 0).toLocaleString('nl-NL');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '');
function lev(a, b) { const m = a.length, n = b.length; if (!m) return n; if (!n) return m; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c } return p[n] }
function guessOk(guess, word) { const g = norm(guess), w = norm(word); if (!g || !w) return false; if (g === w) return true; return w.length >= 5 && lev(g, w) <= 1 }

/* ---------- kleuren en thema's ---------- */
const PCOL = ['#ffd93b', '#ff9fcd', '#8fd3ff', '#c4f06a', '#ffb86b', '#7ef0c8', '#c9b2ff', '#ff8a8a', '#fff27a', '#9fb4ff', '#f7b5ff', '#a5f2a0'];
const THEMES = {
  glamour: { label: 'Glamour', s1: '#7357ff', s2: '#5435ee', acc: '#ffd93b', deco: 'glitter' },
  apres: { label: 'Après-ski', s1: '#4a9bff', s2: '#2459c9', acc: '#ffffff', deco: 'sneeuw' },
  disco: { label: 'Disco', s1: '#ff4f9a', s2: '#a52ad1', acc: '#ffd93b', deco: 'disco' },
  tropisch: { label: 'Tropisch', s1: '#14b8a6', s2: '#0e6f8a', acc: '#ffd93b', deco: 'ballonnen' },
  luxe: { label: 'Luxe', s1: '#3b2a7a', s2: '#24184f', acc: '#ffd93b', deco: 'glitter' }
};
function applyTheme(key, root = document.documentElement) {
  const t = THEMES[key] || THEMES.glamour;
  root.style.setProperty('--s1', t.s1); root.style.setProperty('--s2', t.s2); root.style.setProperty('--acc', t.acc);
  return t;
}

const ROUND_TYPES = {
  quiz: { label: 'Quiz', name: 'Quiz van het jaar', col: '#ffd93b', desc: 'Meerkeuze- of getalvragen. Snel en goed = meer punten.' },
  wie: { label: 'Wie van ons…?', name: 'Wie van ons…?', col: '#ff9fcd', desc: 'Iedereen kiest een speler. Wie met de meerderheid meestemt scoort.' },
  hit: { label: 'Raad de hit', name: 'Raad de hit', col: '#8fd3ff', desc: 'Speel een liedje af (geluidsbestand) en raad welke hit het is.' },
  mini: { label: 'Minigames', name: 'Minigames', col: '#c4f06a', desc: 'Schud de fles, snelste tikker of reactietest op de telefoon.' },
  teken: { label: 'Teken het', name: 'Teken het', col: '#ffb86b', desc: 'Eén speler tekent op de telefoon, de rest raadt.' },
  waar: { label: 'Waar of niet waar', name: 'Waar of niet waar', col: '#7ef0c8', desc: 'Stellingen over het jaar: klopt het of niet?' },
  foto: { label: 'Fotoquiz', name: 'Wat zie je?', col: '#c9b2ff', desc: 'Een foto begint helemaal ingezoomd en zoomt langzaam uit. Wie raadt het eerst?' },
  emoji: { label: 'Raad de emoji', name: 'Raad de emoji', col: '#fff27a', desc: "Emoji's als hint (film, liedje, uitje). Typ het antwoord op je telefoon." },
  volgorde: { label: 'Zet in volgorde', name: 'Zet in volgorde', col: '#9fb4ff', desc: 'Zet vier dingen in de goede volgorde, bijvoorbeeld van vroeg naar laat in het jaar.' },
  buzzer: { label: 'Buzzerronde', name: 'Snelste vinger', col: '#ff8a8a', desc: 'Wie het goede antwoord als eerste intypt, wint de punten. Iedereen heeft 3 kansen.' },
  nooit: { label: 'Ik heb nog nooit…', name: 'Ik heb nog nooit…', col: '#f7b5ff', desc: 'Wel of nooit gedaan? De kleinste groep krijgt de punten.' },
  leugen: { label: 'Wat is de leugen?', name: 'Twee waarheden, één leugen', col: '#a5f2a0', desc: 'Drie uitspraken over iemand van de groep. Welke is gelogen?' }
};
/* welk soort antwoord hoort bij een onderdeel */
function itemKind(r, it) {
  if (!r || !it) return null;
  switch (r.type) {
    case 'wie': return 'wie'; case 'emoji': return 'open'; case 'volgorde': return 'volgorde'; case 'buzzer': return 'buzzer'; case 'nooit': return 'nooit'; case 'waar': return 'keuze';
    default: return it.kind === 'getal' ? 'getal' : it.kind === 'open' ? 'open' : 'keuze';
  }
}
function itemAnswers(r, it) { return r.type === 'waar' ? ['Waar', 'Niet waar'] : r.type === 'nooit' ? ['Ik wel', 'Ik nooit'] : (it.a || []) }
const BUZZ_TRIES = 3;
const acceptList = it => String(it.ans || '').split(/[\/;,]| of /).map(x => x.trim()).filter(Boolean);
const SEQCOL = ['#ffd93b', '#ff4f9a', '#3d8bff', '#2fbf71'];
const MINIGAMES = {
  shake: { label: 'Shake de fles', uitleg: 'Schud je telefoon zo hard als je kan. Eerste fles die knalt wint!', cat: 'prog', t: 15 },
  tik: { label: 'Snelste tikker', uitleg: 'Tik zo vaak als je kan op de knop!', cat: 'cnt', unit: 'tikken', t: 10 },
  reactie: { label: 'Reactietest', uitleg: 'Wacht tot je scherm groen wordt en tik dan zo snel mogelijk. Te vroeg = af!', cat: 'ms', t: 0 },
  stopklok: { label: 'Stop de klok', uitleg: 'Stop de klok op precies 10,00 seconden. Na 3 seconden zie je de tijd niet meer!', cat: 'ms', t: 20 },
  onthoud: { label: 'Onthoud de kleuren', uitleg: 'Kijk goed naar de kleuren op de tv en tik ze daarna in dezelfde volgorde.', cat: 'ms', t: 20 },
  rekenen: { label: 'Rekenrace', uitleg: 'Los zoveel mogelijk sommen op. Fout = een punt eraf!', cat: 'cnt', unit: 'goed', t: 30 },
  ballon: { label: 'Ballonnen knallen', uitleg: 'Tik zo snel mogelijk op de ballonnen die op je scherm verschijnen.', cat: 'cnt', unit: 'ballonnen', t: 20 },
  kleur: { label: 'Kleurenchaos', uitleg: 'Tik op de kleur waarin het woord geschreven is, niet op wat er staat! Fout = een punt eraf.', cat: 'cnt', unit: 'goed', t: 30 },
  poets: { label: 'Poets de beker', uitleg: 'Wrijf over je scherm tot de beker blinkt. Wie is als eerste klaar?', cat: 'prog', t: 20 },
  vasthouden: { label: 'Laatste vinger', uitleg: 'Houd je vinger op de knop. Wie het langst volhoudt, wint!', cat: 'hold', t: 60 }
};

/* ---------- opslag (in de browser van de laptop) ---------- */
const DB = {
  _p: null,
  open() {
    if (this._p) return this._p;
    this._p = new Promise((res, rej) => {
      const r = indexedDB.open('bestmomentof', 1);
      r.onupgradeneeded = () => { const d = r.result; d.createObjectStore('quizzes', { keyPath: 'id' }); d.createObjectStore('media', { keyPath: 'id' }) };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    return this._p;
  },
  async run(store, mode, fn) {
    const d = await this.open();
    return new Promise((res, rej) => { const t = d.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => res(r && r.result); t.onerror = () => rej(t.error) });
  },
  all(s) { return this.run(s, 'readonly', o => o.getAll()) },
  get(s, id) { return this.run(s, 'readonly', o => o.get(id)) },
  put(s, v) { return this.run(s, 'readwrite', o => o.put(v)) },
  del(s, id) { return this.run(s, 'readwrite', o => o.delete(id)) }
};
const _murl = {};
async function mediaURL(id) {
  if (!id) return null;
  if (_murl[id]) return _murl[id];
  const m = await DB.get('media', id);
  if (!m) return null;
  return (_murl[id] = URL.createObjectURL(m.blob));
}
async function saveMedia(file) {
  const id = 'm_' + uid();
  await DB.put('media', { id, blob: file, type: file.type, name: file.name });
  return { id, type: (file.type || '').split('/')[0] };
}
function blobToDataURL(b) { return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b) }) }
async function dataURLToBlob(u) { return (await fetch(u)).blob() }

/* ---------- live verbinding (MQTT via publieke servers) ---------- */
const BROKERS = ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
function brokerOverride() { try { return new URLSearchParams(location.search).get('broker') } catch (e) { return null } }
const topicBase = room => 'bestmomentof/v1/' + room + '/';

function connectBroker(idx, { onStatus } = {}) {
  const url = brokerOverride() || BROKERS[idx % BROKERS.length];
  const c = mqtt.connect(url, { connectTimeout: 7000, reconnectPeriod: 2500, keepalive: 30, clean: true, clientId: 'bmo_' + uid() });
  c.on('connect', () => onStatus && onStatus('online'));
  c.on('reconnect', () => onStatus && onStatus('verbinden'));
  c.on('offline', () => onStatus && onStatus('offline'));
  c.on('error', () => onStatus && onStatus('fout'));
  return c;
}
/* host: probeer servers tot er één werkt */
async function connectFirstWorking(onStatus) {
  const list = brokerOverride() ? [0] : BROKERS.map((_, i) => i);
  for (const i of list) {
    const c = connectBroker(i, {});
    const ok = await new Promise(res => { const t = setTimeout(() => res(false), 8000); c.once('connect', () => { clearTimeout(t); res(true) }) });
    if (ok) { c.on('connect', () => onStatus && onStatus('online')); c.on('offline', () => onStatus && onStatus('offline')); c.on('reconnect', () => onStatus && onStatus('verbinden')); onStatus && onStatus('online'); return { client: c, idx: i } }
    c.end(true);
  }
  return null;
}
function randomRoom() { const L = 'BCDFGHJKLMNPQRSTVWXZ'; let s = ''; for (let i = 0; i < 4; i++) s += L[Math.floor(Math.random() * L.length)]; return s }
function joinURL(room, idx) {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  const b = brokerOverride();
  return base + 'speel.html?c=' + room + (b ? '&broker=' + encodeURIComponent(b) : '&b=' + idx);
}
function qrSVG(text, color = '#1d1838') {
  const q = qrcode(0, 'M'); q.addData(text); q.make();
  const n = q.getModuleCount(); let p = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) p += `M${x} ${y}h1v1h-1z`;
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" width="100%" height="100%" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${p}" fill="${color}"/></svg>`;
}

/* ---------- geluid (zelf gemaakt met WebAudio) ---------- */
const Snd = {
  on: true, ac: null, vol: 1,
  A() { if (!this.on) return null; try { this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); if (this.ac.state === 'suspended') this.ac.resume(); return this.ac } catch (e) { return null } },
  tone(f, t = .15, type = 'triangle', v = .12, d = 0) { const a = this.A(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0, a.currentTime + d); g.gain.linearRampToValueAtTime(v * this.vol, a.currentTime + d + .01); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + d + t); o.connect(g).connect(a.destination); o.start(a.currentTime + d); o.stop(a.currentTime + d + t + .05) },
  noise(dur, v, d = 0, filt = 0) { const a = this.A(); if (!a) return; const b = a.createBuffer(1, Math.max(1, a.sampleRate * dur), a.sampleRate), x = b.getChannelData(0); for (let j = 0; j < x.length; j++) x[j] = (Math.random() * 2 - 1) * (1 - j / x.length); const s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = v * this.vol; let n = s; if (filt) { const f = a.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filt; f.Q.value = .8; s.connect(f); n = f } n.connect(g).connect(a.destination); s.start(a.currentTime + d) },
  plop() { this.tone(660, .12, 'sine', .15) },
  tick() { this.tone(1200, .05, 'square', .04) },
  tada() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .6, 'triangle', .1, i * .09)) },
  goed() { this.tone(880, .15, 'sine', .14); this.tone(1320, .3, 'sine', .12, .12) },
  fout() { this.tone(220, .35, 'sawtooth', .07); this.tone(180, .4, 'sawtooth', .06, .15) },
  whoosh() { this.noise(.6, .25, 0, 900) },
  drum(sec = 2) { for (let i = 0; i < sec * 14; i++) this.noise(.05, .05 + .15 * (i / (sec * 14)), i / 14) },
  applaus(sec = 3) { for (let i = 0; i < sec * 40; i++) this.noise(.03, .02 + Math.random() * .05 * (1 - i / (sec * 40) * .6), i / 40 + Math.random() * .02, 1800 + Math.random() * 1500) },
  boe() { const a = this.A(); if (!a) return; [0, .05, .1].forEach((d, k) => { const o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(170 + k * 25, a.currentTime + d); o.frequency.linearRampToValueAtTime(110 + k * 20, a.currentTime + 1.4); g.gain.setValueAtTime(.0001, a.currentTime); g.gain.linearRampToValueAtTime(.05 * this.vol, a.currentTime + .2); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + 1.5); o.connect(g).connect(a.destination); o.start(a.currentTime + d); o.stop(a.currentTime + 1.6) }) },
  ooh() { const a = this.A(); if (!a) return; const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(300, a.currentTime); o.frequency.linearRampToValueAtTime(520, a.currentTime + .5); o.frequency.linearRampToValueAtTime(260, a.currentTime + 1.3); g.gain.setValueAtTime(.0001, a.currentTime); g.gain.linearRampToValueAtTime(.12 * this.vol, a.currentTime + .2); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + 1.4); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 1.5) },
  buzz() { this.tone(140, .45, 'sawtooth', .12); this.tone(147, .45, 'square', .06) },
  knal() { this.noise(.4, .5, 0); this.tone(90, .3, 'sine', .3) },
  fanfare() { [[392, 0], [392, .15], [392, .3], [523, .45], [659, .75], [784, 1.05]].forEach(([f, d]) => this.tone(f, .35, 'square', .05, d)) }
};

/* ---------- Momo (host) en vormen ---------- */
const SVG_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<symbol id="momo" viewBox="0 0 140 150"><clipPath id="glb"><path d="M70 22c28 0 50 30 52 64 2 32-20 52-52 52S16 118 18 86C20 52 42 22 70 22z"/></clipPath><path d="M70 22c28 0 50 30 52 64 2 32-20 52-52 52S16 118 18 86C20 52 42 22 70 22z" fill="#ffd93b"/><g clip-path="url(#glb)"><rect x="0" y="104" width="140" height="50" fill="#1d1838"/><path d="M52 104l18 30 18-30z" fill="#fff"/><path d="M48 104l14 30-6-30zM92 104l-14 30 6-30z" fill="#3a3260"/><circle cx="70" cy="140" r="2.4" fill="#ffd93b"/><rect x="88" y="114" width="10" height="5" rx="1" fill="#ff4f9a"/></g><path d="M57 101l13 7 13-7v14l-13-7-13 7z" fill="#ff4f9a"/><circle cx="70" cy="108" r="3" fill="#d93a80"/><path d="M28 52C30 22 58 12 80 16c20 4 34 18 36 36-8-12-22-18-36-16-6-6-18-8-30-2-10 4-18 10-22 18z" fill="#1d1838" clip-path="url(#glb)"/><path d="M80 36c-4-8-14-12-24-10" fill="none" stroke="#3a3260" stroke-width="3" stroke-linecap="round"/><ellipse cx="38" cy="84" rx="8" ry="4.5" fill="#ff7fb8" opacity=".35"/><ellipse cx="102" cy="84" rx="8" ry="4.5" fill="#ff7fb8" opacity=".35"/><path d="M44 60q9-5 18-1M78 57q9-4 18 2" fill="none" stroke="#1d1838" stroke-width="4" stroke-linecap="round"/><ellipse cx="54" cy="70" rx="4.6" ry="5" fill="#1d1838"/><ellipse cx="86" cy="70" rx="4.6" ry="5" fill="#1d1838"/><circle cx="55.6" cy="68.4" r="1.5" fill="#fff"/><circle cx="87.6" cy="68.4" r="1.5" fill="#fff"/><path d="M62 94q9 5 18-1" fill="none" stroke="#1d1838" stroke-width="3.2" stroke-linecap="round"/><path d="M51 86c3-7 11-9 19-5 8-4 16-2 19 5-7 1-13 0-19-2-6 2-12 3-19 2z" fill="#1d1838"/></symbol>
<symbol id="cup" viewBox="0 0 100 120"><path d="M22 22c-14 0-16 22 4 28M78 22c14 0 16 22-4 28" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round"/><path d="M20 8h60v22c0 24-14 40-30 40S20 54 20 30z" fill="currentColor"/><path d="M20 8h60v22c0 24-14 40-30 40" fill="#00000014"/><path d="M30 14v14c0 12 5 22 11 27" fill="none" stroke="#ffffff99" stroke-width="5" stroke-linecap="round"/><rect x="44" y="68" width="12" height="18" fill="currentColor"/><rect x="30" y="84" width="40" height="10" rx="4" fill="currentColor"/><rect x="24" y="94" width="52" height="18" rx="4" fill="#1d1838"/><rect x="34" y="100" width="32" height="6" rx="2" fill="currentColor" opacity=".8"/><path d="M50 22l3 7 7 .5-5.5 4.5 2 7L50 37l-6.5 4 2-7L40 29.5l7-.5z" fill="#fff" opacity=".85"/></symbol>
<symbol id="star" viewBox="0 0 20 20"><path d="M10 0c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10z" fill="currentColor"/></symbol>
<symbol id="env" viewBox="0 0 120 90"><rect x="6" y="20" width="108" height="64" rx="6" fill="#fff"/><path d="M6 24l54 34 54-34" fill="none" stroke="#e2dcf3" stroke-width="4"/><path d="M6 20l54-16 54 16" fill="#ffd93b"/><circle cx="60" cy="44" r="9" fill="#ff4f9a"/></symbol>
<symbol id="bottle" viewBox="0 0 40 120"><path d="M16 4h8v22c0 6 10 10 10 20v64a6 6 0 0 1-6 6H12a6 6 0 0 1-6-6V46c0-10 10-14 10-20z" fill="none" stroke="#fff" stroke-width="2.5"/></symbol>
</defs></svg>`;
function injectDefs() { if (!document.getElementById('momo')) document.body.insertAdjacentHTML('afterbegin', SVG_DEFS) }
const momoSVG = (style = '', cls = '') => `<svg class="momo ${cls}" viewBox="0 0 140 150" style="${style}" aria-hidden="true"><use href="#momo"/></svg>`;
const cupSVG = (style = '') => `<svg viewBox="0 0 100 120" style="color:#ffcf1f;${style}" aria-hidden="true"><use href="#cup"/></svg>`;
const avatar = (p, cls = 'av') => `<span class="${cls}" style="background:${esc(p && p.color || '#ccc')}">${esc(((p && p.name) || '?').trim().charAt(0).toUpperCase())}</span>`;

/* ---------- voorbeeldquiz ---------- */
function sampleQuiz() {
  const y = new Date().getFullYear();
  return {
    id: 'q_' + uid(), name: 'Best Moment Of ' + y, year: y, subtitle: 'De spelavond van het jaar · 31 december', updated: Date.now(),
    opening: 'Goedenavond, dames en heren, en welkom bij Best Moment Of ' + y + '! Ik ben Momo, uw host voor vanavond. Pak een drankje, pak je telefoon, want vanavond spelen we om de eer, en om de beker!',
    show: defaultShow(),
    rounds: [
      { id: uid(), type: 'quiz', title: 'Quiz van het jaar', intro: 'Ronde één. De quiz van het jaar! Telefoons erbij, en niet spieken bij de buren.', points: 1000, items: [
        { id: uid(), kind: 'keuze', q: 'Hoeveel berichten stuurden we dit jaar in de groepsapp?', a: ['4.212', '12.980', '31.450', '58.007'], c: 2, t: 20, momo: 'Ik heb ze allemaal gelezen. Helaas.' },
        { id: uid(), kind: 'keuze', q: 'Waar gingen we deze zomer met z\'n allen naartoe?', a: ['Ibiza', 'Lowlands', 'Texel', 'Barcelona'], c: 0, t: 15, momo: 'En wat gebeurt op Ibiza, blijft op Ibiza. Behalve dan in deze quiz.' },
        { id: uid(), kind: 'getal', q: 'Hoeveel kilometer is het van Amsterdam naar Lowlands?', n: 75, t: 25, momo: 'Wie het dichtst in de buurt zit, wint!' }
      ] },
      { id: uid(), type: 'wie', title: 'Wie van ons…?', intro: 'Ronde twee. Wie van ons? Kies eerlijk, het blijft onder ons. Nou ja, onder ons en het hele scherm.', points: 500, items: [
        { id: uid(), q: 'Wie van ons valt vanavond als eerste in slaap?', t: 20 },
        { id: uid(), q: 'Wie stuurt de meeste spraakberichten?', t: 20 }
      ] },
      { id: uid(), type: 'hit', title: 'Raad de hit', intro: 'Ronde drie. Raad de hit! Ogen dicht, oren open.', points: 1000, items: [
        { id: uid(), kind: 'keuze', q: 'Welke hit hoor je? (zet hier een geluidsfragment bij)', a: ['Hit 1', 'Hit 2', 'Hit 3', 'Hit 4'], c: 0, t: 20 }
      ] },
      { id: uid(), type: 'mini', title: 'Minigames', intro: 'Minigame tijd! Zet je drankje even neer.', points: 800, items: [
        { id: uid(), game: 'shake', t: 15 }, { id: uid(), game: 'stopklok', t: 20 }, { id: uid(), game: 'onthoud', t: 20 }, { id: uid(), game: 'ballon', t: 20 }, { id: uid(), game: 'kleur', t: 25 }, { id: uid(), game: 'vasthouden', t: 60 }, { id: uid(), game: 'reactie', t: 0 }
      ] },
      { id: uid(), type: 'waar', title: 'Waar of niet waar', intro: 'Waar of niet waar! Eén ding is zeker: ik lieg nooit. Bijna nooit.', points: 600, items: [
        { id: uid(), q: 'Bram heeft dit jaar meer dan 100 keer zijn sleutels kwijtgemaakt.', c: 1, t: 12, momo: 'Het waren er 99. Respect.' },
        { id: uid(), q: 'Lotte heeft een hele zomer geen enkele zonnebrand gebruikt.', c: 0, t: 12 }
      ] },
      { id: uid(), type: 'emoji', title: 'Raad de emoji', intro: 'Raad de emoji! Typ het antwoord op je telefoon. Spelfouten mogen, een beetje.', points: 800, items: [
        { id: uid(), q: '🎅🏠😱', ans: 'Home Alone', hint: 'Film', t: 30 },
        { id: uid(), q: '🧊👸❄️', ans: 'Frozen / Frozen 2', hint: 'Film', t: 30 }
      ] },
      { id: uid(), type: 'nooit', title: 'Ik heb nog nooit…', intro: 'Ik heb nog nooit… Eerlijk zijn! De kleinste groep krijgt de punten.', points: 400, items: [
        { id: uid(), q: 'Ik heb nog nooit een vlucht gemist.', t: 15 },
        { id: uid(), q: 'Ik heb nog nooit gezongen in de karaoke.', t: 15 }
      ] },
      { id: uid(), type: 'volgorde', title: 'Zet in volgorde', intro: 'Zet in volgorde! Wie weet nog wanneer wat gebeurde?', points: 1000, items: [
        { id: uid(), q: 'Zet deze uitjes van vroeg naar laat in het jaar', a: ['Wintersport', 'Koningsdag', 'Ibiza', 'Sinterklaas'], t: 30 }
      ] },
      { id: uid(), type: 'buzzer', title: 'Snelste vinger', intro: 'De snelste-vinger-ronde! Wie het antwoord als eerste goed intypt, pakt de punten. Je hebt drie kansen.', points: 500, items: [
        { id: uid(), q: 'Noem de hoofdstad van Australië', ans: 'Canberra', t: 30 },
        { id: uid(), q: 'Hoeveel spelers staan er bij voetbal per team op het veld?', ans: '11', t: 30 }
      ] },
      { id: uid(), type: 'teken', title: 'Teken het', intro: 'Ronde vijf. Teken het! Eén van jullie tekent, de rest raadt. Picasso, eat your heart out.', points: 800, items: [
        { id: uid(), word: 'Zwembad', drawer: '', t: 60 }, { id: uid(), word: 'Tent', drawer: '', t: 60 }
      ] }
    ],
    finale: {
      title: 'Het Beste Moment van ' + y, voteTime: 30, bonusStar: 1500, bonusVoter: 500,
      intro: 'Dames en heren, de finale. Het beste moment van ' + y + '! Jullie hebben ze ingestuurd, nu gaan we ze bekijken.',
      moments: [
        { id: uid(), title: 'Daan fietst de gracht in', star: 'Daan', by: 'Iris', where: 'Amsterdam, maart', quote: 'Hij zei nog: ik ken deze route!', media: null, mtype: null },
        { id: uid(), title: 'Iris\' tent waait weg', star: 'Iris', by: 'Kevin', where: 'Lowlands, augustus', quote: 'Daar gaat je slaapplek…', media: null, mtype: null },
        { id: uid(), title: 'Bram dacht dat het zwembad diep genoeg was', star: 'Bram', by: 'Fleur', where: 'Ibiza, juli', quote: 'Wie had dit zien aankomen?!', media: null, mtype: null }
      ]
    }
  };
}
function defaultShow() {
  return { theme: 'glamour', deco: 'auto', gordijn: true, overgang: 'zoom', spots: true, confetti: true, vuurwerk: true, geluid: true, praat: true, ondertitels: true, stemSnelheid: 1, aftellen: 'tien', tussenstand: true, flits: true };
}
function fixQuiz(q) {
  q.show = Object.assign(defaultShow(), q.show || {});
  q.rounds = q.rounds || []; q.finale = Object.assign({ title: 'Het Beste Moment', voteTime: 30, bonusStar: 1500, bonusVoter: 500, intro: '', moments: [] }, q.finale || {});
  return q;
}

/* ---------- het draaiboek: alle stappen van de show ---------- */
function buildSteps(quiz) {
  const S = [{ t: 'start', label: 'Startscherm' }, { t: 'opening', label: 'Opening door Momo' }, { t: 'lobby', label: 'Deelnemen (QR-code)' }, { t: 'uitleg', label: 'Zo werkt het' }];
  quiz.rounds.forEach((r, ri) => {
    if (!r.items || !r.items.length) return;
    S.push({ t: 'ronde', r: ri, label: `Ronde ${ri + 1}: ${r.title}` });
    r.items.forEach((it, ii) => {
      const k = `r${ri}i${ii}`;
      if (r.type === 'mini') { S.push({ t: 'mini', r: ri, i: ii, key: k, label: `${MINIGAMES[it.game]?.label || 'Minigame'}` }); S.push({ t: 'mini-uitslag', r: ri, i: ii, key: k, label: 'Uitslag' }) }
      else if (r.type === 'teken') { S.push({ t: 'teken', r: ri, i: ii, key: k, label: `Tekenen: ${it.word}` }); S.push({ t: 'teken-uitslag', r: ri, i: ii, key: k, label: 'Uitslag' }) }
      else if (r.type === 'buzzer') { S.push({ t: 'buzzer', r: ri, i: ii, key: k, label: `Buzzer ${ii + 1}: ${it.q}` }); S.push({ t: 'uitslag', r: ri, i: ii, key: k, label: 'Antwoord' }) }
      else { S.push({ t: 'vraag', r: ri, i: ii, key: k, label: `Vraag ${ii + 1}: ${it.q}` }); S.push({ t: 'uitslag', r: ri, i: ii, key: k, label: 'Antwoord + punten' }) }
    });
    if (quiz.show.tussenstand !== false) S.push({ t: 'stand', r: ri, label: 'Tussenstand' });
  });
  const f = quiz.finale;
  if (f && f.moments && f.moments.length) {
    S.push({ t: 'finale', label: 'Finale: intro' });
    f.moments.forEach((m, i) => S.push({ t: 'moment', i, label: `Moment ${i + 1}: ${m.title}` }));
    S.push({ t: 'stemmen', key: 'vote', label: 'Stemmen' }, { t: 'envelop', key: 'vote', label: 'De envelop' }, { t: 'winnaar', key: 'vote', label: 'Winnend moment' });
  }
  S.push({ t: 'eind', label: 'Eindstand' }, { t: 'beker', label: 'De beker' }, { t: 'aftellen', label: 'Aftellen' });
  return S;
}

/* ---------- wat Momo zegt (talkshowhost) ---------- */
function momoLine(quiz, step, P) {
  const r = step.r != null ? quiz.rounds[step.r] : null, it = r && step.i != null ? r.items[step.i] : null;
  const top = P && P.players ? [...P.players].sort((a, b) => b.score - a.score) : [];
  switch (step.t) {
    case 'opening': return quiz.opening || `Goedenavond, dames en heren! Welkom bij ${quiz.name}. Ik ben Momo, uw host voor vanavond.`;
    case 'lobby': return 'Scan de code op het scherm, typ je naam en kies een kleur. Ik wacht. Ik heb de hele avond.';
    case 'uitleg': return `Het is heel simpel. We spelen ${quiz.rounds.length} rondes op je telefoon en verzamelen punten.${quiz.finale.moments.length ? ' Daarna de grote finale: ' + quiz.finale.title + '.' : ''} En wie aan het eind de meeste punten heeft, neemt de beker mee naar huis!`;
    case 'ronde': return r.intro || `Ronde ${step.r + 1}. ${r.title}!`;
    case 'vraag': { const k = itemKind(r, it);
      if (r.type === 'hit') return 'Luister goed. ' + (it.q || '');
      if (k === 'open' && r.type === 'emoji') return 'Welke ' + (it.hint || 'titel').toLowerCase() + ' zoeken we? Typ het op je telefoon.';
      if (r.type === 'waar') return it.q + ' Waar, of niet waar?';
      if (k === 'nooit') return it.q;
      if (r.type === 'foto') return (it.q || 'Wat zie je hier?') + ' Hoe eerder je het weet, hoe meer punten.';
      return it.q }
    case 'buzzer': return it.q + ' Wie typt hem als eerste goed?';
    case 'uitslag': {
      const k = itemKind(r, it);
      if (k === 'buzzer') { const w = P && P.reveal && P.reveal.winner && P.players && P.players.find(p => p.id === P.reveal.winner); return `Het antwoord was: ${it.ans || '?'}! ${w ? w.name + ' had hem!' : ''} ${it.momo || ''}` }
      if (k === 'open') return `Het goede antwoord is: ${acceptList(it)[0] || ''}! ${it.momo || ''}`;
      if (k === 'volgorde') return `De goede volgorde is: ${(it.a || []).join(', ')}. ${it.momo || ''}`;
      if (k === 'nooit') { const R = P && P.reveal; return R ? `${(R.wel || []).length} van jullie wel, ${(R.nooit || []).length} nooit! ${it.momo || ''}` : '' }
      if (r.type === 'waar') return `Dat was… ${it.c === 0 ? 'waar' : 'niet waar'}! ${it.momo || ''}`;
      if (r.type === 'wie') { const w = P && P.reveal && P.reveal.top; return w && w.length ? `Jullie hebben gekozen: ${w.join(' en ')}! ${it.momo || ''}` : 'Niemand durfde te kiezen. Lafaards!' }
      if (k === 'getal') return `Het goede antwoord is ${it.n}! ${it.momo || ''}`;
      return `Het goede antwoord is: ${(it.a || [])[it.c] || ''}! ${it.momo || ''}`;
    }
    case 'mini': return MINIGAMES[it.game]?.label + '! ' + MINIGAMES[it.game]?.uitleg;
    case 'mini-uitslag': { const w = P && P.reveal && P.reveal.rank && P.reveal.rank[0]; return w ? `En de winnaar is ${w.name}! Applaus!` : 'Niemand? Echt niemand? Oké.' }
    case 'teken': { const d = P && P.players && P.players.find(p => p.id === P.drawer); return d ? `${d.name} gaat tekenen. De rest: raden maar! Typ je antwoord op je telefoon.` : 'Tijd om te tekenen!' }
    case 'teken-uitslag': return `Het was: ${it.word}! ${P && P.reveal && P.reveal.n ? P.reveal.n + ' mensen hadden het goed.' : 'Niemand had het. Tekenles voor volgend jaar?'}`;
    case 'stand': return top.length > 1 ? `De tussenstand. ${top[0].name} staat bovenaan, maar ${top[1].name} zit er vlak achter!` : 'Even kijken hoe het ervoor staat.';
    case 'finale': return quiz.finale.intro || `De finale: ${quiz.finale.title}!`;
    case 'moment': { const m = quiz.finale.moments[step.i]; return `Moment ${step.i + 1}. ${m.title}. ${m.quote || ''}` }
    case 'stemmen': return 'Dat waren ze! Pak je telefoon en stem op het beste moment van het jaar. En nee, niet op jezelf.';
    case 'envelop': return 'De stemmen zijn binnen. Mag ik een tromgeroffel? Het beste moment is…';
    case 'winnaar': { const w = P && P.reveal && P.reveal.winner; return w ? `${w.title}! ${quiz.finale.bonusStar} bonuspunten voor ${w.star || 'de hoofdrolspeler'}, en ${quiz.finale.bonusVoter} voor iedereen die erop stemde!` : 'Er is niet gestemd. Dan wint… de gezelligheid.' }
    case 'eind': return top.length ? `En dan de eindstand. Wat een avond! ${top[0].name} staat bovenaan.` : 'De eindstand!';
    case 'beker': return top.length ? `Dames en heren, de winnaar van ${quiz.name} is… ${top[0].name}! De beker is een jaar lang van jou.` : 'De beker!';
    case 'aftellen': return 'Pak je glas, het is bijna zover. Tel met me mee!';
  }
  return '';
}

/* ---------- quiz bewaren als bestand (met foto's/video's) ---------- */
function quizMediaIds(q) {
  const ids = [];
  q.rounds.forEach(r => r.items.forEach(it => it.media && ids.push(it.media)));
  q.finale.moments.forEach(m => m.media && ids.push(m.media));
  return ids;
}
async function exportQuiz(q) {
  const media = {};
  for (const id of quizMediaIds(q)) { const m = await DB.get('media', id); if (m) media[id] = { type: m.type, name: m.name, data: await blobToDataURL(m.blob) } }
  const blob = new Blob([JSON.stringify({ app: 'bestmomentof', v: 1, quiz: q, media })], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (q.name || 'quiz').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') + '.bmo.json';
  document.body.appendChild(a); a.click(); a.remove();
}
async function importQuizFile(file) {
  const j = JSON.parse(await file.text());
  if (!j || j.app !== 'bestmomentof' || !j.quiz) throw new Error('Dit is geen Best Moment Of-bestand');
  for (const [id, m] of Object.entries(j.media || {})) await DB.put('media', { id, blob: await dataURLToBlob(m.data), type: m.type, name: m.name });
  const q = fixQuiz(j.quiz); q.id = 'q_' + uid(); q.updated = Date.now();
  await DB.put('quizzes', q); return q;
}
function toast(msg, ms = 2600) {
  let t = document.getElementById('toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t) }
  t.textContent = msg; t.style.opacity = 1; t.hidden = false;
  clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = 0 }, ms);
}

/* ---------- inzendlink: eigen Supabase-server (Sparkapps) ---------- */
/* Alleen de publieke anon-sleutel hoort hier. NOOIT de service_role-sleutel. */
const BMO_SERVER = {
  url: 'https://api.sparkapps.nl',
  key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiIsImlzcyI6InN1cGFiYXNlIiwiaWF0IjoxNzk0MDUxNTIyLCJleHAiOjE5NTE3MzE1MjJ9.vWGI1gdjT-ILo6M_BgcoYwOD0dLLa2d2zySa6XnO8-Y'
};
const SRV_OVERRIDE = new URLSearchParams(location.search).get('server');
const SRV = SRV_OVERRIDE ? { url: SRV_OVERRIDE.replace(/\/$/, ''), key: BMO_SERVER.key } : BMO_SERVER;
const SRV_BUCKET = 'bmo-momenten';
function srvHeaders(extra) { return Object.assign({ apikey: SRV.key, Authorization: 'Bearer ' + SRV.key }, extra || {}) }
async function rpc(fn, args) {
  let r;
  try { r = await fetch(SRV.url + '/rest/v1/rpc/' + fn, { method: 'POST', headers: srvHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify(args || {}) }) }
  catch (e) { throw new Error('De server is niet bereikbaar. Probeer het zo nog eens.') }
  const txt = await r.text(); let j = null; try { j = txt ? JSON.parse(txt) : null } catch (e) { }
  if (!r.ok) throw new Error((j && (j.message || j.error)) || 'Er ging iets mis (' + r.status + ')');
  return j;
}
function srvFileURL(pad) { return SRV.url + '/storage/v1/object/public/' + SRV_BUCKET + '/' + pad.split('/').map(encodeURIComponent).join('/') }
function srvUpload(pad, blob, onProg) {
  return new Promise((res, rej) => {
    const x = new XMLHttpRequest();
    x.open('POST', SRV.url + '/storage/v1/object/' + SRV_BUCKET + '/' + pad);
    const h = srvHeaders({ 'Content-Type': blob.type || 'application/octet-stream', 'x-upsert': 'false', 'cache-control': '3600' });
    for (const k in h) x.setRequestHeader(k, h[k]);
    x.upload.onprogress = e => e.lengthComputable && onProg && onProg(e.loaded / e.total);
    x.onload = () => x.status < 300 ? res() : rej(new Error(x.status === 413 ? 'Dit bestand is te groot (max 50 MB).' : 'Uploaden lukte niet (' + x.status + ').'));
    x.onerror = () => rej(new Error('Uploaden lukte niet. Check je internet en probeer opnieuw.'));
    x.send(blob);
  });
}
function inzendURL(code) {
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');
  return base + 'inzenden.html?c=' + code + (SRV_OVERRIDE ? '&server=' + encodeURIComponent(SRV_OVERRIDE) : '');
}
