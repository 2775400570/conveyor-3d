import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { buildHighSpeed } from './products/highspeed.js';
import { buildConveyor } from './products/conveyor.js';
import { buildHeadStation } from './products/headstation.js';
import { buildLine } from './products/line.js';
import { createEnvironmentController, defaultEnvironment, hasEnvironment, defaultLighting, hasLighting, lightingList } from './environments.js';
import { createPostFX } from './postfx.js';
import { setAnisotropy } from './lib/textures.js';
import { getMaterials } from './lib/materials.js';
import { applyColorway, hasColorway, defaultColorway, colorwayList } from './lib/colorway.js';

/* ------------------------------------------------------------------
 * NE Conveyor · 产品三维实时预览
 *  - 多产品切换：辊轮线 / 皮带线 / 顶置链线 / 高速线头部工位
 *  - 参数化程序建模，无外部模型依赖
 *  - 电影级后处理：SSAO + HDR Bloom + ACES + 调色
 * ------------------------------------------------------------------ */

const stage = document.getElementById('stage');

/* 可用 ?size=1440x810 固定画幅，便于嵌入固定比例的页面或截图 */
const sizeParam = /^(\d{2,5})x(\d{2,5})$/.exec(new URLSearchParams(location.search).get('size') || '');
function viewportSize() {
  if (sizeParam) return { w: Number(sizeParam[1]), h: Number(sizeParam[2]) };
  return { w: window.innerWidth, h: window.innerHeight };
}
let vp = viewportSize();

const cfg = {
  product: 'roller',
  length: 6.0,
  width: 0.6,
  height: 0.75,
  speed: 0.6,
  load: 150,
  pitch: 0.1,
  spacing: 1.5,
  guide: true,
  sensor: true,
  motor: true,
  air: true,
  cell: true,
  lamp: true
};

const PRODUCTS = [
  { id: 'roller', name: '辊轮输送线', meta: 'GSQ · 通用 / 重载' },
  { id: 'belt', name: '包胶皮带线', meta: 'BS2 · 中高速' },
  { id: 'chain', name: '顶置链输送线', meta: 'PS2 · 托盘线' },
  { id: 'line', name: '整线 · 含头部工位', meta: 'NE-LINE · 输送 + 头部' },
  { id: 'headstation', name: '头部工位（实拍款）', meta: 'NE-HS2 · 三层同步带' },
  { id: 'highspeed', name: '头部工位（型材款）', meta: 'NE-HS · 双层同步带' }
];

/* 仅工位类产品（不带输送线参数） */
const STATION_PRODUCTS = new Set(['highspeed', 'headstation']);
const isConveyor = () => !STATION_PRODUCTS.has(cfg.product);

function buildProduct() {
  switch (cfg.product) {
    case 'highspeed': return buildHighSpeed(cfg);
    case 'headstation': return buildHeadStation(cfg);
    case 'line': return buildLine(cfg);
    default: return buildConveyor(cfg);
  }
}

/* ---------------- 渲染器 / 场景 / 相机 ---------------- */

const renderer = new THREE.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
  stencil: false
});
setAnisotropy(renderer.capabilities.getMaxAnisotropy());

const MAX_PIXEL_RATIO = 1.5;
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
renderer.setSize(vp.w, vp.h);
if (sizeParam) {
  renderer.domElement.style.width = vp.w + 'px';
  renderer.domElement.style.height = vp.h + 'px';
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.78;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
stage.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0f13);
scene.fog = new THREE.Fog(0x0d1216, 18, 72);

// 长焦视角更接近产品摄影，透视形变小
const camera = new THREE.PerspectiveCamera(32, vp.w / vp.h, 0.1, 200);
camera.position.set(4.8, 3.0, 5.2);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.55, 0);
controls.enableDamping = true;
controls.dampingFactor = 0.08;
controls.minDistance = 1.2;
controls.maxDistance = 30;
controls.maxPolarAngle = Math.PI * 0.497;
controls.zoomSpeed = 0.8;
controls.panSpeed = 0.9;

let userMoved = false;
controls.addEventListener('start', () => { userMoved = true; });

/* ---------------- 灯光 ---------------- */

const ambient = new THREE.HemisphereLight(0x93aecb, 0x232528, 0.4);
scene.add(ambient);

