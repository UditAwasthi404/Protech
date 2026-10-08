import './styles.css';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Sky } from 'three/addons/objects/Sky.js';
import {
  Bell,
  Camera,
  Cloud,
  Crosshair,
  Moon,
  Plane,
  Radio,
  ScanLine,
  ShieldAlert,
  Target,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
  createIcons,
} from 'lucide';

const lucideIcons = {
  Bell,
  Camera,
  Cloud,
  Crosshair,
  Moon,
  Plane,
  Radio,
  ScanLine,
  ShieldAlert,
  Target,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
};

/* ── Custom Post-Processing Shaders ── */
const FilmGrainShader = {
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    intensity: { value: 0.06 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float time; uniform float intensity;
    varying vec2 vUv;
    float rand(vec2 co){ return fract(sin(dot(co,vec2(12.9898,78.233)))*43758.5453); }
    void main(){
      vec4 color=texture2D(tDiffuse,vUv);
      float grain=rand(vUv*time)*intensity;
      color.rgb+=grain-intensity*0.5;
      gl_FragColor=color;
    }`,
};
const VignetteShader = {
  uniforms: {
    tDiffuse: { value: null },
    darkness: { value: 0.55 },
    offset: { value: 1.1 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float darkness; uniform float offset;
    varying vec2 vUv;
    void main(){
      vec4 color=texture2D(tDiffuse,vUv);
      vec2 uv=(vUv-vec2(0.5))*vec2(offset);
      color.rgb*=clamp(1.0-dot(uv,uv)*darkness,0.0,1.0);
      gl_FragColor=color;
    }`,
};
const ColorGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    contrast: { value: 1.08 },
    saturation: { value: 1.12 },
    brightness: { value: 1.02 },
    tint: { value: new THREE.Color(1, 1, 1) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float contrast; uniform float saturation; uniform float brightness; uniform vec3 tint;
    varying vec2 vUv;
    void main(){
      vec4 color=texture2D(tDiffuse,vUv);
      color.rgb*=brightness;
      color.rgb=(color.rgb-0.5)*contrast+0.5;
      float gray=dot(color.rgb,vec3(0.299,0.587,0.114));
      color.rgb=mix(vec3(gray),color.rgb,saturation);
      color.rgb*=tint;
      gl_FragColor=color;
    }`,
};

const canvas = document.querySelector('#world');
const detectionLayer = document.querySelector('#detection-layer');
const minimapCanvas = document.querySelector('#minimap');
const minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
const fpsEl = document.querySelector('#fps-counter');
const rankEl = document.querySelector('#rank-badge');
const ui = {
  alarmBtn: document.querySelector('#alarm-btn'),
  shootBtn: document.querySelector('#shoot-btn'),
  uavBtn: document.querySelector('#uav-btn'),
  autofire: document.querySelector('#autofire'),
  detectedCount: document.querySelector('#detected-count'),
  safetyScore: document.querySelector('#safety-score'),
  selectedTarget: document.querySelector('#selected-target'),
  targetList: document.querySelector('#target-list'),
  threatState: document.querySelector('#threat-state'),
  eventLog: document.querySelector('#event-log'),
  soundBtn: document.querySelector('#sound-btn'),
  nightBtn: document.querySelector('#night-btn'),
  weatherBtn: document.querySelector('#weather-btn'),
  scoreDisplay: document.querySelector('#score-display'),
  waveDisplay: document.querySelector('#wave-display'),
  weaponDialog: document.querySelector('#weapon-dialog'),
  weaponOptions: document.querySelector('#weapon-options'),
  fireBtn: document.querySelector('#fire-btn'),
};

createIcons({ icons: lucideIcons });

/* ── Scene ── */
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x8fb8d0, 0.0065);

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  canvas,
  powerPreference: 'high-performance',
  logarithmicDepthBuffer: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;

const camera = new THREE.PerspectiveCamera(
  50,
  window.innerWidth / window.innerHeight,
  0.1,
  500,
);
camera.position.set(-44, 24, -48);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(2, 2.7, 8);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.maxPolarAngle = Math.PI * 0.45;
controls.minDistance = 20;
controls.maxDistance = 110;
controls.panSpeed = 0.7;
controls.update();

/* ── Sky Shader ── */
const sky = new Sky();
sky.scale.setScalar(45000);
scene.add(sky);
const skyUniforms = sky.material.uniforms;
skyUniforms['turbidity'].value = 8;
skyUniforms['rayleigh'].value = 2.5;
skyUniforms['mieCoefficient'].value = 0.005;
skyUniforms['mieDirectionalG'].value = 0.82;
const sunPosition = new THREE.Vector3();
const skyPhi = THREE.MathUtils.degToRad(90 - 32);
const skyTheta = THREE.MathUtils.degToRad(220);
sunPosition.setFromSphericalCoords(1, skyPhi, skyTheta);
skyUniforms['sunPosition'].value.copy(sunPosition);

/* ── Lighting ── */
const sun = new THREE.DirectionalLight(0xffecd0, 5.5);
sun.position.set(-52, 82, -58);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0001;
sun.shadow.normalBias = 0.04;
sun.shadow.radius = 2.5;
sun.shadow.camera.left = -90;
sun.shadow.camera.right = 90;
sun.shadow.camera.top = 90;
sun.shadow.camera.bottom = -90;
sun.shadow.camera.near = 2;
sun.shadow.camera.far = 200;
scene.add(sun);
const hemiLight = new THREE.HemisphereLight(0xb4d7f0, 0x4a6348, 1.4);
scene.add(hemiLight);
const fillLight = new THREE.DirectionalLight(0xd0e8ff, 0.6);
fillLight.position.set(40, 30, 60);
scene.add(fillLight);

/* ── Post-Processing ── */
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
composer.setSize(window.innerWidth, window.innerHeight);
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  0.18,
  0.55,
  0.88,
);
composer.addPass(bloomPass);
const colorGradingPass = new ShaderPass(ColorGradingShader);
composer.addPass(colorGradingPass);
const filmGrainPass = new ShaderPass(FilmGrainShader);
composer.addPass(filmGrainPass);
const vignettePass = new ShaderPass(VignetteShader);
composer.addPass(vignettePass);
composer.addPass(new SMAAPass(window.innerWidth, window.innerHeight));
composer.addPass(new OutputPass());

/* ── Environment Map ── */
const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();
let envMap = null;
function generateEnvMap() {
  const tempTarget = pmremGenerator.fromScene(scene, 0, 0.1, 1000);
  envMap = tempTarget.texture;
  scene.environment = envMap;
}

const clock = new THREE.Clock();
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const clickableObjects = [];
const worldGroup = new THREE.Group();
scene.add(worldGroup);
const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();

/* ── Screen Shake ── */
const shake = { intensity: 0, decay: 8, offset: new THREE.Vector3() };
function triggerShake(power = 0.3) {
  shake.intensity = power;
}

/* ── FPS Tracking & Adaptive Quality ── */
const fpsTracker = { frames: 0, lastTime: performance.now(), fps: 0, history: [], adaptTimer: 0 };
const qualityLevels = {
  low:    { pixelRatio: 0.75, bloomStrength: 0.08, shadowMapSize: 512,  filmGrain: false, maxParticles: 6 },
  medium: { pixelRatio: 1,    bloomStrength: 0.14, shadowMapSize: 1024, filmGrain: true,  maxParticles: 10 },
  high:   { pixelRatio: Math.min(window.devicePixelRatio, 1.5), bloomStrength: 0.18, shadowMapSize: 2048, filmGrain: true, maxParticles: 14 },
};
let currentQuality = 'high';

function applyQuality(level) {
  const q = qualityLevels[level];
  if (!q) return;
  currentQuality = level;
  renderer.setPixelRatio(q.pixelRatio);
  composer.setPixelRatio(q.pixelRatio);
  if (!state.nightMode) bloomPass.strength = q.bloomStrength;
  filmGrainPass.enabled = q.filmGrain;
  // Update shadow map if needed
  if (sun.shadow.mapSize.x !== q.shadowMapSize) {
    sun.shadow.mapSize.set(q.shadowMapSize, q.shadowMapSize);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
}

function adaptQuality() {
  if (fpsTracker.history.length < 6) return;
  const avgFps = fpsTracker.history.reduce((a, b) => a + b, 0) / fpsTracker.history.length;
  const levels = ['low', 'medium', 'high'];
  const idx = levels.indexOf(currentQuality);
  if (avgFps < 24 && idx > 0) {
    applyQuality(levels[idx - 1]);
    fpsTracker.history = [];
  } else if (avgFps > 50 && idx < levels.length - 1) {
    applyQuality(levels[idx + 1]);
    fpsTracker.history = [];
  }
}

function updateFps() {
  fpsTracker.frames++;
  const now = performance.now();
  if (now - fpsTracker.lastTime >= 500) {
    fpsTracker.fps = Math.round(fpsTracker.frames / ((now - fpsTracker.lastTime) / 1000));
    fpsTracker.frames = 0;
    fpsTracker.lastTime = now;
    fpsTracker.history.push(fpsTracker.fps);
    if (fpsTracker.history.length > 10) fpsTracker.history.shift();
    // Debug overlay
    const mem = performance.memory ? `${Math.round(performance.memory.usedJSHeapSize / 1048576)}MB` : '--';
    const info = renderer.info.render;
    if (fpsEl) fpsEl.textContent = `${fpsTracker.fps} FPS | ${mem} | Q:${currentQuality.toUpperCase()} | DC:${info.calls}`;
    // Auto-adapt every 5s
    fpsTracker.adaptTimer += 0.5;
    if (fpsTracker.adaptTimer >= 5) {
      fpsTracker.adaptTimer = 0;
      adaptQuality();
    }
  }
}

const materials = {
  metal: new THREE.MeshStandardMaterial({
    color: 0x9da9a5,
    metalness: 0.45,
    roughness: 0.48,
  }),
  darkMetal: new THREE.MeshStandardMaterial({
    color: 0x2e3435,
    metalness: 0.65,
    roughness: 0.42,
  }),
  countryA: new THREE.MeshStandardMaterial({
    color: 0x6fa56c,
    roughness: 0.86,
  }),
  countryB: new THREE.MeshStandardMaterial({
    color: 0x9b8158,
    roughness: 0.92,
  }),
  concrete: new THREE.MeshStandardMaterial({
    color: 0xb9b5a8,
    roughness: 0.78,
  }),
  road: new THREE.MeshStandardMaterial({
    color: 0x4e5552,
    roughness: 0.9,
  }),
  soldier: new THREE.MeshStandardMaterial({
    color: 0x335d48,
    roughness: 0.7,
  }),
  intruder: new THREE.MeshStandardMaterial({
    color: 0x3b3531,
    roughness: 0.78,
  }),
  intruderArmed: new THREE.MeshStandardMaterial({
    color: 0x573332,
    roughness: 0.78,
  }),
  civilian: new THREE.MeshStandardMaterial({
    color: 0x3d87b8,
    roughness: 0.74,
  }),
};

const weapons = [
  {
    id: 'sentry',
    name: 'Remote Sentry Rifle',
    detail: 'Fast mounted burst for a single armed target.',
    color: 0xffcf5c,
    icon: 'crosshair',
    origin: new THREE.Vector3(-32, 4.8, -4.6),
    delay: 320,
  },
  {
    id: 'precision',
    name: 'Precision Tower Cannon',
    detail: 'Slower, high-stability shot from the central tower.',
    color: 0xff6b6b,
    icon: 'target',
    origin: new THREE.Vector3(0, 8.8, -7.4),
    delay: 520,
  },
  {
    id: 'pulse',
    name: 'Acoustic Disruptor',
    detail: 'Non-lethal pulse that pins one nearby intruder.',
    color: 0x62c7ff,
    icon: 'waves',
    origin: new THREE.Vector3(32, 4.8, -4.6),
    delay: 420,
  },
];

const state = {
  intruders: [],
  soldiers: [],
  drones: [],
  effects: [],
  civilians: [],
  particles: [],
  selectedId: null,
  selectedWeaponId: weapons[0].id,
  waveTimer: 1,
  autoTimer: 2.5,
  scanTimer: 0,
  nextId: 1,
  safety: 100,
  neutralized: 0,
  alarms: 0,
  shots: 0,
  uavLaunches: 0,
  score: 0,
  waveNumber: 1,
  nightMode: false,
  dustStorm: false,
  slowMo: 0,
  rank: 'D',
};

const audio = {
  ctx: null,
  master: null,
  windGain: null,
  humGain: null,
  enabled: true,
  noiseBuffer: null,
  init() {
    if (this.ctx) return;
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    this.ctx = new AudioContext();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.72;
    this.master.connect(this.ctx.destination);
    this.noiseBuffer = this.createNoiseBuffer(2.5);
    this.startAmbient();
  },
  async resume() {
    try {
      this.init();
      if (!this.ctx) return;
      if (this.ctx.state === 'suspended') await this.ctx.resume();
    } catch {
      // Browsers unlock audio only after a user gesture; later control clicks retry.
    }
  },
  setEnabled(enabled) {
    this.enabled = enabled;
    if (this.master) {
      const now = this.ctx.currentTime;
      this.master.gain.cancelScheduledValues(now);
      this.master.gain.linearRampToValueAtTime(enabled ? 0.72 : 0.0001, now + 0.16);
    }
    this.updateButton();
  },
  updateButton() {
    ui.soundBtn.classList.toggle('active', this.enabled);
    ui.soundBtn.title = this.enabled ? 'Sound effects on' : 'Sound effects off';
    ui.soundBtn.innerHTML = `<i data-lucide="${this.enabled ? 'volume-2' : 'volume-x'}"></i>`;
    createIcons({ icons: lucideIcons });
  },
  createNoiseBuffer(seconds = 1) {
    const sampleRate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, sampleRate * seconds, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  },
  tone({
    frequency = 440,
    endFrequency = frequency,
    type = 'sine',
    duration = 0.18,
    gain = 0.08,
    when = 0,
    detune = 0,
  } = {}) {
    if (!this.ctx || !this.enabled) return;
    const now = this.ctx.currentTime + when;
    const oscillator = this.ctx.createOscillator();
    const gainNode = this.ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, endFrequency), now + duration);
    oscillator.detune.value = detune;
    gainNode.gain.setValueAtTime(0.0001, now);
    gainNode.gain.exponentialRampToValueAtTime(gain, now + 0.018);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gainNode);
    gainNode.connect(this.master);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.04);
  },
  noiseBurst({
    duration = 0.18,
    gain = 0.1,
    frequency = 1200,
    q = 0.7,
    when = 0,
  } = {}) {
    if (!this.ctx || !this.enabled || !this.noiseBuffer) return;
    const now = this.ctx.currentTime + when;
    const source = this.ctx.createBufferSource();
    const filter = this.ctx.createBiquadFilter();
    const gainNode = this.ctx.createGain();
    source.buffer = this.noiseBuffer;
    filter.type = 'bandpass';
    filter.frequency.value = frequency;
    filter.Q.value = q;
    gainNode.gain.setValueAtTime(gain, now);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(this.master);
    source.start(now);
    source.stop(now + duration + 0.04);
  },
  startAmbient() {
    if (!this.ctx || this.windGain) return;
    const wind = this.ctx.createBufferSource();
    const windFilter = this.ctx.createBiquadFilter();
    this.windGain = this.ctx.createGain();
    wind.buffer = this.noiseBuffer;
    wind.loop = true;
    windFilter.type = 'lowpass';
    windFilter.frequency.value = 520;
    this.windGain.gain.value = 0.028;
    wind.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    wind.start();

    const hum = this.ctx.createOscillator();
    const humFilter = this.ctx.createBiquadFilter();
    this.humGain = this.ctx.createGain();
    hum.type = 'sawtooth';
    hum.frequency.value = 57;
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 170;
    this.humGain.gain.value = 0.018;
    hum.connect(humFilter);
    humFilter.connect(this.humGain);
    this.humGain.connect(this.master);
    hum.start();
  },
  playClick() {
    this.resume();
    this.tone({ frequency: 720, endFrequency: 520, type: 'triangle', duration: 0.08, gain: 0.035 });
  },
  playDetection() {
    this.resume();
    this.tone({ frequency: 980, endFrequency: 1320, type: 'sine', duration: 0.08, gain: 0.045 });
    this.tone({ frequency: 1320, endFrequency: 880, type: 'sine', duration: 0.1, gain: 0.038, when: 0.11 });
  },
  playAlarm() {
    this.resume();
    for (let i = 0; i < 5; i += 1) {
      this.tone({
        frequency: 560,
        endFrequency: 1180,
        type: 'sawtooth',
        duration: 0.42,
        gain: 0.085,
        when: i * 0.44,
      });
      this.noiseBurst({ duration: 0.25, gain: 0.025, frequency: 1800, q: 2.5, when: i * 0.44 });
    }
  },
  playShot(kind = 'sentry') {
    this.resume();
    const heavy = kind === 'precision';
    this.noiseBurst({ duration: heavy ? 0.42 : 0.22, gain: heavy ? 0.28 : 0.19, frequency: heavy ? 170 : 240, q: 0.55 });
    this.noiseBurst({ duration: heavy ? 0.32 : 0.18, gain: heavy ? 0.14 : 0.11, frequency: 2400, q: 1.2 });
    this.tone({ frequency: heavy ? 88 : 132, endFrequency: 34, type: 'square', duration: heavy ? 0.36 : 0.2, gain: heavy ? 0.11 : 0.075 });
    if (kind === 'pulse') {
      this.tone({ frequency: 120, endFrequency: 44, type: 'sine', duration: 0.5, gain: 0.12 });
      this.tone({ frequency: 440, endFrequency: 160, type: 'triangle', duration: 0.5, gain: 0.06 });
    }
  },
  playUav(count = 1) {
    this.resume();
    for (let i = 0; i < Math.min(count, 6); i += 1) {
      this.tone({
        frequency: 92 + i * 8,
        endFrequency: 180 + i * 10,
        type: 'sawtooth',
        duration: 1.4,
        gain: 0.04,
        when: i * 0.09,
        detune: i * 14,
      });
      this.noiseBurst({ duration: 1.0, gain: 0.035, frequency: 680 + i * 80, q: 4.2, when: i * 0.09 });
    }
  },
  playSuccess() {
    this.resume();
    this.tone({ frequency: 440, endFrequency: 660, type: 'sine', duration: 0.12, gain: 0.045 });
    this.tone({ frequency: 660, endFrequency: 880, type: 'sine', duration: 0.16, gain: 0.04, when: 0.13 });
  },
};

function terrainHeight(x, z) {
  const roll =
    Math.sin(x * 0.075) * 0.34 +
    Math.cos(z * 0.095) * 0.28 +
    Math.sin((x + z) * 0.045) * 0.22;
  const borderFlatten = THREE.MathUtils.clamp(Math.abs(z) / 12, 0, 1);
  const countryBRelief = z > 10 ? Math.sin(x * 0.12 + z * 0.06) * 0.42 : 0;
  return (roll + countryBRelief) * (0.25 + borderFlatten * 0.75);
}

function createNoiseTexture(palette, base = '#6c8f60') {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, size, size);
  gradient.addColorStop(0, base);
  gradient.addColorStop(0.55, palette[0] ?? base);
  gradient.addColorStop(1, palette[palette.length - 1] ?? base);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 8000; i += 1) {
    ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 1 + Math.random() * 7;
    const h = 1 + Math.random() * 4;
    ctx.globalAlpha = 0.08 + Math.random() * 0.2;
    ctx.fillRect(x, y, w, h);
  }
  for (let i = 0; i < 260; i += 1) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const radius = 8 + Math.random() * 42;
    const patch = ctx.createRadialGradient(x, y, 1, x, y, radius);
    patch.addColorStop(0, palette[Math.floor(Math.random() * palette.length)]);
    patch.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.08 + Math.random() * 0.11;
    ctx.fillStyle = patch;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 8);
  texture.anisotropy = maxAnisotropy;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createMicroSurfaceTexture({
  base = 130,
  contrast = 70,
  scratches = 1200,
  speckles = 18000,
  repeat = [8, 8],
} = {}) {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = `rgb(${base},${base},${base})`;
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < speckles; i += 1) {
    const value = THREE.MathUtils.clamp(base + THREE.MathUtils.randInt(-contrast, contrast), 0, 255);
    ctx.globalAlpha = 0.15 + Math.random() * 0.42;
    ctx.fillStyle = `rgb(${value},${value},${value})`;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = Math.random() > 0.82 ? 2 + Math.random() * 7 : 0.6 + Math.random() * 2.2;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  for (let i = 0; i < scratches; i += 1) {
    const value = THREE.MathUtils.clamp(base + THREE.MathUtils.randInt(-contrast, contrast), 0, 255);
    ctx.globalAlpha = 0.08 + Math.random() * 0.18;
    ctx.strokeStyle = `rgb(${value},${value},${value})`;
    ctx.lineWidth = 0.5 + Math.random() * 2.2;
    ctx.beginPath();
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = 8 + Math.random() * 80;
    const angle = Math.random() * Math.PI;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
    ctx.stroke();
  }

  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeat[0], repeat[1]);
  texture.anisotropy = maxAnisotropy;
  return texture;
}

function applyPbrDetail(material, {
  bumpScale = 0.035,
  roughnessBase = 150,
  roughnessContrast = 65,
  repeat = [8, 8],
} = {}) {
  material.bumpMap = createMicroSurfaceTexture({
    base: 128,
    contrast: roughnessContrast,
    repeat,
    scratches: 800,
    speckles: 12000,
  });
  material.bumpScale = bumpScale;
  material.roughnessMap = createMicroSurfaceTexture({
    base: roughnessBase,
    contrast: roughnessContrast,
    repeat,
    scratches: 400,
    speckles: 10000,
  });
  material.needsUpdate = true;
  return material;
}

function createAsphaltTexture() {
  const texture = createNoiseTexture(
    ['#313936', '#454d49', '#242b29', '#5b625e', '#2a302e'],
    '#3c4541',
  );
  texture.repeat.set(18, 1.4);
  return texture;
}

function createConcreteTexture() {
  const texture = createNoiseTexture(
    ['#aaa699', '#c4bfae', '#8f8b80', '#d3cfbf', '#9e988a'],
    '#b8b2a4',
  );
  texture.repeat.set(28, 1.2);
  return texture;
}

function createSkyTexture() {
  const size = 1024;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, '#6fb7f1');
  gradient.addColorStop(0.45, '#a8d9fb');
  gradient.addColorStop(0.82, '#d7ebf6');
  gradient.addColorStop(1, '#efe1c8');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 90; i += 1) {
    const x = Math.random() * size;
    const y = 80 + Math.random() * 300;
    const radius = 28 + Math.random() * 90;
    const cloud = ctx.createRadialGradient(x, y, 1, x, y, radius);
    cloud.addColorStop(0, 'rgba(255,255,255,0.5)');
    cloud.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = cloud;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createCloudTexture() {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  for (let i = 0; i < 7; i += 1) {
    const x = 60 + i * 24 + Math.random() * 20;
    const y = 118 + Math.sin(i) * 20;
    const radius = 34 + Math.random() * 20;
    const puff = ctx.createRadialGradient(x, y, 4, x, y, radius);
    puff.addColorStop(0, 'rgba(255,255,255,0.72)');
    puff.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = puff;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createFabricTexture(base, palette) {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 580; i += 1) {
    ctx.fillStyle = palette[Math.floor(Math.random() * palette.length)];
    ctx.globalAlpha = 0.12 + Math.random() * 0.28;
    const x = Math.random() * size;
    const y = Math.random() * size;
    const w = 3 + Math.random() * 18;
    const h = 2 + Math.random() * 10;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.random() * Math.PI);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
  const texture = new THREE.CanvasTexture(c);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1.2, 1.6);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createFabricMaterial(base, palette, roughness = 0.84) {
  return new THREE.MeshStandardMaterial({
    map: createFabricTexture(base, palette),
    color: 0xffffff,
    roughness,
  });
}

function makeTerrain(centerZ, material) {
  const geometry = new THREE.PlaneGeometry(140, 74, 90, 48);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i += 1) {
    const x = position.getX(i);
    const worldZ = position.getZ(i) + centerZ;
    position.setY(i, terrainHeight(x, worldZ));
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.z = centerZ;
  mesh.receiveShadow = true;
  worldGroup.add(mesh);
}

function box({
  x,
  y,
  z,
  sx,
  sy,
  sz,
  material,
  cast = true,
  receive = true,
  rotationY = 0,
}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), material);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  worldGroup.add(mesh);
  return mesh;
}

function cylinder({
  x,
  y,
  z,
  radius = 0.5,
  height = 1,
  material,
  radial = 16,
  rotationX = 0,
  rotationZ = 0,
}) {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, height, radial),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotationX;
  mesh.rotation.z = rotationZ;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  worldGroup.add(mesh);
  return mesh;
}

function makeLabel(text, width = 380, height = 96) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  const ctx = c.getContext('2d');
  ctx.fillStyle = 'rgba(8, 15, 19, 0.72)';
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, width - 6, height - 6);
  ctx.fillStyle = '#f4f8f2';
  ctx.font = '700 34px Inter, Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, width / 2, height / 2);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    transparent: true,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(9.5, 2.4), material);
}

function createSkyDome() {
  // Sky is now handled by the physically-based Sky shader (see top of file)
}

function createCloudLayer() {
  const cloudTexture = createCloudTexture();
  for (let i = 0; i < 16; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: cloudTexture,
      transparent: true,
      opacity: 0.3 + Math.random() * 0.22,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(
      -85 + Math.random() * 170,
      38 + Math.random() * 26,
      -66 + Math.random() * 126,
    );
    const scale = 18 + Math.random() * 28;
    sprite.scale.set(scale * 1.8, scale * 0.7, 1);
    scene.add(sprite);
    state.effects.push({
      type: 'cloud',
      mesh: sprite,
      life: Infinity,
      speed: 0.6 + Math.random() * 0.7,
    });
  }
}

function createDistantHills() {
  const hillMat = new THREE.MeshStandardMaterial({
    color: 0x7d8772,
    roughness: 1,
    metalness: 0,
  });
  for (let i = 0; i < 18; i += 1) {
    const width = 16 + Math.random() * 26;
    const height = 7 + Math.random() * 16;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(width, height, 5 + Math.floor(Math.random() * 3)),
      hillMat,
    );
    hill.position.set(-86 + i * 10 + Math.random() * 8, height / 2 - 1, 82 + Math.random() * 16);
    hill.rotation.y = Math.random() * Math.PI;
    hill.scale.z = 0.45 + Math.random() * 0.4;
    hill.receiveShadow = true;
    scene.add(hill);
  }
}

function createRoadMarkings() {
  const paint = new THREE.MeshBasicMaterial({
    color: 0xe8e2cd,
    transparent: true,
    opacity: 0.72,
  });
  for (let x = -64; x <= 64; x += 8) {
    box({
      x,
      y: 0.122,
      z: -5.8,
      sx: 4.2,
      sy: 0.012,
      sz: 0.12,
      material: paint,
      cast: false,
      receive: false,
    });
  }
  [-8.1, -3.5].forEach((z) => {
    box({
      x: 0,
      y: 0.126,
      z,
      sx: 138,
      sy: 0.012,
      sz: 0.08,
      material: paint,
      cast: false,
      receive: false,
    });
  });
}

function createBorderLighting() {
  const poleMat = new THREE.MeshStandardMaterial({
    color: 0x262c2b,
    roughness: 0.55,
    metalness: 0.45,
  });
  const lampMat = new THREE.MeshBasicMaterial({ color: 0xfff2b6 });
  for (let x = -60; x <= 60; x += 20) {
    const h = terrainHeight(x, -8.6);
    cylinder({
      x,
      y: h + 2.9,
      z: -8.6,
      radius: 0.07,
      height: 5.8,
      material: poleMat,
      radial: 10,
    });
    box({
      x,
      y: h + 5.65,
      z: -7.72,
      sx: 0.32,
      sy: 0.18,
      sz: 1.5,
      material: poleMat,
      rotationY: 0,
    });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 8), lampMat);
    lamp.position.set(x, h + 5.55, -6.95);
    worldGroup.add(lamp);
  }
}

function createConcreteBarriers() {
  const mat = new THREE.MeshStandardMaterial({
    map: createConcreteTexture(),
    color: 0xffffff,
    roughness: 0.86,
  });
  for (let x = -58; x <= 58; x += 8) {
    const z = -1.95 + Math.sin(x * 0.15) * 0.08;
    const h = terrainHeight(x, z);
    const barrier = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.75, 0.62), mat);
    const top = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.32, 0.42), mat);
    base.position.y = 0.38;
    top.position.y = 0.9;
    barrier.add(base, top);
    barrier.position.set(x, h, z);
    barrier.rotation.y = Math.sin(x * 0.07) * 0.06;
    barrier.traverse((obj) => {
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    worldGroup.add(barrier);
  }
}

function createGrassField() {
  const bladeGeometry = new THREE.PlaneGeometry(0.075, 0.82, 1, 3);
  bladeGeometry.translate(0, 0.41, 0);
  const pos = bladeGeometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    pos.setX(i, pos.getX(i) + Math.pow(y / 0.82, 1.8) * 0.045);
  }
  bladeGeometry.computeVertexNormals();
  const bladeMaterial = new THREE.MeshStandardMaterial({
    color: 0x67964a,
    emissive: 0x162810,
    emissiveIntensity: 0.18,
    roughness: 0.94,
    side: THREE.DoubleSide,
    vertexColors: true,
  });
  const count = 4000;
  const grass = new THREE.InstancedMesh(bladeGeometry, bladeMaterial, count);
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let i = 0; i < count; i += 1) {
    const x = -68 + Math.random() * 136;
    const z = -70 + Math.random() * 62;
    if (z > -4 || Math.abs(z + 5.8) < 4.6) {
      dummy.scale.setScalar(0.001);
    } else {
      const s = 0.45 + Math.random() * 1.1;
      dummy.position.set(x, terrainHeight(x, z) + 0.02, z);
      dummy.rotation.set(0, Math.random() * Math.PI, THREE.MathUtils.randFloat(-0.15, 0.15));
      dummy.scale.set(0.75 + Math.random() * 0.85, s, 0.75 + Math.random() * 0.85);
    }
    dummy.updateMatrix();
    grass.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.25 + Math.random() * 0.09, 0.4 + Math.random() * 0.22, 0.38 + Math.random() * 0.2);
    grass.setColorAt(i, color);
  }
  grass.castShadow = false;
  grass.receiveShadow = false;
  worldGroup.add(grass);
}

function createSandField() {
  const rippleMaterial = new THREE.MeshStandardMaterial({
    color: 0xb99a68,
    roughness: 0.96,
    metalness: 0,
    transparent: true,
    opacity: 0.48,
  });
  const rippleGeometry = new THREE.BoxGeometry(1, 0.018, 0.055);
  const rippleCount = 800;
  const ripples = new THREE.InstancedMesh(rippleGeometry, rippleMaterial, rippleCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < rippleCount; i += 1) {
    const x = -68 + Math.random() * 136;
    const z = 6 + Math.random() * 66;
    dummy.position.set(x, terrainHeight(x, z) + 0.035, z);
    dummy.rotation.set(0, THREE.MathUtils.randFloat(-0.42, 0.42), 0);
    dummy.scale.set(0.8 + Math.random() * 3.2, 1, 0.6 + Math.random() * 1.4);
    dummy.updateMatrix();
    ripples.setMatrixAt(i, dummy.matrix);
  }
  ripples.receiveShadow = true;
  worldGroup.add(ripples);

  const scrubGeometry = new THREE.ConeGeometry(0.18, 0.7, 5);
  const scrubMaterial = new THREE.MeshStandardMaterial({
    color: 0x8e835a,
    roughness: 0.98,
  });
  const scrubCount = 320;
  const scrub = new THREE.InstancedMesh(scrubGeometry, scrubMaterial, scrubCount);
  for (let i = 0; i < scrubCount; i += 1) {
    const x = -68 + Math.random() * 136;
    const z = 8 + Math.random() * 62;
    dummy.position.set(x, terrainHeight(x, z) + 0.18, z);
    dummy.rotation.set(THREE.MathUtils.randFloat(-0.22, 0.22), Math.random() * Math.PI, THREE.MathUtils.randFloat(-0.18, 0.18));
    const s = 0.35 + Math.random() * 1.25;
    dummy.scale.set(s, 0.45 + Math.random() * 1.2, s);
    dummy.updateMatrix();
    scrub.setMatrixAt(i, dummy.matrix);
  }
  scrub.castShadow = true;
  scrub.receiveShadow = true;
  worldGroup.add(scrub);
}

function createPebbleField() {
  const pebbleMaterial = applyPbrDetail(
    new THREE.MeshStandardMaterial({
      color: 0x857a68,
      roughness: 0.97,
    }),
    { bumpScale: 0.06, repeat: [3, 3] },
  );
  const pebbleGeometry = new THREE.DodecahedronGeometry(0.18, 1);
  const count = 1000;
  const pebbles = new THREE.InstancedMesh(pebbleGeometry, pebbleMaterial, count);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i += 1) {
    const desert = Math.random() > 0.35;
    const x = -69 + Math.random() * 138;
    const z = desert ? 5 + Math.random() * 67 : -68 + Math.random() * 58;
    if (!desert && Math.abs(z + 5.8) < 7) {
      dummy.scale.setScalar(0.001);
    } else {
      const s = desert ? 0.35 + Math.random() * 1.1 : 0.2 + Math.random() * 0.55;
      dummy.position.set(x, terrainHeight(x, z) + 0.07 * s, z);
      dummy.rotation.set(Math.random() * Math.PI, Math.random() * Math.PI, Math.random() * Math.PI);
      dummy.scale.set(s * (0.8 + Math.random()), s * (0.18 + Math.random() * 0.42), s * (0.7 + Math.random() * 1.1));
    }
    dummy.updateMatrix();
    pebbles.setMatrixAt(i, dummy.matrix);
  }
  pebbles.castShadow = true;
  pebbles.receiveShadow = true;
  worldGroup.add(pebbles);
}

function createAtmosphericDust() {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  const gradient = ctx.createRadialGradient(64, 64, 2, 64, 64, 58);
  gradient.addColorStop(0, 'rgba(224,201,159,0.55)');
  gradient.addColorStop(1, 'rgba(224,201,159,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  for (let i = 0; i < 18; i += 1) {
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      opacity: 0.05 + Math.random() * 0.07,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(material);
    sprite.position.set(-70 + Math.random() * 140, 1.2 + Math.random() * 5.5, 3 + Math.random() * 70);
    const s = 10 + Math.random() * 24;
    sprite.scale.set(s * 2.2, s, 1);
    scene.add(sprite);
    state.effects.push({
      type: 'dust',
      mesh: sprite,
      life: Infinity,
      speed: 0.45 + Math.random() * 1.1,
    });
  }
}

function createBoulder(x, z, scale = 1) {
  const h = terrainHeight(x, z);
  if (!createBoulder.material) {
    createBoulder.material = applyPbrDetail(
      new THREE.MeshStandardMaterial({
        color: 0x746f65,
        roughness: 0.96,
      }),
      { bumpScale: 0.08, roughnessBase: 165, roughnessContrast: 72, repeat: [2.5, 2.5] },
    );
  }
  const boulder = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.6 + Math.random() * 1.2, 1),
    createBoulder.material,
  );
  boulder.position.set(x, h + 0.24 * scale, z);
  boulder.rotation.set(Math.random(), Math.random(), Math.random());
  boulder.scale.set(
    scale * (0.8 + Math.random() * 0.7),
    scale * (0.45 + Math.random() * 0.65),
    scale * (0.8 + Math.random() * 0.8),
  );
  boulder.castShadow = true;
  boulder.receiveShadow = true;
  worldGroup.add(boulder);
}

function createTree(x, z, size = 1, dry = false) {
  const h = terrainHeight(x, z);
  const tree = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * size, 0.28 * size, 2.5 * size, 10),
    new THREE.MeshStandardMaterial({
      color: dry ? 0x6b5841 : 0x5a3e2b,
      roughness: 0.92,
    }),
  );
  trunk.position.y = 1.25 * size;
  tree.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({
    color: dry ? 0x8f865a : 0x3f6f39,
    roughness: 0.88,
  });
  if (dry) {
    for (let i = 0; i < 5; i += 1) {
      const branch = new THREE.Mesh(
        new THREE.CylinderGeometry(0.025 * size, 0.055 * size, 1.8 * size, 6),
        trunk.material,
      );
      branch.position.y = (2.1 + i * 0.22) * size;
      branch.rotation.z = THREE.MathUtils.randFloat(-0.85, 0.85);
      branch.rotation.x = THREE.MathUtils.randFloat(-0.45, 0.45);
      tree.add(branch);
    }
  } else {
    // More realistic canopy using multiple intersecting, slightly flattened icosahedrons
    for (let i = 0; i < 5; i += 1) {
      const crown = new THREE.Mesh(
        new THREE.IcosahedronGeometry((0.95 - i * 0.1) * size, 1),
        foliageMat,
      );
      crown.position.set(
        THREE.MathUtils.randFloat(-0.35, 0.35) * size,
        (2.15 + i * 0.45) * size,
        THREE.MathUtils.randFloat(-0.3, 0.3) * size,
      );
      crown.rotation.set(Math.random(), Math.random(), Math.random());
      crown.scale.set(1.2, 0.8, 1.1); // Slightly flattened like typical leaves bunching
      crown.castShadow = true;
      crown.receiveShadow = true;
      tree.add(crown);
    }
    const lowerCrown = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.85 * size, 1),
      foliageMat,
    );
    lowerCrown.position.set(0, 1.8 * size, 0);
    lowerCrown.rotation.set(Math.random(), Math.random(), Math.random());
    lowerCrown.scale.set(1.4, 0.6, 1.3);
    lowerCrown.castShadow = true;
    lowerCrown.receiveShadow = true;
    tree.add(lowerCrown);
  }

  tree.position.set(x, h, z);
  tree.rotation.y = Math.random() * Math.PI;
  tree.traverse((obj) => {
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  worldGroup.add(tree);
}

function createGroundDetails() {
  createGrassField();
  createSandField();
  createPebbleField();
  createAtmosphericDust();
  for (let i = 0; i < 82; i += 1) {
    const x = -64 + Math.random() * 128;
    const z = -66 + Math.random() * 48;
    if (Math.abs(z + 5.8) > 6) createTree(x, z, 0.65 + Math.random() * 0.95, false);
  }
  for (let i = 0; i < 62; i += 1) {
    const x = -66 + Math.random() * 132;
    const z = 12 + Math.random() * 58;
    createTree(x, z, 0.45 + Math.random() * 0.75, true);
  }
  for (let i = 0; i < 150; i += 1) {
    const x = -68 + Math.random() * 136;
    const z = -66 + Math.random() * 132;
    if (Math.abs(z) > 8 && Math.abs(z + 5.8) > 6) createBoulder(x, z, 0.45 + Math.random() * 1.1);
  }
}

function createEnvironment() {
  createSkyDome();
  createCloudLayer();
  createDistantHills();

  materials.road.map = createAsphaltTexture();
  materials.road.color.set(0xffffff);
  materials.road.roughness = 0.72;
  materials.road.metalness = 0.02;
  applyPbrDetail(materials.road, { bumpScale: 0.022, roughnessBase: 115, roughnessContrast: 78, repeat: [18, 1.4] });
  materials.concrete.map = createConcreteTexture();
  materials.concrete.color.set(0xffffff);
  materials.concrete.roughness = 0.88;
  applyPbrDetail(materials.concrete, { bumpScale: 0.032, roughnessBase: 172, roughnessContrast: 46, repeat: [22, 2] });

  const aTexture = createNoiseTexture(
    ['#567d49', '#6f9563', '#466c43', '#8a9d6a', '#355938'],
    '#627f54',
  );
  const bTexture = createNoiseTexture(
    ['#8a7455', '#a18a66', '#6f6049', '#b29972', '#65513a'],
    '#8d7454',
  );
  aTexture.wrapS = THREE.ClampToEdgeWrapping;
  aTexture.wrapT = THREE.ClampToEdgeWrapping;
  bTexture.wrapS = THREE.ClampToEdgeWrapping;
  bTexture.wrapT = THREE.ClampToEdgeWrapping;
  aTexture.repeat.set(1, 1);
  bTexture.repeat.set(1, 1);
  const grassTerrainMaterial = applyPbrDetail(
    new THREE.MeshStandardMaterial({ map: aTexture, color: 0xffffff, roughness: 0.94 }),
    { bumpScale: 0.06, roughnessBase: 160, roughnessContrast: 58, repeat: [2, 1] },
  );
  const sandTerrainMaterial = applyPbrDetail(
    new THREE.MeshStandardMaterial({ map: bTexture, color: 0xffffff, roughness: 0.98 }),
    { bumpScale: 0.075, roughnessBase: 185, roughnessContrast: 44, repeat: [2, 1] },
  );
  makeTerrain(
    -37,
    grassTerrainMaterial,
  );
  makeTerrain(
    37,
    sandTerrainMaterial,
  );

  box({
    x: 0,
    y: 0.045,
    z: -5.8,
    sx: 140,
    sy: 0.08,
    sz: 5.2,
    material: materials.road,
    cast: false,
  });
  box({
    x: 0,
    y: 0.065,
    z: 2.3,
    sx: 140,
    sy: 0.06,
    sz: 2.1,
    material: materials.concrete,
    cast: false,
  });
  createRoadMarkings();
  createConcreteBarriers();

  for (let x = -66; x <= 66; x += 6) {
    cylinder({
      x,
      y: terrainHeight(x, 0) + 1.55,
      z: 0,
      radius: 0.09,
      height: 3.1,
      material: materials.darkMetal,
      radial: 10,
    });
  }
  [0.9, 1.8, 2.75].forEach((y) => {
    box({
      x: 0,
      y,
      z: 0,
      sx: 134,
      sy: 0.08,
      sz: 0.08,
      material: materials.metal,
    });
  });

  const wirePoints = [];
  for (let i = 0; i <= 520; i += 1) {
    const t = i / 520;
    wirePoints.push(
      new THREE.Vector3(
        -67 + 134 * t,
        3.32 + Math.sin(t * Math.PI * 86) * 0.17,
        Math.cos(t * Math.PI * 86) * 0.18,
      ),
    );
  }
  const wire = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(wirePoints),
    new THREE.LineBasicMaterial({ color: 0xc8d3d0 }),
  );
  worldGroup.add(wire);

  [-51, -6, 43].forEach((x, index) => createWatchTower(x, -9 - index * 0.5));
  createBorderLighting();
  createWeaponMounts();
  createVillage();
  createCountryBOutpost();
  createGroundDetails();
  createSunDiscs();

  const signA = makeLabel('COUNTRY A - CIVILIAN SIDE');
  signA.position.set(37, 4.1, -24);
  signA.rotation.y = -0.24;
  worldGroup.add(signA);

  const signB = makeLabel('COUNTRY B - BORDER APPROACH');
  signB.position.set(-35, 4.1, 28);
  signB.rotation.y = Math.PI + 0.18;
  worldGroup.add(signB);
}

function createWatchTower(x, z) {
  const ground = terrainHeight(x, z);
  const legMat = materials.darkMetal;
  [-1.45, 1.45].forEach((dx) => {
    [-1.45, 1.45].forEach((dz) => {
      cylinder({
        x: x + dx,
        y: ground + 2.5,
        z: z + dz,
        radius: 0.08,
        height: 5,
        material: legMat,
        radial: 8,
      });
    });
  });
  box({
    x,
    y: ground + 5.1,
    z,
    sx: 4.4,
    sy: 0.28,
    sz: 4.4,
    material: materials.concrete,
  });
  box({
    x,
    y: ground + 6.1,
    z,
    sx: 3.1,
    sy: 1.8,
    sz: 3.1,
    material: new THREE.MeshStandardMaterial({
      color: 0x7b887e,
      roughness: 0.62,
      metalness: 0.12,
    }),
  });
  const lens = cylinder({
    x,
    y: ground + 6.3,
    z: z + 1.85,
    radius: 0.18,
    height: 0.85,
    material: materials.darkMetal,
    radial: 12,
    rotationX: Math.PI / 2,
  });
  lens.userData.isCamera = true;
  createRotatingBeacon(x + 1.85, ground + 6.95, z - 1.85);
}

function createRotatingBeacon(x, y, z) {
  const beacon = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.18, 0.12, 16),
    materials.darkMetal,
  );
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 12, 8),
    new THREE.MeshStandardMaterial({
      color: 0xff4242,
      emissive: 0xff1616,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.75,
    }),
  );
  base.castShadow = true;
  bulb.position.y = 0.16;
  beacon.add(base, bulb);
  beacon.position.set(x, y, z);
  beacon.userData.spin = true;
  worldGroup.add(beacon);
  state.effects.push({ type: 'beacon', mesh: beacon, life: Infinity });
}

function createWeaponMounts() {
  weapons.forEach((weapon) => {
    const ground = terrainHeight(weapon.origin.x, weapon.origin.z);
    const mount = new THREE.Group();
    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.75, 0.95, 0.45, 18),
      materials.darkMetal,
    );
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.72, 0.95), materials.metal);
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 2.3, 14),
      materials.darkMetal,
    );
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 1.45;
    head.position.y = 0.64;
    mount.add(base, head, barrel);
    mount.position.set(weapon.origin.x, ground + 0.35, weapon.origin.z);
    mount.lookAt(weapon.origin.x, ground + 0.35, 18);
    mount.traverse((obj) => {
      obj.castShadow = true;
      obj.receiveShadow = true;
    });
    worldGroup.add(mount);
  });

  box({
    x: -55,
    y: 0.09,
    z: -31,
    sx: 11,
    sy: 0.12,
    sz: 11,
    material: new THREE.MeshStandardMaterial({
      color: 0x2f3936,
      roughness: 0.86,
    }),
    cast: false,
  });
  const padRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.8, 0.07, 8, 80),
    new THREE.MeshStandardMaterial({
      color: 0x64d8ff,
      emissive: 0x0c5b80,
      emissiveIntensity: 0.25,
    }),
  );
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(-55, 0.18, -31);
  worldGroup.add(padRing);
}

function createVillage() {
  const houseMaterial = new THREE.MeshStandardMaterial({
    color: 0xd4c29b,
    roughness: 0.78,
  });
  const roofMaterial = new THREE.MeshStandardMaterial({
    color: 0x8d4b3d,
    roughness: 0.72,
  });
  const doorMaterial = new THREE.MeshStandardMaterial({
    color: 0x4a3328,
    roughness: 0.82,
  });
  const windowMaterial = new THREE.MeshStandardMaterial({
    color: 0x6bb2cf,
    emissive: 0x103646,
    emissiveIntensity: 0.12,
    roughness: 0.3,
  });
  [
    [31, -39, 5.6, 3.2, 5],
    [41, -34, 6.4, 3.6, 4.2],
    [49, -43, 4.7, 3.1, 4.9],
    [25, -49, 5.2, 3.4, 4.2],
  ].forEach(([x, z, sx, sy, sz]) => {
    const h = terrainHeight(x, z);
    box({ x, y: h + sy / 2, z, sx, sy, sz, material: houseMaterial });
    box({
      x: x - sx * 0.24,
      y: h + 0.72,
      z: z - sz / 2 - 0.035,
      sx: 0.82,
      sy: 1.42,
      sz: 0.08,
      material: doorMaterial,
    });
    [-0.2, 0.26].forEach((offset) => {
      box({
        x: x + sx * offset,
        y: h + sy * 0.62,
        z: z - sz / 2 - 0.045,
        sx: 0.72,
        sy: 0.58,
        sz: 0.07,
        material: windowMaterial,
      });
    });
    const roof = new THREE.Mesh(
      new THREE.ConeGeometry(Math.max(sx, sz) * 0.72, 1.8, 4),
      roofMaterial,
    );
    roof.position.set(x, h + sy + 0.75, z);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    roof.receiveShadow = true;
    worldGroup.add(roof);
  });

  for (let i = 0; i < 8; i += 1) {
    const x = 26 + Math.random() * 28;
    const z = -51 + Math.random() * 20;
    const civilian = createCivilian(x, z);
    state.civilians.push(civilian);
  }
}

function createCountryBOutpost() {
  const mat = new THREE.MeshStandardMaterial({ color: 0x66523b, roughness: 0.9 });
  const tarp = new THREE.MeshStandardMaterial({
    color: 0x4f4a3e,
    roughness: 0.78,
    metalness: 0.05,
  });
  [
    [-48, 48, 8, 3, 5],
    [-35, 54, 5, 2.6, 6],
    [38, 49, 7, 2.8, 5],
  ].forEach(([x, z, sx, sy, sz]) => {
    const h = terrainHeight(x, z);
    box({ x, y: h + sy / 2, z, sx, sy, sz, material: mat });
    box({
      x,
      y: h + sy + 0.08,
      z,
      sx: sx + 0.35,
      sy: 0.14,
      sz: sz + 0.35,
      material: tarp,
      rotationY: THREE.MathUtils.randFloat(-0.08, 0.08),
    });
    box({
      x: x + sx / 2 + 0.04,
      y: h + 0.85,
      z: z - sz * 0.16,
      sx: 0.08,
      sy: 1.3,
      sz: 0.9,
      material: new THREE.MeshStandardMaterial({ color: 0x1f2320, roughness: 0.8 }),
    });
  });

  const bagMat = new THREE.MeshStandardMaterial({ color: 0x9b8a66, roughness: 0.9 });
  for (let i = 0; i < 18; i += 1) {
    const x = -17 + i * 1.9;
    const z = 38 + Math.sin(i * 0.75) * 1.4;
    const h = terrainHeight(x, z);
    cylinder({
      x,
      y: h + 0.3,
      z,
      radius: 0.28,
      height: 1.2,
      material: bagMat,
      radial: 10,
      rotationZ: Math.PI / 2,
    });
  }

  for (let i = 0; i < 18; i += 1) {
    const x = -67 + Math.random() * 134;
    const z = 16 + Math.random() * 52;
    const h = terrainHeight(x, z);
    const boulder = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.7 + Math.random() * 1.6, 0),
      new THREE.MeshStandardMaterial({
        color: 0x77644f,
        roughness: 0.94,
      }),
    );
    boulder.position.set(x, h + 0.35, z);
    boulder.rotation.set(Math.random(), Math.random(), Math.random());
    boulder.scale.y = 0.55 + Math.random() * 0.8;
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    worldGroup.add(boulder);
  }
}

function createSunDiscs() {
  // Sun disc handled by Sky shader now
}

function createCivilian(x, z) {
  const group = createPersonModel({ civilian: true });
  group.position.set(x, terrainHeight(x, z), z);
  group.userData.home = new THREE.Vector3(x, 0, z);
  group.userData.phase = Math.random() * Math.PI * 2;
  worldGroup.add(group);
  return group;
}

function createCapsuleMesh(radius, length, material, segments = 12) {
  return new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, length, 7, segments),
    material,
  );
}

function createHumanLimb({ radius, length, material, handMaterial, bootMaterial, isArm = false }) {
  const group = new THREE.Group();
  const limb = createCapsuleMesh(radius, length, material, 10);
  limb.position.y = -length * 0.5;
  group.add(limb);

  if (isArm) {
    const hand = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.05, 10, 8), handMaterial);
    hand.position.y = -length - radius * 1.15;
    group.add(hand);
  } else {
    const boot = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.3, radius * 1.2, radius * 3.2), bootMaterial);
    boot.position.set(0, -length - radius * 0.85, radius * 0.42);
    group.add(boot);
  }
  return group;
}

function createPersonModel({ armed = false, soldier = false, civilian = false } = {}) {
  const group = new THREE.Group();

  const skinPalette = [0xc58f67, 0xb47a55, 0xd0a27a, 0x8f6048];
  const skinColor = skinPalette[Math.floor(Math.random() * skinPalette.length)];
  const skin = new THREE.MeshStandardMaterial({
    color: skinColor,
    roughness: 0.68,
  });
  const bootMaterial = new THREE.MeshStandardMaterial({
    color: civilian ? 0x30343a : 0x171d1d,
    roughness: 0.76,
  });
  const uniform = civilian
    ? createFabricMaterial(
        Math.random() > 0.5 ? '#376b8f' : '#84624f',
        ['#2f5573', '#7f9fb1', '#9a7862', '#263c4a'],
        0.82,
      )
    : soldier
      ? createFabricMaterial('#324f3a', ['#243729', '#52714d', '#1c2b23', '#6c7f58'], 0.86)
      : createFabricMaterial(
          armed ? '#463532' : '#302d29',
          armed ? ['#5e3832', '#2a2320', '#715146'] : ['#4a4741', '#25221f', '#5a554d'],
          0.88,
        );
  const vestMaterial = new THREE.MeshStandardMaterial({
    color: soldier ? 0x1f3329 : armed ? 0x2a211e : 0x262a2a,
    roughness: 0.74,
  });

  const torso = createCapsuleMesh(0.27, 0.54, uniform, 16);
  torso.position.y = 1.12;
  torso.scale.set(1.08, 1, 0.78);
  group.add(torso);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.24, 0.27), uniform);
  pelvis.position.y = 0.76;
  group.add(pelvis);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.16, 12), skin);
  neck.position.y = 1.48;
  group.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 18, 12), skin);
  head.position.y = 1.69;
  head.scale.set(0.92, 1.06, 0.88);
  group.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), skin);
  nose.position.set(0, 1.68, 0.205);
  nose.scale.set(0.9, 0.8, 1.45);
  group.add(nose);

  const hairOrHelmet = new THREE.Mesh(
    new THREE.SphereGeometry(soldier ? 0.235 : 0.225, 18, 8),
    new THREE.MeshStandardMaterial({
      color: soldier ? 0x25352d : civilian ? 0x2b211b : 0x1f1c19,
      roughness: 0.7,
      metalness: soldier ? 0.08 : 0,
    }),
  );
  hairOrHelmet.position.y = soldier ? 1.81 : 1.79;
  hairOrHelmet.scale.set(1, soldier ? 0.54 : 0.42, 0.96);
  group.add(hairOrHelmet);

  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.12), vestMaterial);
  vest.position.set(0, 1.12, 0.19);
  group.add(vest);

  const pack = new THREE.Mesh(
    new THREE.BoxGeometry(soldier ? 0.38 : 0.28, soldier ? 0.56 : 0.42, 0.18),
    new THREE.MeshStandardMaterial({
      color: soldier ? 0x1a2b24 : 0x221f1d,
      roughness: 0.8,
    }),
  );
  pack.position.set(0, 1.09, -0.27);
  group.add(pack);

  const leftLeg = createHumanLimb({
    radius: 0.095,
    length: 0.66,
    material: uniform,
    handMaterial: skin,
    bootMaterial,
  });
  const rightLeg = createHumanLimb({
    radius: 0.095,
    length: 0.66,
    material: uniform,
    handMaterial: skin,
    bootMaterial,
  });
  leftLeg.position.set(-0.16, 0.7, 0);
  rightLeg.position.set(0.16, 0.7, 0);
  group.add(leftLeg, rightLeg);

  const leftArm = createHumanLimb({
    radius: 0.078,
    length: 0.58,
    material: uniform,
    handMaterial: skin,
    bootMaterial,
    isArm: true,
  });
  const rightArm = createHumanLimb({
    radius: 0.078,
    length: 0.58,
    material: uniform,
    handMaterial: skin,
    bootMaterial,
    isArm: true,
  });
  leftArm.position.set(-0.35, 1.36, 0.02);
  rightArm.position.set(0.35, 1.36, 0.02);
  leftArm.rotation.z = 0.14;
  rightArm.rotation.z = -0.14;
  group.add(leftArm, rightArm);

  if (armed) {
    const weapon = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(0.08, 0.1, 0.68),
      materials.darkMetal,
    );
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.025, 0.025, 0.62, 10),
      materials.darkMetal,
    );
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.08), materials.darkMetal);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = 0.48;
    grip.position.set(0, -0.15, -0.08);
    weapon.add(body, barrel, grip);
    weapon.position.set(0.24, 1.05, 0.25);
    weapon.rotation.set(0.18, -0.36, -0.15);
    group.add(weapon);
  }

  if (soldier) {
    const visor = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.1, 0.08),
      new THREE.MeshStandardMaterial({
        color: 0x11191b,
        metalness: 0.3,
        roughness: 0.4,
      }),
    );
    visor.position.set(0, 1.4, 0.2);
    group.add(visor);

    [-0.19, 0.19].forEach((x) => {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.18, 0.08), vestMaterial);
      pouch.position.set(x, 0.98, 0.27);
      group.add(pouch);
    });
  }

  if (civilian) {
    vest.visible = false;
    pack.visible = false;
    const scarf = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.025, 8, 20),
      new THREE.MeshStandardMaterial({
        color: 0xdfc58f,
        roughness: 0.9,
      }),
    );
    scarf.position.y = 1.48;
    scarf.rotation.x = Math.PI / 2;
    group.add(scarf);
  }

  group.traverse((obj) => {
    obj.castShadow = true;
    obj.receiveShadow = true;
  });
  group.userData.limbs = {
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
  };
  group.userData.walkPhase = Math.random() * Math.PI * 2;
  return group;
}

function spawnWave() {
  const wave = state.waveNumber;
  const groupId = `G-${Math.ceil(Math.random() * 99)}`;
  const baseCount = Math.random() > 0.58 ? THREE.MathUtils.randInt(2, 4) : 1;
  const count = Math.min(baseCount + Math.floor(wave / 4), 6);
  const baseX = THREE.MathUtils.randFloat(-46, 46);
  const armedChance = Math.min(0.3 + wave * 0.05, 0.85);
  const armedCluster = count > 1 || Math.random() < armedChance;
  for (let i = 0; i < count; i += 1) {
    const x = THREE.MathUtils.clamp(baseX + (i - (count - 1) / 2) * 3.2, -62, 62);
    const z = 60 + Math.random() * 6;
    const armed = armedCluster ? Math.random() < armedChance : Math.random() > 0.62;
    createIntruder(x, z, armed, groupId);
  }
  state.waveNumber += 1;
  if (ui.waveDisplay) ui.waveDisplay.textContent = String(state.waveNumber);
  addLog(
    `Wave ${wave}: ${count > 1 ? 'Group' : 'Single'} movement detected north of border sector ${sectorName(baseX)}.`,
    count > 1 ? 'warning' : 'info',
  );
  audio.playDetection();
}

function createIntruder(x, z, armed, groupId) {
  const group = createPersonModel({ armed });
  group.position.set(x, terrainHeight(x, z), z);
  group.userData.targetable = true;
  group.userData.id = state.nextId;
  const target = new THREE.Vector3(
    THREE.MathUtils.clamp(x + THREE.MathUtils.randFloat(-12, 12), -58, 58),
    0,
    -42 - Math.random() * 10,
  );
  const intruder = {
    id: state.nextId,
    label: `T-${String(state.nextId).padStart(2, '0')}`,
    group,
    armed,
    groupId,
    target,
    speed: armed ? THREE.MathUtils.randFloat(2.3, 3.1) : THREE.MathUtils.randFloat(1.8, 2.4),
    confidence: THREE.MathUtils.randFloat(0.82, 0.96),
    status: 'active',
    engagedBy: null,
    removeTimer: null,
  };
  state.nextId += 1;
  clickableObjects.push(group);
  state.intruders.push(intruder);
  worldGroup.add(group);
  selectTarget(intruder.id);
  return intruder;
}

function sectorName(x) {
  if (x < -24) return 'West';
  if (x > 24) return 'East';
  return 'Central';
}

function addLog(message, tone = 'info') {
  const item = { message, tone, at: new Date() };
  const article = document.createElement('article');
  article.className = tone;
  const time = item.at.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  article.innerHTML = `<p>${message}</p><time>${time}</time>`;
  ui.eventLog.prepend(article);
  while (ui.eventLog.children.length > 5) {
    ui.eventLog.lastElementChild.remove();
  }
}

function selectTarget(id) {
  const target = state.intruders.find((intruder) => intruder.id === id && intruder.status === 'active');
  state.selectedId = target ? id : null;
  updateSelectedUi();
}

function getSelectedOrNearest() {
  const selected = state.intruders.find(
    (intruder) => intruder.id === state.selectedId && intruder.status === 'active',
  );
  if (selected) return selected;
  const active = state.intruders
    .filter((intruder) => intruder.status === 'active')
    .sort((a, b) => a.group.position.z - b.group.position.z);
  if (active[0]) selectTarget(active[0].id);
  return active[0] ?? null;
}

function raiseAlarm(target = getSelectedOrNearest(), automatic = false) {
  if (!target) {
    addLog('Alarm request ignored: no detected target available.', 'warning');
    return;
  }
  if (target.engagedBy) {
    addLog(`${target.label} already engaged by ${target.engagedBy}.`, 'warning');
    return;
  }
  target.engagedBy = automatic ? 'AI alarm team' : 'alarm team';
  state.alarms += 1;
  addLog(
    `${automatic ? 'AI' : 'Operator'} started alarm for ${target.label}; border soldiers responding.`,
    'warning',
  );
  audio.playAlarm();
  createPulse(target.group.position, 0xffba4a, 2.3);
  createSoldierTeam(target);
}

function createSoldierTeam(target) {
  const startX = -18 + Math.random() * 36;
  const startZ = -24 - Math.random() * 6;
  for (let i = 0; i < 3; i += 1) {
    const soldier = createPersonModel({ soldier: true });
    const offset = new THREE.Vector3((i - 1) * 1.3, 0, -i * 0.8);
    soldier.position.set(
      startX + offset.x,
      terrainHeight(startX + offset.x, startZ + offset.z),
      startZ + offset.z,
    );
    soldier.scale.setScalar(1.03);
    worldGroup.add(soldier);
    state.soldiers.push({
      mesh: soldier,
      targetId: target.id,
      offset,
      speed: 6.8 + Math.random(),
      done: false,
    });
  }
}

function openWeaponDialog() {
  const target = getSelectedOrNearest();
  if (!target) {
    addLog('Weapon selection blocked: no target selected.', 'warning');
    return;
  }
  if (target.engagedBy) {
    addLog(`${target.label} already has an active response.`, 'warning');
    return;
  }
  renderWeaponOptions();
  ui.weaponDialog.showModal();
}

function renderWeaponOptions() {
  ui.weaponOptions.innerHTML = '';
  weapons.forEach((weapon) => {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = `weapon-option ${weapon.id === state.selectedWeaponId ? 'selected' : ''}`;
    option.innerHTML = `
      <i data-lucide="${weapon.icon}"></i>
      <strong>${weapon.name}</strong>
      <span>${weapon.detail}</span>
    `;
    option.addEventListener('click', () => {
      state.selectedWeaponId = weapon.id;
      renderWeaponOptions();
    });
    ui.weaponOptions.append(option);
  });
  createIcons({ icons: lucideIcons });
}

function fireSelectedWeapon(automatic = false, forcedTarget = null) {
  const target = forcedTarget ?? getSelectedOrNearest();
  if (!target || target.status !== 'active') {
    addLog('Fire command ignored: no active target selected.', 'warning');
    return;
  }
  if (target.engagedBy && !automatic) {
    addLog(`${target.label} already has an active response.`, 'warning');
    return;
  }
  const weapon = weapons.find((item) => item.id === state.selectedWeaponId) ?? weapons[0];
  target.engagedBy = automatic ? 'AI weapon system' : weapon.name;
  state.shots += 1;
  const targetPos = target.group.position.clone().add(new THREE.Vector3(0, 1.1, 0));
  addLog(
    `${automatic ? 'AI authorized' : 'Operator fired'} ${weapon.name} at ${target.label}.`,
    'danger',
  );
  audio.playShot(weapon.id);
  createTracer(weapon.origin, targetPos, weapon.color);
  triggerShake(weapon.id === 'precision' ? 0.5 : 0.25);
  spawnMuzzleFlash(weapon.origin);
  window.setTimeout(() => {
    if (target.status === 'active') {
      spawnImpactExplosion(targetPos);
      neutralizeTarget(target, weapon.id === 'pulse' ? 'pinned by acoustic pulse' : 'neutralized by mounted weapon');
      if (target.armed) state.slowMo = 0.8;
    }
  }, weapon.delay);
}

function sendUavs(automatic = false) {
  let targets = state.intruders.filter(
    (intruder) => intruder.status === 'active' && intruder.armed && !intruder.engagedBy,
  );
  if (!targets.length) {
    const fallback = getSelectedOrNearest();
    targets = fallback && !fallback.engagedBy ? [fallback] : [];
  }
  if (!targets.length) {
    addLog('UAV launch skipped: no available targets.', 'warning');
    return;
  }
  const capped = targets.slice(0, 6);
  state.uavLaunches += capped.length;
  addLog(
    `${automatic ? 'AI launched' : 'Operator launched'} ${capped.length} UAV${capped.length > 1 ? 's' : ''} for armed intruder interception.`,
    'danger',
  );
  audio.playUav(capped.length);
  capped.forEach((target, index) => {
    target.engagedBy = automatic ? 'AI UAV' : 'UAV';
    createDrone(target, index);
  });
}

function createDrone(target, index) {
  const drone = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.18, 0.42),
    new THREE.MeshStandardMaterial({
      color: 0x1f2930,
      metalness: 0.42,
      roughness: 0.46,
    }),
  );
  drone.add(body);
  [
    [-0.48, -0.36],
    [0.48, -0.36],
    [-0.48, 0.36],
    [0.48, 0.36],
  ].forEach(([x, z]) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.04, 0.04), materials.darkMetal);
    arm.position.set(x * 0.5, 0, z);
    const rotor = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.015, 6, 20),
      new THREE.MeshBasicMaterial({ color: 0x9ee8ff }),
    );
    rotor.position.set(x, 0.02, z);
    rotor.rotation.x = Math.PI / 2;
    drone.add(arm, rotor);
  });
  drone.traverse((obj) => {
    obj.castShadow = true;
  });
  drone.position.set(-55 + index * 1.1, 6 + index * 0.45, -31);
  worldGroup.add(drone);
  state.drones.push({
    mesh: drone,
    targetId: target.id,
    speed: 20 + index * 1.5,
    phase: Math.random() * Math.PI * 2,
  });
}

function neutralizeTarget(target, reason) {
  if (!target || target.status !== 'active') return;
  target.status = 'neutralized';
  target.removeTimer = 2.5;
  target.engagedBy = null;
  state.neutralized += 1;
  const points = target.armed ? 150 : 50;
  state.score += points;
  if (ui.scoreDisplay) ui.scoreDisplay.textContent = String(state.score);
  updateRank();
  target.group.traverse((obj) => {
    if (obj.material?.color) obj.material.color.lerp(new THREE.Color(0x9aa3a0), 0.55);
    if (obj.material) obj.material.transparent = true;
  });
  target.group.userData.fallPhase = 0;
  createPulse(target.group.position, 0x00ff88, 3.2);
  audio.playSuccess();
  addLog(`${target.label} ${reason}; sector ${sectorName(target.group.position.x)} secured. +${points}pts`, 'success');
  if (state.selectedId === target.id) state.selectedId = null;
  updateSelectedUi();
}

function updateRank() {
  const s = state.score;
  const r = s >= 2000 ? 'S' : s >= 1200 ? 'A' : s >= 600 ? 'B' : s >= 200 ? 'C' : 'D';
  if (r !== state.rank) {
    state.rank = r;
    if (rankEl) {
      rankEl.textContent = `RANK ${r}`;
      rankEl.classList.add('visible');
      setTimeout(() => rankEl.classList.remove('visible'), 3000);
    }
  }
}

function createTracer(from, to, color) {
  const dir = to.clone().sub(from);
  const geometry = new THREE.BufferGeometry().setFromPoints([from.clone(), to.clone()]);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 1, linewidth: 2 }),
  );
  scene.add(line);
  createPulse(to, color, 2.0);
  state.effects.push({ type: 'fade-line', mesh: line, life: 0.32, maxLife: 0.32 });
}

function createPulse(position, color, maxScale = 2.5) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.35, 0.45, 40),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide,
    }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.copy(position);
  ring.position.y = terrainHeight(position.x, position.z) + 0.08;
  scene.add(ring);
  state.effects.push({
    type: 'pulse',
    mesh: ring,
    life: 0.9,
    maxLife: 0.9,
    maxScale,
  });
}

function animatePerson(group, dt, intensity = 1) {
  const limbs = group.userData.limbs;
  if (!limbs) return;
  group.userData.walkPhase = (group.userData.walkPhase ?? 0) + dt * (6.5 + intensity * 2.4);
  const phase = group.userData.walkPhase;
  const legSwing = Math.sin(phase) * 0.55 * intensity;
  const armSwing = Math.sin(phase + Math.PI) * 0.42 * intensity;
  limbs.leftLeg.rotation.x = legSwing;
  limbs.rightLeg.rotation.x = -legSwing;
  limbs.leftArm.rotation.x = armSwing;
  limbs.rightArm.rotation.x = -armSwing;
  limbs.leftArm.rotation.z = 0.14;
  limbs.rightArm.rotation.z = -0.14;
  group.userData.walkBob = Math.abs(Math.sin(phase)) * 0.025 * intensity;
  // Head bob
  group.children.forEach((child) => {
    if (child.geometry?.type === 'SphereGeometry' && child.position.y > 1.6) {
      child.position.x = Math.sin(phase * 0.5) * 0.015 * intensity;
    }
  });
}

/* ── Particle VFX ── */
function spawnMuzzleFlash(origin) {
  for (let i = 0; i < 4; i += 1) {
    const spark = new THREE.Mesh(
      new THREE.SphereGeometry(0.06 + Math.random() * 0.1, 4, 3),
      new THREE.MeshBasicMaterial({ color: 0xffdd44, transparent: true, opacity: 0.9 }),
    );
    spark.position.copy(origin).add(new THREE.Vector3(0, 0.3, 1.5));
    scene.add(spark);
    state.effects.push({
      type: 'spark',
      mesh: spark,
      life: 0.15 + Math.random() * 0.15,
      maxLife: 0.25,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 6,
        Math.random() * 4,
        (Math.random() - 0.5) * 6,
      ),
    });
  }
  const flash = new THREE.PointLight(0xffaa22, 8, 15);
  flash.position.copy(origin).add(new THREE.Vector3(0, 0.3, 1.5));
  scene.add(flash);
  state.effects.push({ type: 'flash-light', mesh: flash, life: 0.08, maxLife: 0.08 });
}

function spawnImpactExplosion(position) {
  for (let i = 0; i < 5; i += 1) {
    const size = 0.05 + Math.random() * 0.12;
    const color = Math.random() > 0.5 ? 0xff6622 : 0xffcc11;
    const particle = new THREE.Mesh(
      new THREE.SphereGeometry(size, 4, 3),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }),
    );
    particle.position.copy(position);
    scene.add(particle);
    state.effects.push({
      type: 'spark',
      mesh: particle,
      life: 0.2 + Math.random() * 0.2,
      maxLife: 0.35,
      velocity: new THREE.Vector3(
        (Math.random() - 0.5) * 8,
        Math.random() * 6,
        (Math.random() - 0.5) * 8,
      ),
    });
  }
  const impactLight = new THREE.PointLight(0xff6622, 12, 20);
  impactLight.position.copy(position);
  scene.add(impactLight);
  state.effects.push({ type: 'flash-light', mesh: impactLight, life: 0.15, maxLife: 0.15 });
}

function updateIntruders(dt) {
  state.intruders.forEach((intruder) => {
    if (intruder.status !== 'active') {
      if (intruder.removeTimer !== null) {
        intruder.removeTimer -= dt;
        // Fall animation
        const fallPhase = intruder.group.userData.fallPhase;
        if (fallPhase !== undefined && fallPhase < 1) {
          intruder.group.userData.fallPhase += dt * 2;
          const f = Math.min(intruder.group.userData.fallPhase, 1);
          intruder.group.rotation.x = f * (Math.PI / 2.5);
          intruder.group.position.y -= dt * 0.3;
          intruder.group.traverse((obj) => {
            if (obj.material?.opacity !== undefined) obj.material.opacity = Math.max(0.2, 1 - f * 0.7);
          });
        } else {
          intruder.group.position.y -= dt * 0.12;
        }
        if (intruder.removeTimer <= 0) {
          worldGroup.remove(intruder.group);
          intruder.removeTimer = null;
        }
      }
      return;
    }
    if (intruder.engagedBy?.includes('alarm')) {
      animatePerson(intruder.group, dt, 0.15);
      intruder.group.position.y =
        terrainHeight(intruder.group.position.x, intruder.group.position.z) + (intruder.group.userData.walkBob ?? 0);
      return;
    }

    const pos = intruder.group.position;
    const target = intruder.target;
    const direction = new THREE.Vector3(target.x - pos.x, 0, target.z - pos.z);
    if (direction.lengthSq() > 0.1) {
      direction.normalize();
      // AI evasion: zigzag when engaged
      if (intruder.engagedBy) {
        const evadePhase = clock.elapsedTime * 4 + intruder.id * 1.7;
        direction.x += Math.sin(evadePhase) * 0.6;
        direction.normalize();
        intruder.speed = Math.min(intruder.speed * 1.001, 4.5);
      }
      pos.x += direction.x * intruder.speed * dt;
      pos.z += direction.z * intruder.speed * dt;
      animatePerson(intruder.group, dt, intruder.engagedBy ? 1.4 : 1);
      pos.y = terrainHeight(pos.x, pos.z) + (intruder.group.userData.walkBob ?? 0);
      intruder.group.rotation.y = Math.atan2(direction.x, direction.z);
    }
    if (pos.z < -35) {
      state.safety = Math.max(0, state.safety - (intruder.armed ? 8 : 3));
      intruder.status = 'breached';
      intruder.removeTimer = 1.4;
      addLog(
        `${intruder.label} reached the civilian safety zone; protection score reduced.`,
        'danger',
      );
      if (state.selectedId === intruder.id) state.selectedId = null;
    }
  });
  state.intruders = state.intruders.filter((intruder) => intruder.removeTimer !== null || worldGroup.children.includes(intruder.group));
}

function updateSoldiers(dt) {
  state.soldiers.forEach((soldier) => {
    const target = state.intruders.find((item) => item.id === soldier.targetId);
    if (!target || target.status !== 'active') {
      soldier.done = true;
      return;
    }
    const desired = target.group.position.clone().add(soldier.offset);
    const pos = soldier.mesh.position;
    const direction = new THREE.Vector3(desired.x - pos.x, 0, desired.z - pos.z);
    if (direction.lengthSq() > 0.08) {
      direction.normalize();
      pos.x += direction.x * soldier.speed * dt;
      pos.z += direction.z * soldier.speed * dt;
      animatePerson(soldier.mesh, dt, 1.25);
      pos.y = terrainHeight(pos.x, pos.z) + (soldier.mesh.userData.walkBob ?? 0);
      soldier.mesh.rotation.y = Math.atan2(direction.x, direction.z);
    }
    if (pos.distanceTo(target.group.position) < 1.8) {
      neutralizeTarget(target, 'detained by responding soldiers');
      soldier.done = true;
    }
  });

  state.soldiers = state.soldiers.filter((soldier) => {
    if (soldier.done) {
      worldGroup.remove(soldier.mesh);
      return false;
    }
    return true;
  });
}

function updateDrones(dt) {
  state.drones.forEach((drone) => {
    const target = state.intruders.find((item) => item.id === drone.targetId);
    if (!target || target.status !== 'active') {
      drone.done = true;
      return;
    }
    const pos = drone.mesh.position;
    const desired = target.group.position.clone().add(new THREE.Vector3(0, 2.3, 0));
    const direction = desired.clone().sub(pos);
    const distance = direction.length();
    if (distance > 0.28) {
      direction.normalize();
      pos.addScaledVector(direction, drone.speed * dt);
      pos.y += Math.sin(clock.elapsedTime * 8 + drone.phase) * 0.012;
      drone.mesh.lookAt(desired);
    } else {
      createPulse(target.group.position, 0x62c7ff, 3.2);
      neutralizeTarget(target, 'intercepted by UAV');
      drone.done = true;
    }
  });

  state.drones = state.drones.filter((drone) => {
    if (drone.done) {
      worldGroup.remove(drone.mesh);
      return false;
    }
    return true;
  });
}

function updateCivilians(dt) {
  state.civilians.forEach((civilian, index) => {
    const phase = civilian.userData.phase + clock.elapsedTime * 0.35;
    const home = civilian.userData.home;
    civilian.position.x = home.x + Math.sin(phase) * 1.2;
    civilian.position.z = home.z + Math.cos(phase * 0.8 + index) * 1.1;
    animatePerson(civilian, dt, 0.32);
    civilian.position.y = terrainHeight(civilian.position.x, civilian.position.z) + (civilian.userData.walkBob ?? 0);
    civilian.rotation.y += dt * 0.4;
  });
}

function updateEffects(dt) {
  state.effects.forEach((effect) => {
    if (effect.type === 'beacon') {
      effect.mesh.rotation.y += dt * 3;
      return;
    }
    if (effect.type === 'cloud') {
      effect.mesh.position.x += effect.speed * dt * (state.dustStorm ? 3 : 1);
      if (effect.mesh.position.x > 105) effect.mesh.position.x = -105;
      return;
    }
    if (effect.type === 'dust') {
      effect.mesh.position.x += effect.speed * dt * (state.dustStorm ? 4 : 1);
      effect.mesh.position.y += Math.sin(clock.elapsedTime * 0.5 + effect.speed) * 0.003;
      if (effect.mesh.position.x > 78) effect.mesh.position.x = -78;
      if (state.dustStorm) effect.mesh.material.opacity = Math.min(0.15, effect.mesh.material.opacity + dt * 0.02);
      return;
    }
    effect.life -= dt;
    if (effect.type === 'pulse') {
      const t = 1 - effect.life / effect.maxLife;
      effect.mesh.scale.setScalar(1 + t * effect.maxScale);
      effect.mesh.material.opacity = Math.max(0, 0.72 * (1 - t));
    }
    if (effect.type === 'fade-line') {
      effect.mesh.material.opacity = Math.max(0, effect.life / effect.maxLife);
    }
    if (effect.type === 'tracer-smoke' || effect.type === 'smoke') {
      const t = 1 - effect.life / effect.maxLife;
      effect.mesh.position.add(effect.velocity.clone().multiplyScalar(dt));
      effect.velocity.y -= dt * 2;
      effect.mesh.material.opacity = Math.max(0, (1 - t) * 0.7);
      if (effect.type === 'smoke') effect.mesh.scale.setScalar(1 + t * 2);
    }
    if (effect.type === 'spark') {
      effect.mesh.position.add(effect.velocity.clone().multiplyScalar(dt));
      effect.velocity.y -= dt * 12;
      effect.mesh.material.opacity = Math.max(0, effect.life / effect.maxLife);
    }
    if (effect.type === 'flash-light') {
      effect.mesh.intensity = Math.max(0, (effect.life / effect.maxLife) * 12);
    }
  });
  state.effects = state.effects.filter((effect) => {
    if (effect.life > 0 || effect.life === Infinity) return true;
    scene.remove(effect.mesh);
    worldGroup.remove(effect.mesh);
    if (effect.mesh.dispose) effect.mesh.dispose();
    return false;
  });
}

function updateAutoFire(dt) {
  if (!ui.autofire.checked) return;
  state.autoTimer -= dt;
  if (state.autoTimer > 0) return;

  const active = state.intruders.filter((intruder) => intruder.status === 'active' && !intruder.engagedBy);
  const armed = active.filter((intruder) => intruder.armed);
  const unarmed = active.filter((intruder) => !intruder.armed);

  if (armed.length >= 2) {
    sendUavs(true);
    state.autoTimer = 5.3;
    return;
  }

  if (armed.length === 1) {
    state.selectedWeaponId = armed[0].group.position.x > 16 ? 'pulse' : 'sentry';
    fireSelectedWeapon(true, armed[0]);
    state.autoTimer = 3.4;
    return;
  }

  if (unarmed.length) {
    raiseAlarm(unarmed[0], true);
    state.autoTimer = 4.2;
  } else {
    state.autoTimer = 1.2;
  }
}

function getScreenBox(object) {
  const box3 = new THREE.Box3().setFromObject(object);
  if (box3.isEmpty()) return null;
  const points = [
    new THREE.Vector3(box3.min.x, box3.min.y, box3.min.z),
    new THREE.Vector3(box3.min.x, box3.min.y, box3.max.z),
    new THREE.Vector3(box3.min.x, box3.max.y, box3.min.z),
    new THREE.Vector3(box3.min.x, box3.max.y, box3.max.z),
    new THREE.Vector3(box3.max.x, box3.min.y, box3.min.z),
    new THREE.Vector3(box3.max.x, box3.min.y, box3.max.z),
    new THREE.Vector3(box3.max.x, box3.max.y, box3.min.z),
    new THREE.Vector3(box3.max.x, box3.max.y, box3.max.z),
  ];
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let inFront = false;

  points.forEach((point) => {
    const projected = point.project(camera);
    if (projected.z < 1) inFront = true;
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });

  if (!inFront || maxX < 0 || maxY < 0 || minX > window.innerWidth || minY > window.innerHeight) {
    return null;
  }

  const width = THREE.MathUtils.clamp(maxX - minX, 48, 180);
  const height = THREE.MathUtils.clamp(maxY - minY, 52, 190);
  return {
    left: THREE.MathUtils.clamp(minX, 0, window.innerWidth - width),
    top: THREE.MathUtils.clamp(minY, 0, window.innerHeight - height),
    width,
    height,
  };
}

function renderDetections() {
  // Show labels for ALL intruders still in scene (active + neutralized but not yet removed)
  const visible = state.intruders.filter((intruder) => intruder.removeTimer === null || intruder.removeTimer > 0);
  detectionLayer.innerHTML = '';
  visible.forEach((intruder) => {
    const screenBox = getScreenBox(intruder.group);
    if (!screenBox) return;
    const isNeutralized = intruder.status === 'neutralized';
    const statusTag = isNeutralized ? `NEUT - ${intruder.armed ? 'ARMED' : 'UNARMED'}` : (intruder.armed ? '⚠ ARMED' : 'UNARMED');
    const button = document.createElement('button');
    button.className = [
      'detection-box',
      intruder.armed ? 'armed' : '',
      intruder.engagedBy ? 'engaged' : '',
      isNeutralized ? 'neutralized' : '',
      state.selectedId === intruder.id ? 'selected' : '',
    ]
      .filter(Boolean)
      .join(' ');
    button.style.left = `${screenBox.left}px`;
    button.style.top = `${screenBox.top}px`;
    button.style.width = `${screenBox.width}px`;
    button.style.height = `${screenBox.height}px`;
    button.innerHTML = `
      <span class="detection-label">
        <span class="detection-tag ${intruder.armed ? 'tag-armed' : 'tag-unarmed'} ${isNeutralized ? 'tag-neutralized' : ''}">${statusTag}</span>
        <span>${intruder.label} | ${Math.round(intruder.confidence * 100)}%</span>
        <span>X:${Math.round(intruder.group.position.x)} Z:${Math.round(intruder.group.position.z)}</span>
      </span>
    `;
    if (!isNeutralized) {
      button.addEventListener('click', () => selectTarget(intruder.id));
    }
    detectionLayer.append(button);
  });
}

function renderTargetList() {
  const active = state.intruders.filter((intruder) => intruder.status === 'active');
  ui.targetList.innerHTML = '';
  active.slice(0, 6).forEach((intruder) => {
    const row = document.createElement('button');
    const engaged = Boolean(intruder.engagedBy);
    row.className = `target-row ${state.selectedId === intruder.id ? 'selected' : ''}`;
    row.innerHTML = `
      <strong>${intruder.label} - Sector ${sectorName(intruder.group.position.x)}</strong>
      <span class="threat-chip ${engaged ? 'engaged' : intruder.armed ? 'armed' : 'unarmed'}">${engaged ? 'engaged' : intruder.armed ? 'armed' : 'unarmed'}</span>
      <span>Grid X ${Math.round(intruder.group.position.x)} / Z ${Math.round(intruder.group.position.z)} - YOLO ${Math.round(intruder.confidence * 100)}%</span>
    `;
    row.addEventListener('click', () => selectTarget(intruder.id));
    ui.targetList.append(row);
  });
  if (!active.length) {
    const empty = document.createElement('div');
    empty.className = 'target-row';
    empty.innerHTML = '<strong>No active detections</strong><span>YOLO camera scanning border approach</span>';
    ui.targetList.append(empty);
  }
}

function updateSelectedUi() {
  const target = state.intruders.find(
    (intruder) => intruder.id === state.selectedId && intruder.status === 'active',
  );
  ui.selectedTarget.textContent = target
    ? `${target.label} - ${target.armed ? 'Armed' : 'Unarmed'} - ${sectorName(target.group.position.x)}`
    : 'None';
}

function updateHud() {
  const active = state.intruders.filter((intruder) => intruder.status === 'active');
  const armedCount = active.filter((intruder) => intruder.armed).length;
  ui.detectedCount.textContent = String(active.length);
  ui.safetyScore.textContent = `${Math.round(state.safety)}%`;
  const prevThreat = ui.threatState.textContent;
  ui.threatState.textContent =
    armedCount >= 2 ? 'CRITICAL' : armedCount === 1 ? 'ARMED' : active.length ? 'WATCH' : 'CLEAR';
  ui.threatState.style.color =
    armedCount >= 2 ? 'var(--red)' : armedCount === 1 ? 'var(--amber)' : active.length ? 'var(--blue)' : 'var(--green)';
  if (prevThreat !== ui.threatState.textContent) {
    ui.threatState.classList.add('glitch-text');
    setTimeout(() => ui.threatState.classList.remove('glitch-text'), 500);
  }
  updateSelectedUi();
}

/* ── Night Mode ── */
let nightStars = null;
let nightSpotlights = [];

function createNightStars() {
  if (nightStars) return;
  const starCount = 800;
  const positions = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 0.7 + 0.3);
    const r = 180 + Math.random() * 40;
    positions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    positions[i * 3 + 1] = r * Math.cos(phi);
    positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({
    color: 0xffffff,
    size: 0.6,
    transparent: true,
    opacity: 0.85,
    sizeAttenuation: true,
    depthWrite: false,
  });
  nightStars = new THREE.Points(geometry, material);
  nightStars.visible = false;
  scene.add(nightStars);
}

function createNightSpotlights() {
  if (nightSpotlights.length) return;
  [-51, -6, 43].forEach((x, i) => {
    const z = -9 - i * 0.5;
    const h = terrainHeight(x, z);
    const spot = new THREE.SpotLight(0xeef4ff, 0, 45, Math.PI / 5, 0.6, 1.2);
    spot.position.set(x, h + 7.2, z + 1.5);
    spot.target.position.set(x, 0, z + 30);
    spot.castShadow = false;
    scene.add(spot);
    scene.add(spot.target);
    nightSpotlights.push(spot);
  });
}

function toggleNightMode() {
  state.nightMode = !state.nightMode;
  document.body.classList.toggle('night-mode', state.nightMode);
  if (ui.nightBtn) ui.nightBtn.classList.toggle('active', state.nightMode);
  createNightStars();
  createNightSpotlights();
  if (state.nightMode) {
    // Sky – deep dark
    skyUniforms['turbidity'].value = 0.05;
    skyUniforms['rayleigh'].value = 0.05;
    skyUniforms['mieCoefficient'].value = 0.00005;
    skyUniforms['mieDirectionalG'].value = 0.3;
    const nightSun = new THREE.Vector3();
    nightSun.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - (-8)), THREE.MathUtils.degToRad(220));
    skyUniforms['sunPosition'].value.copy(nightSun);
    // Moonlight – cool blue directional
    sun.intensity = 1.2;
    sun.color.set(0x7799cc);
    sun.position.set(30, 60, -40);
    // Ambient – dark indigo
    hemiLight.intensity = 0.35;
    hemiLight.color.set(0x0d1a33);
    hemiLight.groundColor.set(0x050a12);
    fillLight.intensity = 0.15;
    fillLight.color.set(0x334466);
    // Fog – deep night blue
    scene.fog = new THREE.FogExp2(0x050a14, 0.009);
    // Post-processing – cinematic night / NVG
    renderer.toneMappingExposure = 1.0;
    bloomPass.strength = 1.2;
    vignettePass.uniforms.darkness.value = 1.6;
    colorGradingPass.uniforms.saturation.value = 0.0;
    colorGradingPass.uniforms.brightness.value = 1.4;
    colorGradingPass.uniforms.contrast.value = 1.3;
    colorGradingPass.uniforms.tint.value.set(0.1, 1.0, 0.3); // Bright green NVG tint
    
    // Film grain override
    filmGrainPass.uniforms.amount.value = 0.15; // More noise for NVG

    // Stars visible
    if (nightStars) nightStars.visible = true;
    // Spotlights on
    nightSpotlights.forEach(s => { s.intensity = 6; });
    addLog('Night Vision Mode engaged. Thermal scanning active.', 'warning');
  } else {
    // Restore sky
    skyUniforms['turbidity'].value = 8;
    skyUniforms['rayleigh'].value = 2.5;
    skyUniforms['mieCoefficient'].value = 0.005;
    skyUniforms['mieDirectionalG'].value = 0.82;
    skyUniforms['sunPosition'].value.copy(sunPosition);
    // Restore sun
    sun.intensity = 5.5;
    sun.color.set(0xffecd0);
    sun.position.set(-52, 82, -58);
    // Restore ambient
    hemiLight.intensity = 1.4;
    hemiLight.color.set(0xb4d7f0);
    hemiLight.groundColor.set(0x4a6348);
    fillLight.intensity = 0.6;
    fillLight.color.set(0xd0e8ff);
    // Restore fog
    scene.fog = new THREE.FogExp2(0x8fb8d0, 0.0065);
    // Restore post-processing
    renderer.toneMappingExposure = 0.92;
    bloomPass.strength = 0.18;
    vignettePass.uniforms.darkness.value = 0.55;
    colorGradingPass.uniforms.saturation.value = 1.12;
    colorGradingPass.uniforms.brightness.value = 1.02;
    colorGradingPass.uniforms.contrast.value = 1.08;
    colorGradingPass.uniforms.tint.value.set(1, 1, 1);
    
    // Film grain override
    filmGrainPass.uniforms.amount.value = 0.04; // Back to normal

    // Hide stars
    if (nightStars) nightStars.visible = false;
    // Spotlights off
    nightSpotlights.forEach(s => { s.intensity = 0; });
    addLog('Daylight mode restored.', 'success');
  }
  setTimeout(generateEnvMap, 100);
}

/* ── Weather ── */
function toggleWeather() {
  state.dustStorm = !state.dustStorm;
  if (ui.weatherBtn) ui.weatherBtn.classList.toggle('active', state.dustStorm);
  if (state.dustStorm) {
    scene.fog = new THREE.FogExp2(state.nightMode ? 0x0a0e18 : 0xa08860, state.nightMode ? 0.018 : 0.014);
    addLog('Dust storm incoming. Visibility severely reduced.', 'danger');
  } else {
    scene.fog = new THREE.FogExp2(state.nightMode ? 0x0a0e18 : 0x8fb8d0, state.nightMode ? 0.012 : 0.0065);
    addLog('Weather cleared. Visibility restored.', 'success');
  }
}

/* ── Minimap ── */
function renderMinimap() {
  if (!minimapCtx) return;
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  minimapCtx.clearRect(0, 0, w, h);

  // Background
  minimapCtx.fillStyle = 'rgba(4, 12, 20, 0.85)';
  minimapCtx.fillRect(0, 0, w, h);

  // Country A (green side)
  minimapCtx.fillStyle = 'rgba(40, 80, 50, 0.4)';
  minimapCtx.fillRect(0, h * 0.55, w, h * 0.45);

  // Country B (sand side)
  minimapCtx.fillStyle = 'rgba(100, 80, 40, 0.3)';
  minimapCtx.fillRect(0, 0, w, h * 0.4);

  // Border line
  minimapCtx.strokeStyle = '#ff3333';
  minimapCtx.lineWidth = 2;
  minimapCtx.setLineDash([4, 4]);
  minimapCtx.beginPath();
  minimapCtx.moveTo(0, h * 0.47);
  minimapCtx.lineTo(w, h * 0.47);
  minimapCtx.stroke();
  minimapCtx.setLineDash([]);

  // Road
  minimapCtx.fillStyle = 'rgba(80, 90, 85, 0.5)';
  minimapCtx.fillRect(0, h * 0.44, w, h * 0.06);

  const mapX = (x) => ((x + 70) / 140) * w;
  const mapZ = (z) => ((z + 70) / 140) * h;

  // Intruders
  state.intruders.forEach((intruder) => {
    if (intruder.status !== 'active') return;
    const mx = mapX(intruder.group.position.x);
    const mz = mapZ(intruder.group.position.z);
    minimapCtx.fillStyle = intruder.armed ? '#ff3333' : '#ffaa22';
    minimapCtx.shadowColor = intruder.armed ? '#ff3333' : '#ffaa22';
    minimapCtx.shadowBlur = 6;
    minimapCtx.beginPath();
    minimapCtx.arc(mx, mz, intruder.id === state.selectedId ? 5 : 3, 0, Math.PI * 2);
    minimapCtx.fill();
    minimapCtx.shadowBlur = 0;
  });

  // Soldiers
  state.soldiers.forEach((soldier) => {
    const mx = mapX(soldier.mesh.position.x);
    const mz = mapZ(soldier.mesh.position.z);
    minimapCtx.fillStyle = '#00ff88';
    minimapCtx.beginPath();
    minimapCtx.arc(mx, mz, 3, 0, Math.PI * 2);
    minimapCtx.fill();
  });

  // Drones
  state.drones.forEach((drone) => {
    const mx = mapX(drone.mesh.position.x);
    const mz = mapZ(drone.mesh.position.z);
    minimapCtx.fillStyle = '#44bbff';
    minimapCtx.beginPath();
    minimapCtx.arc(mx, mz, 3, 0, Math.PI * 2);
    minimapCtx.fill();
  });

  // Camera indicator
  const cx = mapX(camera.position.x);
  const cz = mapZ(camera.position.z);
  minimapCtx.strokeStyle = '#ffffff';
  minimapCtx.lineWidth = 1.5;
  minimapCtx.beginPath();
  minimapCtx.arc(cx, cz, 5, 0, Math.PI * 2);
  minimapCtx.stroke();

  // Border label
  minimapCtx.fillStyle = 'rgba(255,255,255,0.5)';
  minimapCtx.font = '9px monospace';
  minimapCtx.fillText('BORDER', 4, h * 0.47 - 4);
}

function onPointerDown(event) {
  if (event.target !== canvas) return;
  pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
  pointer.y = -(event.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  const hits = raycaster.intersectObjects(clickableObjects, true);
  const hitGroup = hits
    .map((hit) => {
      let obj = hit.object;
      while (obj.parent && !obj.userData.targetable) obj = obj.parent;
      return obj.userData.targetable ? obj : null;
    })
    .find(Boolean);
  if (hitGroup) selectTarget(hitGroup.userData.id);
}

function onResize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  const pr = qualityLevels[currentQuality].pixelRatio;
  renderer.setPixelRatio(pr);
  composer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(pr);
  bloomPass.setSize(window.innerWidth, window.innerHeight);
}

function bindUi() {
  ui.soundBtn.addEventListener('click', async () => {
    await audio.resume();
    audio.setEnabled(!audio.enabled);
    if (audio.enabled) audio.playSuccess();
  });
  ui.alarmBtn.addEventListener('click', () => {
    audio.playClick();
    raiseAlarm();
  });
  ui.shootBtn.addEventListener('click', () => {
    audio.playClick();
    openWeaponDialog();
  });
  ui.uavBtn.addEventListener('click', () => {
    audio.playClick();
    sendUavs(false);
  });
  ui.autofire.addEventListener('change', () => {
    audio.playClick();
    addLog(`Autofire ${ui.autofire.checked ? 'enabled' : 'disabled'} by control room.`, ui.autofire.checked ? 'success' : 'info');
    state.autoTimer = 0.8;
  });
  ui.weaponDialog.addEventListener('close', () => {
    if (ui.weaponDialog.returnValue === 'fire') fireSelectedWeapon(false);
    ui.weaponDialog.returnValue = '';
  });
  ui.fireBtn.addEventListener('click', () => {
    audio.playClick();
    ui.weaponDialog.close('fire');
  });
  if (ui.nightBtn) {
    ui.nightBtn.addEventListener('click', () => {
      audio.playClick();
      toggleNightMode();
    });
  }
  if (ui.weatherBtn) {
    ui.weatherBtn.addEventListener('click', () => {
      audio.playClick();
      toggleWeather();
    });
  }
  canvas.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('resize', onResize);
}

function animate() {
  const rawDt = Math.min(clock.getDelta(), 0.05);
  // Slow-motion effect
  if (state.slowMo > 0) {
    state.slowMo -= rawDt;
  }
  const timeScale = state.slowMo > 0 ? 0.25 : 1;
  const dt = rawDt * timeScale;

  state.waveTimer -= rawDt;
  if (state.waveTimer <= 0) {
    spawnWave();
    state.waveTimer = THREE.MathUtils.randFloat(Math.max(6, 14 - state.waveNumber * 0.3), Math.max(10, 18 - state.waveNumber * 0.3));
  }

  controls.update();
  updateIntruders(dt);
  updateSoldiers(dt);
  updateDrones(dt);
  updateCivilians(dt);
  updateEffects(dt);
  updateAutoFire(dt);

  // Screen shake
  if (shake.intensity > 0) {
    shake.offset.set(
      (Math.random() - 0.5) * shake.intensity,
      (Math.random() - 0.5) * shake.intensity * 0.6,
      (Math.random() - 0.5) * shake.intensity * 0.3,
    );
    camera.position.add(shake.offset);
    shake.intensity *= Math.pow(0.001, dt);
    if (shake.intensity < 0.005) {
      camera.position.sub(shake.offset);
      shake.intensity = 0;
    }
  }

  // Update film grain time
  filmGrainPass.uniforms.time.value = clock.elapsedTime;

  state.scanTimer -= rawDt;
  if (state.scanTimer <= 0) {
    renderTargetList();
    updateHud();
    renderMinimap();
    state.scanTimer = 0.18;
  }
  renderDetections();
  updateFps();
  composer.render();
  requestAnimationFrame(animate);
}

createEnvironment();
// Generate environment map after scene is built
setTimeout(() => {
  generateEnvMap();
  // Apply env map to metallic materials
  if (envMap) {
    materials.metal.envMap = envMap;
    materials.metal.envMapIntensity = 0.4;
    materials.metal.needsUpdate = true;
    materials.darkMetal.envMap = envMap;
    materials.darkMetal.envMapIntensity = 0.3;
    materials.darkMetal.needsUpdate = true;
  }
}, 200);
bindUi();
renderWeaponOptions();
addLog('YOLO-CAM online. Daylight scan active across border approach.', 'success');
addLog('Control room standing by for alarm, mounted weapon, and UAV decisions.', 'info');
spawnWave();
animate();
