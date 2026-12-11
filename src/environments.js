/**
 * 场景环境
 * ---------------------------------------------------------------
 * 三个展示场景共用一套「电影级」布光逻辑：
 *   主光（暖，侧上方） + 轮廓光（冷，背后） + 环境补光 + 内腔补光
 * 曝光整体压低，靠 ACES 曲线在后期压住高光，保证地面与墙面不过曝。
 *
 * 反射用一个独立的小型「摄影棚」场景烘成 PMREM，比 RoomEnvironment 更贴合
 * 当前场景的窗光位置，金属件的反射层次会明显更好。
 */
import * as THREE from 'three';
import { surfaces, retexture, gradientTexture } from './lib/textures.js';

export const defaultEnvironment = 'warehouse';

const PRESETS = {
  warehouse: {
    background: 0x0c1116,
    fog: { color: 0x0e141a, near: 22, far: 96 },
    exposure: 1.0,
    envIntensity: 0.5,
    ambient: { sky: 0x9db8d6, ground: 0x2b2d31, intensity: 0.28 },
    key: { color: 0xfff2dd, intensity: 1.4, position: [-8, 9, 4.5], shadow: 1 },
    spot: { color: 0xfff3e4, intensity: 210, angle: 0.66, penumbra: 0.92, decay: 1.6, position: [-1.4, 8.4, 2.2] },
    rim: { color: 0x74a8e4, intensity: 2.4, position: [6.5, 4.5, -8] },
    fill: { color: 0xc3d7f0, intensity: 0.72, position: [2.5, 2.4, 8] },
    inner: 3.4,
    fogNear: 18,
    fogFar: 72
  },
  workshop: {
    background: 0x0f1213,
    fog: { color: 0x111516, near: 16, far: 70 },
    exposure: 0.95,
    envIntensity: 0.95,
    ambient: { sky: 0xa6bcc2, ground: 0x2a2620, intensity: 0.55 },
    key: { color: 0xffe9c8, intensity: 3.2, position: [6.5, 8.5, 5.5], shadow: 1 },
    rim: { color: 0x8ebae2, intensity: 1.9, position: [-7, 4.5, -7] },
    fill: { color: 0xd6e0e8, intensity: 0.44, position: [-2, 3.0, 8] },
    inner: 2.3,
    fogNear: 12,
    fogFar: 56
  },
  /* 产品棚拍：纯白无缝背景 + 大面积柔光箱，用于逐像素比对实拍图 */
  studio: {
    background: 0xffffff,
    fog: { color: 0xffffff, near: 60, far: 200 },
    exposure: 0.92,
    envIntensity: 0.62,
    ambient: { sky: 0xffffff, ground: 0xd8d6d0, intensity: 2.35 },
    key: { color: 0xfffbf2, intensity: 2.0, position: [-3.6, 5.6, 5.2], shadow: 1 },
    rim: { color: 0xf4f7ff, intensity: 0.9, position: [5.2, 4.0, -5.6] },
    fill: { color: 0xffffff, intensity: 1.9, position: [1.2, 2.4, 7.0] },
    inner: 4.6,
    fogNear: 40,
    fogFar: 160
  },
  yard: {
    background: 0x8fa6bb,
    fog: { color: 0x9fb2c4, near: 26, far: 108 },
    exposure: 0.72,
    envIntensity: 1.05,
    ambient: { sky: 0xa8c8ea, ground: 0x4a4640, intensity: 0.8 },
    key: { color: 0xfff0d0, intensity: 3.6, position: [-11, 13, 8], shadow: 1 },
    rim: { color: 0x9dc4f0, intensity: 1.2, position: [8, 6, -10] },
    fill: { color: 0xdce9f7, intensity: 0.55, position: [0, 4, 12] },
    inner: 1.8,
    fogNear: 30,
    fogFar: 110
  }
};

export function hasEnvironment(id) {
  return Object.hasOwn(PRESETS, id);
}