// 主光：顶部聚光，在地面形成光池，产品从背景中托出
const spot = new THREE.SpotLight(0xfff4e2, 165, 44, 0.64, 0.9, 1.55);
spot.position.set(-1.2, 8.6, 2.4);
spot.target.position.set(0, 0, 0);
spot.castShadow = true;
spot.shadow.mapSize.set(2048, 2048);
spot.shadow.camera.near = 1.5;
spot.shadow.camera.far = 34;
spot.shadow.bias = -0.0004;
spot.shadow.normalBias = 0.02;
spot.shadow.radius = 2;
scene.add(spot);
scene.add(spot.target);

const key = new THREE.DirectionalLight(0xfff2dd, 1.6);
key.position.set(-8, 9, 4.5);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
key.shadow.camera.near = 0.5;
key.shadow.camera.far = 40;
key.shadow.camera.left = -9;
key.shadow.camera.right = 9;
key.shadow.camera.top = 9;
key.shadow.camera.bottom = -9;
key.shadow.bias = -0.0005;
key.shadow.normalBias = 0.03;
key.shadow.radius = 3;
scene.add(key);
scene.add(key.target);

const rim = new THREE.DirectionalLight(0x6ea3e0, 2.0);
rim.position.set(6.5, 5.5, -8);
scene.add(rim);

const fill = new THREE.DirectionalLight(0xbcd2ec, 0.34);
fill.position.set(2, 3.5, 9);
scene.add(fill);

// 机架内部补光，避免腔体与梁下死黑
const inner = new THREE.PointLight(0xdfe9f7, 2.0, 7, 2.2);
inner.position.set(0.6, 1.35, 1.6);
scene.add(inner);

const renderEnvironment = createEnvironmentController(scene, renderer, { ambient, key, spot, rim, fill, inner });
let environmentId = defaultEnvironment;
let lightingId = defaultLighting;   // 光照模式：日间 / 黄昏 / 夜间 / 阴天
let colorwayId = defaultColorway;   // 设备配色：银灰 / 不锈钢 / 哑光黑 / 工业蓝 / 警示红

/* ---------------- 后处理 ---------------- */

const postFX = createPostFX(renderer, scene, camera, {
  pixelRatio: Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO)
});

/* ---------------- 当前产品实例 ---------------- */

let active = null;

function disposeActive() {
  if (!active) return;
  active.group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    const materials = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of materials) {
      if (mat && mat.__owned) {
        mat.dispose();
      }
    }
  });
  scene.remove(active.group);
  active = null;
}

function buildActive() {
  disposeActive();
  const inst = buildProduct();
  active = inst;
  scene.add(inst.group);

  // 新模型重新挂上当前配色（材质是按角色比例缩放，不重建几何体）
  applyColorway(inst.group, colorwayId);

  // 阴影相机跟随模型尺度，保证阴影分辨率
  const span = inst.fit.span;
  const reach = Math.max(6, span * 0.85);
  key.shadow.camera.left = -reach;
  key.shadow.camera.right = reach;
  key.shadow.camera.top = reach * 0.7;
  key.shadow.camera.bottom = -reach * 0.7;
  key.shadow.camera.updateProjectionMatrix();
  key.target.position.set(0, 0.6, 0);

  if (!userMoved) {
    const v = expandView(viewList()[viewIdx]);
    camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
    controls.target.set(v.target[0], v.target[1], v.target[2]);
  }
  updateReadout();
}

/* ---------------- 视角 ---------------- */

function fitInfo() {
  if (active && active.fit) return active.fit;
  return isConveyor()
    ? { span: Math.max(3.6, cfg.length * 1.02), ty: cfg.height * 0.62, hx: cfg.length / 2 + 0.5, hy: 0.62, hz: cfg.width / 2 + 0.32 }
    : { span: 3.9, ty: 0.9, hx: 2.8, hy: 0.92, hz: 0.72 };
}

function viewList() {
  const f = fitInfo();
  const s = f.span;
  const t = f.ty;
  return [
    { name: 'ISO', pos: [0.5, 0.14, 0.86], target: [0, t * 1.16, 0], zoom: 0.9 },
    { name: 'SIDE', pos: [0.02, 0.12, 1.0], target: [0, t * 1.1, 0], zoom: 0.96 },
    { name: 'TOP', pos: [0.02, 1.0, 0.24], target: [0, t * 0.62, 0], zoom: 0.92 },
    { name: 'FRONT', pos: [1.0, 0.12, 0.02], target: [0, t * 1.1, 0], zoom: 0.96 },
    { name: 'DETAIL', pos: [0.56, 0.16, 0.82], target: [0.02 * s, t * 0.96, 0], zoom: 0.55 }
  ];
}

