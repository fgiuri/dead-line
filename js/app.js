// Dead Line — interfaccia del telefono (vale per tutti, host compreso).

import { HostGame } from './host.js';
import { openHost, openClient, isLocale } from './net.js';
import { SCENARI, DIFFICOLTA, CHIAMATE, MIN_GIOCATORI, MIN_GIOCATORI_COMPLICE, SPIEGA } from './data.js';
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

if (isLocale()) window.__dl = app; // (anche app.esplora è raggiungibile da qui) // solo per le prove in locale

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

  if (v.phase !== 'playing') { chiudiChiamata(true); chiudiEsplora(); overlay('intro', false); overlay('ruolo', false); A.zitto(); }
  if (v.phase !== 'playing' && app.ambient) { A.setAmbient(false); }
}

function onEvent(e, v) {
  const me = v.me && v.me.id;
  if (e.type === 'frammento') { A.sfx('ok'); toast(`Frammento trovato: ${e.simbolo}`); }
  else if (e.type === 'errore') { A.sfx('errore'); const scr = document.querySelector('.screen.active'); if (scr) { scr.classList.add('glitch'); setTimeout(() => scr.classList.remove('glitch'), 500); } }
  else if (e.type === 'salvo' && e.pid === me) { toast('Sei sopravvissuto. Per ora.'); }
  else if (e.type === 'penalita') {
    A.sfx('errore');
    toast(`−${e.sec} secondi${e.pid === me ? ': hai sbagliato' : ''}`);
    const scr = document.querySelector('.screen.active'); if (scr) { scr.classList.add('glitch'); setTimeout(() => scr.classList.remove('glitch'), 500); }
    const t = $('#hud-timer'); t.classList.remove('meno'); void t.offsetWidth; t.classList.add('meno');
  }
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
        <div class="set-row"><label>Modalità Complice</label><span class="ro">${st.complice && complOk ? 'Sì' : 'No'}</span></div>
        <div class="set-row"><label>Stanza 3D</label><span class="ro">${st.stanza3d !== false ? 'Sì' : 'No'}</span></div>`;
    }
    return `<h2>Impostazioni</h2>
      <div class="set-row"><label>Storia<small>${esc(SCENARI[st.storia].breve)}</small></label>
        <select data-set="storia">${Object.entries(SCENARI).map(([k, s]) => `<option value="${k}" ${k === st.storia ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="set-row"><label>Difficoltà<small>${DIFFICOLTA[st.diff].minuti} minuti</small></label>
        <select data-set="diff">${Object.entries(DIFFICOLTA).map(([k, d]) => `<option value="${k}" ${k === st.diff ? 'selected' : ''}>${d.nome}</option>`).join('')}</select></div>
      <div class="set-row"><label>Seconda possibilità<small>La prima morte si annulla, ma costa 3 minuti</small></label>
        <label class="toggle"><input type="checkbox" data-set="seconda" ${st.seconda ? 'checked' : ''}><span></span></label></div>
      <div class="set-row"><label>Modalità Complice<small>${complOk ? 'Uno di voi lavora per il Chiamante' : `Disponibile da ${MIN_GIOCATORI_COMPLICE} giocatori`}</small></label>
        <label class="toggle"><input type="checkbox" data-set="complice" ${st.complice && complOk ? 'checked' : ''} ${complOk ? '' : 'disabled'}><span></span></label></div>
      <div class="set-row"><label>Stanza 3D<small>Gli indizi sono nascosti in una stanza da esplorare, e c'è la chiamata al buio con la torcia</small></label>
        <label class="toggle"><input type="checkbox" data-set="stanza3d" ${st.stanza3d !== false ? 'checked' : ''}><span></span></label></div>`;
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

  // banner: aiuto richiesto dalla chiamata di un altro, chiamate altrui, disturbo
  const banners = {
    aiuto: v.aiuto || null,
    altrui: v.callAltrui ? v.callAltrui.nome : null,
    disturbo: !!v.disturbato,
  };
  const nuovoBanner = patch('banners', $('#banners'), banners, (b) => `
    ${b.aiuto ? renderAiuto(b.aiuto) : ''}
    ${b.altrui && !b.aiuto ? `<div class="banner">☎ Il telefono di <b>${esc(b.altrui)}</b> sta squillando…</div>` : ''}
    ${b.disturbo ? '<div class="banner red">▓▒░ Interferenza sulla linea. I tuoi indizi sono illeggibili. ░▒▓</div>' : ''}
  `);
  if (nuovoBanner) bindAiuto();
  if (nuovoBanner && banners.aiuto && (!prev || !prev.aiuto || prev.aiuto.id !== banners.aiuto.id)) {
    A.sfx('errore'); if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // stanza 3D: pulsante "Esplora" e avvisi quando trovi qualcosa
  const st3 = v.stanza || null;
  patch('esplora-btn', $('#esplora-area'), st3 ? { n: st3.daTrovare, tot: st3.totale } : null, (d) => d ? `
    <button class="btn esplora ${d.n ? 'primary' : ''}" id="btn-esplora">🔦 Esplora la stanza</button>
    <p class="hint">${d.n ? `Indizi ancora nascosti: <b>${d.n}</b> su ${d.tot}. Apri cassetti, armadi, scatole…` : 'Hai trovato tutti i tuoi indizi.'}</p>` : '');
  const be = $('#btn-esplora'); if (be) be.onclick = apriEsplora;
  if (st3 && prev && prev.stanza && prev.gameId === v.gameId && st3.daTrovare < prev.stanza.daTrovare) {
    const n = prev.stanza.daTrovare - st3.daTrovare;
    A.sfx('ok'); if (navigator.vibrate) navigator.vibrate(60);
    toast(n > 1 ? `Hai trovato ${n} indizi!` : `Hai trovato un indizio!${st3.daTrovare ? ` Ne mancano ${st3.daTrovare}.` : ' Erano tutti.'}`, 3000);
  }
  patch('pezzi', $('#pezzi'), { pezzi: v.pezzi, ordine: v.ordine || null, alive: v.me.alive, nascosti: st3 ? st3.daTrovare : 0 }, renderPezzi);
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

  if (app.esplora) aggiornaInfoEsplora();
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

function renderAiuto(a) {
  let corpo = '';
  if (a.tipo === 'parola') corpo = `Dilla ad alta voce a <b>${esc(a.per)}</b>:<div class="w">${esc(a.parola)}</div>`;
  if (a.tipo === 'riscatto') {
    corpo = a.miei.length
      ? `Le tue cifre del riscatto. Dille a <b>${esc(a.per)}</b> insieme al simbolo:<div class="riscatto">${a.miei.map((x) => `<span><i>${esc(x.sym)}</i><b>${esc(x.cifra)}</b></span>`).join('')}</div>`
      : `Questa volta non hai cifre: aiuta <b>${esc(a.per)}</b> a mettere in ordine quelle degli altri.`;
  }
  if (a.tipo === 'descrivi') {
    corpo = `<b>${esc(a.per)}</b> ti descrive un simbolo. Ascolta e tocca quello giusto (se sbagli perdete 20 secondi):
      <div class="scelte">${a.opzioni.map((o) => `<button class="scelta" data-aiuto="${a.id}" data-val="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
  }
  if (a.tipo === 'appello') {
    corpo = a.fatto ? '<b>Fatto.</b> Aspetta che lo scrivano anche gli altri.'
      : `Scrivi il codice che ti detta <b>${esc(a.per)}</b>:<div class="answer"><input id="in-aiuto" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="···"><button class="btn primary" data-aiuto="${a.id}" data-input="1">Invia</button></div>`;
  }
  return `<div class="banner red aiuto"><div class="aiuto-tit">☎ ${esc(a.per)} è al telefono col Chiamante</div><p>${a.testo ? esc(a.testo) : ''}</p>${corpo}</div>`;
}

function bindAiuto() {
  $('#banners').querySelectorAll('[data-aiuto]').forEach((b) => {
    b.onclick = () => {
      let val = b.dataset.val;
      if (b.dataset.input) { const inp = $('#in-aiuto'); val = inp.value; if (!val.trim()) return; inp.value = ''; }
      app.send({ t: 'callHelp', id: b.dataset.aiuto, value: val });
    };
  });
}

const COLORI_CSS = { rosso: '#d42020', blu: '#2f6fe0', giallo: '#f2c91c', bianco: '#f2f2f2', nero: '#151515', verde: '#22b35a', viola: '#9b4dff' };

function renderPezzi({ pezzi, ordine, alive, nascosti }) {
  let html = '';
  if (ordine) {
    html += `<div class="card" style="border-left-color:#fff"><div class="kind">Solo tu lo sai</div>
      <div class="tit">L'ordine dei frammenti nel codice d'uscita</div><div class="ordine">${ordine.map(esc).join(' ')}</div></div>`;
  }
  if (nascosti) html += `<p class="empty">${pezzi.length || ordine ? 'Altri indizi' : 'I tuoi indizi'} sono nascosti nella stanza: premi <b>🔦 Esplora la stanza</b> per cercarli.</p>`;
  else if (!pezzi.length && !ordine) html += '<p class="empty">Non hai indizi: ascolta, ragiona e aiuta gli altri.</p>';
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
    if (pz.tipo === 'interruttori' && pz.ruolo === 'indizio') {
      body = `<div class="switches">${d.lettere.map((l) => `<button class="sw" data-sw="${esc(l)}" data-p="${pz.p}" ${pz.risolto || !alive ? 'disabled' : ''}><span class="lev"></span>${esc(l)}</button>`).join('')}</div>
        ${!pz.risolto && alive ? `<button class="btn" data-conferma="${pz.p}">Conferma gli interruttori</button>` : ''}`;
    }
    if (pz.tipo === 'interruttori' && pz.ruolo === 'chiave') body = `<p class="task-big" style="font-size:18px">${esc(d.regola)}</p>`;
    if (pz.tipo === 'colori' && pz.ruolo === 'indizio') {
      body = `<div class="lamps">${d.lampade.map((c, i) => `<div class="lamp"><span style="background:${COLORI_CSS[c] || '#555'}"></span><small>${i + 1}ª · ${esc(c)}</small></div>`).join('')}</div>`;
    }
    if (pz.tipo === 'colori' && pz.ruolo === 'chiave') {
      body = `<table class="grid4 small-t"><tr><th></th>${d.tabella[0].map(([c]) => `<th>${esc(c)}</th>`).join('')}</tr>
        ${d.tabella.map((r, i) => `<tr><th>${i + 1}ª</th>${r.map(([, n]) => `<td>${esc(n)}</td>`).join('')}</tr>`).join('')}</table>`;
    }
    if (pz.tipo === 'lettere' && pz.ruolo === 'indizio') {
      body = `<table class="grid4 letters"><tr><th></th>${[1, 2, 3, 4, 5].map((c) => `<th>${c}</th>`).join('')}</tr>
        ${d.griglia.map((r, i) => `<tr><th>${'ABCDE'[i]}</th>${r.map((w) => `<td>${esc(w)}</td>`).join('')}</tr>`).join('')}</table>`;
    }
    if (pz.tipo === 'lettere' && pz.ruolo === 'chiave') body = `<div class="cipher">${d.coordinate.map(esc).join('  ')}</div><p class="task-msg">Lettera = riga, numero = colonna.</p>`;
    if (pz.tipo === 'anagramma' && pz.ruolo === 'indizio') body = `<div class="cipher">${d.lettere.map(esc).join(' ')}</div>`;
    if (pz.tipo === 'anagramma' && pz.ruolo === 'chiave') body = `<p class="task-big" style="font-size:18px">${esc(d.testo)}</p>`;
    if (pz.tipo === 'bilancia' && pz.ruolo === 'indizio') {
      body = `<div class="equazioni">${d.equazioni.map((e) => `<div>${esc(e)}</div>`).join('')}</div><p class="task-msg">Quanto vale <b>${esc(d.cerca)}</b>?</p>`;
    }
    if (pz.tipo === 'bilancia' && pz.ruolo === 'chiave') body = `<div class="task-big">${esc(d.testo)}</div>`;
    if (pz.tipo === 'orologi' && pz.ruolo === 'indizio') body = `<div class="lamps">${d.orari.map((o) => `<div class="clock">🕰<b>${esc(o)}</b></div>`).join('')}</div>`;
    if (pz.tipo === 'orologi' && pz.ruolo === 'chiave') body = `<p class="task-big" style="font-size:18px">${esc(d.regola)}</p>`;
    if (pz.ruolo === 'input') {
      const num = d.formato === 'cifre' || d.formato === 'numero';
      body = `${!pz.risolto && alive ? `<div class="answer"><input data-in="${pz.p}" ${num ? 'inputmode="numeric" maxlength="3"' : 'maxlength="14" autocapitalize="characters"'} autocomplete="off" placeholder="${num ? '···' : 'PAROLA'}">
        <button class="btn primary" data-invia="${pz.p}">Prova</button></div>` : ''}`;
    }
    const spiega = (SPIEGA[pz.tipo] || {})[pz.ruolo];
    html += `<div class="card ${pz.risolto ? 'risolto' : ''}"><div class="kind">${kind} ${pz.risolto ? '· risolto ✓' : ''}</div>
      <div class="tit">${esc(pz.titolo)}</div>${spiega && !pz.risolto ? `<p class="spiega">👉 ${spiega}</p>` : ''}${body}
      ${!pz.risolto && (pz.ruolo === 'input' || pz.rispondi) ? '<p class="hint">Risposta sbagliata: −30 secondi a tutti.</p>' : ''}</div>`;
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
  root.querySelectorAll('[data-sw]').forEach((b) => { b.onclick = () => b.classList.toggle('on'); });
  root.querySelectorAll('[data-conferma]').forEach((b) => {
    b.onclick = () => {
      const accese = [...root.querySelectorAll(`[data-sw][data-p="${b.dataset.conferma}"].on`)].map((x) => x.dataset.sw).sort().join('');
      app.send({ t: 'answer', p: +b.dataset.conferma, value: accese || '-' });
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

// ---------------- Stanza 3D ----------------
let stanzaMod = null;
async function caricaStanza() {
  if (!stanzaMod) stanzaMod = await import('./stanza.js');
  return stanzaMod;
}
function webglOk() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (_) { return false; }
}

async function apriEsplora() {
  const v = app.view;
  if (!v || !v.stanza || app.esplora) return;
  if (!webglOk()) { toast('Questo telefono non riesce a mostrare la stanza 3D.'); return; }
  overlay('esplora', true);
  $('#esplora-info').textContent = 'Caricamento…';
  let mod;
  try { mod = await caricaStanza(); } catch (_) { overlay('esplora', false); toast('Non riesco a caricare la stanza 3D.'); return; }
  if (!$('#esplora').classList.contains('show')) return;
  aggiornaInfoEsplora();
  app.esplora = mod.apriStanza({
    contenitore: $('#stanza-3d'),
    storia: v.storia,
    modo: 'esplora',
    aperti: v.stanza.aperti,
    onTocca: (spot) => {
      if (spot === 'porta') { toast('La porta è chiusa. Serve il codice d\'uscita.'); A.sfx('errore'); return; }
      const cur = app.view && app.view.stanza;
      if (!cur) return;
      if (cur.aperti.includes(spot)) { toast(`Hai già guardato ${mod.NASCONDIGLI[spot]}.`); return; }
      const prima = cur.daTrovare;
      A.sfx('tick');
      app.send({ t: 'cerca', spot });
      setTimeout(() => {
        const ora = app.view && app.view.stanza;
        if (ora && ora.daTrovare === prima) {
          if (Math.random() < 0.18) { A.sfx('urlo'); toast('…c\'era qualcosa. Ora non c\'è più.'); }
          else toast(`Niente ${mod.NASCONDIGLI[spot]}.`);
        }
      }, 900);
    },
  });
}
function aggiornaInfoEsplora() {
  const st = app.view && app.view.stanza;
  const el = $('#esplora-info');
  if (el && st) el.innerHTML = st.daTrovare ? `Indizi da trovare: <b>${st.daTrovare}</b>` : 'Hai trovato tutto. Torna agli indizi.';
}
function chiudiEsplora() {
  if (app.esplora) { try { app.esplora.chiudi(); } catch (_) { /* ignora */ } app.esplora = null; }
  overlay('esplora', false);
}
$('#btn-esplora-chiudi').addEventListener('click', chiudiEsplora);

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
    overlay('ruolo', false); overlay('intro', false); chiudiEsplora();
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
    const def = CHIAMATE[c.tipo];
    $('#call-title').textContent = def.titolo.replace('{altro}', c.altro || '');
    $('#call-help').innerHTML = `<b>Cosa devi fare</b><ol>${(def.passi || []).map((x) => `<li>${x.replace(/\{altro\}/g, esc(c.altro || '')).replace(/\{nome\}/g, esc(v.me.name))}</li>`).join('')}</ol>`;
    A.parla(testoChiamata(c.tipo, v, c));
    lc.v = c.v;
    avviaCompito(lc, v);
  } else if (c.phase === 'active' && lc.v !== c.v) {
    // il Chiamante ha cambiato la prova dopo un errore (nuovi lampi, nuovo conto, nuovo simbolo)
    lc.v = c.v;
    if (lc.cleanup) { lc.cleanup(); lc.cleanup = null; }
    lc.tick = null;
    avviaCompito(lc, v);
  }
  if (lc.stage === 'active') {
    const err = $('#call-err');
    if (err) err.textContent = c.errori ? `Sbagli: ${c.errori}. Ogni errore vi costa tempo.` : '';
    if (c.tipo === 'appello' && c.appello) {
      const el = $('#appello-lista');
      if (el) el.innerHTML = c.appello.map((q) => `<li class="${q.ok ? 'ok' : ''}">${q.ok ? '✓' : '…'} ${esc(q.nome)}</li>`).join('');
    }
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

// Errore in una prova controllata dal telefono: costa secondi a tutti (lo decide l'host).
function sbaglio(lc, msg) {
  if (lc.done) return;
  if (navigator.vibrate) navigator.vibrate([200, 60, 200]);
  A.sfx('errore');
  app.send({ t: 'callMiss', id: lc.id });
  const box = $('#call-task'); box.classList.remove('shake'); void box.offsetWidth; box.classList.add('shake');
  const e = $('#call-err2'); if (e && msg) e.textContent = msg;
}
const rispostaTesto = (lc, sel = '#call-in') => {
  const inp = $(sel); if (!inp) return;
  const invia = () => { const val = inp.value; if (val.trim()) { app.send({ t: 'callText', id: lc.id, value: val }); inp.value = ''; } };
  $('#call-send').onclick = invia;
  inp.onkeydown = (e) => { if (e.key === 'Enter') invia(); };
};
const campo = (num, max, ph, btn = 'Invia') => `<div class="answer"><input id="call-in" ${num ? 'inputmode="numeric"' : 'autocapitalize="characters"'} maxlength="${max}" autocomplete="off" placeholder="${ph}"><button class="btn primary" id="call-send">${btn}</button></div><p id="call-err" class="err"></p>`;

function avviaCompito(lc, v) {
  const task = $('#call-task');
  const c = lc.data;
  const timers = [];
  const dopo = (fn, ms) => { const t = setTimeout(() => { if (app.call === lc && !lc.done) fn(); }, ms); timers.push(t); return t; };
  lc.cleanup = () => timers.forEach(clearTimeout);

  if (lc.tipo === 'parola') {
    task.innerHTML = `<p class="task-msg">Chiedi a <b>${esc(c.altro)}</b> la parola comparsa sul suo telefono.</p>${campo(false, 14, 'PAROLA')}`;
    rispostaTesto(lc);
  }

  if (lc.tipo === 'riscatto') {
    task.innerHTML = `<p class="task-msg">Ordine dei simboli:</p><div class="ordine big">${(c.ordine || []).map(esc).join(' ')}</div>
      <p class="task-msg">Chiedi le cifre agli altri e scrivile in quest'ordine.</p>${campo(true, 4, '····')}`;
    rispostaTesto(lc);
  }

  if (lc.tipo === 'descrivi') {
    task.innerHTML = `<div class="simbolo-big">${esc(c.simbolo || '?')}</div><p class="task-msg">Descrivilo a <b>${esc(c.altro)}</b> senza mostrarglielo e senza dire il nome di una lettera o di un oggetto preciso.</p><p id="call-err" class="err"></p>`;
  }

  if (lc.tipo === 'appello') {
    task.innerHTML = `<p class="task-msg">Leggi ad alta voce:</p><div class="simbolo-big num">${esc(c.codice || '')}</div><ul id="appello-lista" class="appello"></ul><p id="call-err" class="err"></p>`;
  }

  if (lc.tipo === 'memoria') {
    const mostraNumero = !A.voceDisponibile();
    task.innerHTML = `<div id="mem-area">${mostraNumero ? `<p class="task-big" id="mem-num" style="font-size:48px">${esc(c.numero)}</p>` : '<div class="heart">👂</div><p class="task-msg">Ascolta. Non scriverlo da nessuna parte.</p>'}</div>`;
    if (mostraNumero) dopo(() => { const n = $('#mem-num'); if (n) n.textContent = '·····'; }, 4000);
    lc.tick = () => {
      const answerAt = app.viewAt + (lc.data.answerIn || 0);
      if (lc.asked || performance.now() < answerAt) {
        if (!lc.asked) { const el = $('#mem-area .task-msg'); if (el) el.textContent = `Ti richiederà il numero tra ${Math.ceil((answerAt - performance.now()) / 1000)} secondi…`; }
        return;
      }
      lc.asked = true;
      A.startRing(); setTimeout(() => A.stopRing(), 1500);
      setTimeout(() => A.parla(CHIAMATE.memoria.domanda.replace('{nome}', v.me.name)), 1600);
      $('#mem-area').innerHTML = `<p class="task-big">Qual era il numero?</p>${campo(true, 5, '····', 'Rispondi')}`;
      rispostaTesto(lc);
    };
  }

  if (lc.tipo === 'premi') compitoTieniPremuto(lc, c.tenere, 'Tieni premuto');

  if (lc.tipo === 'giu') {
    task.innerHTML = '<div class="heart" id="giu-ico">📱</div><p class="task-big" id="giu-msg">Gira il telefono a faccia in giù</p><div class="progress"><div id="giu-bar"></div></div><p class="task-msg">Sentirai un suono quando puoi riprenderlo.</p><p id="call-err2" class="err"></p>';
    let sensore = false, giuDa = null;
    const onOr = (e) => {
      if (e.beta === null || e.beta === undefined) return;
      sensore = true;
      const faccia = Math.abs(e.beta) > 140;
      if (faccia && !giuDa) giuDa = performance.now();
      if (!faccia && giuDa) { giuDa = null; sbaglio(lc, 'L\'hai sollevato! −10 secondi. Rigiralo.'); $('#giu-msg').textContent = 'Rigiralo a faccia in giù'; }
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
    dopo(() => { if (!sensore) compitoTieniPremuto(lc, c.tenere, 'Sensore non disponibile: tieni premuto'); }, 1500);
  }

  if (lc.tipo === 'agita') {
    const OBIETTIVO = 30;
    task.innerHTML = '<div class="heart" id="cuore">♥</div><div class="progress"><div id="agita-bar"></div></div><p class="task-msg" id="agita-msg">Scuoti forte il telefono!</p>';
    let colpi = 0, ultimo = 0, sensore = false;
    const colpo = () => {
      if (lc.done) return;
      colpi++;
      const h = $('#cuore'); h.classList.remove('beat'); void h.offsetWidth; h.classList.add('beat');
      A.sfx('battito');
      $('#agita-bar').style.width = Math.min(100, (colpi / OBIETTIVO) * 100) + '%';
      if (colpi >= OBIETTIVO) inviaEsito(lc, true);
    };
    ascolta(lc, 'devicemotion', (e) => {
      const acc = e.accelerationIncludingGravity || e.acceleration;
      if (!acc || acc.x === null) return;
      sensore = true;
      const mag = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);
      if (mag > 19 && performance.now() - ultimo > 140) { ultimo = performance.now(); colpo(); }
    });
    dopo(() => { if (sensore) return; $('#agita-msg').textContent = 'Sensore non disponibile: tocca il cuore velocemente!'; $('#cuore').onclick = colpo; }, 1500);
  }

  if (lc.tipo === 'sequenza') {
    const seq = c.seq || [];
    task.innerHTML = `<p class="task-big" id="seq-msg">Guarda…</p><div class="pads">${[0, 1, 2, 3].map((i) => `<button class="pad p${i}" data-pad="${i}" disabled></button>`).join('')}</div><p id="call-err2" class="err"></p>`;
    const pads = [...task.querySelectorAll('[data-pad]')];
    let pos = 0;
    const accendi = (i, ms = 420) => { pads[i].classList.add('on'); A.sfx('tick'); setTimeout(() => pads[i].classList.remove('on'), ms); };
    const mostra = () => {
      pos = 0; pads.forEach((x) => { x.disabled = true; });
      $('#seq-msg').textContent = 'Guarda la sequenza…';
      seq.forEach((i, k) => dopo(() => accendi(i), 700 + k * 650));
      dopo(() => { $('#seq-msg').textContent = 'Ora ripetila'; pads.forEach((x) => { x.disabled = false; }); }, 700 + seq.length * 650);
    };
    pads.forEach((pd) => {
      pd.onclick = () => {
        const i = +pd.dataset.pad;
        accendi(i, 200);
        if (i === seq[pos]) { pos++; if (pos >= seq.length) inviaEsito(lc, true); }
        else { sbaglio(lc, 'Sbagliato! −15 secondi. Guarda di nuovo.'); mostra(); }
      };
    });
    mostra();
  }

  if (lc.tipo === 'lampi') {
    const lampi = c.lampi || '';
    task.innerHTML = `<div id="flash" class="flash"></div><p class="task-big" id="lampi-msg">Conta solo i lampi rossi…</p><div id="lampi-in"></div>`;
    const fl = $('#flash');
    let t = 1200;
    lampi.split('').forEach((col) => {
      dopo(() => { fl.className = 'flash ' + (col === 'r' ? 'rosso' : 'bianco'); A.sfx('tick'); setTimeout(() => { fl.className = 'flash'; }, 260); }, t);
      t += 450 + Math.random() * 500;
    });
    dopo(() => {
      $('#lampi-msg').textContent = 'Quanti lampi rossi hai visto?';
      $('#lampi-in').innerHTML = campo(true, 2, '?');
      rispostaTesto(lc);
    }, t + 400);
  }

  if (lc.tipo === 'simbolo') {
    const serve = c.colpi || 4;
    task.innerHTML = `<p class="task-msg">Il simbolo del Chiamante: <b class="sym-target">${esc(c.bersaglio)}</b></p>
      <div id="sym-show" class="simbolo-big">·</div><div class="progress"><div id="sym-bar"></div></div>
      <button class="btn primary big" id="sym-ora">ORA</button><p id="call-err2" class="err"></p>`;
    let presi = 0, attuale = null, giaPreso = false;
    const giro = () => {
      const bersaglio = Math.random() < 0.35;
      attuale = bersaglio ? c.bersaglio : c.altri[Math.floor(Math.random() * c.altri.length)];
      giaPreso = false;
      $('#sym-show').textContent = attuale;
      dopo(giro, 750 + Math.random() * 350);
    };
    $('#sym-ora').onclick = () => {
      if (lc.done || attuale === null) return;
      if (attuale === c.bersaglio && !giaPreso) {
        giaPreso = true; presi++; A.sfx('ok');
        $('#sym-bar').style.width = (presi / serve) * 100 + '%';
        if (presi >= serve) inviaEsito(lc, true);
      } else if (attuale !== c.bersaglio) sbaglio(lc, 'Simbolo sbagliato! −10 secondi.');
    };
    dopo(giro, 900);
  }

  if (lc.tipo === 'conto') {
    task.innerHTML = `<div class="conto">${(c.passi || []).map((p, i) => `<div>${i ? '→ ' : ''}${esc(p)}</div>`).join('')}</div>
      <p class="task-msg">Fai le operazioni in ordine, una dopo l'altra.</p>${campo(true, 4, '?')}`;
    rispostaTesto(lc);
  }

  if (lc.tipo === 'ordine') {
    const nums = Array.from({ length: 12 }, (_, i) => i + 1).sort(() => Math.random() - 0.5);
    task.innerHTML = `<p class="task-msg">Prossimo: <b id="ord-next">1</b></p><div class="numgrid">${nums.map((n) => `<button class="nb" data-n="${n}">${n}</button>`).join('')}</div><p id="call-err2" class="err"></p>`;
    let prossimo = 1;
    task.querySelectorAll('[data-n]').forEach((b) => {
      b.onclick = () => {
        if (lc.done) return;
        if (+b.dataset.n === prossimo) {
          b.classList.add('ok'); b.disabled = true; prossimo++; A.sfx('tick');
          $('#ord-next').textContent = prossimo;
          if (prossimo > 12) inviaEsito(lc, true);
        } else sbaglio(lc, `No! Prima il ${prossimo}. −5 secondi.`);
      };
    });
  }

  if (lc.tipo === 'intruso') {
    const coppie = c.coppie || [];
    let round = 0;
    const disegna = () => {
      const [uguale, diverso] = coppie[round];
      const pos = Math.floor(Math.random() * 20);
      task.innerHTML = `<p class="task-msg">Round <b>${round + 1}</b> di ${coppie.length}: tocca quello diverso</p>
        <div class="symgrid">${Array.from({ length: 20 }, (_, i) => `<button class="sb" data-i="${i}">${esc(i === pos ? diverso : uguale)}</button>`).join('')}</div><p id="call-err2" class="err"></p>`;
      task.querySelectorAll('[data-i]').forEach((b) => {
        b.onclick = () => {
          if (lc.done) return;
          if (+b.dataset.i === pos) { A.sfx('ok'); round++; if (round >= coppie.length) inviaEsito(lc, true); else disegna(); }
          else sbaglio(lc, 'Non è quello! −10 secondi.');
        };
      });
    };
    if (coppie.length) disegna();
  }

  if (lc.tipo === 'torcia') {
    task.innerHTML = '<div id="torcia-box" class="torcia-box"><p class="task-msg">Accendo la torcia…</p></div><p id="call-err2" class="err"></p>';
    const fallback2D = () => {
      // senza 3D: dodici riquadri al buio, la bambola è sotto uno di questi
      const pos = Math.floor(Math.random() * 12);
      $('#torcia-box').innerHTML = `<p class="task-msg">Tocca i riquadri per illuminarli. Trova la bambola.</p><div class="numgrid">${Array.from({ length: 12 }, (_, i) => `<button class="nb buio" data-t="${i}">?</button>`).join('')}</div>`;
      task.querySelectorAll('[data-t]').forEach((b) => { b.onclick = () => { if (lc.done) return; if (+b.dataset.t === pos) { b.textContent = '🪆'; inviaEsito(lc, true); } else { b.textContent = '·'; b.disabled = true; sbaglio(lc, 'Vuoto! −10 secondi.'); } }; });
    };
    if (!webglOk()) fallback2D();
    else {
      caricaStanza().then((mod) => {
        if (app.call !== lc || lc.done) return;
        const box = $('#torcia-box'); box.innerHTML = '';
        const st = mod.apriStanza({
          contenitore: box, storia: (app.view && app.view.storia) || 'ospedale', modo: 'torcia',
          onBersaglio: () => { A.sfx('urlo'); inviaEsito(lc, true); },
          onTocca: () => sbaglio(lc, 'Non è lì! −10 secondi.'),
        });
        lc.stanza = st;
        const vecchio = lc.cleanup;
        lc.cleanup = () => { vecchio(); st.chiudi(); };
      }).catch(fallback2D);
    }
  }

  if (lc.tipo === 'stop') {
    const serve = c.colpi || 3;
    task.innerHTML = `<div class="meter"><div class="zona" id="zona"></div><div class="ago" id="ago"></div></div>
      <div class="progress"><div id="stop-bar"></div></div><button class="btn primary big" id="stop-btn">STOP</button><p id="call-err2" class="err"></p>`;
    let presi = 0, x = 0, dir = 1, vel = 0.6, zonaDa = 0, larga = 16;
    const nuovaZona = () => { zonaDa = 10 + Math.random() * (80 - larga); const z = $('#zona'); z.style.left = zonaDa + '%'; z.style.width = larga + '%'; };
    nuovaZona();
    let raf = 0, ultimo = performance.now();
    const muovi = (ora) => {
      if (app.call !== lc || lc.done) return;
      const dt = Math.min(50, ora - ultimo); ultimo = ora;
      x += dir * vel * dt / 10;
      if (x >= 100) { x = 100; dir = -1; } else if (x <= 0) { x = 0; dir = 1; }
      $('#ago').style.left = x + '%';
      raf = requestAnimationFrame(muovi);
    };
    raf = requestAnimationFrame(muovi);
    const vecchio = lc.cleanup;
    lc.cleanup = () => { vecchio(); cancelAnimationFrame(raf); };
    $('#stop-btn').onclick = () => {
      if (lc.done) return;
      if (x >= zonaDa && x <= zonaDa + larga) {
        presi++; A.sfx('ok'); $('#stop-bar').style.width = (presi / serve) * 100 + '%';
        if (presi >= serve) inviaEsito(lc, true); else { vel += 0.2; larga = Math.max(11, larga - 2); nuovaZona(); }
      } else sbaglio(lc, 'Fuori dalla zona! −10 secondi.');
    };
  }
}

function compitoTieniPremuto(lc, secondi, etichetta) {
  const task = $('#call-task');
  task.innerHTML = `<div class="hold" id="hold">${esc(etichetta)}</div><div class="progress"><div id="hold-bar"></div></div><p class="task-msg" id="hold-msg">Se lo stacchi prima del tempo perdete 15 secondi e ricominci.</p><p id="call-err2" class="err"></p>`;
  const el = $('#hold');
  let da = null;
  const giu = (e) => { e.preventDefault(); if (lc.done) return; try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignora */ } da = performance.now(); el.classList.add('on'); el.textContent = 'Non staccare…'; };
  const su = () => {
    if (da === null || lc.done) return;
    const fatto = (performance.now() - da) / 1000;
    da = null; el.classList.remove('on');
    if (fatto < secondi) {
      $('#hold-bar').style.width = '0%';
      el.textContent = 'Rimetti il dito';
      sbaglio(lc, 'Hai staccato! −15 secondi. Ricomincia.');
    }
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
