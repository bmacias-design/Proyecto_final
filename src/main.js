

import './styles.css';
import * as THREE from 'three';
import { gsap } from 'gsap';


/* ---------------------------------------------------------
   1. CONFIGURACIÓN Y DATOS
--------------------------------------------------------- */
const CONFIG = {
  bpm: 132,
  cardCamPos: new THREE.Vector3(0, 2.8, 17.5),
  spaceCamPos: new THREE.Vector3(0, 3.1, 11.2),
  lookAt: new THREE.Vector3(0, 1.9, -1.5),
  cutoffCard: 340,
  cutoffSpace: 3400
};

const SCENE_OBJECTS = [
  {
    id: 'synth',
    tag: 'OBJETO 01 · SÍNTESIS ÁCIDA',
    title: 'Sintetizador Roland TB-303',
    desc: 'Diseñado originalmente en 1981 para acompañar guitarristas, su sonido resonante y líquido dio nacimiento al Acid House en Chicago y revolucionó la música electrónica de baile.',
    track: 'Phuture — Acid Trax (1987)',
    pos: new THREE.Vector3(-1.5, 1.35, -0.5),
    freq: 110
  },
  {
    id: 'turntable',
    tag: 'OBJETO 02 · CULTURA DJ',
    title: 'Tornamesas Technics SL-1200',
    desc: 'El estándar de oro en las cabinas de todo el mundo. Su motor de tracción directa permitió a los DJs dominar el beatmatching y mezclar discos de vinilo sin interrupciones.',
    track: 'Jeff Mills — The Bells (1996)',
    pos: new THREE.Vector3(1.6, 1.35, -0.4),
    freq: 146.83
  },
  {
    id: 'soundsystem',
    tag: 'OBJETO 03 · SUBGRAVES & RAVE',
    title: 'Muro de Bafles Soundsystem',
    desc: 'En los almacenes clandestinos de los años 90, las torres de subwoofers convertían las frecuencias bajas en una experiencia física colectiva que vibraba en el pecho.',
    track: 'Underworld — Born Slippy (1995)',
    pos: new THREE.Vector3(-5.8, 2.3, -1.8),
    freq: 65.41
  },
  {
    id: 'laser',
    tag: 'OBJETO 04 · VJING & SINESTESIA',
    title: 'Matriz Láser & Estrobo',
    desc: 'La iluminación sincronizada por código MIDI y DMX transforma la arquitectura industrial en un espacio inmersivo donde el sonido y la luz son uno mismo.',
    track: 'Chemical Brothers — Star Guitar (2002)',
    pos: new THREE.Vector3(0, 4.4, -2.5),
    freq: 220
  },
  {
    id: 'flyer',
    tag: 'OBJETO 05 · PISTA & SUBGÉNEROS',
    title: 'Pista Underground & Vasos del Rave',
    desc: 'Desde el House de Frankie Knuckles y el Techno de Detroit hasta el Trance, Drum & Bass y Ambient: la pista de baile es el punto de encuentro global.',
    track: 'Daft Punk — Around the World (1997)',
    pos: new THREE.Vector3(2.9, 0.25, 2.2),
    freq: 164.81
  }
];

// Ubicaciones de objetos tirados en el suelo
const CUP_LOCATIONS = [
  { x: -3.2, z: 2.8, tipped: false, red: true },
  { x: -2.8, z: 3.1, tipped: true, rot: 0.8, red: true },
  { x: 2.7, z: 2.3, tipped: false, red: false },
  { x: 3.1, z: 2.6, tipped: true, rot: -1.1, red: true },
  { x: -4.4, z: 4.5, tipped: true, rot: 2.1, red: false },
  { x: 4.6, z: 4.2, tipped: false, red: true },
  { x: 0.9, z: 4.9, tipped: true, rot: 0.4, red: true },
  { x: -1.6, z: 5.4, tipped: false, red: false },
  { x: 5.5, z: 1.5, tipped: true, rot: 1.5, red: true },
  { x: -5.8, z: 1.9, tipped: false, red: true }
];

