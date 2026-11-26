'use strict';
injectDefs();
const qid = new URLSearchParams(location.search).get('id');
let Q = null, sel = 'algemeen', saveT = null;

const getP = (path) => path.split('.').reduce((o, k) => o == null ? o : o[k], Q);
function setP(path, v) { const ks = path.split('.'); const last = ks.pop(); const o = ks.reduce((o, k) => o[k], Q); o[last] = v }
function save() {
  $('#saved').textContent = 'Bewaren…';
  clearTimeout(saveT);
  saveT = setTimeout(async () => { Q.updated = Date.now(); await DB.put('quizzes', Q); $('#saved').textContent = 'Alles bewaard'; }, 400);
}

async function init() {
  Q = qid && await DB.get('quizzes', qid);
  if (!Q) { Q = sampleQuiz(); await DB.put('quizzes', Q); history.replaceState(null, '', '?id=' + encodeURIComponent(Q.id)) }
  fixQuiz(Q);
  $('#play').href = 'spelleider.html?id=' + encodeURIComponent(Q.id);
  $('#exp').onclick = () => exportQuiz(Q).then(() => toast('Bestand gedownload. Bewaar het goed!'));
  draw();
}

/* ---------- zijbalk ---------- */
function drawSide() {
  const r = Q.rounds.map((r, i) => `<button class="nav ${sel === 'r:' + i ? 'on' : ''}" data-sel="r:${i}"><span class="dot" style="background:${ROUND_TYPES[r.type].col}">${i + 1}</span><span>${esc(r.title || ROUND_TYPES[r.type].name)}<small>${ROUND_TYPES[r.type].label} · ${r.items.length}×</small></span></button>`).join('');
  $('#side').innerHTML = `
  <button class="nav ${sel === 'algemeen' ? 'on' : ''}" data-sel="algemeen"><span class="dot" style="background:var(--navy);color:#fff">i</span><span>Algemeen<small>Naam, jaar en opening</small></span></button>
  <h4>Spelrondes</h4>${r || '<div class="mut small" style="padding:4px">Nog geen rondes</div>'}
  <div class="addbar" style="margin-top:4px">${Object.entries(ROUND_TYPES).map(([k, t]) => `<button class="btn sm" style="background:${t.col}" data-act="addRound" data-type="${k}">+ ${t.label}</button>`).join('')}</div>
  <h4>Finale</h4><button class="nav ${sel === 'finale' ? 'on' : ''}" data-sel="finale"><span class="dot" style="background:var(--p2)">★</span><span>${esc(Q.finale.title)}<small>${Q.finale.moments.length} momenten</small></span></button>
  <h4>Presentatie</h4><button class="nav ${sel === 'show' ? 'on' : ''}" data-sel="show"><span class="dot" style="background:var(--acc)">✦</span><span>Show &amp; effecten<small>Thema, gordijnen, vuurwerk…</small></span></button>`;
}
$('#side').addEventListener('click', e => {
  const s = e.target.closest('[data-sel]'); if (s) { sel = s.dataset.sel; draw(); scrollTo({ top: 0, behavior: 'smooth' }); return }
  act(e);
});

