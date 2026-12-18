// Dead Line — dati di gioco: storie, difficoltà, testi del Chiamante.
// Per aggiungere una storia basta copiare un blocco di SCENARI e cambiarne i testi.

export const SIMBOLI_FRAMMENTI = ['◆', '●', '▲', '■'];

export const COLORI_FILI = ['rosso', 'blu', 'giallo', 'bianco', 'nero'];

export const DIFFICOLTA = {
  facile:  { nome: 'Facile',  minuti: 40, chiamata: [95, 150], durata: 1.4 },
  normale: { nome: 'Normale', minuti: 30, chiamata: [65, 115], durata: 1.0 },
  incubo:  { nome: 'Incubo',  minuti: 20, chiamata: [40, 80],  durata: 0.75 },
};

export const PENALITA = {
  rispostaSbagliata: 30,   // secondi tolti per un enigma sbagliato
  codiceSbagliato: 60,     // secondi tolti per un codice d'uscita sbagliato
  secondaPossibilita: 180, // secondi tolti quando si usa la seconda possibilità
};

export const MIN_GIOCATORI = 2;          // 3+ consigliati
export const MAX_GIOCATORI = 8;
export const MIN_GIOCATORI_COMPLICE = 5;

export const SCENARI = {
  ospedale: {
    nome: 'Ospedale San Lazzaro',
    breve: 'Un reparto chiuso da trent\'anni. Le luci si accendono da sole.',
    intro: 'Benvenuti al San Lazzaro. Le porte sono chiuse. Avete {min} minuti per trovare il codice d\'uscita. Quando il telefono squilla, rispondete. Sempre.',
    accento: '#7fd1c7',
    glifi: ['✚', '☤', '⚕', '✠', '☩', '✜'],
    parole: ['BISTURI', 'CORSIA', 'BARELLA', 'FLEBO', 'SIRINGA', 'CARTELLA', 'GARZA', 'RESPIRO',
      'POLSO', 'SUTURA', 'LETTINO', 'CAMICE', 'PILLOLA', 'OBITORIO', 'MORFINA', 'FEBBRE',
      'SILENZIO', 'CUSTODE', 'REPARTO', 'TERMOMETRO'],
    pezzi: {
      glifi:    { indizio: 'Incisione sulla porta della sala operatoria', chiave: 'Pagina strappata: legenda dei simboli', input: 'Lucchetto dell\'armadietto (3 cifre)' },
      fili:     { indizio: 'Quadro elettrico del reparto', chiave: 'Manuale del manutentore' },
      diario:   { indizio: 'Diario del paziente 14', chiave: 'Coordinate scritte sul polso', input: 'Parola d\'ordine della cartella clinica' },
      cifrario: { indizio: 'Scritta cifrata sullo specchio', chiave: 'Chiave del cifrario (sul retro di una radiografia)', input: 'Parola per lo schedario' },
    },
    vittoria: 'Il portone si apre. Fuori piove. Dietro di voi, un telefono continua a squillare.',
    sconfitta: 'Le luci del reparto si spengono. L\'ultima cosa che sentite è un respiro dietro la porta.',
  },
  motel: {
    nome: 'Motel Bluemoon',
    breve: 'Una notte sulla statale. L\'insegna al neon lampeggia una sola lettera.',
    intro: 'Benvenuti al Bluemoon. Il check-out è tra {min} minuti. Trovate il codice e potrete andarvene. Quando il telefono squilla, rispondete. Sempre.',
    accento: '#c98bff',
    glifi: ['☾', '✦', '⌘', '☍', '✧', '◬'],
    parole: ['CHIAVE', 'INSEGNA', 'TENDA', 'DOCCIA', 'VALIGIA', 'SPECCHIO', 'CORRIDOIO', 'MOQUETTE',
      'PORTIERE', 'REGISTRO', 'CAMPANELLO', 'ARMADIO', 'TELEFONO', 'LENZUOLA', 'MINIBAR', 'FINESTRA',
      'BOTOLA', 'PARCHEGGIO', 'BIGLIETTO', 'ASCENSORE'],
    pezzi: {
      glifi:    { indizio: 'Simboli graffiati sulla porta della stanza 6', chiave: 'Registro degli ospiti con una legenda', input: 'Cassaforte della stanza (3 cifre)' },
      fili:     { indizio: 'Centralino dietro il bancone', chiave: 'Istruzioni del vecchio portiere' },
      diario:   { indizio: 'Pagina del registro degli ospiti', chiave: 'Biglietto sotto il cuscino', input: 'Parola per la porta sul retro' },
      cifrario: { indizio: 'Messaggio sullo specchio appannato', chiave: 'Chiave sul retro della chiave magnetica', input: 'Parola per il centralino' },
    },
    vittoria: 'Uscite nel parcheggio. L\'insegna si spegne. Nella stanza 6 la luce resta accesa.',
    sconfitta: 'Il campanello della reception suona tre volte. Poi più niente.',
  },
  baita: {
    nome: 'Baita del Lago Nero',
    breve: 'Isolati dalla neve. Qualcuno ha tagliato la linea, ma il telefono squilla lo stesso.',
    intro: 'Benvenuti al Lago Nero. La strada è sepolta dalla neve. Avete {min} minuti prima che il fuoco si spenga. Quando il telefono squilla, rispondete. Sempre.',
    accento: '#ffb26b',
    glifi: ['☽', '✶', '⚘', '❖', '✣', '⚚'],
    parole: ['CAMINO', 'LEGNA', 'LANTERNA', 'NEBBIA', 'PINETA', 'CORVO', 'TRAPPOLA', 'BRACE',
      'SLITTA', 'FIENILE', 'CANTINA', 'LUPO', 'ULULATO', 'TORMENTA', 'RAGNATELA', 'SENTIERO',
      'CAPANNO', 'BRINA', 'CANDELA', 'RIFUGIO'],
    pezzi: {
      glifi:    { indizio: 'Simboli intagliati sulla trave', chiave: 'Quaderno del guardiacaccia con legenda', input: 'Lucchetto della botola (3 cifre)' },
      fili:     { indizio: 'Generatore nel capanno', chiave: 'Istruzioni appese al muro' },
      diario:   { indizio: 'Diario trovato in cantina', chiave: 'Coordinate incise sul tavolo', input: 'Parola per la radio' },
      cifrario: { indizio: 'Scritta cifrata nella brina del vetro', chiave: 'Chiave del cifrario dentro una lanterna', input: 'Parola per il baule' },
    },
    vittoria: 'Lo spazzaneve arriva all\'alba. Nessuno vi chiede chi ha acceso il fuoco.',
    sconfitta: 'Il fuoco si spegne. Fuori, sulla neve, ci sono impronte che arrivano fino alla porta.',
  },
};