/* ---------------- 光照模式（Time of Day） ----------------
 * 不是「风格」，是叠在场景预设之上的一组光照修正系数：
 * 曝光 / 主光色温与强度 / 轮廓光 / 补光 / 天光 / 雾 / 背景亮度。
 * 换光照不重建几何体，只重算灯光与后期曝光，切换是瞬时的。
 */
export const defaultLighting = 'day';

export const LIGHTING = {
  day: {
    label: '日间',
    exposureMul: 1.16, envMul: 1.42, innerMul: 1.05, spotMul: 1.0,
    keyMul: 1.18, keyTint: 0xfff4e4,
    rimMul: 0.85, fillMul: 3.05, fillTint: 0xdfe9f6,
    // 白天墙面主要靠天光（Hemisphere）照亮，所以环境光系数拉得比主光高
    ambientMul: 2.05, ambientSky: 0xc2d7ec, ambientGround: 0x4a4d52,
    // 场景本体：墙面/地面整体提亮、采光窗全开、雾拉远（远处不糊）
    surfaceMul: { wall: 3.40, floor: 1.32, prop: 1.60 }, glowMul: 1.55,
    bgMul: 1.30, fogMul: 1.0, fogColor: 0xa9b8c6, fogNearMul: 2.30, fogFarMul: 2.20
  },
  dusk: {
    label: '黄昏',
    exposureMul: 1.04, envMul: 0.95, innerMul: 1.20, spotMul: 0.92,
    keyMul: 0.95, keyTint: 0xffb173,
    rimMul: 1.25, rimTint: 0x7d8fd0, fillMul: 0.78, fillTint: 0xffc39a,
    ambientMul: 0.90, ambientSky: 0xd09a72, ambientGround: 0x2a2422,
    surfaceMul: { wall: 1.06, floor: 1.00, prop: 1.00 }, glowMul: 1.20,
    bgMul: 0.82, fogMul: 1.0, fogColor: 0x8d7d74, fogNearMul: 1.45, fogFarMul: 1.40
  },
  night: {
    label: '夜间',
    exposureMul: 1.12, envMul: 0.88, innerMul: 2.20, spotMul: 0.55,
    keyMul: 0.66, keyTint: 0xb9cdf0,
    rimMul: 1.55, rimTint: 0x4e86d8, fillMul: 0.55, fillTint: 0x8fb6e4,
    ambientMul: 0.85, ambientSky: 0x35496a, ambientGround: 0x14171c,
    // 夜里厂房压暗，但灯带更亮（人开着灯），采光窗保持一点透光
    surfaceMul: { wall: 0.50, floor: 0.58, prop: 0.56 }, glowMul: 1.30,
    bgMul: 0.32, fogMul: 1.0, fogColor: 0x161e28, fogNearMul: 0.85, fogFarMul: 0.80
  },
  overcast: {
    label: '阴天',
    exposureMul: 1.10, envMul: 1.28, innerMul: 1.15, spotMul: 0.46,
    keyMul: 0.46, keyTint: 0xe6eef6,
    rimMul: 0.52, fillMul: 2.45, fillTint: 0xe4ecf5,
    ambientMul: 1.62, ambientSky: 0xc3d2e2, ambientGround: 0x545148,
    // 阴天：亮但没有直射光，雾更柔更白
    surfaceMul: { wall: 2.90, floor: 1.18, prop: 1.40 }, glowMul: 0.70,
    bgMul: 1.12, fogMul: 1.0, fogColor: 0xbcc6ce, fogNearMul: 1.95, fogFarMul: 1.85
  }
};

export function hasLighting(id) {
  return Object.hasOwn(LIGHTING, id);
}

export function lightingList() {
  return Object.entries(LIGHTING).map(([id, l]) => ({ id, label: l.label }));
}

/* ---------------- 贴图 ---------------- */

