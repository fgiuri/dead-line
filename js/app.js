// Dead Line — interfaccia del telefono (vale per tutti, host compreso).

import { HostGame } from './host.js';
import { openHost, openClient, isLocale } from './net.js';
import { SCENARI, DIFFICOLTA, CHIAMATE, MIN_GIOCATORI, MIN_GIOCATORI_COMPLICE } from './data.js';
import * as A from './audio.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const store = {
  get: (k, d = null) => { try { return localStorage.getItem(k) ?? d; } catch (_) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch (_) { /* ignora */ } },
};
const mmss = (ms) => { const s = Math.ceil(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };

// identificativo stabile di questo telefono (serve per riconnettersi)
// Ogni scheda/finestra ha il suo: se apri il gioco due volte nello stesso browser
// (es. crei la partita in una scheda ed entri da un'altra) non vengono scambiati per la stessa persona.
let cid = null;
try { cid = sessionStorage.getItem('lm-cid'); } catch (_) { /* ignora */ }
if (!cid || isLocale()) {
  cid = 'p' + Math.random().toString(36).slice(2, 10);
  try { sessionStorage.setItem('lm-cid', cid); } catch (_) { /* ignora */ }
}

const app = {
  mode: null,       // 'host' | 'client'
  game: null,       // HostGame (solo host)
  net: null,
  send: () => {},
  code: null,
  view: null,
  viewAt: 0,
  seenEvents: new Set(),
  firstState: true,
  introShown: null,
  ambient: false,
  memo: {},
  call: null,       // stato locale della chiamata in corso
  wakeLock: null,
};

// ---------------- Schermate ----------------
// Cambia schermata. Torna in cima solo quando la schermata cambia davvero,
// non a ogni aggiornamento della partita (che arriva circa ogni secondo).
let schermataAttuale = null;
function show(id) {
  if (schermataAttuale === id) return;
  schermataAttuale = id;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  window.scrollTo(0, 0);
}
function overlay(id, on) { $('#' + id).classList.toggle('show', on); }
let toastT = null;
function toast(msg, ms = 2600) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms);
}
function setConn(msg) { const c = $('#conn'); c.textContent = msg || ''; c.classList.toggle('show', !!msg); }

// Aggiorna un pezzo di pagina solo se i suoi dati sono cambiati (così non si perde il testo che stai scrivendo).
function patch(key, el, data, render) {
  const k = JSON.stringify(data);
  if (app.memo[key] === k) return false;
  app.memo[key] = k;
  el.innerHTML = render(data);
  return true;
}

// ---------------- Home ----------------
$('#nome').value = store.get('lm-nome', '');
const params = new URLSearchParams(location.search);
if (params.get('code')) $('#codice').value = params.get('code').toUpperCase().slice(0, 4);

document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => overlay(b.dataset.open, true)));
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('.overlay').classList.remove('show')));

function nomeValido() {
  const n = $('#nome').value.trim();
  if (!n) { $('#home-err').textContent = 'Scrivi il tuo nome.'; $('#nome').focus(); return null; }
  store.set('lm-nome', n);
  return n;
}

async function preparaTelefono() {
  await A.unlockAudio();
  // iPhone: permessi per i sensori (girare e scuotere il telefono) vanno chiesti con un tocco
  try {
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') await DeviceOrientationEvent.requestPermission();
    if (window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === 'function') await DeviceMotionEvent.requestPermission();
  } catch (_) { /* niente sensori: useremo le alternative a tocco */ }
}

function nuovoCodice() {
  const L = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  return Array.from({ length: 4 }, () => L[Math.floor(Math.random() * L.length)]).join('');
}

$('#btn-crea').addEventListener('click', async () => {
  const nome = nomeValido(); if (!nome) return;
  $('#home-err').textContent = '';
  $('#btn-crea').disabled = true; $('#btn-crea').textContent = 'Creo la stanza…';
  await preparaTelefono();
  try {
    let code, net, tent = 0;
    while (!net) {
      code = nuovoCodice();
      try {
        net = await openHost(code, {
          onMessage: (pid, msg) => app.game && app.game.handle(pid, msg),
          onDisconnect: (pid) => app.game && app.game.disconnected(pid),
          onStatus: (ok) => setConn(ok ? '' : 'Stanza non raggiungibile, mi ricollego…'),
        });
      } catch (err) {
        if (err && err.type === 'unavailable-id' && tent++ < 5) continue; // codice già usato: ne provo un altro
        throw err;
      }
    }
    app.mode = 'host'; app.code = code; app.net = net;
    app.game = new HostGame(code, (pid, msg) => { if (pid === cid) onMessage(msg); else net.send(pid, msg); });
    app.send = (msg) => app.game.handle(cid, msg);
    app.send({ t: 'join', name: nome });
  } catch (err) {
    $('#home-err').textContent = 'Non riesco a creare la stanza: ' + (err && err.message ? err.message.replace(/\.$/, '') : 'errore di rete') + '.';
  } finally {
    $('#btn-crea').disabled = false; $('#btn-crea').textContent = 'Crea partita';
  }
});

