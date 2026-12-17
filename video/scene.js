// Piroliswiss: process explainer in 3D. Everything on screen is a pure function of time t (seconds),
// so the recorder can render any frame exactly: window.renderAt(t).
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const W = 1920, H = 1080, DURATION = 104;

// ---------- helpers ----------
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = x => (x = clamp(x), x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = x => 1 - Math.pow(1 - clamp(x), 3);
const prog = (t, a, b) => clamp((t - a) / (b - a));
const lerp = (a, b, k) => a + (b - a) * k;
const fade = (t, a, b, f = .6) => Math.min(prog(t, a, a + f), 1 - prog(t, b - f, b));
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let r = Math.imul(seed ^ seed >>> 15, 1 | seed); r = r + Math.imul(r ^ r >>> 7, 61 | r) ^ r; return ((r ^ r >>> 14) >>> 0) / 4294967296; }; }
const V = (x, y, z) => new THREE.Vector3(x, y, z);

const C = {
  red: 0xD40000, leaf: 0x769B17, olive: 0x4b5a26, steel: 0x9aa1a8, housing: 0x7a828a, pipe: 0x7e868e,
  wood: 0x9a6b3f, bark: 0x5b3b22, brick: 0xa4553a, earth: 0xb39a6c, charcoal: 0x1b1b1d, yellow: 0xE2A31B,
};
const mats = {};
function M(color, o = {}) {
  const key = color + JSON.stringify(o);
  if (!mats[key]) mats[key] = new THREE.MeshStandardMaterial({ color, roughness: .85, metalness: 0, flatShading: true, ...o });
  return mats[key];
}
function mesh(geo, mat, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  if (parent) parent.add(m); return m;
}
function group(parent, x = 0, y = 0, z = 0) { const g = new THREE.Group(); g.position.set(x, y, z); if (parent) parent.add(g); return g; }
const cylX = (r, l, s = 12) => new THREE.CylinderGeometry(r, r, l, s).rotateZ(Math.PI / 2);
const cylZ = (r, l, s = 12) => new THREE.CylinderGeometry(r, r, l, s).rotateX(Math.PI / 2);

// ---------- renderer / scene ----------
const stage = document.getElementById('stage');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.localClippingEnabled = true;
stage.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .55;
const SKY = new THREE.Color(0xc9d6d9);
scene.background = SKY;
scene.fog = new THREE.Fog(SKY, 90, 330);
const camera = new THREE.PerspectiveCamera(38, W / H, .1, 900);

const hemi = new THREE.HemisphereLight(0xe8f0ff, 0x6b5a3a, 1.25);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
scene.add(sun, sun.target);

// ---------- ground ----------
{
  const g = new THREE.PlaneGeometry(700, 400, 140, 80).rotateX(-Math.PI / 2);
  const col = [], r = rng(7), c = new THREE.Color(), a = new THREE.Color(C.earth), b = new THREE.Color(0x8e8b55), d = new THREE.Color(0x9c8558);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const n = .5 + .25 * Math.sin(x * .07 + z * .05) + .25 * Math.sin(x * .023 - z * .09) * Math.cos(z * .04);
    c.copy(a).lerp(b, clamp(n + (r() - .5) * .25)).lerp(d, r() * .25);
    col.push(c.r, c.g, c.b);
    if (Math.abs(z) > 45) pos.setY(i, Math.sin(x * .03) * Math.cos(z * .04) * 1.6 - .2);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const ground = mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }), 40, 0, 0, scene);
  ground.castShadow = false;
  // dirt road
  const road = mesh(new THREE.PlaneGeometry(260, 5).rotateX(-Math.PI / 2), M(0xc8b083, { roughness: 1 }), 40, .03, 12, scene);
  road.castShadow = false;
}

// ---------- trees (dry Chaco forest, low poly) ----------
const SITE_EXCLUDE = (x, z) =>
  (x > -82 && x < -42 && z > -18 && z < 16) ||        // authorised area (residue only)
  (x > -44 && x < 140 && z > -22 && z < 20) ||        // working zones + road
  (x > -90 && x < 140 && z > 8 && z < 16);
{
  const r = rng(11), pts = [];
  for (let i = 0; i < 4200 && pts.length < 1500; i++) {
    const x = -150 + r() * 330, z = -110 + r() * 200;
    if (SITE_EXCLUDE(x, z)) continue;
    const dense = x < -30 ? 1 : .32;
    if (r() > dense) continue;
    pts.push([x, z, .7 + r() * .9, r()]);
  }
  const trunkG = new THREE.CylinderGeometry(.18, .26, 1, 5).translate(0, .5, 0);
  const crownG = new THREE.IcosahedronGeometry(1, 0);
  const trunks = new THREE.InstancedMesh(trunkG, M(0x5a4632), pts.length);
  const crowns = new THREE.InstancedMesh(crownG, M(0xffffff), pts.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
  const greens = [0x6f7d36, 0x5d6d2c, 0x7f8a3f, 0x8a8746, 0x4f6127, 0x9a8a4a];
  pts.forEach(([x, z, k, h], i) => {
    const th = 2.2 * k + h * 1.5;
    m.compose(p.set(x, 0, z), q.identity(), s.set(k, th, k)); trunks.setMatrixAt(i, m);
    q.setFromEuler(new THREE.Euler(0, h * 6, 0));
    m.compose(p.set(x, th + .9 * k, z), q, s.set(2.2 * k * (1 + h * .4), 1.3 * k, 2.2 * k)); crowns.setMatrixAt(i, m);
    crowns.setColorAt(i, col.set(greens[Math.floor(h * greens.length)]));
  });
  trunks.castShadow = crowns.castShadow = true; trunks.receiveShadow = crowns.receiveShadow = true;
  scene.add(trunks, crowns);
}

// ---------- reusable pieces ----------
function makeLog(r, l, seed) {
  const g = new THREE.Group();
  const body = mesh(cylX(r, l, 7), M(C.bark), 0, 0, 0, g);
  mesh(cylX(r * .86, .02, 7), M(0xc9995f), l / 2 + .005, 0, 0, g);
  mesh(cylX(r * .86, .02, 7), M(0xc9995f), -l / 2 - .005, 0, 0, g);
  return g;
}
function bezierTube(points, r, color, parent, seg = 64, matOpts = {}) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'catmullrom', .2);
  const geo = new THREE.TubeGeometry(curve, seg, r, 10, false);
  const m = mesh(geo, M(color, { metalness: .5, roughness: .45, flatShading: false, ...matOpts }), 0, 0, 0, parent);
  m.userData.curve = curve; m.userData.count = geo.index.count;
  return m;
}
function growTube(m, k) { m.geometry.setDrawRange(0, Math.floor(m.userData.count * clamp(k) / 6) * 6); m.visible = k > 0.001; }

// ---------- SCENE 1: authorised area (residue on the ground, boundary, satellite scan) ----------
const AREA = { x0: -78, x1: -46, z0: -14, z1: 12 };
const residue = group(scene);
{
  const r = rng(21);
  for (let i = 0; i < 46; i++) {
    const x = lerp(AREA.x0 + 1, AREA.x1 - 1, r()), z = lerp(AREA.z0 + 1, AREA.z1 - 1, r());
    if (z > -7.5 && z < -0.5) continue; // tractor lane
    const lg = makeLog(.14 + r() * .16, 2 + r() * 2.5); lg.position.set(x, .2, z); lg.rotation.y = r() * Math.PI; residue.add(lg);
  }
  for (let i = 0; i < 16; i++) {
    const x = lerp(AREA.x0 + 2, AREA.x1 - 2, r()), z = lerp(AREA.z0 + 2, AREA.z1 - 2, r());
    if (z > -8 && z < 0) continue;
    const b = mesh(new THREE.IcosahedronGeometry(1, 0), M([0x6d5a3a, 0x5d5232, 0x7a6a45][i % 3]), x, .45, z, residue);
    b.scale.set(1.6 + r(), .6 + r() * .4, 1.2 + r()); b.rotation.y = r() * 3;
  }
  // a few standing trees left at the edge
}
// boundary line
const boundary = (() => {
  const { x0, x1, z0, z1 } = AREA;
  const pts = [V(x0, .15, z0), V(x1, .15, z0), V(x1, .15, z1), V(x0, .15, z1), V(x0, .15, z0)];
  const g = new THREE.BufferGeometry().setFromPoints(pts);
  const line = new THREE.Line(g, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 1.2, gapSize: .8, transparent: true }));
  line.computeLineDistances(); scene.add(line);
  // thick posts at corners
  const posts = pts.slice(0, 4).map(p => mesh(new THREE.BoxGeometry(.25, 1.6, .25), M(0xf1efe8), p.x, .8, p.z, scene));
  return { line, posts };
})();
// scan sheet + grid
const scan = (() => {
  const { x0, x1, z0, z1 } = AREA;
  const sheet = mesh(new THREE.PlaneGeometry(z1 - z0, 14).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ color: C.leaf, transparent: true, opacity: .28, side: THREE.DoubleSide, depthWrite: false }), x0, 7, (z0 + z1) / 2, scene);
  sheet.castShadow = sheet.receiveShadow = false;
  const grid = new THREE.GridHelper(1, 16, 0xffffff, 0xffffff);
  grid.scale.set(x1 - x0, 1, z1 - z0); grid.position.set((x0 + x1) / 2, .12, (z0 + z1) / 2);
  grid.material.transparent = true; grid.material.opacity = 0; scene.add(grid);
  return { sheet, grid };
})();

