// 배터리 캐릭터: 움직이는 전극 위를 걷는 18650 원통형 셀
import * as THREE from "three";

const stage = document.getElementById("stage");
const toggle = document.getElementById("toggle");
const legend = document.getElementById("legend");
const first = document.querySelector(".first");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

const birth = !still; // 탄생 장면 (움직임 줄이기를 켠 기기에서는 생략)

const COLOR = { copper: "#f8702a", foil: "#f79a62", graphite: "#20262a", cream: "#f5f1e8", steel: "#dfe4e6" };
const R = 1;
const WINDOW = { low: 0.24, high: 0.87, angle: 0.98, center: 0.12 };

const renderer = new THREE.WebGLRenderer({ canvas: stage, antialias: true, alpha: true });
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 60);
camera.position.set(0, 3.5, 13.5);
camera.lookAt(0, 2.05, 0);

// ── 조명: 금속에 비칠 스튜디오를 직접 만듭니다 ──
{
  const room = new THREE.Scene();
  const panel = (color, power, w, h, d, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }));
    m.position.set(x, y, z);
    room.add(m);
  };
  const shell = new THREE.Mesh(new THREE.BoxGeometry(24, 16, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color("#8d9698"), side: THREE.BackSide }));
  shell.position.y = 4;
  room.add(shell);
  panel("#fffaf2", 7, 9, 0.2, 7, 0, 11, 3);
  panel("#ffffff", 8, 0.3, 9, 3.2, -10, 4, 4);
  panel("#ffe9d6", 5, 0.3, 8, 1.6, 10, 4, 5);
  panel("#ffffff", 3, 4, 7, 0.3, 4, 4, 11.5);
  panel("#20262a", 1, 5, 10, 0.3, -3.4, 3, 11.6);
  panel("#3a4246", 1, 24, 0.3, 24, 0, -3.6, 0);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(room, 0.02).texture;
  scene.environmentIntensity = 0.82;
}
const key = new THREE.DirectionalLight("#fff4e6", 2.1);
key.castShadow = true;
key.shadow.mapSize.setScalar(1024);
key.shadow.radius = 7;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.03;
Object.assign(key.shadow.camera, { left: -4, right: 4, top: 5, bottom: -3, near: 1, far: 24 });
scene.add(key, key.target);

// ── 재질 ──
const steel = new THREE.MeshStandardMaterial({ color: COLOR.steel, metalness: 1, roughness: 0.18 });
const rubber = new THREE.MeshStandardMaterial({ color: COLOR.graphite, roughness: 0.4 });
const cream = new THREE.MeshStandardMaterial({ color: COLOR.cream, roughness: 0.55 });
const gloss = new THREE.MeshPhysicalMaterial({ color: "#14181b", roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04 });
const glint = new THREE.MeshBasicMaterial({ color: "#ffffff" });
const sleeve = new THREE.MeshPhysicalMaterial({ color: COLOR.copper, roughness: 0.36, metalness: 0.08, clearcoat: 0.85, clearcoatRoughness: 0.16 });
const can = new THREE.MeshStandardMaterial({ color: COLOR.steel, metalness: 1, roughness: 0.3, side: THREE.DoubleSide });

// 배 부분을 둥근 창 모양으로 여는 효과
const open = { value: 0 };
const charge = { value: 0 }; // 켜진 충전 칸 수 (0~4)
const glow = { value: 1 };
// 입과 배 창 사이의 충전 표시: 어두운 바탕에 연두색 칸 네 개
const GAUGE = `
  {
    vec2 g = vec2(atan(vSpot.x, vSpot.z), vSpot.y - 1.055);
    float px = fwidth(g.y) + 0.001;
    float plate = boxEdge(g, vec2(0.5, 0.108), 0.05);
    float nub = boxEdge(g - vec2(0.535, 0.0), vec2(0.022, 0.045), 0.015);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.012, 0.018, 0.02), 1.0 - smoothstep(0.0, px, min(plate, nub)));
    vec3 lime = vec3(0.33, 1.0, 0.035);
    for (int i = 0; i < 4; i++) {
      float on = smoothstep(0.0, 0.4, uCharge - float(i));
      float cell = boxEdge(g - vec2((float(i) - 1.5) * 0.237, 0.0), vec2(0.093, 0.07), 0.026);
      float inside = 1.0 - smoothstep(0.0, px, cell);
      diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.03, 0.05, 0.035), lime * 0.35, on), inside);
      totalEmissiveRadiance += lime * on * uGlow * (inside * (0.62 + 0.25 * smoothstep(-0.07, 0.0, -abs(g.y))) + (1.0 - inside) * 0.3 * exp(-max(cell, 0.0) * 13.0) * smoothstep(-0.01, 0.02, min(plate, nub)));
    }
  }`;
for (const material of [sleeve, can]) {
  material.customProgramCacheKey = () => (material === sleeve ? "sleeve" : "can");
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { uOpen: open, uCharge: charge, uGlow: glow });
    shader.vertexShader = shader.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vSpot;\nuniform float uOpen, uCharge, uGlow;\nfloat boxEdge(vec2 p, vec2 b, float r) { vec2 e = abs(p) - b + r; return length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - r; }")
      .replace("#include <color_fragment>", `#include <color_fragment>
        ${material === sleeve ? "diffuseColor.rgb *= mix(0.84, 1.1, smoothstep(0.0, 2.1, vSpot.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.91, 0.87, 0.78), smoothstep(2.112, 2.118, vSpot.y) * (1.0 - smoothstep(2.162, 2.168, vSpot.y)));" + GAUGE : ""}
        if (uOpen > 0.002) {
          vec2 q = vec2(atan(vSpot.x, vSpot.z) - ${WINDOW.center.toFixed(3)}, vSpot.y - ${((WINDOW.low + WINDOW.high) / 2).toFixed(3)});
          vec2 b = vec2(uOpen, ${((WINDOW.high - WINDOW.low) / 2).toFixed(3)});
          float corner = min(0.12, uOpen);
          vec2 e = abs(q) - b + corner;
          float edge = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0) - corner;
          if (edge < 0.0) discard;
          diffuseColor.rgb = mix(vec3(0.86, 0.88, 0.89), diffuseColor.rgb, smoothstep(0.026, 0.034, edge));
        }`);
  };
}

