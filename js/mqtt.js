// Dead Line — client MQTT minimo (versione 3.1.1, solo QoS 0) su WebSocket.
// Serve come "ponte" quando i telefoni non riescono a collegarsi direttamente
// (reti diverse, 4G/5G, Wi-Fi ospiti): i messaggi passano da un server MQTT pubblico.

const enc = new TextEncoder();
const dec = new TextDecoder();

function lunghezza(n) {
  const out = [];
  do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; out.push(b); } while (n > 0);
  return out;
}
function stringa(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function pacchetto(tipo, corpo) { return new Uint8Array([tipo, ...lunghezza(corpo.length), ...corpo]); }

export class MqttLite {
  // opts: { url, clientId, keepalive (s), onMessage(topic, testo), onClose() }
  constructor(opts) {
    this.o = opts;
    this.ws = null;
    this.buf = new Uint8Array(0);
    this.pid = 1;
    this.aperto = false;
    this.ping = null;
  }

  connect(timeoutMs = 7000) {
    return new Promise((resolve, reject) => {
      let fatto = false;
      const fine = (err) => { if (fatto) return; fatto = true; clearTimeout(t); if (err) { this.close(); reject(err); } else resolve(this); };
      const t = setTimeout(() => fine(new Error('timeout broker')), timeoutMs);
      let ws;
      try { ws = new WebSocket(this.o.url, ['mqtt']); } catch (e) { fine(e); return; }
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      ws.onopen = () => {
        const ka = this.o.keepalive || 30;
        const corpo = [...stringa('MQTT'), 4, 0x02, ka >> 8, ka & 255, ...stringa(this.o.clientId)];
        ws.send(pacchetto(0x10, corpo));
      };
      ws.onmessage = (e) => this.ricevi(new Uint8Array(e.data), fine);
      ws.onerror = () => fine(new Error('errore broker'));
      ws.onclose = () => {
        const eraAperto = this.aperto;
        this.aperto = false;
        clearInterval(this.ping);
        fine(new Error('broker chiuso'));
        if (eraAperto && this.o.onClose) this.o.onClose();
      };
    });
  }

  ricevi(dati, fine) {
    const b = new Uint8Array(this.buf.length + dati.length);
    b.set(this.buf); b.set(dati, this.buf.length);
    this.buf = b;
    for (;;) {
      if (this.buf.length < 2) return;
      let mult = 1, len = 0, i = 1, byte;
      do {
        if (i >= this.buf.length) return; // lunghezza incompleta
        byte = this.buf[i++]; len += (byte & 127) * mult; mult *= 128;
      } while (byte & 128);
      if (this.buf.length < i + len) return; // pacchetto incompleto
      const tipo = this.buf[0] >> 4;
      const corpo = this.buf.subarray(i, i + len);
      this.buf = this.buf.slice(i + len);
      if (tipo === 2) { // CONNACK
        if (corpo[1] === 0) {
          this.aperto = true;
          const ka = (this.o.keepalive || 30) * 1000;
          this.ping = setInterval(() => this.invia(new Uint8Array([0xC0, 0])), ka * 0.6);
          fine && fine();
        } else fine && fine(new Error('connessione rifiutata dal broker'));
      } else if (tipo === 3) { // PUBLISH (QoS 0)
        const tl = (corpo[0] << 8) | corpo[1];
        const topic = dec.decode(corpo.subarray(2, 2 + tl));
        const testo = dec.decode(corpo.subarray(2 + tl));
        try { this.o.onMessage && this.o.onMessage(topic, testo); } catch (e) { console.warn(e); }
      }
      // SUBACK (9) e PINGRESP (13) non richiedono azioni
    }
  }

  invia(bytes) { if (this.ws && this.ws.readyState === 1) this.ws.send(bytes); }

  subscribe(topic) {
    const id = this.pid++ & 0xffff || 1;
    this.invia(pacchetto(0x82, [id >> 8, id & 255, ...stringa(topic), 0]));
  }

  publish(topic, testo) {
    if (!this.aperto) return false;
    this.invia(pacchetto(0x30, [...stringa(topic), ...enc.encode(testo)]));
    return true;
  }

  close() {
    this.aperto = false;
    clearInterval(this.ping);
    if (this.ws) {
      const ws = this.ws; this.ws = null;
      ws.onclose = null; ws.onmessage = null; ws.onerror = null;
      try { if (ws.readyState === 1) ws.send(new Uint8Array([0xE0, 0])); ws.close(); } catch (_) { /* ignora */ }
    }
  }
}
