// Dead Line — motore di gioco. Gira SOLO sul telefono di chi crea la partita (host).
// Gli altri telefoni mandano azioni e ricevono una "vista" personalizzata dello stato.

import {
  SCENARI, DIFFICOLTA, CHIAMATE, PENALITA, SIMBOLI_FRAMMENTI, COLORI_FILI,
  MIN_GIOCATORI, MAX_GIOCATORI, MIN_GIOCATORI_COMPLICE,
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
  const parola = pick(sc.parole.filter((p) => p !== escludi && p.length <= 8));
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

// ---------- Motore ----------

export class HostGame {
  constructor(roomCode, send) {
    this.code = roomCode;
    this.send = send; // (playerId, messaggio) => void
    this.s = this.statoLobby([]);
    this.s.settings = { storia: 'ospedale', diff: 'normale', seconda: true, complice: false };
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
      case 'sacrifice': return this.onSacrifice(p, m);
      case 'sabotage': return this.onSabotage(p, m);
      case 'vote': return this.onVote(p, m);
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
    const diario = genDiario(sc);
    const puzzles = shuffle([genGlifi(sc), genFili(), diario, genCifrario(sc, diario.soluzione)]);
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
      call: null, lastCalled: null,
      nextCallAt: now + 30000 + rnd(0, 15000),
      disturbo: {},
      sabotaggi: conComplice ? 2 : 0, sabotaggioCooldown: 0,
      votes: {}, voteEndsAt: 0,
      result: null,
      feed: [], events: [],
    });
    this.pushFeed(`La partita è iniziata: ${sc.nome}.`);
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

  creaChiamata(targetId) {
    const vivi = this.s.players.filter((p) => p.alive && p.connected);
    let target = targetId ? this.player(targetId) : null;
    if (!target) {
      const candidati = vivi.filter((p) => p.id !== this.s.lastCalled);
      target = pick(candidati.length ? candidati : vivi);
    }
    if (!target) return;
    const altri = vivi.filter((p) => p.id !== target.id);
    const tipi = ['parola', 'premi', 'giu', 'agita', 'memoria'];
    if (altri.length) tipi.push('sacrificio');
    let tipo = pick(tipi);
    if (tipo === 'parola' && !altri.length) tipo = 'premi';
    const df = DIFFICOLTA[this.s.diff] || DIFFICOLTA.normale;
    const def = CHIAMATE[tipo];
    const sc = SCENARI[this.s.storia];
    const data = {};
    if (tipo === 'parola') { data.altro = pick(altri).id; data.parola = pick(sc.parole); }
    if (tipo === 'memoria') { data.numero = String(rint(1000, 9999)); }
    if (tipo === 'premi' || tipo === 'giu') data.tenere = def.tenere;
    this.s.call = {
      id: Math.random().toString(36).slice(2, 8),
      tipo, target: target.id, phase: 'ringing',
      ringUntil: this.now() + 10000,
      durataMs: Math.round(def.durata * (tipo === 'memoria' ? 1 : df.durata) * 1000),
      deadline: 0, data, errori: 0,
    };
    this.s.lastCalled = target.id;
    this.dirty = true;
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

  onCallResult(p, m) {
    const c = this.s.call;
    if (!p || !c || c.id !== m.id || c.target !== p.id || c.phase !== 'active') return;
    if (!['premi', 'giu', 'agita'].includes(c.tipo)) return;
    if (m.ok) this.chiamataSuperata();
    else this.morte(p.id, 'ha disobbedito al Chiamante');
  }

  onCallText(p, m) {
    const c = this.s.call;
    if (!p || !c || c.id !== m.id || c.target !== p.id || c.phase !== 'active') return;
    if (c.tipo === 'parola') {
      if (norm(m.value) === norm(c.data.parola)) this.chiamataSuperata();
      else { c.errori++; this.dirty = true; }
    } else if (c.tipo === 'memoria') {
      if (this.now() < c.answerAt) return;
      if (norm(m.value) === c.data.numero) this.chiamataSuperata();
      else { c.errori++; this.dirty = true; if (c.errori >= 2) this.morte(p.id, 'ha dimenticato il numero'); }
    }
  }

  onSacrifice(p, m) {
    const c = this.s.call;
    if (!p || !p.alive || !c || c.id !== m.id || c.tipo !== 'sacrificio' || c.phase !== 'active' || c.target === p.id) return;
    this.s.endsAt -= PENALITA.sacrificio * 1000;
    this.pushFeed(`${p.name} ha ceduto 2 minuti al Chiamante.`);
    this.chiamataSuperata();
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
          this.morte(c.target, c.tipo === 'sacrificio' ? 'non è riuscito a convincere nessuno' : 'non ha fatto in tempo');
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
      const lab = sc.pezzi[pz.tipo];
      const base = { p: i, tipo: pz.tipo, risolto: pz.risolto, simbolo: pz.simbolo };
      if (pz.ruoli.indizio === pid) {
        v.pezzi.push({ ...base, ruolo: 'indizio', titolo: lab.indizio, dati: safeGlitch(pz.indizio, glitch, disturbato), rispondi: pz.tipo === 'fili' });
      }
      if (pz.ruoli.chiave === pid) v.pezzi.push({ ...base, ruolo: 'chiave', titolo: lab.chiave, dati: safeGlitch(pz.chiave, glitch, disturbato) });
      if (pz.input && pz.ruoli.input === pid) v.pezzi.push({ ...base, ruolo: 'input', titolo: lab.input, dati: pz.input, rispondi: true });
    });
    v.frammenti = s.puzzles.filter((pz) => pz.risolto).map((pz) => ({ simbolo: pz.simbolo, cifra: pz.cifra }));
    v.tuttiRisolti = s.puzzles.every((pz) => pz.risolto);
    if (s.custodeOrdine === pid) v.ordine = s.ordine.map((i) => s.puzzles[i].simbolo);

    // chiamata
    const c = s.call;
    if (c) {
      if (c.target === pid) {
        const altro = c.data.altro ? this.player(c.data.altro) : null;
        v.call = {
          id: c.id, tipo: c.tipo, phase: c.phase, errori: c.errori,
          timeLeft: c.phase === 'active' ? Math.max(0, c.deadline - now) : Math.max(0, c.ringUntil - now),
          altro: altro ? altro.name : null,
          tenere: c.data.tenere || null,
        };
        if (c.tipo === 'memoria' && c.phase === 'active') {
          v.call.answerIn = Math.max(0, c.answerAt - now);
          v.call.numero = c.data.numero; // serve al telefono per pronunciarlo; non viene mai mostrato a schermo dopo l'ascolto
        }
      } else {
        const tp = this.player(c.target);
        v.callAltrui = { nome: tp ? tp.name : '?', phase: c.phase };
        if (c.tipo === 'parola' && c.data.altro === pid && c.phase === 'active') v.parolaMostrata = { parola: c.data.parola, per: tp.name };
        if (c.tipo === 'sacrificio' && c.phase === 'active' && me.alive) v.sacrificio = { id: c.id, per: tp.name };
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