function claddingSurface() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#7e868c';
  ctx.fillRect(0, 0, size, size);

  // 竖向压型肋
  for (let x = 0; x < size; x += 32) {
    const g = ctx.createLinearGradient(x, 0, x + 32, 0);
    g.addColorStop(0, 'rgba(30,34,38,0.55)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.14)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.02)');
    g.addColorStop(0.82, 'rgba(20,24,28,0.35)');
    g.addColorStop(1, 'rgba(30,34,38,0.55)');
    ctx.fillStyle = g;
    ctx.fillRect(x, 0, 32, size);
  }
  // 横向接缝
  for (let y = 0; y < size; y += 128) {
    ctx.fillStyle = 'rgba(18,22,26,0.5)';
    ctx.fillRect(0, y, size, 3);
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.fillRect(0, y + 3, size, 1);
  }
  // 污渍
  for (let i = 0; i < 120; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const r = 4 + Math.random() * 26;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, Math.random() > 0.5 ? 'rgba(40,44,48,0.10)' : 'rgba(200,204,208,0.07)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  // 由明暗推一张粗糙度：压型凸起处略光滑
  const rc = document.createElement('canvas');
  rc.width = rc.height = size;
  const rctx = rc.getContext('2d');
  rctx.drawImage(canvas, 0, 0);
  const rimg = rctx.getImageData(0, 0, size, size);
  for (let i = 0; i < rimg.data.length; i += 4) {
    const l = (rimg.data[i] + rimg.data[i + 1] + rimg.data[i + 2]) / 3;
    const v = 150 + (l - 128) * 0.7;
    rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = v;
  }
  rctx.putImageData(rimg, 0, 0);
  const roughness = new THREE.CanvasTexture(rc);
  roughness.wrapS = roughness.wrapT = THREE.RepeatWrapping;

  return { map, roughness };
}

let claddingCache = null;

/* ---------------- 反射摄影棚 ---------------- */

function buildStudio(preset, id) {
  const studio = new THREE.Scene();
  studio.background = new THREE.Color(0x000000);

  const card = (w, h, d, x, y, z, r, g, b) => {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshBasicMaterial({ color: new THREE.Color().setRGB(r, g, b) })
    );
    mesh.position.set(x, y, z);
    studio.add(mesh);
    return mesh;
  };

  if (id === 'studio') {
    // 三面大白板：顶部主柔光箱 + 左右侧柔光箱 + 前补光，金属件只出柔和高光
    card(14, 0.1, 10, 0, 4.2, 0, 2.6, 2.6, 2.55);
    card(0.1, 6, 10, -5.2, 2.2, 1.2, 1.9, 1.9, 1.88);
    card(0.1, 6, 10, 5.2, 2.2, 1.2, 1.6, 1.62, 1.66);
    card(10, 5, 0.1, 0, 2.0, 6.4, 1.2, 1.22, 1.24);
    card(20, 0.1, 20, 0, -3.0, 0, 1.5, 1.48, 1.44);
    return studio;
  }

  const warm = id === 'yard' ? [1.9, 1.82, 1.62] : [1.75, 1.55, 1.24];
  const cool = id === 'yard' ? [1.5, 1.7, 1.95] : [1.1, 1.32, 1.7];

  // 房间外壳
  card(26, 0.1, 18, 0, -3.2, 0, 0.22, 0.22, 0.23);            // 地面
  card(26, 0.1, 18, 0, 6.4, 0, 0.16, 0.17, 0.19);             // 天花
  card(0.1, 12, 18, -13, 1.6, 0, 0.13, 0.145, 0.16);          // 左墙
  card(0.1, 12, 18, 13, 1.6, 0, 0.13, 0.145, 0.16);           // 右墙
  card(26, 12, 0.1, 0, 1.6, -9, 0.11, 0.125, 0.14);           // 后墙
  card(26, 12, 0.1, 0, 1.6, 9, 0.12, 0.135, 0.15);            // 前墙

  // 侧向窗光（主光方向）
  for (let i = -2; i <= 2; i++) {
    card(0.14, 3.4, 2.2, -12.9, 3.2, i * 3.0, warm[0] * 1.5, warm[1] * 1.5, warm[2] * 1.45);
    card(0.14, 2.6, 2.0, 12.9, 3.0, i * 3.0 + 1.2, cool[0] * 0.9, cool[1] * 0.95, cool[2] * 1.0);
  }

  // 顶部灯带
  for (let i = -2; i <= 2; i++) {
    card(1.1, 0.08, 7.4, i * 3.4, 6.2, 0, warm[0] * 1.9, warm[1] * 1.8, warm[2] * 1.6);
  }

  // 地面反弹光
  card(9, 0.06, 6, 0, -3.0, 2.2, 0.5, 0.47, 0.42);

  return studio;
}

