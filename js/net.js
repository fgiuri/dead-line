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

function peerOptions() {
  const o = { debug: 0 };
  if (CONFIG.iceServers && CONFIG.iceServers.length) o.config = { iceServers: CONFIG.iceServers };
  return o;
}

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
  const conns = new Map(); // clientId -> connection
  const peer = new Peer(peerId(code), peerOptions());

  await new Promise((resolve, reject) => {
    peer.on('open', resolve);
    peer.on('error', (err) => reject(err));
  });
  peer.on('error', (err) => console.warn('peer error', err));
  peer.on('disconnected', () => { try { peer.reconnect(); } catch (_) { /* ignora */ } });

  peer.on('connection', (conn) => {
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
  });

  return {
    send: (cid, msg) => { const c = conns.get(cid); if (c && c.open) c.send(msg); },
    close: () => { try { peer.destroy(); } catch (_) { /* ignora */ } },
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
  let peer = null, conn = null, chiuso = false, tentativi = 0;
  const coda = [];

  const connetti = () => new Promise((resolve, reject) => {
    handlers.onStatus('connessione');
    if (!peer || peer.destroyed) {
      peer = new Peer(peerOptions());
      peer.on('error', (err) => {
        if (err && err.type === 'peer-unavailable') { handlers.onStatus('errore', 'Nessuna partita con questo codice.'); reject(err); }
      });
    }
    const avvia = () => {
      conn = peer.connect(peerId(code), { reliable: true, serialization: 'json' });
      const timeout = setTimeout(() => reject(new Error('timeout')), 12000);
      conn.on('open', () => {
        clearTimeout(timeout);
        tentativi = 0;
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
