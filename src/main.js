import './styles.css';
import * as THREE from 'three';
import { gsap } from 'gsap';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* ------------------------------------------------------------------ *
 *  CONFIG
 * ------------------------------------------------------------------ */
const CONFIG = {
  bpm: 132,
  cutoffCard: 340,
  cutoffSpace: 3400,
  holdSeconds: 1.3,
  fov: 48,
  fill: 0.95, // escena 2: 1 = la cara del casco llena justo el alto de la pantalla
  clicksToFlip: 30, // clics sobre Marshmello para pasar a la escena 3
  holdToContinue: 6 // segundos manteniendo presionado en la escena 3 para pasar a la 4
};

const MODELS = {
  marshmello: { url: '/modelos/marshmello_helmet.glb', height: 10 },
  // gap = separación entre cascos (fracción de su ancho) · faceYaw = ajuste manual de giro (radianes)
  daftPunk: { url: '/modelos/daft_punk.glb', height: 8, gap: 0.6, faceYaw: 0 },
  skrillex: { urls: ['/modelos/skrillex.glb', '/modelos/skrillex_-_vj_-_flash_warning.glb'] }
};

// Los ojos X y la sonrisa son huecos del casco; con esto brillan en neón por dentro.
// Pon false si los quieres negros, como el casco original.
const GLOW_FACE = true;

const COLORS = {
  eyes: 0x00f0ff,
  blue: 0x2d6bff,
  pink: 0xff2d95,
  red: 0xff1428,
  deepBlue: 0x1030ff,
  shellWhite: 0xf1f3f8,
  shellBlack: 0x050507
};

/* ------------------------------------------------------------------ *
 *  ESTADO
 * ------------------------------------------------------------------ */
let isInsideSpace = false;
let isTransitioning = false;
let helmetReady = false;
let duoReady = false;
let userMuted = false;
let holdTween = null;
let holdDownAt = 0;
let holdDownOnCard = false;
let holdStartPos = { x: 0, y: 0 };
let flipTarget = 0;
let hoveringHelmet = false;

// Escena 3: intercambio de cabezas al arrastrar
let duoSwapping = false;
let duoSwapDir = 1;
let duoSwapTl = null;
let duoClock = 0; // reloj propio de la escena 3 (se frena en cámara lenta)
let duoLastMix = -1;
let duoLastDark = -1;
let duoFinaleTl = null;
let skrFailed = false;
let skrErrorEl = null;
let skrMixer = null; // animación del modelo de Skrillex (escena 4)
const skrFit = { w: 27, h: 11 };
const duoHold = { active: false, t0: 0, x: 0, y: 0, stopRiser: null };
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0); // plano al que "apunta" el cursor
const aimPoint = new THREE.Vector3();
const duoDrag = { active: false, moved: false, startX: 0 };

let stage = 1; // 1 = Marshmello · 2 = Daft Punk
let stageLocked = false; // true mientras ocurre la inversión / el crecimiento
let clickCount = 0;

const state = {
  intro: 0,
  introTarget: 0,
  hold: 0,
  flip: 0,
  zoom: 3.2, // acercamiento de entrada (escena 2)
  duoZoom: 1, // acercamiento de entrada (escena 3)
  punch: 0.8,
  dropPunch: 1,
  grow: 1, // Marshmello crece al completar los clics
  dropBoost: 0,
  hover: 0,
  flash: 0,
  charge: 0, // 0 → 1 según los clics
  slow: 0, // cámara lenta durante el intercambio (0 → 1)
  slowDrag: 0, // cámara lenta mientras se arrastra
  dragX: 0, // arrastre horizontal normalizado (-1 → 1)
  swapP: 0, // progreso global del intercambio (para la cámara)
  bgMix: 0, // 0 = azul izquierda / rojo derecha · 1 = al revés
  holdP: 0, // progreso del clic sostenido (0 → 1) en la escena 3
  duoScale: 1, // las cabezas se agrandan / achican en el final de la escena 3
  duoYOff: 0, // las cabezas se deslizan hacia abajo
  duoDark: 0, // el fondo de la escena 3 se vuelve negro
  skrPunch: 1, // entrada de Skrillex (escena 4)
  skrZoom: 1
};

const mouse = { x: 0, y: 0 };
const smoothMouse = { x: 0, y: 0 };
const keyRot = { x: 0, y: 0 };
const shake = { x: 0, y: 0 };
const faceFit = { cy: 0, front: 3.6, h: 7.4 };
const duoFit = { w: 19, h: 8 };

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

const dom = {
  container: document.getElementById('webgl-container'),
  cardIntroLayer: document.getElementById('card-intro-layer'),
  tarotCardWrap: document.getElementById('tarot-card-wrap'),
  tarotCard: document.getElementById('tarot-card'),
  cardHeading: document.getElementById('card-heading'),
  cardMeaning: document.getElementById('card-meaning'),
  introControls: document.getElementById('card-intro-controls'),
  scrollHint: document.getElementById('scroll-hint'),
  holdProgress: document.getElementById('hold-progress'),
  spaceUiLayer: document.getElementById('space-ui-layer'),
  backBtn: document.getElementById('back-to-card-btn'),
  audioToggleButton: document.getElementById('audio-toggle-btn'),
  audioIcon: document.getElementById('audio-icon'),
  dropFlash: document.getElementById('drop-flash'),
  sceneWipe: document.getElementById('scene-wipe')
};

const holdFill = dom.holdProgress.querySelector('span');

// Textos que se quitan de la portada
const REMOVE_TEXTS = ['ahora cambiamos de planes', 'el arte de mezclar', 'la noche comienza cuando la aguja toca el primer beat'];
const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z ]/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
document.querySelectorAll('#card-intro-layer :is(h1, h2, h3, h4, p, span, small)').forEach((el) => {
  const text = plain(el.textContent);
  if (REMOVE_TEXTS.some((t) => text.includes(t))) el.remove();
});

// Estado inicial de la portada
gsap.set(dom.tarotCardWrap, { scale: 0.035, filter: 'grayscale(1)' });
gsap.set(dom.tarotCard, { transformPerspective: 900 });
gsap.set(dom.cardHeading, { autoAlpha: 0, y: 10 });
gsap.set(dom.cardMeaning, { autoAlpha: 0, y: 18 });
gsap.set(dom.introControls, { autoAlpha: 0 });
gsap.set(dom.spaceUiLayer, { autoAlpha: 0 });

// Pista + barra de progreso del clic sostenido (escena 3)
const duoHud = document.createElement('div');
duoHud.id = 'duo-hud';
duoHud.innerHTML = `
  <div id="duo-hold" aria-hidden="true"><span></span></div>`;
document.body.appendChild(duoHud);
gsap.set(duoHud, { autoAlpha: 0 });
const duoHoldBar = duoHud.querySelector('#duo-hold');
const duoHoldFill = duoHoldBar.querySelector('span');

// Cuando aparece el texto, la carta se desplaza a la izquierda y el texto queda a su derecha.
// textY es un porcentaje (yPercent de GSAP) para centrar el texto verticalmente.
const introLayout = { cardX: 0, textX: 0, textY: -50 };
function layoutIntro() {
  if (window.innerWidth <= 650) {
    introLayout.cardX = 0;
    introLayout.textX = 0;
    introLayout.textY = 0;
    return;
  }
  const cw = dom.tarotCardWrap.offsetWidth;
  const tw = dom.cardMeaning.offsetWidth;
  const gap = 56;
  const group = cw + gap + tw;
  introLayout.cardX = -group / 2 + cw / 2;
  introLayout.textX = -group / 2 + cw + gap;
  introLayout.textY = -50;
}
layoutIntro();
window.addEventListener('resize', layoutIntro);

/* ------------------------------------------------------------------ *
 *  AUDIO (sintetizador Web Audio: música + SFX)
 * ------------------------------------------------------------------ */