// ---------- SCENE 2: tractor + trailer collecting residue ----------
const tractor = group(scene);
const trailer = group(tractor, -4.3, 0, 0);
{
  const body = M(0x5f7d16), dark = M(0x2a2c2e), tyre = M(0x1d1d1f, { roughness: 1 });
  mesh(new THREE.BoxGeometry(2.4, 1, 1.1), body, .9, 1.25, 0, tractor);
  mesh(new THREE.BoxGeometry(1.4, .5, 1.5), body, -.4, 1.05, 0, tractor);
  mesh(new THREE.BoxGeometry(1.3, 1.4, 1.3), M(0x263238, { roughness: .2, metalness: .3 }), -.45, 2.05, 0, tractor);
  mesh(new THREE.BoxGeometry(1.45, .12, 1.45), body, -.45, 2.8, 0, tractor);
  mesh(new THREE.CylinderGeometry(.07, .07, .9, 6), dark, 1.5, 2.1, .3, tractor);
  for (const s of [-1, 1]) {
    mesh(new THREE.CylinderGeometry(.85, .85, .5, 16).rotateX(Math.PI / 2), tyre, -.5, .85, s * .98, tractor);
    mesh(new THREE.CylinderGeometry(.5, .5, .35, 14).rotateX(Math.PI / 2), tyre, 1.55, .5, s * .7, tractor);
  }
  mesh(new THREE.BoxGeometry(1.6, .12, .15), dark, -1.6, .75, 0, tractor);
  // trailer
  mesh(new THREE.BoxGeometry(3.8, .22, 2.1), M(0x7a5a33), 0, .95, 0, trailer);
  for (const s of [-1, 1]) {
    mesh(new THREE.BoxGeometry(3.8, .5, .08), M(0x6b6f72, { metalness: .4 }), 0, 1.35, s * 1.05, trailer);
    mesh(new THREE.CylinderGeometry(.48, .48, .3, 12).rotateX(Math.PI / 2), tyre, 0, .48, s * 1.1, trailer);
  }
  mesh(new THREE.BoxGeometry(.08, .5, 2.1), M(0x6b6f72, { metalness: .4 }), 1.9, 1.35, 0, trailer);
  mesh(new THREE.BoxGeometry(.08, .5, 2.1), M(0x6b6f72, { metalness: .4 }), -1.9, 1.35, 0, trailer);
}
const TR_PATH = new THREE.CatmullRomCurve3([V(-48, 0, -4), V(-44.5, 0, -3.6), V(-41.5, 0, -2.4), V(-38.8, 0, -1.6)]); // ends beside the pile, not over it
function tractorPose(t) {
  if (t < 26) return { x: lerp(-80, -48, ease(prog(t, 18.6, 26)) * .85 + prog(t, 18.6, 26) * .15), z: -4, yaw: 0 };
  const u = ease(prog(t, 26, 28.3)), p = TR_PATH.getPointAt(u), tg = TR_PATH.getTangentAt(u);
  return { x: p.x, z: p.z, yaw: Math.atan2(-tg.z, tg.x) };
}
const collect = [];
{
  const r = rng(33); let slot = 0;
  for (let i = 0; i < 14; i++) {
    const x = -76 + i * 1.95 + r() * .6, z = (i % 2 ? -1.2 : -6.8) + (r() - .5) * .6;
    const lg = makeLog(.13 + r() * .05, 2.9 + r() * .4); scene.add(lg);
    const ground = { p: V(x, .18, z), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r() * Math.PI, 0)) };
    const layer = Math.floor(slot / 7), k = slot % 7; slot++;
    const local = V(0, 1.2 + layer * .28, -.84 + k * .28 + (layer ? .14 : 0));
    collect.push({ lg, ground, local, x, j: collect.length });
  }
}
const UNLOAD0 = 28.4, UNLOAD_STEP = .075, UNLOAD_DUR = .6;
const piles = group(scene, -36, 0, 5.5);
const pileLogs = [];
{
  const r = rng(44);
  for (let layer = 0; layer < 5; layer++) for (let k = 0; k < 9 - layer; k++) {
    const lg = makeLog(.17, 3.2 + r() * .3); lg.rotation.y = Math.PI / 2;
    lg.position.set(-3 + (k - (8 - layer) / 2) * .36, .17 + layer * .31, -1.5); piles.add(lg); pileLogs.push(lg);
  }
  const br = mesh(new THREE.IcosahedronGeometry(1, 0), M(0x6d5a3a), 2.6, .8, -1.5, piles); br.scale.set(2, 1.1, 1.6);
  const br2 = mesh(new THREE.IcosahedronGeometry(1, 0), M(0x5d5232), 3.6, .6, -.6, piles); br2.scale.set(1.4, .8, 1.2);
}

// ---------- SCENE 3: wood processing (saw + stacks of logs cut to kiln height) ----------
const SAW = V(-15, 0, 0);
const saw = group(scene, SAW.x, 0, SAW.z);
const blade = mesh(new THREE.CylinderGeometry(.62, .62, .03, 40).rotateZ(Math.PI / 2), M(0xc8ccd0, { metalness: .9, roughness: .25, flatShading: false }), 0, 1.35, 0, saw);
const sawLog = makeLog(.2, 3.2); scene.add(sawLog);
const LOG_L = 2.4; // logs are cut to stand upright in the kiln
function makeStack(parent, x, y, z, cols = 10, rows = 6) {
  const b = group(parent, x, y, z);
  const n = cols * rows;
  const inst = new THREE.InstancedMesh(cylZ(.15, LOG_L, 7), new THREE.MeshStandardMaterial({ color: C.wood, roughness: .9, flatShading: true }), n);
  inst.castShadow = inst.receiveShadow = true;
  const m = new THREE.Matrix4(), rr = rng(Math.round(x * 13 + z * 7 + 5)); let i = 0;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols - (row % 2); col++) {
    m.makeRotationZ(rr() * 3); m.setPosition(-(cols - 1) * .16 + col * .32 + (row % 2) * .16, .16 + row * .28, (rr() - .5) * .12);
    inst.setMatrixAt(i++, m);
  }
  inst.count = i;
  b.add(inst); b.userData.billets = inst; b.userData.n = i;
  return b;
}
{
  const steel = M(0x6f757b, { metalness: .6, roughness: .5 });
  mesh(new THREE.BoxGeometry(6, .12, 1.2), steel, 0, 1.0, 0, saw);
  for (const sx of [-2.7, 2.7]) for (const sz of [-.5, .5]) mesh(new THREE.BoxGeometry(.12, 1, .12), steel, sx, .5, sz, saw);
  mesh(new THREE.BoxGeometry(.5, .8, 1.6), M(C.yellow), 0, 1.75, -.2, saw).scale.set(1, 1, .4); // blade guard
  mesh(new THREE.BoxGeometry(.9, .9, .9), M(0x3c4248, { metalness: .4 }), 0, .45, -1.1, saw); // motor
  for (let i = 0; i < 8; i++) { const r = rng(90 + i); const lg = makeLog(.2, 3.1); lg.position.set(-8 + (i % 4) * .45, .2 + Math.floor(i / 4) * .38, -2.6); lg.rotation.y = 0; scene.add(lg); lg.position.x += SAW.x + 8 - 4; }
}
const basketA = makeStack(scene, SAW.x + 6.4, .05, 2.4); basketA.rotation.y = Math.PI / 2;
const basketB = makeStack(scene, SAW.x + 6.4, .05, -1.4); basketB.rotation.y = Math.PI / 2;
const fly = [0, 1, 2].map(() => { const g = new THREE.Mesh(cylX(.15, LOG_L, 7), M(C.wood)); g.castShadow = true; scene.add(g); return g; });

