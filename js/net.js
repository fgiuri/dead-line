// Dead Line — rete. Due modalità:
//  - online: PeerJS (WebRTC). Il telefono dell'host fa da "server"; gli altri si collegano col codice.
//  - locale (?locale=1): BroadcastChannel tra schede dello stesso browser, per provare il gioco da soli.

import { CONFIG } from './config.js';

const LOCALE = new URLSearchParams(location.search).has('locale');
export const isLocale = () => LOCALE;

const peerId = (code) => `${CONFIG.prefissoStanza}-${code.toLowerCase()}`;

let peerLib = null;
async function loadPeer() {
  if (peerLib) return peerLib;
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = CONFIG.peerjsUrl;
    s.onload = resolve;
    s.onerror = () => reject(new Error('Impossibile caricare la libreria di rete. Controlla la connessione.'));
    document.head.appendChild(s);
  });
  peerLib = window.Peer;
  return peerLib;
}

// Server ICE: STUN fissi + eventuali TURN di Metered (scaricati una volta sola).
let iceCache = null;
async function iceServers() {
  if (iceCache) return iceCache;
  let lista = (CONFIG.iceServers || []).slice();
  const m = CONFIG.metered || {};
  if (m.app && m.apiKey) {
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 6000);
      const r = await fetch(`https://${m.app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(m.apiKey)}`, { signal: ctrl.signal });
      clearTimeout(t);
      if (r.ok) { const turn = await r.json(); if (Array.isArray(turn)) lista = lista.concat(turn); }
    } catch (_) { /* senza TURN funziona lo stesso sulla stessa Wi-Fi */ }
  }
  iceCache = lista;
  return lista;
}

let opzioni = null;
async function preparaOpzioni() {
  const ice = await iceServers();
  opzioni = { debug: 0, ...(CONFIG.server || {}) };
  if (ice.length) opzioni.config = { iceServers: ice };
}
function peerOptions() { return opzioni || { debug: 0, ...(CONFIG.server || {}) }; }

// ---------- HOST ----------
// handlers: { onMessage(clientId, msg), onDisconnect(clientId) }
export async function openHost(code, handlers) {
  if (LOCALE) {
    const ch = new BroadcastChannel('lm-' + code);
    ch.onmessage = (e) => {
      const d = e.data;
      if (d && d.to === 'host') handlers.onMessage(d.from, d.msg);
    };
    return {
      send: (cid, msg) => ch.postMessage({ to: cid, msg }),
      close: () => ch.close(),
    };
  }

  const Peer = await loadPeer();
  await preparaOpzioni();
  const conns = new Map(); // clientId -> connection
  let peer = null, chiuso = false, timerRiprova = null, tentativi = 0;
  const stato = (ok) => { try { handlers.onStatus && handlers.onStatus(ok); } catch (_) { /* ignora */ } };

  // Il telefono dell'host deve restare registrato sul server PeerJS, altrimenti nessuno lo trova.
  // Quando lo schermo si spegne o si cambia app (es. per condividere il link) la registrazione cade:
  // qui la ripristiniamo, ricreando la stanza con lo stesso codice se serve.
  const crea = () => new Promise((resolve, reject) => {
    const p = new Peer(peerId(code), peerOptions());
    let aperto = false;
    p.on('open', () => { aperto = true; peer = p; tentativi = 0; stato(true); resolve(p); });
    p.on('error', (err) => {
      if (!aperto) { try { p.destroy(); } catch (_) { /* ignora */ } reject(err); return; }
      if (p !== peer) return;
      console.warn('peer error', err);
      if (err && ['network', 'server-error', 'socket-error', 'socket-closed', 'disconnected', 'unavailable-id'].includes(err.type)) ripristina();
    });
    p.on('disconnected', () => { if (!chiuso && p === peer) ripristina(); });
    p.on('close', () => { if (!chiuso && p === peer) ripristina(); });
    p.on('connection', (conn) => accetta(conn));
  });

  const ripristina = () => {
    if (chiuso || timerRiprova) return;
    stato(false);
    const attesa = Math.min(1000 * (tentativi + 1), 8000);
    timerRiprova = setTimeout(async () => {
      timerRiprova = null;
      if (chiuso) return;
      tentativi++;
      // le prime volte provo solo a ricollegarmi (così chi è già dentro resta collegato)
      if (peer && !peer.destroyed && peer.disconnected && tentativi <= 3) {
        // prima prova la via veloce
        try { peer.reconnect(); } catch (_) { /* ignora */ }
        await new Promise((r) => setTimeout(r, 2500));
        if (peer && !peer.disconnected && !peer.destroyed) { tentativi = 0; stato(true); return; }
        ripristina(); return;
      }
      if (peer && !peer.destroyed && !peer.disconnected) { tentativi = 0; stato(true); return; }
      // poi ricrea la stanza da zero con lo stesso codice
      const vecchio = peer; peer = null;
      try { if (vecchio) vecchio.destroy(); } catch (_) { /* ignora */ }
      try { await crea(); } catch (_) { ripristina(); }
    }, attesa);
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !chiuso && (!peer || peer.disconnected || peer.destroyed)) ripristina();
  });

  await crea(); // il primo errore (es. codice già usato) va al chiamante

  function accetta(conn) {
    let cid = null;
    conn.on('data', (msg) => {
      if (msg && msg.t === 'hello') {
        cid = String(msg.cid || '').slice(0, 40);
        const old = conns.get(cid);
        if (old && old !== conn) { try { old.close(); } catch (_) { /* ignora */ } }
        conns.set(cid, conn);
        return;
      }
      if (cid) handlers.onMessage(cid, msg);
    });
    conn.on('close', () => {
      if (cid && conns.get(cid) === conn) { conns.delete(cid); handlers.onDisconnect(cid); }
    });
  }

  return {
    send: (cid, msg) => { const c = conns.get(cid); if (c && c.open) c.send(msg); },
    close: () => { chiuso = true; clearTimeout(timerRiprova); try { if (peer) peer.destroy(); } catch (_) { /* ignora */ } },
  };
}