class SynthAudioEngine {
  constructor() {
    this.ctx = null;
    this.isPlaying = false;
    this.masterGain = null;
    this.filter = null;
    this.stepInterval = null;
    this.step = 0;
    this.t0 = 0;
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
    this.filter.frequency.value = CONFIG.cutoffCard;
    this.filter.Q.value = 4;
    this.filter.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  // Se llama dentro de un gesto del usuario (pointerdown / keydown) para desbloquear el audio
  prime() {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }

  start() {
    this.prime();
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.t0 = this.ctx.currentTime;
    dom.audioIcon.textContent = '🔊';

    const t = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(t);
    this.masterGain.gain.setTargetAtTime(0.25, t, 0.03);

    // Cada paso programa el siguiente, así el tempo puede cambiar mientras suena
    const tick = () => {
      if (!this.isPlaying) return;
      const now = this.ctx.currentTime;
      const id = !isInsideSpace && !isTransitioning ? 0 : stage;
      const s = this.step % 16;
      const bar = Math.floor(this.step / 16);
      if (id === 0) this.beatCard(now, s, bar);
      else if (id === 1) this.beatMarshmello(now, s, bar);
      else if (id === 2) this.beatDaftPunk(now, s, bar);
      else this.beatSkrillex(now, s, bar);
      this.step = (this.step + 1) % 64;
      this.stepInterval = setTimeout(tick, (60 / this.bpm / 4) * 1000);
    };
    tick();
  }

  /* ---- Instrumentos ---- */
  kick(now, vol = 0.95) {
    this.tone(now, 'sine', 140, 0.22, vol, 38);
  }

  tone(now, type, freq, dur, vol, slideTo = null, attack = 0.004) {
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur * 0.65);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + attack);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(this.filter);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(now, dur, vol, type, freq) {
    if (!this.noiseBuffer) {
      this.noiseBuffer = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(f);
    f.connect(gain);
    gain.connect(this.filter);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  chord(now, freqs, dur, vol, attack = 0.01) {
    freqs.forEach((f) => {
      this.tone(now, 'sawtooth', f * 0.996, dur, vol, null, attack);
      this.tone(now, 'sawtooth', f * 1.004, dur, vol, null, attack);
    });
  }

  // Bajo "wobble": el filtro se abre y se cierra rápido
  wobble(now, freq, dur, rate) {
    const osc = this.ctx.createOscillator();
    const lfo = this.ctx.createOscillator();
    const depth = this.ctx.createGain();
    const f = this.ctx.createBiquadFilter();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.value = freq;
    f.type = 'lowpass';
    f.Q.value = 12;
    f.frequency.value = 900;
    lfo.frequency.value = rate;
    depth.gain.value = 750;
    lfo.connect(depth);
    depth.connect(f.frequency);
    gain.gain.setValueAtTime(0.38, now);
    gain.gain.setValueAtTime(0.38, now + dur * 0.8);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(f);
    f.connect(gain);
    gain.connect(this.filter);
    osc.start(now);
    lfo.start(now);
    osc.stop(now + dur + 0.02);
    lfo.stop(now + dur + 0.02);
  }

  /* ---- Portada: ambiente tranquilo ---- */
  beatCard(now, s, bar) {
    const notes = [220, 261.63, 329.63, 392];
    if (s === 0) {
      this.kick(now, 0.5);
      this.chord(now, bar % 2 ? [174.61, 220, 261.63] : [220, 261.63, 329.63], 1.8, 0.05, 0.4);
    }
    if (s % 4 === 2) this.tone(now, 'sine', notes[(s >> 2) % 4] * 2, 0.4, 0.12);
  }

  /* ---- Marshmello: estilo future bass, acordes brillantes ---- */
  beatMarshmello(now, s, bar) {
    const chords = [[349.23, 440, 523.25], [392, 493.88, 587.33], [329.63, 392, 493.88], [440, 523.25, 659.25]];
    const c = chords[bar % 4];
    if (s === 0 || s === 7 || s === 10) this.kick(now);
    if (s === 4 || s === 12) this.noise(now, 0.16, 0.4, 'bandpass', 1800);
    if (s % 2 === 0) this.noise(now, 0.04, 0.14, 'highpass', 7000);
    if ([0, 3, 6, 10, 13].includes(s)) {
      this.chord(now, c, 0.24, 0.07);
      this.tone(now, 'sine', c[0] / 4, 0.28, 0.45);
    }
    if ([2, 8, 11, 14].includes(s)) this.tone(now, 'triangle', c[(s >> 1) % 3] * 2, 0.16, 0.18);
  }

  /* ---- Daft Punk: estilo french house, bajo funky ---- */
  beatDaftPunk(now, s, bar) {
    const root = [110, 130.81, 98, 123.47][bar % 4];
    if (s % 4 === 0) this.kick(now);
    if (s % 4 === 2) this.noise(now, 0.12, 0.24, 'highpass', 6000);
    if (s === 4 || s === 12) this.noise(now, 0.12, 0.35, 'bandpass', 1500);
    const line = { 0: 1, 3: 1, 6: 2, 7: 1.5, 10: 1, 11: 2, 14: 1.33 };
    if (line[s]) this.tone(now, 'square', (root / 2) * line[s], 0.13, 0.2);
    if (s === 2 || s === 5 || s === 10 || s === 13) this.chord(now, [root * 2, root * 2.4, root * 3], 0.1, 0.06);
  }

  /* ---- Skrillex: estilo dubstep, medio tiempo y wobble ---- */
  beatSkrillex(now, s, bar) {
    const step = 60 / this.bpm / 4;
    if (s === 0 || (s === 10 && bar % 2)) this.kick(now, 1);
    if (s === 8) {
      this.noise(now, 0.28, 0.7, 'bandpass', 1900);
      this.tone(now, 'triangle', 210, 0.18, 0.5, 110);
    }
    if (s % 2 === 0) this.noise(now, 0.035, 0.13, 'highpass', 8000);
    if (s === 0) this.wobble(now, 55, step * 4, this.bpm / 30);
    if (s === 4) this.wobble(now, 65.41, step * 3.5, this.bpm / 15);
    if (s === 10) this.wobble(now, 49, step * 3, this.bpm / 20);
    if (s === 13 || s === 14) this.wobble(now, 82.41, step, this.bpm / 7.5);
    if (bar % 2 && (s === 6 || s === 15)) this.tone(now, 'square', 1400, 0.14, 0.12, 300);
  }

  stop() {
    if (!this.isPlaying) return;
    this.isPlaying = false;
    clearTimeout(this.stepInterval);
    // Fade corto para que no haya "pop" al silenciar
    const t = this.ctx.currentTime;
    this.masterGain.gain.cancelScheduledValues(t);
    this.masterGain.gain.setTargetAtTime(0, t, 0.03);
    dom.audioIcon.textContent = '🔇';
  }

  // Cambia el tempo sin que brinque el pulso visual
  setBpm(bpm) {
    if (this.isPlaying && this.ctx) {
      const t = this.ctx.currentTime;
      this.t0 = t - ((t - this.t0) * this.bpm) / bpm;
    }
    this.bpm = bpm;
  }

  setCutoff(freq, timeConstant = 0.15) {
    if (!this.filter || !this.ctx) return;
    this.filter.frequency.setTargetAtTime(freq, this.ctx.currentTime, timeConstant);
  }

  // SFX: ping al hacer clic en el casco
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

  // SFX: el "drop" (barrido ascendente + golpe grave)
  playDrop() {
    if (!this.isPlaying || !this.ctx) return;
    const now = this.ctx.currentTime;

    const sweep = this.ctx.createOscillator();
    const sweepGain = this.ctx.createGain();
    sweep.type = 'sawtooth';
    sweep.frequency.setValueAtTime(90, now);
    sweep.frequency.exponentialRampToValueAtTime(1400, now + 0.35);
    sweepGain.gain.setValueAtTime(0.0001, now);
    sweepGain.gain.exponentialRampToValueAtTime(0.25, now + 0.3);
    sweepGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
    sweep.connect(sweepGain);
    sweepGain.connect(this.masterGain);
    sweep.start(now);
    sweep.stop(now + 0.45);

    const boom = this.ctx.createOscillator();
    const boomGain = this.ctx.createGain();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(110, now + 0.4);
    boom.frequency.exponentialRampToValueAtTime(30, now + 1.1);
    boomGain.gain.setValueAtTime(0.0001, now + 0.4);
    boomGain.gain.exponentialRampToValueAtTime(1.0, now + 0.42);
    boomGain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    boom.connect(boomGain);
    boomGain.connect(this.masterGain);
    boom.start(now + 0.4);
    boom.stop(now + 1.25);
  }

  // SFX: riser largo que acompaña el crecimiento de Marshmello
  playRiser(duration = 1.8) {
    if (!this.isPlaying || !this.ctx) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(70, now);
    osc.frequency.exponentialRampToValueAtTime(1800, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.22, now + duration * 0.9);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.1);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.12);
  }

  // SFX: riser que sube mientras se mantiene presionado; devuelve una función para cortarlo
  startHoldRiser(duration = 6) {
    if (!this.isPlaying || !this.ctx) return null;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(60, now);
    osc.frequency.exponentialRampToValueAtTime(1500, now + duration);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.14, now + duration * 0.95);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.2);
    return () => {
      const t = this.ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(Math.max(gain.gain.value, 0.0001), t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
        osc.stop(t + 0.15);
      } catch (err) { /* ya detenido */ }
    };
  }

  // Pulso de 0 a 1 sincronizado (aprox.) con el bombo
  beatPulse(fallbackTime) {
    const t = this.isPlaying && this.ctx ? this.ctx.currentTime - this.t0 : fallbackTime;
    const phase = (((t * this.bpm) / 60) % 1 + 1) % 1;
    return Math.exp(-phase * 5);
  }
}

const synthAudio = new SynthAudioEngine();

/* ---- Tecla C: el ritmo se va alentando ---- */
const MIN_BPM = 45;
const MAX_BPM = 230;
const SCENE_BPM = [100, 128, 123, 140]; // portada, Marshmello, Daft Punk, Skrillex
const tempoCtl = { bpm: CONFIG.bpm, target: CONFIG.bpm };

function slideRhythm(factor) {
  tempoCtl.target = clamp(tempoCtl.target * factor, MIN_BPM, MAX_BPM);
  gsap.to(tempoCtl, {
    bpm: tempoCtl.target,
    duration: factor < 1 ? 3 : 1, // frena poco a poco, acelera rápido
    ease: 'sine.out',
    overwrite: true,
    onUpdate: () => synthAudio.setBpm(tempoCtl.bpm)
  });
}

function slowRhythm() {
  // En la escena 4 frena a la mitad la animación acelerada por los clics
  if (stage === 3) {
    gsap.to(skrFx, { speed: Math.max(0.15, skrFx.speed * 0.5), duration: 2, ease: 'power2.out', overwrite: true });
  }
  slideRhythm(0.75);
}

function setSceneRhythm(id) {
  gsap.killTweensOf(tempoCtl);
  tempoCtl.bpm = SCENE_BPM[id];
  tempoCtl.target = SCENE_BPM[id];
  synthAudio.setBpm(SCENE_BPM[id]);
  synthAudio.step = 0;
}


function toggleMute() {
  if (synthAudio.isPlaying) {
    userMuted = true;
    synthAudio.stop();
  } else {
    userMuted = false;
    synthAudio.start();
  }
}

dom.audioToggleButton.addEventListener('click', (e) => {
  e.stopPropagation();
  toggleMute();
});

/* ------------------------------------------------------------------ *
 *  ESCENA THREE.JS
 * ------------------------------------------------------------------ */
const scene = new THREE.Scene();
const BG_DARK = new THREE.Color(0x07080c);
scene.background = BG_DARK;

const camera = new THREE.PerspectiveCamera(CONFIG.fov, window.innerWidth / window.innerHeight, 0.1, 160);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
dom.container.appendChild(renderer.domElement);

/* ---- Reflejos: estudio blanco (escena 2) y mezcla rojo/azul (escena 3) ---- */
const pmrem = new THREE.PMREMGenerator(renderer);
const studioEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

// Paleta de la escena 3: azul y rojo intensos (muy saturados) pero oscuros / bajos
const DUO = {
  blue: new THREE.Color('#0b1fd0'),
  red: new THREE.Color('#c2051b'),
  blueDeep: new THREE.Color('#040a6a'),
  redDeep: new THREE.Color('#620210'),
  mid: new THREE.Color('#12042e'),
  blueLight: new THREE.Color('#1f3bff'),
  redLight: new THREE.Color('#ff1a30')
};

