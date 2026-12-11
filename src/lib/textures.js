/**
 * 程序化 PBR 贴图库
 * ---------------------------------------------------------------
 * 全部贴图在运行时用 Canvas 生成，无外部资源依赖：
 *  - 可平铺（tileable）：值噪声采样周期化，法线图用环绕 Sobel 求导
 *  - 输出 color / roughness / normal / ao 四通道族
 *  - 共享 ImageData，按材质克隆 Texture 以独立控制 repeat
 */
import * as THREE from 'three';

let anisotropy = 8;
export function setAnisotropy(value) {
  anisotropy = Math.max(1, value || 1);
}

/* ---------------- 基础工具 ---------------- */

function hash(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** 可平铺的值噪声，period 为格点数 */
function valueNoise(seed, period) {
  const random = hash(seed);
  const grid = new Float32Array(period * period);
  for (let i = 0; i < grid.length; i++) grid[i] = random();
  const wrap = (n) => ((n % period) + period) % period;
  return (x, y) => {
    const fx = x * period;
    const fy = y * period;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const j0 = wrap(x0);
    const j1 = wrap(x0 + 1);
    const i0 = wrap(y0);
    const i1 = wrap(y0 + 1);
    const a = grid[i0 * period + j0];
    const b = grid[i0 * period + j1];
    const c = grid[i1 * period + j0];
    const d = grid[i1 * period + j1];
    return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy;
  };
}

function fbm(seed, octaves = 4, basePeriod = 4, gain = 0.5) {
  const layers = [];
  let amplitude = 1;
  let total = 0;
  for (let o = 0; o < octaves; o++) {
    layers.push({ noise: valueNoise(seed + o * 977, basePeriod * 2 ** o), amplitude });
    total += amplitude;
    amplitude *= gain;
  }
  return (x, y) => {
    let sum = 0;
    for (const layer of layers) sum += layer.noise(x, y) * layer.amplitude;
    return sum / total;
  };
}

/**
 * 逐像素生成一层表面，painter 负责写回 out 对象：
 *   out.r / out.g / out.b   0-255 颜色
 *   out.rough               0-255 粗糙度
 *   out.height              0-1 高度（用于生成法线）
 *   out.ao                  0-255 环境光遮蔽
 */
function paintSurface(size, painter) {
  const count = size * size;
  const color = new Uint8ClampedArray(count * 4);
  const rough = new Uint8ClampedArray(count * 4);
  const ao = new Uint8ClampedArray(count * 4);
  const height = new Float32Array(count);
  const out = { r: 128, g: 128, b: 128, rough: 140, height: 0.5, ao: 255 };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const p = i * 4;
      out.r = 128; out.g = 128; out.b = 128;
      out.rough = 140;
      out.height = 0.5;
      out.ao = 255;
      painter(x / size, y / size, i, out);
      color[p] = out.r; color[p + 1] = out.g; color[p + 2] = out.b; color[p + 3] = 255;
      rough[p] = out.rough; rough[p + 1] = out.rough; rough[p + 2] = out.rough; rough[p + 3] = 255;
      ao[p] = out.ao; ao[p + 1] = out.ao; ao[p + 2] = out.ao; ao[p + 3] = 255;
      height[i] = out.height;
    }
  }

  const normal = new Uint8ClampedArray(count * 4);
  const strength = size / 256;
  for (let y = 0; y < size; y++) {
    const up = ((y + 1) % size) * size;
    const down = ((y - 1 + size) % size) * size;
    const row = y * size;
    for (let x = 0; x < size; x++) {
      const left = (x - 1 + size) % size;
      const right = (x + 1) % size;
      const dx = (height[row + right] - height[row + left]) * strength;
      const dy = (height[up + x] - height[down + x]) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const p = (row + x) * 4;
      normal[p] = (-dx * inv * 0.5 + 0.5) * 255;
      normal[p + 1] = (dy * inv * 0.5 + 0.5) * 255;
      normal[p + 2] = inv * 255;
      normal[p + 3] = 255;
    }
  }

  return { size, color, rough, normal, ao };
}

function imageOf(size, data) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(size, size);
  image.data.set(data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function textureOf(canvas, { srgb = false, repeat = [1, 1] } = {}) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat[0], repeat[1]);
  map.anisotropy = anisotropy;
  map.needsUpdate = true;
  return map;
}

