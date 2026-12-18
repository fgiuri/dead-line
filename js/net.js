// Dead Line — rete. Tre modi per far parlare i telefoni:
//  - diretto (PeerJS / WebRTC): il telefono dell'host fa da "server", gli altri si collegano col codice.
//    È il più veloce, ma tra reti diverse (4G/5G, Wi-Fi diverse) spesso non riesce a collegarsi.
//  - ponte (MQTT su un server pubblico): i messaggi passano da un server su Internet. Funziona su
//    qualsiasi rete. Si usa da solo quando il collegamento diretto non parte entro pochi secondi.
//  - locale (?locale=1): BroadcastChannel tra schede dello stesso browser, per provare il gioco da soli.

import { CONFIG } from './config.js';
import { MqttLite } from './mqtt.js';

const LOCALE = new URLSearchParams(location.search).has('locale');
export const isLocale = () => LOCALE;

const peerId = (code) => `${CONFIG.prefissoStanza}-${code.toLowerCase()}`;
const topicBase = (code) => `${CONFIG.prefissoStanza}/${code.toUpperCase()}`;
const rid = () => Math.random().toString(36).slice(2, 10);
const brokers = () => (CONFIG.ponte && CONFIG.ponte.attivo !== false ? CONFIG.ponte.broker || [] : []);
const soloPonte = () => !!(CONFIG.ponte && CONFIG.ponte.solo);

// ---------- Libreria PeerJS e server ICE ----------
let peerLib = null;
async function loadPeer() {
  if (peerLib) return peerLib;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = CONFIG.peerjsUrl;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Impossibile caricare la libreria di rete.'));
    document.head.appendChild(s);
  });
  peerLib = window.Peer;
  return peerLib;
}

