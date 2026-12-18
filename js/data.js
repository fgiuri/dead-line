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
  sacrificio: 120,         // secondi ceduti nella chiamata "sacrificio"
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
// durata in secondi (moltiplicata per la difficoltà).
export const CHIAMATE = {
  parola: {
    durata: 60,
    voce: 'Ciao, {nome}. Sul telefono di {altro} è comparsa una parola. Scrivila qui prima che finisca il tempo. Oppure muori.',
    titolo: 'Scrivi la parola che vede {altro}',
  },
  premi: {
    durata: 40, tenere: 20,
    voce: '{nome}. Metti il dito sullo schermo e tienilo lì. Se lo stacchi prima che te lo dica io, muori.',
    titolo: 'Tieni il dito premuto. Non staccarlo.',
  },
  giu: {
    durata: 45, tenere: 12,
    voce: '{nome}. Gira il telefono a faccia in giù e non toccarlo. Voglio sentire il silenzio.',
    titolo: 'Telefono a faccia in giù. Non toccarlo.',
  },
  agita: {
    durata: 30,
    voce: '{nome}. Il suo cuore sta rallentando. Scuoti il telefono finché non riparte.',
    titolo: 'Scuoti il telefono per far ripartire il cuore',
  },
  sacrificio: {
    durata: 35,
    voce: '{nome}. Voglio due minuti del vostro tempo. Uno degli altri deve darmeli. Convincili.',
    titolo: 'Convinci qualcuno a cedere 2 minuti',
  },
  memoria: {
    durata: 50, ascolto: 25,
    voce: '{nome}. Ascolta bene. {numero}. Ripeto. {numero}. Tra poco te lo chiederò.',
    titolo: 'Ricorda il numero del Chiamante',
    domanda: 'Allora, {nome}. Qual era il numero?',
  },
};