const GLOW_LOCATIONS = [
  { x: -2.2, z: 2.4, rot: 0.5 },
  { x: 2.3, z: 2.1, rot: -0.7 },
  { x: -3.9, z: 3.7, rot: 1.2 },
  { x: 3.8, z: 3.5, rot: 0.2 },
  { x: 0.4, z: 3.8, rot: -1.4 },
  { x: -0.9, z: 4.6, rot: 0.9 },
  { x: 4.9, z: 2.9, rot: -0.3 },
  { x: -5.1, z: 2.7, rot: 1.8 },
  { x: 1.7, z: 5.5, rot: 0.6 },
  { x: -2.9, z: 5.8, rot: -0.9 }
];

/* ---------------------------------------------------------
   2. ESTADO GLOBAL
--------------------------------------------------------- */
const discoveredIds = new Set();
let isInsideSpace = false;
let isTransitioning = false;
let dropBoost = 0;

const mouse = { x: 0, y: 0 };
const smoothMouse = { x: 0, y: 0 };

// Referencias al DOM
const dom = {
  container: document.getElementById('webgl-container'),
  cardIntroLayer: document.getElementById('card-intro-layer'),
  cardFrameBox: document.getElementById('card-frame-box'),
  spaceUiLayer: document.getElementById('space-ui-layer'),
  hotspotsContainer: document.getElementById('hotspots-container'),
  objectModal: document.getElementById('object-modal'),
  setlistDrawer: document.getElementById('setlist-drawer'),
  setlistItems: document.getElementById('setlist-items'),
  setlistCounter: document.getElementById('setlist-counter'),
  audioIcon: document.getElementById('audio-icon'),
  dropFlash: document.getElementById('drop-flash')
};

/* ---------------------------------------------------------
   3. MOTOR DE AUDIO SINTETIZADO (WEB AUDIO API)
--------------------------------------------------------- */
class SynthAudioEngine {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
    this.masterGain = null;
    this.filter = null;
    this.stepInterval = null;
    this.step = 0;
    this.bpm = CONFIG.bpm;
  }

  init() {
    if (this.ctx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    this.ctx = new AudioContext();

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.25;

    this.filter = this.ctx.createBiquadFilter();
    this.filter.type = 'lowpass';
    this.filter.frequency.value = isInsideSpace ? 2800 : CONFIG.cutoffCard;
    this.filter.Q.value = 4;

    this.filter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  toggle() {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.isPlaying) this.stop();
    else this.start();
    return this.isPlaying;
  }

  start() {
    this.init();
    if (this.isPlaying) return;
    this.isPlaying = true;
    dom.audioIcon.textContent = '🔊';

    const stepTimeMs = (60 / this.bpm / 4) * 1000;
    const bassNotes = [55, 55, 65.41, 55, 73.42, 55, 82.41, 65.41];

    this.stepInterval = setInterval(() => {
      if (!this.isPlaying) return;
      const now = this.ctx.currentTime;

      // Bombo 4x4 (kick)
      if (this.step % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(140, now);
        osc.frequency.exponentialRampToValueAtTime(38, now + 0.14);

        gain.gain.setValueAtTime(0.95, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);

        osc.connect(gain);
        gain.connect(this.filter);
        osc.start(now);
        osc.stop(now + 0.23);
      }

      // Hi-hat abierto a contratiempo
      if (this.step % 4 === 2) {
        const bufferSize = this.ctx.sampleRate * 0.06;
        const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

        const noise = this.ctx.createBufferSource();
        noise.buffer = buffer;

        const hp = this.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 6500;

        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.22, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);

        noise.connect(hp);
        hp.connect(gain);
        gain.connect(this.filter);
        noise.start(now);
      }

      // Línea de bajo (acid/techno)
      const note = bassNotes[this.step % bassNotes.length];
      const bassOsc = this.ctx.createOscillator();
      const bassGain = this.ctx.createGain();
      bassOsc.type = 'sawtooth';
      bassOsc.frequency.setValueAtTime(note, now);

      bassGain.gain.setValueAtTime(0.22, now);
      bassGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

      bassOsc.connect(bassGain);
      bassGain.connect(this.filter);
      bassOsc.start(now);
      bassOsc.stop(now + 0.13);

      this.step = (this.step + 1) % 16;
    }, stepTimeMs);
  }

  stop() {
    this.isPlaying = false;
    clearInterval(this.stepInterval);
    dom.audioIcon.textContent = '🔇';
  }

  setCutoff(freq) {
    if (!this.filter || !this.ctx) return;
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, 0.15);
  }

  playPing(freq = 220) {
    if (!this.isPlaying || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 2, now + 0.25);

    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.32);
  }
}