/* ---------------- 地面 ---------------- */

function buildFloor(id, anisotropy, group) {
  const floorSize = id === 'yard' ? 150 : 82;

  if (id === 'studio') {
    // 无缝白色地面：Basic 材质避免被灯光/环境染灰，与背景完全同色
    // HDR 白（>1）用于抵消 ACES 色调映射对纯白的压缩
    const material = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.4, 5.4, 5.35) });
    const geo = new THREE.PlaneGeometry(60, 60);
    geo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(geo, material);
    floor.position.y = -0.002;
    floor.receiveShadow = false;
    material.userData.envRole = 'floor';
    group.add(floor);
    return { material, floor, floorSize };
  }

  if (id === 'yard') {
    const fam = surfaces.concrete();
    const tex = retexture(fam, [26, 26]);
    const material = new THREE.MeshStandardMaterial({
      map: tex.map,
      roughnessMap: tex.roughnessMap,
      normalMap: tex.normalMap,
      aoMap: tex.aoMap,
      aoMapIntensity: 0.6,
      normalScale: new THREE.Vector2(0.7, 0.7),
      color: 0x6a6a67,
      metalness: 0,
      roughness: 1,
      envMapIntensity: 1.0
    });
    const geo = new THREE.PlaneGeometry(floorSize, floorSize);
    geo.rotateX(-Math.PI / 2);
    const floor = new THREE.Mesh(geo, material);
    floor.position.y = -0.004;
    floor.receiveShadow = true;
    material.userData.envRole = 'floor';
    group.add(floor);
    return { material, floor, floorSize };
  }

  const fam = id === 'workshop' ? surfaces.concrete() : surfaces.concreteDark();
  const tex = retexture(fam, [14, 14]);
  const material = new THREE.MeshStandardMaterial({
    map: tex.map,
    roughnessMap: tex.roughnessMap,
    normalMap: tex.normalMap,
    aoMap: tex.aoMap,
    aoMapIntensity: 0.75,
    normalScale: new THREE.Vector2(0.55, 0.55),
    color: id === 'workshop' ? 0x878d93 : 0x8f969d,
    metalness: 0.02,
    roughness: 1,
    envMapIntensity: 0.8
  });
  const geo = new THREE.PlaneGeometry(floorSize, floorSize);
  geo.rotateX(-Math.PI / 2);
  const floor = new THREE.Mesh(geo, material);
  floor.position.y = -0.004;
  floor.receiveShadow = true;
  material.userData.envRole = 'floor';
  group.add(floor);

  // 地面导视线
  const laneMat = new THREE.MeshStandardMaterial({
    color: 0x8a7016,
    roughness: 0.8,
    metalness: 0.04,
    transparent: true,
    opacity: 0.7
  });
  const lane = (x, w, len, z = 0) => {
    const g = new THREE.PlaneGeometry(w, len);
    g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, laneMat);
    m.position.set(x, 0.0015, z);
    m.receiveShadow = true;
    group.add(m);
  };
  lane(-2.9, 0.09, 44);
  lane(2.9, 0.09, 44);

  return { material, floor, floorSize };
}