// ── 몸통 ──
function lathe(draw) {
  const path = new THREE.Path();
  draw(path);
  const points = [];
  for (const curve of path.curves) {
    const steps = curve.isLineCurve ? [0, 0.03, 0.97, 1] : Array.from({ length: 13 }, (_, i) => i / 12);
    for (const t of steps) {
      const p = curve.getPoint(t);
      if (!points.length || points.at(-1).distanceTo(p) > 1e-5) points.push(p);
    }
  }
  return new THREE.LatheGeometry(points, 96);
}
function add(parent, geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

const hero = new THREE.Group(); // 캐릭터 전체
const body = new THREE.Group(); // 몸통과 얼굴, 팔
hero.add(body);
scene.add(hero);

add(body, lathe((p) => {
  p.moveTo(0.001, 0); p.lineTo(0.84, 0); p.quadraticCurveTo(R, 0, R, 0.16);
  p.lineTo(R, 2.16); p.quadraticCurveTo(R, 2.2, 0.965, 2.2);
}), sleeve);
add(body, lathe((p) => { p.moveTo(0.965, 0.1); p.lineTo(0.965, 2.18); }), can).castShadow = false;
add(body, lathe((p) => {
  p.moveTo(0.965, 2.17); p.lineTo(0.965, 2.25);
  p.quadraticCurveTo(0.965, 2.3, 0.915, 2.32); p.quadraticCurveTo(0.87, 2.345, 0.915, 2.37);
  p.quadraticCurveTo(0.975, 2.39, 0.975, 2.45); p.lineTo(0.975, 2.53); p.quadraticCurveTo(0.975, 2.63, 0.87, 2.63);
  p.lineTo(0.72, 2.63); p.quadraticCurveTo(0.67, 2.63, 0.67, 2.57);
}), steel);
const lid = new THREE.Group();
body.add(lid);
add(lid, new THREE.CylinderGeometry(0.69, 0.69, 0.05, 64), rubber, 0, 2.56);
add(lid, lathe((p) => {
  p.moveTo(0.55, 2.57); p.quadraticCurveTo(0.5, 2.59, 0.47, 2.64); p.lineTo(0.43, 2.8);
  p.quadraticCurveTo(0.41, 2.86, 0.33, 2.86); p.lineTo(0.001, 2.86);
}), steel);

// ── 몸속: 양극, 분리막, 음극이 말린 젤리롤 ──
{
  const layers = [["#262c30", 3], ["#e08a53", 1.7], ["#262c30", 3], ["#fbf8f1", 1.6], ["#6c8794", 3], ["#eef2f3", 1.7], ["#6c8794", 3], ["#fbf8f1", 1.6]];
  const total = layers.reduce((sum, [, size]) => sum + size, 0);
  const pick = (t) => {
    let at = (((t % 1) + 1) % 1) * total;
    for (const [color, size] of layers) { if (at < size) return color; at -= size; }
    return layers[0][0];
  };
  const turns = 2, inner = 0.1, outer = 0.955;
  const texture = (w, h, colorAt) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d"), data = ctx.createImageData(w, h), cache = {};
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const hex = colorAt(x / w, y / h), v = (cache[hex] ??= parseInt(hex.slice(1), 16));
      data.data.set([v >> 16, (v >> 8) & 255, v & 255, 255], (y * w + x) * 4);
    }
    ctx.putImageData(data, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const side = new THREE.MeshStandardMaterial({ map: texture(2048, 2, (x) => pick(x * turns)), roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.2 });
  const top = new THREE.MeshStandardMaterial({
    map: texture(512, 512, (x, y) => {
      const dx = x - 0.5, dy = y - 0.5, r = Math.hypot(dx, dy) * 2 * outer;
      return pick(((r - inner) / (outer - inner)) * turns + Math.atan2(dy, dx) / (2 * Math.PI));
    }), roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.2,
  });
  body.userData.spiral = top;
  const height = WINDOW.high - WINDOW.low, middle = (WINDOW.high + WINDOW.low) / 2;
  body.userData.walls = [-1, 1].map((sign) => {
    const pivot = new THREE.Group();
    add(pivot, new THREE.PlaneGeometry(outer - inner, height), side, (outer + inner) / 2, middle).castShadow = false;
    pivot.userData.sign = sign;
    body.add(pivot);
    return pivot;
  });
  for (const y of [WINDOW.low + 0.005, WINDOW.high - 0.005]) {
    const disc = add(body, new THREE.CircleGeometry(outer, 72), top, 0, y);
    disc.rotation.x = -Math.PI / 2;
    disc.castShadow = false;
  }
  add(body, new THREE.CylinderGeometry(inner, inner, height, 32), steel, 0, middle).castShadow = false;
}

// ── 얼굴 ──
const face = new THREE.Group();
body.add(face);
const features = [];
function onFace(object, angle, y, lift) {
  features.push({ object, angle, y, lift });
  face.add(object);
  return object;
}
const soft = (w, h, draw) => {
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  draw(c.getContext("2d"));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const iris = gloss.clone();
iris.color.set("#ffffff");
iris.map = soft(1024, 512, (ctx) => {
  ctx.fillStyle = "#14181b";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.translate(256, 338);
  ctx.scale(1, 0.62);
  const g = ctx.createRadialGradient(0, 0, 10, 0, 0, 150);
  g.addColorStop(0, "#c8622e"); g.addColorStop(0.5, "#7a3a1c"); g.addColorStop(1, "rgba(20,24,27,0)");
  ctx.fillStyle = g;
  ctx.fillRect(-160, -160, 320, 320);
});
const eyes = [-1, 1].map((sign) => {
  const eye = new THREE.Group();
  const ball = add(eye, new THREE.SphereGeometry(1, 40, 32), iris);
  ball.scale.set(0.168, 0.232, 0.066);
  ball.castShadow = false;
  const big = add(eye, new THREE.SphereGeometry(0.058, 20, 16), glint, -0.05, 0.095, 0.054);
  const small = add(eye, new THREE.SphereGeometry(0.026, 16, 12), glint, 0.062, -0.06, 0.056);
  big.scale.z = small.scale.z = 0.45;
  big.castShadow = small.castShadow = false;
  return onFace(eye, sign * 0.35, 1.655, 0.985);
});
const grins = [-1, 1].map((sign) => { // 활짝 웃을 때의 눈
  const grin = new THREE.Group();
  const arc = add(grin, new THREE.TorusGeometry(0.115, 0.027, 12, 36, Math.PI), gloss, 0, -0.05);
  arc.castShadow = false;
  for (const x of [-0.115, 0.115]) add(grin, new THREE.SphereGeometry(0.027, 12, 10), gloss, x, -0.05).castShadow = false;
  return onFace(grin, sign * 0.35, 1.655, 1.005);
});
const brows = [-1, 1].map((sign) => {
  const brow = new THREE.Group();
  const bar = add(brow, new THREE.CapsuleGeometry(0.024, 0.13, 6, 12), gloss);
  bar.rotation.z = Math.PI / 2 - sign * 0.16;
  bar.castShadow = false;
  return onFace(brow, sign * 0.37, 1.97, 1.0);
});
const blush = new THREE.MeshBasicMaterial({
  map: soft(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, "rgba(255,150,140,0.95)"); g.addColorStop(0.5, "rgba(255,146,134,0.7)"); g.addColorStop(1, "rgba(255,140,125,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }), transparent: true, depthWrite: false,
});
for (const sign of [-1, 1]) {
  const cheek = new THREE.Mesh(new THREE.CircleGeometry(0.165, 32), blush);
  cheek.scale.y = 0.68;
  onFace(cheek, sign * 0.64, 1.41, 1.016);
}
const smile = new THREE.Group();
{
  const arc = add(smile, new THREE.TorusGeometry(0.1, 0.021, 12, 32, Math.PI), gloss);
  arc.rotation.z = Math.PI;
  arc.castShadow = false;
  for (const x of [-0.1, 0.1]) add(smile, new THREE.SphereGeometry(0.021, 12, 10), gloss, x).castShadow = false;
}
onFace(smile, 0, 1.47, 1.0);
const laugh = new THREE.Group();
{
  const shape = (r, color, y, z) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 40, Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    m.position.set(0, y, z);
    laugh.add(m);
    return m;
  };
  shape(0.165, "#3a1612", 0.06, 0);
  const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.085, 32), new THREE.MeshStandardMaterial({ color: "#f07a66", roughness: 0.5 }));
  tongue.position.set(0, -0.045, 0.003);
  tongue.scale.y = 0.55;
  laugh.add(tongue);
}
onFace(laugh, 0, 1.45, 1.022);
const gasp = new THREE.Group(); // 깜짝 놀란 입
{
  const hole = new THREE.Mesh(new THREE.CircleGeometry(0.075, 36), new THREE.MeshStandardMaterial({ color: "#3a1612", roughness: 0.5 }));
  hole.scale.y = 1.25;
  gasp.add(hole);
}
onFace(gasp, 0, 1.42, 1.012);