const synthAudio = new SynthAudioEngine();

/* ---------------------------------------------------------
   4. ESCENA 3D
--------------------------------------------------------- */

/* 4.1 Renderer, cámara y materiales ------------------------ */
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x06070b);
scene.fog = new THREE.FogExp2(0x06070b, 0.032);

const camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 120);
camera.position.copy(CONFIG.cardCamPos);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
dom.container.appendChild(renderer.domElement);

const concreteMat = new THREE.MeshStandardMaterial({ color: 0x1e222b, roughness: 0.85, metalness: 0.15 });
const floorMat = new THREE.MeshStandardMaterial({ color: 0x11141c, roughness: 0.25, metalness: 0.55 });
const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x0b0d12, roughness: 0.4, metalness: 0.8 });

const cyanGlowMat = new THREE.MeshBasicMaterial({ color: 0x00f0ff });
const magentaGlowMat = new THREE.MeshBasicMaterial({ color: 0xff0055 });
const greenGlowMat = new THREE.MeshBasicMaterial({ color: 0x39ff14 });

/* 4.2 Estructura del warehouse ----------------------------- */
function buildWarehouse() {
  // Piso de concreto pulido
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(46, 54), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);

  // Cuadrícula sutil
  const gridHelper = new THREE.GridHelper(32, 32, 0x00f0ff, 0x172030);
  gridHelper.position.y = 0.01;
  gridHelper.material.opacity = 0.18;
  gridHelper.material.transparent = true;
  scene.add(gridHelper);

  // Paredes
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(36, 14, 0.6), concreteMat);
  backWall.position.set(0, 7, -8.5);
  backWall.receiveShadow = true;
  scene.add(backWall);

  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 14, 44), concreteMat);
  leftWall.position.set(-15, 7, 6);
  scene.add(leftWall);

  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 14, 44), concreteMat);
  rightWall.position.set(15, 7, 6);
  scene.add(rightWall);

  // Columnas y vigas
  for (let z = -6; z <= 14; z += 5) {
    [-11.5, 11.5].forEach((x) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 12, 0.75), concreteMat);
      col.position.set(x, 6, z);
      col.castShadow = true;
      scene.add(col);
    });

    const beam = new THREE.Mesh(new THREE.BoxGeometry(24, 0.45, 0.45), darkMetalMat);
    beam.position.set(0, 9.2, z);
    scene.add(beam);
  }
}

/* 4.3 Cabina del DJ (punto focal) -------------------------- */
let boothGroup;
let backdropRing;
let backdropInnerRing;

