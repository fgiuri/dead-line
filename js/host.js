// Dead Line — motore di gioco. Gira SOLO sul telefono di chi crea la partita (host).
// Gli altri telefoni mandano azioni e ricevono una "vista" personalizzata dello stato.

import {
  SCENARI, DIFFICOLTA, CHIAMATE, PENALITA, SIMBOLI_FRAMMENTI, COLORI_FILI,
  MIN_GIOCATORI, MAX_GIOCATORI, MIN_GIOCATORI_COMPLICE, SIMBOLI_DESCRIVI, INTRUSI, PEZZI_COMUNI,
} from './data.js';

const rnd = (a, b) => a + Math.random() * (b - a);
const rint = (a, b) => Math.floor(rnd(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const shuffle = (arr) => {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};
const norm = (s) => String(s || '').trim().toUpperCase().replace(/\s+/g, '');
const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const NASCONDIGLI_ID = ['cassetto1', 'cassetto2', 'cassetto3', 'armadio', 'specchio', 'cuscino', 'scatola', 'quadro', 'baule'];

// ---------- Generazione enigmi ----------

function genGlifi(sc) {
  const glifi = shuffle(sc.glifi);
  const cifre = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]).slice(0, 6);
  const legenda = glifi.map((g, i) => [g, cifre[i]]);
  const seq = shuffle(legenda).slice(0, 3);
  return {
    tipo: 'glifi',
    soluzione: seq.map((x) => x[1]).join(''),
    indizio: { seq: seq.map((x) => x[0]) },
    chiave: { legenda: shuffle(legenda) },
    input: { formato: 'cifre', lunghezza: 3 },
  };
}

const REGOLE_FILI = [
  { t: 'non c\'è nessun filo rosso, taglia il secondo filo', c: (w) => !w.includes('rosso'), a: () => 2 },
  { t: 'l\'ultimo filo è bianco, taglia l\'ultimo filo', c: (w) => w[w.length - 1] === 'bianco', a: (w) => w.length },
  { t: 'c\'è più di un filo blu, taglia l\'ultimo filo blu', c: (w) => w.filter((x) => x === 'blu').length > 1, a: (w) => w.lastIndexOf('blu') + 1 },
  { t: 'c\'è esattamente un filo giallo, taglia il primo filo', c: (w) => w.filter((x) => x === 'giallo').length === 1, a: () => 1 },
  { t: 'il primo filo è nero, taglia il terzo filo', c: (w) => w[0] === 'nero', a: () => 3 },
  { t: 'ci sono almeno due fili bianchi, taglia il primo filo bianco', c: (w) => w.filter((x) => x === 'bianco').length >= 2, a: (w) => w.indexOf('bianco') + 1 },
];

function genFili() {
  const n = rint(4, 5);
  const fili = Array.from({ length: n }, () => pick(COLORI_FILI));
  const regole = shuffle(REGOLE_FILI).slice(0, 3);
  let soluzione = null;
  for (const r of regole) { if (r.c(fili)) { soluzione = r.a(fili); break; } }
  if (soluzione === null) soluzione = n - 1; // regola finale: penultimo
  const testi = regole.map((r, i) => (i === 0 ? 'Se ' : 'Altrimenti, se ') + r.t + '.');
  testi.push('Altrimenti, taglia il penultimo filo.');
  return {
    tipo: 'fili',
    soluzione: String(soluzione),
    indizio: { fili },
    chiave: { regole: testi },
    input: null, // si risponde tagliando direttamente il filo sul telefono dell'indizio
  };
}

function genDiario(sc) {
  const parole = shuffle(sc.parole).slice(0, 16);
  const griglia = [0, 1, 2, 3].map((r) => parole.slice(r * 4, r * 4 + 4));
  const riga = rint(1, 4), col = rint(1, 4);
  return {
    tipo: 'diario',
    soluzione: griglia[riga - 1][col - 1],
    indizio: { griglia },
    chiave: { riga, col },
    input: { formato: 'testo' },
  };
}

function genCifrario(sc, escludi) {
  const no = [].concat(escludi || []);
  const parola = pick(sc.parole.filter((p) => !no.includes(p) && p.length <= 8));
  const k = rint(1, 4);
  const cifrata = parola.split('').map((ch) => ALFABETO[(ALFABETO.indexOf(ch) + k) % 26]).join('');
  return {
    tipo: 'cifrario',
    soluzione: parola,
    indizio: { cifrata },
    chiave: { k },
    input: { formato: 'testo' },
  };
}

function genInterruttori(sc, escludi) {
  const parola = pick(sc.parole.filter((p) => !escludi.has(p) && new Set(p).size >= 4));
  const dentro = shuffle([...new Set(parola)]).slice(0, rint(2, 4));
  const fuori = shuffle(ALFABETO.split('').filter((ch) => !parola.includes(ch))).slice(0, 6 - dentro.length);
  const lettere = shuffle([...dentro, ...fuori]);
  const negata = Math.random() < 0.4;
  const accese = lettere.filter((ch) => (negata ? !parola.includes(ch) : parola.includes(ch)));
  return {
    tipo: 'interruttori', parola,
    soluzione: accese.slice().sort().join(''),
    indizio: { lettere },
    chiave: { regola: negata
      ? `Accendi solo gli interruttori con una lettera che NON compare nella parola «${parola}». Tutti gli altri spenti.`
      : `Accendi solo gli interruttori con una lettera che compare nella parola «${parola}». Tutti gli altri spenti.` },
    input: null, // si risponde dal pannello, sul telefono dell'indizio
  };
}