$('#btn-entra').addEventListener('click', async () => {
  const nome = nomeValido(); if (!nome) return;
  const code = $('#codice').value.trim().toUpperCase();
  if (!/^[A-Z]{4}$/.test(code)) { $('#home-err').textContent = 'Il codice è di 4 lettere.'; return; }
  $('#home-err').textContent = '';
  $('#btn-entra').disabled = true; $('#btn-entra').textContent = '…';
  await preparaTelefono();
  try {
    app.mode = 'client'; app.code = code;
    app.net = await openClient(code, cid, {
      onMessage,
      onStatus: (st, msg) => {
        if (st === 'connesso') { setConn(''); app.net && app.net.send({ t: 'join', name: nome }); }
        else if (st === 'perso') setConn('Connessione persa, riprovo…');
        else if (st === 'connessione' && app.view) setConn('Riconnessione…');
        else if (st === 'errore') { setConn(''); $('#home-err').textContent = msg || 'Errore di connessione.'; }
      },
    });
    app.send = (msg) => app.net.send(msg);
    app.send({ t: 'join', name: nome });
  } catch (err) {
    app.mode = null;
    if (!$('#home-err').textContent) $('#home-err').textContent = 'Non trovo la partita. Controlla il codice e che l\'host abbia l\'app aperta.';
  } finally {
    $('#btn-entra').disabled = false; $('#btn-entra').textContent = 'Entra';
  }
});

function esci() {
  try { app.send({ t: 'leave' }); } catch (_) { /* ignora */ }
  if (app.game) app.game.destroy();
  if (app.net) app.net.close();
  chiudiChiamata(true);
  A.setAmbient(false);
  Object.assign(app, { mode: null, game: null, net: null, view: null, memo: {}, send: () => {} });
  history.replaceState(null, '', location.pathname + (isLocale() ? '?locale=1' : ''));
  show('home');
}
$('#btn-esci').addEventListener('click', esci);
$('#btn-home').addEventListener('click', esci);

// ---------------- Messaggi ----------------
function onMessage(msg) {
  if (!msg) return;
  if (msg.t === 'error') { $('#home-err').textContent = msg.msg; if (app.net && app.mode === 'client') app.net.close(); app.mode = null; show('home'); return; }
  if (msg.t === 'state') onView(msg.view);
}

function onView(v) {
  const prev = app.view;
  app.view = v; app.viewAt = performance.now();
  if (v.scenario) document.documentElement.style.setProperty('--accento', v.scenario.accento);

  // eventi una-tantum (al primo stato li segno come già visti)
  (v.events || []).forEach((e) => {
    if (app.seenEvents.has(e.id)) return;
    app.seenEvents.add(e.id);
    if (!app.firstState) onEvent(e, v);
  });
  app.firstState = false;

  if (v.phase === 'lobby') renderLobby(v);
  else if (v.phase === 'playing') renderGame(v, prev);
  else if (v.phase === 'voto') renderVote(v);
  else if (v.phase === 'ended') renderResult(v, prev);

  if (v.phase !== 'playing') { chiudiChiamata(true); overlay('intro', false); overlay('ruolo', false); A.zitto(); }
  if (v.phase !== 'playing' && app.ambient) { A.setAmbient(false); }
}

function onEvent(e, v) {
  const me = v.me && v.me.id;
  if (e.type === 'frammento') { A.sfx('ok'); toast(`Frammento trovato: ${e.simbolo}`); }
  else if (e.type === 'errore') { A.sfx('errore'); const scr = document.querySelector('.screen.active'); if (scr) { scr.classList.add('glitch'); setTimeout(() => scr.classList.remove('glitch'), 500); } }
  else if (e.type === 'salvo' && e.pid === me) { toast('Sei sopravvissuto. Per ora.'); }
  else if (e.type === 'quasi') { spavento(true); toast('Seconda possibilità usata. Non ce ne saranno altre.', 4000); }
}

function spavento(breve) {
  const s = $('#scare');
  s.classList.toggle('breve', !!breve);
  s.classList.remove('show'); void s.offsetWidth; s.classList.add('show');
  A.sfx('urlo');
  setTimeout(() => s.classList.remove('show'), breve ? 1200 : 2400);
}