/** 把一层表面转换成可复用的纹理族 */
function toFamily(surface, repeat = [1, 1]) {
  const colorCanvas = imageOf(surface.size, surface.color);
  const roughCanvas = imageOf(surface.size, surface.rough);
  const normalCanvas = imageOf(surface.size, surface.normal);
  const aoCanvas = imageOf(surface.size, surface.ao);
  return {
    canvas: { color: colorCanvas, rough: roughCanvas, normal: normalCanvas, ao: aoCanvas },
    map: textureOf(colorCanvas, { srgb: true, repeat }),
    roughnessMap: textureOf(roughCanvas, { repeat }),
    normalMap: textureOf(normalCanvas, { repeat }),
    aoMap: textureOf(aoCanvas, { repeat })
  };
}

/** 克隆一组纹理并设置独立 repeat（共享 canvas，显存只多一份 Texture 对象） */
export function retexture(family, repeat = [1, 1]) {
  const clone = (tex) => {
    if (!tex) return null;
    const t = tex.clone();
    t.repeat.set(repeat[0], repeat[1]);
    t.needsUpdate = true;
    return t;
  };
  return {
    map: clone(family.map),
    roughnessMap: clone(family.roughnessMap),
    normalMap: clone(family.normalMap),
    aoMap: clone(family.aoMap)
  };
}

/* ---------------- 各表面定义 ---------------- */

const cache = new Map();

function family(name, build, repeat) {
  if (!cache.has(name)) cache.set(name, build());
  return toFamily(cache.get(name), repeat);
}

/* 拉丝金属：沿 U 方向的细长拉丝 + 轻微粗糙度起伏 */
function brushedSurface(size, seedBase) {
  const streak = valueNoise(seedBase, 96);
  const fine = valueNoise(seedBase + 91, 192);
  const blotch = fbm(seedBase + 311, 3, 3);
  return paintSurface(size, (u, v, i, out) => {
    const s = streak(u * 0.004, v) * 0.7 + fine(u * 0.02, v) * 0.3;
    const grain = streak(u, v);
    const tone = 168 + s * 46 + (grain - 0.5) * 9;
    const patch = blotch(u, v) - 0.5;
    out.r = tone + patch * 12;
    out.g = tone + 3 + patch * 12;
    out.b = tone + 10 + patch * 12;
    out.rough = 54 + s * 44 + patch * 26;
    out.height = 0.5 + (fine(u * 0.02, v) - 0.5) * 0.5 + (grain - 0.5) * 0.22;
    out.ao = 236 + grain * 18;
  });
}

/* 深色粉末喷涂：细砂面 */
function coatSurface(size, seedBase, base) {
  const grit = valueNoise(seedBase, 128);
  const coarse = fbm(seedBase + 41, 3, 4);
  return paintSurface(size, (u, v, i, out) => {
    const g = grit(u, v);
    const c = coarse(u, v) - 0.5;
    out.r = base[0] + c * 16 + (g - 0.5) * 10;
    out.g = base[1] + c * 16 + (g - 0.5) * 10;
    out.b = base[2] + c * 16 + (g - 0.5) * 10;
    out.rough = 132 + (g - 0.5) * 46 + c * 30;
    out.height = 0.5 + (g - 0.5) * 0.55;
    out.ao = 244 + g * 11;
  });
}

/* 橡胶：龟裂颗粒 */
function rubberSurface(size, seedBase) {
  const pebble = fbm(seedBase, 4, 24, 0.55);
  const fine = valueNoise(seedBase + 7, 160);
  return paintSurface(size, (u, v, i, out) => {
    const p = pebble(u, v);
    const dome = Math.sin(Math.min(1, p * 1.6) * Math.PI);
    out.r = 26 + p * 20;
    out.g = 27 + p * 20;
    out.b = 30 + p * 20;
    out.rough = 196 + dome * 40;
    out.height = 0.35 + dome * 0.5 + fine(u, v) * 0.1;
    out.ao = 210 + p * 40;
  });
}