// flip = true intercambia los lados de azul y rojo (lo que reflejan los cascos)
function makeDuoEnvironment(flip = false) {
  const env = new THREE.Scene();
  env.background = new THREE.Color(0x07030f);
  const panel = (w, h, x, y, z, r, g, b) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b), side: THREE.DoubleSide })
    );
    m.position.set(x, y, z);
    m.lookAt(0, 0, 0);
    env.add(m);
  };
  const BL = [0.03, 0.09, 2.2];
  const RD = [2.2, 0.03, 0.06];
  const L = flip ? RD : BL;
  const R = flip ? BL : RD;
  panel(14, 16, -9, 0, 0, ...L);
  panel(14, 16, 9, 0, 0, ...R);
  panel(9, 14, -5, 1, 9, L[0] * 0.8, L[1] * 0.8, L[2] * 0.8);
  panel(9, 14, 5, 1, 9, R[0] * 0.8, R[1] * 0.8, R[2] * 0.8);
  panel(16, 5, 0, 9, 2, 0.8, 0.7, 0.9); // luz suave arriba
  return pmrem.fromScene(env, 0.02).texture;
}
const duoEnvA = makeDuoEnvironment(false);
const duoEnvB = makeDuoEnvironment(true);

scene.environment = studioEnv;
if ('environmentIntensity' in scene) scene.environmentIntensity = 0.55;

/* ---- Fondo de la escena 3: mezcla de rojo con azul intenso ---- */
const duoBgCanvas = document.createElement('canvas');
duoBgCanvas.width = 512;
duoBgCanvas.height = 512;
const duoBackground = new THREE.CanvasTexture(duoBgCanvas);
if ('colorSpace' in duoBackground) duoBackground.colorSpace = THREE.SRGBColorSpace;
duoBackground.wrapS = THREE.MirroredRepeatWrapping; // permite desplazar el fondo (parallax)
duoBackground.wrapT = THREE.MirroredRepeatWrapping;

const cssRgba = (c, a = 1) => {
  const h = c.getHex();
  return `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${a})`;
};
const _cA = new THREE.Color();
const _cB = new THREE.Color();
const _cC = new THREE.Color();
const _cD = new THREE.Color();

