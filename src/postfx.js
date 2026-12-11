/**
 * 电影感后处理管线
 * ---------------------------------------------------------------
 *  RenderPass(MSAA) → SSAO → Bloom(HDR) → OutputPass(ACES 色调映射) → Grade(调色)
 *
 *  · Bloom 在线性 HDR 空间做阈值提取 + 三级高斯模糊，避免高光直接烧白
 *  · OutputPass 用 ACES filmic 曲线压高光，保证「不曝光」
 *  · Grade 负责暗角、锐化、分离色调、胶片颗粒与抖动，出片质感
 */
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/* ---------------- Bloom ---------------- */

const QUAD_VERT = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const BRIGHT_FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uTexel;
  uniform float uThreshold;
  uniform float uSoftKnee;
  varying vec2 vUv;

  void main() {
    vec3 c = vec3(0.0);
    c += texture2D(tDiffuse, vUv + vec2(-1.0, -1.0) * uTexel).rgb;
    c += texture2D(tDiffuse, vUv + vec2( 1.0, -1.0) * uTexel).rgb;
    c += texture2D(tDiffuse, vUv + vec2(-1.0,  1.0) * uTexel).rgb;
    c += texture2D(tDiffuse, vUv + vec2( 1.0,  1.0) * uTexel).rgb;
    c *= 0.25;

    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    float knee = max(0.0, uThreshold * uSoftKnee);
    float weight = smoothstep(uThreshold - knee, uThreshold + knee, lum);
    gl_FragColor = vec4(c * weight, 1.0);
  }
`;

const BLUR_FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uDirection;
  varying vec2 vUv;

  const float W0 = 0.2270270270;
  const float W1 = 0.1945945946;
  const float W2 = 0.1216216216;
  const float W3 = 0.0540540541;
  const float W4 = 0.0162162162;

  void main() {
    vec3 sum = texture2D(tDiffuse, vUv).rgb * W0;

    sum += texture2D(tDiffuse, vUv + uDirection * 1.0).rgb * W1;
    sum += texture2D(tDiffuse, vUv - uDirection * 1.0).rgb * W1;
    sum += texture2D(tDiffuse, vUv + uDirection * 2.0).rgb * W2;
    sum += texture2D(tDiffuse, vUv - uDirection * 2.0).rgb * W2;
    sum += texture2D(tDiffuse, vUv + uDirection * 3.0).rgb * W3;
    sum += texture2D(tDiffuse, vUv - uDirection * 3.0).rgb * W3;
    sum += texture2D(tDiffuse, vUv + uDirection * 4.0).rgb * W4;
    sum += texture2D(tDiffuse, vUv - uDirection * 4.0).rgb * W4;

    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = /* glsl */`
  uniform sampler2D tBase;
  uniform sampler2D tBloom1;
  uniform sampler2D tBloom2;
  uniform sampler2D tBloom3;
  uniform float uStrength;
  varying vec2 vUv;

  void main() {
    vec3 base = texture2D(tBase, vUv).rgb;
    vec3 bloom = texture2D(tBloom1, vUv).rgb * 0.55
               + texture2D(tBloom2, vUv).rgb * 0.32
               + texture2D(tBloom3, vUv).rgb * 0.22;
    gl_FragColor = vec4(base + bloom * uStrength, 1.0);
  }