// ---------- SCENE 4/5: circular kiln plant (brick dome kilns in a row, shared condensate line) ----------
const HERO = V(25, 0, 0);
const KR = 2.75, KH = 3.2, DOME = .55, HA = Math.asin(1.6 / KR); // radius, wall height, dome flattening, half-angle of the mouth
const pad = (() => {
  const p = mesh(new THREE.BoxGeometry(44, .12, 18), M(0xa89878, { roughness: 1 }), 37, .06, 0, scene);
  p.castShadow = false; return p;
})();
function brickTex(rx, ry, seed) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
  const x = cv.getContext('2d'); x.fillStyle = '#6e3a26'; x.fillRect(0, 0, 256, 128);
  const r = rng(seed);
  for (let row = 0; row < 8; row++) for (let col = -1; col < 9; col++) {
    const off = row % 2 ? 16 : 0;
    x.fillStyle = `hsl(${13 + r() * 9} ${42 + r() * 14}% ${36 + r() * 11}%)`;
    x.fillRect(col * 32 + off + 1, row * 16 + 1, 30, 14);
  }
  const tex = new THREE.CanvasTexture(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(rx, ry); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}
const TEX = { wall: brickTex(7, 2.4, 3), dome: brickTex(7, 1.6, 4), chim: brickTex(1, 5, 5), pil: brickTex(.7, 2, 6), top: brickTex(2.4, .4, 7) };
const cutPlane = new THREE.Plane(V(-1, 0, 0), 1e4);
const steelO = { metalness: .55, roughness: .4, flatShading: false };
function makeKiln(hero) {
  const R = group(scene);
  const clip = hero ? { clippingPlanes: [cutPlane], clipShadows: true } : {};
  const bm = (map, o = {}) => new THREE.MeshStandardMaterial({ map, roughness: .95, side: THREE.DoubleSide, ...clip, ...o });
  const body = group(R);
  mesh(new THREE.CylinderGeometry(KR, KR, KH, 48, 1, true, HA, Math.PI * 2 - 2 * HA), bm(TEX.wall), 0, KH / 2, 0, body);
  mesh(new THREE.CylinderGeometry(KR - .3, KR - .3, KH, 48, 1, true, HA + .08, Math.PI * 2 - 2 * HA - .16), bm(TEX.wall, { color: 0x8a6a5a }), 0, KH / 2, 0, body);
  const dome = mesh(new THREE.SphereGeometry(KR, 40, 14, 0, Math.PI * 2, 0, Math.PI / 2), bm(TEX.dome), 0, KH, 0, body); dome.scale.y = DOME;
  const floor = mesh(new THREE.CircleGeometry(KR - .05, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f8a84, roughness: 1, ...clip }), 0, .14, 0, body);
  floor.castShadow = false;
  // mouth: two brick piers, steel lintel, brick cap
  const portal = group(R);
  for (const sx of [-2, 2]) mesh(new THREE.BoxGeometry(.8, 3.05, 1.7), bm(TEX.pil), sx, 1.525, 2.2, portal);
  mesh(new THREE.BoxGeometry(5, .22, 1.76), new THREE.MeshStandardMaterial({ color: 0x5b3424, roughness: .6, metalness: .3, ...clip }), 0, 3.16, 2.2, portal);
  mesh(new THREE.BoxGeometry(4.8, .5, 1.7), bm(TEX.top), 0, 3.52, 2.2, portal);
  // the mouth is walled up for the cycle
  const seal = mesh(new THREE.BoxGeometry(3.2, 3.05, .3).translate(0, 1.525, 0), bm(TEX.pil, { color: 0xc9b39a }), 0, 0, 2.85, R);
  // chimney
  const chimney = mesh(new THREE.BoxGeometry(.9, 7.5, .9).translate(0, 3.75, 0), bm(TEX.chim), -3.75, 0, -2.2, R);
  // vapour line: dome -> collector -> condensation tank (the hero's tank sits at the head of the row)
  const pipe = bezierTube([V(0, 4.45, -1.4), V(0, 5.05, -2.5), V(0, 4.7, -3.9), V(0, 3.4, -4.6), V(0, 2.95, -4.6)], .17, 0xcfd5da, R, 48, steelO);
  const parts = { R, body, portal, seal, chimney, pipe };
  if (!hero) return parts;

  pipe.material = pipe.material.clone(); pipe.material.clippingPlanes = [cutPlane];
  // condensation tank at the head of the row, fed by the collector
  const TK = V(-5.8, 0, .4);
  const toTank = bezierTube([V(0, 2.95, -4.6), V(-4.3, 2.95, -4.6), V(-5.8, 2.95, -3.3), V(-5.8, 2.95, -.6), V(-5.8, 2.6, .4), V(-5.8, 2.05, .4)], .17, 0xcfd5da, R, 40, steelO);
  const tank = group(R, TK.x, 0, TK.z);
  mesh(new THREE.BoxGeometry(1.5, .16, 1.5), M(0x6b4d2c), 0, .08, 0, tank);
  mesh(new THREE.BoxGeometry(1.4, 1.75, 1.4), new THREE.MeshStandardMaterial({ color: 0xf3f2ee, transparent: true, opacity: .42, roughness: .3, depthWrite: false }), 0, 1.04, 0, tank).castShadow = false;
  const liquid = mesh(new THREE.BoxGeometry(1.3, 1, 1.3).translate(0, .5, 0), M(0x8a4b12, { roughness: .2, transparent: true, opacity: .92 }), 0, .2, 0, tank);
  for (const [lx, lz] of [[-.7, -.7], [.7, -.7], [-.7, .7], [.7, .7]]) mesh(new THREE.BoxGeometry(.06, 1.8, .06), M(0x9aa0a6, { metalness: .6 }), lx, 1.04, lz, tank);
  // upright logs inside, already in place when the kiln is shown closed (loading is not shown, owners 2026-12-18)
  const slots = [], rr = rng(91), sp = .3;
  for (let row = 0, b = -2.42; b <= 2.42; b += sp * .87, row++) for (let a = -2.42; a <= 2.42; a += sp) {
    const bx = a + (row % 2 ? sp / 2 : 0);
    if (bx * bx + b * b > 2.42 * 2.42) continue;
    slots.push([bx + (rr() - .5) * .04, b, .11 + rr() * .04]);
  }
  slots.sort((p, q) => p[1] - q[1]);
  const logs = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, LOG_L, 7), new THREE.MeshStandardMaterial({ color: C.wood, roughness: .9, flatShading: true, emissive: 0x000000 }), slots.length);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    slots.forEach(([x, z, r], i) => { q.setFromEuler(new THREE.Euler((rr() - .5) * .05, rr() * 3, (rr() - .5) * .05)); m.compose(V(x, .16 + LOG_L / 2, z), q, s.set(r, 1, r)); logs.setMatrixAt(i, m); }); }
  logs.castShadow = logs.receiveShadow = true; logs.userData.n = slots.length; logs.count = 0; R.add(logs);
  const glow = new THREE.PointLight(0xff7a2a, 0, 9, 1.6); glow.position.set(0, 1.6, 0); R.add(glow);
  // probes (front, centre, back, gas outlet)
  const domeY = r => KH + DOME * Math.sqrt(KR * KR - r * r);
  const probePos = [V(-.5, domeY(1.6), 1.5), V(-.5, domeY(.5), 0), V(-.5, domeY(1.6), -1.5), V(-.22, 5.0, -2.9)];
  const probes = probePos.map((p, i) => {
    const g = group(R, p.x, p.y, p.z);
    mesh(new THREE.CylinderGeometry(.06, .06, .45, 10), M(0xb9bec4, { metalness: .8 }), 0, .2, 0, g);
    const tip = mesh(new THREE.SphereGeometry(.1, 14, 10), new THREE.MeshStandardMaterial({ color: 0x331a08, emissive: 0xF08A24, emissiveIntensity: 0 }), 0, .45, 0, g);
    if (i === 3) g.rotation.z = Math.PI / 2;
    return { g, tip };
  });
  // control box on a post with a live chart
  const ctrl = group(R, -3.6, 0, 3.4);
  mesh(new THREE.BoxGeometry(.12, 1.6, .12), M(0x555b61), 0, .8, 0, ctrl);
  mesh(new THREE.BoxGeometry(.95, .7, .2), M(0xe9ebee, { metalness: .2, roughness: .5 }), 0, 1.85, 0, ctrl);
  const cv = document.createElement('canvas'); cv.width = 320; cv.height = 220;
  const ctex = new THREE.CanvasTexture(cv); ctex.colorSpace = THREE.SRGBColorSpace;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(.8, .55), new THREE.MeshBasicMaterial({ map: ctex, toneMapped: false }));
  screen.position.set(0, 1.86, .105); ctrl.add(screen);
  const cables = probePos.map((p, i) => {
    const a = p.clone().add(V(0, i === 3 ? 0 : .3, 0)), b = V(-3.6, 2.2, 3.4);
    const mid = a.clone().lerp(b, .5).add(V(0, 1.2, 0));
    return bezierTube([a, mid, b], .022, 0x1f2326, R, 32, { metalness: 0, roughness: .8 });
  });
  return { ...parts, toTank, tank, liquid, logs, glow, probes, ctrl, ctex, cv, cables };
}
const hero = makeKiln(true);
hero.R.position.copy(HERO);
const ROW = [32.5, 40, 47.5, 55];
const others = ROW.map(x => { const p = makeKiln(false); p.R.position.set(x, 0, 0); p.seal.visible = true; return p; });
// shared collector behind the row
const collector = mesh(cylX(.2, ROW[ROW.length - 1] - HERO.x + 1, 14), M(0xcfd5da, steelO), (HERO.x + ROW[ROW.length - 1]) / 2 + .5, 2.95, -4.6, scene);
// cut logs waiting by the kiln, and the charcoal patio in front of the row
const plantStack = makeStack(scene, HERO.x - 9.4, .05, 7.6, 12, 7);
const patio = mesh(new THREE.BoxGeometry(44, .03, 4).translate(0, .015, 0), M(0x2f2c2a, { roughness: 1 }), 37, .12, 10.2, scene); patio.castShadow = false;
const coalHeap = group(scene, HERO.x + 1.5, 0, 10.2);
{
  const r = rng(61), n = 260;
  const ch = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.2, 0), M(C.charcoal, { roughness: .6, metalness: .1 }), n);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 1.6, h = (1 - rad / 1.6) * 1.0 + r() * .15; m.compose(p.set(Math.cos(a) * rad * 1.2, h, Math.sin(a) * rad * .7), q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), s.setScalar(.7 + r() * .8)); ch.setMatrixAt(i, m); }
  ch.castShadow = ch.receiveShadow = true; coalHeap.add(ch);
}

