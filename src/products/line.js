/**
 * 整线 · 输送线 + 高速线头部工位
 * ---------------------------------------------------------------
 * 实拍安装关系：输送线（头部即出料端）对接头部工位的进料层。
 *  - 输送线位于左侧，头部工位位于其出料端
 *  - 过渡段用无动力托辊桥接两段带面的高差
 *  - 相机包围盒按整线合成，视角自动拉远
 */
import * as THREE from 'three';
import { buildConveyor } from './conveyor.js';
import { buildHeadStation, HS } from './headstation.js';
import { getMaterials } from '../lib/materials.js';
import { roundedBox, Batch } from '../lib/geometry.js';

const GAP = 0.10;   // 输送线端面到头部工位内沿的间距

export function buildLine(cfg) {
  const M = getMaterials();
  const group = new THREE.Group();
  group.name = 'line';

  const L = cfg.length;
  const W = HS.W;
  const shift = -(GAP + W) / 2;

  const conveyor = buildConveyor(cfg);
  conveyor.group.position.set(shift, 0, 0);
  group.add(conveyor.group);

  const station = buildHeadStation(cfg);
  station.group.position.set(L / 2 + GAP / 2, 0, 0);
  group.add(station.group);

  /* ---------------- 过渡段：托辊桥 ---------------- */
  const bridge = new THREE.Group();
  const x0 = L / 2 - (GAP + W) / 2;          // 输送线端面
  const bx = x0 + GAP / 2;
  const beltY = HS.BELT[0];
  const bz = Math.max(0.2, cfg.width) * 0.5;

  bridge.add(new THREE.Mesh(
    roundedBox(GAP + 0.04, 0.012, cfg.width + 0.02, 0.003, 2),
    M.alu
  ));
  bridge.children[0].position.set(bx, beltY - 0.014, 0);
  bridge.children[0].receiveShadow = true;

  for (const sx of [-1, 1]) {
    bridge.add(new THREE.Mesh(
      roundedBox(GAP + 0.06, 0.035, 0.022, 0.004, 2),
      M.frameDark
    ));
    const side = bridge.children[bridge.children.length - 1];
    side.position.set(bx, beltY - 0.032, sx * (bz + 0.012));
    side.castShadow = true;
  }

  const rollerGeo = new THREE.CylinderGeometry(0.016, 0.016, cfg.width + 0.01, 12, 1, false);
  rollerGeo.rotateX(Math.PI / 2);
  const rollers = new THREE.InstancedMesh(rollerGeo, M.steel, 3);
  const m4 = new THREE.Matrix4();
  for (let i = 0; i < 3; i++) {
    m4.makeTranslation(bx - GAP / 2 + (i * GAP) / 2, beltY - 0.014, 0);
    rollers.setMatrixAt(i, m4);
  }
  rollers.instanceMatrix.needsUpdate = true;
  rollers.castShadow = true;
  bridge.add(rollers);

  // 桥接段立柱支腿
  const legs = new Batch(roundedBox(0.03, 1, 0.03, 0.004, 2), M.frame, 'line-legs');
  for (const sx of [-1, 1]) {
    legs.add(bx, (beltY - 0.05) / 2, sx * (bz + 0.012), 0, 0, 0, 1, beltY - 0.05, 1);
  }
  const legMesh = legs.build();
  if (legMesh) bridge.add(legMesh);

  group.add(bridge);

  /* ---------------- 合成 ---------------- */
  const total = L + GAP + W;

  return {
    group,
    update(dt) {
      conveyor.update(dt);
      station.update(dt);
    },
    fit: {
      span: total,
      ty: 0.92,
      hx: total / 2 + 0.15,
      hy: 1.24,
      hz: Math.max(cfg.width / 2 + 0.42, HS.D / 2 + 0.20)
    }
  };
}

export { GAP as LINE_GAP };