function buildDJBooth() {
  boothGroup = new THREE.Group();
  boothGroup.position.set(0, 0, -1.2);
  scene.add(boothGroup);

  // Tarima
  const stage = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 3.2), darkMetalMat);
  stage.position.y = 0.175;
  stage.receiveShadow = true;
  boothGroup.add(stage);

  // Mesa
  const djDesk = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.05, 1.25), darkMetalMat);
  djDesk.position.set(0, 0.85, 0.4);
  djDesk.castShadow = true;
  boothGroup.add(djDesk);

  // LED frontal
  const deskLed = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.08, 0.06), cyanGlowMat);
  deskLed.position.set(0, 1.15, 1.04);
  boothGroup.add(deskLed);

  // Sintetizador TB-303 (izquierda)
  const synthBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.12, 0.55),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.7, roughness: 0.3 })
  );
  synthBody.position.set(-1.45, 1.44, 0.45);
  synthBody.rotation.x = 0.12;
  boothGroup.add(synthBody);

  // Mixer central
  const mixer = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.14, 0.65), darkMetalMat);
  mixer.position.set(0, 1.45, 0.45);
  boothGroup.add(mixer);

  // Tornamesas (derecha)
  [1.15, 1.85].forEach((xOffset) => {
    const ttBase = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.52), darkMetalMat);
    ttBase.position.set(xOffset, 1.43, 0.45);
    boothGroup.add(ttBase);

    const platter = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.03, 24),
      new THREE.MeshStandardMaterial({ color: 0x090a0f, roughness: 0.2 })
    );
    platter.position.set(xOffset, 1.49, 0.45);
    boothGroup.add(platter);
  });

  // Pantalla visual trasera
  const backdropFrame = new THREE.Mesh(new THREE.BoxGeometry(6.8, 3.6, 0.25), darkMetalMat);
  backdropFrame.position.set(0, 2.7, -1.8);
  boothGroup.add(backdropFrame);

  backdropRing = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.05, 16, 48), magentaGlowMat);
  backdropRing.position.set(0, 2.7, -1.65);
  boothGroup.add(backdropRing);

  backdropInnerRing = new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.035, 16, 48), cyanGlowMat);
  backdropInnerRing.position.set(0, 2.7, -1.64);
  boothGroup.add(backdropInnerRing);
}

/* 4.4 Bocinas / soundsystem -------------------------------- */
const woofers = [];

function createSpeakerTower(x, z, rotY, stacks = 3) {
  const tower = new THREE.Group();
  tower.position.set(x, 0, z);
  tower.rotation.y = rotY;

  for (let i = 0; i < stacks; i++) {
    const yPos = 0.65 + i * 1.25;
    const box = new THREE.Mesh(new THREE.BoxGeometry(1.45, 1.18, 1.15), darkMetalMat);
    box.position.y = yPos;
    box.castShadow = true;
    tower.add(box);

    // Cono del subwoofer (vibra con el beat)
    const cone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.38, 0.16, 0.16, 24),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 })
    );
    cone.rotation.x = Math.PI / 2;
    cone.position.set(0, yPos, 0.56);
    tower.add(cone);
    woofers.push(cone);

    // Aro neón
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.41, 0.02, 12, 32),
      i % 2 === 0 ? cyanGlowMat : magentaGlowMat
    );
    ring.position.set(0, yPos, 0.58);
    tower.add(ring);
  }
  scene.add(tower);
}

function buildSpeakers() {
  createSpeakerTower(-5.2, -1.5, 0.35, 3);
  createSpeakerTower(-6.9, -0.4, 0.52, 2);
  createSpeakerTower(5.2, -1.5, -0.35, 3);
  createSpeakerTower(6.9, -0.4, -0.52, 2);
  createSpeakerTower(-8.8, 3.8, 0.85, 2);
  createSpeakerTower(8.8, 3.8, -0.85, 2);
}

/* 4.5 Vasos y glowsticks ----------------------------------- */
function buildFloorProps() {
  const redCupMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35, metalness: 0.05 });
  const whiteCupMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35 });

  CUP_LOCATIONS.forEach((c) => {
    const cup = new THREE.Mesh(
      new THREE.CylinderGeometry(0.09, 0.06, 0.22, 16, 1, true),
      c.red ? redCupMat : whiteCupMat
    );
    if (c.tipped) {
      cup.position.set(c.x, 0.075, c.z);
      cup.rotation.z = Math.PI / 2;
      cup.rotation.y = c.rot || 0;
    } else {
      cup.position.set(c.x, 0.11, c.z);
    }
    scene.add(cup);
  });

  const glowMaterials = [cyanGlowMat, magentaGlowMat, greenGlowMat];
  GLOW_LOCATIONS.forEach((g, idx) => {
    const stick = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8),
      glowMaterials[idx % glowMaterials.length]
    );
    stick.position.set(g.x, 0.018, g.z);
    stick.rotation.z = Math.PI / 2;
    stick.rotation.y = g.rot;
    scene.add(stick);
  });
}

/* 4.6 Luces, láseres y partículas -------------------------- */
const laserBeams = [];
let dustParticles;

