/**
 * 高速线 · 双层托盘输送线（上下均可输送）
 * ---------------------------------------------------------------
 * 结构依据实拍照片还原：
 *  - 上下两层输送面：不锈钢台面 + 两侧铝型材梁 + 黑色摩擦轮阵列
 *  - 每层外侧一排黑色聚氨酯摩擦轮（驱动托盘侧面），轮间不锈钢护板
 *  - 台面为整片平板，面上无凸起件（对齐实拍近距照片）
 *  - 托盘：黑色阳极氧化铝板（长槽 + 沉孔 + 螺钉阵列），四角绿色定位块
 *  - 上层托盘载物正向输送，下层托盘反向回流（同一条线上下各跑一层）
 *  - 侧挂驱动电机 + 同步带罩、气缸挡停 + 黄色到位传感器、蓝色气管
 *  - 中部抬高头部工位：两个开口腔体（铝型材框 + 内壁 + 台面 + 角部三角板）
 *  - 底部：型材立柱 + 横撑 + 斜撑 + 可调地脚
 * 坐标：X 线体方向，Y 高度，Z 深度；单位 m
 */
import * as THREE from 'three';
import { roundedBox } from '../lib/geometry.js';
import { getMaterials } from '../lib/materials.js';
import { tagPaint } from '../lib/colorway.js';

const UCYL = new THREE.CylinderGeometry(1, 1, 1, 18, 1, false);

/* ---------------- 程序化贴图 ---------------- */

function brushed(base, streak, size = 256) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const len = size * (0.024 + Math.random() * 0.1);
    ctx.strokeStyle = `rgba(${streak},${0.03 + Math.random() * 0.06})`;
    ctx.lineWidth = Math.random() < 0.5 ? 0.6 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(Math.min(size, x + len), y + (Math.random() - 0.5) * 0.8);
    ctx.stroke();
  }
  return c;
}