// front loader with a log grab: only shown taking the charcoal out to the patio (loading is not shown)
function makeLoader() {
  const T = group(scene);
  const y = M(0xf0b323, { roughness: .55 }), d = M(0x2a2c2e), tyre = M(0x1d1d1f, { roughness: 1 });
  mesh(new THREE.BoxGeometry(2.6, 1.1, 1.6), y, -.3, .95, 0, T);
  mesh(new THREE.BoxGeometry(1.2, 1.25, 1.35), M(0x263238, { roughness: .2, metalness: .3 }), -.25, 2.1, 0, T);
  mesh(new THREE.BoxGeometry(1.4, .1, 1.55), y, -.25, 2.78, 0, T);
  for (const wx of [-1, .6]) for (const sz of [-.95, .95]) mesh(new THREE.CylinderGeometry(.48, .48, .38, 16).rotateX(Math.PI / 2), tyre, wx, .48, sz, T);
  for (const sz of [-.88, .88]) mesh(new THREE.BoxGeometry(2.7, .2, .18), y, .35, 2.05, sz, T).rotation.z = -.28;
  mesh(new THREE.BoxGeometry(.3, .3, 1.9), d, 1.65, 1.75, 0, T);
  const grab = group(T, 1.95, 0, 0);
  mesh(new THREE.BoxGeometry(.12, .9, 1.3), d, 0, 1.95, 0, grab);
  for (const sz of [-.62, .62]) for (const gy of [1.45, 2.25]) mesh(new THREE.BoxGeometry(.9, .22, .12), d, .5, gy, sz, grab);
  const bundle = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, LOG_L, 7), new THREE.MeshStandardMaterial({ color: C.wood, roughness: .9, flatShading: true }), 24);
  { const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), r = rng(17); let i = 0;
    for (let a = -.5; a <= .51; a += .25) for (let b = -.5; b <= .51; b += .25) { if (a * a + b * b > .33) continue; const rad = .11 + r() * .03; m.compose(V(.5 + a, 1.75, b), q.identity(), s.set(rad, 1, rad)); bundle.setMatrixAt(i++, m); }
    bundle.count = i; }
  bundle.castShadow = true; grab.add(bundle);
  return { T, grab, bundle };
}
const loader = makeLoader();
// one trip: stack -> kiln mouth -> back; u in 0..1
const LD = { stack: V(HERO.x - 6.2, 0, 7.6), mouth: V(HERO.x, 0, 5.15), patio: V(HERO.x + 1.5, 0, 6.9) };
function loaderTrip(u, from, to, yawFrom, yawTo) {
  const go = ease(prog(u, .15, .48)), back = ease(prog(u, .62, .95)), k = go * (1 - back);
  const p = from.clone().lerp(to, k); p.z += Math.sin(k * Math.PI) * 1.4;
  return { p, yaw: lerp(yawFrom, yawTo, k), carry: u > .1 && u < .55 };
}

// telehandler (used at the plant and for export)
function makeTelehandler() {
  const T = group(scene);
  const y = M(C.yellow, { roughness: .55 }), d = M(0x2a2c2e), tyre = M(0x1d1d1f, { roughness: 1 });
  mesh(new THREE.BoxGeometry(3.4, .9, 1.6), y, 0, 1.05, 0, T);
  mesh(new THREE.BoxGeometry(1.1, 1.5, 1), M(0x263238, { roughness: .2, metalness: .3 }), -.3, 2.2, .45, T);
  mesh(new THREE.BoxGeometry(1.2, .1, 1.05), y, -.3, 3, .45, T);
  for (const sx of [-1.1, 1.1]) for (const sz of [-.85, .85]) mesh(new THREE.CylinderGeometry(.55, .55, .4, 16).rotateX(Math.PI / 2), tyre, sx, .55, sz, T);
  const boom = group(T, -1.2, 1.8, -.35);
  mesh(new THREE.BoxGeometry(4.6, .42, .42).translate(2.3, 0, 0), y, 0, 0, 0, boom);
  const forks = group(boom, 4.6, 0, 0);
  mesh(new THREE.BoxGeometry(.1, 1.1, 1.2), d, .1, -.25, 0, forks);
  for (const s of [-.35, .35]) mesh(new THREE.BoxGeometry(1.2, .07, .12), d, .7, -.75, s, forks);
  return { T, boom, forks };
}