// ---------------- Lobby ----------------
function renderLobby(v) {
  show('lobby');
  const url = location.origin + location.pathname + '?code=' + v.code + (isLocale() ? '&locale=1' : '');
  if (!location.search.includes('code=' + v.code)) history.replaceState(null, '', '?code=' + v.code + (isLocale() ? '&locale=1' : ''));
  $('#lobby-code').textContent = v.code;
  patch('qr', $('#qr'), url, (u) => {
    if (!window.qrcode) return '';
    const q = window.qrcode(0, 'M'); q.addData(u); q.make();
    return q.createSvgTag({ cellSize: 3, margin: 0, scalable: true });
  });
  $('#btn-share').onclick = async () => {
    try { if (navigator.share) await navigator.share({ title: 'Dead Line', text: `Entra nella mia partita: codice ${v.code}`, url }); else { await navigator.clipboard.writeText(url); toast('Link copiato'); } } catch (_) { /* annullato */ }
  };
  const n = v.players.length;
  $('#lobby-count').textContent = `(${n})`;
  patch('lobby-players', $('#lobby-players'), v.players, (ps) => ps.map((p) => `
    <li><span>${esc(p.name)}${p.id === v.me.id ? ' <span class="tagp">(tu)</span>' : ''}</span>
    <span class="tagp">${p.isHost ? '👑 host' : ''}${p.connected ? '' : ' ⚠ disconnesso'}</span></li>`).join(''));

  const isHost = v.me && v.me.isHost;
  const st = v.settings;
  patch('lobby-settings', $('#lobby-settings'), { st, isHost, n }, () => {
    const complOk = n >= MIN_GIOCATORI_COMPLICE;
    if (!isHost) {
      return `<h2>Impostazioni</h2>
        <div class="set-row"><label>Storia</label><span class="ro">${esc(SCENARI[st.storia].nome)}</span></div>
        <div class="set-row"><label>Difficoltà</label><span class="ro">${esc(DIFFICOLTA[st.diff].nome)}</span></div>
        <div class="set-row"><label>Seconda possibilità</label><span class="ro">${st.seconda ? 'Sì' : 'No'}</span></div>
        <div class="set-row"><label>Modalità Complice</label><span class="ro">${st.complice && complOk ? 'Sì' : 'No'}</span></div>`;
    }
    return `<h2>Impostazioni</h2>
      <div class="set-row"><label>Storia<small>${esc(SCENARI[st.storia].breve)}</small></label>
        <select data-set="storia">${Object.entries(SCENARI).map(([k, s]) => `<option value="${k}" ${k === st.storia ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="set-row"><label>Difficoltà<small>${DIFFICOLTA[st.diff].minuti} minuti</small></label>
        <select data-set="diff">${Object.entries(DIFFICOLTA).map(([k, d]) => `<option value="${k}" ${k === st.diff ? 'selected' : ''}>${d.nome}</option>`).join('')}</select></div>
      <div class="set-row"><label>Seconda possibilità<small>La prima morte si annulla, ma costa 3 minuti</small></label>
        <label class="toggle"><input type="checkbox" data-set="seconda" ${st.seconda ? 'checked' : ''}><span></span></label></div>
      <div class="set-row"><label>Modalità Complice<small>${complOk ? 'Uno di voi lavora per il Chiamante' : `Disponibile da ${MIN_GIOCATORI_COMPLICE} giocatori`}</small></label>
        <label class="toggle"><input type="checkbox" data-set="complice" ${st.complice && complOk ? 'checked' : ''} ${complOk ? '' : 'disabled'}><span></span></label></div>`;
  });
  $('#lobby-settings').querySelectorAll('[data-set]').forEach((el) => {
    el.onchange = () => app.send({ t: 'settings', settings: { [el.dataset.set]: el.type === 'checkbox' ? el.checked : el.value } });
  });
  $('#btn-start').style.display = isHost ? '' : 'none';
  $('#btn-start').disabled = n < MIN_GIOCATORI;
  $('#btn-start').textContent = n < MIN_GIOCATORI ? `Servono almeno ${MIN_GIOCATORI} giocatori` : (n < 3 ? 'Inizia (consigliati 3+)' : 'Inizia la partita');
  $('#lobby-wait').style.display = isHost ? 'none' : '';
}
$('#btn-start').addEventListener('click', () => { A.unlockAudio(); app.send({ t: 'start' }); });

// ---------------- Partita ----------------
function renderGame(v, prev) {
  show('game');
  if (app.introShown !== v.gameId) {
    app.introShown = v.gameId;
    app.memo = {};
    attivaWakeLock();
    if (v.sinceStart < 15000) mostraIntro(v);
  }
  aggiornaTimer();
  $('#hud-scenario').textContent = v.scenario.nome + (v.me.alive ? '' : ' — sei morto');
  $('#btn-ruolo').style.display = v.complice ? '' : 'none';

  // banner: parola da leggere, sacrificio, chiamate altrui, disturbo
  const banners = {
    parola: v.parolaMostrata || null,
    sacrificio: v.sacrificio || null,
    altrui: v.callAltrui ? v.callAltrui.nome : null,
    disturbo: !!v.disturbato,
    seconda: v.seconda,
  };
  patch('banners', $('#banners'), banners, (b) => `
    ${b.parola ? `<div class="banner red word">Il Chiamante ha lasciato una parola sul tuo telefono.<br>Dilla a <b>${esc(b.parola.per)}</b>:<div class="w">${esc(b.parola.parola)}</div></div>` : ''}
    ${b.sacrificio ? `<div class="banner red">Il Chiamante vuole 2 minuti per lasciare in vita <b>${esc(b.sacrificio.per)}</b>.<button class="btn primary" data-sacrifica="${b.sacrificio.id}">Cedi 2 minuti</button></div>` : ''}
    ${b.altrui && !b.parola && !b.sacrificio ? `<div class="banner">☎ Il telefono di <b>${esc(b.altrui)}</b> sta squillando…</div>` : ''}
    ${b.disturbo ? '<div class="banner red">▓▒░ Interferenza sulla linea. I tuoi indizi sono illeggibili. ░▒▓</div>' : ''}
  `);
  $('#banners').querySelectorAll('[data-sacrifica]').forEach((b) => { b.onclick = () => app.send({ t: 'sacrifice', id: b.dataset.sacrifica }); });

  patch('pezzi', $('#pezzi'), { pezzi: v.pezzi, ordine: v.ordine || null, alive: v.me.alive }, renderPezzi);
  bindPezzi();

  patch('frammenti', $('#frammenti'), v.frammenti, (fr) => {
    const slots = [];
    for (let i = 0; i < 4; i++) {
      const f = fr[i];
      slots.push(f ? `<div class="fr ok"><span class="s">${esc(f.simbolo)}</span><span class="d">${f.cifra}</span></div>` : '<div class="fr"><span class="s">?</span><span class="d">·</span></div>');
    }
    return slots.join('');
  });

  patch('finale', $('#finale'), { ok: v.tuttiRisolti, alive: v.me.alive }, (d) => d.ok ? `
    <div class="card" style="border-left-color:var(--red2)">
      <div class="kind">Porta d'uscita</div>
      <div class="tit">Inserisci il codice di 4 cifre nell'ordine giusto</div>
      ${d.alive ? `<div class="answer"><input id="in-finale" inputmode="numeric" maxlength="4" placeholder="····" autocomplete="off"><button class="btn primary" id="btn-finale">Apri</button></div>` : '<p class="empty">Sei morto: puoi solo guardare.</p>'}
    </div>` : '');
  const bf = $('#btn-finale');
  if (bf) bf.onclick = () => { const val = $('#in-finale').value; if (val.length === 4) { app.send({ t: 'final', value: val }); $('#in-finale').value = ''; } };

  patch('gplayers', $('#game-players'), v.players, (ps) => ps.map((p) => `
    <li><span class="${p.alive ? '' : 'dead'}">${esc(p.name)}${p.id === v.me.id ? ' (tu)' : ''}</span>
    <span class="tagp">${p.alive ? '' : '💀'}${p.connected ? '' : ' ⚠'}${p.isHost ? ' 👑' : ''}</span></li>`).join(''));
  patch('feed', $('#feed'), v.feed, (f) => f.slice().reverse().map((t) => `<li>${esc(t)}</li>`).join(''));

  gestisciChiamata(v);
  if ($('#ruolo').classList.contains('show')) renderRuolo();
}

function aggiornaTimer() {
  const v = app.view;
  if (!v) return;
  if (v.phase === 'playing') {
    const left = Math.max(0, v.timeLeft - (performance.now() - app.viewAt));
    const t = $('#hud-timer');
    t.textContent = mmss(left);
    t.classList.toggle('urgent', left < 60000);
  } else if (v.phase === 'voto') {
    $('#vote-timer').textContent = mmss(Math.max(0, v.voteLeft - (performance.now() - app.viewAt)));
  }
  if (app.call) aggiornaChiamataUI();
}
setInterval(aggiornaTimer, 200);

const COLORI_CSS = { rosso: '#d42020', blu: '#2f6fe0', giallo: '#f2c91c', bianco: '#f2f2f2', nero: '#151515' };

function renderPezzi({ pezzi, ordine, alive }) {
  let html = '';
  if (ordine) {
    html += `<div class="card" style="border-left-color:#fff"><div class="kind">Solo tu lo sai</div>
      <div class="tit">L'ordine dei frammenti nel codice d'uscita</div><div class="ordine">${ordine.map(esc).join(' ')}</div></div>`;
  }
  if (!pezzi.length && !ordine) html += '<p class="empty">Non hai indizi: ascolta, ragiona e aiuta gli altri.</p>';
  pezzi.forEach((pz) => {
    const kind = { indizio: 'Indizio', chiave: 'Chiave', input: 'Serratura' }[pz.ruolo];
    let body = '';
    const d = pz.dati;
    if (pz.tipo === 'glifi' && pz.ruolo === 'indizio') body = `<div class="glyphs">${d.seq.map(esc).join('')}</div>`;
    if (pz.tipo === 'glifi' && pz.ruolo === 'chiave') body = `<div class="legend">${d.legenda.map(([g, n]) => `<div>${esc(g)} = <b>${esc(n)}</b></div>`).join('')}</div>`;
    if (pz.tipo === 'fili' && pz.ruolo === 'indizio') {
      body = `<div class="wires">${d.fili.map((c, i) => `
        <div class="wire" data-wire="${i + 1}" data-p="${pz.p}"><span class="n">${i + 1}</span>
        <span class="bar" style="background:${COLORI_CSS[c] || '#555'}"></span><span class="lab">${esc(c)}</span></div>`).join('')}</div>
        <p class="task-msg">Qualcuno ha le istruzioni. Tocca un filo e poi taglia.</p>
        ${!pz.risolto && alive ? `<button class="btn" data-taglia="${pz.p}" disabled>Taglia il filo</button>` : ''}`;
    }
    if (pz.tipo === 'fili' && pz.ruolo === 'chiave') body = `<ol class="rules">${d.regole.map((r) => `<li>${esc(r)}</li>`).join('')}</ol><p class="task-msg">I fili si contano dall'alto.</p>`;
    if (pz.tipo === 'diario' && pz.ruolo === 'indizio') {
      body = `<table class="grid4"><tr><th></th>${[1, 2, 3, 4].map((c) => `<th>${c}</th>`).join('')}</tr>
        ${d.griglia.map((r, i) => `<tr><th>${i + 1}</th>${r.map((w) => `<td>${esc(w)}</td>`).join('')}</tr>`).join('')}</table>`;
    }
    if (pz.tipo === 'diario' && pz.ruolo === 'chiave') body = `<div class="task-big">Riga <b>${esc(d.riga)}</b>, parola <b>${esc(d.col)}</b></div><p class="task-msg">Qualcuno ha la pagina del diario.</p>`;
    if (pz.tipo === 'cifrario' && pz.ruolo === 'indizio') body = `<div class="cipher">${esc(d.cifrata)}</div>`;
    if (pz.tipo === 'cifrario' && pz.ruolo === 'chiave') {
      body = `<div class="task-big">Sposta ogni lettera <b>indietro</b> di <b>${esc(d.k)}</b></div>
        <div class="alpha">ABCDEFGHIJKLMNOPQRSTUVWXYZ</div><p class="task-msg">Esempio: con 2, la D diventa B.</p>`;
    }
    if (pz.ruolo === 'input') {
      const num = d.formato === 'cifre';
      body = `<p class="task-msg">${num ? 'Servono 3 cifre. Chi ha i simboli e chi ha la legenda deve aiutarti.' : 'Serve una parola. Qualcuno ha gli indizi per trovarla.'}</p>
        ${!pz.risolto && alive ? `<div class="answer"><input data-in="${pz.p}" ${num ? 'inputmode="numeric" maxlength="3"' : 'maxlength="14" autocapitalize="characters"'} autocomplete="off" placeholder="${num ? '···' : 'PAROLA'}">
        <button class="btn primary" data-invia="${pz.p}">Prova</button></div>` : ''}`;
    }
    html += `<div class="card ${pz.risolto ? 'risolto' : ''}"><div class="kind">${kind} ${pz.risolto ? '· risolto ✓' : ''}</div>
      <div class="tit">${esc(pz.titolo)}</div>${body}</div>`;
  });
  return html;
}

function bindPezzi() {
  const root = $('#pezzi');
  root.querySelectorAll('[data-invia]').forEach((b) => {
    b.onclick = () => {
      const inp = root.querySelector(`[data-in="${b.dataset.invia}"]`);
      if (!inp.value.trim()) return;
      app.send({ t: 'answer', p: +b.dataset.invia, value: inp.value });
      inp.value = '';
    };
  });
  root.querySelectorAll('[data-wire]').forEach((w) => {
    w.onclick = () => {
      root.querySelectorAll(`[data-wire][data-p="${w.dataset.p}"]`).forEach((x) => x.classList.toggle('sel', x === w));
      const btn = root.querySelector(`[data-taglia="${w.dataset.p}"]`);
      if (btn) { btn.disabled = false; btn.textContent = `Taglia il filo ${w.dataset.wire}`; btn.dataset.wire = w.dataset.wire; }
    };
  });
  root.querySelectorAll('[data-taglia]').forEach((b) => {
    b.onclick = () => { if (b.dataset.wire) app.send({ t: 'answer', p: +b.dataset.taglia, value: b.dataset.wire }); };
  });
}

function mostraIntro(v) {
  $('#intro-title').textContent = v.scenario.nome;
  $('#intro-text').textContent = v.scenario.intro;
  overlay('intro', true);
  A.parla(v.scenario.intro);
  setTimeout(() => overlay('intro', false), 16000);
}
$('#btn-intro').addEventListener('click', () => { overlay('intro', false); A.zitto(); attivaAmbiente(true); });

function attivaAmbiente(on) { app.ambient = on; A.setAmbient(on); $('#btn-audio').textContent = on ? '🔊' : '🔈'; }
$('#btn-audio').addEventListener('click', () => { A.unlockAudio(); attivaAmbiente(!app.ambient); });

async function attivaWakeLock() {
  try { if ('wakeLock' in navigator) app.wakeLock = await navigator.wakeLock.request('screen'); } catch (_) { /* non supportato */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && app.view && app.view.phase === 'playing') attivaWakeLock(); });