// ── 팔과 다리 ──
class Limb {
  constructor(parent, radius) {
    this.radius = radius;
    this.curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3());
    this.mesh = add(parent, new THREE.BufferGeometry(), rubber);
    this.mesh.frustumCulled = false;
  }
  set(a, mid, b) {
    this.curve.v0.copy(a); this.curve.v1.copy(mid); this.curve.v2.copy(b);
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.TubeGeometry(this.curve, 22, this.radius, 14);
  }
}
const arms = [-1, 1].map((sign) => {
  const hand = new THREE.Group();
  add(hand, new THREE.SphereGeometry(0.19, 32, 24), cream).scale.set(1, 0.98, 0.7);
  // 손가락은 두 마디이고, 뿌리와 가운데 마디에서 굽습니다
  const digit = (x, y, z, radius, long) => {
    const root = new THREE.Group(), tip = new THREE.Group();
    root.position.set(x, y, z);
    add(root, new THREE.CapsuleGeometry(radius, long, 8, 18), cream, 0, long / 2);
    tip.position.y = long;
    add(tip, new THREE.CapsuleGeometry(radius, long * 0.8, 8, 18), cream, 0, long * 0.4);
    root.add(tip);
    hand.add(root);
    return { root, tip };
  };
  const thumb = digit(-sign * 0.11, -0.05, 0.035, 0.064, 0.11);
  const fingers = [-1, 0, 1].map((i) => ({ i, ...digit(i * 0.112, 0.09 - Math.abs(i) * 0.025, 0, 0.065, i ? 0.115 : 0.13) }));  const cuff = add(hand, new THREE.TorusGeometry(0.115, 0.045, 14, 32), cream, 0, -0.17);
  cuff.rotation.x = Math.PI / 2;
  body.add(hand);
  add(body, new THREE.SphereGeometry(0.13, 24, 18), rubber, sign * 0.98, 1.3, 0.05);
  return { sign, hand, thumb, fingers, limb: new Limb(body, 0.075), shoulder: new THREE.Vector3(sign * 1.0, 1.3, 0.05), at: new THREE.Vector3(sign * 1.35, 0.7, 0.2) };
});
const legs = [-1, 1].map((sign) => {
  const foot = new THREE.Group();
  const shoe = add(foot, new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), rubber, 0, 0.07, 0.1);
  shoe.scale.set(0.245, 0.23, 0.37);
  const sole = add(foot, new THREE.CylinderGeometry(1, 0.97, 0.08, 48), cream, 0, 0.04, 0.1);
  sole.scale.set(0.258, 1, 0.385);
  hero.add(foot);
  return { sign, foot, limb: new Limb(hero, 0.085) };
});

