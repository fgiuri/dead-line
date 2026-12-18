// Dead Line — audio: suoneria, ambiente, effetti e voce del Chiamante.
// I suoni sono generati al volo (segnaposto). Se metti file in audio/ (vedi config.js) vengono usati quelli.

import { CONFIG } from './config.js';

let ctx = null;
let master = null;
const files = {}; // nome -> HTMLAudioElement se il file esiste
let ringTimer = null;
let ambient = null;

export async function unlockAudio() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.gain.value = 0.9;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') await ctx.resume();
  } catch (_) { /* niente audio */ }
  // sblocca la voce su iOS: va avviata durante un tocco dell'utente
  try { if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } } catch (_) { /* ignora */ }
  caricaFileOpzionali();
}

function caricaFileOpzionali() {
  Object.entries(CONFIG.audio || {}).forEach(([nome, url]) => {
    if (files[nome] !== undefined) return;
    files[nome] = null;
    fetch(url, { method: 'HEAD' }).then((r) => {
      if (r.ok) { const a = new Audio(url); a.preload = 'auto'; if (nome === 'ambiente') a.loop = true; files[nome] = a; }
    }).catch(() => {});
  });
}

function tone(freq, start, dur, { type = 'sine', vol = 0.3, dest = master } = {}) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  g.gain.setValueAtTime(0, start);
  g.gain.linearRampToValueAtTime(vol, start + 0.01);
  g.gain.setValueAtTime(vol, start + dur - 0.03);
  g.gain.linearRampToValueAtTime(0, start + dur);
  o.connect(g); g.connect(dest);
  o.start(start); o.stop(start + dur + 0.02);
}

function noiseBuffer(sec = 2) {
  const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

// ----- Suoneria -----
function ringOnce() {
  if (!ctx) return;
  const t = ctx.currentTime;
  // vecchio telefono: trillo a due toni, due volte
  for (let k = 0; k < 2; k++) {
    for (let i = 0; i < 10; i++) {
      const s = t + k * 0.6 + i * 0.04;
      tone(i % 2 ? 1180 : 940, s, 0.035, { type: 'square', vol: 0.12 });
    }
  }
}

export function startRing() {
  stopRing();
  if (navigator.vibrate) navigator.vibrate([600, 300, 600, 1200]);
  if (files.squillo) { files.squillo.loop = true; files.squillo.currentTime = 0; files.squillo.play().catch(() => {}); return; }
  ringOnce();
  ringTimer = setInterval(() => { ringOnce(); if (navigator.vibrate) navigator.vibrate([600, 300, 600]); }, 2400);
}

export function stopRing() {
  if (ringTimer) clearInterval(ringTimer);
  ringTimer = null;
  if (files.squillo) { files.squillo.pause(); }
  if (navigator.vibrate) navigator.vibrate(0);
}

// ----- Effetti -----
export function sfx(nome) {
  if (!ctx) return;
  const t = ctx.currentTime;
  if (nome === 'tick') tone(1500, t, 0.03, { type: 'square', vol: 0.06 });
  else if (nome === 'ok') { tone(523, t, 0.15, { vol: 0.15 }); tone(784, t + 0.12, 0.3, { vol: 0.15 }); }
  else if (nome === 'errore') { tone(140, t, 0.35, { type: 'sawtooth', vol: 0.2 }); }
  else if (nome === 'battito') { tone(60, t, 0.12, { vol: 0.5 }); tone(55, t + 0.2, 0.12, { vol: 0.4 }); }
  else if (nome === 'urlo') urlo();
  else if (nome === 'riaggancia') { tone(425, t, 0.2, { vol: 0.1 }); tone(425, t + 0.35, 0.2, { vol: 0.1 }); tone(425, t + 0.7, 0.2, { vol: 0.1 }); }
}

function urlo() {
  if (navigator.vibrate) navigator.vibrate([400, 100, 800]);
  if (files.urlo) { files.urlo.currentTime = 0; files.urlo.play().catch(() => {}); return; }
  const t = ctx.currentTime;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuffer(2);
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass'; bp.Q.value = 3;
  bp.frequency.setValueAtTime(400, t);
  bp.frequency.exponentialRampToValueAtTime(3500, t + 0.3);
  bp.frequency.exponentialRampToValueAtTime(900, t + 1.6);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(1.0, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.01, t + 1.8);
  src.connect(bp); bp.connect(g); g.connect(master);
  src.start(t); src.stop(t + 2);
  const o = ctx.createOscillator();
  const og = ctx.createGain();
  o.type = 'sawtooth';
  o.frequency.setValueAtTime(180, t);
  o.frequency.exponentialRampToValueAtTime(900, t + 0.25);
  o.frequency.exponentialRampToValueAtTime(120, t + 1.5);
  og.gain.setValueAtTime(0.35, t);
  og.gain.exponentialRampToValueAtTime(0.01, t + 1.6);
  o.connect(og); og.connect(master);
  o.start(t); o.stop(t + 1.7);
}

// ----- Ambiente -----
export function setAmbient(on) {
  if (files.ambiente) { if (on) files.ambiente.play().catch(() => {}); else files.ambiente.pause(); return; }
  if (!ctx) return;
  if (on && !ambient) {
    const g = ctx.createGain(); g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.12, ctx.currentTime + 3);
    const src = ctx.createBufferSource(); src.buffer = noiseBuffer(4); src.loop = true;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180;
    const o = ctx.createOscillator(); o.frequency.value = 49;
    const og = ctx.createGain(); og.gain.value = 0.25;
    const lfo = ctx.createOscillator(); lfo.frequency.value = 0.08;
    const lg = ctx.createGain(); lg.gain.value = 0.2;
    lfo.connect(lg); lg.connect(og.gain);
    src.connect(lp); lp.connect(g); o.connect(og); og.connect(g); g.connect(master);
    src.start(); o.start(); lfo.start();
    ambient = { g, nodes: [src, o, lfo] };
  } else if (!on && ambient) {
    const a = ambient; ambient = null;
    a.g.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.5);
    setTimeout(() => a.nodes.forEach((n) => { try { n.stop(); } catch (_) { /* ignora */ } }), 700);
  }
}

// ----- Voce del Chiamante -----
let vocePreferita = null;
function scegliVoce() {
  if (vocePreferita || !('speechSynthesis' in window)) return vocePreferita;
  const voci = speechSynthesis.getVoices().filter((v) => v.lang && v.lang.toLowerCase().startsWith('it'));
  // preferisci voci maschili/profonde se riconoscibili dal nome
  vocePreferita = voci.find((v) => /luca|cosimo|diego|paolo|male|uomo/i.test(v.name)) || voci[0] || null;
  return vocePreferita;
}
if ('speechSynthesis' in window) speechSynthesis.onvoiceschanged = () => { vocePreferita = null; scegliVoce(); };

export function voceDisponibile() { return 'speechSynthesis' in window; }

export function parla(testo, { onEnd } = {}) {
  if (!('speechSynthesis' in window)) { if (onEnd) setTimeout(onEnd, 1500); return; }
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(testo);
    u.lang = 'it-IT';
    const v = scegliVoce(); if (v) u.voice = v;
    u.pitch = 0.1;  // voce cupa
    u.rate = 0.82;
    u.volume = 1;
    if (onEnd) { u.onend = onEnd; u.onerror = onEnd; }
    speechSynthesis.speak(u);
  } catch (_) { if (onEnd) onEnd(); }
}

export function zitto() { try { speechSynthesis.cancel(); } catch (_) { /* ignora */ } }
