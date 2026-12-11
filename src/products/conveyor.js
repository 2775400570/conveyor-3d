/**
 * 辊轮 / 皮带 / 顶置链 输送线
 * ---------------------------------------------------------------
 * 参数化程序建模，全部零件带圆角与倒角，保证边缘高光；
 * 结构包含：铝型材侧梁、精密滚轮、横撑、可调支腿、斜撑、
 * 驱动单元（齿轮箱 + 散热筋电机 + 链罩）、到位检测、线缆、
 * 护栏、铭牌与工件。
 */
import * as THREE from 'three';
import { getMaterials, surfaces, cloneWithRepeat } from '../lib/materials.js';
import {
  roundedBox,
  cylinder,
  rollerGeometry,
  boltGeometry,
  Batch,
  tubeBetween
} from '../lib/geometry.js';

const ROUND = 0.0045;

const railCache = new Map();
function railMaterialFor(length) {
  const key = length.toFixed(1);
  const hit = railCache.get(key);
  if (hit) return hit;
  const mat = cloneWithRepeat(
    getMaterials().rail,
    surfaces.profile(),
    [Math.max(1, Math.round(length / 0.45)), 1],
    { normalScale: new THREE.Vector2(1, 1) }
  );
  railCache.set(key, mat);
  if (railCache.size > 8) railCache.delete(railCache.keys().next().value);
  return mat;
}

const beltCache = new Map();
function beltMaterialFor(length) {
  const key = length.toFixed(1);
  const hit = beltCache.get(key);
  if (hit) return hit;
  const mat = getMaterials().belt.clone();
  if (mat.map) {
    mat.map = mat.map.clone();
    mat.map.repeat.set(Math.max(2, length * 1.8), 1);
    mat.map.needsUpdate = true;
  }
  mat.__owned = true;
  beltCache.set(key, mat);
  if (beltCache.size > 8) beltCache.delete(beltCache.keys().next().value);
  return mat;
}

