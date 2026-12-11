/**
 * 共享材质库
 * ---------------------------------------------------------------
 * 所有材质基于程序化 PBR 贴图，统一控制：
 *  - envMapIntensity：金属反光强度
 *  - normalScale：法线强度
 *  - 粗糙度由贴图驱动，避免塑料感
 */
import * as THREE from 'three';
import { surfaces, retexture, labelTexture, addressLabelTexture } from './textures.js';
import { tagPaint } from './colorway.js';

let built = null;

function std(opts) {
  const mat = new THREE.MeshStandardMaterial(opts);
  mat.envMapIntensity = opts.envMapIntensity ?? 1;
  return mat;
}

function withSurface(base, family, { repeat = [1, 1], normalScale = 0.9, aoIntensity = 0.5 } = {}) {
  const tex = retexture(family, repeat);
  return std({
    ...base,
    map: tex.map,
    roughnessMap: tex.roughnessMap,
    normalMap: tex.normalMap,
    aoMap: tex.aoMap,
    aoMapIntensity: aoIntensity,
    normalScale: new THREE.Vector2(normalScale, normalScale)
  });
}

/* 输送皮带：织物芯 + 横向挡条 */
function beltTextures(repeat = [12, 1]) {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#20242a';
  ctx.fillRect(0, 0, size, size);

  // 织物底纹
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 16;
    img.data[i] = 32 + n;
    img.data[i + 1] = 35 + n;
    img.data[i + 2] = 40 + n;
  }
  ctx.putImageData(img, 0, 0);

  // 横向加强筋
  for (let x = 0; x < size; x += 32) {
    ctx.fillStyle = 'rgba(120,132,146,0.16)';
    ctx.fillRect(x, 0, 3, size);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(x + 3, 0, 2, size);
  }
  // 边缘包边
  ctx.fillStyle = 'rgba(10,12,15,0.85)';
  ctx.fillRect(0, 0, size, 5);
  ctx.fillRect(0, size - 5, size, 5);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.anisotropy = 8;
  return map;
}