let viewIdx = 0;
let tween = null;

function expandView(v) {
  const f = fitInfo();
  const t = new THREE.Vector3(v.target[0], v.target[1], v.target[2]);
  const dir = new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2]).normalize();
  const forward = dir.clone().negate();
  const worldUp = new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(forward, worldUp).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();

  const tanV = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
  const tanH = tanV * Math.max(0.3, camera.aspect);

  // 把包围盒 8 个角投影到相机基座，解析求出刚好框住的最小距离
  let need = 0;
  const corner = new THREE.Vector3();
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      for (const sz of [-1, 1]) {
        corner.set(f.hx * sx, f.hy * sy, f.hz * sz);
        const along = corner.dot(dir);
        need = Math.max(
          need,
          Math.abs(corner.dot(right)) / tanH + along,
          Math.abs(corner.dot(up)) / tanV + along
        );
      }
    }
  }

  const dist = Math.max(1.4, need) * 1.07 * (v.zoom ?? 1);
  const p = t.clone().addScaledVector(dir, dist);
  return { name: v.name, pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
}

function goView(i, instant) {
  const list = viewList();
  viewIdx = ((i % list.length) + list.length) % list.length;
  const v = expandView(list[viewIdx]);
  if (instant) {
    camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
    controls.target.set(v.target[0], v.target[1], v.target[2]);
    tween = null;
  } else {
    tween = {
      t: 0,
      fromPos: camera.position.clone(),
      toPos: new THREE.Vector3(v.pos[0], v.pos[1], v.pos[2]),
      fromTgt: controls.target.clone(),
      toTgt: new THREE.Vector3(v.target[0], v.target[1], v.target[2])
    };
  }
  const btn = document.getElementById('b-cam');
  if (btn) btn.textContent = '视角 · ' + v.name;
}

function stepTween(dt) {
  if (!tween) return;
  tween.t = Math.min(1, tween.t + dt / 0.95);
  const k = tween.t < 0.5
    ? 4 * tween.t * tween.t * tween.t
    : 1 - Math.pow(-2 * tween.t + 2, 3) / 2;
  camera.position.lerpVectors(tween.fromPos, tween.toPos, k);
  controls.target.lerpVectors(tween.fromTgt, tween.toTgt, k);
  if (tween.t >= 1) tween = null;
}

/* ---------------- 画面偏移（移动端底部面板） ---------------- */

function applyViewOffset() {
  const w = vp.w;
  const h = vp.h;
  if (!sizeParam && w <= 860) {
    camera.setViewOffset(w, h, 0, Math.round(h * 0.12), w, h);
  } else {
    camera.clearViewOffset();
  }
  camera.updateProjectionMatrix();
  const uniforms = postFX.ao.ssaoMaterial.uniforms;
  uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
  uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
}

/* ---------------- 动画循环 ---------------- */

const clock = new THREE.Clock();
let playing = true;
let fpsAcc = 0;
let fpsFrames = 0;
let fpsTimer = 0;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  stepTween(dt);

  if (playing && active) active.update(dt);

  controls.update();

  if (renderer.xr.isPresenting) {
    renderer.render(scene, camera);
  } else {
    postFX.render(dt);
  }

  fpsAcc += dt;
  fpsFrames += 1;
  fpsTimer += dt;
  if (fpsTimer > 0.5) {
    const fpsEl = document.getElementById('r-fps');
    if (fpsEl) fpsEl.textContent = Math.round(fpsFrames / fpsAcc);
    fpsAcc = 0;
    fpsFrames = 0;
    fpsTimer = 0;
  }
}

postFX.setSize(vp.w, vp.h);
renderer.setAnimationLoop(frame);

/* ---------------- UI ---------------- */

const el = (id) => document.getElementById(id);
const sceneSelect = el('p-environment');

function selectEnvironment(id) {
  if (!hasEnvironment(id)) return false;
  if (!renderEnvironment(id, lightingId)) return false;
  environmentId = id;
  if (sceneSelect) sceneSelect.value = id;
  return true;
}

if (sceneSelect) sceneSelect.addEventListener('change', () => selectEnvironment(sceneSelect.value));

/* ---------------- 光照模式（Time of Day） ---------------- */

function syncLightChips() {
  document.querySelectorAll('#light-chips .chip').forEach((b) => {
    b.classList.toggle('on', b.dataset.light === lightingId);
  });
}

function selectLighting(id) {
  if (!hasLighting(id)) return false;
  lightingId = id;
  renderEnvironment(environmentId, id);   // 只改灯光与曝光，不动几何体
  syncLightChips();
  return true;
}