function part(w, h, d, material, x, y, z, round = ROUND) {
  const mesh = new THREE.Mesh(roundedBox(w, h, d, Math.min(round, Math.min(w, h, d) * 0.45), 3), material);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildConveyor(cfg) {
  const M = getMaterials();
  const group = new THREE.Group();
  group.name = 'conveyor';

  const L = cfg.length;
  const W = cfg.width;
  const topY = cfg.height;
  const half = L / 2;
  const media = cfg.product;

  const ROLLER_R = 0.032;
  const RAIL_H = 0.135;
  const RAIL_T = 0.05;
  const railZ = W / 2 + 0.038;
  const railY = topY - 0.012 - RAIL_H / 2;
  const legTop = railY - RAIL_H / 2;
  const railMat = railMaterialFor(L);

  /* ---------------- 侧梁 ---------------- */
  for (const s of [-1, 1]) {
    const z = s * railZ;
    group.add(part(L, RAIL_H, RAIL_T, railMat, 0, railY, z, 0.005));
    // 下翼缘凹槽
    group.add(part(L, 0.018, RAIL_T * 0.72, M.railInterior, 0, railY - RAIL_H / 2 - 0.006, z, 0.002));
    // 端盖
    for (const e of [-1, 1]) {
      group.add(part(0.016, RAIL_H + 0.006, RAIL_T + 0.006, M.frameDark, e * (half + 0.006), railY, z, 0.002));
    }
    // 梁顶装饰棱
    group.add(part(L, 0.008, 0.012, M.alu, 0, railY + RAIL_H / 2 + 0.002, z, 0.0025));
  }

  /* ---------------- 横撑 ---------------- */
  const crossCount = Math.max(2, Math.round(L / 0.62));
  for (let i = 0; i <= crossCount; i++) {
    const x = -half + 0.12 + (i * (L - 0.24)) / crossCount;
    group.add(part(0.05, 0.075, W + 0.02, M.frame, x, railY - 0.012, 0, 0.003));
  }

  /* ---------------- 滚轮 / 皮带 / 链条 ---------------- */
  let rollerMesh = null;
  let rollerPositions = null;
  let beltMesh = null;
  let chainLinks = null;

  if (media === 'roller' || media === 'chain') {
    const pitch = cfg.pitch;
    const count = Math.max(3, Math.floor(L / pitch));
    const geo = rollerGeometry(W + 0.02, ROLLER_R);
    rollerMesh = new THREE.InstancedMesh(geo, M.steel, count);
    rollerMesh.castShadow = true;
    rollerMesh.receiveShadow = true;
    rollerPositions = new Float32Array(count);
    const m4 = new THREE.Matrix4();
    for (let i = 0; i < count; i++) {
      const x = -half + pitch * 0.5 + i * pitch;
      rollerPositions[i] = x;
      m4.makeTranslation(x, topY - ROLLER_R, 0);
      rollerMesh.setMatrixAt(i, m4);
    }
    rollerMesh.instanceMatrix.needsUpdate = true;
    group.add(rollerMesh);

    // 轴端轴承座
    const ends = new Batch(cylinder(0.012, 0.02, 10), M.frameDark, 'bearings');
    for (let i = 0; i < count; i++) {
      for (const s of [-1, 1]) ends.add(rollerPositions[i], topY - ROLLER_R, s * (W / 2 + 0.012), Math.PI / 2, 0, 0);
    }
    const endMesh = ends.build({ castShadow: false });
    if (endMesh) group.add(endMesh);
  }

  if (media === 'belt') {
    const mat = beltMaterialFor(L);
    beltMesh = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.02, W + 0.004), mat);
    beltMesh.rotation.x = -Math.PI / 2;
    beltMesh.position.set(0, topY - 0.004, 0);
    beltMesh.receiveShadow = true;
    beltMesh.castShadow = true;
    group.add(beltMesh);

    // 皮带托板
    group.add(part(L - 0.04, 0.016, W - 0.02, M.steelDark, 0, topY - 0.016, 0, 0.003));
  }

  if (media === 'chain') {
    const chainMat = M.steelDark;
    const links = new Batch(roundedBox(0.062, 0.02, 0.055, 0.004, 2), chainMat, 'chain');
    for (let x = -half + 0.05; x < half - 0.02; x += 0.075) {
      for (const s of [-1, 1]) {
        links.add(x, topY - 0.008, s * (W / 2 - 0.062));
      }
    }
    chainLinks = links.build();
    if (chainLinks) group.add(chainLinks);
    group.add(part(L - 0.03, 0.012, W - 0.13, M.frameDark, 0, topY - 0.014, 0, 0.002));
  }

  /* ---------------- 支腿 ---------------- */
  const legCount = Math.max(2, Math.round(L / 1.45) + 1);
  const legXs = [];
  for (let i = 0; i < legCount; i++) {
    legXs.push(-half + 0.2 + (i * (L - 0.4)) / (legCount - 1));
  }
  const legH = legTop - 0.03;
  const boltBatch = new Batch(boltGeometry(0.019), M.chrome, 'bolts');
  const footBatch = new Batch(cylinder(0.026, 0.014, 14), M.frameDark, 'feet');

  legXs.forEach((x) => {
    for (const s of [-1, 1]) {
      const z = s * railZ;
      group.add(part(0.05, legH, 0.05, M.frame, x, legH / 2, z, 0.004));
      // 立柱顶部连接板
      group.add(part(0.075, 0.016, 0.065, M.frameDark, x, legH + 0.004, z, 0.002));
      // 可调地脚：螺杆 + 底盘
      const rod = new THREE.Mesh(cylinder(0.011, 0.05, 10), M.chrome);
      rod.position.set(x, 0.055, z);
      rod.castShadow = true;
      group.add(rod);
      footBatch.add(x, 0.014, z);
      // 锁紧螺母
      boltBatch.add(x, 0.075, z, Math.PI / 2, 0, 0, 1.6, 1.2, 1.6);
      // 角撑
      group.add(part(0.016, 0.09, 0.05, M.frameDark, x, legH - 0.05, z - s * 0.05, 0.002));
      boltBatch.add(x, legH - 0.02, z, 0, 0, Math.PI / 2);
    }
    // 左右腿横撑
    group.add(part(0.038, 0.038, W + 0.1, M.frame, x, legH * 0.34, 0, 0.003));
  });

  // 相邻支腿斜撑
  for (let i = 0; i < legXs.length - 1; i++) {
    const x0 = legXs[i];
    const x1 = legXs[i + 1];
    for (const s of [-1, 1]) {
      const z = s * (railZ + 0.0);
      const a = new THREE.Vector3(x0, 0.12, z);
      const b = new THREE.Vector3(x1, legTop - 0.12, z);
      if (i % 2 === 0) {
        group.add(tubeBetween(a, b, 0.013, M.frame, 8));
      } else {
        group.add(tubeBetween(b, a, 0.013, M.frame, 8));
      }
    }
  }

  const footMesh = footBatch.build();
  if (footMesh) group.add(footMesh);

  /* ---------------- 护栏 ---------------- */
  if (cfg.guide) {
    const guideMat = M.alu;
    for (const s of [-1, 1]) {
      const z = s * (railZ + 0.006);
      group.add(part(L - 0.1, 0.058, 0.012, guideMat, 0, topY + 0.088, z, 0.003));
      group.add(part(L - 0.1, 0.014, 0.03, guideMat, 0, topY + 0.122, z, 0.004));
      const n = Math.max(2, Math.round(L / 0.95));
      for (let i = 0; i <= n; i++) {
        const x = -half + 0.05 + (i * (L - 0.1)) / n;
        group.add(part(0.036, 0.086, 0.028, M.frameDark, x, topY + 0.046, z, 0.003));
        boltBatch.add(x, topY + 0.072, z + s * 0.016, 0, 0, 0, 0.7, 0.7, 0.7);
      }
    }
  }

  /* ---------------- 驱动单元 ---------------- */
  if (cfg.motor) {
    const sign = -1;
    const baseX = sign * (half - 0.55);
    const z = railZ + 0.075;
    const y = railY - 0.015;

    // 齿轮箱
    group.add(part(0.26, 0.26, 0.2, M.frame, baseX, y, z, 0.012));
    group.add(part(0.06, 0.2, 0.16, M.frameDark, baseX + 0.16, y, z, 0.008));
    // 电机筒体
    const motor = new THREE.Mesh(cylinder(0.075, 0.30, 28), M.steelBody || M.steel);
    motor.rotation.z = Math.PI / 2;
    motor.position.set(baseX - 0.24, y, z);
    motor.castShadow = true;
    motor.receiveShadow = true;
    group.add(motor);
    // 散热筋
    const fins = new Batch(cylinder(0.082, 0.006, 24), M.steelDark, 'fins');
    for (let i = 0; i < 12; i++) {
      fins.add(baseX - 0.12 - i * 0.021, y, z, 0, 0, Math.PI / 2);
    }
    const finMesh = fins.build({ castShadow: false });
    if (finMesh) group.add(finMesh);
    // 风扇罩
    const fan = new THREE.Mesh(cylinder(0.084, 0.035, 24), M.frameDark);
    fan.rotation.z = Math.PI / 2;
    fan.position.set(baseX - 0.4, y, z);
    group.add(fan);
    // 接线盒
    group.add(part(0.11, 0.07, 0.09, M.frame, baseX - 0.22, y + 0.1, z, 0.006));
    // 联轴器护罩
    const guard = part(0.2, 0.13, 0.06, M.accent, baseX - 0.02, y - 0.14, z - 0.02, 0.01);
    group.add(guard);
    // 链罩（沿侧梁延伸到第一根滚轮）
    group.add(part(0.36, 0.1, 0.045, M.frameDark, baseX + 0.26, y - 0.06, railZ + 0.035, 0.006));
  }

  /* ---------------- 到位检测 ---------------- */
  if (cfg.sensor) {
    const x = half - 0.42;
    const z = -(railZ + 0.02);
    group.add(part(0.03, 0.3, 0.03, M.frameDark, x, topY + 0.11, z, 0.003));
    group.add(part(0.05, 0.035, 0.07, M.frame, x, topY + 0.28, z + 0.03, 0.004));
    const body = new THREE.Mesh(roundedBox(0.045, 0.05, 0.075, 0.008, 3), M.blackPlastic);
    body.position.set(x, topY + 0.245, z + 0.035);
    body.castShadow = true;
    group.add(body);
    const lens = new THREE.Mesh(cylinder(0.012, 0.006, 14), M.lens);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(x, topY + 0.245, z + 0.075);
    group.add(lens);
    const led = new THREE.Mesh(cylinder(0.005, 0.004, 10), M.ledGreen);
    led.rotation.x = Math.PI / 2;
    led.position.set(x, topY + 0.272, z + 0.072);
    group.add(led);
  }

  /* ---------------- 线缆 ---------------- */
  const cableCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-half + 0.25, topY - 0.19, -(railZ - 0.01)),
    new THREE.Vector3(-half * 0.3, topY - 0.21, -(railZ - 0.012)),
    new THREE.Vector3(half * 0.4, topY - 0.2, -(railZ - 0.01)),
    new THREE.Vector3(half - 0.3, topY - 0.17, -(railZ + 0.02))
  ]);
  const cable = new THREE.Mesh(new THREE.TubeGeometry(cableCurve, 48, 0.008, 6, false), M.blackPlastic);
  cable.castShadow = true;
  group.add(cable);

  const airCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(half - 0.5, topY - 0.2, -(railZ - 0.03)),
    new THREE.Vector3(0, topY - 0.235, -(railZ - 0.036)),
    new THREE.Vector3(-half + 0.4, topY - 0.2, -(railZ - 0.03))
  ]);
  const air = new THREE.Mesh(
    new THREE.TubeGeometry(airCurve, 40, 0.006, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x1e5fae, metalness: 0.3, roughness: 0.5 })
  );
  air.castShadow = true;
  group.add(air);

  // 线缆固定夹
  const clips = new Batch(roundedBox(0.02, 0.03, 0.02, 0.004, 2), M.frameDark, 'clips');
  for (let x = -half + 0.4; x < half - 0.3; x += 0.75) {
    clips.add(x, topY - 0.2, -(railZ - 0.005));
  }
  const clipMesh = clips.build({ castShadow: false });
  if (clipMesh) group.add(clipMesh);

  /* ---------------- 铭牌 / 警示条 ---------------- */
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.104), M.plate);
  plate.position.set(-half * 0.45, railY + 0.006, railZ + RAIL_T / 2 - 0.001);
  plate.rotation.y = 0;
  group.add(plate);

  if (cfg.motor) {
    const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.05), M.hazard);
    decal.position.set(-half + 0.55, railY - RAIL_H / 2 - 0.02, railZ + RAIL_T / 2 + 0.001);
    group.add(decal);
  }

  /* ---------------- 工件 ---------------- */
  const movers = [];
  const spacing = Math.max(0.9, cfg.spacing);
  const cartonW = Math.min(0.5, W * 0.62);
  const cartonH = 0.3 + (cfg.load > 800 ? 0.08 : 0);
  const cartonD = Math.min(0.42, W * 0.52);
  const cargoCount = Math.max(2, Math.floor(L / spacing));

  for (let i = 0; i < cargoCount; i++) {
    const cargo = new THREE.Group();
    cargo.position.set(-half + 0.7 + i * spacing, topY, 0);
    group.add(cargo);
    movers.push(cargo);

    // 托盘
    for (const dx of [-cartonW * 0.42, 0, cartonW * 0.42]) {
      cargo.add(part(0.1, 0.02, cartonD + 0.04, M.pallet, dx, 0.01, 0, 0.003));
    }
    for (const dz of [-cartonD * 0.38, cartonD * 0.38]) {
      cargo.add(part(cartonW + 0.03, 0.016, 0.09, M.pallet, 0, 0.026, dz, 0.003));
    }
    cargo.add(part(cartonW + 0.02, 0.016, cartonD + 0.02, M.pallet, 0, 0.042, 0, 0.003));

    // 纸箱
    const box = new THREE.Mesh(
      roundedBox(cartonW, cartonH, cartonD, 0.008, 3),
      M.carton
    );
    box.position.set(0, 0.05 + cartonH / 2, 0);
    box.castShadow = true;
    box.receiveShadow = true;
    cargo.add(box);

    // 封箱胶带
    const tapeMat = new THREE.MeshStandardMaterial({
      color: 0xb9a87e, roughness: 0.55, metalness: 0.05, transparent: true, opacity: 0.9
    });
    const tape = new THREE.Mesh(new THREE.PlaneGeometry(cartonW * 0.24, cartonD + 0.002), tapeMat);
    tape.rotation.x = -Math.PI / 2;
    tape.position.set(0, 0.05 + cartonH + 0.0008, 0);
    cargo.add(tape);

    // 面单
    const label = new THREE.Mesh(new THREE.PlaneGeometry(cartonW * 0.34, cartonD * 0.4), M.addressLabel);
    label.position.set(cartonW * 0.16, 0.05 + cartonH * 0.62, cartonD / 2 + 0.0008);
    cargo.add(label);
  }

  /* ---------------- 动画 ---------------- */
  const spinQ = new THREE.Quaternion();
  const axis = new THREE.Vector3(0, 0, 1);
  const tmp = new THREE.Vector3();
  const mat4 = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  let angle = 0;
  let beltOffset = 0;

  function update(dt) {
    const speed = cfg.speed;

    if (rollerMesh) {
      angle -= (speed / ROLLER_R) * dt;
      spinQ.setFromAxisAngle(axis, angle);
      for (let i = 0; i < rollerPositions.length; i++) {
        tmp.set(rollerPositions[i], topY - ROLLER_R, 0);
        mat4.compose(tmp, spinQ, one);
        rollerMesh.setMatrixAt(i, mat4);
      }
      rollerMesh.instanceMatrix.needsUpdate = true;
    }

    if (beltMesh && beltMesh.material.map) {
      beltOffset -= (speed / Math.max(0.5, L)) * dt * 0.9;
      beltMesh.material.map.offset.x = beltOffset % 1;
    }

    const limit = half + 0.55;
    for (const mover of movers) {
      mover.position.x += speed * dt;
      if (mover.position.x > limit) mover.position.x = -limit - spacing * 0.8;
    }
  }

  return {
    group,
    update,
    fit: {
      span: Math.max(3.6, L * 1.02),
      ty: cfg.height * 0.62,
      hx: L / 2 + 0.55,
      hy: 0.66,
      hz: W / 2 + 0.42
    }
  };
}