// ---------------- Ruolo e sabotaggi (complice) ----------------
$('#btn-ruolo').addEventListener('click', () => { renderRuolo(); overlay('ruolo', true); });
function renderRuolo() {
  const v = app.view; if (!v) return;
  const body = $('#ruolo-body');
  if (v.role !== 'complice') {
    patch('ruolo', body, 'inn', () => '<h2>Il tuo ruolo</h2><p class="task-big">Sei <b>innocente</b>.</p><p>Uno di voi lavora per il Chiamante. Fidati poco.</p>');
    return;
  }
  const altri = v.players.filter((p) => p.alive && p.id !== v.me.id);
  const pronto = v.sabotaggi > 0 && v.sabotaggioTra <= 0;
  const selPrima = $('#sab-target') && $('#sab-target').value;
  patch('ruolo', body, { s: v.sabotaggi, t: Math.ceil(v.sabotaggioTra / 1000), altri }, () => `
    <h2>Il tuo ruolo</h2>
    <p class="task-big" style="color:var(--red2)">Sei il <b>complice</b>.</p>
    <p>Vinci se il gruppo non fugge o se alla fine non ti scoprono. Ma se muori tu, perdi anche tu. Puoi mentire sui tuoi indizi.</p>
    <h3>Sabotaggi rimasti: ${v.sabotaggi}</h3>
    ${v.sabotaggi > 0 ? `
      ${pronto ? '' : `<p class="hint">Prossimo sabotaggio tra ${Math.ceil(v.sabotaggioTra / 1000)} s</p>`}
      <select id="sab-target">${altri.map((p) => `<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select>
      <button class="btn" data-sab="disturbo" ${pronto ? '' : 'disabled'}>Disturbo: indizi illeggibili per 40 s</button>
      <button class="btn" data-sab="chiamata" ${pronto ? '' : 'disabled'}>Chiamata: fai squillare il suo telefono</button>` : '<p class="hint">Hai finito i sabotaggi.</p>'}`);
  const sel = $('#sab-target');
  if (sel && selPrima && altri.some((p) => p.id === selPrima)) sel.value = selPrima;
  body.querySelectorAll('[data-sab]').forEach((b) => {
    b.onclick = () => {
      const target = $('#sab-target').value;
      app.send({ t: 'sabotage', kind: b.dataset.sab, target });
      overlay('ruolo', false);
      toast('Fatto. Nessuno lo saprà.');
    };
  });
}

// ---------------- Chiamate ----------------
function testoChiamata(tipo, v, c) {
  const def = CHIAMATE[tipo];
  const numero = c.numero ? c.numero.split('').join(', ') : '';
  return def.voce.replace(/\{nome\}/g, v.me.name).replace(/\{altro\}/g, c.altro || '').replace(/\{numero\}/g, numero);
}

function gestisciChiamata(v) {
  const c = v.call;
  if (!c) { if (app.call) chiudiChiamata(false); return; }
  if (!app.call || app.call.id !== c.id) {
    chiudiChiamata(true);
    app.call = { id: c.id, tipo: c.tipo, stage: null, endsAt: 0, data: c, done: false, sensors: [] };
    overlay('ruolo', false); overlay('intro', false);
  }
  const lc = app.call;
  lc.data = c;
  lc.endsAt = performance.now() + c.timeLeft;
  if (c.phase === 'ringing' && lc.stage !== 'ringing') {
    lc.stage = 'ringing';
    $('#call').className = 'overlay show ringing';
    A.startRing();
  } else if (c.phase === 'active' && lc.stage !== 'active') {
    lc.stage = 'active';
    A.stopRing();
    $('#call').className = 'overlay show active';
    $('#call-title').textContent = CHIAMATE[c.tipo].titolo.replace('{altro}', c.altro || '');
    A.parla(testoChiamata(c.tipo, v, c));
    avviaCompito(lc, v);
  }
  if (lc.stage === 'active' && (c.tipo === 'parola' || c.tipo === 'memoria')) {
    const err = $('#call-err');
    if (err) err.textContent = c.errori ? (c.tipo === 'parola' ? 'Sbagliato. Riprova, svelto.' : 'Sbagliato. Hai un\'ultima possibilità.') : '';
  }
}

$('#btn-rispondi').addEventListener('click', () => {
  if (!app.call) return;
  A.unlockAudio();
  app.send({ t: 'callAnswered', id: app.call.id });
});
$('#btn-rifiuta').addEventListener('click', (e) => {
  const b = e.currentTarget; b.classList.remove('nope'); void b.offsetWidth; b.classList.add('nope');
  toast('Non puoi rifiutare.');
});

function aggiornaChiamataUI() {
  const lc = app.call;
  if (!lc || lc.stage !== 'active') return;
  const left = Math.max(0, lc.endsAt - performance.now());
  $('#call-countdown').textContent = String(Math.ceil(left / 1000)).padStart(2, '0');
  if (lc.tick) lc.tick(left);
}

function chiudiChiamata(silenzioso) {
  const lc = app.call;
  if (!lc) return;
  lc.sensors.forEach(([ev, fn]) => window.removeEventListener(ev, fn));
  if (lc.cleanup) lc.cleanup();
  app.call = null;
  A.stopRing(); A.zitto();
  if (!silenzioso) A.sfx('riaggancia');
  $('#call').className = 'overlay';
  $('#call-task').innerHTML = '';
}

function inviaEsito(lc, ok) {
  if (lc.done) return;
  lc.done = true;
  if (navigator.vibrate) navigator.vibrate(ok ? 80 : [300, 80, 300]);
  A.sfx(ok ? 'ok' : 'errore');
  app.send({ t: 'callResult', id: lc.id, ok });
}

function ascolta(lc, ev, fn) { window.addEventListener(ev, fn); lc.sensors.push([ev, fn]); }

function avviaCompito(lc, v) {
  const task = $('#call-task');
  const c = lc.data;

  if (lc.tipo === 'parola') {
    task.innerHTML = `<p class="task-msg">Chiedi a <b>${esc(c.altro)}</b> la parola comparsa sul suo telefono.</p>
      <div class="answer"><input id="call-in" maxlength="14" autocapitalize="characters" autocomplete="off" placeholder="PAROLA"><button class="btn primary" id="call-send">Invia</button></div>
      <p id="call-err" class="err"></p>`;
    $('#call-send').onclick = () => { const val = $('#call-in').value; if (val.trim()) { app.send({ t: 'callText', id: lc.id, value: val }); $('#call-in').value = ''; } };
  }

  if (lc.tipo === 'sacrificio') {
    task.innerHTML = `<div class="heart">⌛</div><p class="task-big">Convinci qualcuno a premere <b>«Cedi 2 minuti»</b> sul suo telefono.</p>`;
  }

  if (lc.tipo === 'memoria') {
    const mostraNumero = !A.voceDisponibile();
    task.innerHTML = `<div id="mem-area">${mostraNumero ? `<p class="task-big" id="mem-num" style="font-size:48px">${esc(c.numero)}</p>` : '<div class="heart">👂</div><p class="task-msg">Ascolta. Non scriverlo da nessuna parte.</p>'}</div>`;
    if (mostraNumero) setTimeout(() => { const n = $('#mem-num'); if (n) n.textContent = '····'; }, 4000);
    lc.tick = () => {
      const answerAt = app.viewAt + (lc.data.answerIn || 0); // sempre allineato all'host
      if (lc.asked || performance.now() < answerAt) {
        if (!lc.asked) { const a = $('#mem-area .task-msg'); if (a) a.textContent = `Ti richiamerà tra ${Math.ceil((answerAt - performance.now()) / 1000)} secondi…`; }
        return;
      }
      lc.asked = true;
      A.startRing(); setTimeout(() => A.stopRing(), 1500);
      setTimeout(() => A.parla(CHIAMATE.memoria.domanda.replace('{nome}', v.me.name)), 1600);
      $('#mem-area').innerHTML = `<p class="task-big">Qual era il numero?</p>
        <div class="answer"><input id="call-in" inputmode="numeric" maxlength="4" autocomplete="off" placeholder="····"><button class="btn primary" id="call-send">Rispondi</button></div>
        <p id="call-err" class="err"></p>`;
      $('#call-send').onclick = () => { const val = $('#call-in').value; if (val.trim()) { app.send({ t: 'callText', id: lc.id, value: val }); $('#call-in').value = ''; } };
    };
  }

  if (lc.tipo === 'premi') compitoTieniPremuto(lc, c.tenere, 'Tieni premuto');

  if (lc.tipo === 'giu') {
    task.innerHTML = '<div class="heart" id="giu-ico">📱</div><p class="task-big" id="giu-msg">Gira il telefono a faccia in giù</p><div class="progress"><div id="giu-bar"></div></div><p class="task-msg">Sentirai un suono quando puoi riprenderlo.</p>';
    let sensore = false, giuDa = null;
    const onOr = (e) => {
      if (e.beta === null || e.beta === undefined) return;
      sensore = true;
      const faccia = Math.abs(e.beta) > 140;
      if (faccia && !giuDa) giuDa = performance.now();
      if (!faccia && giuDa) { giuDa = null; A.sfx('errore'); $('#giu-msg').textContent = 'L\'hai toccato. Ricomincia.'; }
    };
    ascolta(lc, 'deviceorientation', onOr);
    let ultimoTick = 0;
    lc.tick = () => {
      if (lc.done || !sensore) return;
      const fatto = giuDa ? (performance.now() - giuDa) / 1000 : 0;
      $('#giu-bar').style.width = Math.min(100, (fatto / c.tenere) * 100) + '%';
      if (giuDa && performance.now() - ultimoTick > 1000) { ultimoTick = performance.now(); A.sfx('tick'); }
      if (fatto >= c.tenere) inviaEsito(lc, true);
    };
    // nessun sensore (es. computer): alternativa a tocco
    setTimeout(() => { if (!sensore && app.call === lc && !lc.done) compitoTieniPremuto(lc, c.tenere, 'Sensore non disponibile: tieni premuto'); }, 1500);
  }

  if (lc.tipo === 'agita') {
    const OBIETTIVO = 30;
    task.innerHTML = '<div class="heart" id="cuore">♥</div><div class="progress"><div id="agita-bar"></div></div><p class="task-msg" id="agita-msg">Scuoti forte il telefono!</p>';
    let colpi = 0, ultimo = 0, sensore = false;
    const colpo = () => {
      colpi++;
      const h = $('#cuore'); h.classList.remove('beat'); void h.offsetWidth; h.classList.add('beat');
      A.sfx('battito');
      $('#agita-bar').style.width = Math.min(100, (colpi / OBIETTIVO) * 100) + '%';
      if (colpi >= OBIETTIVO) inviaEsito(lc, true);
    };
    const onMot = (e) => {
      const a = e.accelerationIncludingGravity || e.acceleration;
      if (!a || a.x === null) return;
      sensore = true;
      const mag = Math.sqrt(a.x * a.x + a.y * a.y + a.z * a.z);
      if (mag > 19 && performance.now() - ultimo > 140) { ultimo = performance.now(); colpo(); }
    };
    ascolta(lc, 'devicemotion', onMot);
    setTimeout(() => {
      if (sensore || app.call !== lc || lc.done) return;
      $('#agita-msg').textContent = 'Sensore non disponibile: tocca il cuore velocemente!';
      $('#cuore').onclick = colpo;
    }, 1500);
  }
}

function compitoTieniPremuto(lc, secondi, etichetta) {
  const task = $('#call-task');
  task.innerHTML = `<div class="hold" id="hold">${esc(etichetta)}</div><div class="progress"><div id="hold-bar"></div></div><p class="task-msg" id="hold-msg">Se lo stacchi prima del tempo, muori.</p>`;
  const el = $('#hold');
  let da = null;
  const giu = (e) => { e.preventDefault(); if (lc.done) return; try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignora */ } da = performance.now(); el.classList.add('on'); el.textContent = 'Non staccare…'; };
  const su = () => {
    if (da === null || lc.done) return;
    const fatto = (performance.now() - da) / 1000;
    da = null; el.classList.remove('on');
    if (fatto < secondi) inviaEsito(lc, false);
  };
  el.addEventListener('pointerdown', giu);
  el.addEventListener('pointerup', su);
  el.addEventListener('pointercancel', su);
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  let ultimoTick = 0;
  lc.tick = () => {
    if (lc.done || da === null) return;
    const fatto = (performance.now() - da) / 1000;
    $('#hold-bar').style.width = Math.min(100, (fatto / secondi) * 100) + '%';
    if (performance.now() - ultimoTick > 1000) { ultimoTick = performance.now(); A.sfx('tick'); }
    if (fatto >= secondi) { el.textContent = 'Puoi staccare.'; inviaEsito(lc, true); }
  };
}

// ---------------- Voto ----------------
function renderVote(v) {
  show('vote');
  aggiornaTimer();
  patch('vote', $('#vote-list'), { ps: v.players, mio: v.mioVoto, me: v.me.id }, (d) => d.ps.map((p) => `
    <button class="btn ${d.mio === p.id ? 'sel' : ''}" data-vota="${p.id}">${esc(p.name)}${p.id === d.me ? ' (tu)' : ''}</button>`).join(''));
  $('#vote-list').querySelectorAll('[data-vota]').forEach((b) => { b.onclick = () => app.send({ t: 'vote', target: b.dataset.vota }); });
  const tot = v.players.filter((p) => p.connected).length;
  $('#vote-status').textContent = `${v.votiDati}/${tot} hanno votato. ${v.mioVoto ? 'Puoi cambiare voto finché non votano tutti.' : ''}`;
}

// ---------------- Risultato ----------------
function renderResult(v, prev) {
  const r = v.result;
  const giaMostrato = prev && prev.phase === 'ended';
  const ioComplice = v.role === 'complice';
  let titolo, vinto;
  if (r.tipo === 'fuga') { titolo = 'SIETE FUGGITI'; vinto = !ioComplice; }
  else if (r.tipo === 'complice') { titolo = 'IL COMPLICE HA VINTO'; vinto = ioComplice; }
  else if (r.tipo === 'tempo') { titolo = 'TEMPO SCADUTO'; vinto = ioComplice; }
  else { titolo = 'SIETE MORTI'; vinto = ioComplice && !r.vittimaComplice; }

  if (!giaMostrato && !vinto) spavento(false);
  const mostra = () => {
    show('result');
    $('#res-title').textContent = titolo;
    $('#res-title').className = vinto ? 'win' : 'lose';
    $('#res-text').textContent = r.testo;
    const righe = [];
    if (r.tipo === 'morte') righe.push(`<b>${esc(r.vittima)}</b> ${esc(r.motivo || 'è morto')}. Se muore uno, morite tutti.`);
    if (r.tipo === 'tempo') righe.push('Il tempo è finito. Il Chiamante è arrivato.');
    if (r.complice) righe.push(`Il complice era <b>${esc(r.complice)}</b>.${r.votato ? ` Avete votato <b>${esc(r.votato)}</b>.` : (r.tipo === 'complice' ? ' Il voto è finito in parità.' : '')}`);
    if (r.tipo === 'morte' && r.vittimaComplice) righe.push('Il complice è morto: perdono tutti, lui compreso.');
    righe.push(`Il codice d'uscita era <b>${esc(r.codice)}</b>.`);
    if (ioComplice) righe.push(vinto ? 'Eri il complice e hai vinto.' : 'Eri il complice e hai perso.');
    $('#res-details').innerHTML = righe.map((x) => `<p>${x}</p>`).join('');
    const isHost = v.me && v.me.isHost;
    $('#btn-rigioca').style.display = isHost ? '' : 'none';
    $('#res-wait').style.display = isHost ? 'none' : '';
  };
  if (giaMostrato) mostra(); else setTimeout(mostra, vinto ? 0 : 2300);
}
$('#btn-rigioca').addEventListener('click', () => app.send({ t: 'reset' }));

// ---------------- PWA ----------------
if ('serviceWorker' in navigator && !isLocale()) {
  window.addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}
(function suggerimentoInstallazione() {
  const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) return;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  $('#install-hint').textContent = ios
    ? 'Consiglio: tocca Condividi → «Aggiungi alla schermata Home» per giocare a schermo intero.'
    : 'Consiglio: dal menu del browser scegli «Installa app» o «Aggiungi a schermata Home».';
})();

window.__lm = app; // utile per il debug
