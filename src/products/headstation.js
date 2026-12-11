/**
 * 高速线 · 头部工位（实拍正视图 1:1 还原）
 * ---------------------------------------------------------------
 * 结构自上而下（与实拍一致）：
 *  A. 顶部机械区：左右立式同步带驱动、左上横向大气缸、中央黑色夹爪总成、
 *     左中 HMI 触摸屏 + 四色按钮、左上角急停盒、顶部三色灯柱
 *  B. 中层：宽黑色平皮带 + 左右立式铝导轨（外侧齿形带）
 *  C. 下层：多根横向辊轴 + 左右黑色伺服电机（银色端盖）+ 红色阳极氧化竖轴
 *     + 蓝色气管
 *  D. 柜体：双开门 + 内凹镀铬拉手 + 四角螺钉
 *  E. 四角可调地脚：黑色防撞靴 + 镀铬螺杆 + 橙色调节环 + 黑色橡胶盘
 *  F. 左右两侧通高黑色线缆护套
 * 坐标：X 线体方向，Y 高度，Z 深度；单位 m
 */
import * as THREE from 'three';
import { roundedBox, cylinder, boltGeometry, Batch } from '../lib/geometry.js';
import { getMaterials } from '../lib/materials.js';
import { tagPaint } from '../lib/colorway.js';

/* ---------------- 主尺寸 ---------------- */
export const HS = {
  W: 1.58,
  D: 0.90,
  TUBE: 0.05,
  Y0: 0.22,   // 柜体底
  Y1: 0.72,   // 柜体顶 / 下段底
  Y2: 1.20,   // 中段底
  Y3: 1.60,   // 顶段底
  Y4: 2.20,   // 顶框
  BELT: [0.75, 1.26, 1.98]  // 一层带面 / 二层辊面 / 顶段基准
};

const { W, D, TUBE, Y0, Y1, Y2, Y3, Y4, BELT } = HS;
const HW = W / 2;
const HD = D / 2;
const HX = HW - TUBE / 2;
const HZ = HD - TUBE / 2;

/* ---------------- 贴图 ---------------- */