// Tipi di chiamata. {nome} = chi risponde, {altro} = un altro giocatore.
// durata in secondi (moltiplicata per la difficoltà). errore = secondi tolti al timer per ogni sbaglio.
// Se il conto alla rovescia della chiamata arriva a zero, chi è al telefono muore.
// solo: true = si fa da soli; coop: true = servono gli altri (almeno un altro giocatore vivo).
export const CHIAMATE = {
  // ---- con gli altri ----
  parola: {
    coop: true, durata: 60, errore: 15,
    voce: 'Ciao, {nome}. Sul telefono di {altro} è comparsa una parola. Scrivila qui prima che finisca il tempo.',
    titolo: 'Scrivi la parola che vede {altro}',
    passi: ['Sul telefono di <b>{altro}</b> è comparsa una parola.', 'Fattela dire ad alta voce (o chiedigli di fartela vedere).', 'Scrivila qui sotto e premi Invia.'],
    altri: 'Il Chiamante ha lasciato una parola sul telefono di {altro}: deve dirla a {nome}.',
  },
  riscatto: {
    coop: true, durata: 75, errore: 20,
    voce: '{nome}. Voglio un riscatto. I tuoi amici hanno le cifre, io ho l\'ordine. Componi il codice. Ogni errore vi costa tempo.',
    titolo: 'Componi il codice del riscatto',
    passi: ['Le cifre del riscatto sono comparse sui telefoni degli <b>altri giocatori</b>, ognuna accanto a un simbolo.', 'Qui sotto vedi solo l\'<b>ordine dei simboli</b>.', 'Chiedi a ognuno la sua cifra, mettile nell\'ordine giusto e invia.', 'Ogni codice sbagliato toglie 20 secondi al timer.'],
    altri: 'Il Chiamante vuole un riscatto da {nome}: dite a {nome} le cifre che vedete qui sotto.',
  },
  descrivi: {
    coop: true, durata: 70, errore: 20,
    voce: '{nome}. Guarda il simbolo sul tuo schermo. Descrivilo a {altro}, senza mostrarglielo. Deve trovarlo lui.',
    titolo: 'Descrivi il simbolo a {altro}',
    passi: ['Sul tuo schermo c\'è un simbolo. <b>Non mostrarlo a nessuno.</b>', '<b>{altro}</b> vede 8 simboli simili: descriviglielo a parole (forma, punte, linee…).', 'Quando {altro} tocca quello giusto, sei salvo.', 'Se tocca quello sbagliato perdete 20 secondi e il simbolo cambia.'],
    altri: '{nome} deve descrivere un simbolo a {altro}, che deve trovarlo senza vederlo.',
  },
  appello: {
    coop: true, durata: 60, errore: 10,
    voce: '{nome}. Voglio sapere chi è ancora vivo. Leggi il codice ad alta voce. Tutti gli altri devono scriverlo. Tutti.',
    titolo: 'Fai scrivere il codice a tutti gli altri',
    passi: ['Leggi ad alta voce il codice qui sotto.', '<b>Tutti</b> gli altri giocatori vivi devono scriverlo sul proprio telefono.', 'Qui vedi chi ce l\'ha fatta. Sei salvo quando l\'hanno scritto tutti.', 'Ogni codice sbagliato toglie 10 secondi.'],
    altri: 'Appello del Chiamante: {nome} vi detta un codice. Scrivetelo tutti qui sotto.',
  },
  // ---- da soli ----
  premi: {
    solo: true, durata: 40, tenere: 15, errore: 15,
    voce: '{nome}. Metti il dito sullo schermo e tienilo lì. Se lo stacchi prima che te lo dica io, ve ne pentirete.',
    titolo: 'Tieni il dito premuto. Non staccarlo.',
    passi: ['Appoggia il dito sul cerchio e <b>tienilo giù</b> finché la barra non è piena.', 'Se lo stacchi prima perdi 15 secondi e devi ricominciare.'],
  },
  giu: {
    solo: true, durata: 45, tenere: 12, errore: 10,
    voce: '{nome}. Gira il telefono a faccia in giù e non toccarlo. Voglio sentire il silenzio.',
    titolo: 'Telefono a faccia in giù. Non toccarlo.',
    passi: ['Appoggia il telefono su un tavolo <b>con lo schermo verso il basso</b>.', 'Non sollevarlo finché non senti il suono di conferma.', 'Se lo sollevi prima perdi 10 secondi e si ricomincia.'],
  },
  agita: {
    solo: true, durata: 30, errore: 0,
    voce: '{nome}. Il suo cuore sta rallentando. Scuoti il telefono finché non riparte.',
    titolo: 'Scuoti il telefono per far ripartire il cuore',
    passi: ['Scuoti forte il telefono, su e giù, finché la barra non si riempie.', 'Tienilo ben stretto!'],
  },
  memoria: {
    solo: true, durata: 50, ascolto: 22, errore: 20,
    voce: '{nome}. Ascolta bene. {numero}. Ripeto. {numero}. Tra poco te lo chiederò.',
    titolo: 'Ricorda il numero del Chiamante',
    domanda: 'Allora, {nome}. Qual era il numero?',
    passi: ['Ascolta il numero che ti detta il Chiamante. <b>Non scriverlo.</b>', 'Tra qualche secondo ti verrà chiesto: scrivilo qui.', 'Ogni risposta sbagliata toglie 20 secondi.'],
  },
  sequenza: {
    solo: true, durata: 55, errore: 15,
    voce: '{nome}. Guarda le luci. Ripeti la sequenza. Senza sbagliare.',
    titolo: 'Ripeti la sequenza di luci',
    passi: ['Le 4 luci si accendono una alla volta: <b>memorizza l\'ordine</b>.', 'Poi tocca le luci nello stesso ordine.', 'Se sbagli perdi 15 secondi e la sequenza riparte.'],
  },
  lampi: {
    solo: true, durata: 50, errore: 20,
    voce: '{nome}. Conta i lampi. Solo quelli rossi. Poi dimmi quanti erano.',
    titolo: 'Conta i lampi rossi',
    passi: ['Lo schermo lampeggerà di <b>rosso</b> e di <b>bianco</b>.', 'Conta <b>solo i lampi rossi</b>.', 'Alla fine scrivi quanti erano. Se sbagli perdi 20 secondi e si ricomincia.'],
  },
  simbolo: {
    solo: true, durata: 45, colpi: 4, errore: 10,
    voce: '{nome}. Tocca lo schermo solo quando vedi il mio simbolo. Solo quello.',
    titolo: 'Tocca solo quando compare il simbolo giusto',
    passi: ['In alto vedi il <b>simbolo del Chiamante</b>.', 'Al centro compaiono simboli diversi uno dopo l\'altro.', 'Tocca <b>ORA</b> solo quando compare quello giusto: servono 4 colpi.', 'Ogni tocco sbagliato toglie 10 secondi.'],
  },
  conto: {
    solo: true, durata: 45, errore: 15,
    voce: '{nome}. Facciamo due conti. Se sbagli, il tempo lo paghiamo insieme.',
    titolo: 'Risolvi il conto del Chiamante',
    passi: ['Parti dal primo numero e fai le operazioni <b>una alla volta, in ordine</b> (non seguire le regole della matematica).', 'Scrivi il risultato finale.', 'Se sbagli perdi 15 secondi e il conto cambia.'],
  },
  ordine: {
    solo: true, durata: 40, errore: 5,
    voce: '{nome}. Tocca i numeri in ordine. Dal più piccolo al più grande. Veloce.',
    titolo: 'Tocca i numeri dall\'1 al 12 in ordine',
    passi: ['Tocca i numeri <b>dall\'1 al 12</b>, in ordine.', 'Ogni tocco sbagliato toglie 5 secondi.'],
  },
  intruso: {
    solo: true, durata: 45, round: 3, errore: 10,
    voce: '{nome}. Uno di questi simboli non è come gli altri. Trovalo. Tre volte.',
    titolo: 'Trova il simbolo diverso (3 volte)',
    passi: ['Nella griglia tutti i simboli sono uguali <b>tranne uno</b>.', 'Toccalo. Va fatto 3 volte di seguito.', 'Ogni tocco sbagliato toglie 10 secondi.'],
  },
  torcia: {
    solo: true, stanza: true, durata: 50, errore: 10,
    voce: '{nome}. Ho spento la luce. Nella stanza c\'è la mia bambola. Trovala con la torcia. Sbrigati.',
    titolo: 'Trova la bambola al buio',
    passi: ['La luce è spenta: vedi solo quello che illumina la tua <b>torcia</b>.', '<b>Trascina il dito</b> sullo schermo per guardarti intorno (anche in basso, sotto i mobili).', 'Quando vedi la <b>bambola</b>, toccala.', 'Ogni tocco a vuoto su un mobile toglie 10 secondi.'],
  },
  stop: {
    solo: true, durata: 45, colpi: 3, errore: 10,
    voce: '{nome}. Ferma la lancetta nella zona rossa. Tre volte.',
    titolo: 'Ferma la lancetta nella zona rossa',
    passi: ['Una lancetta scorre avanti e indietro.', 'Tocca <b>STOP</b> quando è dentro la <b>zona rossa</b>. Servono 3 colpi.', 'Ogni tocco fuori dalla zona toglie 10 secondi.'],
  },
};