function buildLightsAndFX() {
  scene.add(new THREE.AmbientLight(0x1e293b, 1.35));

  const cyanPointLight = new THREE.PointLight(0x00f0ff, 3.2, 24);
  cyanPointLight.position.set(-4.5, 4.5, 1.5);
  scene.add(cyanPointLight);

  const magentaPointLight = new THREE.PointLight(0xff0055, 3.2, 24);
  magentaPointLight.position.set(4.5, 4.5, 1.5);
  scene.add(magentaPointLight);

  const centerSpot = new THREE.SpotLight(0xffffff, 2.5, 28, Math.PI / 4, 0.5);
  centerSpot.position.set(0, 8.5, 3);
  centerSpot.target = boothGroup;
  scene.add(centerSpot);

  // Barra de láseres
  const laserBar = new THREE.Mesh(new THREE.BoxGeometry(5.5, 0.16, 0.16), darkMetalMat);
  laserBar.position.set(0, 4.6, -2.5);
  scene.add(laserBar);

  for (let i = -3; i <= 3; i++) {
    const beamGeo = new THREE.CylinderGeometry(0.015, 0.09, 18, 8);
    beamGeo.translate(0, -9, 0);
    const beamMat = new THREE.MeshBasicMaterial({
      color: i % 2 === 0 ? 0x00f0ff : 0xff0055,
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.set(i * 0.75, 4.55, -2.5);
    beam.rotation.x = 0.55;
    beam.rotation.z = i * 0.14;
    scene.add(beam);
    laserBeams.push({ mesh: beam, baseZ: i * 0.14 });
  }

  // Neblina / partículas
  const particleCount = 260;
  const particleGeo = new THREE.BufferGeometry();
  const positions = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount * 3; i += 3) {
    positions[i] = (Math.random() - 0.5) * 24;
    positions[i + 1] = Math.random() * 7.5;
    positions[i + 2] = (Math.random() - 0.5) * 22;
  }
  particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const particleMat = new THREE.PointsMaterial({
    color: 0x7dd3fc,
    size: 0.055,
    transparent: true,
    opacity: 0.45
  });
  dustParticles = new THREE.Points(particleGeo, particleMat);
  scene.add(dustParticles);
}

// Construir la escena (el orden importa: la cabina antes de las luces)
buildWarehouse();
buildDJBooth();
buildSpeakers();
buildFloorProps();
buildLightsAndFX();

/* ---------------------------------------------------------
   5. HOTSPOTS (+) PROYECTADOS DE 3D A 2D
--------------------------------------------------------- */
const hotspotElements = [];

SCENE_OBJECTS.forEach((obj) => {
  const btn = document.createElement('button');
  btn.className = 'hotspot-btn';
  btn.innerHTML = '<span>+</span><span class="hotspot-ring"></span>';
  btn.title = obj.title;
  btn.addEventListener('click', () => openObjectModal(obj, btn));
  dom.hotspotsContainer.appendChild(btn);
  hotspotElements.push({ obj, el: btn });
});

function updateHotspotsPosition() {
  hotspotElements.forEach(({ obj, el }) => {
    const projected = obj.pos.clone().project(camera);
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.display = projected.z < 1 ? 'flex' : 'none';
  });
}

/* ---------------------------------------------------------
   6. TRANSICIONES Y ENTRADA DEL USUARIO
--------------------------------------------------------- */
function enterSpace() {
  if (isInsideSpace || isTransitioning) return;
  isTransitioning = true;
  isInsideSpace = true;

  if (!synthAudio.isPlaying) synthAudio.start();
  synthAudio.setCutoff(CONFIG.cutoffSpace);

  gsap.to(dom.cardFrameBox, { scale: 2.6, duration: 0.9, ease: 'power3.inOut' });

  gsap.to(dom.cardIntroLayer, {
    opacity: 0,
    duration: 0.65,
    ease: 'power2.out',
    onComplete: () => {
      dom.cardIntroLayer.style.pointerEvents = 'none';
      dom.cardIntroLayer.style.display = 'none';
    }
  });

  gsap.to(camera.position, {
    x: CONFIG.spaceCamPos.x,
    y: CONFIG.spaceCamPos.y,
    z: CONFIG.spaceCamPos.z,
    duration: 1.15,
    ease: 'power3.inOut',
    onComplete: () => { isTransitioning = false; }
  });

  gsap.to(dom.spaceUiLayer, {
    opacity: 1,
    duration: 0.8,
    delay: 0.35,
    onStart: () => { dom.spaceUiLayer.style.pointerEvents = 'auto'; }
  });
}

function returnToCard() {
  if (!isInsideSpace || isTransitioning) return;
  isTransitioning = true;
  isInsideSpace = false;

  synthAudio.setCutoff(CONFIG.cutoffCard);

  gsap.to(dom.spaceUiLayer, {
    opacity: 0,
    duration: 0.45,
    onComplete: () => { dom.spaceUiLayer.style.pointerEvents = 'none'; }
  });

  dom.cardIntroLayer.style.display = 'flex';
  gsap.to(dom.cardIntroLayer, {
    opacity: 1,
    duration: 0.7,
    delay: 0.25,
    onComplete: () => { dom.cardIntroLayer.style.pointerEvents = 'auto'; }
  });

  gsap.to(dom.cardFrameBox, { scale: 1, duration: 0.9, ease: 'power3.out' });

  gsap.to(camera.position, {
    x: CONFIG.cardCamPos.x,
    y: CONFIG.cardCamPos.y,
    z: CONFIG.cardCamPos.z,
    duration: 1.1,
    ease: 'power3.inOut',
    onComplete: () => { isTransitioning = false; }
  });
}

function isAnyPanelOpen() {
  return !dom.objectModal.classList.contains('hidden') ||
         !dom.setlistDrawer.classList.contains('hidden');
}

// Scroll (rueda del mouse)
window.addEventListener('wheel', (e) => {
  if (isAnyPanelOpen()) return;
  if (e.deltaY > 25 && !isInsideSpace) enterSpace();
  else if (e.deltaY < -35 && isInsideSpace) returnToCard();
}, { passive: true });

// Swipe táctil
let touchStartY = 0;
window.addEventListener('touchstart', (e) => {
  touchStartY = e.touches[0].clientY;
}, { passive: true });

window.addEventListener('touchend', (e) => {
  const deltaY = touchStartY - e.changedTouches[0].clientY;
  if (deltaY > 45 && !isInsideSpace) enterSpace();
  if (deltaY < -45 && isInsideSpace) returnToCard();
}, { passive: true });

// Botones de entrada / salida
document.getElementById('enter-club-btn').addEventListener('click', enterSpace);
document.getElementById('back-to-card-btn').addEventListener('click', returnToCard);

// Parallax con el mouse
window.addEventListener('mousemove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
});

