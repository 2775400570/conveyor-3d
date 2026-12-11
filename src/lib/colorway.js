/**
 * 设备配色（Colorway）
 * ---------------------------------------------------------------
 * 只改材质颜色，不重建几何体 —— 切换配色是瞬时操作。
 *
 * 做法：
 *   1. 每个可涂装材质在创建时用 tagPaint(mat, role) 登记「角色 + 原始色」；
 *   2. 配色方案只定义每种角色的目标色；
 *   3. 应用时按通道比例缩放原始色 → 保留同角色不同材质之间的明暗关系
 *      （例如 railInterior 始终比 rail 暗一档，clone 出来的变体也一样）。
 *
 * 因此：新加零件时只要挂上角色，配色自动生效，无需改配色表。
 */
import * as THREE from 'three';

/** 可涂装角色 */
export const PAINT_ROLES = ['body', 'frame', 'rail', 'steel', 'dark', 'inner', 'deck', 'accent'];

/** 基准角色色（= 「银灰出厂」方案，各材质按它做比例基准） */
const BASE = {
  body: 0xdadde0,   // 门板 / 封板 / 顶盖
  frame: 0x8d939b,  // 机架粉末喷涂
  rail: 0xb9c2cc,   // 铝型材
  steel: 0xc8d0d8,  // 不锈钢件 / 托辊
  dark: 0x24282d,   // 深色小件 / 胶条底座
  inner: 0x454d56,  // 腔体内壁
  deck: 0x7c8691,   // 腔内台面
  accent: 0xd7393e  // 红色标识件
};

export const COLORWAYS = {
  std: {
    label: '银灰出厂',
    swatch: '#dadde0',
    colors: { ...BASE }
  },
  steel: {
    label: '全不锈钢',
    swatch: '#c9d1d8',
    colors: {
      body: 0xbcc4cb, frame: 0xa9b1b9, rail: 0xc6ced6, steel: 0xd2d8de,
      dark: 0x2a2f35, inner: 0x4b535b, deck: 0x8d959d, accent: 0xd7393e
    }
  },
  graphite: {
    label: '哑光黑',
    swatch: '#3b4148',
    colors: {
      body: 0x3f454c, frame: 0x343a41, rail: 0x565d64, steel: 0x9aa2aa,
      dark: 0x1a1d21, inner: 0x30363d, deck: 0x4e585f, accent: 0xd7393e
    }
  },
  blue: {
    label: '工业蓝',
    swatch: '#2c6199',
    colors: {
      body: 0x2c6199, frame: 0x27527e, rail: 0x3d6f9e, steel: 0xa8bcd0,
      dark: 0x18232e, inner: 0x33465c, deck: 0x5c7288, accent: 0xd7393e
    }
  },
  red: {
    label: '警示红',
    swatch: '#a32c31',
    colors: {
      body: 0x8a2b2e, frame: 0x752326, rail: 0x87322f, steel: 0xb9a9a3,
      dark: 0x211819, inner: 0x3a2325, deck: 0x5c3f40, accent: 0x2b2f34
    }
  }
};

export const defaultColorway = 'std';

export function hasColorway(id) {
  return Object.hasOwn(COLORWAYS, id);
}

export function colorwayList() {
  return Object.entries(COLORWAYS).map(([id, c]) => ({ id, label: c.label, swatch: c.swatch }));
}

/* ---------------- 角色登记 ---------------- */

/**
 * 登记材质的涂装角色，并快照当前颜色作为基准。
 * 重复调用是安全的（只登记第一次）。
 */
export function tagPaint(material, role) {
  if (!material || !role) return material;
  if (!material.userData) material.userData = {};
  if (!material.userData.paint) {
    material.userData.paint = { role, base: material.color.toArray() };
  }
  return material;
}

/* ---------------- 应用 ---------------- */

const factorsCache = new Map();

function factorsFor(id) {
  const hit = factorsCache.get(id);
  if (hit) return hit;

  const scheme = COLORWAYS[id] || COLORWAYS[defaultColorway];
  const factors = {};
  for (const role of PAINT_ROLES) {
    const target = new THREE.Color(scheme.colors[role] ?? BASE[role]);
    const base = new THREE.Color(BASE[role]);
    const ratio = (t, b) => THREE.MathUtils.clamp(t / Math.max(b, 1e-4), 0.04, 6);
    factors[role] = [ratio(target.r, base.r), ratio(target.g, base.g), ratio(target.b, base.b)];
  }
  factorsCache.set(id, factors);
  return factors;
}

function paintMaterial(mat, factors) {
  const paint = mat && mat.userData && mat.userData.paint;
  if (!paint) return;
  const f = factors[paint.role];
  if (!f) return;
  const [r, g, b] = paint.base;
  // 内部按线性色彩空间存储，直接写回线性值
  const color = mat.color;
  if (!color) return;
  color.setRGB(
    Math.min(1, r * f[0]),
    Math.min(1, g * f[1]),
    Math.min(1, b * f[2])
  );
}

/**
 * 对一棵子树应用配色。传产品根节点即可；
 * 共享材质（机架/型材/不锈钢）也会被一起改，因为同一时刻只有一个产品在场景里。
 */
export function applyColorway(root, id) {
  if (!root) return false;
  const factors = factorsFor(id);
  const seen = new Set();

  root.traverse((object) => {
    if (!object.isMesh && !object.isInstancedMesh) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const mat of materials) {
      if (!mat || seen.has(mat)) continue;
      seen.add(mat);
      paintMaterial(mat, factors);
    }
  });

  return seen.size > 0;
}
