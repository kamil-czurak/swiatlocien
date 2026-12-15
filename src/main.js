import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  el, icon, button, section, blade, colorField, toggleRow, chip, segmented, lightControl, shadeSphere,
  azElToDir, refreshAll, refreshLive, onLive, uiPref, rgbToHsb,
} from './ui.js';

// ---------------------------------------------------------------------------
// State (persisted in localStorage)
// ---------------------------------------------------------------------------

const STORAGE_KEY = 'swiatlocien-v1';

function norm(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

const DEFAULTS = {
  model: 'head',
  materialColor: '#d6a58c',
  gloss: 0.15,
  skinDetail: true,
  skinDetailStrength: 0.6,
  planes: 0,
  showBounceObj: true,
  key: { on: true, dir: norm([-0.55, 0.6, 0.6]), color: '#fff0dc', intensity: 3.2, wrap: 0, shadows: true, shadowSoft: 3 },
  bounce: { on: true, dir: norm([0.8, -0.45, -0.1]), color: '#2fb3a0', intensity: 1.2 },
  rim: { on: false, dir: norm([0.55, 0.35, -0.75]), color: '#a9c8ff', intensity: 2.5 },
  ambient: { sky: '#aab4c2', ground: '#6b5a4e', intensity: 2.0 },
  floor: { show: true, color: '#6b6258' },
  background: '#3b3b3b',
  exposure: 1.0,
  view: {
    mode: 'color',
    tones: 2,
    threshold: 0.12,
    softness: 0.01,
    lightCol: '#f2eee6',
    shadowCol: '#2c2b33',
    lines: false,
    fov: 30,
  },
  export: { transparent: false, scale: 1, palette: false },
};

function deepMerge(base, over) {
  const out = structuredClone(base);
  if (!over || typeof over !== 'object') return out;
  for (const k of Object.keys(base)) {
    if (!(k in over)) continue;
    const b = base[k];
    const o = over[k];
    if (b && typeof b === 'object' && !Array.isArray(b)) out[k] = deepMerge(b, o);
    else if (typeof o === typeof b && (!Array.isArray(b) || (Array.isArray(o) && o.length === b.length))) out[k] = o;
  }
  return out;
}

const clampNum = (v, lo, hi, d) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

// Values from localStorage / scene files are untrusted: clamp to slider ranges, whitelist enums
function sanitize(st) {
  const D = DEFAULTS;
  if (st.model !== 'sphere' && !MODELS[st.model]) st.model = D.model;
  if (!['color', 'plamy', 'split'].includes(st.view.mode)) st.view.mode = D.view.mode;
  if (![1, 2].includes(st.export.scale)) st.export.scale = D.export.scale;
  st.gloss = clampNum(st.gloss, 0, 1, D.gloss);
  st.skinDetailStrength = clampNum(st.skinDetailStrength, 0, 1.5, D.skinDetailStrength);
  st.planes = Math.round(clampNum(st.planes, 0, 0.95, 0) * 20) / 20;
  st.key.intensity = clampNum(st.key.intensity, 0, 8, D.key.intensity);
  st.key.wrap = Math.round(clampNum(st.key.wrap, -1, 1, 0) * 100) / 100;
  st.key.shadowSoft = clampNum(st.key.shadowSoft, 0, 15, D.key.shadowSoft);
  st.bounce.intensity = clampNum(st.bounce.intensity, 0, 4, D.bounce.intensity);
  st.rim.intensity = clampNum(st.rim.intensity, 0, 8, D.rim.intensity);
  st.ambient.intensity = clampNum(st.ambient.intensity, 0, 4, D.ambient.intensity);
  st.exposure = clampNum(st.exposure, 0.3, 2.5, D.exposure);
  st.view.tones = Math.round(clampNum(st.view.tones, 2, 5, D.view.tones));
  st.view.threshold = clampNum(st.view.threshold, 0.02, 0.7, D.view.threshold);
  st.view.softness = clampNum(st.view.softness, 0, 0.2, D.view.softness);
  st.view.fov = clampNum(st.view.fov, 10, 70, D.view.fov);
  for (const k of ['key', 'bounce', 'rim']) {
    const d = st[k].dir;
    if (!d.every(Number.isFinite) || Math.hypot(d[0], d[1], d[2]) < 1e-6) st[k].dir = [...D[k].dir];
  }
  const colours = [['materialColor'], ['key', 'color'], ['bounce', 'color'], ['rim', 'color'], ['ambient', 'sky'],
    ['ambient', 'ground'], ['floor', 'color'], ['background'], ['view', 'lightCol'], ['view', 'shadowCol']];
  for (const path of colours) {
    const obj = path.length === 1 ? st : st[path[0]];
    const defObj = path.length === 1 ? D : D[path[0]];
    const k = path[path.length - 1];
    if (!isHex(obj[k])) obj[k] = defObj[k];
  }
  return st;
}

function loadState() {
  try {
    return sanitize(deepMerge(DEFAULTS, JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')));
  } catch {
    return structuredClone(DEFAULTS);
  }
}

let state = loadState();
let saveTimer = 0;
function saveNow() {
  clearTimeout(saveTimer);
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 300);
}
window.addEventListener('pagehide', saveNow);

// ---------------------------------------------------------------------------
// Renderer, scene, camera
// ---------------------------------------------------------------------------

const stage = document.getElementById('stage');
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, alpha: true });
const basePixelRatio = () => Math.min(window.devicePixelRatio || 1, 2);
renderer.setPixelRatio(basePixelRatio());
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.VSMShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;

const scene = new THREE.Scene();
const bgColor = new THREE.Color();
const camera = new THREE.PerspectiveCamera(state.view.fov, 1, 0.05, 100);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.12;

// Model material. "Przejście na bryle" (terminator softness) is patched into the
// direct-light term: < 0 = harder edge between light and shadow, > 0 = light wraps further.
const termU = { value: 0 };
const mat = new THREE.MeshStandardMaterial({ color: state.materialColor, roughness: 0.85, metalness: 0 });
mat.onBeforeCompile = (sh) => {
  sh.uniforms.uTerm = termU;
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float dotNL = termCurve( dot( geometryNormal, directLight.direction ) );',
  );
  const begin = THREE.ShaderChunk.lights_fragment_begin.replace(
    'getDirectionalLightInfo( directionalLight, directLight );',
    // directional light 0 = key (shadow casters come first, the key is also added to the scene first)
    'getDirectionalLightInfo( directionalLight, directLight );\n\t\ttermActive = ( UNROLLED_LOOP_INDEX == 0 ) ? 1.0 : 0.0;',
  ).replace(
    /directLight\.color \*= \( directLight\.visible && receiveShadow \) \? getShadow\( directionalShadowMap\[ i \],([^;]*) : 1\.0;/,
    'directLight.color *= termShadow( dot( geometryNormal, directLight.direction ), ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ],$1 : 1.0 );',
  );
  if (pars === THREE.ShaderChunk.lights_physical_pars_fragment || !begin.includes('termActive') || !begin.includes('termShadow(')) {
    console.warn('swiatlocien: terminator patch did not apply');
  }
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <lights_physical_pars_fragment>', /* glsl */ `
uniform float uTerm;
float termActive = 0.0;
float termCurve( float x ) {
  float t = uTerm * termActive;
  if ( t < 0.0 ) return pow( saturate( x ), mix( 1.0, 0.12, -t ) );
  float w = t * 0.85;
  return saturate( ( x + w ) / ( 1.0 + w ) );
}
// with wrapped light the self-shadow from the shadow map would cut a hard line at the
// terminator again: ignore the map on surfaces turned away from the light
float termShadow( float x, float s ) {
  if ( uTerm * termActive <= 0.0 ) return s;
  return mix( 1.0, s, smoothstep( -0.05, 0.2, x ) );
}
${pars}`)
    .replace('#include <lights_fragment_begin>', begin);
};
mat.customProgramCacheKey = () => 'swiatlocien-term';

const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
mesh.castShadow = true;
mesh.receiveShadow = true;
scene.add(mesh);

// Small "bounce" sphere - shows where the reflected colour comes from
const bounceObjMat = new THREE.MeshStandardMaterial({ color: state.bounce.color, roughness: 0.7 });
const bounceObj = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), bounceObjMat);
scene.add(bounceObj);

// Floor
const floorMat = new THREE.MeshStandardMaterial({ color: state.floor.color, roughness: 1 });
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), floorMat);
// transparent colour export keeps only the cast shadow of the floor
const floorShadowMat = new THREE.ShadowMaterial({ color: 0x000000, opacity: 0.55 });
floor.rotation.x = -Math.PI / 2;
floor.receiveShadow = true;
scene.add(floor);

// Lights
const key = new THREE.DirectionalLight(0xffffff, 3);
key.castShadow = true;
// phones: smaller soft-shadow map and fewer blur samples (the shadow is recomputed on every frame drawn)
const smallScreen = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600;
key.shadow.mapSize.set(smallScreen ? 1024 : 2048, smallScreen ? 1024 : 2048);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 40 });
let shadowExtent = 3;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.02;
key.shadow.blurSamples = smallScreen ? 8 : 16;
scene.add(key, key.target);

const bounceLight = new THREE.DirectionalLight(0xffffff, 1);
const rimLight = new THREE.DirectionalLight(0xffffff, 0);
scene.add(bounceLight, bounceLight.target, rimLight, rimLight.target);

const hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.3);
scene.add(hemi);

// Construction lines live in their own scene, drawn on top
const linesScene = new THREE.Scene();
const linesMat = new THREE.LineBasicMaterial({ color: 0x15151a, transparent: true, opacity: 0.55, depthTest: false });
let lines = null;

// Light/shadow ("plamy") mode: render a white-lambert mask, then map it to tones
const maskMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
// floor in the mask: red diffuse (= light amount) + constant blue emissive (= "this is floor",
// also where the floor is in full shadow); the model is white, so there b == g
const floorMaskMat = new THREE.MeshLambertMaterial({ color: 0xff0000 });
floorMaskMat.emissive.setRGB(0, 0, 0.5);
const maskRT = new THREE.WebGLRenderTarget(1, 1, { samples: 4 });
const quadMat = new THREE.ShaderMaterial({
  uniforms: {
    tMask: { value: maskRT.texture },
    cLight: { value: new THREE.Vector3() },
    cShadow: { value: new THREE.Vector3() },
    cBg: { value: new THREE.Vector3() },
    th: { value: 0.1 },
    soft: { value: 0.01 },
    tones: { value: 2 },
    floorK: { value: 1 },
    transparentBg: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
  `,
  // Colours come in as raw sRGB and go out untouched (no colorspace chunk),
  // so the swatch colours on screen equal the hex values from the panel.
  fragmentShader: /* glsl */ `
    uniform sampler2D tMask;
    uniform vec3 cLight, cShadow, cBg;
    uniform float th, soft, tones, floorK, transparentBg;
    varying vec2 vUv;
    void main() {
      vec4 m = texture2D(tMask, vUv);
      // edge pixels are resolved against a transparent clear: un-premultiply
      float L = m.a > 0.0 ? m.r / m.a : 0.0;
      float n = tones - 1.0;
      float t = 0.0;
      for (int k = 0; k < 4; k++) {
        if (float(k) >= n) break;
        float e = th + (1.0 - th) * float(k) / n;
        t += smoothstep(e - soft, e + soft, L);
      }
      t /= n;
      vec3 col = mix(cShadow, cLight, t);
      float a = m.a;
      // floor: lit part = background, only the cast shadow stays
      if (m.b - m.g > 0.25 * m.a) {
        float lit = clamp(L / max(floorK, 0.001), 0.0, 1.0);
        float tf = smoothstep(0.5 - soft - 0.05, 0.5 + soft + 0.05, lit);
        if (transparentBg > 0.5) { float fa = a * (1.0 - tf); gl_FragColor = vec4(cShadow * fa, fa); return; }
        gl_FragColor = vec4(mix(cShadow, cBg, tf), 1.0);
        return;
      }
      if (transparentBg > 0.5) gl_FragColor = vec4(col * a, a);
      else gl_FragColor = vec4(mix(cBg, col, a), 1.0);
    }
  `,
  depthTest: false,
  depthWrite: false,
});
const quadScene = new THREE.Scene();
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), quadMat));

