// Dead Line — la stanza in 3D. Si guarda intorno trascinando il dito e si tocca per aprire cassetti,
// armadi, scatole... Gli indizi di ogni giocatore sono nascosti qui dentro.
// Modalità "torcia" (chiamata del Chiamante): stanza al buio, bisogna trovare un oggetto preciso.

import {
  Scene, PerspectiveCamera, WebGLRenderer, Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry,
  MeshStandardMaterial, MeshBasicMaterial, AmbientLight, PointLight, SpotLight, Fog, Color, Raycaster, Vector2, Object3D,
} from '../lib/three.min.js';

// Nascondigli disponibili: l'host li usa per nascondere gli indizi.
export const NASCONDIGLI = {
  cassetto1: 'nel primo cassetto', cassetto2: 'nel secondo cassetto', cassetto3: 'nel terzo cassetto',
  armadio: 'nell\'armadio', specchio: 'dietro lo specchio', cuscino: 'sotto il cuscino', scatola: 'nella scatola sul tavolo',
  quadro: 'dietro il quadro', baule: 'nel baule',
};

const TEMI = {
  ospedale: { muro: 0x8a9a94, pavimento: 0x5d625e, legno: 0x9aa3a0, stoffa: 0xd8d8d0, luce: 0xbfe8ff, letto: 'barella' },
  motel:    { muro: 0x6a4a5e, pavimento: 0x4a2f38, legno: 0x6b4a32, stoffa: 0x8a6b8f, luce: 0xff9df0, letto: 'letto' },
  baita:    { muro: 0x6b5038, pavimento: 0x4a3524, legno: 0x7a5432, stoffa: 0x9b3b2e, luce: 0xffb26b, letto: 'branda' },
};

const mat = (color, extra = {}) => new MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...extra });
function box(w, h, d, m, x = 0, y = 0, z = 0) {
  const o = new Mesh(new BoxGeometry(w, h, d), m);
  o.position.set(x, y, z);
  return o;
}
// Un perno: ruotando il gruppo l'oggetto gira attorno a un cardine.
function perno(x, y, z) { const g = new Group(); g.position.set(x, y, z); return g; }