// ── 바닥: 코팅된 전극이 흐르는 라인 ──
const TILE = 5.2;
const strip = new THREE.Group();
scene.add(strip);
const maps = [];
{
  const paint = (draw, srgb) => {
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 512;
    draw(c.getContext("2d"));
    const t = new THREE.CanvasTexture(c);
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.x = 46 / TILE;
    t.anisotropy = 16;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    maps.push(t);
    return t;
  };
  const coat = (ctx, base, fill) => { ctx.fillStyle = base; ctx.fillRect(0, 0, 1024, 512); ctx.fillStyle = fill; ctx.fillRect(0, 58, 800, 396); };
  const surface = new THREE.MeshStandardMaterial({
    map: paint((ctx) => coat(ctx, COLOR.foil, "#2a3034"), true),
    metalness: 1, roughness: 1, envMapIntensity: 1.5,
  });
  surface.metalnessMap = surface.roughnessMap = paint((ctx) => coat(ctx, "rgb(0,92,120)", "rgb(0,190,10)"));
  const edge = new THREE.MeshStandardMaterial({ color: COLOR.foil, metalness: 0.5, roughness: 0.36, envMapIntensity: 1.3 });
  const sheet = add(strip, new THREE.BoxGeometry(46, 0.06, 3), [edge, edge, surface, edge, edge, edge], 0, -0.03);
  sheet.castShadow = false;
}
const rollers = [-9.3, -3.1, 3.1, 9.3].map((x) => {
  const roller = new THREE.Group();
  roller.position.set(x, -0.52, 0);
  const drum = add(roller, new THREE.CylinderGeometry(0.46, 0.46, 3.3, 72), steel);
  drum.rotation.x = Math.PI / 2;
  const hub = add(roller, new THREE.CylinderGeometry(0.15, 0.15, 3.5, 40), rubber);
  hub.rotation.x = Math.PI / 2;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const hole = add(roller, new THREE.CylinderGeometry(0.055, 0.055, 3.32, 20), rubber, Math.cos(a) * 0.3, Math.sin(a) * 0.3);
    hole.rotation.x = Math.PI / 2;
  }
  roller.traverse((o) => { o.castShadow = false; });
  strip.add(roller);
  return roller;
});

// ── 탄생 장면: 슬러리 → 코팅 → 건조 → 압연 → 감기 → 캔 → 전해액 → 뚜껑 → 충전 ──
const SHEET = 3.8, ROLL = 0.84, TALL = 1.9;
const maker = new THREE.Group();
maker.visible = false;
scene.add(maker);
const slurry = new THREE.MeshPhysicalMaterial({ color: "#1b2023", roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.1 });
const dry = new THREE.MeshStandardMaterial({ color: "#2c3236", roughness: 0.7 });
const bare = add(scene, new THREE.PlaneGeometry(7.4, 3), new THREE.MeshStandardMaterial({ color: COLOR.foil, metalness: 0.47, roughness: 0.36, envMapIntensity: 1.5 }), 0, 0.006);
bare.rotation.x = -Math.PI / 2;
bare.castShadow = bare.visible = false;
const blob = add(maker, new THREE.SphereGeometry(1, 48, 32), slurry);
const beads = Array.from({ length: 9 }, (_, i) => {
  const bead = add(maker, new THREE.SphereGeometry(0.05 + (i % 3) * 0.018, 16, 12), slurry);
  bead.userData.a = (i / 9) * Math.PI * 2 + (i % 2) * 0.3;
  return bead;
});
const coat = dry.clone(); // 젖은 검은색에서 마른 회색으로 바뀝니다
coat.emissive.set("#ff5a1c");
const WET = new THREE.Color("#14191c"), DRY = dry.color.clone(), THICK = 2.8;
const coating = add(maker, new THREE.BoxGeometry(1, 0.05, TALL), coat);
const pressed = add(maker, new THREE.BoxGeometry(1, 0.05, TALL), dry);
// 건조기: 붉게 달아오른 히터와 김
const heater = new THREE.Group();
maker.add(heater);
add(heater, new THREE.BoxGeometry(SHEET + 0.3, 0.2, 1.5), steel, 0, 0.13);
const hot = new THREE.MeshBasicMaterial({ color: "#ff7a2c" });
for (let i = 0; i < 7; i++) {
  const bar = add(heater, new THREE.CapsuleGeometry(0.06, 1.3, 6, 12), hot, (i - 3) * 0.56, -0.03);
  bar.rotation.x = Math.PI / 2;
  bar.castShadow = false;
}
const mist = soft(64, 64, (ctx) => {
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,0.9)"); g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
});
const steam = Array.from({ length: 10 }, (_, i) => {
  const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: mist, color: "#9fb2bb", transparent: true, depthWrite: false }));
  puff.userData.i = i;
  maker.add(puff);
  return puff;
});
// 압연 롤
const PRESS = 0.62, press = new THREE.Group();
maker.add(press);
add(press, new THREE.CylinderGeometry(PRESS, PRESS, 2.5, 72), steel).rotation.x = Math.PI / 2;
add(press, new THREE.CylinderGeometry(0.17, 0.17, 2.9, 40), rubber).rotation.x = Math.PI / 2;
for (let i = 0; i < 6; i++) {
  const a = (i / 6) * Math.PI * 2;
  add(press, new THREE.CylinderGeometry(0.065, 0.065, 2.53, 20), rubber, Math.cos(a) * 0.4, Math.sin(a) * 0.4).rotation.x = Math.PI / 2;
}
// 전해액: 노즐, 물줄기, 배 창으로 보이는 수위
const filler = new THREE.Group();
filler.visible = false;
scene.add(filler);
add(filler, new THREE.CylinderGeometry(0.2, 0.2, 0.5, 40), steel, 0, 0.62);
add(filler, new THREE.CylinderGeometry(0.2, 0.07, 0.2, 40), steel, 0, 0.27);
add(filler, new THREE.CylinderGeometry(0.07, 0.07, 0.3, 24), steel, 0, 0.05);
const fluid = new THREE.MeshPhysicalMaterial({ color: "#35b4f2", roughness: 0.08, clearcoat: 1, emissive: "#1583c4", emissiveIntensity: 0.35 });
const stream = add(scene, new THREE.CylinderGeometry(0.05, 0.05, 1, 20), fluid);
const soak = fluid.clone();
soak.transparent = true;
soak.depthWrite = false;
const level = add(body, new THREE.CylinderGeometry(0.95, 0.95, 1, 72), soak);
stream.castShadow = level.castShadow = stream.visible = level.visible = false;
const roll = new THREE.Group();
const core = add(roll, new THREE.CylinderGeometry(1, 1, TALL, 72), [dry, body.userData.spiral, body.userData.spiral]);
maker.add(roll);
const STEPS = [[0, "슬러리 한 방울"], [1.05, "전극 코팅"], [2.05, "뜨겁게 건조"], [3.25, "롤로 압연"], [4.7, "돌돌 감기"], [6.6, "캔에 넣기"], [7.65, "전해액 주입"], [9.3, "뚜껑 닫기"], [9.95, "첫 충전"], [12.4, ""]];
const CAN = 7.05, LIVE = 9.8; // 캔이 내려앉는 때, 팔다리가 나오는 때
let peek = 0; // 전해액이 차는 동안 배 창을 엽니다
const caption = document.getElementById("step"), replay = document.getElementById("replay");
let bornFor = birth ? 0 : 99, bareFrom = 0, chargeFrom = 0;
const part = (from, to) => Math.min(1, Math.max(0, (bornFor - from) / (to - from)));