/* 牛皮纸箱：纤维 + 瓦楞 */
function kraftSurface(size, seedBase) {
  const fiber = valueNoise(seedBase, 220);
  const fiber2 = valueNoise(seedBase + 13, 64);
  const stain = fbm(seedBase + 77, 4, 3);
  return paintSurface(size, (u, v, i, out) => {
    const flute = 0.5 + 0.5 * Math.sin(v * Math.PI * 2 * 34);
    const f = fiber(u, v);
    const s = stain(u, v);
    const tone = 150 + (f - 0.5) * 22 + (s - 0.5) * 30 + (fiber2(u, v) - 0.5) * 14;
    out.r = tone + 28;
    out.g = tone - 14;
    out.b = tone - 62;
    out.rough = 214 + (f - 0.5) * 26;
    out.height = 0.45 + (fiber2(u, v) - 0.5) * 0.5 + flute * 0.06;
    out.ao = 246 - (1 - s) * 12;
  });
}

/* 抛光混凝土地坪：大尺度色斑 + 收缩缝 + 磨损 */
function concreteSurface(size, seedBase, base) {  const cloud = fbm(seedBase, 5, 3, 0.55);
  const mid = fbm(seedBase + 91, 4, 9, 0.5);
  const grit = valueNoise(seedBase + 33, 256);
  return paintSurface(size, (u, v, i, out) => {
    const c = cloud(u, v);
    const m = mid(u, v);
    const g = grit(u, v);

    // 2×2 大板缝（周期化）
    const seamU = Math.min(Math.abs(u - 0.5), 0.5) * 2;
    const seamV = Math.min(Math.abs(v - 0.5), 0.5) * 2;
    const seam = Math.max(
      Math.max(0, 1 - Math.abs(u - 0.5) * 160),
      Math.max(0, 1 - Math.abs(v - 0.5) * 160)
    );
    const polish = 1 - seam;

    const tone = (c - 0.5) * 34 + (m - 0.5) * 22 + (g - 0.5) * 7 - seam * 26;
    out.r = base[0] + tone;
    out.g = base[1] + tone;
    out.b = base[2] + tone * 1.06;
    out.rough = (54 + (m - 0.5) * 46 + (g - 0.5) * 26 + seam * 90) * (0.72 + polish * 0.4);
    out.height = 0.5 + (m - 0.5) * 0.35 - seam * 0.55 + (g - 0.5) * 0.12;
    out.ao = 240 - seam * 70 + (c - 0.5) * 16;
  });
}

/* 铝型材：中央 T 型槽 */
function profileSurface(size) {
  const streak = valueNoise(4242, 120);
  return paintSurface(size, (u, v, i, out) => {
    const grain = streak(u * 0.01, v);
    const tone = 176 + (grain - 0.5) * 26;
    // 上下两条 T 型槽（沿 U 方向延伸）
    const groove = (center, width) => {
      const d = Math.abs(v - center);
      return Math.max(0, 1 - d / width);
    };
    const g1 = groove(0.27, 0.055);
    const g2 = groove(0.73, 0.055);
    const slot = Math.max(g1, g2);
    const lip = Math.max(groove(0.27, 0.075) - g1, groove(0.73, 0.075) - g2);
    out.r = tone - slot * 96 + lip * 26;
    out.g = tone - slot * 96 + lip * 26;
    out.b = tone + 6 - slot * 92 + lip * 26;
    out.rough = 46 + (grain - 0.5) * 22 + slot * 70;
    out.height = 0.56 - slot * 0.5 + lip * 0.22 + (grain - 0.5) * 0.1;
    out.ao = 250 - slot * 60;
  });
}

/* 危险警示斜纹 */
function hazardSurface(size) {
  const dirt = fbm(8181, 3, 5);
  return paintSurface(size, (u, v, i, out) => {
    const band = ((u + v) * 12) % 1;
    const stripe = band < 0.5 ? 1 : 0;
    const d = dirt(u, v);
    out.r = stripe ? 214 - d * 40 : 34 + d * 22;
    out.g = stripe ? 168 - d * 34 : 34 + d * 22;
    out.b = stripe ? 38 + d * 12 : 36 + d * 22;
    out.rough = 150 + (d - 0.5) * 40;
    out.height = 0.5 + stripe * 0.04;
    out.ao = 240;
  });
}

/* ---------------- 对外接口 ---------------- */