document.querySelectorAll('#light-chips .chip').forEach((btn) => {
  btn.addEventListener('click', () => selectLighting(btn.dataset.light));
});

/* ---------------- 设备配色（Colorway） ---------------- */

function syncColorChips() {
  document.querySelectorAll('#color-chips .chip').forEach((b) => {
    b.classList.toggle('on', b.dataset.color === colorwayId);
  });
}

function selectColorway(id) {
  if (!hasColorway(id)) return false;
  colorwayId = id;
  if (active) applyColorway(active.group, id);   // 只改材质 color，瞬时生效
  syncColorChips();
  return true;
}

document.querySelectorAll('#color-chips .chip').forEach((btn) => {
  btn.addEventListener('click', () => selectColorway(btn.dataset.color));
});

function updateReadout() {
  el('r-speed').innerHTML = cfg.speed.toFixed(2) + '<small>m/s</small>';
  if (isConveyor()) {
    const rate = Math.round((cfg.speed / cfg.spacing) * 60);
    el('r-rate').innerHTML = rate + '<small>件/min</small>';
    el('r-station').innerHTML = Math.max(2, Math.floor(cfg.length / cfg.spacing)) + '<small>工位</small>';
  } else {
    el('r-rate').innerHTML = '3<small>层同步带</small>';
    el('r-station').innerHTML = '2<small>工位</small>';
  }
  const p = PRODUCTS.find((x) => x.id === cfg.product);
  if (p) {
    const nameNode = document.getElementById('hud-product');
    if (nameNode) nameNode.textContent = p.name + ' · ' + p.meta.split(' · ')[0];
    const titleNode = document.getElementById('brand-title');
    if (titleNode) titleNode.textContent = p.name + ' · 三维预览';
  }
}

let pending = false;
function scheduleRebuild() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => {
    pending = false;
    buildActive();
  });
}

function syncProductUI() {
  document.querySelectorAll('#prod-grid .pcard').forEach((b) => {
    b.classList.toggle('on', b.dataset.prod === cfg.product);
  });
  const conv = isConveyor();
  document.querySelectorAll('.f-conv').forEach((f) => { f.hidden = !conv; });
  document.querySelectorAll('.f-hs').forEach((f) => { f.hidden = conv; });
  el('grp-conv').hidden = !conv;
  el('grp-hs').hidden = conv;
}

function selectProduct(id) {
  cfg.product = id;
  syncProductUI();
  scheduleRebuild();
}

document.querySelectorAll('#prod-grid .pcard').forEach((btn) => {
  btn.addEventListener('click', () => selectProduct(btn.dataset.prod));
});

el('p-length').addEventListener('input', (e) => {
  cfg.length = parseFloat(e.target.value);
  el('o-length').textContent = cfg.length.toFixed(1) + ' m';
  updateReadout();
  scheduleRebuild();
});
el('p-width').addEventListener('input', (e) => {
  cfg.width = parseFloat(e.target.value) / 1000;
  el('o-width').textContent = Math.round(cfg.width * 1000) + ' mm';
  scheduleRebuild();
});
el('p-speed').addEventListener('input', (e) => {
  cfg.speed = parseFloat(e.target.value);
  el('o-speed').textContent = cfg.speed.toFixed(2) + ' m/s';
  updateReadout();
});
el('p-load').addEventListener('input', (e) => {
  cfg.load = parseInt(e.target.value, 10);
  el('o-load').textContent = cfg.load + ' kg';
});

[
  ['t-guide', 'guide'],
  ['t-sensor', 'sensor'],
  ['t-motor', 'motor'],
  ['t-air', 'air'],
  ['t-cell', 'cell'],
  ['t-lamp', 'lamp']
].forEach(([id, k]) => {
  const node = el(id);
  if (!node) return;
  node.addEventListener('click', () => {
    cfg[k] = !cfg[k];
    node.classList.toggle('on', cfg[k]);
    if (k === 'guide' || k === 'sensor' || k === 'motor') scheduleRebuild();
  });
});

el('b-play').addEventListener('click', () => {
  playing = !playing;
  el('b-play').textContent = playing ? '暂停' : '播放';
});
el('b-cam').addEventListener('click', () => goView(viewIdx + 1));