function startBirth() {
  bornFor = 0;
  first.classList.remove("lit"); // 다시 어두운 공장으로
  bareFrom = travel;
  bare.visible = true;
  setOpen(false);
  jumpAt = spinAt = -10;
  waveUntil = 0;
}
function makeBattery() {
  const t = bornFor;
  maker.visible = t < CAN;
  maker.position.x = homeX;
  // 방울이 떨어져 퍼집니다
  const fall = part(0, 0.7), splat = part(0.7, 1.15);
  blob.visible = t < 1.7;
  if (fall < 1) { blob.position.y = 6.5 - 6.1 * fall * fall; blob.scale.set(0.36 - fall * 0.05, 0.38 + fall * 0.16, 0.36 - fall * 0.05); }
  else { const w = 0.35 + 0.6 * (1 - (1 - splat) ** 3); blob.position.y = 0.02; blob.scale.set(w, 0.03 + 0.28 * (1 - splat) ** 2, w); }
  for (const bead of beads) {
    const k = part(0.7, 1.25), a = bead.userData.a;
    bead.visible = k > 0 && k < 1;
    bead.position.set(Math.cos(a) * (0.3 + k * 1.3), 0.05 + 4 * k * (1 - k) * (0.5 + (a % 0.5)), Math.sin(a) * (0.3 + k * 0.9));
    bead.scale.setScalar(1 - k * 0.5);
  }
  // 넓게 코팅되고, 오른쪽부터 감깁니다
  const spread = ease(part(1.05, 1.95)), wind = ease(part(4.7, 6.0));
  // 건조: 히터가 내려와 말립니다
  const heat = ease(part(2.0, 2.3)) * (1 - ease(part(2.95, 3.25))), dried = ease(part(2.25, 3.0));
  heater.visible = heat > 0.001;
  heater.position.y = 1.15 + (1 - heat) * 5;
  coat.color.copy(WET).lerp(DRY, dried);
  coat.roughness = 0.2 + dried * 0.5;
  coat.emissiveIntensity = heat * 0.28;
  for (const puff of steam) {
    const i = puff.userData.i, k = (t * 1.1 + i * 0.37) % 1;
    puff.visible = heat > 0.5;
    puff.material.opacity = Math.sin(k * Math.PI) * 0.6 * heat;
    puff.position.set((((i * 7) % 10) - 4.5) * 0.4, 0.15 + k * 1.9, 0.95);
    puff.scale.setScalar(0.35 + k * 0.6);
  }
  // 압연: 롤이 지나간 자리는 얇아집니다
  const go = ease(part(3.4, 4.5)), pressX = (go - 0.5) * (SHEET + 1.1), away = Math.max(1 - ease(part(3.1, 3.4)), ease(part(4.5, 4.8)));
  press.visible = away < 1;
  press.position.set(pressX, PRESS + 0.05 + away * 6, 0);
  press.rotation.z = -pressX / PRESS;
  const left = -SHEET / 2, right = SHEET / 2 - SHEET * wind, width = 0.5 + (SHEET - 0.5) * spread;
  coating.visible = spread > 0 && wind < 0.995;
  if (wind > 0) { pressed.visible = false; coating.scale.set(Math.max(0.01, right - left), 1, 1); coating.position.set((left + right) / 2, 0.03, 0); }
  else {
    const cut = t < 3.4 ? -width / 2 : clamp(pressX, -width / 2, width / 2);
    coating.scale.set(Math.max(0.001, width / 2 - cut), THICK, 1);
    coating.position.set((cut + width / 2) / 2, 0.025 * THICK, 0);
    coating.visible = spread > 0 && cut < width / 2;
    pressed.visible = cut > -width / 2;
    pressed.scale.x = Math.max(0.001, cut + width / 2);
    pressed.position.set((cut - width / 2) / 2, 0.03, 0);
  }
  // 일어서서 제자리로
  const stand = ease(part(6.05, 6.55)), r = 0.1 + (ROLL - 0.1) * Math.sqrt(wind);
  roll.visible = wind > 0;
  core.scale.set(r, 1, r);
  core.rotation.y = wind * 15;
  roll.rotation.x = (Math.PI / 2) * (1 - stand);
  roll.position.set(right * (1 - stand), THREE.MathUtils.lerp(r + 0.03, TALL / 2 + 0.03, stand) + Math.sin(stand * Math.PI) * 0.55, 0);
  // 전해액: 노즐이 내려와 채우고, 젤리롤에 스며듭니다
  const near = ease(part(7.6, 8.0)) * (1 - ease(part(8.95, 9.3))), pour = part(8.0, 8.15), stop = part(8.85, 9.0);
  filler.visible = near > 0;
  filler.position.set(homeX, 2.68 + (1 - near) * 4, 0);
  stream.visible = pour > 0 && stop < 1;
  const streamTop = 2.62 - stop * 0.4, streamEnd = 2.62 - pour * 0.4;
  stream.scale.y = Math.max(0.01, streamTop - streamEnd);
  stream.position.set(homeX, (streamTop + streamEnd) / 2, 0);
  peek = ease(part(7.6, 7.95)) * (1 - ease(part(9.1, 9.4)));
  const filled = ease(part(8.1, 8.95)), deep = (WINDOW.high - WINDOW.low - 0.02) * filled;
  level.visible = filled > 0 && peek > 0;
  level.scale.y = Math.max(0.01, deep);
  level.position.y = WINDOW.low + 0.01 + deep / 2;
  soak.opacity = 0.62;
  // 뚜껑이 떨어져 닫힙니다
  lid.visible = t > 9.35;
  lid.position.y = 3.6 * (1 - part(9.35, 9.62) ** 2);
}