`;

function makeTarget(scale) {
  const rt = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false
  });
  rt.texture.name = 'bloom';
  rt.userData = { scale };
  return rt;
}

class BloomPass extends Pass {
  constructor({ strength = 0.16, threshold = 1.05, softKnee = 0.6 } = {}) {
    super();
    this.needsSwap = true;
    this.strength = strength;
    this.threshold = threshold;
    this.softKnee = softKnee;

    this.rt = [
      makeTarget(0.5), makeTarget(0.5),
      makeTarget(0.25), makeTarget(0.25),
      makeTarget(0.125), makeTarget(0.125)
    ];

    this.brightMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uTexel: { value: new THREE.Vector2() },
        uThreshold: { value: threshold },
        uSoftKnee: { value: softKnee }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: BRIGHT_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.blurMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null },
        uDirection: { value: new THREE.Vector2() }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: BLUR_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      uniforms: {
        tBase: { value: null },
        tBloom1: { value: null },
        tBloom2: { value: null },
        tBloom3: { value: null },
        uStrength: { value: strength }
      },
      vertexShader: QUAD_VERT,
      fragmentShader: COMPOSITE_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });

    this.quad = new FullScreenQuad(this.brightMaterial);
  }

  setSize(width, height) {
    for (const rt of this.rt) {
      const s = rt.userData.scale;
      rt.setSize(Math.max(1, Math.round(width * s)), Math.max(1, Math.round(height * s)));
    }
  }

  _draw(renderer, material, target) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  _blur(renderer, source, target, temp, texel) {
    const b = this.blurMaterial.uniforms;
    b.tDiffuse.value = source.texture;
    b.uDirection.value.set(texel.x, 0);
    this._draw(renderer, this.blurMaterial, temp);
    b.tDiffuse.value = temp.texture;
    b.uDirection.value.set(0, texel.y);
    this._draw(renderer, this.blurMaterial, target);
  }

  render(renderer, writeBuffer, readBuffer) {
    const [h0, h1, q0, q1, e0, e1] = this.rt;

    const bright = this.brightMaterial.uniforms;
    bright.tDiffuse.value = readBuffer.texture;
    bright.uTexel.value.set(1 / readBuffer.width, 1 / readBuffer.height);
    bright.uThreshold.value = this.threshold;
    this._draw(renderer, this.brightMaterial, h0);

    this._blur(renderer, h0, h0, h1, new THREE.Vector2(1 / h0.width, 1 / h0.height));

    this._blur(renderer, h0, q0, q1, new THREE.Vector2(1 / q0.width, 1 / q0.height));
    this._blur(renderer, q0, e0, e1, new THREE.Vector2(1 / e0.width, 1 / e0.height));

    const comp = this.compositeMaterial.uniforms;
    comp.tBase.value = readBuffer.texture;
    comp.tBloom1.value = h0.texture;
    comp.tBloom2.value = q0.texture;
    comp.tBloom3.value = e0.texture;
    comp.uStrength.value = this.strength;

    if (this.renderToScreen) {
      this._draw(renderer, this.compositeMaterial, null);
    } else {
      this._draw(renderer, this.compositeMaterial, writeBuffer);
    }
  }

  dispose() {
    for (const rt of this.rt) rt.dispose();
    this.brightMaterial.dispose();
    this.blurMaterial.dispose();
    this.compositeMaterial.dispose();
    this.quad.dispose();
  }
}

/* ---------------- 调色 ---------------- */

const GRADE_FRAG = /* glsl */`
  uniform sampler2D tDiffuse;
  uniform vec2 uResolution;
  uniform float uTime;
  uniform float uVignette;
  uniform float uGrain;
  uniform float uAberration;
  uniform float uSharpen;
  uniform float uContrast;
  uniform float uSaturation;
  uniform vec3 uShadowTint;
  uniform vec3 uHighlightTint;
  uniform float uFade;
  varying vec2 vUv;

  float hash12(vec2 p) {
    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
    p3 += dot(p3, p3.yzx + 33.33);
    return fract((p3.x + p3.y) * p3.z);
  }

  vec3 sampleRgb(vec2 uv) {
    return texture2D(tDiffuse, uv).rgb;
  }

  void main() {
    vec2 center = vUv - 0.5;
    float r2 = dot(center, center);

    // 色差：越靠边缘越明显，模拟真实镜头
    vec2 shift = center * uAberration * r2 * 0.012;
    vec3 color;
    color.r = sampleRgb(vUv - shift).r;
    color.g = sampleRgb(vUv).g;
    color.b = sampleRgb(vUv + shift).b;

    // 清晰度：四邻域反锐化，提亮边缘金属感
    if (uSharpen > 0.001) {
      vec2 texel = 1.0 / uResolution;
      vec3 blur = sampleRgb(vUv + vec2(texel.x, 0.0))
                + sampleRgb(vUv - vec2(texel.x, 0.0))
                + sampleRgb(vUv + vec2(0.0, texel.y))
                + sampleRgb(vUv - vec2(0.0, texel.y));
      blur *= 0.25;
      color += (color - blur) * uSharpen;
    }

    // 对比与饱和
    color = (color - 0.5) * uContrast + 0.5;
    // 压黑位，去掉灰雾感
    color = (color - 0.012) / 0.988;
    color = max(color, 0.0);
    float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luma), color, uSaturation);

    // 分离色调：暗部偏冷、亮部偏暖
    float shadowMask = 1.0 - smoothstep(0.0, 0.55, luma);
    float highMask = smoothstep(0.45, 1.0, luma);
    color += uShadowTint * shadowMask * 0.5;
    color += uHighlightTint * highMask * 0.5;

    // 轻微提亮暗部（避免死黑）
    color = color * (1.0 - uFade) + vec3(uFade * 0.5);

    // 暗角
    float vignette = smoothstep(0.85, 0.15, length(center) * 1.35);
    color *= mix(1.0, vignette, uVignette);

    // 胶片颗粒
    float grain = hash12(vUv * uResolution + fract(uTime) * 371.0) - 0.5;
    color += grain * uGrain * (0.35 + 0.65 * (1.0 - luma));

    // 抖动，消除 8bit 色带
    color += (hash12(vUv * uResolution * 1.37 + 17.0) - 0.5) / 255.0;

    gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
  }