const panel = el('panel');
el('p-fold').addEventListener('click', (e) => {
  e.stopPropagation();
  panel.classList.toggle('folded');
  const folded = panel.classList.contains('folded');
  el('p-fold').textContent = folded ? '+' : '−';
  el('p-fold').title = folded ? '展开' : '折叠';
});
el('p-min').addEventListener('click', (e) => {
  e.stopPropagation();
  panel.classList.add('min');
  el('fab').classList.add('show');
});
el('fab').addEventListener('click', () => {
  panel.classList.remove('min');
  el('fab').classList.remove('show');
});
el('panel-head').addEventListener('dblclick', () => {
  panel.classList.remove('min');
  el('fab').classList.remove('show');
});

/* ---------------- 高清截图 ---------------- */

function captureFrame(scale = 2) {
  const prevRatio = renderer.getPixelRatio();
  const w = vp.w;
  const h = vp.h;
  const ratio = Math.min(4, prevRatio * scale);

  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  postFX.setPixelRatio(ratio);
  applyViewOffset();
  postFX.render(0);

  const url = renderer.domElement.toDataURL('image/png');

  renderer.setPixelRatio(prevRatio);
  renderer.setSize(w, h, false);
  postFX.setPixelRatio(prevRatio);
  applyViewOffset();
  postFX.render(0);

  return url;
}

el('b-shot').addEventListener('click', () => {
  const btn = el('b-shot');
  const label = btn.textContent;
  btn.textContent = '正在导出 2× 超清…';
  setTimeout(() => {
    try {
      const a = document.createElement('a');
      a.href = captureFrame(2);
      a.download = 'ne-' + cfg.product + '-' + Date.now() + '.png';
      a.click();
    } finally {
      btn.textContent = label;
    }
  }, 30);
});

/* ---------------- 录制 ---------------- */

let recorder = null;
el('b-rec').addEventListener('click', () => {
  const btn = el('b-rec');
  if (recorder && recorder.state === 'recording') {
    recorder.stop();
    return;
  }
  const stream = renderer.domElement.captureStream(30);
  const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mime = types.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  const chunks = [];
  recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 12_000_000 } : undefined);
  recorder.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  recorder.onstop = () => {
    btn.textContent = '录制视频';
    btn.classList.remove('primary');
    const blob = new Blob(chunks, { type: 'video/webm' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'ne-' + cfg.product + '-' + Date.now() + '.webm';
    a.click();
  };
  recorder.start();
  btn.textContent = '停止 · 录制中';
  btn.classList.add('primary');
  setTimeout(() => {
    if (recorder && recorder.state === 'recording') recorder.stop();
  }, 10000);
});

/* ---------------- WebXR ---------------- */

el('b-xr').addEventListener('click', async () => {
  const btn = el('b-xr');
  if (!navigator.xr) { btn.textContent = '不支持 WebXR'; return; }
  try {
    const ok = await navigator.xr.isSessionSupported('immersive-vr');
    if (!ok) { btn.textContent = '无 VR 设备'; return; }
    const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor'] });
    controls.enabled = false;
    await renderer.xr.setSession(session);
    session.addEventListener('end', () => {
      controls.enabled = true;
      btn.textContent = '进入 VR';
    });
    btn.textContent = 'VR 运行中';
  } catch (err) {
    btn.textContent = 'VR 启动失败';
  }
});

/* ---------------- 深链参数 ---------------- */

function applyQuery() {
  const q = new URLSearchParams(location.search);
  const num = (k, min, max) => {
    if (!q.has(k)) return null;
    const v = parseFloat(q.get(k));
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null;
  };
  if (PRODUCTS.some((p) => p.id === q.get('p'))) cfg.product = q.get('p');
  const L = num('length', 3, 12);
  const W = num('width', 400, 1000);
  const S = num('speed', 0.1, 1.4);
  const D = num('load', 60, 3000);
  if (L !== null) cfg.length = L;
  if (W !== null) cfg.width = W / 1000;
  if (S !== null) cfg.speed = S;
  if (D !== null) cfg.load = D;
  ['guide', 'sensor', 'motor', 'air', 'cell', 'lamp', 'mounts'].forEach((k) => {
    if (q.has(k)) cfg[k] = q.get(k) !== '0' && q.get(k) !== 'false';
  });
  if (q.get('play') === '0') playing = false;
  // ui=0：隐藏 HUD 面板，便于导出纯产品画面（对照实拍 / 截图）
  if (q.get('ui') === '0') {
    document.querySelectorAll('.hud').forEach((n) => { n.style.display = 'none'; });
  }
  if (hasLighting(q.get('light'))) lightingId = q.get('light');
  if (hasColorway(q.get('color'))) colorwayId = q.get('color');
  const view = (q.get('view') || '').toUpperCase();
  const vi = viewList().findIndex((v) => v.name === view);
  if (vi >= 0) viewIdx = vi;
}