/* ---------- velden ---------- */
const F = (label, path, o = {}) => {
  const v = getP(path) ?? '';
  if (o.area) return `<label class="f">${label}<textarea class="inp" data-b="${path}" placeholder="${esc(o.ph || '')}">${esc(v)}</textarea></label>`;
  if (o.sel) return `<label class="f">${label}<select class="inp" data-b="${path}" ${o.num ? 'data-t="n"' : ''}>${o.sel.map(([k, l]) => `<option value="${esc(k)}" ${String(v) === String(k) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></label>`;
  return `<label class="f">${label}<input class="inp" data-b="${path}" ${o.num ? `type="number" data-t="n" min="${o.min ?? 0}" step="${o.step ?? 1}"` : 'type="text"'} value="${esc(v)}" placeholder="${esc(o.ph || '')}"></label>`;
};
const mediaBox = (path, accept = 'image/*,video/*,audio/*') => {
  const id = getP(path + '.media'), type = getP(path + '.mtype');
  return `<div class="media" data-mp="${path}">${id ? `<span class="mprev" data-id="${esc(id)}" data-type="${esc(type)}"></span><button class="btn sm danger" data-act="delMedia" data-p="${path}">Verwijder</button>` : ''}
  <label class="btn sm">${id ? 'Ander bestand' : '+ Foto, video of geluid'}<input type="file" hidden accept="${accept}" data-media="${path}"></label></div>`;
};
async function fillMedia() {
  for (const el of $$('.mprev')) {
    const u = await mediaURL(el.dataset.id); if (!u) { el.textContent = '(bestand ontbreekt)'; continue }
    const t = el.dataset.type;
    el.innerHTML = t === 'video' ? `<video src="${u}" controls muted></video>` : t === 'audio' ? `<audio src="${u}" controls></audio>` : `<img src="${u}" alt="">`;
  }
}
const ctrl = (base, i, n) => `<span class="sp" style="flex:1"></span><button class="btn sm ghost" data-act="up" data-p="${base}" data-i="${i}" ${i ? '' : 'disabled'} aria-label="Omhoog">↑</button><button class="btn sm ghost" data-act="down" data-p="${base}" data-i="${i}" ${i < n - 1 ? '' : 'disabled'} aria-label="Omlaag">↓</button><button class="btn sm danger" data-act="del" data-p="${base}" data-i="${i}">Verwijder</button>`;

/* ---------- secties ---------- */
function secAlgemeen() {
  return `<div class="card sec"><h2>Algemeen</h2><p class="mut">De naam staat groot op het startscherm.</p>
  <div class="grid2">${F('Naam van de show', 'name')}${F('Jaar', 'year', { num: 1 })}</div>
  ${F('Ondertitel op het startscherm', 'subtitle')}
  ${F('Openingstekst van Momo', 'opening', { area: 1 })}
  <div class="row"><button class="btn sm" data-act="voice" data-p="opening">🔊 Laat Momo het zeggen</button></div></div>`;
}
function secRound(ri) {
  const r = Q.rounds[ri], T = ROUND_TYPES[r.type], b = `rounds.${ri}`;
  let items = r.items.map((it, i) => itemHTML(r, `${b}.items.${i}`, i, r.items.length)).join('');
  const addLbl = r.type === 'mini' ? 'minigame' : r.type === 'teken' ? 'tekening' : 'vraag';
  return `<div class="card sec"><div class="row"><span class="tag" style="background:${T.col}">${T.label}</span><span class="grow"></span>
   <button class="btn sm ghost" data-act="rup" ${ri ? '' : 'disabled'}>Ronde eerder</button><button class="btn sm ghost" data-act="rdown" ${ri < Q.rounds.length - 1 ? '' : 'disabled'}>Ronde later</button><button class="btn sm danger" data-act="rdel">Ronde verwijderen</button></div>
  <h2 style="margin-top:10px">Ronde ${ri + 1}</h2><p class="mut">${T.desc}</p>
  <div class="grid2">${F('Titel van de ronde', b + '.title')}${F('Punten (maximaal per onderdeel)', b + '.points', { num: 1, step: 50 })}</div>
  ${F('Momo zegt bij de start van de ronde', b + '.intro', { area: 1 })}</div>
  ${items}
  <div><button class="btn go" data-act="add" data-p="${b}.items">+ ${addLbl} toevoegen</button></div>`;
}
function itemHTML(r, p, i, n) {
  const it = getP(p);
  if (r.type === 'mini') return `<div class="item"><div class="hd"><span class="num">${i + 1}</span><b>${esc(MINIGAMES[it.game]?.label)}</b>${ctrl(p.replace(/\.\d+$/, ''), i, n)}</div>
    <div class="grid2">${F('Spel', p + '.game', { sel: Object.entries(MINIGAMES).map(([k, g]) => [k, g.label]) })}${it.game === 'reactie' ? '<div class="mut small" style="align-self:end">De reactietest duurt vanzelf een paar seconden.</div>' : F('Tijd (seconden)', p + '.t', { num: 1, min: 3 })}</div>
    <div class="mut small">${esc(MINIGAMES[it.game]?.uitleg)}</div></div>`;
  if (r.type === 'teken') return `<div class="item"><div class="hd"><span class="num">${i + 1}</span><b>Tekening</b>${ctrl(p.replace(/\.\d+$/, ''), i, n)}</div>
    <div class="grid3">${F('Wat moet er getekend worden?', p + '.word')}${F('Wie tekent? (leeg = willekeurig)', p + '.drawer', { ph: 'bijv. Bram' })}${F('Tijd (seconden)', p + '.t', { num: 1, min: 10 })}</div></div>`;
  if (r.type === 'wie') return `<div class="item"><div class="hd"><span class="num">${i + 1}</span><b>Wie van ons…?</b>${ctrl(p.replace(/\.\d+$/, ''), i, n)}</div>
    <div class="grid2" style="grid-template-columns:3fr 1fr">${F('Vraag', p + '.q', { ph: 'Wie van ons…' })}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
    ${F('Momo zegt na de uitslag (mag leeg)', p + '.momo')}</div>`;
  const hd = (t) => `<div class="hd"><span class="num">${i + 1}</span><b>${t}</b>${ctrl(p.replace(/\.\d+$/, ''), i, n)}</div>`;
  if (r.type === 'waar') return `<div class="item">${hd('Stelling')}
    <div class="grid2" style="grid-template-columns:3fr 1fr">${F('Stelling', p + '.q')}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
    <div class="row">${['Waar', 'Niet waar'].map((a, k) => `<label class="an" style="background:${k ? 'var(--p2)' : 'var(--p4)'};padding:10px 16px;font-weight:700"><input type="radio" name="c_${p}" data-b="${p}.c" data-t="r" value="${k}" ${it.c === k ? 'checked' : ''}> ${a}</label>`).join('')}<span class="mut small">Kies wat klopt</span></div>
    ${F('Momo zegt bij het antwoord (mag leeg)', p + '.momo')}</div>`;
  if (r.type === 'emoji') return `<div class="item">${hd('Emoji-raadsel')}
    <div class="grid3">${F("Emoji's", p + '.q', { ph: '🎅🏠😱' })}${F('Hint (bijv. Film, Liedje)', p + '.hint')}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
    ${F('Goede antwoorden (meerdere mag, scheid met /)', p + '.ans', { ph: 'Home Alone / Thuis alleen' })}
    ${F('Momo zegt bij het antwoord (mag leeg)', p + '.momo')}</div>`;
  if (r.type === 'volgorde') return `<div class="item">${hd('Volgorde')}
    <div class="grid2" style="grid-template-columns:3fr 1fr">${F('Opdracht', p + '.q', { ph: 'Zet van vroeg naar laat' })}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
    <div class="mut small">Vul ze in de <b>goede</b> volgorde in. Op de telefoons staan ze door elkaar.</div>
    <div class="ans">${(it.a || []).map((a, k) => `<div class="an" style="background:${['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)', '#ffb86b'][k]}"><b style="width:24px;text-align:center">${k + 1}</b><input class="inp" data-b="${p}.a.${k}" value="${esc(a)}" placeholder="${k ? (k === it.a.length - 1 ? 'Laatste' : 'Daarna') : 'Eerste'}">${it.a.length > 3 ? `<button class="btn sm ghost" data-act="delA" data-p="${p}" data-i="${k}" aria-label="Weg">✕</button>` : ''}</div>`).join('')}</div>
    ${it.a.length < 5 ? `<div><button class="btn sm" data-act="addA" data-p="${p}">+ nog één</button></div>` : ''}
    ${F('Momo zegt bij het antwoord (mag leeg)', p + '.momo')}</div>`;
  if (r.type === 'buzzer') return `<div class="item">${hd('Buzzervraag')}
    <div class="grid2" style="grid-template-columns:3fr 1fr">${F('Vraag', p + '.q')}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
    ${F('Goede antwoorden (meerdere mag, scheid met /). Wie dit als eerste intypt, wint.', p + '.ans', { ph: 'Parijs / Paris' })}
    ${F('Momo zegt bij het antwoord (mag leeg)', p + '.momo')}</div>`;
  if (r.type === 'nooit') return `<div class="item">${hd('Ik heb nog nooit…')}
    <div class="grid2" style="grid-template-columns:3fr 1fr">${F('Stelling', p + '.q', { ph: 'Ik heb nog nooit…' })}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
    ${F('Momo zegt bij de uitslag (mag leeg)', p + '.momo')}</div>`;
  /* quiz / hit / foto / leugen */
  const cols = ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)'];
  const answers = it.kind === 'open' ? F('Goede antwoorden (meerdere mag, scheid met /)', p + '.ans') : it.kind === 'getal' ? `<div class="grid2">${F('Het goede getal', p + '.n', { num: 1, step: 'any' })}<div class="mut small" style="align-self:end">Wie er het dichtst bij zit krijgt de meeste punten.</div></div>`
    : `<div class="ans">${(it.a || []).map((a, k) => `<div class="an" style="background:${cols[k]}"><input type="radio" name="c_${p}" data-b="${p}.c" data-t="r" value="${k}" ${it.c === k ? 'checked' : ''} aria-label="Dit is het goede antwoord"><input class="inp" data-b="${p}.a.${k}" value="${esc(a)}" placeholder="Antwoord ${'ABCD'[k]}">${it.a.length > 2 ? `<button class="btn sm ghost" data-act="delA" data-p="${p}" data-i="${k}" aria-label="Antwoord weg">✕</button>` : ''}</div>`).join('')}</div>
    <div class="row small mut">Vink het goede antwoord aan. ${it.a.length < 4 ? `<button class="btn sm" data-act="addA" data-p="${p}">+ antwoord</button>` : ''}</div>`;
  return `<div class="item"><div class="hd"><span class="num">${i + 1}</span>${(r.type === 'leugen' ? '<b>Twee waarheden, één leugen</b>' : F('', p + '.kind', { sel: [['keuze', 'Meerkeuze'], ['getal', 'Getal raden'], ['open', 'Open vraag (typen)']] })).replace('<label class="f">', '<label class="f" style="width:170px">')}${ctrl(p.replace(/\.\d+$/, ''), i, n)}</div>
   <div class="grid2" style="grid-template-columns:3fr 1fr">${F('Vraag', p + '.q')}${F('Tijd (seconden)', p + '.t', { num: 1, min: 5 })}</div>
   ${answers}
   ${r.type === 'foto' ? '<div class="mut small">Zet hier een foto bij: die begint helemaal ingezoomd en zoomt tijdens de vraag uit.</div>' : ''}${mediaBox(p, r.type === 'hit' ? 'audio/*,video/*' : r.type === 'foto' ? 'image/*' : 'image/*,video/*,audio/*')}
   ${F('Momo zegt bij het antwoord (mag leeg)', p + '.momo')}</div>`;
}
function secFinale() {
  const f = 'finale';
  const ms = Q.finale.moments.map((m, i) => { const p = `${f}.moments.${i}`; return `<div class="item"><div class="hd"><span class="num">${i + 1}</span><b>${esc(m.title || 'Moment')}</b>${ctrl(f + '.moments', i, Q.finale.moments.length)}</div>
    ${F('Titel van het moment', p + '.title')}
    <div class="grid3">${F('In de hoofdrol (naam zoals in het spel)', p + '.star')}${F('Ingestuurd door', p + '.by')}${F('Waar en wanneer', p + '.where')}</div>
    ${F('Momo zegt erbij', p + '.quote')}
    ${mediaBox(p, 'image/*,video/*')}</div>` }).join('');
  return `<div class="card sec"><h2>Finale</h2><p class="mut">Jullie kijken de momenten van het jaar, iedereen stemt op zijn telefoon, en Momo opent de envelop. Laat je dit leeg, dan slaat de show de finale over.</p>
  ${F('Titel van de finale', f + '.title')}${F('Momo zegt bij de start', f + '.intro', { area: 1 })}
  <div class="grid3">${F('Stemtijd (seconden)', f + '.voteTime', { num: 1, min: 10 })}${F('Bonus voor de hoofdrol', f + '.bonusStar', { num: 1, step: 100 })}${F('Bonus voor wie erop stemde', f + '.bonusVoter', { num: 1, step: 100 })}</div>
  <p class="mut small">Spelers kunnen niet op hun eigen moment stemmen. De naam bij “In de hoofdrol” moet hetzelfde zijn als de naam die die persoon in het spel intypt.</p></div>
  ${secInzend()}
  ${ms}<div><button class="btn go" data-act="addMoment">+ moment toevoegen</button></div>`;
}
/* ---------- inzendlink ---------- */
let INZ = { code: null, list: null, open: true, err: '', busy: false };
function secInzend() {
  const z = Q.finale.inzend;
  if (!z) return `<div class="card sec"><h2>Momenten laten insturen</h2><p class="mut">Maak een link die je in de groepsapp zet. Vrienden sturen daarmee hun beste moment in, met foto of video. Jij kiest hier welke in de finale komen.</p>
    <div><button class="btn go" data-act="inzMaak">🔗 Maak een inzendlink</button></div>${INZ.err ? `<p class="err">${esc(INZ.err)}</p>` : ''}</div>`;
  const url = inzendURL(z.code);
  const L = INZ.code === z.code ? INZ.list : null;
  const inFin = id => Q.finale.moments.some(m => m.inz === id);
  const cards = !L ? `<p class="mut">${INZ.busy ? 'Inzendingen ophalen…' : ''}</p>` : !L.length ? '<p class="mut">Nog niets ingestuurd. Deel de link en kijk later nog eens.</p>' :
    `<div class="inzl">${L.map(x => `<div class="inz ${inFin(x.id) ? 'on' : ''}">
      <a class="th" href="${x.pad ? esc(srvFileURL(x.pad)) : '#'}" target="_blank" rel="noopener">${!x.pad ? '<span>📝</span>' : x.mtype === 'video' ? `<video src="${esc(srvFileURL(x.pad))}#t=0.5" preload="metadata" muted playsinline></video><span class="pl">▶</span>` : `<img src="${esc(srvFileURL(x.pad))}" alt="" loading="lazy">`}</a>
      <div class="tx"><b>${esc(x.titel)}</b><small>Door ${esc(x.naam)}${x.hoofdrol ? ' · hoofdrol: ' + esc(x.hoofdrol) : ''}${x.waar ? ' · ' + esc(x.waar) : ''}</small>${x.verhaal ? `<p>${esc(x.verhaal)}</p>` : ''}</div>
      <div class="row">${inFin(x.id) ? `<button class="btn sm yel" data-act="inzUit" data-id="${x.id}">✓ In de finale</button>` : `<button class="btn sm go" data-act="inzIn" data-id="${x.id}">+ In de finale</button>`}<button class="btn sm danger" data-act="inzDel" data-id="${x.id}" aria-label="Verwijderen">Verwijderen</button></div></div>`).join('')}</div>`;
  return `<div class="card sec"><h2>Ingestuurde momenten</h2>
    <div class="inzh"><div class="qr">${typeof qrcode === 'function' ? qrSVG(url) : ''}</div><div style="display:grid;gap:10px;flex:1">
      <p class="mut" style="margin:0">Zet deze link in de groepsapp. Iedereen kan er een moment mee insturen. Klik op <b>In de finale</b> bij de momenten die meedoen.</p>
      <input class="inp" readonly value="${esc(url)}" id="inzurl">
      <div class="row"><button class="btn sm go" data-act="inzCopy">Kopieer link</button><a class="btn sm" href="${esc(url)}" target="_blank" rel="noopener">Bekijk de pagina</a>
      <button class="btn sm" data-act="inzOpen" aria-pressed="${INZ.open ? 'false' : 'true'}">${INZ.open ? '🟢 Insturen staat open' : '🔒 Insturen is dicht'}</button><button class="btn sm ghost" data-act="inzLaad">↻ Vernieuwen</button></div></div></div>
    ${INZ.err ? `<p class="err">${esc(INZ.err)}</p>` : ''}
    ${L ? `<p style="margin:14px 0 8px"><b>${L.length} ingestuurd</b> · ${Q.finale.moments.filter(m => m.inz).length} in de finale</p>` : ''}${cards}</div>`;
}
async function inzLaad() {
  const z = Q.finale.inzend; if (!z || INZ.busy) return;
  INZ.busy = true; INZ.err = '';
  try {
    const rows = await rpc('bmo_lijst', { p_code: z.code, p_sleutel: z.sleutel }) || [];
    if (!rows.length) throw new Error('Deze inzendlink hoort niet bij deze quiz of is weg.');
    INZ.code = z.code; INZ.open = rows[0].editie_open; INZ.list = rows.filter(r => r.id);
  } catch (e) { INZ.err = e.message }
  INZ.busy = false; if (sel === 'finale') draw();
}
async function inzAct(a, b) {
  const z = Q.finale.inzend, id = b.dataset.id;
  try {
    if (a === 'inzMaak') {
      b.disabled = true;
      const r = (await rpc('bmo_maak_editie', { p_titel: Q.finale.title }))[0];
      Q.finale.inzend = { code: r.code, sleutel: r.sleutel }; INZ = { code: r.code, list: [], open: true, err: '', busy: false };
      save(); draw(); toast('Inzendlink gemaakt!'); return;
    }
    if (a === 'inzCopy') { const u = $('#inzurl').value; try { await navigator.clipboard.writeText(u) } catch (e) { $('#inzurl').select(); document.execCommand('copy') } toast('Link gekopieerd. Plak hem in de groepsapp!'); return }
    if (a === 'inzLaad') { await inzLaad(); toast('Bijgewerkt'); return }
    if (a === 'inzOpen') { const r = await rpc('bmo_zet_open', { p_code: z.code, p_sleutel: z.sleutel, p_open: !INZ.open }); INZ.open = !!r; draw(); toast(INZ.open ? 'Insturen staat weer open' : 'Insturen is dicht'); return }
    const x = (INZ.list || []).find(v => v.id === id); if (!x) return;
    if (a === 'inzIn') {
      b.disabled = true; b.textContent = 'Ophalen…';
      let media = null, mtype = null;
      if (x.pad) {
        const r = await fetch(srvFileURL(x.pad)); if (!r.ok) throw new Error('Kon het bestand niet ophalen.');
        const bl = await r.blob(); const m = await saveMedia(new File([bl], x.pad.split('/').pop(), { type: bl.type || (x.mtype === 'video' ? 'video/mp4' : 'image/jpeg') }));
        media = m.id; mtype = x.mtype || m.type;
      }
      Q.finale.moments.push({ id: uid(), inz: x.id, title: x.titel, star: x.hoofdrol, by: x.naam, where: x.waar, quote: x.verhaal, media, mtype });
      save(); draw(); toast('Staat in de finale!'); return;
    }
    if (a === 'inzUit') { Q.finale.moments = Q.finale.moments.filter(m => m.inz !== id); save(); draw(); return }
    if (a === 'inzDel') {
      if (!confirm('Dit ingestuurde moment echt weghalen? Dat kan niet ongedaan worden.')) return;
      await rpc('bmo_verwijder', { p_code: z.code, p_sleutel: z.sleutel, p_id: id });
      INZ.list = INZ.list.filter(v => v.id !== id); draw(); toast('Weggehaald'); return;
    }
  } catch (e) { toast(e.message, 4000); draw() }
}

function secShow() {
  const s = Q.show, ck = (k, t, d) => `<label class="opt"><input type="checkbox" data-b="show.${k}" data-t="c" ${s[k] ? 'checked' : ''}><div><b>${t}</b><span>${d}</span></div></label>`;
  return `<div class="card sec"><h2>Show &amp; effecten</h2><p class="mut">Kies hoe de presentatie eruitziet. Tijdens de show kun je effecten ook los afvuren vanaf het spelleiderscherm.</p>
  <h3 style="margin:16px 0 10px">Thema</h3>
  <div class="themes">${Object.entries(THEMES).map(([k, t]) => `<div class="th ${s.theme === k ? 'on' : ''}" data-act="theme" data-k="${k}" style="background:linear-gradient(160deg,${t.s1},${t.s2})" role="button" tabindex="0"><span>${t.label}</span><svg viewBox="0 0 140 150" style="width:38px;align-self:flex-end"><use href="#momo"/></svg></div>`).join('')}</div>
  <div class="grid3" style="margin-top:16px">${F('Achtergrond', 'show.deco', { sel: [['auto', 'Past bij thema'], ['glitter', 'Glitters'], ['sneeuw', 'Sneeuw'], ['disco', 'Discolichtjes'], ['ballonnen', 'Ballonnen'], ['geen', 'Rustig (geen)']] })}
  ${F('Overgang tussen schermen', 'show.overgang', { sel: [['zoom', 'Zoom'], ['fade', 'Vervagen'], ['veeg', 'Vegen'], ['draai', 'Draaien'], ['flip', 'Omklappen']] })}
  ${F('Aftellen aan het eind', 'show.aftellen', { sel: [['tien', 'Van 10 naar 0'], ['klok', 'Echt naar middernacht']] })}</div></div>
  <div class="card sec"><h3 style="margin-bottom:10px">Showeffecten</h3><div class="opts">
  ${ck('gordijn', 'Gordijnen', 'Rode toneelgordijnen gaan open bij de start en bij elke nieuwe ronde.')}
  ${ck('spots', 'Spotlights', 'Bewegende lichtbundels over het podium.')}
  ${ck('flits', 'Lichtflitsen', 'Felle flits bij een goed antwoord en de winnaar.')}
  ${ck('confetti', 'Confetti', 'Confetti bij de uitslag, de winnaar en de beker.')}
  ${ck('vuurwerk', 'Vuurwerk', 'Vuurwerk bij de beker en om middernacht.')}
  ${ck('tussenstand', 'Tussenstand', 'Na elke ronde een tussenstand laten zien.')}
  ${ck('geluid', 'Geluidseffecten', 'Plopjes, tromgeroffel, applaus en ta-da.')}
  ${ck('praat', 'Momo praat', 'Momo spreekt zijn teksten uit met een Nederlandse stem.')}
  ${ck('ondertitels', 'Ondertiteling', 'Wat Momo zegt staat ook in beeld.')}
  </div>
  <div class="grid3" style="margin-top:14px">${F('Spreeksnelheid van Momo', 'show.stemSnelheid', { sel: [['0.85', 'Rustig'], ['1', 'Normaal'], ['1.15', 'Vlot']], num: 1 })}<div style="align-self:end"><button class="btn sm" data-act="voice" data-p="opening">🔊 Test de stem</button></div></div></div>`;
}

function draw() {
  drawSide();
  let h = '';
  if (sel === 'algemeen') h = secAlgemeen();
  else if (sel === 'finale') { h = secFinale(); if (Q.finale.inzend && INZ.code !== Q.finale.inzend.code && !INZ.busy && !INZ.err) setTimeout(inzLaad) }
  else if (sel === 'show') h = secShow();
  else if (sel.startsWith('r:')) { const i = +sel.slice(2); if (Q.rounds[i]) h = secRound(i); else { sel = 'algemeen'; return draw() } }
  $('#main').innerHTML = h;
  fillMedia();
}

/* ---------- invoer ---------- */
$('#main').addEventListener('input', e => bind(e.target, false));
$('#main').addEventListener('change', e => {
  const el = e.target;
  if (el.dataset.media) return upload(el);
  bind(el, true);
});
function bind(el, isChange) {
  const p = el.dataset.b; if (!p) return;
  let v = el.value;
  if (el.dataset.t === 'n') v = v === '' ? 0 : Number(v);
  if (el.dataset.t === 'c') v = el.checked;
  if (el.dataset.t === 'r') { if (!el.checked) return; v = Number(v) }
  if (!isChange && (el.type === 'checkbox' || el.type === 'radio' || el.tagName === 'SELECT')) return;
  setP(p, v); save();
  if (isChange && (el.tagName === 'SELECT' || p.endsWith('.title') || p === 'show.theme')) {
    if (p.endsWith('.game')) setP(p.replace(/\.game$/, '.t'), MINIGAMES[v].t);
    if (p.endsWith('.kind')) { const it = getP(p.replace(/\.kind$/, '')); if (v === 'keuze' && !it.a) { it.a = ['', '', '', '']; it.c = 0 } if (v === 'getal' && it.n == null) it.n = 0 }
    draw();
  } else if (p.endsWith('.title') || p === 'name') drawSide();
}
async function upload(el) {
  const f = el.files[0]; if (!f) return;
  if (f.size > 300 * 1024 * 1024) { toast('Dit bestand is te groot (max 300 MB)'); return }
  const p = el.dataset.media, m = await saveMedia(f);
  setP(p + '.media', m.id); setP(p + '.mtype', m.type); save(); draw(); toast('Bestand toegevoegd');
}
function newItem(type) {
  if (type === 'mini') { const used = (Q.rounds.find(r => r.type === 'mini' && r.items.length) || { items: [] }).items.map(x => x.game); const g = Object.keys(MINIGAMES).find(k => !used.includes(k)) || 'shake'; return { id: uid(), game: g, t: MINIGAMES[g].t } }
  if (type === 'waar') return { id: uid(), q: '', c: 0, t: 12 };
  if (type === 'emoji') return { id: uid(), q: '', ans: '', hint: 'Film', t: 30 };
  if (type === 'volgorde') return { id: uid(), q: 'Zet van vroeg naar laat', a: ['', '', '', ''], t: 30 };
  if (type === 'buzzer') return { id: uid(), q: '', ans: '', t: 30 };
  if (type === 'nooit') return { id: uid(), q: 'Ik heb nog nooit ', t: 15 };
  if (type === 'leugen') return { id: uid(), kind: 'keuze', q: 'Wat is de leugen van …?', a: ['', '', ''], c: 0, t: 25 };
  if (type === 'teken') return { id: uid(), word: '', drawer: '', t: 60 };
  if (type === 'wie') return { id: uid(), q: 'Wie van ons ', t: 20 };
  return { id: uid(), kind: 'keuze', q: '', a: ['', '', '', ''], c: 0, t: 20 };
}
$('#main').addEventListener('click', act);
$('#main').addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && e.target.dataset.act === 'theme') { e.preventDefault(); act(e) } });
function act(e) {
  const b = e.target.closest('[data-act]'); if (!b) return;
  const a = b.dataset.act, p = b.dataset.p, i = +b.dataset.i;
  if (a.startsWith('inz')) return inzAct(a, b);
  const ri = sel.startsWith('r:') ? +sel.slice(2) : -1;
  if (a === 'addRound') { const t = b.dataset.type; Q.rounds.push({ id: uid(), type: t, title: ROUND_TYPES[t].name, intro: '', points: ['wie', 'nooit', 'buzzer'].includes(t) ? 500 : t === 'waar' ? 600 : 1000, items: [newItem(t)] }); sel = 'r:' + (Q.rounds.length - 1) }
  else if (a === 'rdel') { if (!confirm('Deze ronde verwijderen?')) return; Q.rounds.splice(ri, 1); sel = Q.rounds.length ? 'r:' + Math.max(0, ri - 1) : 'algemeen' }
  else if (a === 'rup' && ri > 0) { [Q.rounds[ri - 1], Q.rounds[ri]] = [Q.rounds[ri], Q.rounds[ri - 1]]; sel = 'r:' + (ri - 1) }
  else if (a === 'rdown' && ri < Q.rounds.length - 1) { [Q.rounds[ri + 1], Q.rounds[ri]] = [Q.rounds[ri], Q.rounds[ri + 1]]; sel = 'r:' + (ri + 1) }
  else if (a === 'add') getP(p).push(newItem(Q.rounds[ri].type));
  else if (a === 'del') { if (!confirm('Verwijderen?')) return; getP(p).splice(i, 1) }
  else if (a === 'up' && i > 0) { const l = getP(p);[l[i - 1], l[i]] = [l[i], l[i - 1]] }
  else if (a === 'down') { const l = getP(p); if (i < l.length - 1)[l[i + 1], l[i]] = [l[i], l[i + 1]] }
  else if (a === 'addA') { const it = getP(p); if (it.a.length < (Q.rounds[ri] && Q.rounds[ri].type === 'volgorde' ? 5 : 4)) it.a.push('') }
  else if (a === 'delA') { const it = getP(p); it.a.splice(i, 1); if (it.c >= it.a.length) it.c = 0; else if (it.c > i) it.c-- }
  else if (a === 'delMedia') { setP(p + '.media', null); setP(p + '.mtype', null) }
  else if (a === 'addMoment') Q.finale.moments.push({ id: uid(), title: '', star: '', by: '', where: '', quote: '', media: null, mtype: null });
  else if (a === 'theme') Q.show.theme = b.dataset.k;
  else if (a === 'voice') { speak(getP(p) || 'Hallo, ik ben Momo!'); return }
  else return;
  save(); draw();
}
function speak(t) {
  try {
    const s = speechSynthesis; s.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'nl-NL';
    const v = s.getVoices().filter(x => /^nl/i.test(x.lang)); const vv = v.find(x => /google/i.test(x.name)) || v[0]; if (vv) u.voice = vv;
    u.rate = Number(Q.show.stemSnelheid) || 1; u.pitch = .85; s.speak(u);
  } catch (e) { toast('Deze browser kan niet voorlezen') }
}
init();