/* ---------------- 建筑外壳 ---------------- */

function buildShell(id, group) {
  if (id === 'studio') {
    // 无缝白幕（cyclorama）：一张背幕 + 一张顶幕，Basic 材质保证纯白
    const white = new THREE.MeshBasicMaterial({ color: new THREE.Color(5.4, 5.4, 5.35) });
    const back = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), white);
    back.position.set(0, 18, -14);
    group.add(back);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(80, 40), white.clone());
    top.rotation.x = Math.PI / 2;
    top.position.set(0, 26, 0);
    group.add(top);
    return;
  }

  const cladding = claddingCache || (claddingCache = claddingSurface());

  const wallMat = new THREE.MeshStandardMaterial({
    map: cladding.map.clone(),
    roughnessMap: cladding.roughness.clone(),
    color: id === 'yard' ? 0x9aa2a9 : 0x79828b,
    metalness: 0.38,
    roughness: 1,
    envMapIntensity: 0.95
  });
  wallMat.userData.envRole = 'wall';
  wallMat.map.needsUpdate = true;
  wallMat.roughnessMap.needsUpdate = true;
  wallMat.map.repeat.set(26, 4);
  wallMat.roughnessMap.repeat.set(26, 4);
  wallMat.map.anisotropy = 8;

  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3f474e, metalness: 0.62, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x232a30, metalness: 0.5, roughness: 0.6 });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0x16212b,
    emissive: 0xc6dcf2,
    emissiveIntensity: 2.6,
    roughness: 0.5,
    metalness: 0
  });

  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.receiveShadow = true;
    m.castShadow = false;
    group.add(m);
    return m;
  };

  const H = 8.4;
  const WX = 20;
  const WZ = 12;

  if (id === 'yard') {
    // 厂房外立面
    box(46, 8.4, 0.3, wallMat, 0, 4.2, -17);
    box(46.4, 0.3, 1.0, steelMat, 0, 8.5, -17);
    box(46, 1.3, 0.34, trimMat, 0, 0.65, -16.8);
    // 高窗
    for (let i = -4; i <= 4; i++) {
      box(4.0, 1.9, 0.16, glowMat, i * 5.0, 6.6, -16.7);
      box(4.25, 2.12, 0.1, trimMat, i * 5.0, 6.6, -16.78);
    }
    // 远处集装箱
    const contA = new THREE.MeshStandardMaterial({ color: 0x5d6f7d, metalness: 0.5, roughness: 0.6 });
    const contB = new THREE.MeshStandardMaterial({ color: 0x7a5c46, metalness: 0.45, roughness: 0.66 });
    for (const [x, z, mat] of [[-19, -24, contA], [-13, -24, contB], [16, -26, contA], [22, -24, contB]]) {
      box(6.0, 2.6, 2.44, mat, x, 1.3, z);
    }
    return;
  }

  // 后墙 + 侧墙
  box(2 * WX + 2, H, 0.3, wallMat, 0, H / 2, -WZ);
  box(2 * WX + 2, 0.3, 0.9, steelMat, 0, H, -WZ);
  for (const s of [-1, 1]) {
    box(0.3, H, 2 * WZ, wallMat, s * WX, H / 2, 0);
    box(0.9, 0.3, 2 * WZ, steelMat, s * WX, H, 0);
  }
  box(2 * WX + 2, 0.25, 2 * WZ, new THREE.MeshStandardMaterial({ color: 0x2f3841, metalness: 0.35, roughness: 0.85 }), 0, H + 0.1, 0);

  // 立柱
  for (let x = -WX + 3; x <= WX - 2; x += 6.5) {
    for (const s of [-1, 1]) {
      box(0.34, H, 0.38, steelMat, x, H / 2, s * (WZ - 0.28));
    }
    box(0.34, H, 0.38, steelMat, x, H / 2, -WZ + 0.28);
  }

  // 后墙采光窗带（主光来源，落在产品后方形成分离）
  for (let x = -WX + 2.6; x <= WX - 2.2; x += 5.0) {
    box(3.4, 2.7, 0.12, glowMat, x, 3.95, -WZ + 0.22);
    box(3.64, 2.94, 0.08, trimMat, x, 3.95, -WZ + 0.16);
    box(0.07, 2.8, 0.14, trimMat, x - 1.72, 3.95, -WZ + 0.2);
    box(3.4, 0.06, 0.14, trimMat, x, 2.62, -WZ + 0.2);
  }

  // 侧墙窗带
  for (const s of [-1, 1]) {
    for (let z = -WZ + 2.4; z <= WZ - 3; z += 4.6) {
      box(0.12, 2.3, 3.9, glowMat, s * (WX - 0.2), 4.0, z);
      box(0.08, 2.54, 4.14, trimMat, s * (WX - 0.26), 4.0, z);
    }
  }

  // 檩条 / 管线
  for (let z = -WZ + 2; z <= WZ - 1; z += 5) {
    box(2 * WX - 1, 0.22, 0.3, trimMat, 0, H - 0.55, z);
  }
  for (const s of [-1, 1]) {
    box(0.24, 0.24, 2 * WZ - 2, trimMat, s * (WX - 3.2), H - 1.05, 0);
  }

  // 顶部灯带
  const lampMat = new THREE.MeshStandardMaterial({
    color: 0x1a1f24,
    emissive: 0xfff0d8,
    emissiveIntensity: 4.2,
    roughness: 0.4,
    metalness: 0.1
  });
  const lampHousing = new THREE.MeshStandardMaterial({ color: 0x2b3238, metalness: 0.6, roughness: 0.45 });
  for (let x = -12; x <= 12; x += 8) {
    for (const z of [-6.5, 6.5]) {
      box(0.42, 0.16, 5.4, lampHousing, x, H - 1.35, z);
      box(0.3, 0.06, 5.1, lampMat, x, H - 1.44, z);
    }
  }
}