/* ---------------------------------------------------------
   7. MODALES, SETLIST Y EFECTO DROP
--------------------------------------------------------- */
function openObjectModal(obj, btnEl) {
  discoveredIds.add(obj.id);
  btnEl.classList.add('discovered');
  dom.setlistCounter.textContent = `${discoveredIds.size}/5 Setlist`;

  document.getElementById('modal-tag').textContent = obj.tag;
  document.getElementById('modal-title').textContent = obj.title;
  document.getElementById('modal-desc').textContent = obj.desc;
  document.getElementById('modal-track').textContent = obj.track;

  dom.objectModal.classList.remove('hidden');
  dom.objectModal.classList.add('flex');
  synthAudio.playPing(obj.freq);
}

function closeObjectModal() {
  dom.objectModal.classList.add('hidden');
  dom.objectModal.classList.remove('flex');
}

function openSetlistDrawer() {
  dom.setlistItems.innerHTML = '';
  SCENE_OBJECTS.forEach((obj, i) => {
    const found = discoveredIds.has(obj.id);
    const li = document.createElement('li');
    li.className = `p-3 rounded-lg border flex items-center justify-between ${
      found
        ? 'bg-cyan-500/15 border-cyan-400/40 text-white'
        : 'bg-slate-950/60 border-white/10 text-slate-500'
    }`;
    li.innerHTML = `
      <span>0${i + 1}. ${found ? obj.track : 'Objeto sin explorar (+)'}</span>
      <span>${found ? '✅' : '🔒'}</span>
    `;
    dom.setlistItems.appendChild(li);
  });
  dom.setlistDrawer.classList.remove('hidden');
  dom.setlistDrawer.classList.add('flex');
}