// ---------- SCENE 6: by-products ----------
const BY = V(67, 0, -4);
const byp = group(scene, BY.x, 0, BY.z);
{
  // protected charcoal store: roof on posts over a black pile
  const roofM = M(0xa9aeb3, { metalness: .6, roughness: .4 });
  for (const sx of [-3.2, 3.2]) for (const sz of [-2.2, 2.2]) mesh(new THREE.BoxGeometry(.18, 3.4, .18), M(0x5e646a, { metalness: .5 }), -6 + sx, 1.7, sz, byp);
  mesh(new THREE.BoxGeometry(7.2, .14, 5.2), roofM, -6, 3.45, 0, byp);
  const r = rng(77);
  const chunk = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(.22, 0), M(C.charcoal, { roughness: .6, metalness: .1 }), 520);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, rad = Math.sqrt(r()) * 2.3, h = (1 - rad / 2.3) * 1.5 + r() * .25;
    m.compose(p.set(-6 + Math.cos(a) * rad * 1.15, h, Math.sin(a) * rad * .8), q.setFromEuler(new THREE.Euler(r() * 3, r() * 3, r() * 3)), s.setScalar(.7 + r() * .8));
    chunk.setMatrixAt(i, m);
  }
  chunk.castShadow = chunk.receiveShadow = true; byp.add(chunk);
  // pyroligneous acid: three IBC tanks maturing
  for (let i = 0; i < 3; i++) {
    const g = group(byp, 0.6 + i * 1.5, 0, 0);
    mesh(new THREE.BoxGeometry(1.2, .15, 1.2), M(0x6b4d2c), 0, .08, 0, g);
    mesh(new THREE.BoxGeometry(1.1, 1.15, 1.1), new THREE.MeshStandardMaterial({ color: 0xf2f0ea, transparent: true, opacity: .45, roughness: .3, depthWrite: false }), 0, .75, 0, g).castShadow = false;
    mesh(new THREE.BoxGeometry(1, .85 - i * .12, 1).translate(0, (.85 - i * .12) / 2, 0), M(0x8a4b12, { roughness: .2 }), 0, .2, 0, g);
    for (const [lx, lz] of [[-.55, -.55], [.55, -.55], [-.55, .55], [.55, .55]]) mesh(new THREE.BoxGeometry(.05, 1.2, .05), M(0x9aa0a6, { metalness: .6 }), lx, .75, lz, g);
  }
  // briquetting: press + pallet of briquettes
  const press = group(byp, 7.2, 0, -.2);
  mesh(new THREE.BoxGeometry(1.8, 1.3, 1.3), M(0x4a5058, { metalness: .5, roughness: .5 }), 0, .65, 0, press);
  mesh(new THREE.CylinderGeometry(.75, .3, 1, 4), M(0x5c636b, { metalness: .5 }), 0, 1.8, 0, press).rotation.y = Math.PI / 4;
  mesh(new THREE.BoxGeometry(1.6, .18, .5), M(0x2b2e31), 1.6, .8, 0, press);
  const bq = new THREE.InstancedMesh(new THREE.CylinderGeometry(.07, .07, .16, 6).rotateZ(Math.PI / 2), M(0x26262a, { roughness: .7 }), 600);
  let k = 0;
  for (let yy = 0; yy < 6; yy++) for (let xx = 0; xx < 10; xx++) for (let zz = 0; zz < 10; zz++) {
    m.compose(p.set(9.9 + xx * .17, .26 + yy * .15, -1 + zz * .16), q.identity(), s.setScalar(1)); bq.setMatrixAt(k++, m);
  }
  bq.castShadow = bq.receiveShadow = true; byp.add(bq);
  mesh(new THREE.BoxGeometry(1.8, .16, 1.7), M(0x8a6a42), 10.7, .08, -.25, byp);
}

// ---------- SCENE 7: packing + export ----------
const PK = V(90, 0, 3);
const bigbags = [];
{
  const bagM = M(0xe9e5da, { roughness: .95 });
  for (let i = 0; i < 6; i++) {
    const g = group(scene, PK.x - 6 + (i % 3) * 1.4, 0, PK.z - 2 + Math.floor(i / 3) * 1.4);
    mesh(new THREE.BoxGeometry(1.2, .14, 1.2), M(0x8a6a42), 0, .07, 0, g);
    const b = mesh(new THREE.BoxGeometry(1.08, 1.15, 1.08), bagM, 0, .72, 0, g);
    for (const [lx, lz] of [[-.4, -.4], [.4, -.4], [-.4, .4], [.4, .4]]) mesh(new THREE.TorusGeometry(.12, .025, 5, 10, Math.PI), M(0xd8d2c2), lx, 1.3, lz, g);
    bigbags.push(g);
  }
  // 5 / 10 / 30 kg bags on a pallet
  const sm = group(scene, PK.x - 6, 0, PK.z + 2.4);
  mesh(new THREE.BoxGeometry(2.4, .14, 1.2), M(0x8a6a42), 0, .07, 0, sm);
  const sizes = [[.55, .14, .36], [.7, .17, .45], [.9, .22, .55]];
  for (let col = 0; col < 3; col++) for (let yy = 0; yy < 5; yy++) {
    const [w, h, d] = sizes[col];
    mesh(new THREE.BoxGeometry(w, h, d), M(col === 2 ? 0xb89466 : 0xc9a874, { roughness: 1 }), -.75 + col * .78, .14 + h / 2 + yy * h, 0, sm);
  }
}
const truck = group(scene);
{
  const cab = M(0xe8e8e6, { roughness: .5 }), dark = M(0x222428), tyre = M(0x1d1d1f, { roughness: 1 });
  mesh(new THREE.BoxGeometry(2.3, 2.6, 2.4), cab, 7.6, 2.1, 0, truck);
  mesh(new THREE.BoxGeometry(.05, 1, 2.1), M(0x263238, { roughness: .1, metalness: .4 }), 8.76, 2.6, 0, truck);
  mesh(new THREE.BoxGeometry(14.5, .35, 2.2), dark, .5, 1.0, 0, truck);
  for (const sx of [-5.5, -4.4, -3.3, 6.8, 8]) for (const sz of [-1, 1]) mesh(new THREE.CylinderGeometry(.5, .5, .4, 14).rotateX(Math.PI / 2), tyre, sx, .5, sz, truck);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 64;
  const x = cv.getContext('2d'); x.fillStyle = '#4b5a26'; x.fillRect(0, 0, 512, 64);
  for (let i = 0; i < 512; i += 8) { x.fillStyle = i % 16 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,255,.06)'; x.fillRect(i, 0, 4, 64); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  mesh(new THREE.BoxGeometry(12.2, 2.6, 2.44), new THREE.MeshStandardMaterial({ map: tex, roughness: .7, metalness: .2 }), 0, 2.5, 0, truck);
  mesh(new THREE.BoxGeometry(.04, 2.3, 2.14), M(0x121314, { roughness: 1 }), -6.1, 2.45, 0, truck); // open rear door
}
const tele = makeTelehandler();
const carried = (() => { const g = bigbags[5].clone(); scene.add(g); return g; })();

// ---------- particles (steam, vapour to condenser, drips, gas back to the burner) ----------
function stream(n, color, size, opacity) {
  const im = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(size, 1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }), n);
  im.frustumCulled = false; scene.add(im); return im;
}
const P = { steam: stream(70, 0xf2f2f2, .32, .38), vapour: stream(60, 0xd9a35c, .14, .85), gas: stream(50, 0x8fd0ff, .12, .9), drip: stream(10, 0x8a4b12, .06, 1), smoke: stream(40, 0x9aa1a7, .3, .22) };
const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpS = new THREE.Vector3(), tmpP = new THREE.Vector3();
function setStream(im, k, fn) {
  for (let i = 0; i < im.count; i++) {
    const r = fn(i);
    if (!r || k <= 0) { tmpM.makeScale(0, 0, 0); im.setMatrixAt(i, tmpM); continue; }
    tmpM.compose(r.p, tmpQ.identity(), tmpS.setScalar(r.s * k)); im.setMatrixAt(i, tmpM);
  }
  im.instanceMatrix.needsUpdate = true;
}
const frac = x => x - Math.floor(x);

// ---------- camera path ----------
const KEYS = [
  [0, [-10, 78, 96], [-58, 0, -2]],
  [6, [-44, 40, 50], [-62, 0, -1]],
  [17.2, [-54, 30, 38], [-62, 0, -1]],
  [19.2, [-78, 12, 19], [-66, 1, -4]],
  [26, [-50, 11, 18], [-49, 1.2, -4]],
  [29.6, [-39, 9, 19], [-37, 1.2, 3]],
  [31.2, [-7.5, 6.4, 11.5], [-12.6, 1.2, .5]],
  [39.8, [-6.6, 7, 12.6], [-12.2, 1.2, .6]],
  [41.4, [36, 11, 22], [25, 2, 0]],
  [48.6, [31.5, 7.4, 13.5], [25, 2.4, .3]],
  [51.2, [30.5, 7.8, 13], [25, 2.4, .3]],
  [53.6, [48, 16, 29], [35, 1.5, 0]],
  [55.4, [34, 5.6, 11], [25, 1.6, 3]],
  [57.6, [33.4, 5.8, 10.4], [25, 1.8, 2]],
  [59.4, [31.2, 3.9, 7.6], [24.4, 2.1, -.2]],
  [74, [30.7, 4.3, 8.4], [24.4, 2.1, -.2]],
  [75.6, [30, 5.6, 14.5], [25, 1.5, 3.5]],
  [77.8, [70, 10.5, 15], [67.5, 1.4, -4]],
  [84, [67.5, 9.5, 13.5], [67.5, 1.4, -4]],
  [85.6, [80.5, 9, 22], [89, 1.6, 7]],
  [91.4, [95, 9.5, 27], [93, 1.8, 11]],
  [95.6, [122, 11, 30], [124, 1.6, 12]],
  [98.6, [52, 92, 128], [12, 0, -2]],
  [104, [44, 86, 120], [10, 0, -2]],
];
function cameraAt(t) {
  let i = 0; while (i < KEYS.length - 2 && t > KEYS[i + 1][0]) i++;
  const [ta, pa, la] = KEYS[i], [tb, pb, lb] = KEYS[i + 1];
  const k = ease(prog(t, ta, tb));
  const p = V(...pa).lerp(V(...pb), k), l = V(...la).lerp(V(...lb), k);
  // subtle handheld drift
  p.x += Math.sin(t * .37) * .12; p.y += Math.sin(t * .29 + 1) * .08;
  camera.position.copy(p); camera.lookAt(l); camera.updateMatrixWorld();
  return l;
}