// ── 움직임 ──
const damp = (from, to, speed, dt) => from + (to - from) * (1 - Math.exp(-speed * dt));
const clamp = THREE.MathUtils.clamp;
const ease = (t) => t * t * (3 - 2 * t);
const pose = { walk: 1, wave: 0, show: 0, grin: 0, gasp: 0, lookX: 0, lookY: 0, yaw: -0.3, x: 0 };
const pointer = { x: 0, y: 0, seen: -10 };
let homeX = 0, phase = 0, travel = 0, time = 0, entered = still || birth ? 1 : 0;
let jumpAt = -10, waveUntil = 0, opened = false, openedAt = 0, nextBlink = 2, blinkAt = -10, nextAct = 9, act = 0, spinAt = -10;
const DIR = -1, STRIDE = 0.4, STEP = 5.6;
const V = () => new THREE.Vector3();
const hip = V(), ankle = V(), knee = V(), elbow = V(), want = V(), wrist = V();
const aim = V(), across = V(), palm = V(), turned = new THREE.Quaternion(), basis = new THREE.Matrix4();

function setOpen(value) {
  if (value && bornFor < LIVE + 0.8) return;
  if (opened === value) return;
  opened = value;
  openedAt = time;
  jumpAt = still ? -10 : time;
  if (!value) waveUntil = time + 1.9;
  toggle.textContent = value ? "배터리 닫기" : "배터리 속 보기";
  toggle.setAttribute("aria-expanded", value);
  legend.classList.toggle("on", value);
}