function closeSetlistDrawer() {
  dom.setlistDrawer.classList.add('hidden');
  dom.setlistDrawer.classList.remove('flex');
}

function triggerDropEffect() {
  dropBoost = 1.0;
  gsap.fromTo(dom.dropFlash, { opacity: 0.85 }, { opacity: 0, duration: 0.65, ease: 'power2.out' });
  synthAudio.playPing(110);
}

const toggleAudioUI = () => synthAudio.toggle();

document.getElementById('close-modal-btn').addEventListener('click', closeObjectModal);
document.getElementById('toggle-setlist-btn').addEventListener('click', openSetlistDrawer);
document.getElementById('footer-setlist-btn').addEventListener('click', openSetlistDrawer);
document.getElementById('close-setlist-btn').addEventListener('click', closeSetlistDrawer);
document.getElementById('trigger-drop-btn').addEventListener('click', triggerDropEffect);
document.getElementById('audio-toggle-btn').addEventListener('click', toggleAudioUI);
document.getElementById('footer-mute-btn').addEventListener('click', toggleAudioUI);

window.addEventListener('keydown', (e) => {
  if (e.code === 'Escape') {
    closeObjectModal();
    closeSetlistDrawer();
  } else if (e.code === 'Space' && isInsideSpace) {
    e.preventDefault();
    triggerDropEffect();
  } else if (e.key.toLowerCase() === 's' && isInsideSpace) {
    openSetlistDrawer();
  } else if (e.key.toLowerCase() === 'm') {
    toggleAudioUI();
  }
});

/* ---------------------------------------------------------
   8. BUCLE DE ANIMACIÓN Y RESIZE
--------------------------------------------------------- */
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const t = clock.getElapsedTime();

  // Suavizado del parallax
  smoothMouse.x += (mouse.x - smoothMouse.x) * 0.06;
  smoothMouse.y += (mouse.y - smoothMouse.y) * 0.06;

  if (!isTransitioning) {
    const basePos = isInsideSpace ? CONFIG.spaceCamPos : CONFIG.cardCamPos;
    const rangeX = isInsideSpace ? 1.5 : 0.95;
    const rangeY = isInsideSpace ? 0.75 : 0.45;
    camera.position.x = basePos.x + smoothMouse.x * rangeX;
    camera.position.y = basePos.y + smoothMouse.y * rangeY;
  }

  // Parallax del marco HTML de la carta
  if (!isInsideSpace) {
    dom.cardFrameBox.style.transform =
      `translate3d(${smoothMouse.x * -14}px, ${smoothMouse.y * 10}px, 0) ` +
      `rotateY(${smoothMouse.x * 6}deg) rotateX(${smoothMouse.y * 5}deg)`;
  }

  camera.lookAt(CONFIG.lookAt);

  // Subwoofers vibrando al ritmo del BPM
  const beatPulse = Math.pow(Math.abs(Math.sin(t * (CONFIG.bpm / 60) * Math.PI)), 6);
  woofers.forEach((cone) => {
    cone.position.z = 0.56 + beatPulse * 0.045;
  });

  // Aros detrás del DJ
  backdropRing.rotation.z = t * 0.35;
  backdropInnerRing.rotation.z = -t * 0.6;

  // Láseres
  dropBoost = Math.max(0, dropBoost - 0.02);
  laserBeams.forEach((b, idx) => {
    b.mesh.rotation.z = b.baseZ + Math.sin(t * (1.8 + dropBoost * 4) + idx) * 0.28;
    b.mesh.material.opacity = 0.2 + beatPulse * 0.16 + dropBoost * 0.35;
  });

  // Partículas
  dustParticles.rotation.y = t * 0.03;

  updateHotspotsPosition();
  renderer.render(scene, camera);
}

animate();