function screenTexture() {
  const c = document.createElement('canvas');
  c.width = 200;
  c.height = 130;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eef2f5';
  ctx.fillRect(0, 0, 200, 130);
  ctx.fillStyle = '#2f6f9e';
  ctx.fillRect(0, 0, 200, 18);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 11px monospace';
  ctx.fillText('NE-HS2  HEAD STATION', 6, 13);
  ['DECK 1', 'DECK 2', 'DECK 3'].forEach((s, i) => {
    const y = 34 + i * 28;
    ctx.fillStyle = '#e2e8ee';
    ctx.fillRect(6, y - 11, 188, 22);
    ctx.fillStyle = '#33474f';
    ctx.font = '10px monospace';
    ctx.fillText(s + '   RUN   0.60 m/s', 10, y + 4);
    ctx.fillStyle = '#2fae63';
    ctx.fillRect(164, y - 5, 24, 10);
  });
  ctx.fillStyle = '#c8ced4';
  ctx.fillRect(6, 118, 60, 8);
  ctx.fillStyle = '#2fae63';
  ctx.fillRect(72, 118, 40, 8);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function nameplateTexture() {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 110;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#eceee9';
  ctx.fillRect(0, 0, 320, 110);
  ctx.fillStyle = '#c22b2e';
  ctx.fillRect(0, 0, 12, 110);
  ctx.fillStyle = '#20242a';
  ctx.font = 'bold 34px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText('NE-HS2', 28, 46);
  ctx.fillStyle = '#5b6570';
  ctx.font = '17px "Segoe UI", "Microsoft YaHei", sans-serif';
  ctx.fillText('HEAD STATION · 3-DECK', 28, 74);
  ctx.fillText('S/N 2026-1117', 28, 96);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function emergencyLabelTexture() {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#f4f2eb';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#6c7175';
  ctx.lineWidth = 5;
  ctx.strokeRect(3, 3, c.width - 6, c.height - 6);
  ctx.fillStyle = '#25292c';
  ctx.font = 'bold 58px "Microsoft YaHei", "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('急停', c.width / 2, c.height / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/* ---------------- 材质 ---------------- */

const BASE = getMaterials();

const MAT = {
  /* 实拍为暖灰米色喷涂钣金，降低纯白感与高光 */
  paint: new THREE.MeshStandardMaterial({
    color: 0xd8d4c9, roughness: 0.68, metalness: 0.08, envMapIntensity: 0.62
  }),
  /* 门板沿用同一暖灰色，避免渲染中亮成白色 */
  panel: new THREE.MeshStandardMaterial({
    color: 0xdedacf, roughness: 0.64, metalness: 0.06, envMapIntensity: 0.58
  }),
  /* 柜体内部 / 阴影面 */
  paintIn: new THREE.MeshStandardMaterial({
    color: 0xc9c6ba, roughness: 0.62, metalness: 0.12, envMapIntensity: 0.7
  }),
  alu: BASE.alu,
  steel: BASE.steel,
  chrome: BASE.chrome,
  dark: BASE.frameDark,
  black: BASE.blackPlastic,
  red: BASE.accent,
  inner: BASE.inner,
  lens: BASE.lens,
  amber: BASE.ledAmber,
  green: BASE.ledGreen,
  redLed: BASE.ledRed,
  screen: new THREE.MeshStandardMaterial({
    color: 0x0a1218, emissive: 0xbfe4ff, emissiveIntensity: 0.6,
    map: screenTexture(), roughness: 0.16, metalness: 0.08
  }),
  plate: new THREE.MeshStandardMaterial({
    map: nameplateTexture(), metalness: 0.2, roughness: 0.42
  }),
  blue: new THREE.MeshStandardMaterial({ color: 0x1e5fae, metalness: 0.3, roughness: 0.5 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xff8800, metalness: 0.2, roughness: 0.4 })
};

/* 同步带（独立贴图，便于单独滚动） */
MAT.belt = BASE.belt.clone();
if (BASE.belt.map) {
  MAT.belt.map = BASE.belt.map.clone();
  MAT.belt.map.repeat.set(6, 1);
  MAT.belt.map.needsUpdate = true;
  MAT.belt.__owned = true;
}

tagPaint(MAT.paint, 'body');
tagPaint(MAT.panel, 'body');
tagPaint(MAT.paintIn, 'body');
tagPaint(MAT.dark, 'dark');
tagPaint(MAT.black, 'dark');
tagPaint(MAT.inner, 'inner');
tagPaint(MAT.alu, 'rail');

/* ---------------- 构件助手 ---------------- */

function part(w, h, d, mat, x, y, z) {
  const r = Math.min(0.0045, Math.min(w, h, d) * 0.34);
  const m = new THREE.Mesh(roundedBox(w, h, d, r, 2), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function tubeZ(r, len, mat, x, y, z) {
  const m = new THREE.Mesh(cylinder(r, len, 20), mat);
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function tubeY(r, len, mat, x, y, z) {
  const m = new THREE.Mesh(cylinder(r, len, 20), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function tubeX(r, len, mat, x, y, z) {
  const m = new THREE.Mesh(cylinder(r, len, 20), mat);
  m.rotation.z = Math.PI / 2;
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/* ---------------- 主构建 ---------------- */

export function buildHeadStation(cfg = {}) {
  const root = new THREE.Group();
  root.name = 'headstation';

  const bolts = new Batch(boltGeometry(0.013), MAT.chrome, 'hs-bolts');
  const spinning = [];

  /* ============ 1. 机架 ============ */
  const frame = new THREE.Group();
  root.add(frame);

  const postH = Y4 - Y0 + TUBE;
  const postY = (Y0 + Y4) / 2;
  const seamT = 0.0025;

  const posts = [];
  for (const x of [-HX, 0, HX]) {
    for (const z of [-HZ, HZ]) posts.push({ x, z, fx: x === 0 ? 0 : Math.sign(x), fz: Math.sign(z) });
  }
  for (const x of [-HX, HX]) posts.push({ x, z: 0, fx: Math.sign(x), fz: 0 });

  posts.forEach(({ x, z, fx, fz }) => {
    frame.add(part(TUBE, postH, TUBE, MAT.paint, x, postY, z));
    if (fx) frame.add(part(seamT, postH - 0.01, TUBE * 0.34, MAT.paintIn, x + fx * (TUBE / 2 + 0.0008), postY, z));
    if (fz) frame.add(part(TUBE * 0.34, postH - 0.01, seamT, MAT.paintIn, x, postY, z + fz * (TUBE / 2 + 0.0008)));
    [Y1, Y2, Y3, Y4].forEach((y) => {
      if (fx) bolts.add(x + fx * (TUBE / 2 + 0.004), y, z, 0, Math.PI / 2, 0, 0.6, 0.6, 0.6);
      if (fz) bolts.add(x, y, z + fz * (TUBE / 2 + 0.004), 0, 0, 0, 0.6, 0.6, 0.6);
    });
  });

  [Y0, Y1, Y2, Y3, Y4].forEach((y) => {
    for (const z of [-HZ, HZ]) {
      frame.add(part(W - TUBE, TUBE, TUBE, MAT.paint, 0, y, z));
      frame.add(part(W - TUBE - 0.01, TUBE * 0.34, seamT, MAT.paintIn, 0, y, z + Math.sign(z) * (TUBE / 2 + 0.0008)));
    }
    for (const x of [-HX, HX]) {
      frame.add(part(TUBE, TUBE, D - TUBE, MAT.paint, x, y, 0));
      frame.add(part(seamT, TUBE * 0.34, D - TUBE - 0.01, MAT.paintIn, x + Math.sign(x) * (TUBE / 2 + 0.0008), y, 0));
    }
  });

  // 顶框三角加强板
  const gShape = new THREE.Shape();
  gShape.moveTo(0, 0);
  gShape.lineTo(0.08, 0);
  gShape.lineTo(0, 0.08);
  gShape.closePath();
  const gussetGeo = new THREE.ExtrudeGeometry(gShape, { depth: 0.005, bevelEnabled: false });
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const g = new THREE.Mesh(gussetGeo, MAT.paint);
      g.rotation.x = -Math.PI / 2;
      g.rotation.z = sx * sz > 0 ? 0 : Math.PI / 2;
      g.position.set(sx * (HX - 0.088), Y4 - TUBE - 0.002, sz * (HZ - 0.088));
      g.castShadow = true;
      frame.add(g);
    }
  }

  /* ============ 2. 底部柜体（双门钣金柜） ============ */
  const cab = new THREE.Group();
  root.add(cab);

  const cabH = Y1 - Y0;
  const cabY = (Y0 + Y1) / 2;
  const cabIn = W - TUBE * 2;
  const cabD = D - TUBE * 2;
  const doorY = Y0 + cabH * 0.50;
  const doorW = (cabIn - 0.035) / 2;
  const frontZ = HZ - 0.012;

  cab.add(part(cabIn, 0.018, cabD, MAT.paintIn, 0, Y1 - 0.014, 0));
  cab.add(part(cabIn, 0.018, cabD, MAT.paintIn, 0, Y0 + 0.012, 0));
  for (const sx of [-1, 1]) {
    cab.add(part(0.018, cabH - 0.012, cabD, MAT.panel, sx * (HX - 0.012), cabY, 0));
    const dx = sx * (doorW / 2 + 0.009);
    cab.add(part(doorW, cabH - 0.045, 0.018, MAT.panel, dx, doorY, frontZ));
    // 门板包边与角部紧固件
    for (const edgeX of [-1, 1]) {
      for (const edgeY of [-1, 1]) {
        bolts.add(dx + edgeX * (doorW / 2 - 0.018), doorY + edgeY * (cabH / 2 - 0.033), frontZ + 0.011, 0, 0, 0, 0.42, 0.42, 0.42);
      }
    }
    // 镀铬内嵌式拉手
    const handleX = dx - sx * (doorW * 0.14);
    cab.add(part(0.13, 0.075, 0.008, MAT.chrome, handleX, doorY, frontZ + 0.013));
    cab.add(part(0.092, 0.026, 0.012, MAT.dark, handleX, doorY, frontZ + 0.018));
    cab.add(part(0.075, 0.012, 0.014, MAT.chrome, handleX, doorY - 0.012, frontZ + 0.026));
  }
  cab.add(part(0.014, cabH - 0.025, cabD, MAT.paintIn, 0, cabY, 0));

  // 门板上沿外露的合页/锁扣
  for (const sx of [-1, 1]) {
    cab.add(part(0.035, cabH * 0.34, 0.025, MAT.dark, sx * (HW - 0.045), doorY, frontZ + 0.018));
    cab.add(part(0.014, cabH * 0.30, 0.012, MAT.chrome, sx * (HW - 0.045), doorY, frontZ + 0.034));
  }

  /* ============ 3. 地脚 ============ */
  const feet = new THREE.Group();
  root.add(feet);
  for (const x of [-HX, HX]) {
    for (const z of [-HZ, HZ]) {
      // 黑色防撞靴
      feet.add(part(0.075, 0.30, 0.075, MAT.black, x, Y0 - 0.15, z));
      // 镀铬螺杆
      feet.add(tubeY(0.013, 0.10, MAT.chrome, x, 0.075, z));
      // 橙色调节环
      feet.add(tubeY(0.032, 0.016, MAT.orange, x, 0.034, z));
      // 锁紧螺母
      feet.add(tubeY(0.023, 0.013, MAT.dark, x, 0.10, z));
      // 黑色橡胶底盘
      feet.add(tubeY(0.045, 0.022, MAT.black, x, 0.011, z));
    }
  }

  /* ============ 4. 下层：纵深辊道、横向传动轴与左右减速机 ============ */
  const lower = new THREE.Group();
  root.add(lower);

  const lowIn = D - TUBE * 2 - 0.10;
  const lowY = Y1 + 0.30;
  const bedZ = HZ - 0.10;

  // 实拍下层为沿设备纵深排列的横向滚筒：轴线沿 X，滚筒间距沿 Z
  for (let i = 0; i < 8; i++) {
    const z = -bedZ + i * (bedZ * 2 / 7);
    const roller = tubeX(0.021, W - TUBE * 2 - 0.20, MAT.steel, 0, lowY, z);
    lower.add(roller);
    spinning.push({ mesh: roller, axis: 'x', speed: 1 });
    for (const sx of [-1, 1]) {
      lower.add(part(0.045, 0.045, 0.035, MAT.dark, sx * (HW - 0.11), lowY, z));
    }
  }
  // 两侧滚筒支承纵梁，靠后布置以免挡住滚筒
  for (const sx of [-1, 1]) {
    lower.add(part(0.045, 0.07, lowIn, MAT.alu, sx * (HW - 0.11), lowY - 0.055, 0));
    lower.add(part(0.035, 0.30, 0.035, MAT.steel, sx * 0.34, Y1 + 0.22, -0.18));
  }
  lower.add(part(0.035, 0.28, 0.035, MAT.steel, 0, Y1 + 0.23, -0.18));

  // 一根贯穿机架的水平传动轴，左右端连接蜗轮减速机
  const shaftY = Y1 + 0.18;
  lower.add(tubeX(0.027, W - 0.28, MAT.chrome, 0, shaftY, HZ - 0.17));
  const redX = -0.25;
  lower.add(tubeX(0.065, 0.045, MAT.red, redX, shaftY, HZ - 0.17));
  lower.add(part(0.045, 0.26, 0.055, MAT.red, redX, shaftY + 0.12, HZ - 0.17));
  lower.add(part(0.06, 0.06, 0.06, MAT.chrome, redX, shaftY + 0.27, HZ - 0.17));

  for (const sx of [-1, 1]) {
    const mx = sx * 0.59;
    const mz = HZ - 0.17;
    const motorY = Y1 + 0.20;
    // 方形蜗轮箱和圆形前端盖，面向正视方向
    lower.add(part(0.25, 0.27, 0.20, MAT.dark, mx, motorY, mz + 0.015));
    lower.add(tubeZ(0.105, 0.028, MAT.steel, mx, motorY, mz + 0.125));
    lower.add(tubeZ(0.073, 0.034, MAT.chrome, mx, motorY, mz + 0.15));
    lower.add(tubeZ(0.038, 0.040, MAT.dark, mx, motorY, mz + 0.18));
    lower.add(tubeX(0.054, 0.11, MAT.black, mx - sx * 0.17, motorY, mz));
    lower.add(tubeX(0.035, 0.025, MAT.red, mx - sx * 0.23, motorY, mz));
    // 减速机底座
    lower.add(part(0.30, 0.025, 0.22, MAT.alu, mx, Y1 + 0.055, mz));
  }
  // 低位电机与波纹电缆
  lower.add(part(0.22, 0.075, 0.11, MAT.dark, 0.28, Y1 + 0.10, HZ - 0.12));
  const driveCable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.38, Y1 + 0.12, HZ - 0.08),
    new THREE.Vector3(0.22, Y1 + 0.07, HZ - 0.12),
    new THREE.Vector3(0.05, Y1 + 0.08, HZ - 0.18),
    new THREE.Vector3(-0.05, Y1 + 0.16, HZ - 0.20)
  ]);
  lower.add(new THREE.Mesh(new THREE.TubeGeometry(driveCable, 24, 0.012, 7, false), MAT.black));

  // 蓝色气管 + 黄色快插接头
  const redZ = HZ - 0.17;
  const airCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(redX + 0.10, Y1 + 0.10, redZ),
    new THREE.Vector3(redX + 0.35, Y1 + 0.20, redZ - 0.04),
    new THREE.Vector3(0.10, Y2 + 0.06, HD - 0.06),
    new THREE.Vector3(0.28, Y3 + 0.20, 0.10)
  ]);
  const air = new THREE.Mesh(new THREE.TubeGeometry(airCurve, 40, 0.006, 6, false), MAT.blue);
  air.castShadow = true;
  lower.add(air);
  lower.add(tubeZ(0.012, 0.03, MAT.amber, 0.28, Y3 + 0.20, 0.10));

  // 下层豎向齿形带（左右）
  for (const sz of [-1, 1]) {
    lower.add(part(0.06, 0.28, 0.02, MAT.black, -0.45, Y1 + 0.22, sz * (HD - 0.075)));
    lower.add(part(0.06, 0.28, 0.02, MAT.black, 0.45, Y1 + 0.22, sz * (HD - 0.075)));
  }

  /* ============ 5. 中层：升降滑台、皮带与齿形导轨 ============ */
  const mid = new THREE.Group();
  root.add(mid);

  const midY = Y2 + 0.23;
  const midZ = HZ - 0.12;
  // 后方黑色工作台面，保留中间窄缝与两侧活动托板
  mid.add(part(W - TUBE * 2 - 0.20, 0.018, 0.30, MAT.dark, 0, midY + 0.03, -0.02));
  for (const sx of [-1, 1]) {
    const x = sx * 0.31;
    mid.add(part(0.025, 0.34, 0.028, MAT.alu, x, midY - 0.02, midZ));
    mid.add(part(0.018, 0.31, 0.012, MAT.dark, x + sx * 0.018, midY - 0.02, midZ + 0.018));
    mid.add(part(0.06, 0.045, 0.085, MAT.dark, x, midY - 0.14, midZ - 0.03));
    // 左右滑块与电机座
    mid.add(part(0.13, 0.09, 0.14, MAT.dark, x, midY - 0.13, 0.10));
    mid.add(part(0.09, 0.07, 0.07, MAT.steel, x, midY - 0.12, 0.17));
    mid.add(tubeZ(0.028, 0.022, MAT.chrome, x, midY - 0.12, 0.21));
    for (const dy of [-0.11, 0.11]) {
      bolts.add(x, midY + dy, midZ + 0.025, 0, Math.PI / 2, 0, 0.42, 0.42, 0.42);
    }
  }
  // 连续黑色同步带面与两条边轨，近似实拍中段皮带台
  mid.add(part(0.52, 0.018, 0.28, MAT.black, 0, midY - 0.09, 0.12));
  for (const sx of [-1, 1]) {
    mid.add(part(0.045, 0.055, 0.30, MAT.alu, sx * 0.30, midY - 0.07, 0.12));
    mid.add(part(0.022, 0.34, 0.025, MAT.alu, sx * 0.56, midY - 0.01, midZ));
  }

  /* ============ 6. 顶段：立式驱动 + 气缸 + 夹爪 + HMI ============ */
  const top = new THREE.Group();
  root.add(top);

  const topBase = Y3;
  const topIn = Y4 - TUBE;

  // 左右立式同步带驱动
  for (const sx of [-1, 1]) {
    const dx = sx * 0.55;
    const dz = HD - 0.14;
    // 上/下带轮
    top.add(tubeZ(0.05, 0.10, MAT.dark, dx, topBase + 0.10, dz));
    top.add(tubeZ(0.05, 0.10, MAT.dark, dx, topIn - 0.10, dz));
    // 立式带环
    top.add(part(0.075, topIn - topBase - 0.22, 0.016, MAT.black, dx, (topBase + topIn) / 2, dz + 0.05));
    // 驱动电机 + 减速机
    top.add(part(0.11, 0.13, 0.11, MAT.dark, dx, topBase + 0.13, dz - 0.05));
    top.add(tubeZ(0.045, 0.11, MAT.black, dx, topBase + 0.13, dz - 0.16));
    top.add(tubeZ(0.048, 0.008, MAT.dark, dx, topBase + 0.13, dz - 0.20));
    top.add(tubeZ(0.04, 0.022, MAT.steel, dx, topBase + 0.13, dz - 0.225));
  }

  // 左上横向大气缸（银色缸体 + 活塞杆）
  const cylX = -0.30;
  const cylY = topIn - 0.14;
  top.add(tubeY(0.042, 0.30, MAT.alu, cylX, cylY, 0.32).rotateZ(Math.PI / 2));
  top.children[top.children.length - 1].rotation.set(0, 0, Math.PI / 2);
  top.add(tubeY(0.032, 0.12, MAT.chrome, cylX + 0.20, cylY, 0.32));
  top.add(part(0.06, 0.06, 0.06, MAT.dark, cylX - 0.18, cylY, 0.32));
  top.add(part(0.05, 0.10, 0.05, MAT.alu, cylX - 0.19, cylY, 0.32));
  // 气缸固定支架
  top.add(part(0.03, 0.10, 0.03, MAT.alu, cylX - 0.02, cylY - 0.08, 0.32));

  // 中央偏右的紧凑式头部执行器（按实拍悬挂位置，避免占满开口）
  const gripX = 0.16;
  const gripY = topIn - 0.19;
  const gripZ = 0.14;
  top.add(part(0.18, 0.12, 0.16, MAT.dark, gripX, gripY, gripZ));
  top.add(part(0.12, 0.16, 0.12, MAT.black, gripX, gripY - 0.13, gripZ + 0.015));
  top.add(part(0.09, 0.08, 0.10, MAT.steel, gripX - 0.08, gripY - 0.02, gripZ + 0.09));
  top.add(tubeY(0.035, 0.18, MAT.alu, gripX - 0.12, gripY - 0.04, gripZ - 0.01));
  top.add(tubeZ(0.018, 0.10, MAT.chrome, gripX + 0.055, gripY - 0.21, gripZ + 0.06));
  top.add(part(0.22, 0.025, 0.10, MAT.black, gripX, topIn - 0.035, gripZ - 0.06));
  // 执行器软管/电缆向下弯回，贴近设备后侧
  const gripCable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(gripX + 0.08, gripY + 0.02, gripZ + 0.08),
    new THREE.Vector3(gripX + 0.17, gripY - 0.10, gripZ + 0.10),
    new THREE.Vector3(gripX + 0.14, topBase + 0.20, gripZ - 0.04),
    new THREE.Vector3(gripX + 0.02, topBase + 0.06, gripZ - 0.08)
  ]);
  top.add(new THREE.Mesh(new THREE.TubeGeometry(gripCable, 24, 0.009, 6, false), MAT.black));

  // HMI 触摸屏（左中，面向 +Z）
  const hmiX = -0.30;
  const hmiY = topBase + 0.30;
  const hmiZ = HD - 0.12;
  top.add(part(0.30, 0.24, 0.06, MAT.panel, hmiX, hmiY, hmiZ));
  top.add(part(0.32, 0.018, 0.07, MAT.paintIn, hmiX, hmiY + 0.125, hmiZ));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.20, 0.13), MAT.screen);
  scr.position.set(hmiX - 0.01, hmiY + 0.03, hmiZ + 0.032);
  top.add(scr);
  // 四色按钮
  const btnMats = [MAT.green, MAT.green, MAT.blue, MAT.redLed];
  btnMats.forEach((m, i) => {
    top.add(tubeZ(0.013, 0.012, m, hmiX + 0.055 + i * 0.042, hmiY - 0.078, hmiZ + 0.034));
  });
  // 急停按钮（红蘑菇）
  top.add(tubeZ(0.022, 0.014, MAT.dark, hmiX + 0.055, hmiY - 0.045, hmiZ + 0.034));
  top.add(tubeZ(0.026, 0.02, MAT.red, hmiX + 0.055, hmiY - 0.045, hmiZ + 0.046));
  // HMI 支架
  top.add(part(0.04, 0.05, 0.10, MAT.dark, hmiX, hmiY, hmiZ - 0.06));

  // 顶部横梁上的走线槽
  top.add(part(W - TUBE * 2 - 0.06, 0.03, 0.05, MAT.dark, 0, topIn - 0.01, -HZ + 0.10));
  top.add(part(W - TUBE * 2 - 0.06, 0.03, 0.05, MAT.dark, 0, topIn - 0.01, HZ - 0.10));

  /* ============ 7. 急停盒 + 三色灯 ============ */
  const rig = new THREE.Group();
  root.add(rig);

  // 左上外置急停操作盒（按实拍 1:1：近立方盒体 + 上浅灰/下板岩灰 + 双圆钮 + 黄色浅口护罩）
  const esBoxW = 0.200;
  const esBoxH = 0.238;
  const esBoxD = 0.166;
  const esTopY = Y4 - 0.020;
  const esBottomY = esTopY - esBoxH;
  const esX = -HX + 0.075;
  const esZ = HZ + 0.098;
  const esFrontZ = esZ + esBoxD / 2;

  const esLightMat = new THREE.MeshStandardMaterial({
    color: 0xb0aca0, roughness: 0.84, metalness: 0.04, envMapIntensity: 0.36
  });
  const esDarkMat = new THREE.MeshStandardMaterial({
    color: 0x3c4149, roughness: 0.76, metalness: 0.10, envMapIntensity: 0.42
  });
  const esDiscMat = new THREE.MeshStandardMaterial({
    color: 0x434952, roughness: 0.72, metalness: 0.10, envMapIntensity: 0.40
  });
  const esRimMat = new THREE.MeshStandardMaterial({
    color: 0x565c64, roughness: 0.66, metalness: 0.12, envMapIntensity: 0.38
  });
  [esLightMat, esDarkMat, esDiscMat, esRimMat].forEach((m) => { m.__owned = true; });
  tagPaint(esLightMat, 'body');
  tagPaint(esDarkMat, 'dark');
  tagPaint(esDiscMat, 'dark');
  tagPaint(esRimMat, 'dark');

  // 实拍量取（以 0.238 盒高为基准）：分色直段 0.114，钮心 0.135，钮 R 0.029，拱 R 0.036
  const esBandH = 0.114;
  const esBtnX = 0.047;
  const esBtnY = esBottomY + 0.135;
  const esBtnR = 0.029;
  const esArchW = 0.036;

  rig.add(part(esBoxW, esBoxH - esBandH, esBoxD, esLightMat,
    esX, esBottomY + esBandH + (esBoxH - esBandH) / 2, esZ));
  rig.add(part(esBoxW, esBandH, esBoxD, esDarkMat, esX, esBottomY + esBandH / 2, esZ));

  // 分色线：两段圆弧罩住圆钮上缘，中间窄谷下凹
  const esArchH = (x) => {
    let h = esBandH;
    for (const sx of [-1, 1]) {
      const dx = x - sx * esBtnX;
      if (Math.abs(dx) < esArchW) {
        h = Math.max(h, esBtnY - esBottomY + Math.sqrt(esArchW * esArchW - dx * dx));
      }
    }
    return h;
  };

  function bandShape(width, segs) {
    const s = new THREE.Shape();
    const hw = width / 2;
    s.moveTo(-hw, 0.001);
    s.lineTo(hw, 0.001);
    for (let i = segs; i >= 0; i--) {
      const x = -hw + (width * i) / segs;
      s.lineTo(x, esArchH(x));
    }
    s.closePath();
    return s;
  }

  const bandFront = new THREE.Mesh(
    new THREE.ExtrudeGeometry(bandShape(esBoxW + 0.002, 100), { depth: 0.006, bevelEnabled: false }),
    esDarkMat
  );
  bandFront.position.set(esX, esBottomY, esFrontZ - 0.0056);
  bandFront.castShadow = true;
  bandFront.receiveShadow = true;
  rig.add(bandFront);

  for (const sx of [-1, 1]) {
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-(esBoxD - 0.002) / 2, 0.001);
    sideShape.lineTo((esBoxD - 0.002) / 2, 0.001);
    sideShape.lineTo((esBoxD - 0.002) / 2, esBandH);
    sideShape.lineTo(-(esBoxD - 0.002) / 2, esBandH);
    sideShape.closePath();
    const side = new THREE.Mesh(
      new THREE.ExtrudeGeometry(sideShape, { depth: 0.006, bevelEnabled: false }),
      esDarkMat
    );
    side.rotation.y = sx * Math.PI / 2;
    side.position.set(esX + sx * (esBoxW / 2 - 0.0056), esBottomY, esZ);
    side.castShadow = true;
    side.receiveShadow = true;
    rig.add(side);
  }

  // 正面两枚圆形薄膜按钮
  for (const sx of [-1, 1]) {
    const bx = esX + sx * esBtnX;
    rig.add(tubeZ(esBtnR, 0.0055, esDiscMat, bx, esBtnY, esFrontZ + 0.0026));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(esBtnR - 0.0010, 0.0011, 8, 32), esRimMat);
    rim.position.set(bx, esBtnY, esFrontZ + 0.0054);
    rim.castShadow = true;
    rig.add(rim);
  }

  // 白色"急停"名牌
  const esLabelMat = new THREE.MeshStandardMaterial({
    map: emergencyLabelTexture(), roughness: 0.82, metalness: 0.02
  });
  esLabelMat.__owned = true;
  const plateW = 0.102;
  const plateH = 0.029;
  const plateY = esBottomY + 0.036;
  rig.add(part(plateW + 0.004, plateH + 0.004, 0.004, esRimMat, esX, plateY, esFrontZ + 0.0018));
  const esPlate = new THREE.Mesh(new THREE.PlaneGeometry(plateW, plateH), esLabelMat);
  esPlate.position.set(esX, plateY, esFrontZ + 0.0042);
  rig.add(esPlate);

  // 盒顶右侧黄色铭牌贴纸
  const tagMat = new THREE.MeshStandardMaterial({ color: 0xd8c31d, roughness: 0.66, metalness: 0.02 });
  tagMat.__owned = true;
  rig.add(part(0.080, 0.004, 0.020, tagMat, esX + 0.046, esTopY + 0.001, esFrontZ - 0.016));

  // ── 黄色护罩：浅口U形杯。只有两片立耳高起，前后唇都是低矮的，杯口敞开 ──
  const gW = 0.136;
  const gH = 0.094;
  const gD = 0.104;
  const earW = 0.013;
  const lipH = 0.042;
  const gZ = esZ - 0.004;
  const gBackZ = gZ - gD / 2;
  const gFrontZ = gZ + gD / 2;
  const notchHalf = gW / 2 - earW;

  const guardMat = new THREE.MeshStandardMaterial({
    color: 0xd08f05, roughness: 0.58, metalness: 0.02, envMapIntensity: 0.55
  });
  guardMat.__owned = true;

  // 护罩为一整片U形环壁：俯视呈U，后壁与两侧连成一体，只有正面敞开
  const ow = gW / 2;
  const idp = gD - earW;
  const ush = new THREE.Shape();
  ush.moveTo(notchHalf, 0);
  ush.lineTo(ow, 0);
  ush.lineTo(ow, -gD + 0.014);
  ush.quadraticCurveTo(ow, -gD, ow - 0.014, -gD);
  ush.lineTo(-ow + 0.014, -gD);
  ush.quadraticCurveTo(-ow, -gD, -ow, -gD + 0.014);
  ush.lineTo(-ow, 0);
  ush.lineTo(-notchHalf, 0);
  ush.lineTo(-notchHalf, -idp + 0.012);
  ush.quadraticCurveTo(-notchHalf, -idp, -notchHalf + 0.012, -idp);
  ush.lineTo(notchHalf - 0.012, -idp);
  ush.quadraticCurveTo(notchHalf, -idp, notchHalf, -idp + 0.012);
  ush.closePath();

  const uGeo = new THREE.ExtrudeGeometry(ush, {
    depth: gH, bevelEnabled: true, bevelSegments: 2,
    bevelSize: 0.0030, bevelThickness: 0.0022, curveSegments: 14
  });
  uGeo.rotateX(Math.PI / 2);
  const uWall = new THREE.Mesh(uGeo, guardMat);
  uWall.position.set(esX, esTopY + gH, gFrontZ);
  uWall.castShadow = true;
  uWall.receiveShadow = true;
  rig.add(uWall);

  // 杯底：抬高到实拍的低洼高度，遮住蘑菇头下缘
  const cupFloor = new THREE.Mesh(roundedBox(2 * notchHalf + 0.004, lipH, gD, 0.008, 2), guardMat);
  cupFloor.position.set(esX, esTopY + lipH / 2, gZ);
  cupFloor.castShadow = true;
  cupFloor.receiveShadow = true;
  rig.add(cupFloor);

  // ── 红色蘑菇头：直径大于杯口，帽檐盖住两侧立耳内缘 ──
  const capR = 0.051;
  const btnZ = esZ + 0.004;
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x9c0c16, roughness: 0.52, metalness: 0.0,
    emissive: 0x100000, emissiveIntensity: 0.03
  });
  capMat.__owned = true;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(capR, 36, 24), capMat);
  cap.scale.set(1.0, 0.86, 1.0);
  cap.position.set(esX, esTopY + 0.040, btnZ);
  cap.castShadow = true;
  cap.receiveShadow = true;
  rig.add(cap);

  const hlMat = new THREE.MeshBasicMaterial({
    color: 0xffd8d8, transparent: true, opacity: 0.20, depthWrite: false
  });
  hlMat.__owned = true;
  const hl = new THREE.Mesh(new THREE.SphereGeometry(0.013, 10, 7), hlMat);
  hl.scale.set(0.95, 0.30, 0.62);
  hl.position.set(esX - 0.018, esTopY + 0.074, btnZ + 0.030);
  rig.add(hl);

  // 盒底电缆接头 + 出线
  rig.add(tubeY(0.019, 0.022, MAT.black, esX + 0.018, esBottomY - 0.010, esZ + 0.030));
  const esCable = new THREE.CatmullRomCurve3([
    new THREE.Vector3(esX + 0.018, esBottomY - 0.014, esZ + 0.032),
    new THREE.Vector3(esX + 0.024, esBottomY - 0.070, esZ + 0.042),
    new THREE.Vector3(esX + 0.046, esBottomY - 0.140, esZ + 0.020),
    new THREE.Vector3(esX + 0.068, esBottomY - 0.210, esZ - 0.030)
  ]);
  const esCableMesh = new THREE.Mesh(
    new THREE.TubeGeometry(esCable, 26, 0.011, 8, false), MAT.black
  );
  esCableMesh.castShadow = true;
  rig.add(esCableMesh);

  // 顶框中央单根三色指示灯（对应照片顶部中央）
  const lampX = 0.30;
  const lampZ = -HZ + 0.10;
  rig.add(part(0.045, 0.035, 0.045, MAT.dark, lampX, Y4 + 0.02, lampZ));
  rig.add(tubeY(0.022, 0.035, MAT.green, lampX, Y4 + 0.057, lampZ));
  rig.add(tubeY(0.022, 0.035, MAT.amber, lampX, Y4 + 0.094, lampZ));
  rig.add(tubeY(0.022, 0.035, MAT.redLed, lampX, Y4 + 0.131, lampZ));
  rig.add(tubeY(0.024, 0.010, MAT.black, lampX, Y4 + 0.154, lampZ));

  /* ============ 8. 左右通高黑色线缆护套 ============ */
  const conduits = new THREE.Group();
  root.add(conduits);
  for (const sx of [-1, 1]) {
    const cx = sx * (HX - 0.055);
    const cz = HZ - 0.055;
    // 护套装夹
    for (let i = 0; i < 4; i++) {
      conduits.add(part(0.05, 0.03, 0.05, MAT.dark, cx, Y0 + 0.25 + i * 0.66, cz));
    }
    // 电缆束
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, Y0 + 0.06, cz),
      new THREE.Vector3(cx + sx * 0.01, Y1 + 0.30, cz),
      new THREE.Vector3(cx + sx * 0.005, Y2 + 0.30, cz - 0.01),
      new THREE.Vector3(cx, Y3 + 0.30, cz),
      new THREE.Vector3(cx - sx * 0.01, Y4 - 0.12, cz - 0.02)
    ]);
    const cable = new THREE.Mesh(new THREE.TubeGeometry(curve, 44, 0.016, 6, false), MAT.black);
    cable.castShadow = true;
    conduits.add(cable);
    // 上方弯折进入机架
    const bend = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx, Y4 - 0.12, cz - 0.02),
      new THREE.Vector3(cx - sx * 0.04, Y4 - 0.06, cz - 0.10),
      new THREE.Vector3(cx - sx * 0.06, Y4 - 0.04, -HZ + 0.16)
    ]);
    const bendMesh = new THREE.Mesh(new THREE.TubeGeometry(bend, 14, 0.014, 6, false), MAT.black);
    conduits.add(bendMesh);
  }

  /* ============ 9. 螺栓汇总 ============ */
  const boltMesh = bolts.build({ castShadow: false });
  if (boltMesh) root.add(boltMesh);

  /* ============ 动画 ============ */
  let t = 0;
  let beltOffset = 0;

  function update(dt) {
    t += dt;
    const spd = Math.max(0.05, cfg.speed ?? 0.6);

    if (MAT.belt.map) {
      beltOffset -= (spd / 0.7) * dt;
      MAT.belt.map.offset.x = beltOffset % 1;
    }

    const spinStep = -(spd / 0.019) * dt;
    spinning.forEach((s, i) => {
      if (s.axis === 'z') s.mesh.rotation.z += spinStep * (i % 2 === 0 ? 1 : -1);
      if (s.axis === 'x') s.mesh.rotation.x += spinStep * (i % 2 === 0 ? 1 : -1);
    });

    const blink = 0.5 + 0.5 * Math.sin(t * 6.0);
    MAT.amber.emissiveIntensity = 0.8 + blink * 1.8;
    MAT.green.emissiveIntensity = cfg.lamp === false ? 0.1 : 2.2;
    MAT.redLed.emissiveIntensity = cfg.lamp === false ? 0.08 : 0.3 + (Math.sin(t * 2.2) > 0.5 ? 1.8 : 0);
  }

  return {
    group: root,
    update,
    fit: {
      span: W + 0.5,
      ty: 1.08,
      hx: HW + 0.10,
      hy: 1.22,
      hz: HD + 0.14
    }
  };
}