// ---------- copy ----------
const SCENES = [
  { a: 6, b: 18.4, n: '01', title: 'Verificación técnica y legal del área', text: 'Antes de intervenir revisamos la documentación legal, el análisis satelital y el censo forestal en campo.' },
  { a: 18.4, b: 30.4, n: '02', title: 'Recolección y clasificación de la biomasa', text: 'Recogemos residuos forestales de origen legal y los clasificamos antes de procesarlos.' },
  { a: 30.4, b: 40.8, n: '03', title: 'Procesamiento de la madera', text: 'Los troncos se cortan y preparan en el sitio para cargar los hornos.' },
  { a: 40.8, b: 55, n: '04', title: 'Hornos circulares automatizados', text: 'Hornos circulares automatizados diseñados para controlar el proceso y recuperar los condensables como ácido piroleñoso.' },
  { a: 55, b: 74.6, n: '05', title: 'Carbonización controlada', text: 'La madera se carboniza en el horno cerrado. Cada etapa se monitorea en tiempo real con cuatro sondas conectadas a Piroliswiss Control.' },
  { a: 74.6, b: 84.6, n: '06', title: 'Separación de subproductos', text: 'El ácido piroleñoso se destina a decantación y maduración, los finos de carbón al proceso de briquetado y el carbón vegetal a almacenamiento protegido de humedad.' },
  { a: 84.6, b: 96.4, n: '07', title: 'Empaque, logística y exportación', text: 'Integramos empaque, almacenamiento y logística de despacho para llevar el producto final desde planta hasta clientes industriales y mercados internacionales.' },
];
const EXTRA = {
  '01': [[8.5, 'Documentación legal'], [10.5, 'Análisis satelital'], [12.5, 'Censo forestal en campo']],
  '04': [[49.6, 'Cuatro sondas por horno, conectadas a Piroliswiss Control'], [52, '+90 hornos por planta, proyectado. Planta 1 en desarrollo']],
  '07': [[87, 'A granel, big-bags de 400 kg y bolsas de 5, 10 y 30 kg']],
};
const PHASES = [
  { name: 'Secado', range: '< 200 °C', lo: 90, hi: 195, text: 'La madera pierde su humedad. El vapor de agua sale por la chimenea antes de que empiece la descomposición.' },
  { name: 'Torrefacción', range: '200–280 °C', lo: 200, hi: 278, text: 'La hemicelulosa se descompone y la madera se oscurece. Los primeros vapores se condensan como ácido piroleñoso.' },
  { name: 'Carbonización', range: '280–450 °C', lo: 282, hi: 448, text: 'Celulosa y lignina se descomponen y liberan vapores y gases. Los vapores se condensan como ácido piroleñoso.' },
  { name: 'Refinado', range: '450–550 °C', lo: 452, hi: 546, text: 'Se expulsan los últimos volátiles y sube el carbono fijo. Sale un carbón más estable y de calidad constante.' },
];
const PH0 = 59.6, PHL = 3.6; // phase timing
const PROBES = ['Frente', 'Centro', 'Fondo', 'Salida de gases'];
const PROBE_OFF = [0, -9, -21, -34];

const $ = id => document.getElementById(id);
const el = { lower: $('lower'), num: $('num'), title: $('title'), text: $('text'), extra: $('extra'), intro: $('intro'), end: $('end'), phase: $('phase'), labels: $('labels'), scrim: $('scrim'),
  phK: $('phK'), phN: $('phN'), phR: $('phR'), phT: $('phT'), phX: $('phX'), bars: [...document.querySelectorAll('#phase .bar i')] };
const labelEls = {};
function label(key, text, world, op) {
  let d = labelEls[key];
  if (!d) { d = labelEls[key] = document.createElement('div'); d.className = 'lb'; d.textContent = text; el.labels.appendChild(d); }
  if (op <= 0.01) { d.style.opacity = 0; return; }
  const p = world.clone().project(camera);
  d.style.left = ((p.x + 1) / 2 * W) + 'px'; d.style.top = ((1 - p.y) / 2 * H) + 'px'; d.style.opacity = op;
}
let lastScene = -1, lastExtra = '';
function hud(t) {
  el.intro.style.opacity = fade(t, .4, 6.2, .8);
  el.end.style.opacity = prog(t, 97.8, 99);
  el.scrim.style.opacity = t > 96.4 ? lerp(.9, 1, prog(t, 97, 99)) : .9;
  const si = SCENES.findIndex(s => t >= s.a && t < s.b);
  if (si !== lastScene) {
    lastScene = si; lastExtra = '';
    if (si >= 0) { const s = SCENES[si]; el.num.textContent = s.n; el.title.textContent = s.title; el.text.textContent = s.text; el.extra.innerHTML = ''; }
  }
  if (si >= 0) {
    const s = SCENES[si];
    el.lower.style.opacity = fade(t, s.a, s.b, .55);
    el.lower.style.transform = `translateY(${(1 - easeOut(prog(t, s.a, s.a + .8))) * 18}px)`;
    const ex = (EXTRA[s.n] || []).filter(([ta]) => t >= ta);
    const sig = s.n + ex.length;
    if (sig !== lastExtra) { lastExtra = sig; el.extra.innerHTML = ex.map(([, txt]) => `<div>${s.n === '01' ? '<span>Verificado</span>' : ''}${txt}</div>`).join(''); }
    [...el.extra.children].forEach((d, i) => { d.style.opacity = easeOut(prog(t, ex[i][0], ex[i][0] + .5)); });
  } else el.lower.style.opacity = 0;

  // phase panel
  const pt = (t - PH0) / PHL;
  el.phase.style.opacity = Math.min(prog(t, PH0 - .4, PH0 + .2), 1 - prog(t, 73.8, 74.4));
  if (pt >= -.2 && pt < 4.2) {
    const pi = clamp(Math.floor(pt), 0, 3), f = clamp(pt - pi), ph = PHASES[pi];
    el.phK.textContent = `Fase ${pi + 1} de 4`; el.phN.textContent = ph.name; el.phR.textContent = ph.range; el.phX.textContent = ph.text;
    el.bars.forEach((b, i) => b.classList.toggle('on', i <= pi));
    const base = lerp(ph.lo, ph.hi, f);
    el.phT.innerHTML = PROBES.map((n, i) => `<tr><td>${n}</td><td>${Math.max(ph.lo - 25, Math.round(base + PROBE_OFF[i] * (pi === 0 ? .4 : 1)))} °C</td></tr>`).join('');
  }
}

// ---------- the frame ----------
const woodKeys = [[0, 0x9a6b3f, 0x000000], [1, 0x6e4626, 0x000000], [2, 0x2d221c, 0x9a2e00], [3, 0x232224, 0x7a2600], [4, 0x1a1a1c, 0x000000]];
const cA = new THREE.Color(), cB = new THREE.Color();
function woodState(p, out, emis) {
  let i = 0; while (i < woodKeys.length - 2 && p > woodKeys[i + 1][0]) i++;
  const [ka, a, ea] = woodKeys[i], [kb, b, eb] = woodKeys[i + 1], k = clamp((p - ka) / (kb - ka));
  out.set(a).lerp(cB.set(b), k); emis.set(ea).lerp(cB.set(eb), k);
}