/* ---------------- 车间陈设 ---------------- */

function buildWorkshopProps(group) {
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x3c5460, metalness: 0.45, roughness: 0.55 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x6d7c74, metalness: 0.1, roughness: 0.85 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a6a45, metalness: 0.02, roughness: 0.9 });
  const machineMat = new THREE.MeshStandardMaterial({ color: 0x4a5560, metalness: 0.55, roughness: 0.45 });
  const box = (w, h, d, mat, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };

  // 货架
  for (const x of [-16, 15]) {
    for (const dx of [-3.2, 3.2]) {
      for (const dz of [-0.7, 0.7]) {
        box(0.09, 3.6, 0.09, rackMat, x + dx, 1.8, -10 + dz);
      }
    }
    for (const y of [0.4, 1.55, 2.7]) {
      box(6.5, 0.11, 1.6, rackMat, x, y, -10);
      for (const dx of [-2.2, -0.7, 0.8, 2.2]) {
        box(0.85, 0.5, 1.05, Math.random() > 0.4 ? crateMat : woodMat, x + dx, y + 0.32, -10);
      }
    }
  }

  // 机台 / 控制柜
  for (const [x, z, w] of [[-12, -4, 1.2], [12.5, -5, 0.9], [13.5, 5, 0.9]]) {
    box(w, 1.9, 0.62, machineMat, x, 0.95, z);
    box(w - 0.16, 0.34, 0.02, new THREE.MeshStandardMaterial({ color: 0x152028, emissive: 0x2f7fbf, emissiveIntensity: 0.8 }), x, 1.5, z + 0.31);
    box(w - 0.2, 0.5, 0.02, new THREE.MeshStandardMaterial({ color: 0x1d2429, metalness: 0.6, roughness: 0.4 }), x, 0.8, z + 0.31);
  }

  // 托盘堆
  const palletMat = new THREE.MeshStandardMaterial({ color: 0x9a7a4f, roughness: 0.92 });
  for (const [x, z, n] of [[-19, 2, 5], [-19, 4.4, 3], [18, -1.5, 4]]) {
    for (let i = 0; i < n; i++) {
      box(1.2, 0.14, 1.0, palletMat, x, 0.07 + i * 0.15, z);
    }
  }
}