function syncUI() {
  el('p-length').value = cfg.length;
  el('o-length').textContent = cfg.length.toFixed(1) + ' m';
  el('p-width').value = Math.round(cfg.width * 1000);
  el('o-width').textContent = Math.round(cfg.width * 1000) + ' mm';
  el('p-speed').value = cfg.speed;
  el('o-speed').textContent = cfg.speed.toFixed(2) + ' m/s';
  el('p-load').value = cfg.load;
  el('o-load').textContent = cfg.load + ' kg';
  const map = { guide: 't-guide', sensor: 't-sensor', motor: 't-motor', air: 't-air', cell: 't-cell', lamp: 't-lamp' };
  Object.keys(map).forEach((k) => {
    const node = el(map[k]);
    if (node) node.classList.toggle('on', !!cfg[k]);
  });
  syncProductUI();
  syncLightChips();
  syncColorChips();
  if (sceneSelect) sceneSelect.value = environmentId;
  updateReadout();
}

/* ---------------- 启动 ---------------- */

getMaterials();
applyQuery();
const requestedScene = new URLSearchParams(location.search).get('scene');
selectEnvironment(hasEnvironment(requestedScene) ? requestedScene : defaultEnvironment);
syncUI();
buildActive();
if (!playing) el('b-play').textContent = '播放';
goView(viewIdx, true);

window.addEventListener('resize', () => {
  vp = viewportSize();
  camera.aspect = vp.w / vp.h;
  camera.updateProjectionMatrix();
  renderer.setSize(vp.w, vp.h);
  if (sizeParam) {
    renderer.domElement.style.width = vp.w + 'px';
    renderer.domElement.style.height = vp.h + 'px';
  }
  postFX.setSize(vp.w, vp.h);
  applyViewOffset();
  if (!userMoved) goView(viewIdx, true);
});

applyViewOffset();
setTimeout(() => document.getElementById('loader').classList.add('hide'), 260);

/* ---------------- 对外 API ---------------- */

/* 近景核对钩子：仅 ?dbg=1 时挂载，正常访问不暴露 */
if (new URLSearchParams(location.search).has('dbg')) {
  window.__dbgCam = (pos, target, fov) => {
    tween = null;
    userMoved = true;
    if (fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
    camera.position.set(pos[0], pos[1], pos[2]);
    controls.target.set(target[0], target[1], target[2]);
    controls.update();
    return { pos: camera.position.toArray(), target: controls.target.toArray(), fov: camera.fov };
  };
  window.__dbgRect = (min, max) => {
    const v = new THREE.Vector3();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? max[0] : min[0], i & 2 ? max[1] : min[1], i & 4 ? max[2] : min[2]).project(camera);
      const sx = (v.x * 0.5 + 0.5) * vp.w;
      const sy = (-v.y * 0.5 + 0.5) * vp.h;
      x0 = Math.min(x0, sx); x1 = Math.max(x1, sx);
      y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  };
}

window.conveyorAPI = {
  get config() { return { ...cfg }; },
  products: PRODUCTS.map((p) => p.id),
  get scene() { return environmentId; },
  setScene: selectEnvironment,

  /* 光照模式 */
  get lighting() { return lightingId; },
  lightings: lightingList(),
  setLighting: selectLighting,

  /* 设备配色 */
  get colorway() { return colorwayId; },
  colorways: colorwayList(),
  setColorway: selectColorway,

  set(patch) {
    Object.assign(cfg, patch);
    syncUI();
    buildActive();
    return { ...cfg };
  },
  product(id) {
    if (!PRODUCTS.some((p) => p.id === id)) return false;
    selectProduct(id);
    return true;
  },
  play() { playing = true; el('b-play').textContent = '暂停'; },
  pause() { playing = false; el('b-play').textContent = '播放'; },
  camera(name) {
    const i = viewList().findIndex((v) => v.name === String(name).toUpperCase());
    if (i < 0) return false;
    goView(i);
    return true;
  },
  snapshot(scale = 2) {
    return captureFrame(scale);
  },
  setQuality(level) {
    const ratio = level === 'high' ? 2 : level === 'low' ? 1 : 1.5;
    renderer.setPixelRatio(ratio);
    postFX.setPixelRatio(ratio);
    return ratio;
  }
};