function animate(dt) {
  time += dt;
  if (opened && time - openedAt > 12) setOpen(false);

  // 탄생 장면이 끝나면 인사합니다
  if (bornFor < 99) {
    const before = bornFor;
    bornFor += dt;
    makeBattery();
    if (before < LIVE + 0.15 && bornFor >= LIVE + 0.15) { chargeFrom = time; first.classList.add("lit"); }
    if (before < LIVE + 0.8 && bornFor >= LIVE + 0.8) { waveUntil = time + 2.4; nextAct = time + 10; }
    const text = STEPS.findLast(([at]) => bornFor >= at)[1];
    if (caption.textContent !== text) caption.textContent = text;
    if (bornFor > LIVE + 3) bornFor = 99;
  }
  const busy = bornFor < LIVE + 0.8;
  if (toggle.disabled !== busy) toggle.disabled = busy;
  const grow = bornFor < 99 ? clamp(1 + 2.4 * (part(LIVE, LIVE + 0.55) - 1) ** 3 + 1.4 * (part(LIVE, LIVE + 0.55) - 1) ** 2, 0, 1.2) : 1;
  const awake = bornFor < 99 ? ease(part(LIVE + 0.35, LIVE + 0.6)) : 1;
  hero.visible = bornFor > CAN - 0.4;
  bare.position.x = homeX + DIR * (travel - bareFrom);
  if (bare.position.x < homeX - 16) bare.visible = false;

  // 들어오기 → 인사 → 걷기
  if (entered < 1) {
    entered = Math.min(1, entered + dt / 2.1);
    if (entered === 1) waveUntil = time + 2.3;
  }
  if (!opened && !still && !busy && time > nextAct) { // 번갈아 가며 빙글 돌기, 인사하기
    if (act++ % 2 === 0) spinAt = jumpAt = time;
    else waveUntil = time + 2.3;
    nextAct = time + 8 + Math.random() * 3;
  }
  const waving = time < waveUntil && !opened;
  const spinning = time - spinAt < 1.5 && !opened;
  pose.walk = damp(pose.walk, busy || opened || waving || spinning || still ? 0 : 1, 7, dt);
  pose.wave = damp(pose.wave, waving ? 1 : 0, 8, dt);
  const jump = time - jumpAt;
  pose.show = damp(pose.show, opened && (still || jump > 0.34) ? 1 : 0, opened ? 7 : 10, dt);

  pose.grin = damp(pose.grin, (waving && waveUntil - time < 1.5) || (spinning && jump > 0.2) ? 1 : 0, 14, dt);
  pose.gasp = damp(pose.gasp, opened && jump > 0.05 && jump < 0.7 ? 1 : 0, 18, dt);
  const spun = clamp((time - spinAt - 0.14) / 0.54, 0, 1), spin = spun < 1 ? ease(spun) * Math.PI * 2 : 0;
  const pace = pose.walk * (pose.walk > 0.02);
  phase += dt * STEP * pace;
  travel += dt * STEP * STRIDE * 0.66 * pace * (entered < 1 ? 0.35 : 1);
  for (const map of maps) map.offset.x = (DIR * travel) / TILE;
  for (const roller of rollers) roller.rotation.z = (DIR * travel) / 0.46;

  hero.position.x = homeX + (1 - ease(entered)) * 7;
  hero.position.y = bornFor < CAN ? 6.5 * (1 - part(CAN - 0.4, CAN) ** 2) : 0;

  // 점프: 웅크림 → 뛰기 → 착지
  let air = 0, squash = 0;
  if (jump < 0.16) squash = Math.sin((jump / 0.16) * Math.PI * 0.5) * 0.17;
  else if (jump < 0.66) { const t = (jump - 0.16) / 0.5; air = 4 * t * (1 - t) * 0.95; squash = -0.1 * Math.abs(1 - 2 * t); }
  else if (jump < 1.15) { const t = (jump - 0.66) / 0.49; squash = Math.cos(t * 9) * 0.15 * (1 - t); }

  if (bornFor > CAN && bornFor < CAN + 0.6) { const t = part(CAN, CAN + 0.6); squash = Math.cos(t * 10) * 0.2 * (1 - t); }
  if (bornFor > 9.62 && bornFor < LIVE + 0.2) { const t = part(9.62, LIVE + 0.2); squash = Math.sin(t * 9) * 0.13 * (1 - t); }
  if (bornFor < 99 && bornFor >= LIVE + 0.2) squash -= Math.sin(part(LIVE + 0.2, LIVE + 0.6) * Math.PI) * 0.1;

  const beat = Math.abs(Math.sin(phase));
  const breath = Math.sin(time * 2.2) * 0.008 * (still ? 0 : 1);
  const sy = 1 - squash + breath + (beat - 0.5) * 0.05 * pace;
  body.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
  body.position.y = 0.52 * grow + air + beat * 0.1 * pace - Math.max(0, squash) * 0.5 * Math.min(1, grow);

  // 시선: 마우스를 따라보고, 없으면 혼자 두리번거립니다
  const following = time - pointer.seen < 3.5;
  const gazeX = following ? pointer.x : Math.sin(time * 0.55) * 0.5;
  const gazeY = following ? pointer.y : Math.sin(time * 0.8) * 0.18;
  pose.lookX = damp(pose.lookX, still ? 0 : gazeX, 6, dt);
  pose.lookY = damp(pose.lookY, still ? 0 : gazeY, 6, dt);
  const yaw = -0.34 * pace + pose.lookX * 0.32 * (1 - pose.show * 0.7);
  pose.yaw = damp(pose.yaw, yaw, 7, dt);
  body.rotation.set(0.02 - pose.lookY * 0.05 + pace * 0.045 + pose.show * 0.05, pose.yaw + spin + Math.cos(phase) * 0.1 * pace, Math.sin(phase) * 0.075 * pace + pose.wave * (0.07 + Math.sin(time * 5.5) * 0.025) + Math.sin(time * 1.1) * 0.012 * (1 - pace));

  // 얼굴
  if (time > nextBlink) { blinkAt = time; nextBlink = time + 1.8 + Math.random() * 3.2; }
  const blink = still ? 0 : Math.max(0, 1 - Math.abs(time - blinkAt - 0.08) / 0.08);
  const happy = Math.max(pose.wave * 0.9, pose.grin, pose.show, entered < 1 ? 0.4 : 0);
  for (const { object, angle, y, lift } of features) {
    const a = angle + pose.lookX * 0.17, h = y + 0.045 + pose.lookY * 0.06;
    object.position.set(Math.sin(a) * lift, h, Math.cos(a) * lift);
    object.rotation.y = a;
  }
  for (const eye of eyes) eye.scale.y = Math.max(0.06, (1 - blink) * awake) * (1 + happy * 0.04 + pose.gasp * 0.14) * Math.max(0.06, 1 - pose.grin * 2);
  for (const eye of eyes) eye.visible = pose.grin < 0.5;
  for (const grin of grins) { grin.visible = pose.grin >= 0.5; grin.scale.y = Math.max(0.1, pose.grin * 2 - 1); }
  for (const brow of brows) brow.position.y += happy * 0.045 + pose.gasp * 0.05;
  const mouth = Math.max(0, 1 - pose.gasp * 1.6);
  gasp.scale.setScalar(Math.max(0.001, pose.gasp));
  smile.scale.setScalar(Math.max(0.001, mouth * (1 - ease(clamp(happy * 1.6, 0, 1)))));
  laugh.scale.setScalar(Math.max(0.001, mouth * ease(clamp(happy * 1.6 - 0.4, 0, 1))));

  // 충전: 한 칸씩 켜지고, 가득 차면 은은하게 반짝입니다
  const fill = (time - chargeFrom) % 7.5;
  charge.value = bornFor < LIVE + 0.15 ? 0 : still || opened ? 4 : fill < 3.2 ? fill / 0.8 : fill < 7 ? 4 : 4 * (1 - (fill - 7) / 0.5);
  glow.value = still ? 1 : 1 + (charge.value >= 4 ? Math.sin(time * 4) * 0.14 : 0) + pose.grin * 0.15;

  // 배 열기
  const shown = Math.max(pose.show, bornFor < 99 ? peek : 0);
  open.value = shown < 0.004 ? 0 : shown * WINDOW.angle;
  for (const wall of body.userData.walls) wall.rotation.y = WINDOW.center + wall.userData.sign * open.value - Math.PI / 2;

  // 팔
  for (const arm of arms) {
    const { sign, hand, thumb, fingers, limb, shoulder, at } = arm;
    const swing = Math.cos(phase) * sign;
    want.set(sign * (1.36 + beat * 0.03), 0.7 + Math.abs(swing) * 0.14, 0.12 + swing * 0.62).multiplyScalar(pace)
      .addScaledVector(want.clone().set(sign * 1.42, 0.62 + breath * 3, 0.18), 1 - pace);
    if (sign === 1) want.lerp(elbow.set(1.66 + Math.sin(time * 9.5) * 0.25, 2.2, 0.3), pose.wave);
    want.lerp(elbow.set(sign * 1.72, 1.62 + Math.sin(time * 3 + sign) * 0.05, 0.42), pose.show);
    if (air > 0) { want.y += air * 0.75; want.x += sign * air * 0.12; }
    const quick = 1 - Math.exp(-16 * dt);
    at.lerp(want, still ? 1 : quick);
    if (grow < 1) at.lerp(shoulder, 1 - grow);
    hand.visible = limb.mesh.visible = grow > 0.02;
    hand.scale.setScalar(clamp(grow, 0.01, 1.2));
    // 손은 아래팔이 뻗은 방향을 따라가고, 팔은 손목에서 끝납니다
    const size = clamp(grow, 0.01, 1.2), up = clamp((at.y - 1) / 0.9, 0, 1);
    const side = ease(clamp(1 - Math.abs(at.y - 1.25) / 0.55, 0, 1)); // 옆으로 뻗은 정도
    hand.position.copy(at);
    hand.position.x += sign * side * 0.2 * Math.min(1, grow);
    elbow.copy(shoulder).lerp(hand.position, 0.5);
    elbow.x += sign * (0.2 + up * 0.16) * (1 - side);
    elbow.y -= 0.06 + up * 0.22;
    aim.subVectors(hand.position, elbow);
    const reach = aim.length();
    if (reach < 0.01) aim.set(sign * 0.3, -1, 0);
    aim.normalize();

    // 들면 손바닥이 앞을, 내리면 엄지가 몸 앞쪽을 향합니다
    const hang = 1 - ease(clamp((at.y - 0.8) / 0.5, 0, 1));
    palm.set(-sign * 0.8 * hang, 0, 1 - 1.6 * hang);
    across.crossVectors(aim, palm).normalize();
    palm.crossVectors(across, aim);
    turned.copy(hand.quaternion);
    hand.quaternion.setFromRotationMatrix(basis.makeBasis(across, aim, palm));
    hand.rotateZ(-sign * 0.3 * pose.show - (sign === 1 ? Math.sin(time * 9.5 - 0.9) * 0.3 * pose.wave : 0));
    if (!still) hand.quaternion.copy(turned.slerp(hand.quaternion, 1 - Math.exp(-12 * dt)));
    // 팔 끝은 늘 소매 한가운데로 들어갑니다
    aim.set(0, 1, 0).applyQuaternion(hand.quaternion);
    elbow.copy(hand.position).addScaledVector(aim, -Math.max(reach, 0.3 * size));
    wrist.copy(hand.position).addScaledVector(aim, -0.16 * size);
    limb.set(shoulder, elbow, wrist);
    // 내린 손은 힘을 빼고 살짝 굽히고, 든 손은 활짝 폅니다
    const rest = 1 - up, flick = sign === 1 ? Math.sin(time * 9.5 - 1.6) * 0.1 * pose.wave : 0;
    for (const { i, root, tip } of fingers) {
      root.rotation.set(0.06 + rest * (0.3 + i * sign * 0.07), 0, -i * (0.1 + up * 0.2) - flick);
      tip.rotation.x = 0.06 + rest * (0.5 + i * sign * 0.08);
    }
    thumb.root.rotation.set(0.1 + rest * 0.2, 0, sign * (0.95 - rest * 0.45));
    thumb.tip.rotation.z = -sign * (0.25 + rest * 0.1);
  }

  // 다리
  const turn = -0.95 * pace + pose.yaw * 0.5 * (1 - pace);
  for (const { sign, foot, limb } of legs) {
    const p = phase + (sign > 0 ? Math.PI : 0), lift = Math.max(0, Math.sin(p));
    const spread = 0.4;
    foot.position.set(
      Math.cos(turn * 0.75 + spin) * sign * spread * (1 - pace * 0.35) - DIR * Math.cos(p) * STRIDE * pace,
      lift * 0.28 * pace + air * 0.82,
      -Math.sin(turn * 0.75 + spin) * sign * spread
    );
    foot.rotation.set(0, turn + spin + sign * 0.2 * (1 - pace), 0);
    foot.rotateX(lift * 0.35 * pace * Math.cos(p) + air * 0.35);
    hip.set(sign * 0.38, 0.08, 0).multiply(body.scale).applyEuler(body.rotation).add(body.position);
    ankle.copy(foot.position); ankle.y += 0.2;
    knee.copy(hip).lerp(ankle, 0.5);
    knee.x += Math.sin(turn) * 0.16; knee.z += Math.cos(turn) * 0.1;
    limb.set(hip, knee, ankle);
    foot.visible = limb.mesh.visible = grow > 0.02;
    foot.scale.setScalar(clamp(grow, 0.01, 1.2));
  }

  key.position.set(hero.position.x - 3.2, 8.5, 6.5);
  key.target.position.set(hero.position.x, 1, 0);
}