`;

class GradePass extends Pass {
  constructor() {
    super();
    this.uniforms = {
      tDiffuse: { value: null },
      uResolution: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uVignette: { value: 0.42 },
      uGrain: { value: 0.022 },
      uAberration: { value: 0.5 },
      uSharpen: { value: 0.5 },
      uContrast: { value: 1.1 },
      uSaturation: { value: 1.06 },
      uShadowTint: { value: new THREE.Vector3(-0.012, 0.001, 0.02) },
      uHighlightTint: { value: new THREE.Vector3(0.016, 0.008, -0.01) },
      uFade: { value: 0.004 }
    };
    this.material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: QUAD_VERT,
      fragmentShader: GRADE_FRAG,
      depthTest: false,
      depthWrite: false,
      toneMapped: false
    });
    this.quad = new FullScreenQuad(this.material);
  }

  setSize(width, height) {
    this.uniforms.uResolution.value.set(width, height);
  }

  render(renderer, writeBuffer, readBuffer, deltaTime = 0) {
    this.uniforms.tDiffuse.value = readBuffer.texture;
    this.uniforms.uTime.value += deltaTime;
    if (this.renderToScreen) {
      renderer.setRenderTarget(null);
      this.quad.render(renderer);
    } else {
      renderer.setRenderTarget(writeBuffer);
      this.quad.render(renderer);
    }
  }

  dispose() {
    this.material.dispose();
    this.quad.dispose();
  }
}

/* ---------------- 组装 ---------------- */

export function createPostFX(renderer, scene, camera, { pixelRatio = 1 } = {}) {
  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(pixelRatio);
  composer.renderTarget1.samples = 2;
  composer.renderTarget2.samples = 2;

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const ao = new SSAOPass(scene, camera, 1, 1, 32);
  ao.kernelRadius = 0.32;
  ao.minDistance = 0.0008;
  ao.maxDistance = 0.04;
  ao.output = 0;
  composer.addPass(ao);

  const bloom = new BloomPass({ strength: 0.13, threshold: 1.35, softKnee: 0.55 });
  composer.addPass(bloom);

  const output = new OutputPass();
  composer.addPass(output);

  const grade = new GradePass();
  composer.addPass(grade);

  let aoScale = 0.6;
  let lastW = 1;
  let lastH = 1;

  function setSize(width, height) {
    lastW = width;
    lastH = height;
    composer.setPixelRatio(pixelRatio);
    composer.setSize(width, height);
    const w = Math.max(1, Math.round(width * pixelRatio * aoScale));
    const h = Math.max(1, Math.round(height * pixelRatio * aoScale));
    ao.setSize(w, h);
    ao.ssaoMaterial.uniforms.cameraProjectionMatrix.value.copy(camera.projectionMatrix);
    ao.ssaoMaterial.uniforms.cameraInverseProjectionMatrix.value.copy(camera.projectionMatrixInverse);
  }

  function setPixelRatio(value) {
    pixelRatio = value;
    setSize(lastW, lastH);
  }

  return {
    composer,
    ao,
    bloom,
    grade,
    setSize,
    setPixelRatio,
    get pixelRatio() { return pixelRatio; },
    render(dt) {
      composer.render(dt);
    }
  };
}