function toTexture(canvas, repeat) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** 铝型材：两条 T 型槽 + 中心孔观感 */
function profileTexture() {
  const c = brushed('#c9d0d8', '255,255,255');
  const ctx = c.getContext('2d');
  [0.27, 0.73].forEach((v) => {
    const y = v * 256;
    ctx.fillStyle = 'rgba(54,61,70,0.78)';
    ctx.fillRect(0, y - 5, 256, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillRect(0, y - 7, 256, 2);
    ctx.fillRect(0, y + 5, 256, 2);
    ctx.fillStyle = 'rgba(28,33,40,0.72)';
    ctx.fillRect(0, y - 2, 256, 4);
  });
  ctx.fillStyle = 'rgba(120,128,138,0.35)';
  ctx.fillRect(0, 124, 256, 8);
  return toTexture(c);
}

/** 不锈钢输送台面：拉丝 + 折边压线 + 细划痕 */
function deckTexture() {
  const c = brushed('#d6dade', '255,255,255', 512);
  const ctx = c.getContext('2d');
  ctx.strokeStyle = 'rgba(120,128,136,0.30)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 492, 492);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(13, 13, 486, 486);
  // 沿长度方向的细划伤
  for (let i = 0; i < 26; i++) {
    const y = Math.random() * 512;
    ctx.strokeStyle = `rgba(150,158,168,${0.05 + Math.random() * 0.08})`;
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(Math.random() * 120, y);
    ctx.lineTo(200 + Math.random() * 300, y + (Math.random() - 0.5) * 2);
    ctx.stroke();
  }
  return toTexture(c);
}

/** 托盘上表面：长槽 + 沉孔 + 四周螺钉阵列 */
function palletTexture() {
  const size = 512;
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, 0, size, size);

  // 阳极氧化哑光噪点
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 10;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);

  // 两条长槽
  ctx.fillStyle = '#0d0f12';
  [[0, 0.30], [1, 0.62]].forEach(([, v]) => {
    ctx.fillRect(96, v * size - 9, 190, 18);
    ctx.fillRect(300, v * size - 9, 120, 18);
  });
  // 圆孔
  for (const [x, y, r] of [[0.78, 0.22, 13], [0.62, 0.42, 9], [0.30, 0.50, 11], [0.52, 0.78, 7]]) {
    ctx.fillStyle = '#0b0d10';
    ctx.beginPath();
    ctx.arc(x * size, y * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // 四周螺钉阵列
  ctx.fillStyle = 'rgba(190,198,206,0.55)';
  for (let i = 0; i < 14; i++) {
    const v = 0.10 + (i / 13) * 0.80;
    for (const s of [0.055, 0.945]) {
      ctx.beginPath();
      ctx.arc(v * size, s * size, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return toTexture(c);
}

const TEX = {
  profile: profileTexture(),
  deck: deckTexture(),
  pallet: palletTexture()
};

/* ---------------- 材质 ---------------- */

const SHARED = getMaterials();

const MAT = {
  profile: SHARED.rail,
  alu: SHARED.alu,
  steel: SHARED.steel,
  plate: SHARED.plate,
  belt: SHARED.belt,
  led: SHARED.ledGreen,
  amber: SHARED.ledAmber,
  /* 不锈钢台面 */
  deck: new THREE.MeshStandardMaterial({
    color: 0xd2d7dc, map: TEX.deck, metalness: 0.74, roughness: 0.32, envMapIntensity: 1.25
  }),
  /* 头部腔体内壁 */
  inner: new THREE.MeshStandardMaterial({ color: 0x4a525b, metalness: 0.42, roughness: 0.62 }),
  /* 头部围板：哑光喷涂铝，避免像玻璃 */
  headPanel: new THREE.MeshStandardMaterial({ color: 0xc9ced5, metalness: 0.32, roughness: 0.52, envMapIntensity: 0.9 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x2a2f35, metalness: 0.45, roughness: 0.55 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1a1d21, metalness: 0.32, roughness: 0.68 }),
  /* 托盘：黑色阳极氧化 */
  pallet: new THREE.MeshStandardMaterial({
    color: 0xffffff, map: TEX.pallet, metalness: 0.6, roughness: 0.38, envMapIntensity: 1.05
  }),
  /* 托盘四角绿色定位块 */
  green: new THREE.MeshStandardMaterial({ color: 0x4a6b45, metalness: 0.58, roughness: 0.42 }),
  /* 摩擦轮：黑色聚氨酯 */
  rubber: new THREE.MeshStandardMaterial({ color: 0x14171b, metalness: 0.06, roughness: 0.88 }),
  /* 轮缘：同为聚氨酯但稍亮，做出浇注件的圆角感 */
  rubberDark: new THREE.MeshStandardMaterial({ color: 0x24282d, metalness: 0.10, roughness: 0.78 }),
  /* 外侧钣金护板（铁皮罩） */
  sheet: new THREE.MeshStandardMaterial({ color: 0xcfd4d9, metalness: 0.38, roughness: 0.46, envMapIntensity: 0.95 }),
  /* 侧梁顶面 PTFE 耐磨条（实拍里两条亮白条） */
  ptfe: new THREE.MeshStandardMaterial({ color: 0xe9e6dc, metalness: 0.04, roughness: 0.68 }),
  /* 轮间米白隔块 */
  ptfePad: new THREE.MeshStandardMaterial({ color: 0xcac2ae, metalness: 0.06, roughness: 0.86 }),
  /* 驱动电机外壳 */
  motor: new THREE.MeshStandardMaterial({ color: 0x8b929a, metalness: 0.56, roughness: 0.44 }),
  /* 黄色到位传感器 */
  yellow: new THREE.MeshStandardMaterial({ color: 0xd8a01e, metalness: 0.28, roughness: 0.52 }),
  /* 工件 */
  cell: SHARED.carton || new THREE.MeshStandardMaterial({ color: 0xc9b48b, metalness: 0.02, roughness: 0.88 }),
  /* 气管 */
  blue: new THREE.MeshStandardMaterial({ color: 0x2a6fd0, metalness: 0.22, roughness: 0.55 })
};

[
  ['deck', 'deck'],
  ['inner', 'inner'],
  ['dark', 'dark'],
  ['black', 'dark']
].forEach(([key, role]) => tagPaint(MAT[key], role));

/* ---------------- 基础几何助手 ---------------- */

function box(w, h, d, mat, x, y, z, ry) {
  const r = Math.min(0.004, Math.min(w, h, d) * 0.34);
  const m = new THREE.Mesh(roundedBox(w, h, d, r, 2), mat);
  m.position.set(x, y, z);
  if (ry) m.rotation.y = ry;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cylZ(r, len, mat, x, y, z) {
  const m = new THREE.Mesh(UCYL, mat);
  m.scale.set(r, len, r);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cylY(r, len, mat, x, y, z) {
  const m = new THREE.Mesh(UCYL, mat);
  m.scale.set(r, len, r);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function cylX(r, len, mat, x, y, z) {
  const m = new THREE.Mesh(UCYL, mat);
  m.scale.set(r, len, r);
  m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ---------------- 尺寸 ---------------- */

const DECK_W = 0.34;              // 中间固定板宽（托盘比它宽，两边架在摩擦轮上）
const RAIL = 0.055;               // 铝型材截面
const RAIL_Z = DECK_W / 2 + 0.012 + RAIL / 2;
const RAIL_FACE_IN = RAIL_Z - RAIL / 2;               // 侧梁内侧面
const RAIL_FACE = RAIL_Z + RAIL / 2;                  // 侧梁外侧面
const WHEEL_R = 0.029;            // 摩擦轮 φ58
const WHEEL_THICK = 0.024;        // 轮厚
const WHEEL_STEP = 0.15;          // 轮距 150mm
const WHEEL_Z = RAIL_FACE_IN - WHEEL_THICK / 2 + 0.004; // 轮心：嵌在梁内，内侧面露出约 20mm
const WHEEL_SINK = 0.026;         // 轮心低于台面量（轮顶略高出台面 4mm，俯视可见一排黑轮）
const X_TOWER = 0.65;             // 头部半宽
const SEG = 2.05;
const X_END = X_TOWER + SEG;      // 2.70
const LEN = X_END * 2;            // 5.40
const UY = 1.00;                  // 上层台面高度
const LY = 0.48;                  // 下层台面高度
const DECK_T = 0.020;
const BAY_Y = 1.32;               // 头部腔体台面
const TOWER_TOP = 1.62;           // 头部顶框
const PALLET_L = 0.58;
const PALLET_W = 0.44;

/* ---------------- 主体 ---------------- */

export function buildHighSpeed(cfg) {
  const root = new THREE.Group();
  root.name = 'highspeed-deck';

  const leds = [];
  const palletsTop = [];
  const palletsLow = [];
  const stops = [];
  let t = 0;

  // 摩擦轮 / 轮间隔块位置表
  const wheelSlots = [];
  const padSlots = [];
  let wheelMesh = null;

  /* ============ 型材框架（两侧立柱 + 横撑 + 地脚） ============ */
  const frame = new THREE.Group();
  root.add(frame);

  const postXs = [-X_END + 0.06, -1.55, -X_TOWER, 0, X_TOWER, 1.55, X_END - 0.06];

  for (const x of postXs) {
    for (const sz of [-1, 1]) {
      const z = sz * RAIL_Z;
      // 立柱：从地脚到上层台面
      frame.add(box(RAIL, UY - 0.10, RAIL, MAT.profile, x, (UY - 0.10) / 2 + 0.05, z));
      // 地脚
      frame.add(cylY(0.032, 0.045, MAT.dark, x, 0.048, z));
      frame.add(cylY(0.042, 0.012, MAT.black, x, 0.018, z));
      // 型材端盖（立柱顶部）
      frame.add(box(RAIL + 0.004, 0.010, RAIL + 0.004, MAT.black, x, UY - 0.02, z));
    }
    // 底层横撑
    frame.add(box(RAIL, RAIL, DECK_W, MAT.profile, x, LY - 0.085, 0));
  }

  // 两侧长向纵梁（下层 + 上层）
  for (const sz of [-1, 1]) {
    frame.add(box(LEN, 0.09, RAIL, MAT.profile, 0, LY - 0.065, sz * RAIL_Z));
    frame.add(box(LEN, 0.09, RAIL, MAT.profile, 0, UY - 0.065, sz * RAIL_Z));
    // 型材顶面黑色 T 槽胶条
    frame.add(box(LEN - 0.02, 0.012, 0.014, MAT.black, 0, LY - 0.014, sz * RAIL_Z));
    frame.add(box(LEN - 0.02, 0.012, 0.014, MAT.black, 0, UY - 0.014, sz * RAIL_Z));
    // 型材下翼缘装饰棱
    frame.add(box(LEN, 0.006, 0.010, MAT.alu, 0, LY - 0.112, sz * (RAIL_Z + RAIL / 2 - 0.008)));
    frame.add(box(LEN, 0.006, 0.010, MAT.alu, 0, UY - 0.112, sz * (RAIL_Z + RAIL / 2 - 0.008)));
  }

  // 斜撑（底层两段）
  for (const s of [-1, 1]) {
    const x0 = s * (X_TOWER + 0.12);
    const x1 = s * (X_END - 0.10);
    const a = new THREE.Vector3(x0, LY - 0.10, RAIL_Z);
    const b = new THREE.Vector3(x1, UY - 0.12, RAIL_Z);
    const dir = b.clone().sub(a);
    const len = dir.length();
    const mid = a.clone().addScaledVector(dir, 0.5);
    const brace = new THREE.Mesh(UCYL, MAT.profile);
    brace.scale.set(0.013, len, 0.013);
    brace.position.copy(mid);
    brace.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    brace.castShadow = true;
    frame.add(brace);
  }

  /* ============ 输送层（上下两层同构） ============ */
  function buildDeck(y, dirSign) {
    const deck = new THREE.Group();
    root.add(deck);

    // 不锈钢台面：6 段拼板，留细缝
    const panelCount = 6;
    const panelLen = (LEN - 0.03) / panelCount;
    for (let i = 0; i < panelCount; i++) {
      const cx = -LEN / 2 + 0.015 + panelLen * (i + 0.5);
      deck.add(box(panelLen - 0.006, DECK_T, DECK_W, MAT.deck, cx, y - DECK_T / 2, 0));
    }
    // 台面折边（前后两侧翻边）
    for (const sz of [-1, 1]) {
      deck.add(box(LEN, 0.016, 0.012, MAT.deck, 0, y - 0.004, sz * (DECK_W / 2 - 0.004)));
    }

    // 台面与外侧护板之间的折边压条
    for (const sz of [-1, 1]) {
      deck.add(box(LEN - 0.04, 0.006, 0.022, MAT.deck, 0, y - 0.002, sz * (DECK_W / 2 - 0.012)));
    }

    // 侧梁顶面 PTFE 白色耐磨条（实拍：托盘实际压在两条白色条上滑动）
    for (const sz of [-1, 1]) {
      deck.add(box(LEN - 0.02, 0.004, 0.024, MAT.ptfe, 0, y + 0.002, sz * (DECK_W / 2 - 0.018)));
    }

    // 侧梁内侧面：轮槽（深色槽底在轮子背后，梁内面下方一条铝压条收边）
    for (const sz of [-1, 1]) {
      deck.add(box(LEN - 0.02, 0.070, 0.006, MAT.black, 0, y - 0.030, sz * (RAIL_FACE_IN + 0.010)));
      deck.add(box(LEN - 0.02, 0.008, 0.010, MAT.alu, 0, y - 0.078, sz * (RAIL_FACE_IN - 0.004)));
    }

    // 侧梁外侧：钣金护板（「铁皮」），分三段留缝，把轮子完全封在梁里
    for (const sz of [-1, 1]) {
      const segLen = (LEN - 0.12) / 3;
      for (let i = 0; i < 3; i++) {
        const cx = -LEN / 2 + 0.06 + segLen * (i + 0.5);
        deck.add(box(segLen - 0.014, 0.098, 0.010, MAT.sheet, cx, y - 0.036, sz * (RAIL_FACE + 0.008)));
      }
      // 护板上下折边
      deck.add(box(LEN - 0.02, 0.010, 0.016, MAT.sheet, 0, y + 0.016, sz * (RAIL_FACE + 0.006)));
      deck.add(box(LEN - 0.02, 0.010, 0.016, MAT.sheet, 0, y - 0.090, sz * (RAIL_FACE + 0.006)));
    }

    // 摩擦轮位置：沿全长等距
    const n = Math.round((LEN - 0.18) / WHEEL_STEP);
    for (let i = 0; i <= n; i++) {
      const x = -((n * WHEEL_STEP) / 2) + i * WHEEL_STEP;
      for (const sz of [-1, 1]) {
        wheelSlots.push({ x, y: y - WHEEL_SINK, z: sz * WHEEL_Z });
      }
    }

    return deck;
  }

  buildDeck(UY, 1);
  buildDeck(LY, -1);

  /* ============ 摩擦轮组（实拍：侧梁外侧面一排黑色聚氨酯轮 + 轮间浅色隔块） ============ */

  // 轮体：轴沿 Z，盘面朝外，从线体侧面看就是一个个黑圆盘
  const wheelGeo = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, WHEEL_THICK, 26);
  wheelGeo.rotateX(Math.PI / 2);
  const wheels = new THREE.InstancedMesh(wheelGeo, MAT.rubber, wheelSlots.length);
  wheels.castShadow = true;
  wheels.receiveShadow = true;
  // 轮缘倒角环（让轮子有聚氨酯浇注件的厚度感）
  const rimGeo = new THREE.TorusGeometry(WHEEL_R - 0.004, 0.005, 8, 26);
  const rims = new THREE.InstancedMesh(rimGeo, MAT.rubberDark, wheelSlots.length);

  const wm = new THREE.Matrix4();
  const rm = new THREE.Matrix4();
  const one3 = new THREE.Vector3(1, 1, 1);
  const q0 = new THREE.Quaternion();
  const v3 = new THREE.Vector3();
  wheelSlots.forEach((s, i) => {
    wm.compose(v3.set(s.x, s.y, s.z), q0, one3);
    wheels.setMatrixAt(i, wm);
    // 轮缘环贴在盘面外侧（朝外那面）
    rm.compose(v3.set(s.x, s.y, s.z - Math.sign(s.z) * (WHEEL_THICK / 2 - 0.003)), q0, one3);
    rims.setMatrixAt(i, rm);
  });
  wheels.instanceMatrix.needsUpdate = true;
  rims.instanceMatrix.needsUpdate = true;
  root.add(wheels, rims);
  wheelMesh = wheels;

  // 轮心轴孔盖（φ12 深色小圆：实拍每个轮子盘面正中都有一颗内六角螺钉）
  const hubGeo = new THREE.CylinderGeometry(0.010, 0.010, 0.008, 14);
  hubGeo.rotateX(Math.PI / 2);
  const hubs = new THREE.InstancedMesh(hubGeo, MAT.black, wheelSlots.length);
  wheelSlots.forEach((s, i) => {
    wm.compose(v3.set(s.x, s.y, s.z - Math.sign(s.z) * (WHEEL_THICK / 2 - 0.004)), q0, one3);
    hubs.setMatrixAt(i, wm);
  });
  hubs.instanceMatrix.needsUpdate = true;
  root.add(hubs);

  // 轮间米白隔块
  if (padSlots.length) {
    const padGeo = new THREE.BoxGeometry(0.058, 0.038, 0.010);
    const pads = new THREE.InstancedMesh(padGeo, MAT.ptfePad, padSlots.length);
    pads.castShadow = true;
    pads.receiveShadow = true;
    padSlots.forEach((s, i) => {
      wm.compose(v3.set(s.x, s.y, s.z), q0, one3);
      pads.setMatrixAt(i, wm);
    });
    pads.instanceMatrix.needsUpdate = true;
    root.add(pads);
  }

  /* ============ 驱动电机 + 同步带罩 ============ */
  for (const [x, sz] of [[-1.62, 1], [1.62, -1]]) {
    const g = new THREE.Group();
    g.position.set(x, UY - 0.19, sz * (RAIL_Z + 0.05));
    root.add(g);
    // 铝支架
    g.add(box(0.10, 0.05, 0.09, MAT.alu, 0, 0.02, -sz * 0.02));
    // 电机本体（灰色）
    const body = cylX(0.048, 0.16, MAT.motor, 0.09, -0.005, -sz * 0.03);
    g.add(body);
    // 后端盖 + 出线
    g.add(cylX(0.040, 0.02, MAT.black, -0.005, -0.005, -sz * 0.03));
    const cableCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02, -0.01, -sz * 0.03),
      new THREE.Vector3(-0.07, -0.07, -sz * 0.05),
      new THREE.Vector3(-0.14, -0.10, -sz * 0.02)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 8, 0.006, 6, false), MAT.black));
    // 同步带罩
    g.add(box(0.075, 0.055, 0.014, MAT.alu, 0.02, -0.03, -sz * 0.062));
  }

  /* ============ 气缸挡停 + 到位传感器（上层 3 处 / 下层 2 处） ============ */
  function buildStop(x, y, sz, yellow) {
    const g = new THREE.Group();
    root.add(g);
    const z = sz * (RAIL_Z + 0.028);
    // 安装座
    g.add(box(0.075, 0.055, 0.052, MAT.alu, x, y - 0.035, z));
    // 气缸筒
    g.add(cylY(0.016, 0.075, MAT.steel, x, y + 0.005, z));
    // 挡停销（伸出到台面上方）
    const pin = cylY(0.012, 0.10, MAT.black, x, y + 0.085, z);
    g.add(pin);
    // 到位传感器（黄色 + 绿色指示灯）
    if (yellow) {
      g.add(box(0.030, 0.038, 0.030, MAT.yellow, x, y + 0.045, z + sz * 0.045));
      const led = box(0.010, 0.010, 0.006, MAT.led, x, y + 0.045, z + sz * 0.061);
      leds.push(led);
      g.add(led);
    }
    // 气管
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(x, y - 0.01, z),
      new THREE.Vector3(x, y - 0.09, z + sz * 0.03),
      new THREE.Vector3(x + 0.12, y - 0.16, z + sz * 0.02)
    ]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.0055, 6, false), MAT.blue));
    stops.push({ group: g, pin, base: pin.position.y });
    return g;
  }

  [-1.75, 0.0, 1.75].forEach((x, i) => buildStop(x, UY, -1, i !== 1));
  [-1.2, 1.2].forEach((x) => buildStop(x, LY, 1, false));

  /* ============ 侧向导轨 / 线缆桥架细节 ============ */
  for (const sz of [-1, 1]) {
    // 上层台面外侧的细导轨（托盘侧向限位条）
    root.add(box(LEN - 0.1, 0.012, 0.020, MAT.alu, 0, UY + 0.004, sz * (DECK_W / 2 + 0.012)));
    // 桥架
    root.add(box(LEN - 0.4, 0.028, 0.045, MAT.dark, 0, LY - 0.20, sz * (RAIL_Z - 0.09)));
  }

  // 铭牌（上层侧梁）
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.08), MAT.plate);
  plate.position.set(-1.0, UY - 0.065, -RAIL_Z - RAIL / 2 - 0.001);
  plate.rotation.y = Math.PI;
  root.add(plate);

  /* ============ 托盘（上下两层都有） ============ */
  function buildPallet() {
    const g = new THREE.Group();
    // 阳极氧化铝板
    const plateMesh = box(PALLET_L, 0.018, PALLET_W, MAT.pallet, 0, 0.009, 0);
    g.add(plateMesh);
    // 四角绿色定位块
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        g.add(box(0.045, 0.020, 0.032, MAT.green, sx * (PALLET_L / 2 - 0.032), 0.010, sz * (PALLET_W / 2 - 0.026)));
      }
    }
    // 侧向定位销（金属）
    for (const sz of [-1, 1]) {
      g.add(cylY(0.009, 0.026, MAT.steel, -PALLET_L / 2 + 0.075, 0.022, sz * (PALLET_W / 2 - 0.018)));
    }
    return g;
  }

  const topXs = [-2.05, -0.95, 0.15, 1.25, 2.25];
  topXs.forEach((x, i) => {
    const p = buildPallet();
    p.position.set(x, UY, 0);
    root.add(p);
    palletsTop.push({ group: p, start: x, speed: 1, offset: i * 0.62 });
  });

  const lowXs = [-1.9, -0.55, 0.8, 2.1];
  lowXs.forEach((x, i) => {
    const p = buildPallet();
    p.position.set(x, LY, 0);
    root.add(p);
    palletsLow.push({ group: p, start: x, speed: -1, offset: i * 0.7 });
  });

  /* ============ 工件：放在上层托盘上 ============ */
  const items = [];
  [0, 1, 3].forEach((pi, k) => {
    const pallet = palletsTop[pi].group;
    const item = new THREE.Group();
    const w = 0.30;
    const h = 0.16 + k * 0.02;
    const d = 0.26;
    item.add(box(w, h, d, MAT.cell, 0, h / 2 + 0.018, 0));
    // 封箱胶带
    item.add(box(w * 0.16, 0.002, d + 0.002, MAT.dark, 0, h + 0.019, 0));
    item.position.set(0, 0, 0);
    pallet.add(item);
    items.push(item);
  });

  /* ============ 动画 ============ */
  const qz = new THREE.Quaternion();
  const zAxis = new THREE.Vector3(0, 0, 1);
  let wheelAngle = 0;

  function update(dt) {
    t += dt;
    const spd = Math.max(0.03, cfg.speed);
    const flow = cfg.cell !== false;
    const air = cfg.air !== false;
    const span = X_END - 0.12;

    // 摩擦轮自转：ω = v / r（未加装摩擦轮组时跳过）
    if (wheelMesh) {
      wheelAngle -= (spd / WHEEL_R) * dt;
      qz.setFromAxisAngle(zAxis, wheelAngle);
      const m4 = new THREE.Matrix4();
      const v3 = new THREE.Vector3();
      const one = new THREE.Vector3(1, 1, 1);
      for (let i = 0; i < wheelSlots.length; i++) {
        const s = wheelSlots[i];
        v3.set(s.x, s.y, s.z);
        m4.compose(v3, qz, one);
        wheelMesh.setMatrixAt(i, m4);
      }
      wheelMesh.instanceMatrix.needsUpdate = true;
    }

    // 上层托盘正向、下层托盘反向循环
    for (const p of palletsTop) {
      p.group.visible = flow;
      if (!flow) continue;
      p.group.position.x += spd * dt;
      if (p.group.position.x > span) p.group.position.x = -span;
    }
    for (const p of palletsLow) {
      p.group.visible = flow;
      if (!flow) continue;
      p.group.position.x -= spd * dt;
      if (p.group.position.x < -span) p.group.position.x = span;
    }

    // 气缸挡停往复
    stops.forEach((s, i) => {
      const k = Math.sin(t * 1.4 + i * 1.1);
      s.pin.position.y = s.base + (air ? Math.max(0, k) * 0.05 : 0.05);
    });

    // 指示灯
    const blink = 0.35 + 0.65 * (Math.sin(t * 5.2) * 0.5 + 0.5);
    leds.forEach((l) => { l.visible = flow || blink > 0.4; });
    MAT.led.emissiveIntensity = flow ? 0.6 + blink * 1.4 : 0.05;
    MAT.amber.emissiveIntensity = cfg.lamp === false ? 0.12 : 1.5;
  }

  return {
    group: root,
    update,
    fit: {
      span: LEN * 1.02,
      ty: 0.92,
      hx: X_END + 0.35,
      hy: 0.92,
      hz: WHEEL_Z + 0.30
    }
  };
}