// mix 0: azul a la izquierda y rojo a la derecha · mix 1: intercambiados
function drawDuoBackground(mix, dark = 0) {
  const W = duoBgCanvas.width;
  const H = duoBgCanvas.height;
  const ctx = duoBgCanvas.getContext('2d');
  const left = _cA.lerpColors(DUO.blue, DUO.red, mix);
  const right = _cB.lerpColors(DUO.red, DUO.blue, mix);
  const leftDeep = _cC.lerpColors(DUO.blueDeep, DUO.redDeep, mix);
  const rightDeep = _cD.lerpColors(DUO.redDeep, DUO.blueDeep, mix);

  ctx.globalCompositeOperation = 'source-over';
  const lin = ctx.createLinearGradient(0, 0, W, H);
  lin.addColorStop(0, cssRgba(leftDeep));
  lin.addColorStop(0.5, cssRgba(DUO.mid));
  lin.addColorStop(1, cssRgba(rightDeep));
  ctx.fillStyle = lin;
  ctx.fillRect(0, 0, W, H);

  ctx.globalCompositeOperation = 'screen';
  const gl = ctx.createRadialGradient(W * 0.1, H * 0.2, 0, W * 0.1, H * 0.2, W * 0.75);
  gl.addColorStop(0, cssRgba(left, 0.6));
  gl.addColorStop(1, cssRgba(left, 0));
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, W, H);

  const gr = ctx.createRadialGradient(W * 0.9, H * 0.85, 0, W * 0.9, H * 0.85, W * 0.75);
  gr.addColorStop(0, cssRgba(right, 0.6));
  gr.addColorStop(1, cssRgba(right, 0));
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, W, H);

  // Oscurecimiento final: el fondo se vuelve negro
  if (dark > 0) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(0,0,0,${dark})`;
    ctx.fillRect(0, 0, W, H);
  }

  duoBackground.needsUpdate = true;
}
drawDuoBackground(0);

/* ---- Materiales propios (no los del modelo) ---- */
const shellMat = new THREE.MeshPhysicalMaterial({
  color: COLORS.shellWhite,
  roughness: 0.28,
  metalness: 0.0,
  clearcoat: 1,
  clearcoatRoughness: 0.12,
  envMapIntensity: 0.9
});

// Placa del fondo: se ve a través de los huecos de ojos y boca
const visorMat = new THREE.MeshPhysicalMaterial({
  color: 0x020204,
  roughness: 0.06,
  metalness: 0.2,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
  envMapIntensity: 1.2,
  emissive: new THREE.Color(COLORS.eyes),
  emissiveIntensity: 1
});

const goldMat = new THREE.MeshPhysicalMaterial({
  color: 0xd9a21b, metalness: 1, roughness: 0.24, clearcoat: 0.6, clearcoatRoughness: 0.15, envMapIntensity: 1.5
});
const silverMat = new THREE.MeshPhysicalMaterial({
  color: 0xd3d8e2, metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.12, envMapIntensity: 1.5
});
const darkPartMat = new THREE.MeshStandardMaterial({
  color: 0x0b0c10, metalness: 0.7, roughness: 0.3, envMapIntensity: 1.2
});
const duoVisorMat = new THREE.MeshPhysicalMaterial({
  color: 0x05060c, metalness: 1, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2
});

/* ---- Contenedores de cada escena ---- */
const helmetPivot = new THREE.Group(); // Marshmello
scene.add(helmetPivot);

const duoGroup = new THREE.Group(); // Daft Punk
duoGroup.visible = false;
scene.add(duoGroup);
const duoPivots = [];

/* ---- Luces ---- */
const hemiLight = new THREE.HemisphereLight(0xdfe8ff, 0x1a1030, 0.35);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
keyLight.position.set(0, 6, 12);
scene.add(keyLight);

const lightA = new THREE.PointLight(COLORS.blue, 2.2, 0, 0);
const lightB = new THREE.PointLight(COLORS.pink, 2.2, 0, 0);
scene.add(lightA, lightB);

/* ---- Resplandor de fondo ---- */
function makeGlowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

const glowTexture = makeGlowTexture();

function makeBackGlow(x, color, scale = 34) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture,
    color,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.55
  }));
  s.position.set(x, 0, -9);
  s.scale.set(scale, scale, 1);
  scene.add(s);
  return s;
}

const glowLeft = makeBackGlow(-11, COLORS.blue);
const glowRight = makeBackGlow(11, COLORS.pink);

// Resplandor de la escena 3 (rojo y azul intensos detrás de las cabezas)
const duoGlowL = makeBackGlow(-9, COLORS.deepBlue, 40);
const duoGlowR = makeBackGlow(9, COLORS.red, 40);
duoGlowL.visible = false;
duoGlowR.visible = false;

/* ------------------------------------------------------------------ *
 *  CARGA: MARSHMELLO
 * ------------------------------------------------------------------ */
function loadHelmet() {
  const loader = new GLTFLoader();
  loader.load(
    MODELS.marshmello.url,
    (gltf) => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);

      // Carcasa = malla más grande. Placa del fondo = la más pequeña.
      const meshes = [];
      model.traverse((o) => { if (o.isMesh) meshes.push(o); });
      const volume = (m) => {
        const s = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
        return s.x * s.y * s.z;
      };
      meshes.sort((a, b) => volume(a) - volume(b));
      const backplate = meshes.length > 1 ? meshes[0] : null;

      meshes.forEach((m) => {
        m.material = m === backplate ? visorMat : shellMat;
        m.frustumCulled = false;
      });

      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      model.position.sub(center);

      // La cara del modelo ya mira hacia +Z (hacia la cámara): no se gira.
      const holder = new THREE.Group();
      holder.add(model);
      const k = MODELS.marshmello.height / size.y;
      holder.scale.setScalar(k);

      faceFit.cy = 0;
      faceFit.front = (size.z / 2) * k;
      faceFit.h = MODELS.marshmello.height;

      helmetPivot.add(holder);
      helmetReady = true;
    },
    undefined,
    (error) => console.error('No se pudo cargar el casco de Marshmello.', error)
  );
}

/* ------------------------------------------------------------------ *
 *  CARGA: DAFT PUNK
 *  Se carga el .glb UNA vez. Sus mallas se agrupan en cabezas según su
 *  posición (se corta por el hueco más grande), cada cabeza se centra en
 *  su propio pivote, se gira para que el visor mire al espectador y se
 *  separan según su ancho real. Si el modelo trae una sola cabeza, se
 *  duplica (dorada y plateada).
 *  En la escena 3 pulsa R para girar las cabezas 90° si salen de lado.
 * ------------------------------------------------------------------ */
const duoHeads = []; // { pivot, holder, baseYaw }
let duoExtraYaw = MODELS.daftPunk.faceYaw;

function layoutDuo() {
  if (!duoHeads.length) return;
  const saved = duoHeads.map((h) => ({ r: h.pivot.rotation.clone(), s: h.pivot.scale.clone() }));
  duoHeads.forEach((h) => {
    h.pivot.rotation.set(0, 0, 0);
    h.pivot.scale.setScalar(1);
    h.pivot.position.set(0, 0, 0);
    h.holder.rotation.y = h.baseYaw + duoExtraYaw;
  });
  duoGroup.updateMatrixWorld(true);

  const sizes = duoHeads.map((h) => new THREE.Box3().setFromObject(h.holder).getSize(new THREE.Vector3()));
  const w = Math.max(...sizes.map((v) => v.x));
  const hh = Math.max(...sizes.map((v) => v.y));
  const n = duoHeads.length;
  const step = w * (1 + MODELS.daftPunk.gap);

  duoHeads.forEach((h, i) => {
    const x = (i - (n - 1) / 2) * step;
    h.pivot.position.set(x, 0, 0);
    h.fromX = x;
    h.toX = x;
    h.p = 0;
    h.pivot.rotation.copy(saved[i].r);
    h.pivot.scale.copy(saved[i].s);
  });

  duoFit.w = step * (n - 1) + w;
  duoFit.h = hh;
}

function loadDaftPunk() {
  const loader = new GLTFLoader();
  loader.load(
    MODELS.daftPunk.url,
    (gltf) => {
      const model = gltf.scene;
      model.updateMatrixWorld(true);

      // Mallas con su rol (según el nombre del material original) y su centro en el mundo
      const meshes = [];
      model.traverse((o) => {
        if (!o.isMesh) return;
        const n = (o.material && o.material.name) || '';
        o.userData.role = n.includes('24') ? 'visor' : n.includes('25') ? 'body' : 'dark';
        o.frustumCulled = false;
        const b = new THREE.Box3().setFromObject(o);
        o.userData.center = b.getCenter(new THREE.Vector3());
        meshes.push(o);
      });

      // Eje horizontal (x o z) con más separación entre mallas
      const spread = (ax) => {
        const v = meshes.map((m) => m.userData.center[ax]);
        return Math.max(...v) - Math.min(...v);
      };
      const axis = spread('x') >= spread('z') ? 'x' : 'z';

      // Corte por el hueco más grande entre mallas ordenadas en ese eje
      const sorted = [...meshes].sort((a, b) => a.userData.center[axis] - b.userData.center[axis]);
      let cut = -1;
      let bestGap = 0;
      for (let i = 0; i < sorted.length - 1; i++) {
        const gap = sorted[i + 1].userData.center[axis] - sorted[i].userData.center[axis];
        if (gap > bestGap) { bestGap = gap; cut = i; }
      }
      const total = spread(axis);
      let groups = [sorted];
      if (cut >= 0 && total > 0 && bestGap > total * 0.08) {
        groups = [sorted.slice(0, cut + 1), sorted.slice(cut + 1)];
      }

      console.info('[Daft Punk] mallas:', meshes.length, '· eje:', axis, '· cabezas detectadas:', groups.length);

      const mats = [goldMat, silverMat];
      const heads = [];

      groups.forEach((list, gi) => {
        const inner = new THREE.Group();
        scene.add(inner);
        list.forEach((m) => inner.attach(m)); // conserva la posición en el mundo
        inner.updateMatrixWorld(true);

        const box = new THREE.Box3().setFromObject(inner);
        const center = box.getCenter(new THREE.Vector3());
        const size = box.getSize(new THREE.Vector3());

        // Hacia dónde mira: del centro de la cabeza al centro de su visor
        const vb = new THREE.Box3();
        list.forEach((m) => { if (m.userData.role === 'visor') vb.expandByObject(m); });
        let dx;
        let dz;
        if (!vb.isEmpty()) {
          const vc = vb.getCenter(new THREE.Vector3()).sub(center);
          dx = vc.x;
          dz = vc.z;
        }
        if (dx === undefined || Math.hypot(dx, dz) < 0.01 * Math.max(size.x, size.z)) {
          // Sin visor claro: asumimos que se miran entre sí
          dx = axis === 'x' ? (gi === 0 ? 1 : -1) : 0;
          dz = axis === 'z' ? (gi === 0 ? 1 : -1) : 0;
        }

        list.forEach((m) => {
          m.material = m.userData.role === 'visor' ? duoVisorMat : m.userData.role === 'body' ? mats[gi % 2] : darkPartMat;
        });

        scene.remove(inner);
        inner.position.sub(center); // la cabeza queda centrada en su propio origen
        heads.push({ inner, size, yaw: Math.atan2(-dx, dz), bodyIdx: gi });
      });

      // Un solo casco en el archivo: se duplica en plateado
      if (heads.length === 1) {
        const src = heads[0];
        const inner = src.inner.clone(true);
        inner.traverse((o) => {
          if (o.isMesh) o.material = o.userData.role === 'visor' ? duoVisorMat : o.userData.role === 'body' ? silverMat : darkPartMat;
        });
        heads.push({ inner, size: src.size, yaw: src.yaw, bodyIdx: 1 });
      }

      const k = MODELS.daftPunk.height / Math.max(...heads.map((h) => h.size.y));

      heads.forEach((h) => {
        const holder = new THREE.Group();
        holder.add(h.inner);
        holder.scale.setScalar(k);
        const pivot = new THREE.Group();
        pivot.add(holder);
        duoGroup.add(pivot);
        duoPivots.push(pivot);
        duoHeads.push({ pivot, holder, baseYaw: h.yaw });
      });

      layoutDuo();
      duoReady = true;
    },
    undefined,
    (error) => console.error('No se pudo cargar el modelo de Daft Punk.', error)
  );
}

/* ------------------------------------------------------------------ *
 *  CARGA: SKRILLEX (escena 4) · modelo animado (texto VJ en bucle)
 * ------------------------------------------------------------------ */
const BG_BLACK = new THREE.Color(0x000000);
const skrGroup = new THREE.Group();
skrGroup.visible = false;
scene.add(skrGroup);

// Cada clic: fondo más verde, todo más rápido y colores nuevos
const SKR_GREEN = new THREE.Color(0x00b83f);
const skrFx = { clicks: 0, speed: 1, hue: 0 };

function skrBoost() {
  skrFx.clicks += 1;
  const level = Math.min(1, skrFx.clicks / 12);
  const bg = BG_BLACK.clone().setHex(0x000000).lerp(SKR_GREEN, level);
  gsap.to(BG_BLACK, { r: bg.r, g: bg.g, b: bg.b, duration: 0.5, ease: 'power2.out', overwrite: true });
  gsap.to(skrFx, { speed: Math.min(7, skrFx.speed + 0.5), duration: 0.4, ease: 'power2.out', overwrite: true });
  skrGroup.traverse((o) => {
    if (!o.isMesh || /^(textBlack|textRed|edge)$/.test(o.material.name)) return;
    const c = new THREE.Color().setHSL(Math.random(), 1, 0.55);
    if (o.material.color) tweenColor(o.material.color, c.getHex(), 0.35);
    if (o.material.emissive) tweenColor(o.material.emissive, c.getHex(), 0.35);
  });
  tweenColor(lightA.color, new THREE.Color().setHSL(Math.random(), 1, 0.55).getHex(), 0.35);
  tweenColor(lightB.color, new THREE.Color().setHSL(Math.random(), 1, 0.55).getHex(), 0.35);
}

// Clic derecho: cambio radical a colores muy intensos (sin verde)
function skrBlast() {
  // tono fuera de la zona verde y bien distinto al anterior
  let hue;
  do { hue = (0.5 + Math.random() * 0.68) % 1; }
  while (Math.min(Math.abs(hue - skrFx.hue), 1 - Math.abs(hue - skrFx.hue)) < 0.18);
  skrFx.hue = hue;

  const paint = (target, h, light = 0.5) => {
    const c = new THREE.Color().setHSL(h % 1, 1, light);
    gsap.to(target, { r: c.r, g: c.g, b: c.b, duration: 0.12, ease: 'power4.out', overwrite: true });
  };

  paint(BG_BLACK, hue, 0.5);
  let n = 0;
  skrGroup.traverse((o) => {
    if (!o.isMesh || /^(textBlack|textRed|edge)$/.test(o.material.name)) return;
    const mat = o.material;
    // sin tone mapping los colores salen a toda su saturación
    if (mat.toneMapped) { mat.toneMapped = false; mat.needsUpdate = true; }
    n += 1;
    const h = hue + (n % 2 ? 0.5 : 0.85); // contrastan con el fondo
    if (mat.color) paint(mat.color, h);
    if (mat.emissive) paint(mat.emissive, h);
  });
  paint(lightA.color, hue + 0.33);
  paint(lightB.color, hue + 0.66);
  gsap.fromTo(state, { dropBoost: 1 }, { dropBoost: 0, duration: 0.8, ease: 'power2.out', overwrite: 'auto' });
}

window.addEventListener('contextmenu', (e) => {
  if (!isInsideSpace || isTransitioning || stageLocked || stage !== 3) return;
  e.preventDefault(); // evita el menú del navegador
  skrBlast();
});

/* ---- Tecla T con el puntero sobre SKRILLEX: explota en partículas ---- */
let skrBoom = null;
const skrPointer = new THREE.Vector2(9, 9);
window.addEventListener('pointermove', (e) => {
  skrPointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
});

function skrPointerOnTitle() {
  const ray = new THREE.Raycaster();
  camera.updateMatrixWorld();
  skrGroup.updateMatrixWorld(true);
  ray.setFromCamera(skrPointer, camera);
  const local = ray.ray.clone().applyMatrix4(skrGroup.matrixWorld.clone().invert());
  const hit = local.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
  return !!hit && Math.abs(hit.x) <= skrFit.w * 0.55 && Math.abs(hit.y) <= skrFit.h * 0.65;
}

// Puntos repartidos sobre la superficie del texto del modelo, en su pose actual
function skrSurfacePoints(count) {
  skrGroup.updateMatrixWorld(true);
  let meshes = [];
  skrGroup.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const text = meshes.filter((o) => /^(textBlack|textRed|edge)$/.test(o.material.name));
  if (text.length) meshes = text;
  const tris = [];
  let total = 0;
  meshes.forEach((mesh) => {
    if (mesh.isSkinnedMesh) mesh.skeleton.update();
    const index = mesh.geometry.index;
    const n = index ? index.count : mesh.geometry.attributes.position.count;
    for (let i = 0; i + 2 < n; i += 3) {
      const p = [0, 1, 2].map((j) => mesh.getVertexPosition(index ? index.getX(i + j) : i + j, new THREE.Vector3()).applyMatrix4(mesh.matrixWorld));
      const area = new THREE.Triangle(...p).getArea();
      if (area > 1e-9) { total += area; tris.push({ p, end: total }); }
    }
  });
  if (!tris.length) return null;
  const out = new Float32Array(count * 3);
  let t = 0;
  for (let i = 0; i < count; i++) {
    const wanted = ((i + 0.5) / count) * total;
    while (t < tris.length - 1 && tris[t].end < wanted) t++;
    let u = Math.random();
    let v = Math.random();
    if (u + v > 1) { u = 1 - u; v = 1 - v; }
    const [a, b, c] = tris[t].p;
    out[i * 3] = a.x + (b.x - a.x) * u + (c.x - a.x) * v;
    out[i * 3 + 1] = a.y + (b.y - a.y) * u + (c.y - a.y) * v;
    out[i * 3 + 2] = a.z + (b.z - a.z) * u + (c.z - a.z) * v;
  }
  return out;
}

function skrClearBoom() {
  if (!skrBoom) return;
  skrBoom.timeline.kill();
  scene.remove(skrBoom.points);
  skrBoom.points.geometry.dispose();
  skrBoom.points.material.dispose();
  skrBoom = null;
}

function skrExplode() {
  if (skrBoom || stageLocked || !skrPointerOnTitle()) return;
  const COUNT = 9000;
  const home = skrSurfacePoints(COUNT);
  if (!home) return;
  const colors = new Float32Array(COUNT * 3);
  const dirs = new Float32Array(COUNT * 3);
  const palette = [0xffffff, 0xff1428, 0xff2d95, 0x00f0ff].map((h) => new THREE.Color(h));
  for (let i = 0; i < COUNT; i++) {
    const c = palette[i % palette.length];
    colors.set([c.r, c.g, c.b], i * 3);
    const d = new THREE.Vector3().randomDirection().multiplyScalar(skrFit.w * (0.08 + Math.random() * 0.45));
    dirs.set([d.x, d.y, d.z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(home.slice(), 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: skrFit.w * 0.005, vertexColors: true, toneMapped: false, depthWrite: false
  }));
  points.frustumCulled = false;
  scene.add(points);
  skrGroup.visible = false; // el modelo no se modifica: solo se esconde mientras vuelan

  const fx = { spread: 0 };
  const move = () => {
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.array.length; i++) pos.array[i] = home[i] + dirs[i] * fx.spread;
    pos.needsUpdate = true;
  };
  const timeline = gsap.timeline({
    onComplete: () => { skrClearBoom(); skrGroup.visible = true; }
  });
  skrBoom = { points, timeline };
  // 5 segundos: estalla, flota y se vuelve a armar
  timeline
    .to(fx, { spread: 1, duration: 1.3, ease: 'expo.out', onUpdate: move }, 0)
    .to(fx, { spread: 1.15, duration: 2.6, ease: 'sine.inOut', onUpdate: move }, 1.3)
    .to(fx, { spread: 0, duration: 1.1, ease: 'power3.inOut', onUpdate: move }, 3.9);
  synthAudio.playDrop();
}

function skrReset() {
  skrClearBoom();
  gsap.killTweensOf([BG_BLACK, skrFx]);
  BG_BLACK.setHex(0x000000);
  skrFx.clicks = 0;
  skrFx.speed = 1;
}

window.addEventListener('pointerdown', (e) => {
  if (!isInsideSpace || isTransitioning || stageLocked || stage !== 3) return;
  if (e.button !== 0 || (e.target.closest && e.target.closest('button'))) return;
  skrBoost();
});

function loadSkrillex(urls = MODELS.skrillex.urls) {
  const [url, ...rest] = urls;
  const loader = new GLTFLoader();
  loader.load(
    url,
    (gltf) => {
      const model = gltf.scene;
      model.traverse((o) => {
        if (!o.isMesh) return;
        o.frustumCulled = false;
        // El texto del modelo es negro: el resplandor de atrás se vuelve rojo y se ilumina
        // solo (no depende de las luces) para que las letras se lean sobre el negro.
        const m = o.material;
        if (m && m.name === 'glowBg') {
          m.color.setHex(0xff2a2a);
          m.emissive.setHex(0xff2a2a);
          m.emissiveMap = m.map;
          m.emissiveIntensity = 1.2;
          m.depthWrite = false;
          m.needsUpdate = true;
        }
      });

      // Las animaciones del archivo (movimiento de las letras, esferas, etc.) en bucle
      if (gltf.animations.length) {
        skrMixer = new THREE.AnimationMixer(model);
        gltf.animations.forEach((clip) => skrMixer.clipAction(clip).play());
        skrMixer.update(0);
      }

      // Se encuadra por el texto (no por las esferas gigantes del fondo)
      model.updateMatrixWorld(true);
      const box = new THREE.Box3();
      model.traverse((o) => {
        const n = (o.isMesh && o.material && o.material.name) || '';
        if (/^(textBlack|textRed|edge)$/.test(n)) box.expandByObject(o);
      });
      if (!box.isEmpty()) {
        const size = box.getSize(new THREE.Vector3());
        const c = box.getCenter(new THREE.Vector3());
        model.position.x -= c.x;
        model.position.y -= c.y;
        skrFit.w = size.x;
        skrFit.h = size.y;
      }
      console.info('[Skrillex] cargado desde', url, '· animaciones:', gltf.animations.length, '· texto:', skrFit.w.toFixed(1), 'x', skrFit.h.toFixed(1));
      skrGroup.add(model);
    },
    undefined,
    (error) => {
      if (rest.length) { loadSkrillex(rest); return; } // prueba la siguiente ruta
      skrFailed = true;
      console.error('No se pudo cargar el modelo de Skrillex. Rutas probadas:', MODELS.skrillex.urls, error);
    }
  );
}

loadHelmet();
loadDaftPunk();
loadSkrillex();

/* ------------------------------------------------------------------ *
 *  CÁMARA
 * ------------------------------------------------------------------ */
const tanHalf = () => Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));

// Desplazamiento lateral de la cámara: arrastre + barrido lento durante el intercambio
const duoCamX = () => state.dragX * 0.9 - Math.sin(Math.PI * state.swapP) * duoSwapDir * 2.2;

function placeCamera() {
  if (stage === 3) {
    // Escena 4: encuadre del texto de Skrillex, con un poco de parallax del mouse
    const dH = (skrFit.h * 1.35 * 0.5) / tanHalf();
    const dW = (skrFit.w * 1.1 * 0.5) / (tanHalf() * camera.aspect);
    const d = Math.max(dH, dW) * state.skrZoom;
    camera.position.set(shake.x + smoothMouse.x * skrFit.w * 0.2, shake.y - smoothMouse.y * skrFit.w * 0.11, d);
    camera.lookAt(0, 0, 0);
    return;
  }
  if (stage === 2) {
    // Encuadre que muestra las dos cabezas completas, en horizontal y vertical
    const dH = (duoFit.h * 1.3 * 0.5) / tanHalf();
    const dW = (duoFit.w * 1.08 * 0.5) / (tanHalf() * camera.aspect);
    const d = Math.max(dH, dW) * state.duoZoom;
    camera.position.set(shake.x + duoCamX(), shake.y, d);
    camera.lookAt(0, 0, 0);
    return;
  }
  const d = ((faceFit.h * CONFIG.fill * 0.5) / tanHalf()) * state.zoom;
  camera.position.set(shake.x, faceFit.cy + shake.y, faceFit.front + d);
  camera.lookAt(0, faceFit.cy, 0);
}

placeCamera();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
});

/* ------------------------------------------------------------------ *
 *  COLORES: aleatorios por clic, invertido (escena 2) y escena 3
 * ------------------------------------------------------------------ */
// overwrite: true evita que los tweens de color se enciman entre clics rápidos
const tweenColor = (target, hex, duration = 0.6) => {
  const c = new THREE.Color(hex);
  gsap.to(target, { r: c.r, g: c.g, b: c.b, duration, ease: 'power2.inOut', overwrite: true });
};

const rand = (a, b) => a + Math.random() * (b - a);
const hueDist = (a, b) => { const d = Math.abs(a - b) % 1; return Math.min(d, 1 - d); };

// Fondo y luces siguen una paleta; Marshmello usa un tono distinto e independiente
function randomizeColors() {
  const bgHue = Math.random();
  const bgHue2 = (bgHue + rand(0.15, 0.5)) % 1;

  let shellHue;
  do { shellHue = Math.random(); }
  while (hueDist(shellHue, bgHue) < 0.18 || hueDist(shellHue, bgHue2) < 0.18);

  const bgDark = new THREE.Color().setHSL(bgHue, 0.75, 0.13);
  const colA = new THREE.Color().setHSL(bgHue, 1, 0.55);
  const colB = new THREE.Color().setHSL(bgHue2, 1, 0.55);
  const shell = new THREE.Color().setHSL(shellHue, 0.85, 0.58);

  tweenColor(BG_DARK, bgDark, 0.5);
  tweenColor(glowLeft.material.color, colA, 0.5);
  tweenColor(glowRight.material.color, colB, 0.5);
  tweenColor(lightA.color, colA, 0.5);
  tweenColor(lightB.color, colB, 0.5);
  tweenColor(shellMat.color, shell, 0.4);
}

// Marshmello invertido: cara negra, ojos y boca blancos, fondo rojo
function invertMarshmello() {
  tweenColor(shellMat.color, COLORS.shellBlack, 0.7);
  gsap.to(shellMat, { roughness: 0.35, duration: 0.7 });
  tweenColor(visorMat.emissive, 0xffffff, 0.7);
  tweenColor(lightA.color, COLORS.red, 0.9);
  tweenColor(lightB.color, COLORS.red, 0.9);
  tweenColor(glowLeft.material.color, COLORS.red, 0.9);
  tweenColor(glowRight.material.color, COLORS.red, 0.9);
  tweenColor(BG_DARK, 0x1a0305, 0.9);
}

function restoreMarshmello() {
  gsap.killTweensOf([shellMat.color, shellMat, visorMat.emissive, lightA.color, lightB.color, glowLeft.material.color, glowRight.material.color, BG_DARK]);
  BG_DARK.setHex(0x07080c);
  shellMat.color.setHex(COLORS.shellWhite);
  shellMat.roughness = 0.28;
  visorMat.emissive.setHex(COLORS.eyes);
  lightA.color.setHex(COLORS.blue);
  lightB.color.setHex(COLORS.pink);
  glowLeft.material.color.setHex(COLORS.blue);
  glowRight.material.color.setHex(COLORS.pink);
}

function resetDuoState() {
  if (duoSwapTl) { duoSwapTl.kill(); duoSwapTl = null; }
  if (duoFinaleTl) { duoFinaleTl.kill(); duoFinaleTl = null; }
  gsap.killTweensOf(state, 'slow,slowDrag,dragX,swapP,bgMix,holdP,duoScale,duoYOff,duoDark,skrPunch,skrZoom');
  state.slow = 0;
  state.slowDrag = 0;
  state.dragX = 0;
  state.swapP = 0;
  state.bgMix = 0;
  state.holdP = 0;
  state.duoScale = 1;
  state.duoYOff = 0;
  state.duoDark = 0;
  state.skrPunch = 1;
  state.skrZoom = 1;
  stopDuoHold();
  gsap.killTweensOf(duoHud);
  gsap.set(duoHud, { autoAlpha: 0 });
  duoSwapping = false;
  duoDrag.active = false;
  duoDrag.moved = false;
  duoBackground.offset.set(0, 0);
  duoHeads.forEach((h) => { h.p = 0; });
  layoutDuo();
  duoLastMix = -1;
  duoLastDark = -1;
}

/* ---- Clic sostenido (escena 3): barra de progreso + riser ---- */
function startDuoHold(e) {
  gsap.killTweensOf(state, 'holdP');
  duoHold.active = true;
  duoHold.t0 = performance.now();
  duoHold.x = e.clientX;
  duoHold.y = e.clientY;
  duoHold.stopRiser = synthAudio.startHoldRiser(CONFIG.holdToContinue);
}

function stopDuoHold() {
  if (!duoHold.active) return;
  duoHold.active = false;
  if (duoHold.stopRiser) { duoHold.stopRiser(); duoHold.stopRiser = null; }
  duoHoldBar.classList.remove('is-active');
  duoHoldFill.style.transform = 'scaleX(0)';
}

function cancelDuoHold() {
  if (!duoHold.active) return;
  stopDuoHold();
  gsap.to(state, { holdP: 0, duration: 0.4, ease: 'power2.out', overwrite: 'auto' });
}

// Final de la escena 3: las cabezas se agrandan rápido, se achican, se deslizan
// hacia abajo, el fondo se vuelve negro y entra la escena 4.
// Cuánto crecen las cabezas en el final: menos que 1 + gap (1.6) para que nunca se toquen
const FINALE_GROW = 1.35;

function startFinale() {
  if (stageLocked || duoFinaleTl) return;
  stageLocked = true;
  stopDuoHold();
  duoDrag.active = false;
  duoDrag.moved = false;
  hoveringHelmet = false;
  document.body.style.cursor = '';
  gsap.to(duoHud, { autoAlpha: 0, duration: 0.3, overwrite: true });
  synthAudio.playDrop();

  const down = -(duoFit.h * 2.2);
  duoFinaleTl = gsap.timeline({
    onComplete: () => { duoFinaleTl = null; stageLocked = false; }
  });
  duoFinaleTl
    .to(state, { holdP: 0, duration: 0.15, ease: 'power2.out' }, 0)
    // Todo rápido: crecen (poco, para que no se toquen), se achican y caen
    .to(state, { duoScale: FINALE_GROW, duration: 0.16, ease: 'power3.out' }, 0)
    .fromTo(dom.dropFlash, { opacity: 0.8 }, { opacity: 0, duration: 0.5, ease: 'power2.out' }, 0)
    .to(state, { duoScale: 0.5, duration: 0.24, ease: 'power3.in' }, 0.16)
    .to(state, { duoYOff: down, duration: 0.55, ease: 'power3.in' }, 0.34)
    .to(state, { duoDark: 1, duration: 0.55, ease: 'power2.inOut' }, 0.6)
    .add(showSkrillexScene, 1.2)
    .fromTo(state, { skrPunch: 0.6 }, { skrPunch: 1, duration: 1.2, ease: 'back.out(1.7)', immediateRender: false }, 1.2)
    .fromTo(state, { skrZoom: 1.5 }, { skrZoom: 1, duration: 1.8, ease: 'expo.out', immediateRender: false }, 1.2);
}

function showSkrillexScene() {
  stage = 3;
  setSceneRhythm(3);
  duoGroup.visible = false;
  duoGlowL.visible = false;
  duoGlowR.visible = false;
  scene.background = BG_BLACK;
  scene.environment = studioEnv;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.35;
  hemiLight.intensity = 0.2;
  lightA.color.setHex(COLORS.red);
  lightB.color.setHex(COLORS.blue);
  state.skrPunch = 0.6;
  state.skrZoom = 1.5;
  skrGroup.visible = true;

  // Si el archivo no cargó, se avisa en pantalla en lugar de dejar todo negro sin explicación
  if (skrFailed && !skrErrorEl) {
    skrErrorEl = document.createElement('div');
    skrErrorEl.className = 'load-error';
    skrErrorEl.textContent = 'No se pudo cargar el modelo de Skrillex. Revisa que esté en public/modelos/skrillex.glb';
    document.body.appendChild(skrErrorEl);
  }
}

// Tecla S: las cabezas se cruzan a la velocidad con la que presionas.
// Cada pulsación suma un cambio; mientras más seguido, más rápido giran.
const swap = { phase: 0, target: 0, last: 0, mix: 0, x: [0, 0] };

function applySwap() {
  const p = (1 - Math.cos(Math.PI * swap.phase)) / 2; // 0 = lugar inicial · 1 = intercambiadas
  const [a, b] = duoHeads;
  a.p = p;
  b.p = p;
  state.swapP = p;
  state.bgMix = swap.mix + (1 - 2 * swap.mix) * p;
}

function pressSwap() {
  if (stageLocked || !duoReady || duoHeads.length < 2) return;
  const now = performance.now();
  const interval = clamp((now - swap.last) / 1000, 0.1, 1.6);
  swap.last = now;
  cancelDuoHold();
  const [a, b] = duoHeads;

  if (!duoSwapping) {
    duoSwapping = true;
    duoSwapDir = 1;
    swap.phase = 0;
    swap.target = 0;
    swap.mix = state.bgMix < 0.5 ? 0 : 1;
    swap.x = [a.toX, b.toX];
    a.fromX = swap.x[0]; a.toX = swap.x[1];
    b.fromX = swap.x[1]; b.toX = swap.x[0];
  }
  swap.target = Math.min(swap.target + 1, Math.floor(swap.phase) + 3);
  synthAudio.playPing(180 + 500 * (1 - interval / 1.6));

  if (duoSwapTl) duoSwapTl.kill();
  duoSwapTl = gsap.to(swap, {
    phase: swap.target,
    duration: interval * (swap.target - swap.phase),
    ease: interval < 0.6 ? 'none' : 'power2.inOut',
    onUpdate: applySwap,
    onComplete: () => {
      const odd = swap.target % 2 === 1;
      const end = odd ? [swap.x[1], swap.x[0]] : swap.x;
      [a, b].forEach((h, i) => { h.fromX = end[i]; h.toX = end[i]; h.p = 0; });
      state.bgMix = odd ? 1 - swap.mix : swap.mix;
      state.swapP = 0;
      duoSwapping = false;
      duoSwapTl = null;
    }
  });
}

function releaseDrag() {
  gsap.to(state, { dragX: 0, slowDrag: 0, duration: 0.7, ease: 'power2.out', overwrite: 'auto' });
}

function showDuoScene() {
  stage = 2;
  setSceneRhythm(2);
  helmetPivot.visible = false;
  glowLeft.visible = false;
  glowRight.visible = false;
  duoGroup.visible = true;
  duoGlowL.visible = true;
  duoGlowR.visible = true;
  resetDuoState();
  drawDuoBackground(0);
  duoLastMix = 0;
  duoLastDark = 0;
  gsap.to(duoHud, { autoAlpha: 1, duration: 0.6, delay: 2.2, overwrite: true });
  scene.background = duoBackground;
  scene.environment = duoEnvA;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.9;
  hemiLight.intensity = 0.1;
  lightA.color.copy(DUO.blueLight);
  lightB.color.copy(DUO.redLight);
  state.duoZoom = 1.6;
  state.hover = 0;
  hoveringHelmet = false;
  document.body.style.cursor = '';
}

function showHelmetScene() {
  stage = 1;
  helmetPivot.visible = true;
  glowLeft.visible = true;
  glowRight.visible = true;
  duoGroup.visible = false;
  duoGlowL.visible = false;
  duoGlowR.visible = false;
  resetDuoState();
  skrGroup.visible = false;
  skrReset();
  if (skrErrorEl) { skrErrorEl.remove(); skrErrorEl = null; }
  scene.background = BG_DARK;
  scene.environment = studioEnv;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.55;
  hemiLight.intensity = 0.35;
  restoreMarshmello();
  state.grow = 1;
  state.charge = 0;
  state.flash = 0;
  clickCount = 0;
  stageLocked = false;
}

/* ------------------------------------------------------------------ *
 *  INTERACCIÓN (escenas 2 y 3)
 * ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

function pickHelmet(e) {
  if (!isInsideSpace || isTransitioning || stageLocked) return false;
  if (stage === 3) return false; // escena 4: sin interacción con el casco
  if (stage === 1 && !helmetReady) return false;
  if (stage === 2 && !duoReady) return false;
  if (e.target.closest && e.target.closest('button')) return false;
  pointerNdc.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointerNdc, camera);
  const target = stage === 2 ? duoGroup : helmetPivot;
  return raycaster.intersectObject(target, true).length > 0;
}

function triggerDrop() {
  if (!isInsideSpace || isTransitioning || stageLocked) return;
  synthAudio.playDrop();
  synthAudio.setCutoff(9000, 0.05);
  gsap.delayedCall(1.2, () => synthAudio.setCutoff(CONFIG.cutoffSpace, 0.4));

  gsap.killTweensOf(state, 'dropBoost,dropPunch');
  gsap.fromTo(state, { dropBoost: 1 }, { dropBoost: 0, duration: 1.8, ease: 'power2.out' });
  gsap.fromTo(state, { dropPunch: 1.1 }, { dropPunch: 1, duration: 1, ease: 'elastic.out(1, 0.4)' });
  gsap.fromTo(dom.dropFlash, { opacity: 0.9 }, { opacity: 0, duration: 0.9, ease: 'power2.out' });
}

// Clic número 30: Marshmello se invierte, crece y deja paso a Daft Punk
function completeTransformation() {
  stageLocked = true;
  hoveringHelmet = false;
  document.body.style.cursor = '';
  gsap.to(state, { hover: 0, duration: 0.2 });

  invertMarshmello();
  synthAudio.playDrop();
  gsap.fromTo(dom.dropFlash, { opacity: 1 }, { opacity: 0, duration: 1, ease: 'power2.out' });

  const tl = gsap.timeline({ delay: 0.9 });
  tl.add(() => synthAudio.playRiser(1.8), 0)
    .to(state, { grow: 3, duration: 1.8, ease: 'power3.in' }, 0)
    .to(state, { charge: 1.4, duration: 1.8, ease: 'power2.in' }, 0)
    .to(dom.sceneWipe, { opacity: 1, duration: 0.35, ease: 'power1.in' }, 1.5)
    .add(() => {
      showDuoScene();
      synthAudio.setCutoff(CONFIG.cutoffSpace, 0.2);
    }, 1.85)
    .to(dom.sceneWipe, { opacity: 0, duration: 0.9, ease: 'power2.out' }, 1.95)
    .to(state, { duoZoom: 1, duration: 2.2, ease: 'expo.out' }, 1.95)
    .fromTo(state, { dropPunch: 0.7 }, { dropPunch: 1, duration: 1.4, ease: 'back.out(1.7)', immediateRender: false }, 1.95)
    .add(() => { stageLocked = false; }, 2.6);
}

window.addEventListener('pointerdown', (e) => {
  if (!isInsideSpace || isTransitioning || stageLocked || stage !== 2 || !duoReady) return;
  if (e.target.closest && e.target.closest('button')) return;
  duoDrag.active = true;
  duoDrag.moved = false;
  duoDrag.startX = e.clientX;
  if (!duoSwapping) startDuoHold(e); // mantener presionado → escena 4
});

function endDrag() {
  cancelDuoHold();
  if (!duoDrag.active) return;
  duoDrag.active = false;
  releaseDrag();
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

window.addEventListener('pointermove', (e) => {
  mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouse.y = (e.clientY / window.innerHeight) * 2 - 1;

  // Clic sostenido + arrastre horizontal en la escena 3
  // Si el cursor se mueve mucho, deja de contar el clic sostenido
  if (duoHold.active && Math.hypot(e.clientX - duoHold.x, e.clientY - duoHold.y) > 28) cancelDuoHold();

  // Cancelar el "mantener presionado" si el dedo / mouse se arrastra mucho
  if (holdTween && Math.hypot(e.clientX - holdStartPos.x, e.clientY - holdStartPos.y) > 24) cancelHold();

  const hit = pickHelmet(e);
  if (hit !== hoveringHelmet) {
    hoveringHelmet = hit;
    gsap.to(state, { hover: hit ? 1 : 0, duration: 0.25, ease: 'power2.out' });
    document.body.style.cursor = hit ? 'pointer' : '';
  }
});

window.addEventListener('click', (e) => {
  // Si fue un arrastre en la escena 3, no cuenta como clic
  if (stage === 2 && duoDrag.moved) { duoDrag.moved = false; return; }
  if (!pickHelmet(e)) return;

  state.flash = 1;
  gsap.to(state, { flash: 0, duration: 0.6, ease: 'power2.out' });

  if (stage === 2) {
    // Escena 3: respuesta al clic sobre las cabezas
    gsap.fromTo(state, { dropPunch: 1.06 }, { dropPunch: 1, duration: 0.7, ease: 'elastic.out(1, 0.45)' });
    return;
  }

  // Escena 2: cada clic carga a Marshmello un poco más y cambia los colores
  clickCount += 1;
  if (clickCount < CONFIG.clicksToFlip) randomizeColors();

  const charge = clickCount / CONFIG.clicksToFlip;
  gsap.to(state, { charge, duration: 0.25, ease: 'power2.out' });
  gsap.fromTo(state, { dropPunch: 1.04 + 0.05 * charge }, { dropPunch: 1, duration: 0.6, ease: 'elastic.out(1, 0.45)' });

  if (clickCount >= CONFIG.clicksToFlip) completeTransformation();
});

/* ------------------------------------------------------------------ *
 *  TRANSICIÓN CARTA → ESCENA 2 (timeline reversible)
 * ------------------------------------------------------------------ */
const enterTimeline = gsap.timeline({
  paused: true,
  onComplete: () => {
    isTransitioning = false;
    isInsideSpace = true;
    dom.audioToggleButton.hidden = false;
  },
  onReverseComplete: () => {
    isTransitioning = false;
    isInsideSpace = false;
    state.hold = 0;
    renderHold();
  }
});

enterTimeline
  .to([dom.cardHeading, dom.cardMeaning, dom.introControls], { autoAlpha: 0, duration: 0.3, ease: 'power1.out' }, 0)
  .to(dom.tarotCardWrap, { scale: 9, x: 0, duration: 1.1, ease: 'power3.in' }, 0)
  .to(dom.cardIntroLayer, { autoAlpha: 0, duration: 0.7, ease: 'power2.inOut' }, 0.55)
  .to(state, { zoom: 1, duration: 2.4, ease: 'expo.out' }, 0.35)
  .to(state, { punch: 1, duration: 1.4, ease: 'back.out(1.7)' }, 0.5)
  .to(dom.spaceUiLayer, { autoAlpha: 1, duration: 0.6, ease: 'power1.out' }, 1.6);

function enterScene() {
  if (isInsideSpace || isTransitioning) return;
  isTransitioning = true;
  synthAudio.prime();
  setSceneRhythm(1);
  if (!userMuted) synthAudio.start();
  synthAudio.setCutoff(CONFIG.cutoffSpace, 0.6);
  enterTimeline.play();
}

function backToCard() {
  if (!isInsideSpace || isTransitioning || stageLocked) return;
  isInsideSpace = false;
  isTransitioning = true;
  hoveringHelmet = false;
  state.hover = 0;
  document.body.style.cursor = '';
  dom.audioToggleButton.hidden = true;
  synthAudio.setCutoff(CONFIG.cutoffCard, 0.5);
  setSceneRhythm(0);

  const goBack = () => enterTimeline.reverse();

  if (stage >= 2 || clickCount > 0) {
    // Cortina negra, se restablece la escena de Marshmello y se vuelve a la carta
    gsap.to(dom.sceneWipe, {
      opacity: 1,
      duration: 0.3,
      onComplete: () => {
        showHelmetScene();
        goBack();
        gsap.to(dom.sceneWipe, { opacity: 0, duration: 0.6, delay: 0.1 });
      }
    });
  } else {
    goBack();
  }
}

dom.backBtn.addEventListener('click', (e) => {
  e.stopPropagation();
  backToCard();
});

/* ------------------------------------------------------------------ *
 *  PORTADA: scroll → punto gris crece → carta → mantener presionado
 * ------------------------------------------------------------------ */
function renderHold() {
  holdFill.style.transform = `scaleX(${state.hold})`;
  dom.holdProgress.setAttribute('aria-valuenow', String(Math.round(state.hold * 100)));
}

function startHold() {
  if (holdTween || isInsideSpace || isTransitioning || state.intro < 0.95) return;
  synthAudio.prime(); // el gesto del usuario desbloquea el audio
  gsap.killTweensOf(state, 'hold');
  holdTween = gsap.to(state, {
    hold: 1,
    duration: CONFIG.holdSeconds,
    ease: 'power1.in',
    onUpdate: renderHold,
    onComplete: () => {
      holdTween = null;
      enterScene();
    }
  });
}

function cancelHold() {
  if (!holdTween) return;
  holdTween.kill();
  holdTween = null;
  gsap.to(state, { hold: 0, duration: 0.35, ease: 'power2.out', onUpdate: renderHold });
}

function flipCard() {
  flipTarget = flipTarget === 0 ? 1 : 0;
  gsap.to(state, { flip: flipTarget, duration: 0.8, ease: 'power3.inOut' });
}

window.addEventListener('wheel', (e) => {
  if (isInsideSpace || isTransitioning) return;
  state.introTarget = clamp(state.introTarget + e.deltaY * 0.0009);
}, { passive: true });

let lastTouchY = null;
window.addEventListener('touchstart', (e) => { lastTouchY = e.touches[0].clientY; }, { passive: true });
window.addEventListener('touchmove', (e) => {
  if (isInsideSpace || isTransitioning || lastTouchY === null) return;
  const y = e.touches[0].clientY;
  state.introTarget = clamp(state.introTarget + (lastTouchY - y) * 0.003);
  lastTouchY = y;
}, { passive: true });

dom.cardIntroLayer.addEventListener('pointerdown', (e) => {
  if (isInsideSpace || isTransitioning) return;
  holdDownAt = performance.now();
  holdDownOnCard = !!e.target.closest('#tarot-card-wrap');
  holdStartPos = { x: e.clientX, y: e.clientY };
  startHold();
});

window.addEventListener('pointerup', () => {
  if (isInsideSpace || isTransitioning) return;
  const quickTap = performance.now() - holdDownAt < 250;
  if (holdTween) cancelHold();
  if (quickTap && holdDownOnCard && state.intro > 0.95) flipCard();
  holdDownOnCard = false;
});
window.addEventListener('pointercancel', cancelHold);

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();

  // Portada
  if (!isInsideSpace && !isTransitioning) {
    if (k === 'arrowdown' || k === 'pagedown') state.introTarget = clamp(state.introTarget + 0.08);
    if (k === 'arrowup' || k === 'pageup') state.introTarget = clamp(state.introTarget - 0.08);
    if ((k === 'enter' || k === ' ') && state.intro > 0.95) {
      e.preventDefault();
      if (!e.repeat) startHold();
    }
    return;
  }

  // Escenas 2 y 3
  if (!isInsideSpace || isTransitioning) return;
  if (k === ' ') {
    e.preventDefault();
    if (!e.repeat) triggerDrop();
  } else if (k === 'c') {
    if (!e.repeat) slowRhythm();
  } else if (k === 'x' && stage === 3) {
    if (!e.repeat) slideRhythm(1.25);
  } else if (k === 't' && stage === 3) {
    if (!e.repeat) skrExplode();
  } else if (k === 'm') {
    toggleMute();
  } else if (k === 's' && stage === 2) {
    if (!e.repeat) pressSwap();
  } else if (k === 'r' && stage === 2) {
    duoExtraYaw += Math.PI / 2; // si las cabezas salen de lado, gira 90° hasta que miren al frente
    layoutDuo();
  } else if (k === 'escape' || k === 'b') {
    backToCard();
  } else if (k === 'arrowleft') {
    keyRot.y = clamp(keyRot.y - 0.18, -0.6, 0.6);
  } else if (k === 'arrowright') {
    keyRot.y = clamp(keyRot.y + 0.18, -0.6, 0.6);
  } else if (k === 'arrowup') {
    keyRot.x = clamp(keyRot.x - 0.12, -0.4, 0.4);
  } else if (k === 'arrowdown') {
    keyRot.x = clamp(keyRot.x + 0.12, -0.4, 0.4);
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if ((k === 'enter' || k === ' ') && holdTween) cancelHold();
});

function updateIntro(dt) {
  state.intro += (state.introTarget - state.intro) * (1 - Math.exp(-dt * 8));
  const p = state.intro;

  const grow = clamp(p / 0.7);
  const scale = (0.035 + (1 - 0.035) * easeOutCubic(grow)) * (1 + state.hold * 0.06);
  const reveal = clamp((p - 0.7) / 0.3);
  gsap.set(dom.tarotCardWrap, {
    scale,
    x: introLayout.cardX * easeOutCubic(reveal),
    filter: `grayscale(${1 - grow})`
  });

  gsap.set(dom.cardHeading, { autoAlpha: reveal, y: 10 * (1 - reveal) });
  // yPercent centra el texto verticalmente respecto a la carta
  gsap.set(dom.cardMeaning, {
    autoAlpha: reveal,
    x: introLayout.textX,
    yPercent: introLayout.textY,
    y: 18 * (1 - reveal)
  });
  gsap.set(dom.introControls, { autoAlpha: clamp((p - 0.9) / 0.1) });
  gsap.set(dom.scrollHint, { autoAlpha: 1 - clamp(p / 0.08) });

  const k = 1 - Math.exp(-dt * 6);
  smoothMouse.x += (mouse.x - smoothMouse.x) * k;
  smoothMouse.y += (mouse.y - smoothMouse.y) * k;
  gsap.set(dom.tarotCard, {
    rotationY: state.flip * 180 + smoothMouse.x * 10,
    rotationX: -smoothMouse.y * 8
  });
}

/* ------------------------------------------------------------------ *
 *  ANIMACIÓN DE LAS ESCENAS 2 Y 3
 * ------------------------------------------------------------------ */
function updateSpace(time, dt) {
  const pulse = synthAudio.beatPulse(time);

  // Cámara lenta (escena 3): todo el seguimiento / parallax se vuelve más lento
  const slow = stage === 2 ? Math.max(state.slow, state.slowDrag) : 0;
  const slowF = 1 - 0.85 * slow;
  const k = 1 - Math.exp(-dt * 5 * slowF);

  smoothMouse.x += (mouse.x - smoothMouse.x) * k;
  smoothMouse.y += (mouse.y - smoothMouse.y) * k;

  // Temblor de cámara: drop y carga de los clics
  const trem = state.dropBoost * 0.14 + (stage === 1 ? Math.max(0, state.charge - 0.5) * 0.12 : 0) + (stage === 2 ? state.holdP * state.holdP * 0.22 : 0);
  shake.x = (Math.random() - 0.5) * trem;
  shake.y = (Math.random() - 0.5) * trem;
  placeCamera();

  if (stage === 1) {
    // Marshmello sigue al mouse y a las flechas
    const targetY = smoothMouse.x * 0.28 + keyRot.y;
    const targetX = smoothMouse.y * 0.16 + keyRot.x;
    helmetPivot.rotation.y += (targetY - helmetPivot.rotation.y) * k;
    helmetPivot.rotation.x += (targetX - helmetPivot.rotation.x) * k;

    const s = state.punch * state.dropPunch * state.grow * (1 + 0.012 * pulse) * (1 + 0.02 * state.hover);
    helmetPivot.scale.setScalar(s);

    // Ojos y boca: laten con el beat y reaccionan al hover, al clic, a la carga y al drop
    visorMat.emissiveIntensity = GLOW_FACE
      ? 0.9 + 0.9 * pulse + 1.2 * state.hover + 1.6 * state.flash + 2.2 * state.dropBoost + 2.2 * state.charge
      : 0;

    const orbit = time * 0.45;
    const boost = 1 + pulse * 0.8 + state.dropBoost * 3 + state.charge * 1.5;
    lightA.position.set(Math.cos(orbit) * 9, Math.sin(orbit * 0.7) * 3 + faceFit.cy, 6 + Math.sin(orbit) * 3);
    lightB.position.set(Math.cos(orbit + Math.PI) * 9, Math.sin(orbit * 0.7 + 2) * 3 + faceFit.cy, 6 + Math.cos(orbit) * 3);
    lightA.intensity = 2.2 * boost;
    lightB.intensity = 2.2 * boost;

    const g = 0.4 + 0.25 * pulse + 0.3 * state.dropBoost + 0.35 * state.charge;
    glowLeft.material.opacity = g;
    glowRight.material.opacity = g;
    return;
  }

  // ---- Escena 4: Skrillex ----
  if (stage === 3) {
    if (skrMixer) skrMixer.update(dt * skrFx.speed);
    // Parallax brusco: en esta escena el seguimiento del mouse es mucho más rápido
    const quick = 1 - Math.exp(-dt * 10);
    smoothMouse.x += (mouse.x - smoothMouse.x) * quick;
    smoothMouse.y += (mouse.y - smoothMouse.y) * quick;
    skrGroup.scale.setScalar(state.skrPunch * (1 + 0.01 * pulse));
    skrGroup.rotation.y += (smoothMouse.x * 0.28 - skrGroup.rotation.y) * k;
    skrGroup.rotation.x += (smoothMouse.y * 0.18 - skrGroup.rotation.x) * k;

    const boost = 1 + pulse * 0.6 + state.dropBoost * 3;
    lightA.position.set(-12, 5, 14);
    lightB.position.set(12, -3, 14);
    lightA.intensity = 1.8 * boost;
    lightB.intensity = 1.4 * boost;
    return;
  }

  // ---- Escena 3 ----
  duoClock += dt * slowF;

  // Clic sostenido: progreso, y al llegar a los segundos indicados empieza el final
  if (duoHold.active) {
    const p = clamp((performance.now() - duoHold.t0) / (CONFIG.holdToContinue * 1000));
    state.holdP = p;
    duoHoldFill.style.transform = `scaleX(${p})`;
    duoHoldBar.classList.toggle('is-active', p > 0.03);
    if (p >= 1 && !duoSwapping) startFinale();
  }

  // Colores de fondo, luces y reflejos: azul y rojo cambian de lado con bgMix
  const mix = state.bgMix;
  const dark = state.duoDark;
  if (Math.abs(mix - duoLastMix) > 0.004 || Math.abs(dark - duoLastDark) > 0.004) {
    drawDuoBackground(mix, dark);
    duoLastMix = mix;
    duoLastDark = dark;
  }
  scene.environment = mix > 0.5 ? duoEnvB : duoEnvA;
  if ('environmentIntensity' in scene) scene.environmentIntensity = 0.9 * (1 - dark);
  lightA.color.lerpColors(DUO.blueLight, DUO.redLight, mix);
  lightB.color.lerpColors(DUO.redLight, DUO.blueLight, mix);
  duoGlowL.material.color.lerpColors(DUO.blue, DUO.red, mix);
  duoGlowR.material.color.lerpColors(DUO.red, DUO.blue, mix);

  // Parallax del fondo (también en cámara lenta)
  duoBackground.offset.x = -duoCamX() * 0.012 + smoothMouse.x * 0.02;
  duoBackground.offset.y = -smoothMouse.y * 0.012;

  // Punto del plano z = 0 sobre el que está el cursor: las dos cabezas lo miran
  camera.updateMatrixWorld();
  pointerNdc.set(smoothMouse.x, -smoothMouse.y);
  raycaster.setFromCamera(pointerNdc, camera);
  if (!raycaster.ray.intersectPlane(aimPlane, aimPoint)) aimPoint.set(0, 0, 0);
  const aimDist = duoFit.h * 1.1;

  const depth = duoFit.h * 0.35;
  duoPivots.forEach((pivot, i) => {
    const h = duoHeads[i];

    // Posición: de su lado original al opuesto, pasando una al frente y la otra atrás
    const x = h.fromX + (h.toX - h.fromX) * h.p;
    const goingRight = h.toX > h.fromX;
    const arc = Math.sin(Math.PI * h.p);
    const z = arc * depth * (goingRight ? duoSwapDir : -duoSwapDir);
    pivot.position.x = x;
    pivot.position.z = z;
    pivot.position.y = Math.sin(duoClock * 0.9 + i * 1.7) * 0.12 + state.duoYOff; // flotan; al final caen

    // Cada cabeza gira hacia el cursor (con límites para que no se den la vuelta)
    const spin = arc * 0.4 * (goingRight ? -1 : 1);
    const lookY = clamp(Math.atan2(aimPoint.x - x, aimDist), -0.8, 0.8);
    const lookX = clamp(Math.atan2(aimPoint.y - pivot.position.y, aimDist), -0.5, 0.5);
    const targetY = lookY + keyRot.y + state.dragX * 0.3 + spin;
    const targetX = -lookX + keyRot.x; // cursor arriba → la cabeza mira hacia arriba
    pivot.rotation.y += (targetY - pivot.rotation.y) * k;
    pivot.rotation.x += (targetX - pivot.rotation.x) * k;

    const s = state.dropPunch * state.duoScale * (1 + 0.015 * pulse) * (1 + 0.015 * state.hover)
      * (1 + state.holdP * 0.03 * Math.sin(time * 45)); // vibran mientras se mantiene presionado
    pivot.scale.setScalar(s);
  });

  const boost = 1 + pulse * 0.9 + state.dropBoost * 3 + state.flash * 1.5 + state.holdP * 2;
  lightA.position.set(-11, 3 + Math.sin(duoClock * 0.6) * 2, 8);
  lightB.position.set(11, -1 + Math.cos(duoClock * 0.5) * 2, 8);
  lightA.intensity = 2.4 * boost * (1 - dark);
  lightB.intensity = 2.4 * boost * (1 - dark);

  const g = (0.35 + 0.15 * pulse + 0.2 * state.dropBoost + 0.2 * state.holdP) * (1 - dark);
  duoGlowL.material.opacity = g;
  duoGlowR.material.opacity = g;
}

gsap.ticker.add((time, deltaMs) => {
  const dt = Math.min(0.05, deltaMs / 1000);

  // Con la portada blanca encima no hace falta renderizar WebGL
  if (!isInsideSpace && !isTransitioning) {
    updateIntro(dt);
    return;
  }

  updateSpace(time, dt);
  renderer.render(scene, camera);
});