let iceCache = null;
async function iceServers() {
  if (iceCache) return iceCache;
  let lista = (CONFIG.iceServers || []).slice();
  const m = CONFIG.metered || {};
  if (m.app && m.apiKey) {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 5000);
      const r = await fetch(`https://${m.app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(m.apiKey)}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (r.ok) { const turn = await r.json(); if (Array.isArray(turn)) lista = lista.concat(turn); }
    } catch (_) { /* senza TURN c'è comunque il ponte */ }
  }
  iceCache = lista;
  return lista;
}
async function peerOptions() {
  const o = { debug: 0, ...(CONFIG.server || {}) };
  const ice = await iceServers();
  if (ice.length) o.config = { iceServers: ice };
  return o;
}

// =====================================================================
// HOST
// handlers: { onMessage(clientId, msg), onDisconnect(clientId), onStatus(ok) }
// =====================================================================
export async function openHost(code, handlers) {
  if (LOCALE) {
    const ch = new BroadcastChannel('lm-' + code);
    ch.onmessage = (e) => { const d = e.data; if (d && d.to === 'host') handlers.onMessage(d.from, d.msg); };
    return { send: (cid, msg) => ch.postMessage({ to: cid, msg }), close: () => ch.close() };
  }

  let chiuso = false;
  const rotte = new Map();   // clientId -> { via: 'p2p'|'ponte', send(msg) }
  const visto = new Map();   // clientId -> ultimo messaggio ricevuto dal ponte
  const stato = { p2p: false, ponte: false };
  const avvisa = () => { try { handlers.onStatus && handlers.onStatus(stato.p2p || stato.ponte); } catch (_) { /* ignora */ } };

  // Messaggio in arrivo da un telefono, da qualsiasi canale.
  function arrivo(cid, msg, rotta) {
    if (!cid || !msg || chiuso) return;
    if (msg.t === 'hello') { rotte.set(cid, rotta); rotta.send({ t: 'welcome' }); return; }
    if (msg.t === 'ping') return;
    if (!rotte.get(cid)) rotte.set(cid, rotta);
    handlers.onMessage(cid, msg);
  }
  function caduto(cid, rotta) {
    if (rotte.get(cid) !== rotta) return; // si è già ricollegato da un'altra parte
    rotte.delete(cid);
    handlers.onDisconnect(cid);
  }

  // ----- Collegamento diretto (PeerJS) -----
  let peer = null, timerP = null, tentP = 0;
  const creaPeer = (Peer, opts) => new Promise((resolve, reject) => {
    const p = new Peer(peerId(code), opts);
    let aperto = false;
    p.on('open', () => { aperto = true; peer = p; tentP = 0; stato.p2p = true; avvisa(); resolve(p); });
    p.on('error', (err) => {
      if (!aperto) { try { p.destroy(); } catch (_) { /* ignora */ } reject(err); return; }
      if (p !== peer) return;
      if (err && ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'unavailable-id'].includes(err.type)) ripristinaPeer(Peer, opts);
    });
    p.on('disconnected', () => { if (!chiuso && p === peer) ripristinaPeer(Peer, opts); });
    p.on('close', () => { if (!chiuso && p === peer) ripristinaPeer(Peer, opts); });
    p.on('connection', (conn) => {
      let cid = null;
      const rotta = { via: 'p2p', send: (m) => { if (conn.open) conn.send(m); } };
      conn.on('data', (msg) => {
        if (msg && msg.t === 'hello') cid = String(msg.cid || '').slice(0, 40);
        if (cid) arrivo(cid, msg, rotta);
      });
      conn.on('close', () => { if (cid) caduto(cid, rotta); });
    });
  });
  const ripristinaPeer = (Peer, opts) => {
    if (chiuso || timerP) return;
    stato.p2p = false; avvisa();
    timerP = setTimeout(async () => {
      timerP = null;
      if (chiuso) return;
      tentP++;
      if (peer && !peer.destroyed && peer.disconnected && tentP <= 3) {
        try { peer.reconnect(); } catch (_) { /* ignora */ }
        await new Promise((r) => setTimeout(r, 2500));
        if (peer && !peer.disconnected && !peer.destroyed) { tentP = 0; stato.p2p = true; avvisa(); return; }
        ripristinaPeer(Peer, opts); return;
      }
      if (peer && !peer.destroyed && !peer.disconnected) { tentP = 0; stato.p2p = true; avvisa(); return; }
      const vecchio = peer; peer = null;
      try { if (vecchio) vecchio.destroy(); } catch (_) { /* ignora */ }
      try { await creaPeer(Peer, opts); } catch (_) { ripristinaPeer(Peer, opts); }
    }, Math.min(1000 * (tentP + 1), 15000));
  };

  // ----- Ponte (MQTT) -----
  const ponti = [];
  const rottePonte = new Map(); // cid -> rotta, legata al server da cui scrive
  function rottaPonte(cid, stanza) {
    let r = rottePonte.get(cid);
    if (!r || r.stanza !== stanza) {
      const topic = topicBase(code) + '/c/' + cid;
      r = { via: 'ponte', stanza, send: (m) => { if (stanza.mq) stanza.mq.publish(topic, JSON.stringify({ m })); } };
      rottePonte.set(cid, r);
    }
    return r;
  }
  function aggiornaPonte() { stato.ponte = ponti.some((p) => p.mq); avvisa(); }
  function apriPonte(url) {
    const stanza = { url, mq: null, timer: null, tent: 0 };
    const connetti = async () => {
      if (chiuso) return;
      const mq = new MqttLite({
        url, clientId: 'dlh-' + rid(), keepalive: 30,
        onMessage: (topic, testo) => {
          let d; try { d = JSON.parse(testo); } catch (_) { return; }
          if (!d || !d.f || !d.m) return;
          const cid = String(d.f).slice(0, 40);
          visto.set(cid, Date.now());
          arrivo(cid, d.m, rottaPonte(cid, stanza));
        },
        onClose: () => { stanza.mq = null; aggiornaPonte(); riprova(); },
      });
      try {
        await mq.connect();
        if (chiuso) { mq.close(); return; }
        mq.subscribe(topicBase(code) + '/h');
        stanza.mq = mq; stanza.tent = 0;
        aggiornaPonte();
      } catch (_) { riprova(); }
    };
    const riprova = () => {
      if (chiuso || stanza.timer) return;
      stanza.tent++;
      stanza.timer = setTimeout(() => { stanza.timer = null; connetti(); }, Math.min(1500 * stanza.tent, 10000));
    };
    stanza.connetti = connetti;
    ponti.push(stanza);
    return connetti();
  }

  // telefoni collegati col ponte che non si fanno più sentire
  const controllo = setInterval(() => {
    const ora = Date.now();
    rotte.forEach((r, cid) => { if (r.via === 'ponte' && ora - (visto.get(cid) || 0) > 20000) caduto(cid, r); });
  }, 5000);

  // ----- Avvio: basta che funzioni uno dei due canali -----
  const attesaPonte = Promise.allSettled(brokers().map(apriPonte));
  let erroreP = null;
  if (!soloPonte()) {
    try {
      const Peer = await loadPeer();
      await creaPeer(Peer, await peerOptions());
    } catch (err) {
      if (err && err.type === 'unavailable-id') { // codice già usato da un'altra partita: ne serve un altro
        chiuso = true; clearInterval(controllo); ponti.forEach((p) => { clearTimeout(p.timer); if (p.mq) p.mq.close(); });
        throw err;
      }
      erroreP = err;
      // il server PeerJS non risponde: riprovo in sottofondo, intanto c'è il ponte
      loadPeer().then(async (Peer) => ripristinaPeer(Peer, await peerOptions())).catch(() => {});
    }
  }
  if (!stato.p2p) await attesaPonte;
  if (!stato.p2p && !stato.ponte) {
    chiuso = true; clearInterval(controllo); clearTimeout(timerP);
    try { if (peer) peer.destroy(); } catch (_) { /* ignora */ }
    ponti.forEach((p) => { clearTimeout(p.timer); if (p.mq) p.mq.close(); });
    throw erroreP || new Error('nessuna connessione a Internet');
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || chiuso) return;
    ponti.forEach((p) => { if (!p.mq && !p.timer) p.connetti(); });
  });

  return {
    send: (cid, msg) => { const r = rotte.get(cid); if (r) r.send(msg); },
    close: () => {
      chiuso = true;
      clearInterval(controllo); clearTimeout(timerP);
      try { if (peer) peer.destroy(); } catch (_) { /* ignora */ }
      ponti.forEach((p) => { clearTimeout(p.timer); if (p.mq) p.mq.close(); });
    },
  };
}

// =====================================================================
// CLIENT
// handlers: { onMessage(msg), onStatus(stato, testo) } stato: 'connessione' | 'connesso' | 'perso' | 'errore'
// =====================================================================

// Collegamento diretto. "pronto" si risolve quando l'host risponde "welcome".
function canaleDiretto(code, cid, onMsg, onGiu) {
  let peer = null, conn = null, chiuso = false;
  const ch = {
    via: 'p2p',
    send: (m) => { if (conn && conn.open) conn.send(m); },
    close: () => { chiuso = true; try { if (peer) peer.destroy(); } catch (_) { /* ignora */ } },
  };
  ch.pronto = new Promise((resolve, reject) => {
    const no = (motivo) => { if (chiuso) return; ch.close(); reject(motivo); };
    (async () => {
      let Peer, opts;
      try { Peer = await loadPeer(); opts = await peerOptions(); } catch (_) { no('rete'); return; }
      if (chiuso) return;
      let tent = 0, benvenuto = false;
      const t = setTimeout(() => no('timeout'), 10000);
      peer = new Peer(opts);
      const avvia = () => {
        if (chiuso) return;
        conn = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
        conn.on('open', () => conn.send({ t: 'hello', cid }));
        conn.on('data', (msg) => {
          if (msg && msg.t === 'welcome') { if (!benvenuto) { benvenuto = true; clearTimeout(t); resolve(ch); } return; }
          onMsg(ch, msg);
        });
        conn.on('close', () => { if (!chiuso && benvenuto) onGiu(ch); });
      };
      peer.on('error', (err) => {
        const tipo = err && err.type;
        if (benvenuto) return;
        if (tipo === 'peer-unavailable') {
          if (tent++ < 2) { setTimeout(avvia, 2000); return; }
          clearTimeout(t); no('assente');
        } else if (tipo === 'browser-incompatible') { clearTimeout(t); no('browser'); }
        else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(tipo)) { clearTimeout(t); no('rete'); }
      });
      if (peer.open) avvia(); else peer.once('open', avvia);
    })();
  });
  return ch;
}

// Ponte MQTT: prova i server in ordine. "pronto" si risolve quando l'host risponde "welcome".
function canalePonte(code, cid, onMsg, onGiu) {
  let mq = null, chiuso = false, timerHello = null, timerPing = null;
  const base = topicBase(code);
  const ch = {
    via: 'ponte',
    send: (m) => { if (mq) mq.publish(base + '/h', JSON.stringify({ f: cid, m })); },
    close: () => { chiuso = true; clearInterval(timerHello); clearInterval(timerPing); if (mq) mq.close(); mq = null; },
  };
  ch.pronto = new Promise((resolve, reject) => {
    (async () => {
      let benvenuto = false;
      for (const url of brokers()) {
        if (chiuso) return;
        const prova = new MqttLite({
          url, clientId: 'dlc-' + rid(), keepalive: 30,
          onMessage: (topic, testo) => {
            let d; try { d = JSON.parse(testo); } catch (_) { return; }
            if (!d || !d.m) return;
            if (d.m.t === 'welcome') { if (!benvenuto) { benvenuto = true; clearInterval(timerHello); resolve(ch); } return; }
            onMsg(ch, d.m);
          },
          onClose: () => {
            if (chiuso) return;
            mq = null;
            if (benvenuto) onGiu(ch); else { ch.close(); reject('rete'); }
          },
        });
        try { await prova.connect(); } catch (_) { continue; }
        if (chiuso) { prova.close(); return; }
        mq = prova;
        mq.subscribe(base + '/c/' + cid);
        const ciao = () => ch.send({ t: 'hello', cid }); // ripeto il saluto finché l'host non risponde
        setTimeout(ciao, 300);
        timerHello = setInterval(ciao, 1500);
        timerPing = setInterval(() => ch.send({ t: 'ping' }), 5000);
        setTimeout(() => { if (!benvenuto && !chiuso) { ch.close(); reject('assente'); } }, 9000);
        return;
      }
      if (!chiuso) { chiuso = true; reject('rete'); }
    })();
  });
  return ch;
}

const TESTI_ERRORE = {
  assente: 'Non trovo la partita. Controlla il codice e che l\'host abbia l\'app aperta con lo schermo acceso.',
  rete: 'Non riesco a collegarmi. Controlla che il telefono sia connesso a Internet e riprova.',
  browser: 'Questo browser non supporta il gioco. Usa Safari o Chrome aggiornati.',
  timeout: 'Non riesco a collegarmi alla partita. Riprova tra qualche secondo.',
};

export async function openClient(code, cid, handlers) {
  if (LOCALE) {
    const ch = new BroadcastChannel('lm-' + code);
    ch.onmessage = (e) => { const d = e.data; if (d && d.to === cid) handlers.onMessage(d.msg); };
    handlers.onStatus('connesso');
    return { send: (msg) => ch.postMessage({ to: 'host', from: cid, msg }), close: () => ch.close() };
  }

  let attivo = null, chiuso = false, tentativi = 0, ultimo = 0;
  const coda = [];

  const onMsg = (ch, msg) => { if (ch !== attivo) return; ultimo = Date.now(); handlers.onMessage(msg); };
  const onGiu = (ch) => {
    if (ch !== attivo || chiuso) return;
    attivo = null; try { ch.close(); } catch (_) { /* ignora */ }
    handlers.onStatus('perso');
    riprova();
  };

  // Prova il collegamento diretto; se dopo 3 secondi non è partito, prova anche il ponte. Vince il primo.
  const tentativo = () => new Promise((resolve, reject) => {
    handlers.onStatus('connessione');
    let finito = false, ponte = null, diretto = null, timerPonte = null;
    const errori = {};
    const vince = (ch) => {
      if (finito || chiuso) { ch.close(); return; }
      finito = true; clearTimeout(timerPonte);
      [diretto, ponte].forEach((x) => { if (x && x !== ch) x.close(); });
      resolve(ch);
    };
    const finePerdenti = () => {
      const usati = [diretto && 'p2p', ponte && 'ponte'].filter(Boolean);
      if (finito || ponteInArrivo()) return;
      if (!usati.every((v) => errori[v])) return;
      finito = true;
      const tutti = Object.values(errori);
      reject(tutti.includes('assente') ? 'assente' : tutti.includes('rete') ? 'rete' : tutti[0]);
    };
    const ponteInArrivo = () => !ponte && brokers().length && !errori.ponte;
    const perde = (via, motivo) => {
      errori[via] = motivo;
      if (via === 'p2p') avviaPonte();
      finePerdenti();
    };
    const avviaPonte = () => {
      if (ponte || finito || !brokers().length) { finePerdenti(); return; }
      ponte = canalePonte(code, cid, onMsg, onGiu);
      ponte.pronto.then(vince, (m) => perde('ponte', m));
    };
    if (soloPonte()) { avviaPonte(); return; }
    diretto = canaleDiretto(code, cid, onMsg, onGiu);
    diretto.pronto.then(vince, (m) => perde('p2p', m));
    timerPonte = setTimeout(avviaPonte, 3000);
  });

  const usa = (ch) => {
    attivo = ch; tentativi = 0; ultimo = Date.now();
    ch.send({ t: 'hello', cid }); // così l'host risponde da questo canale
    while (coda.length) ch.send(coda.shift());
    handlers.onStatus('connesso');
  };

  const riprova = () => {
    if (chiuso || tentativi > 40) return;
    tentativi++;
    setTimeout(() => { if (!chiuso && !attivo) tentativo().then(usa, () => riprova()); }, Math.min(1000 * tentativi, 5000));
  };

  try {
    usa(await tentativo());
  } catch (motivo) {
    handlers.onStatus('errore', TESTI_ERRORE[motivo] || TESTI_ERRORE.timeout);
    throw new Error(String(motivo));
  }

  // l'host manda un aggiornamento al secondo: se smette, mi ricollego
  const sorveglia = setInterval(() => { if (attivo && Date.now() - ultimo > 12000) onGiu(attivo); }, 3000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !chiuso && attivo && Date.now() - ultimo > 6000) onGiu(attivo);
  });

  return {
    send: (msg) => { if (attivo) attivo.send(msg); else coda.push(msg); },
    close: () => { chiuso = true; clearInterval(sorveglia); if (attivo) attivo.close(); attivo = null; },
    via: () => (attivo ? attivo.via : null),
  };
}
