# 📞 Dead Line

**Rispondi. Obbedisci. Se muore uno, morite tutti.**

Dead Line è un gioco horror da fare insieme, da 3 a 8 persone nella stessa stanza. Ognuno usa il proprio telefono. Non si scarica dagli store: si apre da un link e si può aggiungere alla schermata Home come una normale app, sia su iPhone sia su Android.

---

## Di cosa si tratta

Siete chiusi dentro. Per uscire dovete trovare un **codice di 4 cifre** prima che finisca il tempo.

Ogni cifra si ottiene risolvendo un enigma, ma i pezzi dell'enigma sono divisi tra i telefoni: chi vede i simboli non ha la legenda, chi ha la legenda non ha il lucchetto. **Dovete parlarvi.**

Nel frattempo, a caso, il telefono di qualcuno squilla. È **il Chiamante**. Se rispondi, ti dà una prova da fare entro un conto alla rovescia. Se sbagli, perdete secondi. Se il tempo della chiamata finisce, chi è al telefono muore. E se muore uno, perdete tutti.

---

## Come si gioca

1. Una persona apre il gioco e preme **Crea partita**. Sul suo schermo compare un **codice di 4 lettere** (e un link da condividere).
2. Gli altri aprono il gioco, premono **Entra** e scrivono il codice.
3. Chi ha creato la partita sceglie le opzioni e preme **Inizia la partita**.
4. Leggete i vostri indizi. Su ogni carta c'è scritto cosa deve fare chi la possiede (👉).
5. Quando il telefono squilla, premete il tasto verde e seguite le istruzioni scritte sotto il conto alla rovescia.
6. Quando un altro giocatore ha bisogno di voi, in cima al vostro schermo compare un **riquadro rosso** con le istruzioni.
7. Mettete insieme le 4 cifre nell'ordine giusto e aprite la porta.

Dentro il gioco c'è il pulsante **Come si gioca** con tutte le regole.

### La stanza 3D

Se è attiva, all'inizio i vostri indizi sono nascosti. Premete **🔦 Esplora la stanza**, trascinate il dito per guardarvi intorno e toccate cassetti, armadio, specchio, cuscino, scatola, quadro e baule per trovarli.

### Le chiamate

Ci sono 16 prove diverse. Alcune si fanno da soli (tenere il dito premuto, girare il telefono a faccia in giù, scuoterlo, ricordare un numero, ripetere una sequenza di luci…). Altre hanno bisogno di tutto il gruppo, per esempio:

- **Riscatto**: gli altri vedono le cifre, chi è al telefono vede l'ordine.
- **Descrivi**: chi è al telefono descrive un simbolo, un altro deve trovarlo senza vederlo.
- **Appello**: chi è al telefono detta un codice e tutti gli altri devono scriverlo.
- **Parola**: un altro vede una parola e deve dirla a chi è al telefono.
- **Torcia**: si spegne la luce e bisogna trovare la bambola nella stanza al buio.

### Penalità

- Errore durante una chiamata: da 5 a 20 secondi in meno
- Risposta sbagliata a un enigma: 30 secondi in meno
- Codice d'uscita sbagliato: 60 secondi in meno
- Tempo finito: avete perso

### Opzioni (le sceglie chi crea la partita)

- **Storia**: Ospedale San Lazzaro, Motel Bluemoon o Baita del Lago Nero.
- **Difficoltà**: Facile (40 minuti), Normale (30 minuti), Incubo (20 minuti, chiamate più frequenti).
- **Seconda possibilità**: la prima morte viene annullata, ma costa 3 minuti.
- **Stanza 3D**: indizi nascosti da cercare nella stanza.
- **Modalità Complice** (da 5 giocatori): uno di voi lavora in segreto per il Chiamante. Alla fine votate chi è. Premete 🎭 per vedere il vostro ruolo, di nascosto.

### Consigli

- Giocate al buio e col volume alto.
- Il telefono di chi crea la partita fa da "centrale": deve restare acceso con il gioco aperto. Se si chiude, la partita finisce.
- Funziona anche se siete su reti diverse (Wi-Fi e 4G/5G): se il collegamento diretto non riesce, il gioco trova da solo un'altra strada.

---

## Installare il gioco sul telefono