export function apriStanza(opts) {
  // opts: { contenitore, storia, modo: 'esplora'|'torcia', onTocca(spot) -> {testo, trovati}, onBersaglio(), aperti: [] }
  const tema = TEMI[opts.storia] || TEMI.ospedale;
  const box2d = opts.contenitore;
  const W = () => box2d.clientWidth || window.innerWidth;
  const H = () => box2d.clientHeight || window.innerHeight;

  const renderer = new WebGLRenderer({ antialias: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(W(), H());
  box2d.appendChild(renderer.domElement);
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.display = 'block';

  const scene = new Scene();
  scene.background = new Color(0x020101);
  scene.fog = new Fog(0x020101, 2.5, opts.modo === 'torcia' ? 7 : 11);
  const camera = new PerspectiveCamera(W() < H() ? 85 : 70, W() / H(), 0.05, 30);
  camera.position.set(0, 1.55, 0.4);
  scene.add(camera);

  // luci: poca luce ambiente, una lampadina che sfarfalla, e la torcia del telefono
  const buio = opts.modo === 'torcia';
  scene.add(new AmbientLight(0xffffff, buio ? 0.05 : 0.3));
  const lampadina = new PointLight(tema.luce, buio ? 0 : 4, 9, 1.6);
  lampadina.position.set(0, 2.7, 0);
  scene.add(lampadina);
  const torcia = new SpotLight(0xfff4e0, buio ? 9 : 3.5, 10, Math.PI / 6.5, 0.6, 1.6);
  torcia.position.set(0, 0, 0);
  const mira = new Object3D(); mira.position.set(0, 0, -1);
  camera.add(torcia); camera.add(mira); torcia.target = mira;

  // ---------- stanza ----------
  const mMuro = mat(tema.muro), mPav = mat(tema.pavimento), mLegno = mat(tema.legno), mStoffa = mat(tema.stoffa);
  const mScuro = mat(0x1a1210), mMetallo = mat(0x999999, { metalness: 0.6, roughness: 0.4 });
  const pav = new Mesh(new PlaneGeometry(6, 6), mPav); pav.rotation.x = -Math.PI / 2; scene.add(pav);
  const soff = new Mesh(new PlaneGeometry(6, 6), mScuro); soff.rotation.x = Math.PI / 2; soff.position.y = 3; scene.add(soff);
  [[0, -3, 0], [0, 3, Math.PI], [-3, 0, Math.PI / 2], [3, 0, -Math.PI / 2]].forEach(([x, z, r]) => {
    const m = new Mesh(new PlaneGeometry(6, 3), mMuro); m.position.set(x, 1.5, z); m.rotation.y = r; scene.add(m);
  });
  // lampadina visibile
  const bulbo = new Mesh(new SphereGeometry(0.06, 10, 8), new MeshBasicMaterial({ color: buio ? 0x222222 : tema.luce }));
  bulbo.position.set(0, 2.75, 0); scene.add(bulbo);

  const tocchi = [];   // mesh toccabili
  const azioni = new Map(); // mesh -> funzione
  const anim = [];     // animazioni in corso
  const aperti = new Set(opts.aperti || []);
  function toccabile(mesh, spot, fn) { mesh.userData.spot = spot; tocchi.push(mesh); azioni.set(mesh, fn); }
  const apri = (spot, mossa) => {
    if (!aperti.has(spot)) mossa();
    aperti.add(spot);
    if (opts.onTocca) opts.onTocca(spot);
  };

  // porta d'uscita
  const porta = box(1.05, 2.15, 0.08, mat(0x3a2418), 0, 1.075, -2.96); scene.add(porta);
  const maniglia = box(0.12, 0.04, 0.08, mMetallo, 0.38, 1.05, -2.9); scene.add(maniglia);
  toccabile(porta, 'porta', () => opts.onTocca && opts.onTocca('porta'));
  toccabile(maniglia, 'porta', () => opts.onTocca && opts.onTocca('porta'));

  // cassettiera (muro sinistro)
  const cass = new Group(); cass.position.set(-2.72, 0, -1.2); scene.add(cass);
  cass.add(box(0.5, 1.0, 1.2, mLegno, 0, 0.5, 0));
  [1, 2, 3].forEach((n, i) => {
    const c = new Group(); c.position.set(0.27, 0.82 - i * 0.3, 0); cass.add(c);
    const fronte = box(0.04, 0.24, 1.08, mat(tema.legno, { color: new Color(tema.legno).multiplyScalar(0.8) }), 0, 0, 0);
    const pomello = box(0.05, 0.05, 0.12, mMetallo, 0.04, 0, 0);
    c.add(fronte, pomello);
    const spot = 'cassetto' + n;
    const muovi = () => apri(spot, () => { const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 400); c.position.x = 0.27 + 0.3 * (1 - Math.pow(1 - k, 3)); return k >= 1; }); });
    toccabile(fronte, spot, muovi); toccabile(pomello, spot, muovi);
    if (aperti.has(spot)) c.position.x = 0.57;
  });

  // armadio (muro sinistro, più avanti)
  const arm = new Group(); arm.position.set(-2.68, 0, 1.4); scene.add(arm);
  arm.add(box(0.6, 2.2, 1.4, mLegno, 0, 1.1, 0));
  const ante = [[-0.7, 1], [0.7, -1]].map(([z, verso]) => {
    const p = perno(0.31, 1.1, z); arm.add(p);
    const anta = box(0.04, 2.1, 0.69, mat(new Color(tema.legno).multiplyScalar(0.75)), 0, 0, 0.345 * verso);
    p.add(anta);
    return { p, anta, verso };
  });
  const apriArmadio = () => apri('armadio', () => ante.forEach(({ p, verso }) => {
    const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 600); p.rotation.y = -verso * 1.7 * (1 - Math.pow(1 - k, 3)); return k >= 1; });
  }));
  ante.forEach(({ anta, p, verso }) => { toccabile(anta, 'armadio', apriArmadio); if (aperti.has('armadio')) p.rotation.y = -verso * 1.7; });
  arm.add(box(0.02, 0.02, 1.2, mMetallo, 0, 1.9, 0)); // asta
  arm.add(box(0.3, 0.8, 0.25, mStoffa, 0, 1.4, 0.3)); // un vestito appeso

  // specchio (muro destro)
  const spec = new Group(); spec.position.set(2.95, 1.5, -1); scene.add(spec);
  spec.add(box(0.06, 1.1, 0.8, mLegno, 0, 0, 0));
  const vetro = box(0.02, 0.95, 0.65, new MeshStandardMaterial({ color: 0x8899aa, metalness: 0.9, roughness: 0.15 }), -0.035, 0, 0);
  spec.add(vetro);
  const scritta = box(0.01, 0.5, 0.5, new MeshBasicMaterial({ color: 0x7a0000, transparent: true, opacity: 0 }), -0.05, 0, 0);
  spec.add(scritta);
  toccabile(vetro, 'specchio', () => apri('specchio', () => { const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 900); scritta.material.opacity = 0.7 * k; return k >= 1; }); }));
  if (aperti.has('specchio')) scritta.material.opacity = 0.7;

  // letto / barella (muro in fondo)
  const letto = new Group(); letto.position.set(1.5, 0, 2.0); scene.add(letto);
  letto.add(box(1.1, 0.45, 2.0, tema.letto === 'barella' ? mMetallo : mLegno, 0, 0.3, 0));
  letto.add(box(1.05, 0.12, 1.95, mStoffa, 0, 0.58, 0));
  const cuscino = box(0.7, 0.12, 0.38, mat(0xe8e2d8), 0, 0.7, 0.72); letto.add(cuscino);
  toccabile(cuscino, 'cuscino', () => apri('cuscino', () => { const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 500); cuscino.position.y = 0.7 + 0.35 * k; cuscino.rotation.x = -0.9 * k; cuscino.position.z = 0.72 - 0.25 * k; return k >= 1; }); }));
  if (aperti.has('cuscino')) { cuscino.position.y = 1.05; cuscino.rotation.x = -0.9; cuscino.position.z = 0.47; }

  // tavolo con scatola
  const tav = new Group(); tav.position.set(1.6, 0, -1.4); scene.add(tav);
  tav.add(box(1.2, 0.06, 0.8, mLegno, 0, 0.78, 0));
  [[-0.55, -0.35], [0.55, -0.35], [-0.55, 0.35], [0.55, 0.35]].forEach(([x, z]) => tav.add(box(0.06, 0.78, 0.06, mLegno, x, 0.39, z)));
  tav.add(box(0.36, 0.2, 0.26, mat(0x4a1f1a), -0.2, 0.91, 0));
  const coperchio = perno(-0.2, 1.01, -0.13); tav.add(coperchio);
  const cop = box(0.38, 0.04, 0.28, mat(0x5a2620), 0, 0.02, 0.14); coperchio.add(cop);
  toccabile(cop, 'scatola', () => apri('scatola', () => { const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 500); coperchio.rotation.x = -1.9 * k; return k >= 1; }); }));
  if (aperti.has('scatola')) coperchio.rotation.x = -1.9;
  // candela sul tavolo
  tav.add(new Mesh(new CylinderGeometry(0.03, 0.03, 0.18, 8), mat(0xeeeeee)).translateX(0.35).translateY(0.9));
  const fiammella = new PointLight(0xffaa55, buio ? 0 : 1.2, 3, 2); fiammella.position.set(0.35, 1.05, 0); tav.add(fiammella);

  // quadro (muro in fondo, a sinistra)
  const quadro = perno(-1.0, 2.2, 2.95); scene.add(quadro);
  const tela = box(0.8, 0.6, 0.04, mat(0x2b1f18), 0, -0.3, 0); quadro.add(tela);
  quadro.add(box(0.65, 0.45, 0.02, mat(0x3d4a3a), 0, -0.3, -0.025));
  toccabile(tela, 'quadro', () => apri('quadro', () => { const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 600); quadro.rotation.z = 0.5 * k; return k >= 1; }); }));
  if (aperti.has('quadro')) quadro.rotation.z = 0.5;

  // baule (angolo in fondo a sinistra)
  const baule = new Group(); baule.position.set(-1.9, 0, 2.45); scene.add(baule);
  baule.add(box(0.9, 0.45, 0.5, mat(0x4a3220), 0, 0.225, 0));
  const pernoB = perno(0, 0.45, 0.25); baule.add(pernoB);
  const coperchioB = box(0.92, 0.08, 0.52, mat(0x5a3a26), 0, 0.04, -0.26); pernoB.add(coperchioB);
  toccabile(coperchioB, 'baule', () => apri('baule', () => { const t0 = performance.now(); anim.push((t) => { const k = Math.min(1, (t - t0) / 600); pernoB.rotation.x = 1.6 * k; return k >= 1; }); }));
  if (aperti.has('baule')) pernoB.rotation.x = 1.6;

  // ---------- modalità torcia: un oggetto da trovare ----------
  let bersaglio = null;
  if (buio) {
    const POSTI = [[-2.5, 0.1, 2.6], [2.6, 0.1, 2.6], [2.6, 0.1, -2.6], [-2.6, 0.1, -2.5], [1.5, 0.08, 1.2], [-2.6, 1.05, -1.2], [1.6, 0.85, -1.4], [-2.6, 0.15, 0.3], [0.5, 0.1, -2.7], [2.7, 0.1, 0.6]];
    const [x, y, z] = POSTI[Math.floor(Math.random() * POSTI.length)];
    bersaglio = new Group(); bersaglio.position.set(x, y, z);
    const pelle = mat(0xd9c3b0), vestito = mat(0x6b0f12);
    const corpo = new Mesh(new CylinderGeometry(0.06, 0.1, 0.22, 10), vestito); corpo.position.y = 0.11;
    const testa = new Mesh(new SphereGeometry(0.075, 12, 10), pelle); testa.position.y = 0.29;
    const occhi = [-0.025, 0.025].map((dx) => { const o = new Mesh(new SphereGeometry(0.012, 6, 6), new MeshBasicMaterial({ color: 0x000000 })); o.position.set(dx, 0.3, 0.065); return o; });
    bersaglio.add(corpo, testa, ...occhi);
    bersaglio.rotation.y = Math.random() * Math.PI * 2;
    bersaglio.scale.setScalar(1.4);
    scene.add(bersaglio);
    // area di tocco più grande dell'oggetto, così si prende anche col dito
    const area = new Mesh(new BoxGeometry(0.35, 0.45, 0.35), new MeshBasicMaterial({ visible: false }));
    area.position.y = 0.2; bersaglio.add(area);
    const trovato = () => { if (opts.onBersaglio) opts.onBersaglio(); };
    [corpo, testa, area].forEach((m) => toccabile(m, 'bersaglio', trovato));
  }

  // ---------- comandi: trascina per guardarti intorno, tocca per interagire ----------
  let yaw = 0.6, pitch = -0.15, giu = null, mosso = 0;
  const el = renderer.domElement;
  const ray = new Raycaster(); const ptr = new Vector2();
  const onDown = (e) => { giu = { x: e.clientX, y: e.clientY, yaw, pitch }; mosso = 0; try { el.setPointerCapture(e.pointerId); } catch (_) { /* ignora */ } };
  const onMove = (e) => {
    if (!giu) return;
    const dx = e.clientX - giu.x, dy = e.clientY - giu.y;
    mosso = Math.max(mosso, Math.abs(dx) + Math.abs(dy));
    yaw = giu.yaw + dx * 0.006;
    pitch = Math.max(-1.2, Math.min(0.9, giu.pitch + dy * 0.005));
  };
  const onUp = (e) => {
    if (!giu) return;
    giu = null;
    if (mosso > 10) return;
    const r = el.getBoundingClientRect();
    ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ptr, camera);
    ray.far = 6;
    const hit = ray.intersectObjects(tocchi, false)[0];
    if (hit) { const fn = azioni.get(hit.object); if (fn) fn(); }
  };
  el.addEventListener('pointerdown', onDown);
  el.addEventListener('pointermove', onMove);
  el.addEventListener('pointerup', onUp);
  el.addEventListener('pointercancel', () => { giu = null; });

  const onResize = () => { camera.aspect = W() / H(); camera.updateProjectionMatrix(); renderer.setSize(W(), H()); };
  window.addEventListener('resize', onResize);

  // ---------- ciclo ----------
  let vivo = true, raf = 0, prossimoGuizzo = 0;
  const loop = (t) => {
    if (!vivo) return;
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    for (let i = anim.length - 1; i >= 0; i--) if (anim[i](t)) anim.splice(i, 1);
    if (!buio) {
      // la lampadina ogni tanto sfarfalla
      if (t > prossimoGuizzo) { lampadina.intensity = Math.random() < 0.3 ? 0.4 : 4; prossimoGuizzo = t + 80 + Math.random() * (lampadina.intensity < 1 ? 120 : 2500); }
      fiammella.intensity = 1 + Math.sin(t / 90) * 0.25 + Math.random() * 0.15;
    } else if (bersaglio) {
      bersaglio.rotation.y += 0.002; // si muove appena. Brr.
    }
    renderer.render(scene, camera);
    raf = requestAnimationFrame(loop);
  };
  raf = requestAnimationFrame(loop);

  return {
    aperti: () => [...aperti],
    // posizione sullo schermo di un oggetto (serve per le prove automatiche)
    punto(spot) {
      const m = tocchi.find((x) => x.userData.spot === spot);
      if (!m) return null;
      camera.updateMatrixWorld();
      const v = m.getWorldPosition(m.position.clone()).project(camera);
      const r = el.getBoundingClientRect();
      return { x: r.left + (v.x + 1) / 2 * r.width, y: r.top + (1 - v.y) / 2 * r.height, davanti: v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 };
    },
    mira(spot) {
      const m = tocchi.find((x) => x.userData.spot === spot);
      if (!m) return;
      const w = m.getWorldPosition(m.position.clone());
      const dx = w.x - camera.position.x, dy = w.y - camera.position.y, dz = w.z - camera.position.z;
      yaw = Math.atan2(-dx, -dz); pitch = Math.atan2(dy, Math.hypot(dx, dz));
    },
    chiudi() {
      vivo = false; cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
      el.remove();
    },
  };
}