function renderAt(t) {
  t = clamp(t, 0, DURATION);
  const look = cameraAt(t);

  // sun follows the action so the shadow map stays sharp
  sun.position.copy(look).add(V(-40, 70, 45)); sun.target.position.copy(look); sun.target.updateMatrixWorld();

  // scene 1: boundary + scan
  const bk = prog(t, 6.5, 9);
  boundary.line.material.opacity = bk; boundary.line.material.color.set(t > 13.5 ? C.leaf : 0xffffff);
  boundary.line.geometry.setDrawRange(0, bk > 0 ? 5 : 0);
  boundary.posts.forEach((p, i) => { const k = easeOut(prog(t, 6.6 + i * .3, 7.4 + i * .3)); p.scale.set(1, Math.max(k, .001), 1); p.position.y = .8 * k; });
  const sk = prog(t, 9.2, 13.4);
  scan.sheet.visible = sk > 0 && sk < 1;
  scan.sheet.position.x = lerp(AREA.x0, AREA.x1, sk);
  scan.grid.material.opacity = .35 * Math.min(prog(t, 9.2, 10), 1 - prog(t, 15, 18));
  scan.grid.scale.x = (AREA.x1 - AREA.x0) * Math.max(sk, .001); scan.grid.position.x = AREA.x0 + (AREA.x1 - AREA.x0) * sk / 2;

  // scene 2: tractor
  const tp = tractorPose(t);
  tractor.position.set(tp.x, 0, tp.z); tractor.rotation.y = tp.yaw; tractor.updateMatrixWorld(true);
  const tq = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, tp.yaw, 0));
  const slotQ = new THREE.Quaternion();
  collect.forEach(c => {
    // time when the trailer passes the log
    const pass = 18.6 + (7.4) * clamp(invTractorX(c.x - 1.0));
    const k = ease(prog(t, pass, pass + .9));
    const slotW = c.local.clone().applyMatrix4(trailer.matrixWorld);
    // unloading: each log arcs from the trailer onto its place in the pile (no log passes through the tractor)
    const u0 = UNLOAD0 + c.j * UNLOAD_STEP, ku = ease(prog(t, u0, u0 + UNLOAD_DUR));
    if (ku >= 1) { c.lg.visible = false; return; }
    c.lg.visible = true;
    if (ku > 0) {
      const pl = pileLogs[16 + c.j]; pl.updateMatrixWorld(true);
      const dst = new THREE.Vector3().setFromMatrixPosition(pl.matrixWorld), dq = new THREE.Quaternion().setFromRotationMatrix(pl.matrixWorld);
      c.lg.position.copy(slotW).lerp(dst, ku); c.lg.position.y += Math.sin(ku * Math.PI) * 2.4;
      c.lg.quaternion.copy(tq).slerp(dq, ku); return;
    }
    c.lg.position.copy(c.ground.p).lerp(slotW, k); c.lg.position.y += Math.sin(k * Math.PI) * 2.2;
    slotQ.copy(tq);
    c.lg.quaternion.copy(c.ground.q).slerp(slotQ, k);
  });
  pileLogs.forEach((lg, i) => {
    lg.scale.setScalar(1);
    const j = i - 16;
    if (j < 0) { lg.visible = true; return; }
    if (j < collect.length) { lg.visible = t >= UNLOAD0 + j * UNLOAD_STEP + UNLOAD_DUR; return; } // placed by the flying log
    const k = easeOut(prog(t, 29.4 + (j - collect.length) * .08, 29.9 + (j - collect.length) * .08)); // a few more settle on top
    lg.visible = k > 0; lg.scale.setScalar(Math.max(k, .001));
  });

  // scene 3: saw
  blade.rotation.x = t * 30;
  const cyc = 2.6, ct = t - 31.4, ci = Math.floor(ct / cyc), cf = frac(ct / cyc);
  const sawing = ct >= 0 && ci < 3;
  sawLog.visible = sawing;
  if (sawing) { sawLog.position.set(SAW.x - 3.2 + ease(clamp(cf / .45)) * 2.6, 1.28, SAW.z); }
  fly.forEach((f, j) => {
    const k = sawing ? ease(prog(cf, .45 + j * .1, .8 + j * .1)) : 0;
    f.visible = sawing && k > 0 && k < 1;
    const a = V(SAW.x + .5 + j * .35, 1.3, SAW.z), b = V(SAW.x + 6.4, 1.6, 2.4 + (j - 1) * .8);
    f.position.copy(a).lerp(b, k); f.position.y += Math.sin(k * Math.PI) * 1.2; f.rotation.y = Math.PI / 2 + k * 2;
  });
  const fillA = Math.floor(basketA.userData.n * (0.25 + .75 * prog(t, 31.6, 39.6)));
  basketA.userData.billets.count = fillA;

  // scene 4: build the kiln
  const kb = ease(prog(t, 41.6, 43.8));      // walls rise
  const kdm = ease(prog(t, 43.4, 45.2));     // dome closes
  const kpo = easeOut(prog(t, 44.6, 45.8));  // mouth piers and lintel
  const kp = prog(t, 45.6, 48.4);            // chimney, vapour line, tank
  const kc = prog(t, 48.8, 50.6);            // probes + cables
  hero.R.visible = t > 41.4;
  const wallsK = Math.max(kb, .001);
  hero.body.children[0].scale.y = wallsK; hero.body.children[0].position.y = KH / 2 * wallsK;
  hero.body.children[1].scale.y = wallsK; hero.body.children[1].position.y = KH / 2 * wallsK;
  hero.body.children[2].scale.set(Math.max(kdm, .001), DOME * Math.max(kdm, .001), Math.max(kdm, .001)); hero.body.children[2].visible = kdm > 0;
  hero.portal.scale.y = Math.max(kpo, .001); hero.portal.visible = kpo > 0;
  hero.chimney.scale.y = Math.max(easeOut(prog(kp, 0, .5)), .001);
  growTube(hero.pipe, kp * 1.6); growTube(hero.toTank, (kp - .35) * 1.8);
  hero.tank.scale.setScalar(Math.max(easeOut(prog(kp, .55, 1)), .001));
  hero.cables.forEach((c, i) => growTube(c, prog(kc, i * .12, .5 + i * .12)));
  hero.ctrl.scale.setScalar(Math.max(easeOut(prog(t, 48.4, 49.2)), .001));
  const rowK = i => easeOut(prog(t, 51.6 + i * .35, 52.6 + i * .35));
  others.forEach((o, i) => { const k = rowK(i); o.R.scale.setScalar(Math.max(k, .001)); o.R.visible = k > 0; });
  collector.scale.x = Math.max(rowK(3), .001); collector.position.x = HERO.x + (ROW[3] - HERO.x + 1) * collector.scale.x / 2; collector.visible = rowK(0) > 0;
  // loading is not shown: the mouth is simply walled up
  let lp = { p: LD.stack.clone(), yaw: Math.PI, carry: false }, fill = t >= 57.0 ? 1 : 0;
  // unloading: charcoal out to the patio
  const UN = [75.0, 77.8];
  if (t >= UN[0]) {
    const u = prog(t, UN[0], UN[1]);
    const goIn = ease(prog(u, 0, .3)), goOut = ease(prog(u, .4, .85));
    const p = LD.stack.clone().lerp(LD.mouth, goIn).lerp(LD.patio, goOut);
    lp = { p, yaw: lerp(lerp(Math.PI, Math.PI / 2, goIn), -Math.PI / 2, goOut), carry: u > .3 && u < .9 };
    fill = 1 - ease(prog(u, .28, .4)) * .5;
  }
  loader.T.position.copy(lp.p); loader.T.rotation.y = lp.yaw;
  loader.T.visible = t > 74.9 && t < 78.2;
  loader.bundle.visible = lp.carry;
  hero.logs.count = Math.round(hero.logs.userData.n * clamp(fill));
  const sealK = ease(prog(t, 57.0, 57.8)) * (1 - ease(prog(t, 74.6, 75.1)));
  hero.seal.scale.y = Math.max(sealK, .001); hero.seal.visible = sealK > 0;
  // carbonisation state
  const pp = clamp((t - PH0) / PHL, 0, 4);
  const inst = hero.logs;
  woodState(pp, inst.material.color, inst.material.emissive);
  inst.material.emissiveIntensity = t < 74.6 ? .45 : 0;
  woodState(t > 75 ? 4 : 0, loader.bundle.material.color, cB);
  // cutaway reveal
  const rv = ease(prog(t, 57.8, 59.4)) * (1 - ease(prog(t, 73.6, 74.6)));
  cutPlane.constant = HERO.x + .02 + (1 - rv) * 6;
  const heat = t > 58 && t < 74.4 ? (pp < 1 ? .5 + pp * .2 : pp < 3 ? .8 : .5) : 0;
  hero.glow.intensity = heat * 30 * rv + heat * 4;
  // probes
  hero.probes.forEach((p, i) => { const k = easeOut(prog(t, 49 + i * .25, 49.6 + i * .25)); p.g.scale.setScalar(Math.max(k, .001)); p.tip.material.emissiveIntensity = k * (1.2 + (heat ? Math.sin(t * 6 + i) * .6 + 1 : 0)); });
  // acid tank level
  hero.liquid.scale.y = Math.max(.05 + 1.3 * prog(t, PH0 + PHL * .8, PH0 + PHL * 4), .05);
  // particles
  const steamK = t > PH0 - .4 && pp < 1.15 ? 1 : 0;
  const chimTop = HERO.clone().add(V(-3.75, 7.6, -2.2));
  setStream(P.steam, steamK, i => { const u = frac(i / 70 + t * .35); const r = rng(i * 7 + 1); return { p: chimTop.clone().add(V((r() - .5) * u * 2.4 + u * 1.2, u * 5, (r() - .5) * u * 2.4)), s: .5 + u * 1.6 }; });
  const vapK = pp > .85 && pp < 3.9 && t < 74.4 ? 1 : 0;
  setStream(P.vapour, vapK, i => { const u = frac(i / 60 + t * .45); const c = u < .5 ? hero.pipe.userData.curve.getPointAt(u * 2) : hero.toTank.userData.curve.getPointAt(u * 2 - 1); return { p: c.add(HERO), s: 1 }; });
  setStream(P.gas, 0, () => null);
  const dripK = pp > 1 && t < 74.4 ? 1 : 0;
  const drip0 = HERO.clone().add(V(-5.8, 2.0, .4));
  setStream(P.drip, dripK, i => { const u = frac(i / 10 + t * .9); return { p: drip0.clone().add(V(0, -u * .9, 0)), s: 1.6 }; });
  setStream(P.smoke, 0, () => null);
  // control screen
  if (t > 48 && t < 76) drawControl(t, pp);

  // scene 7: telehandler + truck
  const tt = prog(t, 86, 90.2);
  // turn first, away from the truck, then drive up to the container's rear door (it used to swing the boom into the container wall)
  const teleStart = V(PK.x + .6, 0, PK.z - .6), teleMid = V(PK.x - 4.4, 0, PK.z + 2.6), teleEnd = V(PK.x - 4.4, 0, PK.z + 9);
  const ta = ease(prog(tt, 0, .5)), tb = ease(prog(tt, .5, 1));
  tele.T.position.copy(teleStart).lerp(teleMid, ta).lerp(teleEnd, tb);
  tele.T.rotation.y = lerp(Math.PI, 2 * Math.PI, ease(prog(tt, .05, .5)));
  tele.boom.rotation.z = lerp(.05, .14, ease(prog(tt, .55, 1))); // bag at door height
  if (t < 85) { tele.T.position.copy(teleStart); tele.T.rotation.y = Math.PI; tele.boom.rotation.z = .05; }
  carried.visible = t > 86 && t < 90.75;
  if (carried.visible) {
    tele.T.updateMatrixWorld(true); carried.position.copy(V(.75, -.82, 0).applyMatrix4(tele.forks.matrixWorld)); carried.quaternion.copy(tele.T.quaternion);
    carried.position.x += 1.6 * ease(prog(t, 90.2, 90.75)); // pushed in through the open door
  }
  bigbags[5].visible = t < 86;
  const drive = ease(prog(t, 90.8, 96.4));
  truck.position.set(PK.x + 7 + drive * 42, 0, PK.z + 9);

  hud(t);
  // labels
  const L = (k, txt, pos, a, b) => label(k, txt, pos, fade(t, a, b, .4));
  L('ret', 'Horno circular automatizado', HERO.clone().add(V(-.2, 5.5, 1.2)), 46.2, 51);
  L('cond', 'Recuperación de condensables', HERO.clone().add(V(-5.8, 2.7, .4)), 47.8, 51);
  L('ctrl', 'Piroliswiss Control', HERO.clone().add(V(-3.6, 2.75, 3.4)), 49.4, 51.4);
  L('acid', 'Vapores al tanque de ácido piroleñoso', HERO.clone().add(V(2.4, 4.3, -3.4)), 63, 73.6);
  L('patio', 'Patio de carbón', HERO.clone().add(V(1.5, 2.2, 10.2)), 76.6, 78.2);
  L('coal', 'Carbón vegetal', BY.clone().add(V(-6, 4.3, 0)), 78.2, 84.4);
  L('acid2', 'Ácido piroleñoso', BY.clone().add(V(2.1, 2, 0)), 78.6, 84.4);
  L('brq', 'Briquetas', BY.clone().add(V(9.3, 2.8, -.3)), 79, 84.4);
  L('bb', 'Big-bags de 400 kg', V(PK.x - 4.6, 2, PK.z - 1.3), 85.8, 90.5);
  L('bags', 'Bolsas de 5, 10 y 30 kg', V(PK.x - 6, 1.7, PK.z + 2.4), 86.2, 90.5);

  renderer.render(scene, camera);
}
function invTractorX(x) { // inverse of the tractor's x(t) on the straight section, returns 0..1 of [18.6, 26]
  let lo = 0, hi = 1;
  for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; const xv = lerp(-80, -48, ease(m) * .85 + m * .15); if (xv < x) lo = m; else hi = m; }
  return lo;
}
function drawControl(t, pp) {
  const x = hero.cv.getContext('2d'), w = 320, h = 220;
  x.fillStyle = '#ffffff'; x.fillRect(0, 0, w, h);
  x.fillStyle = '#111'; x.font = '600 22px Geist, sans-serif'; x.fillText('Horno 01', 16, 32);
  x.fillStyle = '#D40000'; x.fillRect(16, 44, 40, 4);
  x.strokeStyle = '#e2e2e2'; x.lineWidth = 1;
  for (let i = 0; i < 4; i++) { x.beginPath(); x.moveTo(16, 70 + i * 36); x.lineTo(w - 16, 70 + i * 36); x.stroke(); }
  x.strokeStyle = '#F08A24'; x.lineWidth = 4; x.beginPath();
  const n = Math.max(2, Math.floor(clamp(pp / 4) * 60));
  for (let i = 0; i < n; i++) {
    const q = i / 59 * 4, ph = PHASES[clamp(Math.floor(q), 0, 3)], f = q - Math.floor(q);
    const v = (q >= 4 ? 546 : lerp(ph.lo, ph.hi, f)) / 560;
    const X = 16 + i / 59 * (w - 32), Y = 178 - v * 112;
    i ? x.lineTo(X, Y) : x.moveTo(X, Y);
  }
  x.stroke();
  hero.ctex.needsUpdate = true;
}