// Simboli per "descrivi" e "intruso": coppie di simboli simili per rendere la sfida più difficile.
export const SIMBOLI_DESCRIVI = ['✦', '✧', '✶', '✷', '✸', '✹', '❂', '✺', '☀', '☼', '✪', '✫', '✬', '✭', '✮', '✯',
  '⚘', '⚜', '♠', '♣', '♤', '♧', '☗', '☖', '⬟', '⬢', '⬣', '⯃', '◭', '◮', '◬', '⧗'];
export const INTRUSI = [['O', 'Q'], ['E', 'F'], ['b', 'd'], ['p', 'q'], ['M', 'N'], ['6', '9'], ['☾', '☽'], ['✦', '✧'], ['▲', '△'], ['◐', '◑'], ['⊕', '⊗'], ['♠', '♤'], ['8', 'B'], ['Ж', 'Ӝ']];

// Titoli dei pezzi per gli enigmi che non hanno un testo specifico nella storia.
export const PEZZI_COMUNI = {
  interruttori: { indizio: 'Pannello con sei interruttori', chiave: 'Biglietto infilato sotto la porta' },
  colori:       { indizio: 'Lampade che si accendono da sole', chiave: 'Tabella dei colori graffiata sul muro', input: 'Tastierino della porta (3 cifre)' },
  lettere:      { indizio: 'Griglia di lettere incisa nel legno', chiave: 'Coordinate scritte col sangue', input: 'Parola per il lucchetto a lettere' },
  anagramma:    { indizio: 'Lettere sparse sul pavimento', chiave: 'Indovinello lasciato dal Chiamante', input: 'Parola per il cassetto chiuso' },
  bilancia:     { indizio: 'Equazioni scritte sullo specchio', chiave: 'Il valore di un simbolo', input: 'Combinazione (il valore cercato)' },
  orologi:      { indizio: 'Orologi fermi sulla parete', chiave: 'Regola dell\'orologiaio', input: 'Lucchetto (3 cifre)' },
};

