# Dead Line

Horror cooperativo per 3–8 giocatori. Ognuno usa il proprio telefono: uno crea la partita e gli altri entrano con un codice di 4 lettere.
È una web app installabile (PWA), quindi funziona su iPhone e Android senza passare dagli store.

## Pubblicarlo gratis su GitHub Pages

1. Crea un repository pubblico su GitHub (es. `dead-line`).
2. Carica **tutto il contenuto** di questa cartella nella radice del repository.
3. Vai su *Settings → Pages*. In *Source* scegli *Deploy from a branch*, poi il ramo `main` e la cartella `/ (root)`, e salva.
4. Dopo un minuto il gioco sarà online su `https://TUONOME.github.io/dead-line/`.

Per installarlo sul telefono:
- **iPhone**: apri il link in Safari → Condividi → «Aggiungi alla schermata Home».
- **Android**: apri il link in Chrome → menu ⋮ → «Installa app».

Quando pubblichi delle modifiche, cambia `VERSIONE` in `sw.js` (es. `lm-v2`), così i telefoni scaricano i file nuovi.

## Provarlo da solo sul computer

Avvia un server locale nella cartella (es. `python3 -m http.server`) e apri `http://localhost:8000/?locale=1`
in più schede dello stesso browser: ogni scheda è un giocatore. In questa modalità la rete non serve.

## Come funziona la rete

- Il telefono di chi crea la partita fa da "server": deve restare acceso con l'app aperta. Se si chiude, la partita finisce.
- I telefoni si collegano direttamente tra loro (WebRTC, libreria PeerJS). Per "trovarsi" usano il server pubblico gratuito di PeerJS.
- Funziona meglio con tutti sulla stessa Wi-Fi. Se qualcuno in 4G/5G non riesce a collegarsi, aggiungi un server TURN in `js/config.js` (ci sono piani gratuiti, es. Metered).

## Personalizzare

- **Storie, parole, simboli, testi del Chiamante, difficoltà e penalità**: `js/data.js`.
- **Suoni**: quelli che ci sono adesso sono generati dal codice e fanno da segnaposto. Per usare i tuoi file metti nella cartella `audio/`:
  - `squillo.mp3`: suoneria
  - `urlo.mp3`: lo spavento
  - `ambiente.mp3`: sottofondo in loop

  Il gioco li usa da solo, se li trova.
- **Voce del Chiamante**: è la sintesi vocale italiana del telefono, resa più grave. La qualità cambia da telefono a telefono.

## File

| File | Cosa fa |
|---|---|
| `index.html`, `style.css` | Schermate e grafica |
| `js/app.js` | Interfaccia, chiamate, sensori |
| `js/host.js` | Motore di gioco (gira sul telefono dell'host) |
| `js/data.js` | Storie, enigmi, testi, regole numeriche |
| `js/net.js`, `js/config.js` | Rete e configurazione |
| `js/audio.js` | Suoneria, voce, effetti |
| `sw.js`, `manifest.webmanifest`, `icons/` | Installazione come app |
| `lib/` | PeerJS e generatore di QR code (licenza MIT) |