function hexToVec3(hex, out) {
  const n = parseInt(hex.slice(1), 16);
  return out.set(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

// ---------------------------------------------------------------------------
// Geometry: head scan, skull, sphere; optional "planes" simplification (web worker)
// ---------------------------------------------------------------------------

const PLANES_HEAD = 0.5; // "Płaszczyzny" button: about 1000 triangles on the head
// size = longest side after normalising; frame: 'bust' = aim at the head on top of the shoulders,
// 'center' = whole model; cut / rf = which top part gets the construction guides (circle radius factor)
const HBM = 'Blender Studio - Human Base Meshes';
const MODELS = {
  head: { file: 'models/LeePerrySmith.glb', size: 2.2, frame: 'bust', cut: 0.52, rf: 0.82, bounce: 0.2, label: 'Skan', title: 'Skan głowy (zamknięte oczy), z detalem skóry' },
  realistic: { file: 'models/head_realistic.glb', size: 1.9, frame: 'bust', cut: 0.7, rf: 0.9, bounce: 0.18, label: 'Otwarte oczy', title: `Realistyczna głowa z otwartymi oczami (${HBM})` },
  female: { file: 'models/bust_female.glb', size: 2.2, frame: 'bust', cut: 0.62, rf: 0.86, bounce: 0.2, label: 'Kobieta', title: `Popiersie kobiety (${HBM})` },
  male: { file: 'models/bust_male.glb', size: 2.2, frame: 'bust', cut: 0.62, rf: 0.86, bounce: 0.2, label: 'Mężczyzna', title: `Popiersie mężczyzny (${HBM})` },
  stylized: { file: 'models/head_stylized.glb', size: 1.8, frame: 'center', cut: 0.75, rf: 0.92, bounce: 0.18, label: 'Stylizowana', title: `Głowa stylizowana, duże oczy (${HBM})` },
  planar: { file: 'models/planar_head.glb', size: 1.6, frame: 'center', cut: 0.62, rf: 0.92, bounce: 0.16, label: 'Bryłowa', title: `Głowa z brył - uproszczone płaszczyzny twarzy, jak model rysunkowy (${HBM})` },
  skull: { file: 'models/skull.glb', size: 1.5, frame: 'center', cut: 0.62, rf: 0.92, bounce: 0.15, label: 'Czaszka', title: 'Czaszka (skan)' },
  planarSkull: { file: 'models/planar_skull.glb', size: 1.5, frame: 'center', cut: 0.62, rf: 0.92, bounce: 0.15, label: 'Czaszka z brył', title: `Czaszka uproszczona do brył (${HBM})` },
};
const baseGeo = { sphere: null };
const modelLoads = {};
const simplifyCache = new Map();
let headNormalMap = null;
let currentGeoKey = '';
let currentModel = '';
let modelRadius = 1;
const modelCenter = new THREE.Vector3();
const viewTarget = new THREE.Vector3();
let viewRadius = 1;
let floorY = -1;

function positionsOf(g) {
  const p = g.attributes.position;
  const out = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    out[i * 3] = p.getX(i);
    out[i * 3 + 1] = p.getY(i);
    out[i * 3 + 2] = p.getZ(i);
  }
  return out;
}

async function loadMeshGeometry(url) {
  const gltf = await new GLTFLoader().loadAsync(url);
  let src = null;
  gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
  if (!src) throw new Error(`Brak siatki w pliku ${url}`);
  src.updateWorldMatrix(true, false);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(positionsOf(src.geometry), 3));
  if (src.geometry.index) g.setIndex(new THREE.BufferAttribute(new Uint32Array(src.geometry.index.array), 1));
  if (src.geometry.attributes.normal && src.geometry.attributes.uv) {
    g.setAttribute('normal', src.geometry.attributes.normal.clone());
    g.setAttribute('uv', src.geometry.attributes.uv.clone());
  }
  g.applyMatrix4(src.matrixWorld);
  if (!g.attributes.normal) g.computeVertexNormals();
  return g;
}