Aprite il link del gioco (per esempio `https://TUONOME.github.io/dead-line/`).

- **iPhone**: aprite il link in **Safari**, premete **Condividi** (il quadrato con la freccia) e poi **Aggiungi alla schermata Home**.
- **Android**: aprite il link in **Chrome**, premete il menu **⋮** e poi **Installa app** (o **Aggiungi a schermata Home**).

Da quel momento il gioco ha la sua icona come una normale app.

---

## Metterlo online la prima volta (GitHub Pages, gratis)

Serve solo un account gratuito su [github.com](https://github.com).

1. Su GitHub premete **New** (nuovo repository). Come nome scrivete `dead-line`, lasciatelo **Public** e premete **Create repository**.
2. Scompattate il file `Dead-Line.zip` sul computer.
3. Nella pagina del repository premete **uploading an existing file** (oppure **Add file → Upload files**).
4. Aprite la cartella scompattata, selezionate **tutto quello che c'è dentro** (file e cartelle) e trascinatelo nella pagina. Attenzione: va caricato il contenuto della cartella, non la cartella stessa.
5. In fondo premete **Commit changes**.
6. Andate su **Settings → Pages**. In **Source** scegliete **Deploy from a branch**, come ramo `main` e cartella `/ (root)`, poi **Save**.
7. Dopo un paio di minuti il gioco è online su `https://TUONOME.github.io/dead-line/` (al posto di TUONOME il vostro nome utente GitHub).

---

## Aggiornare il gioco con una nuova versione

Quando ricevete un nuovo `Dead-Line.zip`:

1. Scompattatelo sul computer.
2. Andate sul vostro repository `dead-line` su GitHub e premete **Add file → Upload files**.
3. Trascinate dentro **tutto il contenuto** della cartella nuova. I file con lo stesso nome vengono sostituiti da soli.
4. Premete **Commit changes**.
5. Aspettate un paio di minuti, poi chiudete e riaprite il gioco sul telefono. Se vedete ancora la versione vecchia, chiudetelo e riapritelo un'altra volta.

> **Importante (solo se modificate i file voi):** il telefono tiene in memoria il gioco per farlo partire più veloce. Per fargli scaricare la versione nuova, nel file `sw.js` c'è una riga con scritto `VERSIONE = 'dl-v6'`: ogni volta che cambiate qualcosa, alzate il numero (`dl-v7`, `dl-v8`…). Le versioni preparate da Claude hanno già il numero giusto.

---

## Provarlo da soli sul computer

Si può provare il gioco aprendo più schede dello stesso browser, una per ogni giocatore, aggiungendo `?locale=1` alla fine del link:

`https://TUONOME.github.io/dead-line/?locale=1`

In questa modalità i giocatori sono tutti sullo stesso computer e la rete non serve.

---

## Personalizzare

- **Suoni**: quelli di adesso sono generati dal gioco. Per usare i vostri, mettete nella cartella `audio` tre file con questi nomi esatti: `squillo.mp3` (suoneria), `urlo.mp3` (spavento), `ambiente.mp3` (sottofondo). Il gioco li usa da solo se li trova.
- **Voce del Chiamante**: è la voce italiana del telefono, resa più grave. Cambia un po' da telefono a telefono.
- **Storie, testi, enigmi e difficoltà**: sono nel file `js/data.js`. Se volete cambiarli, è più semplice chiedere a Claude.

---

## Se qualcosa non va

- **Un amico non riesce a entrare**: controllate che abbia scritto bene il codice e che il telefono di chi ha creato la partita sia acceso con il gioco aperto. Se è in 4G/5G, aspettate qualche secondo: il gioco prova da solo un'altra strada.
- **Non sento la voce o i suoni**: alzate il volume e togliete la modalità silenziosa. Su iPhone controllate l'interruttore laterale.
- **Vedo ancora la versione vecchia**: chiudete del tutto il gioco e riapritelo, anche due volte.

---

*Nota sulla privacy: quando il collegamento diretto non riesce, i messaggi del gioco passano da un server pubblico gratuito. Per una partita tra amici va benissimo, ma non scrivete nel gioco cose private.*

*Il gioco usa le librerie gratuite PeerJS, three.js e un generatore di QR code (licenza MIT, nella cartella `lib`).*
