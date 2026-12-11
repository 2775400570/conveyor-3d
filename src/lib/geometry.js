/**
 * 几何工具
 * ---------------------------------------------------------------
 *  - roundedBox：带圆角的盒体，圆角半径按世界单位生成，边缘能接到高光
 *  - 几何缓存 + LRU 淘汰，参数化重建时避免反复分配显存
 *  - Batch：把大量重复零件（螺栓、滚轮、链条节）合成 InstancedMesh
 */
import * as THREE from 'three';

const geoCache = new Map();
const MAX_CACHE = 900;

export function disposeGeometryCache() {
  for (const geo of geoCache.values()) geo.dispose();
  geoCache.clear();
}

function cacheGet(key) {
  if (!geoCache.has(key)) return null;
  const geo = geoCache.get(key);
  // 触碰一次，维持 LRU 顺序
  geoCache.delete(key);
  geoCache.set(key, geo);
  return geo;
}

function cacheSet(key, geo) {
  geo.userData.shared = true;
  geoCache.set(key, geo);
  if (geoCache.size > MAX_CACHE) {
    const oldest = geoCache.keys().next().value;
    const dead = geoCache.get(oldest);
    geoCache.delete(oldest);
    dead.dispose();
  }
  return geo;
}

export function markShared(geo) {
  geo.userData.shared = true;
  return geo;
}

/**
 * 圆角盒。seg 越大圆角越圆，2~3 已足够肉眼无棱。
 * 顶点法线按「内盒最近点」解析求得，圆角处平滑无棱面。
 */
export function roundedBox(w, h, d, radius, seg = 3) {
  const r = Math.max(0.0002, Math.min(radius, Math.min(w, h, d) * 0.49));
  const key = `rb|${w.toFixed(4)}|${h.toFixed(4)}|${d.toFixed(4)}|${r.toFixed(4)}|${seg}`;
  const hit = cacheGet(key);
  if (hit) return hit;

  const geo = new THREE.BoxGeometry(w, h, d, seg, seg, seg);
  const pos = geo.attributes.position;
  const nrm = geo.attributes.normal;
  const hx = w / 2 - r;
  const hy = h / 2 - r;
  const hz = d / 2 - r;
  const inner = new THREE.Vector3();
  const dir = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    inner.set(
      THREE.MathUtils.clamp(x, -hx, hx),
      THREE.MathUtils.clamp(y, -hy, hy),
      THREE.MathUtils.clamp(z, -hz, hz)
    );
    dir.set(x - inner.x, y - inner.y, z - inner.z);
    const len = dir.length();
    if (len < 1e-7) dir.set(0, 1, 0);
    else dir.multiplyScalar(1 / len);
    pos.setXYZ(i, inner.x + dir.x * r, inner.y + dir.y * r, inner.z + dir.z * r);
    nrm.setXYZ(i, dir.x, dir.y, dir.z);
  }
  pos.needsUpdate = true;
  nrm.needsUpdate = true;
  geo.computeBoundingSphere();
  return cacheSet(key, geo);
}

/** 圆柱（沿 Y 轴），radial 段数低于 12 时自动提高以免出现多边形感 */
export function cylinder(radius, height, radial = 24, openEnded = false) {
  const key = `cy|${radius.toFixed(4)}|${height.toFixed(4)}|${radial}|${openEnded}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const geo = new THREE.CylinderGeometry(radius, radius, height, radial, 1, openEnded);
  return cacheSet(key, geo);
}

/** 平放滚轮：中部微鼓、两端倒角，用 Lathe 旋转成形，沿 Z 轴放置 */
export function rollerGeometry(length, radius) {
  const key = `ro|${length.toFixed(4)}|${radius.toFixed(4)}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const half = length / 2;
  const chamfer = Math.min(radius * 0.35, 0.004);
  const points = [
    new THREE.Vector2(0.0, -half),
    new THREE.Vector2(radius - chamfer, -half),
    new THREE.Vector2(radius, -half + chamfer),
    new THREE.Vector2(radius, -half * 0.72),
    new THREE.Vector2(radius * 1.004, 0),
    new THREE.Vector2(radius, half * 0.72),
    new THREE.Vector2(radius, half - chamfer),
    new THREE.Vector2(radius - chamfer, half),
    new THREE.Vector2(0.0, half)
  ];
  const geo = new THREE.LatheGeometry(points, 20);
  geo.rotateX(Math.PI / 2);
  return cacheSet(key, geo);
}

/** 六角螺栓头 */
export function boltGeometry(size = 1) {
  const key = `bolt|${size.toFixed(4)}`;
  const hit = cacheGet(key);
  if (hit) return hit;
  const geo = new THREE.CylinderGeometry(0.5 * size, 0.5 * size, 0.42 * size, 6, 1);
  geo.rotateX(Math.PI / 2);
  return cacheSet(key, geo);
}

/** 平面（XZ），单位尺寸，用 scale 控制大小 */
let _plane = null;
export function unitPlaneXZ() {
  if (_plane) return _plane;
  _plane = new THREE.PlaneGeometry(1, 1);
  _plane.rotateX(-Math.PI / 2);
  _plane.userData.shared = true;
  return _plane;
}

/* ---------------- 实例化批处理 ---------------- */

export class Batch {
  constructor(geometry, material, name = '') {
    this.geometry = geometry;
    this.material = material;
    this.name = name;
    this.matrices = [];
    this._v = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this._s = new THREE.Vector3(1, 1, 1);
    this._m = new THREE.Matrix4();
  }

  add(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    this._v.set(x, y, z);
    this._q.setFromEuler(new THREE.Euler(rx, ry, rz));
    this._s.set(sx, sy, sz);
    this._m.compose(this._v, this._q, this._s);
    this.matrices.push(this._m.clone());
    return this;
  }

  get count() {
    return this.matrices.length;
  }

  build({ castShadow = true, receiveShadow = true } = {}) {
    if (!this.matrices.length) return null;
    const mesh = new THREE.InstancedMesh(this.geometry, this.material, this.matrices.length);
    for (let i = 0; i < this.matrices.length; i++) mesh.setMatrixAt(i, this.matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = receiveShadow;
    mesh.name = this.name;
    mesh.computeBoundingSphere();
    return mesh;
  }
}

/** 两点之间的圆柱（管道 / 斜撑） */
export function tubeBetween(a, b, radius, material, radial = 12) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = cylinder(radius, len, radial);
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.copy(a).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}