const SIZE = 256;

export const surfaces = {
  brushed: () => family('brushed', () => brushedSurface(256, 1337)),
  brushedFine: () => family('brushedFine', () => brushedSurface(256, 577)),
  steelBody: () => family('steelBody', () => coatSurface(256, 211, [150, 156, 164])),
  frameCoat: () => family('frameCoat', () => coatSurface(256, 907, [78, 84, 92])),
  accentCoat: () => family('accentCoat', () => coatSurface(256, 1201, [176, 38, 40])),
  rubber: () => family('rubber', () => rubberSurface(256, 313)),
  kraft: () => family('kraft', () => kraftSurface(256, 661)),
  concrete: () => family('concrete', () => concreteSurface(SIZE, 4241, [104, 106, 109])),
  concreteDark: () => family('concreteDark', () => concreteSurface(SIZE, 5311, [86, 89, 93])),
  profile: () => family('profile', () => profileSurface(256)),
  hazard: () => family('hazard', () => hazardSurface(128))
};

/* ---------------- 画布文字类贴图 ---------------- */

function textCanvas(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  draw(ctx, width, height);
  return canvas;
}

export function labelTexture(lines, { width = 512, height = 256, bg = '#f4f5f6', accent = '#c22b2e' } = {}) {
  const canvas = textCanvas(width, height, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, w * 0.055, h);
    ctx.strokeStyle = 'rgba(60,66,74,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.textBaseline = 'alphabetic';
    lines.forEach((line, i) => {
      ctx.fillStyle = i === 0 ? '#1b2027' : '#5c6672';
      ctx.font = i === 0
        ? `bold ${Math.round(h * 0.3)}px "Segoe UI", "Microsoft YaHei", sans-serif`
        : `${Math.round(h * 0.135)}px "Segoe UI", "Microsoft YaHei", sans-serif`;
      ctx.fillText(line.text || line, w * 0.11, h * (0.42 + i * 0.24));
    });
  });
  return textureOf(canvas, { srgb: true });
}

export function addressLabelTexture() {
  const canvas = textCanvas(256, 160, (ctx, w, h) => {
    ctx.fillStyle = '#f1efe8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#2b3138';
    ctx.fillRect(10, 10, 62, 62);
    ctx.fillStyle = '#f1efe8';
    for (let i = 0; i < 6; i++) {
      ctx.fillRect(18 + (i % 3) * 6, 16, 2 + (i % 3), 50);
      ctx.fillRect(18 + (i % 6) * 9, 16 + i * 8, 4, 2);
    }
    ctx.strokeStyle = '#3b424a';
    ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) {
      const y = 24 + i * 18;
      ctx.beginPath();
      ctx.moveTo(90, y);
      ctx.lineTo(90 + 40 + ((i * 37) % 120), y);
      ctx.stroke();
    }
  });
  return textureOf(canvas, { srgb: true });
}

/** 竖直渐变，用于体积光柱 / 光晕 */
export function gradientTexture({ stops = [[0, 'rgba(255,255,255,1)'], [1, 'rgba(255,255,255,0)']], width = 8, height = 256 } = {}) {
  const canvas = textCanvas(width, height, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    stops.forEach(([p, c]) => g.addColorStop(p, c));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const tex = textureOf(canvas, { srgb: true });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 径向柔光（接触阴影 / 地面衰减） */
export function radialTexture(size = 128, inner = 'rgba(0,0,0,0.85)', outer = 'rgba(0,0,0,0)') {
  const canvas = textCanvas(size, size, (ctx, w) => {
    const g = ctx.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  });
  const tex = textureOf(canvas, { srgb: true });
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/** 车线 / 地面导视条 */
export function laneTexture() {
  const canvas = textCanvas(256, 64, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#d8b31f';
    ctx.fillRect(0, 0, w, h);
    const wear = fbm(991, 4, 6);
    const img = ctx.getImageData(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const n = wear(x / w, y / h);
        const k = 0.55 + n * 0.55;
        img.data[i] *= k;
        img.data[i + 1] *= k;
        img.data[i + 2] *= k;
        img.data[i + 3] = n > 0.42 ? img.data[i + 3] : img.data[i + 3] * 0.25;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  const tex = textureOf(canvas, { srgb: true });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}