/* ---------------- 体积光 ---------------- */

function buildShafts(id, group) {
  if (id === 'yard') return;
  const tex = gradientTexture({
    stops: [[0, 'rgba(255,246,224,0.85)'], [0.55, 'rgba(255,244,220,0.30)'], [1, 'rgba(255,244,220,0)']],
    width: 64,
    height: 128
  });

  const shape = new THREE.PlaneGeometry(1, 1, 1, 8);
  shape.translate(0, -0.5, 0); // 顶端对齐窗台

  const material = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    opacity: 0.02,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
    toneMapped: false
  });

  for (let i = 0; i < 3; i++) {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(-7.5 + i * 7.5, 4.2, -11.6);
    mesh.rotation.x = -0.36;
    mesh.scale.set(2.2, 8, 1);
    mesh.renderOrder = 3;
    group.add(mesh);
  }
}

/* ---------------- 环境装配 ---------------- */

/**
 * 采集场景里所有可受光照模式影响的材质：
 *   - surfaces：普通表面（墙 / 地面 / 货架 / 机台），按表面亮度系数整体缩放
 *   - glows：发光面（采光窗 / 灯带 / 屏幕），按发光系数整体缩放
 * 这样换「日间 / 黄昏 / 夜间 / 阴天」时，建筑本身也会跟着变亮变暗，
 * 而不是只有产品被照亮、厂房永远是夜里。
 */
function collectSurfaces(group) {
  const surfaces = [];
  const glows = [];
  const seen = new Set();

  group.traverse((object) => {
    if (!object.isMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      if (!mat || seen.has(mat) || !mat.isMeshStandardMaterial) continue;
      seen.add(mat);
      const e = mat.emissive;
      const emissive = e ? e.r + e.g + e.b : 0;
      if (emissive > 0.02) {
        glows.push({ mat, base: mat.emissiveIntensity ?? 1 });
      } else if (mat.color) {
        surfaces.push({ mat, base: mat.color.toArray(), role: mat.userData.envRole || 'prop' });
      }
    }
  });

  return { surfaces, glows };
}

function buildEnvironment(id, anisotropy) {
  const group = new THREE.Group();
  group.name = `environment-${id}`;

  const floor = buildFloor(id, anisotropy, group);
  buildShell(id, group);
  if (id === 'workshop') buildWorkshopProps(group);

  const studio = buildStudio(PRESETS[id], id);
  const painted = collectSurfaces(group);
  return { group, floorMaterial: floor.material, studio, ...painted };
}

