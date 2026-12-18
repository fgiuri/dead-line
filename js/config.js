// Dead Line — configurazione.
export const CONFIG = {
  // Libreria di rete (WebRTC). Usa il server pubblico gratuito di PeerJS per far "trovare" i telefoni.
  peerjsUrl: 'lib/peerjs.min.js',

  // Prefisso degli ID stanza sul server PeerJS: cambialo se vuoi evitare collisioni con altre copie del gioco.
  prefissoStanza: 'deadline-v1',

  // Server ICE. Con STUN (gratuito) funziona quasi sempre sulla stessa Wi-Fi.
  // Se qualcuno in 4G/5G non riesce a collegarsi, aggiungi un server TURN (ci sono piani gratuiti, es. Metered):
  // { urls: 'turn:TUO-SERVER:443', username: '...', credential: '...' }
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],

  // "Ponte": se i telefoni non riescono a collegarsi direttamente (reti diverse, 4G/5G, Wi-Fi ospiti)
  // i messaggi passano da un server MQTT pubblico e gratuito. Non serve nessun account.
  // Si provano in ordine: se il primo non risponde si usa il secondo.
  ponte: {
    attivo: true,
    broker: [
      'wss://broker.emqx.io:8084/mqtt',
      'wss://broker.hivemq.com:8884/mqtt',
    ],
  },

  // Server TURN gratuito di Metered (Open Relay, 20 GB al mese): facoltativo: rende più veloce il collegamento tra reti diverse
  // (4G/5G, Wi-Fi diverse o Wi-Fi "ospiti"). Crea un account gratis su metered.ca, poi scrivi qui
  // il nome della tua app (quello prima di .metered.live) e la chiave API. Lascia vuoto per non usarlo.
  metered: { app: '', apiKey: '' },

  // File audio opzionali: se li metti nella cartella audio/ vengono usati al posto dei suoni generati.
  audio: {
    squillo: 'audio/squillo.mp3',
    urlo: 'audio/urlo.mp3',
    ambiente: 'audio/ambiente.mp3',
  },
};