// ---------- CLIENT ----------
// handlers: { onMessage(msg), onStatus(stato) } stato: 'connessione' | 'connesso' | 'perso' | 'errore'
export async function openClient(code, cid, handlers) {
  if (LOCALE) {
    const ch = new BroadcastChannel('lm-' + code);
    ch.onmessage = (e) => { const d = e.data; if (d && d.to === cid) handlers.onMessage(d.msg); };
    handlers.onStatus('connesso');
    return {
      send: (msg) => ch.postMessage({ to: 'host', from: cid, msg }),
      close: () => ch.close(),
    };
  }

  const Peer = await loadPeer();
  await preparaOpzioni();
  let peer = null, conn = null, chiuso = false, tentativi = 0, tentativiInizio = 0;
  const coda = [];
  let timeoutConn = null, giaConnesso = false;

  const connetti = () => new Promise((resolve, reject) => {
    handlers.onStatus('connessione');
    if (!peer || peer.destroyed) {
      peer = new Peer(peerOptions());
      peer.on('error', (err) => {
        const t = err && err.type;
        if (t === 'peer-unavailable') {
          // l'host potrebbe essere solo momentaneamente scollegato (schermo spento): riprovo qualche volta
          if (tentativiInizio++ < 3) { setTimeout(() => { if (!chiuso) avvia(); }, 2500); return; }
          handlers.onStatus('errore', 'Nessuna partita con questo codice. Controlla che l\'host abbia l\'app aperta e lo schermo acceso.');
          reject(err);
        } else if (['network', 'server-error', 'socket-error', 'socket-closed', 'browser-incompatible'].includes(t)) {
          handlers.onStatus('errore', t === 'browser-incompatible' ? 'Questo browser non supporta il gioco. Usa Safari o Chrome aggiornati.' : 'Non riesco a raggiungere il server del gioco. Controlla la connessione e riprova.');
          try { peer.destroy(); } catch (_) { /* ignora */ }
          reject(err);
        }
      });
      peer.on('disconnected', () => { if (!chiuso) { try { peer.reconnect(); } catch (_) { /* ignora */ } } });
    }
    const avvia = () => {
      conn = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
      clearTimeout(timeoutConn);
      timeoutConn = setTimeout(() => {
        if (!giaConnesso) handlers.onStatus('errore', 'Ho trovato la partita ma non riesco a collegarmi al telefono dell\'host. Succede quando siete su reti diverse (4G/5G o Wi-Fi diverse): mettetevi tutti sulla stessa Wi-Fi, oppure va attivato il server TURN.');
        reject(new Error('timeout'));
      }, 15000);
      const timeout = timeoutConn;
      conn.on('open', () => {
        clearTimeout(timeout);
        tentativi = 0; giaConnesso = true;
        conn.send({ t: 'hello', cid });
        while (coda.length) conn.send(coda.shift());
        handlers.onStatus('connesso');
        resolve();
      });
      conn.on('data', (msg) => handlers.onMessage(msg));
      conn.on('close', () => {
        if (chiuso) return;
        handlers.onStatus('perso');
        riprova();
      });
    };
    if (peer.open) avvia(); else peer.once('open', avvia);
  });

  const riprova = () => {
    if (chiuso || tentativi > 20) return;
    tentativi++;
    setTimeout(() => connetti().catch(() => riprova()), Math.min(1000 * tentativi, 5000));
  };

  await connetti();

  return {
    send: (msg) => { if (conn && conn.open) conn.send(msg); else coda.push(msg); },
    close: () => { chiuso = true; try { peer.destroy(); } catch (_) { /* ignora */ } },
  };
}