// ---------- boot ----------
window.renderAt = renderAt;
window.DURATION = DURATION;
await document.fonts.ready;
window.ready = true;

const params = new URLSearchParams(location.search);
function fit() { const s = Math.min(innerWidth / W, (innerHeight - (params.has('rec') ? 0 : 44)) / H); stage.style.transform = `scale(${params.has('rec') ? 1 : s})`; }
fit(); addEventListener('resize', fit);
if (params.has('rec')) { renderAt(0); }
else {
  document.body.classList.add('player');
  const scrub = $('scrub'), tt = $('tt'), pp = $('pp');
  let playing = !params.has('t'), t0 = performance.now() - (+params.get('t') || 0) * 1000, cur = +params.get('t') || 0;
  pp.onclick = () => { playing = !playing; pp.textContent = playing ? 'Pausa' : 'Play'; t0 = performance.now() - cur * 1000; };
  scrub.oninput = () => { cur = +scrub.value; t0 = performance.now() - cur * 1000; renderAt(cur); tt.textContent = cur.toFixed(1) + ' s'; };
  pp.textContent = playing ? 'Pausa' : 'Play';
  const loop = () => { if (playing) { cur = ((performance.now() - t0) / 1000) % DURATION; scrub.value = cur; tt.textContent = cur.toFixed(1) + ' s'; renderAt(cur); } requestAnimationFrame(loop); };
  renderAt(cur); loop();
}