// Cosa deve fare chi ha ciascun pezzo. Compare su ogni carta indizio.
export const SPIEGA = {
  glifi: {
    indizio: 'Leggi questi simboli, in ordine, a chi ha la <b>legenda</b>.',
    chiave: 'Chi ha i <b>simboli</b> te li legge: trova la cifra di ognuno e dettale a chi ha il <b>lucchetto</b>.',
    input: 'Scrivi le 3 cifre che ti dettano gli altri, nell\'ordine dei simboli.',
  },
  fili: {
    indizio: 'Descrivi i colori dei fili, dall\'alto, a chi ha il <b>manuale</b>. Poi taglia il filo che ti dice.',
    chiave: 'Fatti dire i colori dei fili e segui le regole <b>dalla prima</b>: vale la prima che è vera.',
  },
  diario: {
    indizio: 'Chi ha le <b>coordinate</b> ti dirà una riga e una colonna: leggigli la parola che c\'è.',
    chiave: 'Dì riga e colonna a chi ha il <b>diario</b>. La parola che trova va scritta da chi ha la serratura.',
    input: 'Scrivi la parola trovata nel diario.',
  },
  cifrario: {
    indizio: 'Leggi le lettere cifrate a chi ha la <b>chiave</b>.',
    chiave: 'Sposta ogni lettera indietro nell\'alfabeto come indicato e scopri la parola.',
    input: 'Scrivi la parola decifrata.',
  },
  interruttori: {
    indizio: 'Accendi gli interruttori giusti (te lo dirà chi ha il <b>biglietto</b>) e premi Conferma.',
    chiave: 'Dì a chi ha il <b>pannello</b> quali interruttori accendere. Lui sa quali lettere ci sono.',
  },
  colori: {
    indizio: 'Dì in ordine i colori delle lampade a chi ha la <b>tabella</b>.',
    chiave: 'Per ogni lampada usa la riga della sua posizione (1ª, 2ª, 3ª) e trova la cifra.',
    input: 'Scrivi le 3 cifre che ti dettano gli altri.',
  },
  lettere: {
    indizio: 'Chi ha le <b>coordinate</b> ti dirà lettera di riga e numero di colonna: leggigli la lettera.',
    chiave: 'Dì le coordinate una alla volta a chi ha la <b>griglia</b>. Le lettere, in ordine, formano una parola.',
    input: 'Scrivi la parola che esce dalle coordinate.',
  },
  anagramma: {
    indizio: 'Leggi le lettere sparse a chi ha l\'<b>indovinello</b>: insieme ricomponete la parola.',
    chiave: 'Leggi l\'indovinello agli altri: aiuta a rimettere in ordine le lettere.',
    input: 'Scrivi la parola ricomposta.',
  },
  bilancia: {
    indizio: 'Leggi le equazioni a chi conosce il <b>valore</b> di un simbolo.',
    chiave: 'Partendo dal valore che conosci, risolvete le equazioni e trovate il simbolo che manca.',
    input: 'Scrivi il valore del simbolo cercato.',
  },
  orologi: {
    indizio: 'Leggi l\'ora di ogni orologio, da sinistra a destra, a chi ha la <b>regola</b>.',
    chiave: 'Applica la regola a ogni ora che ti dicono e trova le 3 cifre.',
    input: 'Scrivi le 3 cifre, nell\'ordine degli orologi.',
  },
};