function normaliseTo(g, ref, height) {
  const bb = ref.boundingBox || (ref.computeBoundingBox(), ref.boundingBox);
  const size = bb.getSize(new THREE.Vector3());
  const ctr = bb.getCenter(new THREE.Vector3());
  const s = height / Math.max(size.x, size.y, size.z);
  g.translate(-ctr.x, -ctr.y, -ctr.z);
  g.scale(s, s, s);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function buildSphere() {
  const g = new THREE.SphereGeometry(1, 128, 96);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

function loadModel(name) {
  if (baseGeo[name]) return Promise.resolve();
  if (!modelLoads[name]) {
    const base = import.meta.env.BASE_URL;
    const m = MODELS[name];
    modelLoads[name] = (async () => {
      const g = await loadMeshGeometry(base + m.file);
      g.computeBoundingBox();
      const ref = g.clone();
      ref.computeBoundingBox();
      if (name === 'head') headNormalMap = new THREE.TextureLoader().load(`${base}models/LeePerrySmith_normal.jpg`, () => requestRender());
      baseGeo[name] = normaliseTo(g, ref, m.size);
    })().catch((e) => { delete modelLoads[name]; throw e; });
  }
  return modelLoads[name];
}

function cacheGet(k) {
  if (!simplifyCache.has(k)) return null;
  const hit = simplifyCache.get(k);
  simplifyCache.delete(k);
  simplifyCache.set(k, hit); // refresh LRU order
  return hit;
}
function cachePut(k, g) {
  simplifyCache.set(k, g);
  while (simplifyCache.size > 4) {
    const [oldKey, oldGeo] = simplifyCache.entries().next().value;
    if (oldGeo === mesh.geometry) break;
    simplifyCache.delete(oldKey);
    oldGeo.dispose();
  }
}

let worker = null;
let busyKey = null;
let queuedJob = null;
const busyEl = document.getElementById('busy');

function requestSimplify(name, level) {
  const k = `${name}:${level.toFixed(2)}`;
  if (simplifyCache.has(k) || busyKey === k) return;
  queuedJob = { k, name, level };
  if (!busyKey) runSimplify();
}

function runSimplify() {
  const job = queuedJob;
  queuedJob = null;
  if (!job) { busyEl.hidden = true; return; }
  if (simplifyCache.has(job.k)) { runSimplify(); return; }
  if (!worker) {
    worker = new Worker(new URL('./simplify.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = onSimplified;
    worker.onerror = (e) => {
      console.error(e);
      busyKey = null;
      busyEl.hidden = true;
      toast('Nie udało się policzyć płaszczyzn');
    };
  }
  busyKey = job.k;
  busyEl.hidden = false;
  const src = baseGeo[job.name];
  const position = positionsOf(src);
  const index = src.index ? new Uint32Array(src.index.array) : null;
  worker.postMessage({ key: job.k, position, index, level: job.level }, index ? [position.buffer, index.buffer] : [position.buffer]);
}

function onSimplified(e) {
  const { key: k, position, index, error } = e.data;
  busyKey = null;
  if (error) {
    console.error(error);
    toast('Nie udało się policzyć płaszczyzn');
  } else {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    if (index) g.setIndex(new THREE.BufferAttribute(index, 1));
    g.computeVertexNormals();
    g.computeBoundingBox();
    g.computeBoundingSphere();
    cachePut(k, g);
    if (`${state.model}:${state.planes.toFixed(2)}` === k) apply();
  }
  runSimplify();
}

// the model on screen: the chosen one, or the previous one / sphere while it is still loading
const shownModel = () => {
  if (baseGeo[state.model]) return state.model;
  return currentModel && baseGeo[currentModel] ? currentModel : 'sphere'; // keep the old one while loading
};

function ensureGeometry() {
  const name = shownModel();
  const level = state.planes;
  const k = `${name}:${level.toFixed(2)}`;
  if (k === currentGeoKey) return;
  const ready = level > 0 ? cacheGet(k) : baseGeo[name];
  if (!ready) {
    requestSimplify(name, level);
    if (name === currentModel) return; // keep the current mesh until the worker answers
  }
  currentGeoKey = ready ? k : `${name}:base`;
  mesh.geometry = ready || baseGeo[name];
  // bounds, guides and camera only when the model itself changes,
  // so moving the "planes" slider keeps the current view
  if (name === currentModel) return;
  currentModel = name;
  const g = baseGeo[name];
  modelRadius = g.boundingSphere.radius;
  modelCenter.set(0, 0, 0);
  floorY = g.boundingBox.min.y - 0.002;
  floor.position.y = floorY;
  const M = MODELS[name];
  bounceObj.scale.setScalar(M ? M.bounce : 0.36);
  const bb = g.boundingBox;
  const sy = bb.max.y - bb.min.y;
  if (name === 'sphere') {
    buildLines(bb);
    viewTarget.copy(modelCenter);
    viewRadius = modelRadius * 1.45;
  } else {
    // guides around the head / cranium only (Loomis circle + box), not the whole bust
    const cut = bb.max.y - M.cut * sy;
    const hb = new THREE.Box3();
    const pos = g.attributes.position;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      if (v.y >= cut) hb.expandByPoint(v);
    }
    const r = ((hb.max.x - hb.min.x) / 2) * M.rf;
    const hc = hb.getCenter(new THREE.Vector3());
    buildLines(hb, new THREE.Vector3(hc.x, hb.max.y - r, hc.z), r);
    if (M.frame === 'bust') {
      viewTarget.set(0, bb.max.y - 0.3 * sy, 0);
      viewRadius = 0.42 * sy;
    } else {
      viewTarget.copy(bb.getCenter(new THREE.Vector3()));
      viewRadius = 0.62 * Math.max(sy, bb.max.x - bb.min.x);
    }
  }
  controls.target.copy(viewTarget);
  camera.position.copy(viewTarget).add(new THREE.Vector3(0, 0.05, fitDistance(camera.fov)));
}

// Box + inscribed circles + centre axes, like construction drawing guides
function buildLines(bb, circleCenter = null, circleR = 0) {
  if (lines) { linesScene.remove(lines); lines.geometry.dispose(); }
  const pts = [];
  const { min, max } = bb;
  const c = [
    [min.x, min.y, min.z], [max.x, min.y, min.z], [max.x, max.y, min.z], [min.x, max.y, min.z],
    [min.x, min.y, max.z], [max.x, min.y, max.z], [max.x, max.y, max.z], [min.x, max.y, max.z],
  ];
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (const [a, b] of edges) pts.push(...c[a], ...c[b]);
  const ctr = bb.getCenter(new THREE.Vector3());
  // centre lines on front, side and top faces
  pts.push(ctr.x, min.y, max.z, ctr.x, max.y, max.z);
  pts.push(min.x, ctr.y, max.z, max.x, ctr.y, max.z);
  pts.push(max.x, min.y, ctr.z, max.x, max.y, ctr.z);
  pts.push(max.x, ctr.y, min.z, max.x, ctr.y, max.z);
  pts.push(ctr.x, max.y, min.z, ctr.x, max.y, max.z);
  pts.push(min.x, max.y, ctr.z, max.x, max.y, ctr.z);
  // three great circles of the sphere fitting inside the box
  const size = bb.getSize(new THREE.Vector3());
  const r = circleR || Math.min(size.x, size.y, size.z) / 2;
  const cc = circleCenter || ctr;
  const N = 96;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = ((i + 1) / N) * Math.PI * 2;
    const s0 = Math.sin(a0), c0 = Math.cos(a0), s1 = Math.sin(a1), c1 = Math.cos(a1);
    pts.push(cc.x + r * c0, cc.y + r * s0, cc.z, cc.x + r * c1, cc.y + r * s1, cc.z);
    pts.push(cc.x, cc.y + r * s0, cc.z + r * c0, cc.x, cc.y + r * s1, cc.z + r * c1);
    pts.push(cc.x + r * c0, cc.y, cc.z + r * s0, cc.x + r * c1, cc.y, cc.z + r * s1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  lines = new THREE.LineSegments(g, linesMat);
  lines.renderOrder = 10;
  linesScene.add(lines);
}

// ---------------------------------------------------------------------------
// Apply state to scene
// ---------------------------------------------------------------------------

let lastMatKey = '';
const discs = [];

function apply() {
  requestRender();
  ensureGeometry();
  const name = shownModel();
  mat.color.set(state.materialColor);
  mat.roughness = 1 - state.gloss * 0.85;
  const faceted = mesh.geometry !== baseGeo[name];
  const useDetail = name === 'head' && state.skinDetail && !faceted && headNormalMap;
  mat.normalMap = useDetail ? headNormalMap : null;
  mat.normalScale.set(state.skinDetailStrength, state.skinDetailStrength);
  mat.flatShading = faceted;
  maskMat.flatShading = faceted;
  const matKey = `${!!mat.normalMap}:${mat.flatShading}`;
  if (matKey !== lastMatKey) {
    mat.needsUpdate = true;
    maskMat.needsUpdate = true;
    lastMatKey = matKey;
  }
  termU.value = state.key.on ? state.key.wrap : 0; // light 0 is not the key when the key is off

  key.visible = state.key.on;
  key.color.set(state.key.color);
  key.intensity = state.key.intensity;
  key.castShadow = state.key.shadows;
  key.shadow.radius = state.key.shadowSoft;

  bounceLight.visible = state.bounce.on;
  bounceLight.color.set(state.bounce.color);
  bounceLight.intensity = state.bounce.intensity;
  bounceObjMat.color.set(state.bounce.color);
  bounceObj.visible = state.bounce.on && state.showBounceObj;

  rimLight.visible = state.rim.on;
  rimLight.color.set(state.rim.color);
  rimLight.intensity = state.rim.intensity;

  hemi.color.set(state.ambient.sky);
  hemi.groundColor.set(state.ambient.ground);
  hemi.intensity = state.ambient.intensity;

  floor.visible = state.floor.show;
  floorMat.color.set(state.floor.color);
  bgColor.set(state.background);
  renderer.toneMappingExposure = state.exposure;
  stage.classList.toggle('split', state.view.mode === 'split');

  if (camera.fov !== state.view.fov) setFov(state.view.fov);
  for (const d of discs) d.redraw();
  refreshLive();
  schedulePalette();
  save();
}

function fitDistance(fov) {
  // narrow (portrait) view: fit the width, not only the height
  const t = Math.tan(THREE.MathUtils.degToRad(fov) / 2) * Math.min(1, camera.aspect);
  return (viewRadius * 1.25) / t;
}

function setFov(fov) {
  const dir = camera.position.clone().sub(controls.target);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  const ratio = dir.length() / fitDistance(camera.fov);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.copy(controls.target).add(dir.normalize().multiplyScalar(fitDistance(fov) * ratio));
}

function frontView() {
  camera.fov = state.view.fov;
  camera.updateProjectionMatrix();
  controls.target.copy(viewTarget);
  camera.position.set(viewTarget.x, viewTarget.y + 0.05, viewTarget.z + fitDistance(camera.fov));
  controls.update();
  schedulePalette();
}

// Light directions are stored in camera space, so "top-left" stays top-left
// on screen while the model is turned around.
const tmpV = new THREE.Vector3();
function camDirToWorld(d, out) {
  return out.set(d[0], d[1], d[2]).normalize().transformDirection(camera.matrixWorld);
}

const tmpOff = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const MARK_MAX_Z = 0.35;

function updateLights() {
  camDirToWorld(state.key.dir, tmpV);
  key.position.copy(modelCenter).addScaledVector(tmpV, 10);
  key.target.position.copy(modelCenter);
  // low light = long cast shadow: grow the shadow frustum so it is not cut off
  const elev = Math.max(0.12, tmpV.y);
  const ext = Math.min(14, Math.max(modelRadius * 1.3, (modelRadius * 1.2) / elev));
  if (Math.abs(ext - shadowExtent) / shadowExtent > 0.05) {
    shadowExtent = ext;
    Object.assign(key.shadow.camera, { left: -ext, right: ext, top: ext, bottom: -ext });
    key.shadow.camera.updateProjectionMatrix();
  }

  camDirToWorld(state.bounce.dir, tmpV);
  bounceLight.position.copy(modelCenter).addScaledVector(tmpV, 10);
  bounceLight.target.position.copy(modelCenter);
  // the marker sphere must not sit between the viewer and the face: when the bounce
  // comes from the viewer's side, move the marker out to the side (the light stays put)
  let [mx, my, mz] = norm(state.bounce.dir);
  if (mz > MARK_MAX_Z) {
    let xy = Math.hypot(mx, my);
    if (xy < 1e-3) { mx = 0.7; my = -0.7; xy = Math.hypot(mx, my); }
    const k = Math.sqrt(1 - MARK_MAX_Z * MARK_MAX_Z) / xy;
    mx *= k; my *= k; mz = MARK_MAX_Z;
  }
  camDirToWorld([mx, my, mz], tmpV);
  const r = bounceObj.scale.x;
  const need = viewRadius * 0.95 + r;
  bounceObj.position.copy(viewTarget).addScaledVector(tmpV, need);
  bounceObj.position.y = Math.max(bounceObj.position.y, floorY + r);
  // pushed up by the floor -> may sit inside the model; move it sideways
  tmpOff.copy(bounceObj.position).sub(viewTarget);
  if (tmpOff.length() < need - 1e-3) {
    const dy = tmpOff.y;
    tmpOff.y = 0;
    if (tmpOff.lengthSq() < 1e-6) tmpOff.copy(tmpRight.setFromMatrixColumn(camera.matrixWorld, 0));
    tmpOff.setLength(Math.sqrt(Math.max(need * need - dy * dy, 0)));
    bounceObj.position.copy(viewTarget).add(tmpOff);
    bounceObj.position.y += dy;
  }
  camDirToWorld(state.rim.dir, tmpV);
  rimLight.position.copy(modelCenter).addScaledVector(tmpV, 10);
  rimLight.target.position.copy(modelCenter);
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderColor(transparent) {
  scene.background = transparent ? null : bgColor;
  if (transparent) floor.material = floorShadowMat;
  renderer.setClearColor(0x000000, 0);
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  floor.material = floorMat;
}

// White-lambert light mask of one light (with its shadows) into a render target:
// r = light amount on the model (1.0 = lit head-on), floor marked by blue.
function renderMaskTo(rt, which) {
  const saved = {
    keyColor: key.color.clone(),
    keyIntensity: key.intensity,
    keyVisible: key.visible,
    bounceColor: bounceLight.color.clone(),
    bounceIntensity: bounceLight.intensity,
    bounce: bounceLight.visible,
    rim: rimLight.visible,
    hemi: hemi.visible,
    obj: bounceObj.visible,
    floor: floor.visible,
  };
  scene.background = null;
  mesh.material = maskMat;
  floor.material = floorMaskMat;
  rimLight.visible = false;
  hemi.visible = false;
  bounceObj.visible = false;
  if (which === 'key') {
    bounceLight.visible = false;
    camDirToWorld(state.key.dir, tmpV);
    if (tmpV.y < 0.01) floor.visible = false; // light from below the floor: no floor shadow shapes
    key.color.set(0xffffff);
    key.intensity = Math.PI; // white lambert lit head-on = 1.0
  } else {
    key.visible = false;
    bounceLight.visible = state.bounce.on;
    bounceLight.color.set(0xffffff);
    bounceLight.intensity = Math.PI;
  }
  renderer.setRenderTarget(rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);

  mesh.material = mat;
  floor.material = floorMat;
  floor.visible = saved.floor;
  key.color.copy(saved.keyColor);
  key.intensity = saved.keyIntensity;
  key.visible = saved.keyVisible;
  bounceLight.color.copy(saved.bounceColor);
  bounceLight.intensity = saved.bounceIntensity;
  bounceLight.visible = saved.bounce;
  rimLight.visible = saved.rim;
  hemi.visible = saved.hemi;
  bounceObj.visible = saved.obj;
}

// maskW / maskH: size of the viewport in drawing-buffer pixels
function renderPlamy(transparent, maskW, maskH) {
  if (maskRT.width !== maskW || maskRT.height !== maskH) maskRT.setSize(maskW, maskH);
  renderMaskTo(maskRT, 'key');

  const u = quadMat.uniforms;
  hexToVec3(state.view.lightCol, u.cLight.value);
  hexToVec3(state.view.shadowCol, u.cShadow.value);
  hexToVec3(state.background, u.cBg.value);
  u.soft.value = Math.max(0.001, state.view.softness);
  u.th.value = Math.max(state.view.threshold, u.soft.value + 0.005);
  u.tones.value = state.view.tones;
  camDirToWorld(state.key.dir, tmpV);
  u.floorK.value = Math.max(0, tmpV.y);
  u.transparentBg.value = transparent ? 1 : 0;
  renderer.setClearColor(0x000000, 0);
  renderer.render(quadScene, quadCam);
}

function drawLines() {
  if (!state.view.lines || !lines) return;
  renderer.autoClear = false;
  renderer.render(linesScene, camera);
  renderer.autoClear = true;
}

const sizeV = new THREE.Vector2();
const dbV = new THREE.Vector2();

function render(transparent = false, mode = state.view.mode) {
  updateLights();
  renderer.getSize(sizeV);
  renderer.getDrawingBufferSize(dbV);
  if (mode === 'split') {
    // left: colour, right: light/shadow shapes, same camera
    const w = sizeV.x;
    const h = sizeV.y;
    const hw = Math.floor(w / 2);
    camera.aspect = hw / h;
    camera.zoom = Math.min(1, 0.55 + 0.45 * (hw / h)); // narrow halves: zoom out a little
    camera.updateProjectionMatrix();
    renderer.setScissorTest(true);
    renderer.setViewport(0, 0, hw, h);
    renderer.setScissor(0, 0, hw, h);
    renderColor(transparent);
    drawLines();
    renderer.setViewport(hw, 0, w - hw, h);
    renderer.setScissor(hw, 0, w - hw, h);
    renderPlamy(transparent, dbV.x - Math.round(hw * renderer.getPixelRatio()), dbV.y);
    drawLines();
    renderer.setScissorTest(false);
    renderer.setViewport(0, 0, w, h);
    camera.aspect = w / h;
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    return;
  }
  if (mode === 'plamy') renderPlamy(transparent, dbV.x, dbV.y);
  else renderColor(transparent);
  drawLines();
}

let exporting = false;
function resize() {
  requestRender();
  if (!exporting && renderer.getPixelRatio() !== basePixelRatio()) renderer.setPixelRatio(basePixelRatio());
  const w = Math.max(1, stage.clientWidth);
  const h = Math.max(1, stage.clientHeight);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
new ResizeObserver(() => { if (!exporting) resize(); }).observe(stage);

// Render on demand: a frame is drawn only after something changed (state, camera, size),
// so an idle page does not keep the GPU busy (phones heat up and drain the battery otherwise).
let paused = false;
let pendingFrames = 2;
function requestRender(frames = 2) { pendingFrames = Math.max(pendingFrames, frames); }
controls.addEventListener('change', () => requestRender());
function loop() {
  requestAnimationFrame(loop);
  if (paused) return;
  controls.update(); // damping: keeps emitting 'change' until the camera settles
  if (pendingFrames > 0) {
    pendingFrames--;
    render(false);
  }
}

// ---------------------------------------------------------------------------
// Toast
// ---------------------------------------------------------------------------

const toastEl = document.getElementById('toast');
let toastTimer = 0;
function toast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2000);
}

const toHex = (r, g, b) => `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;

// ---------------------------------------------------------------------------
// Automatic palette (F6): light, halftone, core shadow, reflected light, cast shadow
// sampled from the colour render at points chosen by surface orientation
// ---------------------------------------------------------------------------

const PALETTE = [
  ['light', 'Światło'],
  ['half', 'Półton'],
  ['core', 'Cień własny'],
  ['refl', 'Odbicie'],
  ['cast', 'Cień rzucany'],
];
let palette = null; // [{id, label, hex, rgb, x, y}] (x, y = CSS px on the stage)
const palRT = new THREE.WebGLRenderTarget(1, 1);

// Two small light masks (key with shadows, bounce) tell for every pixel which zone it is in;
// each colour is taken from the middle of a uniform patch of its zone in the colour render.
function computePalette() {
  camera.updateMatrixWorld();
  updateLights();
  // plain colour render: no construction lines and no marker sphere (it is not in the masks either)
  const objVisible = bounceObj.visible;
  bounceObj.visible = false;
  renderColor(false);
  bounceObj.visible = objVisible;
  requestRender(); // the screen now shows the sampling render (no marker, no lines) - repaint it
  const W = canvas.width;
  const H = canvas.height;
  const c2 = document.createElement('canvas');
  c2.width = W;
  c2.height = H;
  const ctx = c2.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(canvas, 0, 0);

  const f = Math.max(1, Math.round(Math.min(W, H) / 260));
  const mw = Math.ceil(W / f);
  const mh = Math.ceil(H / f);
  palRT.setSize(mw, mh);
  const A = new Uint8Array(mw * mh * 4);
  const B = new Uint8Array(mw * mh * 4);
  renderMaskTo(palRT, 'key');
  renderer.readRenderTargetPixels(palRT, 0, 0, mw, mh, A);
  const bounceOn = state.bounce.on && state.bounce.intensity > 0.01;
  if (bounceOn) {
    renderMaskTo(palRT, 'bounce');
    renderer.readRenderTargetPixels(palRT, 0, 0, mw, mh, B);
  }
  const floorK = Math.max(0, camDirToWorld(state.key.dir, tmpV).y);
  const castOn = state.key.on && state.key.shadows && state.floor.show && floorK > 0.08;

  // zone per mask pixel (rows of A/B go bottom-up)
  const zone = new Int8Array(mw * mh).fill(-1);
  const score = new Float32Array(mw * mh);
  let cx = 0, cy = 0, cn = 0;
  for (let j = 0; j < mh; j++) {
    for (let i = 0; i < mw; i++) {
      const o = (j * mw + i) * 4;
      if (A[o + 3] < 250) continue; // background and anti-aliased edges
      const t = (mh - 1 - j) * mw + i;
      const lk = A[o] / 255;
      if (A[o + 2] - A[o + 1] > 64) { // floor
        if (castOn && lk < 0.4 * floorK) { zone[t] = 4; score[t] = 0; }
        continue;
      }
      cx += i; cy += mh - 1 - j; cn++;
      if (!state.key.on) continue;
      const lb = bounceOn ? B[o] / 255 : 0;
      if (lk > 0.68 && lk < 0.95) { zone[t] = 0; score[t] = Math.abs(lk - 0.84); }
      else if (lk > 0.16 && lk < 0.46) { zone[t] = 1; score[t] = Math.abs(lk - 0.3); }
      else if (lk < 0.02 && lb < 0.25) { zone[t] = 2; score[t] = lb; }
      else if (lk < 0.02 && lb > 0.35) { zone[t] = 3; score[t] = 1 - lb; }
    }
  }
  if (cn) { cx /= cn; cy /= cn; }
  // prefer big central forms: distance to the framed part (face / middle of the model)
  const ref = viewTarget.clone().project(camera);
  if (Math.abs(ref.x) < 1 && Math.abs(ref.y) < 1) {
    cx = ((ref.x + 1) / 2) * mw;
    cy = ((1 - ref.y) / 2) * mh;
  }
  const diag = Math.hypot(mw, mh);
  const sat = new Int32Array((mw + 1) * (mh + 1)); // summed-area table of one zone

  // best pixel of a zone whose whole neighbourhood is the same zone (a real patch, not a speck)
  const W1 = mw + 1;
  const pick = (z) => {
    for (let y = 0; y < mh; y++) {
      let row = 0;
      for (let x = 0; x < mw; x++) {
        row += zone[y * mw + x] === z ? 1 : 0;
        sat[(y + 1) * W1 + x + 1] = sat[y * W1 + x + 1] + row;
      }
    }
    for (let rr = Math.max(2, Math.round(Math.min(mw, mh) / 55)); rr >= 1; rr--) {
      const full = (2 * rr + 1) * (2 * rr + 1);
      let best = -1;
      let bestS = Infinity;
      for (let y = rr; y < mh - rr; y++) {
        for (let x = rr; x < mw - rr; x++) {
          const t = y * mw + x;
          if (zone[t] !== z) continue;
          const x0 = x - rr, y0 = y - rr, x1 = x + rr + 1, y1 = y + rr + 1;
          if (sat[y1 * W1 + x1] - sat[y0 * W1 + x1] - sat[y1 * W1 + x0] + sat[y0 * W1 + x0] !== full) continue;
          const sc = score[t] + 0.6 * (Math.hypot(x - cx, y - cy) / diag);
          if (sc < bestS) { bestS = sc; best = t; }
        }
      }
      if (best >= 0) return best;
    }
    return -1;
  };

  return PALETTE.map(([id, label], z) => {
    const t = pick(z);
    if (t < 0) return { id, label, hex: null };
    const x = (t % mw + 0.5) * f;
    const y = (Math.floor(t / mw) + 0.5) * f;
    const r = Math.max(1, Math.floor(f / 2));
    const x0 = Math.max(0, Math.round(x) - r);
    const y0 = Math.max(0, Math.round(y) - r);
    const d = ctx.getImageData(x0, y0, Math.min(W - x0, 2 * r + 1), Math.min(H - y0, 2 * r + 1)).data;
    let R = 0, G = 0, Bc = 0, k = 0;
    for (let i = 0; i < d.length; i += 4) { R += d[i]; G += d[i + 1]; Bc += d[i + 2]; k++; }
    const rgb = [R / k, G / k, Bc / k].map(Math.round);
    return { id, label, hex: toHex(...rgb), rgb, x: (x / W) * stage.clientWidth, y: (y / H) * stage.clientHeight };
  });
}

// ---------------------------------------------------------------------------
// Export, clipboard, eyedropper
// ---------------------------------------------------------------------------

function exportPixelRatio() {
  const base = basePixelRatio();
  const w = stage.clientWidth;
  const h = stage.clientHeight;
  const gl = renderer.getContext();
  const maxRb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 4096;
  let pr = base * state.export.scale;
  // stay under ~16 Mpx (Safari canvas limit) and the GPU renderbuffer size
  pr = Math.min(pr, Math.sqrt(14e6 / (w * h)), maxRb / w, maxRb / h);
  return Math.max(1, pr);
}

function paletteStrip(src, pal) {
  const W = src.width;
  const H = src.height;
  const sh = Math.max(60, Math.round(H * 0.13));
  const out = document.createElement('canvas');
  out.width = W;
  out.height = H + sh;
  const ctx = out.getContext('2d');
  ctx.drawImage(src, 0, 0);
  ctx.fillStyle = '#1f1f22';
  ctx.fillRect(0, H, W, sh);
  const items = pal.filter((p) => p.hex);
  const pad = Math.round(sh * 0.12);
  const cw = (W - pad) / Math.max(1, items.length);
  const fs = Math.max(11, Math.round(sh * 0.15));
  items.forEach((p, i) => {
    const x = pad + i * cw;
    ctx.fillStyle = p.hex;
    ctx.fillRect(x, H + pad, cw - pad, sh - pad * 2);
    const lum = 0.2126 * p.rgb[0] + 0.7152 * p.rgb[1] + 0.0722 * p.rgb[2];
    ctx.fillStyle = lum > 140 ? '#111' : '#f4f4f4';
    ctx.font = `600 ${fs}px system-ui, sans-serif`;
    ctx.fillText(p.label, x + fs * 0.6, H + pad + fs * 1.4);
    ctx.font = `${fs}px ui-monospace, monospace`;
    ctx.fillText(p.hex, x + fs * 0.6, H + pad + fs * 2.8);
  });
  return out;
}

async function snapshotBlob() {
  if (exporting) throw new Error('busy');
  exporting = true;
  paused = true;
  try {
    const pr = exportPixelRatio();
    if (pr !== renderer.getPixelRatio()) {
      renderer.setPixelRatio(pr);
      resize();
    }
    const pal = state.export.palette ? computePalette() : null;
    render(state.export.transparent);
    const src = pal ? paletteStrip(canvas, pal) : canvas;
    const blob = await new Promise((res) => src.toBlob(res, 'image/png'));
    if (!blob) throw new Error('toBlob returned null');
    return blob;
  } finally {
    requestRender();
    exporting = false;
    if (renderer.getPixelRatio() !== basePixelRatio()) {
      renderer.setPixelRatio(basePixelRatio());
      resize();
    }
    paused = false;
  }
}

function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function savePng() {
  if (exporting) return;
  try {
    download(await snapshotBlob(), `swiatlocien-${stamp()}.png`);
    toast('Zapisano PNG');
  } catch (e) {
    toast('Nie udało się zapisać PNG');
    console.error(e);
  }
}

function copyPng() {
  if (exporting) return;
  try {
    // pass the Promise straight into ClipboardItem inside the click handler:
    // Safari drops the user gesture if we await the PNG first
    const item = new ClipboardItem({ 'image/png': snapshotBlob() });
    navigator.clipboard.write([item]).then(
      () => toast('Skopiowane - wklej w Photoshopie (Ctrl+V)'),
      (e) => { toast('Przeglądarka nie pozwoliła skopiować - użyj "Zapisz PNG"'); console.error(e); },
    );
  } catch (e) {
    toast('Przeglądarka nie pozwoliła skopiować - użyj "Zapisz PNG"');
    console.error(e);
  }
}

async function copyText(text, msg) {
  try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast(text); }
}

const picks = [];
let pickMode = false;
let pickedBox = null;
let swatchesBox = null;

function describe(hex, [r, g, b]) {
  const [h, s, v] = rgbToHsb(r, g, b).map(Math.round);
  return `${hex}  RGB ${r}, ${g}, ${b}  HSB ${h}°, ${s}%, ${v}%`;
}

function showPick(p) {
  pickedBox.innerHTML = '';
  const big = el('div', 'big');
  big.style.background = p.hex;
  const [h, s, v] = rgbToHsb(...p.rgb).map(Math.round);
  const txt = el('div', 'mono');
  txt.innerHTML = `<b>${p.hex}</b><br>RGB ${p.rgb.join(', ')}<br>HSB ${h}°, ${s}%, ${v}%`;
  pickedBox.append(big, txt);
}

function renderSwatches() {
  swatchesBox.innerHTML = '';
  for (const p of picks) {
    const sw = el('button', 'sw');
    sw.type = 'button';
    sw.style.background = p.hex;
    sw.title = `${describe(p.hex, p.rgb)} - klik: kopiuj kod`;
    sw.setAttribute('aria-label', `${p.hex}, kopiuj kod`);
    sw.addEventListener('click', () => { showPick(p); copyText(p.hex, `Skopiowano ${p.hex}`); });
    swatchesBox.append(sw);
  }
}

function pickAt(clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((clientX - rect.left) * (canvas.width / rect.width));
  const y = Math.floor((clientY - rect.top) * (canvas.height / rect.height));
  const tmp = document.createElement('canvas');
  tmp.width = 1;
  tmp.height = 1;
  const ctx = tmp.getContext('2d');
  render(false);
  ctx.drawImage(canvas, x, y, 1, 1, 0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  const p = { hex: toHex(r, g, b), rgb: [r, g, b] };
  picks.unshift(p);
  if (picks.length > 21) picks.pop();
  showPick(p);
  renderSwatches();
  copyText(p.hex, `Pipeta: ${p.hex} (skopiowano)`);
}

let downPos = null;
canvas.addEventListener('pointerdown', (e) => {
  downPos = [e.clientX, e.clientY];
  if (pickMode || e.altKey) controls.enabled = false;
});
canvas.addEventListener('pointerup', (e) => {
  const moved = downPos ? Math.hypot(e.clientX - downPos[0], e.clientY - downPos[1]) : 99;
  if ((pickMode || e.altKey) && moved < 6) pickAt(e.clientX, e.clientY);
  controls.enabled = true;
  downPos = null;
});

// ---------------------------------------------------------------------------
// Palette panel + markers on the stage
// ---------------------------------------------------------------------------

const marksEl = document.getElementById('marks');
let paletteBox = null;
let paletteSec = null;
let marksTimer = 0;

function showMarks(only = null, ms = 2500) {
  marksEl.innerHTML = '';
  if (!palette || state.view.mode !== 'color') return;
  palette.forEach((p, i) => {
    if (!p.hex || (only && only !== p.id)) return;
    const m = el('div', 'mark', String(i + 1));
    m.style.left = `${p.x}px`;
    m.style.top = `${p.y}px`;
    marksEl.append(m);
  });
  clearTimeout(marksTimer);
  if (ms) marksTimer = setTimeout(() => { marksEl.innerHTML = ''; }, ms);
}

function renderPalette() {
  paletteBox.innerHTML = '';
  if (!palette) {
    paletteBox.append(el('div', 'hint-s', 'Kliknij "Odczytaj paletę" - 5 kolorów z obrazu, każdy z innej strefy światłocienia.'));
    return;
  }
  palette.forEach((p, i) => {
    const t = el('button', 'ptile');
    t.type = 'button';
    t.disabled = !p.hex;
    const sw = el('span', 'ptile-sw');
    if (p.hex) sw.style.background = p.hex;
    const name = el('span', 'ptile-l', `${i + 1}. ${p.label}`);
    const val = el('span', 'ptile-v', p.hex || 'brak');
    t.append(sw, name, val);
    if (p.hex) {
      t.title = `${describe(p.hex, p.rgb)} - klik: kopiuj kod`;
      t.addEventListener('click', () => copyText(p.hex, `Skopiowano ${p.label.toLowerCase()}: ${p.hex}`));
      t.addEventListener('pointerenter', () => showMarks(p.id, 0));
      t.addEventListener('pointerleave', () => { marksEl.innerHTML = ''; });
    } else {
      t.title = {
        refl: 'Brak odbicia: włącz "Światło odbite"',
        cast: 'Brak cienia rzucanego w kadrze (podłoga, cień rzucany i światło z góry muszą być włączone)',
      }[p.id] || 'Ta strefa nie jest widoczna z tego kąta';
    }
    paletteBox.append(t);
  });
}

function readPalette(manual) {
  if (exporting) return;
  palette = computePalette();
  renderPalette();
  if (manual) showMarks();
}

let paletteTimer = 0;
function schedulePalette() {
  if (!palette || !paletteSec || !paletteSec.sec.classList.contains('open') || !uiPref('paletteLive')) return;
  clearTimeout(paletteTimer);
  paletteTimer = setTimeout(() => readPalette(false), 450);
}
controls.addEventListener('start', () => { marksEl.innerHTML = ''; });
controls.addEventListener('end', schedulePalette);

// ---------------------------------------------------------------------------
// Saved setups (F2)
// ---------------------------------------------------------------------------

const SCENES_KEY = 'swiatlocien-sceny';
let scenesBox = null;

function loadScenes() {
  try {
    const a = JSON.parse(localStorage.getItem(SCENES_KEY) || '[]');
    return Array.isArray(a) ? a.filter(validScene) : [];
  } catch { return []; }
}
function validScene(x) {
  return x && typeof x === 'object' && typeof x.name === 'string' && x.state && typeof x.state === 'object';
}
function storeScenes(list) {
  try { localStorage.setItem(SCENES_KEY, JSON.stringify(list)); return true; } catch {
    toast('Brak miejsca w przeglądarce - usuń któryś zapis');
    return false;
  }
}

function thumbnail() {
  render(false);
  const t = document.createElement('canvas');
  t.width = 96;
  t.height = 72;
  const W = canvas.width;
  const H = canvas.height;
  const k = Math.min(W / 4, H / 3);
  t.getContext('2d').drawImage(canvas, (W - 4 * k) / 2, (H - 3 * k) / 2, 4 * k, 3 * k, 0, 0, 96, 72);
  return t.toDataURL('image/jpeg', 0.75);
}

function saveScene(name) {
  const list = loadScenes();
  const st = structuredClone(state);
  delete st.export;
  const entry = {
    name: name.slice(0, 60),
    t: Date.now(),
    state: st,
    cam: { pos: camera.position.toArray(), target: controls.target.toArray() },
    thumb: thumbnail(),
  };
  const i = list.findIndex((s) => s.name === entry.name);
  if (i >= 0) list[i] = entry; else list.unshift(entry);
  if (storeScenes(list.slice(0, 40))) {
    renderScenes();
    toast(i >= 0 ? `Nadpisano "${entry.name}"` : `Zapisano "${entry.name}"`);
  }
}

function restoreCamera(cam) {
  if (!cam || !Array.isArray(cam.pos) || !Array.isArray(cam.target)) return;
  const ok = (a) => a.length === 3 && a.every(Number.isFinite);
  if (!ok(cam.pos) || !ok(cam.target)) return;
  camera.position.fromArray(cam.pos);
  controls.target.fromArray(cam.target);
  controls.update();
}

function loadScene(sc) {
  const exp = state.export;
  state = sanitize(deepMerge(DEFAULTS, sc.state));
  state.export = exp;
  currentGeoKey = '';
  refreshAll();
  const done = () => { apply(); restoreCamera(sc.cam); };
  if (baseGeo[state.model]) done();
  else {
    apply();
    withModel(state.model, () => { currentModel = ''; done(); });
  }
  toast(`Wczytano "${sc.name}"`);
}

function renderScenes() {
  scenesBox.innerHTML = '';
  const list = loadScenes();
  if (!list.length) {
    scenesBox.append(el('div', 'hint-s', 'Brak zapisów. Ustaw światło i kolory, wpisz nazwę i kliknij "Zapisz".'));
    return;
  }
  for (const sc of list) {
    const card = el('div', 'scene');
    const load = el('button', 'scene-load');
    load.type = 'button';
    load.title = `Wczytaj "${sc.name}"`;
    if (typeof sc.thumb === 'string' && sc.thumb.startsWith('data:image/')) {
      const img = el('img');
      img.src = sc.thumb;
      img.alt = '';
      load.append(img);
    } else {
      load.append(el('span', 'scene-noimg'));
    }
    load.append(el('span', 'scene-name', sc.name));
    load.addEventListener('click', () => loadScene(sc));
    const del = el('button', 'icon-btn scene-del');
    del.type = 'button';
    del.title = `Usuń "${sc.name}"`;
    del.setAttribute('aria-label', `Usuń "${sc.name}"`);
    del.append(icon('trash', 14));
    let armed = 0;
    del.addEventListener('click', () => {
      if (!armed) { // second click confirms
        del.classList.add('armed');
        armed = setTimeout(() => { armed = 0; del.classList.remove('armed'); }, 2500);
        toast('Kliknij kosz jeszcze raz, żeby usunąć');
        return;
      }
      clearTimeout(armed);
      storeScenes(loadScenes().filter((s) => !(s.name === sc.name && s.t === sc.t)));
      renderScenes();
    });
    card.append(load, del);
    scenesBox.append(card);
  }
}

function exportScenesFile() {
  const blob = new Blob([JSON.stringify({ app: 'swiatlocien', v: 1, scenes: loadScenes() }, null, 1)], { type: 'application/json' });
  download(blob, `swiatlocien-zapisy-${stamp()}.json`);
}

function importScenesFile() {
  const inp = document.createElement('input');
  inp.type = 'file';
  inp.accept = '.json,application/json';
  inp.addEventListener('change', async () => {
    const f = inp.files && inp.files[0];
    if (!f) return;
    try {
      if (f.size > 8e6) throw new Error('too big');
      const data = JSON.parse(await f.text());
      const inc = (Array.isArray(data) ? data : data.scenes || []).filter(validScene).map((s) => ({
        name: String(s.name).slice(0, 60),
        t: Number.isFinite(s.t) ? s.t : Date.now(),
        state: s.state,
        cam: s.cam,
        thumb: typeof s.thumb === 'string' && s.thumb.startsWith('data:image/') ? s.thumb : null,
      }));
      if (!inc.length) throw new Error('no scenes');
      const names = new Set(inc.map((s) => s.name));
      if (storeScenes([...inc, ...loadScenes().filter((s) => !names.has(s.name))].slice(0, 60))) {
        renderScenes();
        toast(`Wczytano zapisy: ${inc.length}`);
      }
    } catch (e) {
      console.error(e);
      toast('To nie jest plik z zapisami tej strony');
    }
  });
  inp.click();
}

// ---------------------------------------------------------------------------
// Lighting presets (F1)
// ---------------------------------------------------------------------------

const PRESETS = [
  ['Rembrandt', -45, 35, 'Trójkąt światła na policzku po stronie cienia'],
  ['Pętla', -30, 22, 'Cień nosa opada skosem w stronę policzka'],
  ['Motyl', 0, 50, 'Z przodu i z góry - cień pod nosem w kształcie motyla'],
  ['Z boku', -90, 6, 'Pół twarzy w świetle, pół w cieniu'],
  ['Z góry', -12, 78, 'Głębokie cienie oczodołów i pod brodą'],
  ['Od dołu', 0, -40, 'Światło spod brody, efekt grozy'],
  ['Pod światło', 150, 25, 'Źródło za modelem, jasne krawędzie'],
  ['Płaskie', 0, 4, 'Światło od patrzącego, mało cienia'],
];

function buildPresets(parent) {
  const wrap = el('div', 'presets');
  const btns = [];
  for (const [name, az, ev, desc] of PRESETS) {
    const dir = azElToDir(az, ev);
    const b = el('button', 'preset');
    b.type = 'button';
    b.title = `${name}: ${desc}`;
    const c = document.createElement('canvas');
    const S = 34;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    c.width = Math.round(S * dpr);
    c.height = c.width;
    c.style.width = `${S}px`;
    c.style.height = `${S}px`;
    shadeSphere(c.getContext('2d'), c.width, [[dir, 1]], { base: 30, gain: 215 });
    b.append(c, el('span', null, name));
    b.addEventListener('click', () => {
      state.key.dir = dir;
      state.key.on = true;
      apply();
      refreshAll();
    });
    wrap.append(b);
    btns.push([dir, b]);
  }
  parent.append(wrap);
  onLive(() => {
    const d = norm(state.key.dir);
    for (const [dir, b] of btns) {
      const dot = d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2];
      b.setAttribute('aria-pressed', String(state.key.on && dot > 0.9995));
    }
  });
}

// ---------------------------------------------------------------------------
// Panel
// ---------------------------------------------------------------------------

function withModel(name, after) {
  if (baseGeo[name]) { after(); return; }
  const loading = document.getElementById('loading');
  loading.textContent = `Wczytuję model: ${MODELS[name].label}...`;
  loading.hidden = false;
  loadModel(name).then(() => {
    loading.hidden = true;
    if (state.model === name) after();
  }, (e) => {
    console.error(e);
    loading.hidden = true;
    toast('Nie udało się wczytać modelu - zostaje kula');
    if (state.model === name) { state.model = 'sphere'; refreshAll(); apply(); }
  });
}

function selectModel(name) {
  state.model = name;
  apply();
  withModel(name, () => apply());
}

function buildPanel() {
  const panel = document.getElementById('panel');
  const ch = (fn) => (v) => { fn(v); apply(); };
  const f2 = (v) => Number(v).toFixed(2);

  // ---- sticky header: model, mode, presets
  const head = el('div', 'p-head');
  const top = el('div', 'p-top');
  top.append(el('span', 'p-title', 'Światłocień'));
  const drawerBtn = el('button', 'icon-btn drawer-btn');
  drawerBtn.type = 'button';
  drawerBtn.append(icon('chevron', 16));
  const setDrawer = (collapsed) => {
    panel.classList.toggle('collapsed', collapsed);
    drawerBtn.setAttribute('aria-label', collapsed ? 'Rozwiń panel' : 'Zwiń panel');
    drawerBtn.title = drawerBtn.getAttribute('aria-label');
    drawerBtn.setAttribute('aria-expanded', String(!collapsed));
  };
  setDrawer(!!uiPref('collapsed'));
  drawerBtn.addEventListener('click', () => setDrawer(!!uiPref('collapsed', !uiPref('collapsed'))));
  top.append(drawerBtn);
  head.append(top);
  const order = ['head', 'realistic', 'female', 'male', 'stylized', 'planar', 'headPlanes', 'skull', 'planarSkull', 'sphere'];
  const modelSeg = segmented(head, 'Model', {
    cls: 'mgrid',
    options: order.map((k) => [k, k === 'headPlanes' ? 'Płaszczyzny' : k === 'sphere' ? 'Kula' : MODELS[k].label]),
    titles: {
      headPlanes: 'Skan głowy z płaskich ścian - suwak "Płaszczyzny" zmienia ich wielkość',
      sphere: 'Kula - najprostsza bryła',
      ...Object.fromEntries(Object.entries(MODELS).map(([k, m]) => [k, m.title])),
    },
    get: () => (state.model === 'head' && state.planes > 0 ? 'headPlanes' : state.model),
    set: (v) => {
      if (v === 'headPlanes') {
        if (!(state.planes > 0)) state.planes = PLANES_HEAD;
        selectModel('head');
      } else {
        state.planes = 0; // a model button shows the model as it is; the slider can simplify it again
        selectModel(v);
      }
    },
  });
  onLive(modelSeg.refresh); // the "planes" slider switches Głowa <-> Płaszczyzny
  segmented(head, 'Tryb widoku', {
    options: [['color', 'Kolor'], ['plamy', 'Plamy'], ['split', 'Obok siebie']],
    get: () => state.view.mode,
    set: (v) => { state.view.mode = v; apply(); },
  });
  head.append(el('div', 'p-label', 'Schematy światła'));
  buildPresets(head);

  const body = el('div', 'p-scroll');
  const foot = el('div', 'p-foot');
  panel.append(head, body, foot);

  // ---- key light
  let s = section(body, 'key', 'Światło główne', {
    open: true,
    swatch: () => state.key.color,
    toggle: { get: () => state.key.on, set: ch((v) => { state.key.on = v; }) },
  }).body;
  discs.push(lightControl(s, {
    label: 'Światło główne',
    get: () => state.key.dir,
    set: (d) => { state.key.dir = d; refreshLive(); save(); schedulePalette(); },
    getColor: () => state.key.color,
  }));
  colorField(s, 'Kolor', { get: () => state.key.color, set: ch((v) => { state.key.color = v; }) });
  blade(s, 'Siła', { min: 0, max: 8, step: 0.05, get: () => state.key.intensity, set: ch((v) => { state.key.intensity = v; }) });
  blade(s, 'Przejście na bryle', {
    min: -1, max: 1, step: 0.05,
    title: 'Granica światła i cienia na samym modelu: w lewo ostrzejsza, w prawo światło zachodzi dalej i miękko przechodzi w cień.',
    fmt: (v) => (Math.abs(v) < 0.001 ? 'naturalne' : `${v < 0 ? 'ostre' : 'miękkie'} ${Math.round(Math.abs(v) * 100)}%`),
    get: () => state.key.wrap,
    set: ch((v) => { state.key.wrap = v; }),
  });
  toggleRow(s, 'Cień rzucany', { get: () => state.key.shadows, set: ch((v) => { state.key.shadows = v; }) });
  blade(s, 'Miękkość cienia', { min: 0, max: 15, step: 0.5, decimals: 1, get: () => state.key.shadowSoft, set: ch((v) => { state.key.shadowSoft = v; }) });

  // ---- bounce light
  s = section(body, 'bounce', 'Światło odbite', {
    open: true,
    swatch: () => state.bounce.color,
    toggle: { get: () => state.bounce.on, set: ch((v) => { state.bounce.on = v; }) },
  }).body;
  discs.push(lightControl(s, {
    label: 'Światło odbite',
    get: () => state.bounce.dir,
    set: (d) => { state.bounce.dir = d; save(); schedulePalette(); },
    getColor: () => state.bounce.color,
  }));
  colorField(s, 'Kolor odbicia', { get: () => state.bounce.color, set: ch((v) => { state.bounce.color = v; }) });
  blade(s, 'Siła', { min: 0, max: 4, step: 0.05, get: () => state.bounce.intensity, set: ch((v) => { state.bounce.intensity = v; }) });
  toggleRow(s, 'Pokaż źródło (mała kula)', { get: () => state.showBounceObj, set: ch((v) => { state.showBounceObj = v; }) });

  // ---- rim light
  s = section(body, 'rim', 'Kontra (z tyłu)', {
    swatch: () => state.rim.color,
    toggle: {
      get: () => state.rim.on,
      set: ch((v) => { state.rim.on = v; if (v && state.rim.intensity < 0.05) state.rim.intensity = DEFAULTS.rim.intensity; }),
    },
  }).body;
  discs.push(lightControl(s, {
    label: 'Kontra',
    get: () => state.rim.dir,
    set: (d) => { state.rim.dir = d; save(); },
    getColor: () => state.rim.color,
  }));
  colorField(s, 'Kolor', { get: () => state.rim.color, set: ch((v) => { state.rim.color = v; }) });
  blade(s, 'Siła', { min: 0, max: 8, step: 0.05, get: () => state.rim.intensity, set: ch((v) => { state.rim.intensity = v; }) });

  // ---- light/shadow shapes (only in Plamy / side by side)
  const plamy = section(body, 'plamy', 'Plamy światła i cienia', { open: true });
  s = plamy.body;
  blade(s, 'Liczba tonów', { min: 2, max: 5, step: 1, get: () => state.view.tones, set: ch((v) => { state.view.tones = v; }) });
  blade(s, 'Granica cienia', { min: 0.02, max: 0.7, step: 0.01, get: () => state.view.threshold, set: ch((v) => { state.view.threshold = v; }), fmt: f2 });
  blade(s, 'Miękkość granicy', { min: 0, max: 0.2, step: 0.005, get: () => state.view.softness, set: ch((v) => { state.view.softness = v; }), fmt: (v) => v.toFixed(3) });
  colorField(s, 'Kolor światła', { get: () => state.view.lightCol, set: ch((v) => { state.view.lightCol = v; }) });
  colorField(s, 'Kolor cienia', { get: () => state.view.shadowCol, set: ch((v) => { state.view.shadowCol = v; }) });
  onLive(() => { plamy.sec.hidden = state.view.mode === 'color'; });

  // ---- material
  s = section(body, 'mat', 'Materiał i forma', { swatch: () => state.materialColor }).body;
  colorField(s, 'Kolor materiału', { get: () => state.materialColor, set: ch((v) => { state.materialColor = v; }) });
  blade(s, 'Połysk', { min: 0, max: 1, step: 0.01, scale: 100, unit: '%', get: () => state.gloss, set: ch((v) => { state.gloss = v; }) });
  const detail = toggleRow(s, 'Detal skóry (głowa)', { get: () => state.skinDetail, set: ch((v) => { state.skinDetail = v; }) });
  const detailB = blade(s, 'Siła detalu', { min: 0, max: 1.5, step: 0.05, get: () => state.skinDetailStrength, set: ch((v) => { state.skinDetailStrength = v; }) });
  onLive(() => {
    const on = state.model === 'head';
    detail.row.classList.toggle('dim', !on);
    detailB.el.classList.toggle('dim', !on || !state.skinDetail);
  });
  blade(s, 'Płaszczyzny', {
    min: 0, max: 0.95, step: 0.05,
    title: 'Upraszcza bryłę do płaskich ścian - łatwiej zobaczyć duże płaszczyzny.',
    fmt: (v) => (v > 0 ? `${Math.round(v * 100)}%` : 'wył.'),
    get: () => state.planes,
    set: (v) => { state.planes = v; scheduleSimplify(); },
  });

  // ---- environment
  s = section(body, 'env', 'Otoczenie i tło', { swatch: () => state.background }).body;
  colorField(s, 'Kolor z góry (niebo)', { get: () => state.ambient.sky, set: ch((v) => { state.ambient.sky = v; }) });
  colorField(s, 'Kolor z dołu (ziemia)', { get: () => state.ambient.ground, set: ch((v) => { state.ambient.ground = v; }) });
  blade(s, 'Siła otoczenia', { min: 0, max: 4, step: 0.05, get: () => state.ambient.intensity, set: ch((v) => { state.ambient.intensity = v; }) });
  toggleRow(s, 'Podłoga', { get: () => state.floor.show, set: ch((v) => { state.floor.show = v; }) });
  colorField(s, 'Kolor podłogi', { get: () => state.floor.color, set: ch((v) => { state.floor.color = v; }) });
  colorField(s, 'Tło', { get: () => state.background, set: ch((v) => { state.background = v; }) });
  blade(s, 'Ekspozycja', { min: 0.3, max: 2.5, step: 0.05, get: () => state.exposure, set: ch((v) => { state.exposure = v; }) });

  // ---- view
  s = section(body, 'view', 'Widok').body;
  toggleRow(s, 'Linie konstrukcyjne', { get: () => state.view.lines, set: ch((v) => { state.view.lines = v; }) });
  blade(s, 'Perspektywa (kąt)', { min: 10, max: 70, step: 1, unit: '°', get: () => state.view.fov, set: ch((v) => { state.view.fov = v; }) });
  let row = el('div', 'btns');
  button(row, 'Widok z przodu', frontView, { ico: 'front' });
  s.append(row);

  // ---- palette + eyedropper
  paletteSec = section(body, 'palette', 'Paleta i pipeta', { open: true });
  s = paletteSec.body;
  row = el('div', 'btns');
  button(row, 'Odczytaj paletę', () => readPalette(true), { ico: 'palette', title: 'Światło, półton, cień własny, odbicie i cień rzucany z bieżącego obrazu' });
  button(row, 'Kopiuj kody', () => {
    if (!palette) { readPalette(true); }
    copyText(palette.filter((p) => p.hex).map((p) => `${p.label}: ${p.hex}`).join('\n'), 'Skopiowano kody palety');
  }, { ico: 'copy' });
  s.append(row);
  paletteBox = el('div', 'palette');
  s.append(paletteBox);
  if (uiPref('paletteLive') === undefined) uiPref('paletteLive', true);
  toggleRow(s, 'Odświeżaj przy zmianach', { get: () => !!uiPref('paletteLive'), set: (v) => { uiPref('paletteLive', v); schedulePalette(); } });
  renderPalette();
  s.append(el('div', 'sub', 'Pipeta'));
  row = el('div', 'btns');
  const pickBtn = button(row, 'Pipeta', () => {
    pickMode = !pickMode;
    pickBtn.setAttribute('aria-pressed', String(pickMode));
    stage.classList.toggle('picking', pickMode);
    if (pickMode) toast('Kliknij w obraz, żeby pobrać kolor');
  }, { ico: 'picker', cls: 'toggle' });
  pickBtn.setAttribute('aria-pressed', 'false');
  s.append(row);
  pickedBox = el('div', 'picked');
  pickedBox.append(el('div', 'hint-s', 'Włącz pipetę i kliknij w obraz (na komputerze także Alt + klik). Kod trafia do schowka.'));
  swatchesBox = el('div', 'swatches');
  s.append(pickedBox, swatchesBox);

  // ---- saved setups
  s = section(body, 'scenes', 'Moje ustawienia').body;
  const form = el('form', 'scene-form');
  const nameIn = el('input', 'text');
  nameIn.type = 'text';
  nameIn.maxLength = 60;
  nameIn.placeholder = 'Nazwa, np. ciepłe z lewej';
  nameIn.setAttribute('aria-label', 'Nazwa zapisu');
  const saveBtn = el('button', 'btn');
  saveBtn.type = 'submit';
  saveBtn.append(icon('save'), el('span', null, 'Zapisz'));
  form.append(nameIn, saveBtn);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const n = nameIn.value.trim() || `Ustawienie ${new Date().toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}`;
    saveScene(n);
    nameIn.value = '';
    nameIn.blur();
  });
  s.append(form);
  scenesBox = el('div', 'scenes');
  s.append(scenesBox);
  renderScenes();
  row = el('div', 'btns');
  button(row, 'Pobierz plik', exportScenesFile, { ico: 'download', title: 'Wszystkie zapisy w jednym pliku - np. żeby przenieść je na tablet' });
  button(row, 'Wczytaj plik', importScenesFile, { ico: 'upload' });
  s.append(row);

  // ---- tail
  const tail = el('div', 'p-tail');
  let resetArmed = 0;
  const resetBtn = button(tail, 'Przywróć ustawienia domyślne', () => {
    if (!resetArmed) {
      resetBtn.classList.add('armed');
      resetBtn.lastChild.textContent = 'Na pewno? Kliknij ponownie';
      resetArmed = setTimeout(() => {
        resetArmed = 0;
        resetBtn.classList.remove('armed');
        resetBtn.lastChild.textContent = 'Przywróć ustawienia domyślne';
      }, 3000);
      return;
    }
    clearTimeout(resetArmed);
    resetArmed = 0;
    resetBtn.classList.remove('armed');
    resetBtn.lastChild.textContent = 'Przywróć ustawienia domyślne';
    state = structuredClone(DEFAULTS);
    currentGeoKey = '';
    currentModel = '';
    refreshAll();
    apply();
    withModel(state.model, () => apply());
    frontView();
    toast('Przywrócono ustawienia domyślne (zapisy zostają)');
  }, { ico: 'reset', cls: 'ghost' });
  const cr = el('div', 'credits');
  cr.innerHTML = 'Model głowy: "Infinite, 3D Head Scan" - Lee Perry-Smith (ir-ltd.net), licencja '
    + '<a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener">CC BY 3.0</a>, '
    + 'na bazie triplegangers.com. Model czaszki: "Skull" - Vladimir Petkovic, '
    + '<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0 1.0</a> '
    + '(KhronosGroup glTF-Sample-Assets). Głowy "Otwarte oczy", "Kobieta", "Mężczyzna", "Stylizowana", '
    + '"Bryłowa" i "Czaszka z brył": Blender Studio, Human Base Meshes, '
    + '<a href="https://creativecommons.org/publicdomain/zero/1.0/" target="_blank" rel="noopener">CC0 1.0</a>. '
    + '<a href="' + import.meta.env.BASE_URL + 'THIRD_PARTY_LICENSES.txt" target="_blank" rel="noopener">Pełne licencje</a>. '
    + 'Kod: <a href="https://github.com/kamil-czurak/swiatlocien" target="_blank" rel="noopener">GitHub (MIT)</a>. '
    + 'Autor: <a href="https://czurak.ai/" target="_blank" rel="noopener">Kamil Czurak - czurak.ai</a>. '
    + '<a href="https://czurak.ai/projekty/swiatlocien/" target="_blank" rel="noopener">Jak powstało (case study)</a>.';
  tail.append(cr);
  body.append(tail);

  // ---- sticky export footer
  const chips = el('div', 'chips');
  chip(chips, 'Przezroczyste tło', { get: () => state.export.transparent, set: ch((v) => { state.export.transparent = v; }) });
  chip(chips, 'Rozmiar x2', { get: () => state.export.scale === 2, set: ch((v) => { state.export.scale = v ? 2 : 1; }) });
  chip(chips, 'Z paletą', {
    get: () => state.export.palette,
    set: ch((v) => { state.export.palette = v; }),
    title: 'Dokleja pasek z 5 kolorami palety pod obrazem',
  });
  const exp = el('div', 'export');
  button(exp, 'Zapisz PNG', savePng, { ico: 'download', cls: 'primary' });
  button(exp, 'Kopiuj', copyPng, { ico: 'copy', title: 'Kopiuj obraz do schowka - potem Ctrl+V w Photoshopie' });
  foot.append(chips, exp);
}

let simplifyTimer = 0;
function scheduleSimplify() {
  clearTimeout(simplifyTimer);
  simplifyTimer = setTimeout(apply, 200);
}

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

function start() {
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  document.getElementById('hint').textContent = coarse
    ? 'Jeden palec: obrót | dwa palce: przesunięcie i przybliżenie | pipeta: przycisk w panelu'
    : 'Lewy przycisk: obrót | prawy: przesunięcie | kółko: przybliżenie | Alt + klik: pipeta';
  baseGeo.sphere = buildSphere();
  buildPanel();
  resize();
  apply(); // sphere is shown until the chosen model has loaded
  frontView();
  loop();
  const wanted = state.model;
  withModel(wanted, () => { apply(); });
  // warm up the head in the background, so switching to it is instant
  if (wanted !== 'head') setTimeout(() => loadModel('head').catch(() => {}), 1500);
}

window.__swiatlocien = {
  state: () => state, renderer, scene, camera, controls, computePalette, apply, loadScenes,
  shownModel, geometryKey: () => currentGeoKey, renderInfo: () => renderer.info.render.frame,
};
start();