export function createEnvironmentController(scene, renderer, lights) {
  const environments = new Map();
  const generator = new THREE.PMREMGenerator(renderer);
  generator.compileEquirectangularShader();
  let current = null;

  const bgColor = new THREE.Color();
  const fogColor = new THREE.Color();
  // 顶部聚光由 main.js 自己配置，这里只取它的初始强度做比例基准
  const spotBase = lights.spot ? lights.spot.intensity : 0;
  const clamp1 = (c) => {
    c.r = Math.min(1, c.r);
    c.g = Math.min(1, c.g);
    c.b = Math.min(1, c.b);
    return c;
  };

  /**
   * @param {string} id       场景 id（warehouse / yard / workshop）
   * @param {string} lightId  光照模式 id（day / dusk / night / overcast）
   */
  return function setEnvironment(id, lightId = defaultLighting) {
    if (!hasEnvironment(id)) return false;
    const L = LIGHTING[lightId] || LIGHTING[defaultLighting];

    // 只在切换场景时重建/显示几何体；换光照纯改灯光参数
    if (current !== id) {
      if (current) environments.get(current).group.visible = false;

      if (!environments.has(id)) {
        const built = buildEnvironment(id, renderer.capabilities.getMaxAnisotropy());
        const pmrem = generator.fromScene(built.studio, 0.02, 0.1, 60);
        built.reflections = pmrem.texture;
        built.studio.traverse((object) => {
          if (!object.isMesh) return;
          object.geometry.dispose();
          object.material.dispose();
        });
        built.studio = null;
        environments.set(id, built);
        scene.add(built.group);
      }

      environments.get(id).group.visible = true;
      current = id;
    }

    const preset = PRESETS[id];
    const env = environments.get(id);

    // 背景 / 雾：按光照模式整体缩放亮度，上限截到 1 避免过曝
    if (!(scene.background instanceof THREE.Color)) scene.background = new THREE.Color();
    bgColor.setHex(preset.background).multiplyScalar(L.bgMul);
    scene.background.copy(clamp1(bgColor));

    if (!scene.fog) scene.fog = new THREE.Fog(0x000000, 1, 100);
    if (L.fogColor !== undefined) {
      fogColor.setHex(L.fogColor);
    } else {
      fogColor.setHex(preset.fog.color).multiplyScalar(L.fogMul);
    }
    scene.fog.color.copy(clamp1(fogColor));
    scene.fog.near = preset.fog.near * L.fogNearMul;
    scene.fog.far = preset.fog.far * L.fogFarMul;

    scene.environment = env.reflections;
    scene.environmentIntensity = preset.envIntensity * L.envMul;

    renderer.toneMappingExposure = THREE.MathUtils.clamp(preset.exposure * L.exposureMul, 0.22, 2.0);

    lights.ambient.color.setHex(L.ambientSky ?? preset.ambient.sky);
    lights.ambient.groundColor.setHex(L.ambientGround ?? preset.ambient.ground);
    lights.ambient.intensity = preset.ambient.intensity * L.ambientMul;

    lights.key.color.setHex(L.keyTint ?? preset.key.color);
    lights.key.intensity = preset.key.intensity * L.keyMul;
    lights.key.position.set(...preset.key.position);

    lights.rim.color.setHex(L.rimTint ?? preset.rim.color);
    lights.rim.intensity = preset.rim.intensity * L.rimMul;
    lights.rim.position.set(...preset.rim.position);

    lights.fill.color.setHex(L.fillTint ?? preset.fill.color);
    lights.fill.intensity = preset.fill.intensity * L.fillMul;
    lights.fill.position.set(...preset.fill.position);

    lights.inner.intensity = preset.inner * L.innerMul;

    // 顶部聚光：白天强、夜里弱，色温跟随主光
    if (lights.spot) {
      lights.spot.color.setHex(L.keyTint ?? preset.key.color);
      lights.spot.intensity = spotBase * (L.spotMul ?? 1);
    }

    // 场景本体：墙 / 地面 / 陈设整体亮度 + 采光窗与灯带的发光强度
    const sMul = L.surfaceMul ?? 1;
    const mulOf = (role) => (typeof sMul === 'number' ? sMul : (sMul[role] ?? 1));
    if (env.surfaces) {
      for (const s of env.surfaces) {
        const k = mulOf(s.role);
        s.mat.color.setRGB(
          Math.min(1, s.base[0] * k),
          Math.min(1, s.base[1] * k),
          Math.min(1, s.base[2] * k)
        );
      }
    }
    if (env.glows) {
      const gMul = L.glowMul ?? 1;
      for (const g of env.glows) g.mat.emissiveIntensity = g.base * gMul;
    }

    return true;
  };
}

export function environmentPreset(id) {
  return PRESETS[id] || null;
}