// ── 화면 크기와 입력 ──
let sharp = Math.min(devicePixelRatio, innerWidth < 821 ? 1.75 : 1.5), slow = 0, frames = 0;
function resize() {
  const { clientWidth: w, clientHeight: h } = stage;
  if (!w || !h) return;
  renderer.setPixelRatio(sharp);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const wide = innerWidth > 820; // 글이 왼쪽, 캐릭터가 오른쪽인 배치
  camera.position.z = wide ? Math.max(12.1, 17 / camera.aspect) : Math.max(11.5, 10.2 / Math.min(1, camera.aspect));
  camera.updateProjectionMatrix();
  const visible = 2 * camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.aspect;
  homeX = wide ? Math.min(visible * 0.235, 3.6) : 0;
}
function placeCaption() {
  const p = new THREE.Vector3(homeX, 4.3, 0).project(camera);
  const glowAt = new THREE.Vector3(homeX, 1.6, 0).project(camera);
  first.style.setProperty("--x", ((glowAt.x + 1) / 2) * stage.clientWidth + "px");
  first.style.setProperty("--y", stage.offsetTop + ((1 - glowAt.y) / 2) * stage.clientHeight + "px");
  caption.style.left = ((p.x + 1) / 2) * stage.clientWidth + "px";
  caption.style.top = stage.offsetTop + ((1 - p.y) / 2) * stage.clientHeight + "px";
}
new ResizeObserver(() => { resize(); placeCaption(); if (still) draw(); }).observe(stage);

const ray = new THREE.Raycaster(), spot = new THREE.Vector2(), head = V();
const area = new THREE.Box3(), touch = V();
const hits = (event) => {
  const box = stage.getBoundingClientRect();
  spot.set(((event.clientX - box.left) / box.width) * 2 - 1, 1 - ((event.clientY - box.top) / box.height) * 2);
  ray.setFromCamera(spot, camera);
  area.min.set(hero.position.x - 1.15, 0, -1);
  area.max.set(hero.position.x + 1.15, 3.45, 1);
  return hero.visible && ray.ray.intersectBox(area, touch) !== null;
};
addEventListener("pointermove", (event) => {
  const box = stage.getBoundingClientRect();
  head.set(hero.position.x, 2.2, 1).project(camera);
  pointer.x = clamp((event.clientX - box.left - ((head.x + 1) / 2) * box.width) / 420, -1, 1);
  pointer.y = clamp(-(event.clientY - box.top - ((1 - head.y) / 2) * box.height) / 340, -1, 1);
  pointer.seen = time;
  if (event.target === stage) stage.style.cursor = hits(event) ? "pointer" : "";
}, { passive: true });
stage.addEventListener("click", (event) => { if (hits(event)) { setOpen(!opened); if (still) settle(); } });
toggle.addEventListener("click", () => { setOpen(!opened); if (still) settle(); });

function draw() { renderer.render(scene, camera); }
function settle() { for (let i = 0; i < 60; i++) animate(1 / 30); draw(); }

resize();
placeCaption();
toggle.hidden = false;
if (birth) { startBirth(); replay.hidden = false; replay.addEventListener("click", startBirth); }
if (still) { first.classList.add("lit"); settle(); }
else {
  let last = 0, visible = true;
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(stage);
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!visible) return;
    slow += dt;
    if (++frames === 90) {
      if (slow / frames > 0.038 && sharp > 1) { sharp = Math.max(1, sharp - 0.25); resize(); }
      slow = frames = 0;
    }
    animate(dt);
    draw();
  });
}