const COLORI_LAMPADE = ['rosso', 'blu', 'giallo', 'verde', 'viola'];
function genColori() {
  const tabella = [0, 1, 2].map(() => {
    const cifre = shuffle([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    return COLORI_LAMPADE.map((c, i) => [c, cifre[i]]);
  });
  const lampade = [0, 1, 2].map(() => pick(COLORI_LAMPADE));
  return {
    tipo: 'colori',
    soluzione: lampade.map((c, i) => tabella[i].find((x) => x[0] === c)[1]).join(''),
    indizio: { lampade },
    chiave: { tabella },
    input: { formato: 'cifre', lunghezza: 3 },
  };
}

function genLettere(sc, escludi) {
  const parola = pick(sc.parole.filter((p) => !escludi.has(p) && p.length >= 4 && p.length <= 7));
  const celle = shuffle(Array.from({ length: 25 }, (_, i) => i)).slice(0, parola.length);
  const griglia = Array.from({ length: 25 }, () => pick(ALFABETO));
  parola.split('').forEach((ch, i) => { griglia[celle[i]] = ch; });
  const righe = 'ABCDE';
  return {
    tipo: 'lettere', parola,
    soluzione: parola,
    indizio: { griglia: [0, 1, 2, 3, 4].map((r) => griglia.slice(r * 5, r * 5 + 5)) },
    chiave: { coordinate: celle.map((c) => righe[Math.floor(c / 5)] + (c % 5 + 1)) },
    input: { formato: 'testo' },
  };
}

function genAnagramma(sc, escludi) {
  const parola = pick(sc.parole.filter((p) => !escludi.has(p) && p.length >= 6));
  let mix = parola;
  for (let i = 0; i < 10 && mix === parola; i++) mix = shuffle(parola.split('')).join('');
  return {
    tipo: 'anagramma', parola,
    soluzione: parola,
    indizio: { lettere: mix.split('') },
    chiave: { testo: `Ha ${parola.length} lettere. Comincia con «${parola[0]}» e finisce con «${parola[parola.length - 1]}». La terza lettera è «${parola[2]}».` },
    input: { formato: 'testo' },
  };
}

function genBilancia(sc) {
  const [A, B, C] = shuffle(sc.glifi).slice(0, 3);
  const a = rint(2, 7), b = rint(1, 9), c = rint(1, 9);
  const eq = shuffle([
    `${A} + ${A} + ${B} = ${2 * a + b}`,
    `${B} + ${C} = ${b + c}`,
  ]);
  return {
    tipo: 'bilancia',
    soluzione: String(c),
    indizio: { equazioni: eq, cerca: C },
    chiave: { testo: `${A} vale ${a}.` },
    input: { formato: 'numero' },
  };
}

const REGOLE_OROLOGI = [
  { t: 'La cifra è l\'ultima cifra dei minuti.', f: (h, m) => m % 10 },
  { t: 'Somma le cifre dell\'ora (solo le ore, non i minuti). Se viene 10 o più, tieni solo l\'ultima cifra.', f: (h) => String(h).split('').reduce((x, y) => x + +y, 0) % 10 },
  { t: 'Prendi l\'ora (solo le ore) e aggiungi 3. Tieni solo l\'ultima cifra.', f: (h) => (h + 3) % 10 },
  { t: 'La cifra è la prima cifra dei minuti più 1.', f: (h, m) => (Math.floor(m / 10) + 1) % 10 },
];
function genOrologi() {
  const regola = pick(REGOLE_OROLOGI);
  const orari = [0, 1, 2].map(() => [rint(1, 12), rint(0, 59)]);
  return {
    tipo: 'orologi',
    soluzione: orari.map(([h, m]) => regola.f(h, m)).join(''),
    indizio: { orari: orari.map(([h, m]) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`) },
    chiave: { regola: regola.t },
    input: { formato: 'cifre', lunghezza: 3 },
  };
}

// Sceglie 4 enigmi diversi a caso fra tutti quelli disponibili.
function scegliEnigmi(sc) {
  const usate = new Set();
  const conParola = (pz) => { if (pz.parola) usate.add(pz.parola); if (pz.tipo === 'diario' || pz.tipo === 'cifrario') usate.add(pz.soluzione); return pz; };
  const GEN = {
    glifi: () => genGlifi(sc), fili: () => genFili(), diario: () => genDiario(sc),
    cifrario: () => genCifrario(sc, [...usate]), interruttori: () => genInterruttori(sc, usate),
    colori: () => genColori(), lettere: () => genLettere(sc, usate), anagramma: () => genAnagramma(sc, usate),
    bilancia: () => genBilancia(sc), orologi: () => genOrologi(),
  };
  // al massimo un enigma "a parola" tra diario, lettere, anagramma e cifrario... per non farli tutti uguali
  const scelti = [];
  const parolieri = ['diario', 'cifrario', 'lettere', 'anagramma'];
  for (const t of shuffle(Object.keys(GEN))) {
    if (scelti.length >= 4) break;
    if (parolieri.includes(t) && scelti.filter((x) => parolieri.includes(x)).length >= 2) continue;
    if ((t === 'glifi' || t === 'colori') && scelti.some((x) => x === 'glifi' || x === 'colori')) continue;
    scelti.push(t);
  }
  return scelti.map((t) => conParola(GEN[t]()));
}

// ---------- Motore ----------

export class HostGame {
  constructor(roomCode, send) {
    this.code = roomCode;
    this.send = send; // (playerId, messaggio) => void
    this.s = this.statoLobby([]);
    this.s.settings = { storia: 'ospedale', diff: 'normale', seconda: true, complice: false, stanza3d: true };
    this.lastBroadcast = 0;
    this.dirty = true;
    this.eventSeq = 0;
    this.loop = setInterval(() => this.tick(), 250);
  }

  statoLobby(players) {
    return {
      phase: 'lobby',
      players: players.map((p) => ({ ...p, alive: true, role: 'innocente' })),
      settings: this.s ? this.s.settings : null,
      feed: [], events: [],
    };
  }

  destroy() { clearInterval(this.loop); }

  now() { return Date.now(); }

  player(id) { return this.s.players.find((p) => p.id === id); }

  pushFeed(text) {
    this.s.feed.push({ t: text, at: this.now() });
    if (this.s.feed.length > 30) this.s.feed.shift();
    this.dirty = true;
  }

  pushEvent(type, extra = {}) {
    this.s.events.push({ id: ++this.eventSeq, type, ...extra });
    if (this.s.events.length > 10) this.s.events.shift();
    this.dirty = true;
  }

  // ----- Messaggi dai giocatori -----
  handle(pid, m) {
    if (!m || typeof m !== 'object') return;
    const p = this.player(pid);
    switch (m.t) {
      case 'join': return this.onJoin(pid, m);
      case 'leave': if (p) { p.connected = false; this.dirty = true; } return;
      case 'settings': if (p && p.isHost && this.s.phase === 'lobby') { Object.assign(this.s.settings, m.settings || {}); this.dirty = true; } return;
      case 'start': if (p && p.isHost) this.start(); return;
      case 'reset': if (p && p.isHost) this.reset(); return;
      case 'answer': return this.onAnswer(p, m);
      case 'final': return this.onFinal(p, m);
      case 'callAnswered': return this.onCallAnswered(p, m);
      case 'callResult': return this.onCallResult(p, m);
      case 'callText': return this.onCallText(p, m);
      case 'callMiss': return this.onCallMiss(p, m);
      case 'callHelp': return this.onCallHelp(p, m);
      case 'sabotage': return this.onSabotage(p, m);
      case 'vote': return this.onVote(p, m);
      case 'cerca': return this.onCerca(p, m);
      default: return;
    }
  }

  onJoin(pid, m) {
    const name = String(m.name || 'Giocatore').trim().slice(0, 16) || 'Giocatore';
    let p = this.player(pid);
    if (p) {
      p.connected = true;
      if (this.s.phase === 'lobby') p.name = name;
      this.dirty = true;
      return this.sendView(pid);
    }
    if (this.s.phase !== 'lobby') return this.send(pid, { t: 'error', msg: 'La partita è già iniziata.' });
    if (this.s.players.length >= MAX_GIOCATORI) return this.send(pid, { t: 'error', msg: 'La stanza è piena.' });
    // nomi unici
    let finalName = name, n = 2;
    while (this.s.players.some((q) => q.name.toLowerCase() === finalName.toLowerCase())) finalName = `${name} ${n++}`;
    this.s.players.push({ id: pid, name: finalName, isHost: this.s.players.length === 0, connected: true, alive: true, role: 'innocente' });
    this.dirty = true;
  }

  disconnected(pid) {
    const p = this.player(pid);
    if (!p) return;
    p.connected = false;
    if (this.s.phase === 'lobby' && !p.isHost) this.s.players = this.s.players.filter((q) => q.id !== pid);
    // se aveva una chiamata in corso, la annulliamo (non è colpa sua se cade la rete)
    if (this.s.call && this.s.call.target === pid) { this.s.call = null; this.scheduleNextCall(); }
    this.dirty = true;
  }

  // ----- Avvio partita -----
  start() {
    if (this.s.phase !== 'lobby') return;
    const players = this.s.players.filter((p) => p.connected);
    if (players.length < MIN_GIOCATORI) return;
    this.s.players = players;
    const st = this.s.settings;
    const sc = SCENARI[st.storia] || SCENARI.ospedale;
    const df = DIFFICOLTA[st.diff] || DIFFICOLTA.normale;
    const now = this.now();

    const conComplice = !!st.complice && players.length >= MIN_GIOCATORI_COMPLICE;
    players.forEach((p) => { p.alive = true; p.role = 'innocente'; });
    if (conComplice) pick(players).role = 'complice';

    // enigmi
    const puzzles = shuffle(scegliEnigmi(sc));
    const simboli = shuffle(SIMBOLI_FRAMMENTI);
    const ordine = shuffle(puzzles.map((_, i) => i)); // ordine dei frammenti nel codice finale
    const ordinePlayers = shuffle(players.map((p) => p.id));
    const n = ordinePlayers.length;
    const carico = Object.fromEntries(ordinePlayers.map((id) => [id, 0]));
    let k = 0; // distribuisce i ruoli a rotazione, così anche in 8 tutti hanno qualcosa
    puzzles.forEach((pz, i) => {
      pz.simbolo = simboli[i];
      pz.cifra = rint(0, 9);
      pz.risolto = false;
      const indizio = ordinePlayers[k++ % n];
      const chiave = ordinePlayers[k++ % n];
      const input = pz.input ? ordinePlayers[k++ % n] : indizio;
      pz.ruoli = { indizio, chiave, input };
      carico[pz.ruoli.indizio]++; carico[pz.ruoli.chiave]++;
      if (pz.input) carico[pz.ruoli.input]++;
    });
    const custodeOrdine = ordinePlayers.slice().sort((a, b) => carico[a] - carico[b])[0];

    Object.assign(this.s, {
      phase: 'playing',
      gameId: Math.random().toString(36).slice(2, 8),
      storia: st.storia, diff: st.diff,
      seconda: !!st.seconda, secondaUsata: false,
      complice: conComplice,
      startedAt: now,
      totalMs: df.minuti * 60000,
      endsAt: now + df.minuti * 60000,
      puzzles, ordine, custodeOrdine,
      stanza3d: st.stanza3d !== false,
      nascosti: {}, trovati: {}, aperti: {},
      call: null, lastCalled: null, recentCalls: [],
      nextCallAt: now + 30000 + rnd(0, 15000),
      disturbo: {},
      sabotaggi: conComplice ? 2 : 0, sabotaggioCooldown: 0,
      votes: {}, voteEndsAt: 0,
      result: null,
      feed: [], events: [],
    });
    if (this.s.stanza3d) this.nascondiIndizi();
    this.pushFeed(`La partita è iniziata: ${sc.nome}.`);
    this.dirty = true;
  }

  // Stanza 3D: ogni pezzo di ogni giocatore finisce in un nascondiglio diverso della sua stanza.
  nascondiIndizi() {
    const s = this.s;
    s.players.forEach((p) => {
      const chiavi = [];
      s.puzzles.forEach((pz, i) => {
        if (pz.ruoli.indizio === p.id) chiavi.push(i + ':indizio');
        if (pz.ruoli.chiave === p.id) chiavi.push(i + ':chiave');
        if (pz.input && pz.ruoli.input === p.id) chiavi.push(i + ':input');
      });
      if (s.custodeOrdine === p.id) chiavi.push('ordine');
      let posti = shuffle(NASCONDIGLI_ID);
      const mappa = {};
      chiavi.forEach((k, j) => { if (j && j % posti.length === 0) posti = shuffle(NASCONDIGLI_ID); mappa[k] = posti[j % posti.length]; });
      s.nascosti[p.id] = mappa;
      s.trovati[p.id] = [];
      s.aperti[p.id] = [];
    });
  }

  trovato(pid, chiave) {
    const s = this.s;
    if (!s.stanza3d) return true;
    const t = s.trovati[pid];
    return !t || t.includes(chiave) || !(s.nascosti[pid] && s.nascosti[pid][chiave]);
  }

  onCerca(p, m) {
    const s = this.s;
    if (!p || s.phase !== 'playing' || !s.stanza3d || !s.nascosti[p.id]) return;
    const spot = String(m.spot || '');
    if (!NASCONDIGLI_ID.includes(spot)) return;
    if (!s.aperti[p.id].includes(spot)) s.aperti[p.id].push(spot);
    const nuovi = Object.entries(s.nascosti[p.id]).filter(([k, v]) => v === spot && !s.trovati[p.id].includes(k)).map(([k]) => k);
    s.trovati[p.id].push(...nuovi);
    this.dirty = true;
  }

  reset() {
    const players = this.s.players.filter((p) => p.connected);
    const settings = this.s.settings;
    this.s = this.statoLobby(players);
    this.s.settings = settings;
    this.dirty = true;
  }

  // ----- Enigmi -----
  onAnswer(p, m) {
    if (!p || this.s.phase !== 'playing' || !p.alive) return;
    const pz = this.s.puzzles[m.p];
    if (!pz || pz.risolto || pz.ruoli.input !== p.id) return;
    if (norm(m.value) === norm(pz.soluzione)) {
      pz.risolto = true;
      this.pushFeed(`${p.name} ha risolto un enigma: frammento ${pz.simbolo} = ${pz.cifra}`);
      this.pushEvent('frammento', { simbolo: pz.simbolo });
      if (this.s.puzzles.every((x) => x.risolto)) this.pushFeed('Tutti i frammenti trovati. Mettete le cifre nell\'ordine giusto!');
    } else {
      this.s.endsAt -= PENALITA.rispostaSbagliata * 1000;
      this.pushFeed(`${p.name} ha sbagliato una risposta (-${PENALITA.rispostaSbagliata}s)`);
      this.pushEvent('errore');
    }
  }

  codiceFinale() {
    return this.s.ordine.map((i) => this.s.puzzles[i].cifra).join('');
  }

  onFinal(p, m) {
    if (!p || this.s.phase !== 'playing' || !p.alive) return;
    if (!this.s.puzzles.every((x) => x.risolto)) return;
    if (norm(m.value) === this.codiceFinale()) {
      this.s.call = null;
      if (this.s.complice) {
        this.s.phase = 'voto';
        this.s.voteEndsAt = this.now() + 90000;
        this.pushFeed('La porta si apre... ma uno di voi lavora per il Chiamante. Votate.');
      } else {
        this.end('fuga');
      }
    } else {
      this.s.endsAt -= PENALITA.codiceSbagliato * 1000;
      this.pushFeed(`${p.name} ha inserito un codice d'uscita sbagliato (-${PENALITA.codiceSbagliato}s)`);
      this.pushEvent('errore');
    }
  }

  // ----- Chiamate -----
  intervalloChiamata() {
    const df = DIFFICOLTA[this.s.diff] || DIFFICOLTA.normale;
    const progress = Math.min(1, (this.now() - this.s.startedAt) / this.s.totalMs);
    const f = 1 - 0.45 * progress; // le chiamate diventano più frequenti verso la fine
    return rnd(df.chiamata[0], df.chiamata[1]) * f * 1000;
  }

  scheduleNextCall(ms) {
    this.s.nextCallAt = this.now() + (ms ?? this.intervalloChiamata());
  }

  creaChiamata(targetId, tipoForzato) {
    const vivi = this.s.players.filter((p) => p.alive && p.connected);
    let target = targetId ? this.player(targetId) : null;
    if (!target) {
      const candidati = vivi.filter((p) => p.id !== this.s.lastCalled);
      target = pick(candidati.length ? candidati : vivi);
    }
    if (!target) return;
    const altri = vivi.filter((p) => p.id !== target.id);
    // niente ripetizioni: escludo gli ultimi tipi usati; le prove di gruppo escono più spesso se siete in tanti
    const recenti = this.s.recentCalls || [];
    let tipi = Object.keys(CHIAMATE).filter((t) => !(CHIAMATE[t].coop && !altri.length) && !(CHIAMATE[t].stanza && !this.s.stanza3d));
    const freschi = tipi.filter((t) => !recenti.includes(t));
    if (freschi.length) tipi = freschi;
    const pesati = [];
    tipi.forEach((t) => { const w = CHIAMATE[t].coop ? (altri.length >= 2 ? 3 : 2) : 2; for (let i = 0; i < w; i++) pesati.push(t); });
    const tipo = tipoForzato && CHIAMATE[tipoForzato] ? tipoForzato : pick(pesati);
    this.s.recentCalls = [...recenti, tipo].slice(-6);

    const df = DIFFICOLTA[this.s.diff] || DIFFICOLTA.normale;
    const incubo = this.s.diff === 'incubo';
    const def = CHIAMATE[tipo];
    const sc = SCENARI[this.s.storia];
    const data = { v: 1 };
    if (tipo === 'parola') { data.altro = pick(altri).id; data.parola = pick(sc.parole); }
    if (tipo === 'riscatto') {
      const simboli = shuffle(SIMBOLI_FRAMMENTI.concat(['✕', '◎'])).slice(0, 4);
      const aiuti = shuffle(altri.map((p) => p.id));
      data.pezzi = simboli.map((sym, i) => ({ sym, cifra: rint(0, 9), a: aiuti[i % aiuti.length] }));
      data.ordine = shuffle(simboli);
      data.codice = data.ordine.map((sym) => data.pezzi.find((x) => x.sym === sym).cifra).join('');
    }
    if (tipo === 'descrivi') { data.altro = pick(altri).id; this.nuovoSimbolo(data); }
    if (tipo === 'appello') { data.codice = String(rint(100, 999)); data.fatto = []; }
    if (tipo === 'memoria') data.numero = String(rint(incubo ? 10000 : 1000, incubo ? 99999 : 9999));
    if (tipo === 'premi' || tipo === 'giu') data.tenere = def.tenere;
    if (tipo === 'sequenza') data.seq = Array.from({ length: incubo ? 6 : 5 }, () => rint(0, 3));
    if (tipo === 'lampi') this.nuoviLampi(data);
    if (tipo === 'simbolo') { const set = shuffle(sc.glifi.concat(SIMBOLI_FRAMMENTI)); data.bersaglio = set[0]; data.altri = set.slice(1, 6); data.colpi = def.colpi; }
    if (tipo === 'conto') this.nuovoConto(data);
    if (tipo === 'intruso') data.coppie = shuffle(INTRUSI).slice(0, def.round);
    if (tipo === 'stop') data.colpi = def.colpi;

    this.s.call = {
      id: Math.random().toString(36).slice(2, 8),
      tipo, target: target.id, phase: 'ringing',
      ringUntil: this.now() + 10000,
      durataMs: Math.round(def.durata * (tipo === 'memoria' ? 1 : df.durata) * 1000),
      deadline: 0, data, errori: 0, ultimoErrore: 0,
    };
    this.s.lastCalled = target.id;
    this.dirty = true;
  }

  nuovoSimbolo(data) {
    data.opzioni = shuffle(SIMBOLI_DESCRIVI).slice(0, 8);
    data.simbolo = pick(data.opzioni);
    data.v = (data.v || 0) + 1;
  }

  nuoviLampi(data) {
    const n = rint(9, 13);
    const rossi = rint(4, Math.min(8, n - 2));
    data.lampi = shuffle([...Array(rossi).fill('r'), ...Array(n - rossi).fill('w')]).join('');
    data.risposta = String(rossi);
    data.v = (data.v || 0) + 1;
  }

  nuovoConto(data) {
    let x = rint(3, 15);
    const passi = [`Parti da ${x}`];
    const nOps = this.s.diff === 'facile' ? 3 : 4;
    for (let i = 0; i < nOps; i++) {
      const op = pick(x > 30 ? ['-', '-', '+'] : x < 6 ? ['+', '×'] : ['+', '-', '×']);
      if (op === '+') { const k = rint(2, 12); x += k; passi.push(`aggiungi ${k}`); }
      else if (op === '-') { const k = rint(2, Math.min(12, x - 1)); x -= k; passi.push(`togli ${k}`); }
      else { const k = rint(2, 3); x *= k; passi.push(`moltiplica per ${k}`); }
    }
    data.passi = passi;
    data.risposta = String(x);
    data.v = (data.v || 0) + 1;
  }

  attivaChiamata() {
    const c = this.s.call;
    if (!c || c.phase !== 'ringing') return;
    c.phase = 'active';
    c.startAt = this.now();
    c.deadline = this.now() + c.durataMs;
    if (c.tipo === 'memoria') c.answerAt = c.startAt + CHIAMATE.memoria.ascolto * 1000;
    this.dirty = true;
  }

  onCallAnswered(p, m) {
    const c = this.s.call;
    if (!p || !c || c.id !== m.id || c.target !== p.id) return;
    this.attivaChiamata();
  }

  chiamataSuperata() {
    const c = this.s.call;
    const p = this.player(c.target);
    this.s.call = null;
    this.pushFeed(`${p ? p.name : 'Qualcuno'} è sopravvissuto alla chiamata.`);
    this.pushEvent('salvo', { pid: c.target });
    this.scheduleNextCall();
  }

  // Sbaglio durante una chiamata: costa secondi a tutta la squadra.
  erroreChiamata(chi, nota) {
    const c = this.s.call;
    const sec = CHIAMATE[c.tipo].errore || 0;
    c.errori++;
    c.ultimoErrore = this.now();
    if (sec) {
      this.s.endsAt -= sec * 1000;
      this.pushFeed(`${chi ? chi.name : 'Qualcuno'} ha sbagliato${nota ? ' ' + nota : ''} (-${sec}s)`);
      this.pushEvent('penalita', { sec, pid: chi ? chi.id : null });
    }
    this.dirty = true;
  }

  // Esiti controllati dal telefono di chi è in chiamata (tieni premuto, sequenze, riflessi…)
  onCallResult(p, m) {
    const c = this.s.call;
    if (!p || !c || c.id !== m.id || c.target !== p.id || c.phase !== 'active') return;
    if (!CHIAMATE[c.tipo].solo || c.tipo === 'memoria' || c.tipo === 'lampi' || c.tipo === 'conto') return;
    if (m.ok) this.chiamataSuperata();
  }

  onCallMiss(p, m) {
    const c = this.s.call;
    if (!p || !c || c.id !== m.id || c.target !== p.id || c.phase !== 'active') return;
    if (this.now() - c.ultimoErrore < 900) return; // niente raffiche
    this.erroreChiamata(p, 'durante la chiamata');
  }

  onCallText(p, m) {
    const c = this.s.call;
    if (!p || !c || c.id !== m.id || c.target !== p.id || c.phase !== 'active') return;
    const d = c.data;
    const val = norm(m.value);
    if (c.tipo === 'parola') {
      if (val === norm(d.parola)) this.chiamataSuperata(); else this.erroreChiamata(p, 'la parola');
    } else if (c.tipo === 'memoria') {
      if (this.now() < c.answerAt) return;
      if (val === d.numero) this.chiamataSuperata(); else this.erroreChiamata(p, 'il numero');
    } else if (c.tipo === 'riscatto') {
      if (val === d.codice) this.chiamataSuperata(); else this.erroreChiamata(p, 'il codice del riscatto');
    } else if (c.tipo === 'lampi') {
      if (val === d.risposta) this.chiamataSuperata(); else { this.erroreChiamata(p, 'a contare i lampi'); this.nuoviLampi(d); }
    } else if (c.tipo === 'conto') {
      if (val === d.risposta) this.chiamataSuperata(); else { this.erroreChiamata(p, 'il conto'); this.nuovoConto(d); }
    }
  }

  // Azioni degli altri giocatori durante la chiamata di qualcuno.
  onCallHelp(p, m) {
    const c = this.s.call;
    if (!p || !p.alive || !c || c.id !== m.id || c.phase !== 'active' || c.target === p.id) return;
    const d = c.data;
    if (c.tipo === 'descrivi' && d.altro === p.id) {
      if (m.value === d.simbolo) this.chiamataSuperata();
      else { this.erroreChiamata(p, 'simbolo'); this.nuovoSimbolo(d); }
    } else if (c.tipo === 'appello' && !d.fatto.includes(p.id)) {
      if (norm(m.value) === d.codice) {
        d.fatto.push(p.id);
        this.dirty = true;
        const daFare = this.s.players.filter((q) => q.alive && q.connected && q.id !== c.target);
        if (daFare.every((q) => d.fatto.includes(q.id))) this.chiamataSuperata();
      } else this.erroreChiamata(p, 'il codice dell\'appello');
    }
  }

  // ----- Complice -----
  onSabotage(p, m) {
    if (!p || p.role !== 'complice' || !p.alive || this.s.phase !== 'playing') return;
    if (this.s.sabotaggi <= 0 || this.now() < this.s.sabotaggioCooldown) return;
    const t = this.player(m.target);
    if (!t || !t.alive || t.id === p.id) return;
    if (m.kind === 'disturbo') {
      this.s.disturbo[t.id] = this.now() + 40000;
    } else if (m.kind === 'chiamata') {
      if (this.s.call) return; // una chiamata alla volta
      this.creaChiamata(t.id);
    } else return;
    this.s.sabotaggi--;
    this.s.sabotaggioCooldown = this.now() + 90000;
    this.dirty = true;
  }

  onVote(p, m) {
    if (!p || this.s.phase !== 'voto') return;
    if (!this.player(m.target)) return;
    this.s.votes[p.id] = m.target;
    this.dirty = true;
    const votanti = this.s.players.filter((q) => q.connected);
    if (votanti.every((q) => this.s.votes[q.id])) this.chiudiVoto();
  }

  chiudiVoto() {
    const conteggio = {};
    Object.values(this.s.votes).forEach((id) => { conteggio[id] = (conteggio[id] || 0) + 1; });
    const max = Math.max(0, ...Object.values(conteggio));
    const top = Object.keys(conteggio).filter((id) => conteggio[id] === max);
    const complice = this.s.players.find((q) => q.role === 'complice');
    const scoperto = top.length === 1 && complice && top[0] === complice.id;
    this.s.conteggioVoti = conteggio;
    this.end(scoperto ? 'fuga' : 'complice', { votato: top.length === 1 ? top[0] : null });
  }

  // ----- Morte e fine -----
  morte(pid, motivo) {
    const p = this.player(pid);
    this.s.call = null;
    if (this.s.seconda && !this.s.secondaUsata) {
      this.s.secondaUsata = true;
      this.s.endsAt -= PENALITA.secondaPossibilita * 1000;
      this.pushFeed(`${p.name} ${motivo}... ma il Chiamante concede una seconda possibilità (-3 min). Non ce ne saranno altre.`);
      this.pushEvent('quasi', { pid });
      this.scheduleNextCall();
      return;
    }
    p.alive = false;
    this.end('morte', { vittima: pid, motivo });
  }

  end(result, extra = {}) {
    if (this.s.phase === 'ended') return;
    this.s.phase = 'ended';
    this.s.call = null;
    this.s.result = { tipo: result, ...extra };
    this.pushEvent('fine', { result });
  }

  // ----- Ciclo -----
  tick() {
    const now = this.now();
    if (this.s.phase === 'playing') {
      if (now >= this.s.endsAt) this.end('tempo');
      const c = this.s.call;
      if (c) {
        if (c.phase === 'ringing' && now >= c.ringUntil) this.attivaChiamata();
        else if (c.phase === 'active' && now >= c.deadline + 1500) {
          this.morte(c.target, 'non ha fatto in tempo');
        }
      } else if (now >= this.s.nextCallAt) {
        this.creaChiamata();
      }
    } else if (this.s.phase === 'voto') {
      if (now >= this.s.voteEndsAt) this.chiudiVoto();
    }
    if (this.dirty || now - this.lastBroadcast > 1000) this.broadcast();
  }

  broadcast() {
    this.dirty = false;
    this.lastBroadcast = this.now();
    this.s.players.forEach((p) => { if (p.connected) this.sendView(p.id); });
  }

  sendView(pid) { this.send(pid, { t: 'state', view: this.view(pid) }); }

  // ----- Vista personalizzata (niente soluzioni!) -----
  view(pid) {
    const s = this.s, now = this.now();
    const me = this.player(pid);
    const v = {
      code: this.code,
      phase: s.phase,
      settings: s.settings,
      me: me ? { id: me.id, name: me.name, isHost: !!me.isHost, alive: me.alive } : null,
      players: s.players.map((p) => ({ id: p.id, name: p.name, alive: p.alive, connected: p.connected, isHost: !!p.isHost })),
      events: s.events,
      feed: s.feed.slice(-6).map((f) => f.t),
    };
    if (s.phase === 'lobby' || !me) return v;

    const sc = SCENARI[s.storia];
    v.gameId = s.gameId;
    v.storia = s.storia;
    v.scenario = { nome: sc.nome, intro: sc.intro.replace('{min}', Math.round(s.totalMs / 60000)), accento: sc.accento };
    v.timeLeft = Math.max(0, s.endsAt - now);
    v.sinceStart = now - s.startedAt;
    v.complice = s.complice;
    v.seconda = s.seconda && !s.secondaUsata;
    if (s.complice) v.role = me.role;

    const disturbato = (s.disturbo[pid] || 0) > now;
    v.disturbato = disturbato;
    const glitch = (x) => (disturbato ? String(x).split('').map((ch) => (Math.random() < 0.6 ? pick('#%&?!@▓░') : ch)).join('') : x);

    // pezzi di enigma posseduti da questo giocatore
    v.pezzi = [];
    s.puzzles.forEach((pz, i) => {
      const lab = sc.pezzi[pz.tipo] || PEZZI_COMUNI[pz.tipo];
      const base = { p: i, tipo: pz.tipo, risolto: pz.risolto, simbolo: pz.simbolo };
      if (pz.ruoli.indizio === pid && this.trovato(pid, i + ':indizio')) {
        v.pezzi.push({ ...base, ruolo: 'indizio', titolo: lab.indizio, dati: safeGlitch(pz.indizio, glitch, disturbato), rispondi: pz.tipo === 'fili' || pz.tipo === 'interruttori' });
      }
      if (pz.ruoli.chiave === pid && this.trovato(pid, i + ':chiave')) v.pezzi.push({ ...base, ruolo: 'chiave', titolo: lab.chiave, dati: safeGlitch(pz.chiave, glitch, disturbato) });
      if (pz.input && pz.ruoli.input === pid && this.trovato(pid, i + ':input')) v.pezzi.push({ ...base, ruolo: 'input', titolo: lab.input, dati: pz.input, rispondi: true });
    });
    v.frammenti = s.puzzles.filter((pz) => pz.risolto).map((pz) => ({ simbolo: pz.simbolo, cifra: pz.cifra }));
    v.tuttiRisolti = s.puzzles.every((pz) => pz.risolto);
    if (s.custodeOrdine === pid && this.trovato(pid, 'ordine')) v.ordine = s.ordine.map((i) => s.puzzles[i].simbolo);
    if (s.stanza3d && s.nascosti[pid]) {
      const tot = Object.keys(s.nascosti[pid]).length;
      v.stanza = { aperti: s.aperti[pid], daTrovare: tot - s.trovati[pid].length, totale: tot };
    }

    // chiamata
    const c = s.call;
    if (c) {
      const d = c.data;
      const tp = this.player(c.target);
      const nomeDi = (id) => { const q = this.player(id); return q ? q.name : '?'; };
      if (c.target === pid) {
        v.call = {
          id: c.id, tipo: c.tipo, phase: c.phase, errori: c.errori, v: d.v,
          timeLeft: c.phase === 'active' ? Math.max(0, c.deadline - now) : Math.max(0, c.ringUntil - now),
          altro: d.altro ? nomeDi(d.altro) : null,
          tenere: d.tenere || null,
        };
        if (c.phase === 'active') {
          if (c.tipo === 'memoria') { v.call.answerIn = Math.max(0, c.answerAt - now); v.call.numero = d.numero; }
          if (c.tipo === 'riscatto') v.call.ordine = d.ordine;
          if (c.tipo === 'descrivi') v.call.simbolo = d.simbolo;
          if (c.tipo === 'appello') {
            v.call.codice = d.codice;
            v.call.appello = s.players.filter((q) => q.alive && q.connected && q.id !== c.target).map((q) => ({ nome: q.name, ok: d.fatto.includes(q.id) }));
          }
          if (c.tipo === 'sequenza') v.call.seq = d.seq;
          if (c.tipo === 'lampi') v.call.lampi = d.lampi;
          if (c.tipo === 'simbolo') { v.call.bersaglio = d.bersaglio; v.call.altri = d.altri; v.call.colpi = d.colpi; }
          if (c.tipo === 'conto') v.call.passi = d.passi;
          if (c.tipo === 'intruso') v.call.coppie = d.coppie;
          if (c.tipo === 'stop') v.call.colpi = d.colpi;
        }
      } else {
        v.callAltrui = { nome: tp ? tp.name : '?', phase: c.phase, tipo: c.tipo };
        if (c.phase === 'active' && me.alive) {
          const def = CHIAMATE[c.tipo];
          const testo = (def.altri || '').replace(/\{nome\}/g, tp ? tp.name : '?').replace(/\{altro\}/g, d.altro ? nomeDi(d.altro) : '');
          if (c.tipo === 'parola' && d.altro === pid) v.aiuto = { id: c.id, tipo: 'parola', testo, parola: d.parola, per: tp.name };
          if (c.tipo === 'riscatto') {
            const miei = d.pezzi.filter((x) => x.a === pid).map((x) => ({ sym: x.sym, cifra: x.cifra }));
            v.aiuto = { id: c.id, tipo: 'riscatto', testo, per: tp.name, miei };
          }
          if (c.tipo === 'descrivi' && d.altro === pid) v.aiuto = { id: c.id, tipo: 'descrivi', testo, per: tp.name, opzioni: d.opzioni, v: d.v };
          if (c.tipo === 'appello') v.aiuto = { id: c.id, tipo: 'appello', testo, per: tp.name, fatto: d.fatto.includes(pid) };
        }
      }
    }

    if (me.role === 'complice' && s.phase === 'playing') {
      v.sabotaggi = s.sabotaggi;
      v.sabotaggioTra = Math.max(0, s.sabotaggioCooldown - now);
    }

    if (s.phase === 'voto') {
      v.voteLeft = Math.max(0, s.voteEndsAt - now);
      v.mioVoto = s.votes[pid] || null;
      v.votiDati = Object.keys(s.votes).length;
    }

    if (s.phase === 'ended') {
      const r = s.result;
      const complice = s.players.find((p) => p.role === 'complice');
      v.result = {
        tipo: r.tipo,
        vittima: r.vittima ? this.player(r.vittima).name : null,
        vittimaComplice: !!(r.vittima && complice && r.vittima === complice.id),
        motivo: r.motivo || null,
        complice: complice ? complice.name : null,
        votato: r.votato ? this.player(r.votato).name : null,
        codice: this.codiceFinale(),
        testo: r.tipo === 'fuga' ? sc.vittoria : sc.sconfitta,
      };
    }
    return v;
  }
}

// Disturbo del complice: rimescola i testi senza rompere la struttura dei dati.
function safeGlitch(obj, glitch, attivo) {
  if (!attivo) return obj;
  const walk = (x) => {
    if (typeof x === 'string') return glitch(x);
    if (typeof x === 'number') return Math.random() < 0.6 ? '?' : x;
    if (Array.isArray(x)) return x.map(walk);
    if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, val]) => [k, walk(val)]));
    return x;
  };
  return walk(obj);
}