export function getMaterials() {
  if (built) return built;

  const brushed = surfaces.brushed();
  const brushedFine = surfaces.brushedFine();
  const steelBody = surfaces.steelBody();
  const frameCoat = surfaces.frameCoat();
  const accentCoat = surfaces.accentCoat();
  const rubber = surfaces.rubber();
  const kraft = surfaces.kraft();
  const profile = surfaces.profile();
  const hazard = surfaces.hazard();

  const M = {
    /* 机架：深石墨色粉末喷涂 */
    frame: withSurface(
      { color: 0xc2c9d1, metalness: 0.32, roughness: 1 },
      frameCoat,
      { repeat: [2, 2], normalScale: 0.55, aoIntensity: 0.4 }
    ),
    frameDark: withSurface(
      { color: 0x969ea8, metalness: 0.28, roughness: 1 },
      frameCoat,
      { repeat: [2, 2], normalScale: 0.55 }
    ),
    /* 铝型材：T 型槽 */
    rail: withSurface(
      { color: 0xb9c2cc, metalness: 0.86, roughness: 0.4, envMapIntensity: 1.15 },
      profile,
      { repeat: [1, 1], normalScale: 1.0 }
    ),
    /* 不锈钢 / 冷轧板 */
    steel: withSurface(
      { color: 0xc8d0d8, metalness: 0.95, roughness: 0.32, envMapIntensity: 1.25 },
      brushed,
      { repeat: [2, 1], normalScale: 0.6 }
    ),
    steelDark: withSurface(
      { color: 0x9aa3ad, metalness: 0.92, roughness: 0.42, envMapIntensity: 1.1 },
      brushedFine,
      { repeat: [2, 1], normalScale: 0.6 }
    ),
    /* 镀铬小件 */
    chrome: std({ color: 0xdfe6ee, metalness: 1, roughness: 0.14, envMapIntensity: 1.4 }),
    /* 铝阳极氧化 */
    alu: withSurface(
      { color: 0xbcc5cf, metalness: 0.9, roughness: 0.35, envMapIntensity: 1.2 },
      brushedFine,
      { repeat: [1, 1], normalScale: 0.75 }
    ),
    /* 滚筒包胶 */
    rubber: withSurface(
      { color: 0x33373d, metalness: 0.04, roughness: 1, envMapIntensity: 0.6 },
      rubber,
      { repeat: [4, 2], normalScale: 1.1 }
    ),
    blackPlastic: std({ color: 0x1b1e23, metalness: 0.12, roughness: 0.62, envMapIntensity: 0.7 }),
    /* 皮带 */
    belt: std({
      color: 0xffffff,
      metalness: 0.1,
      roughness: 0.82,
      map: beltTextures([14, 1]),
      envMapIntensity: 0.5
    }),
    /* 工件木托 */
    pallet: withSurface(
      { color: 0x6e7f90, metalness: 0.35, roughness: 0.72 },
      steelBody,
      { repeat: [1, 1], normalScale: 0.5 }
    ),
    /* 纸箱 */
    carton: withSurface(
      { color: 0xffffff, metalness: 0, roughness: 1, envMapIntensity: 0.55 },
      kraft,
      { repeat: [1, 1], normalScale: 0.9, aoIntensity: 0.7 }
    ),
    /* 警示红 */
    accent: withSurface(
      { color: 0xd7393e, metalness: 0.25, roughness: 1, envMapIntensity: 0.9 },
      accentCoat,
      { repeat: [1, 1], normalScale: 0.5 }
    ),
    hazard: withSurface(
      { color: 0xffffff, metalness: 0.15, roughness: 1 },
      hazard,
      { repeat: [3, 1], normalScale: 0.6 }
    ),
    /* 发光件 */
    ledGreen: std({ color: 0x0d3a20, emissive: 0x36ff8f, emissiveIntensity: 2.4, roughness: 0.25, metalness: 0 }),
    ledRed: std({ color: 0x3a0d0d, emissive: 0xff3b30, emissiveIntensity: 2.0, roughness: 0.25, metalness: 0 }),
    ledAmber: std({ color: 0x3a2a05, emissive: 0xffb03a, emissiveIntensity: 2.6, roughness: 0.25, metalness: 0 }),
    lens: std({
      color: 0x0a1418, metalness: 0.1, roughness: 0.06,
      transparent: true, opacity: 0.72, envMapIntensity: 2.0
    }),
    /* 内部暗腔 */
    inner: withSurface(
      { color: 0x3a414a, metalness: 0.5, roughness: 0.9 },
      steelBody,
      { repeat: [2, 2], normalScale: 0.5 }
    ),
    /* 铭牌 / 标签 */
    plate: std({
      color: 0xffffff,
      metalness: 0.25,
      roughness: 0.38,
      map: labelTexture(
        [{ text: 'NE · GSQ' }, { text: 'MODULAR ROLLER CONVEYOR' }, { text: 'S/N 2026-0417   ·   150 kg/m' }],
        { width: 512, height: 220 }
      ),
      envMapIntensity: 0.8
    }),
    addressLabel: std({
      color: 0xffffff, metalness: 0, roughness: 0.86,
      map: addressLabelTexture()
    })
  };

  M.railInterior = M.rail.clone();
  M.railInterior.color.setHex(0x7d8791);

  /* 涂装角色登记：切换「设备配色」时只改这些材质的 color */
  const paintRoles = {
    frame: 'frame',
    frameDark: 'frame',
    rail: 'rail',
    railInterior: 'rail',
    alu: 'rail',
    steel: 'steel',
    steelDark: 'steel',
    inner: 'inner',
    accent: 'accent',
    blackPlastic: 'dark'
  };
  for (const [key, role] of Object.entries(paintRoles)) {
    if (M[key]) tagPaint(M[key], role);
  }

  built = M;
  return M;
}

/** 克隆材质并替换贴图 repeat，用于长条零件的纹理比例 */
export function cloneWithRepeat(material, family, repeat, extra = {}) {
  const tex = retexture(family, repeat);
  const mat = material.clone();
  mat.map = tex.map;
  mat.roughnessMap = tex.roughnessMap;
  mat.normalMap = tex.normalMap;
  mat.aoMap = tex.aoMap;
  Object.assign(mat, extra);
  mat.__owned = true;
  return mat;
}

export { surfaces };
