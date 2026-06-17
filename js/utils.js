// Shared three.js helpers for the pyNetX documentation scenes.
import * as THREE from 'three';

/* ------------------------------------------------------------------ */
/* Pointer (normalized -1..1, shared by every scene for parallax)      */
/* ------------------------------------------------------------------ */
export const pointer = { x: 0, y: 0 };
window.addEventListener('pointermove', (e) => {
  pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
  pointer.y = (e.clientY / window.innerHeight) * 2 - 1;
}, { passive: true });

/* ------------------------------------------------------------------ */
/* Scene host: renderer + resize + visibility-gated RAF loop           */
/* ------------------------------------------------------------------ */
export function mountScene(canvas, factory) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const api = factory({ canvas, renderer });
  const { scene, camera } = api;

  let active = false;
  let raf = 0;
  let last = performance.now();
  let elapsed = Math.random() * 10; // desync scenes

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  function frame(now) {
    if (!active) return;
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    elapsed += dt;
    api.update?.(dt, elapsed);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }

  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting && !active) {
      active = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    } else if (!entry.isIntersecting && active) {
      active = false;
      cancelAnimationFrame(raf);
    }
  }, { threshold: 0.04 }).observe(canvas);

  return api;
}

/* ------------------------------------------------------------------ */
/* Easing                                                              */
/* ------------------------------------------------------------------ */
export const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

/* ------------------------------------------------------------------ */
/* Canvas-texture text labels rendered as sprites                      */
/* ------------------------------------------------------------------ */
export function makeLabel(text, opts = {}) {
  const {
    fontSize = 38,
    color = '#cfeeff',
    border = 'rgba(89, 227, 255, 0.45)',
    bg = 'rgba(7, 13, 26, 0.84)',
    worldHeight = 0.62,
  } = opts;

  const font = `600 ${fontSize}px "Space Grotesk", "Inter", sans-serif`;
  const pad = fontSize * 0.62;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  c.width = Math.ceil(tw + pad * 2);
  c.height = Math.ceil(fontSize * 2.05);

  const r = Math.min(18, c.height / 2 - 1);
  ctx.beginPath();
  ctx.roundRect(1.5, 1.5, c.width - 3, c.height - 3, r);
  ctx.fillStyle = bg;
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, c.width / 2, c.height / 2 + fontSize * 0.06);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;

  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  }));
  sprite.scale.set(worldHeight * (c.width / c.height), worldHeight, 1);
  sprite.renderOrder = 10;
  return sprite;
}

/* ------------------------------------------------------------------ */
/* Soft radial glow sprite                                             */
/* ------------------------------------------------------------------ */
let _glowTex = null;
function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.28)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}

export function glowSprite(color = 0x59e3ff, scale = 1) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTexture(),
    color,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  }));
  sprite.scale.setScalar(scale);
  return sprite;
}

/* Attach a glow halo to a node and let `flash()` make it pop briefly. */
export function attachGlow(obj, color, scale = 1.6) {
  const g = glowSprite(color, scale);
  obj.add(g);
  obj.userData.glow = g;
  obj.userData.glowBase = scale;
  obj.userData.flashT = 0;
  return g;
}

export function flash(obj, amount = 1.6) {
  obj.userData.flashT = 1;
  obj.userData.flashAmt = amount;
}

export function updateFlash(obj, dt) {
  const g = obj.userData.glow;
  if (!g) return;
  let f = obj.userData.flashT || 0;
  if (f > 0) {
    f = Math.max(0, f - dt * 2.4);
    obj.userData.flashT = f;
  }
  const amt = obj.userData.flashAmt || 1.6;
  g.scale.setScalar(obj.userData.glowBase * (1 + amt * f * 0.55));
  g.material.opacity = 0.5 + 0.5 * f;
}

/* ------------------------------------------------------------------ */
/* FlowLine: a dim path with bright particles streaming along it       */
/* ------------------------------------------------------------------ */
export class FlowLine {
  constructor(curve, opts = {}) {
    const {
      color = 0x59e3ff,
      count = 5,
      speed = 0.2,
      size = 0.13,
      lineOpacity = 0.16,
    } = opts;

    this.curve = curve;
    this.speed = speed;
    this.count = count;
    this.group = new THREE.Group();

    const lineGeo = new THREE.BufferGeometry().setFromPoints(curve.getPoints(72));
    this.line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({
      color, transparent: true, opacity: lineOpacity,
    }));
    this.group.add(this.line);

    this.offsets = Array.from({ length: count }, (_, i) => i / count + Math.random() * 0.4 / count);
    this.t = Math.random();

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      color,
      size,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }));
    this.points.frustumCulled = false;
    this.group.add(this.points);
    this.update(0);
  }

  update(dt) {
    this.t = (this.t + dt * this.speed) % 1;
    const pos = this.points.geometry.attributes.position;
    for (let i = 0; i < this.count; i++) {
      const p = this.curve.getPoint((this.t + this.offsets[i]) % 1);
      pos.setXYZ(i, p.x, p.y, p.z);
    }
    pos.needsUpdate = true;
  }
}

/* ------------------------------------------------------------------ */
/* PulseSystem: one-shot glowing payloads travelling along a curve     */
/* ------------------------------------------------------------------ */
export class PulseSystem {
  constructor(parent) {
    this.parent = parent;
    this.active = [];
    this.pool = [];
    this.geo = new THREE.SphereGeometry(0.11, 10, 10);
  }

  spawn(curve, opts = {}) {
    const { duration = 1.1, color = 0x59e3ff, scale = 1, glow = 2.0, onArrive = null } = opts;
    let mesh = this.pool.pop();
    if (!mesh) {
      mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      mesh.add(glowSprite(0xffffff, 1));
    }
    mesh.material.color.set(color);
    mesh.children[0].material.color.set(color);
    mesh.children[0].scale.setScalar(glow);
    mesh.scale.setScalar(scale);
    mesh.position.copy(curve.getPoint(0));
    this.parent.add(mesh);
    this.active.push({ mesh, curve, t: 0, duration, onArrive });
  }

  update(dt) {
    for (let i = this.active.length - 1; i >= 0; i--) {
      const p = this.active[i];
      p.t += dt / p.duration;
      if (p.t >= 1) {
        this.parent.remove(p.mesh);
        this.pool.push(p.mesh);
        this.active.splice(i, 1);
        p.onArrive?.();
      } else {
        p.mesh.position.copy(p.curve.getPoint(easeInOut(p.t)));
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* CubeStack: visual FIFO queue made of stacked glowing cubes          */
/* ------------------------------------------------------------------ */
export class CubeStack {
  constructor(opts = {}) {
    const { size = 0.34, gap = 0.1, color = 0xffb454, max = 8 } = opts;
    this.size = size;
    this.step = size + gap;
    this.color = color;
    this.max = max;
    this.group = new THREE.Group();
    this.cubes = [];
    this.geo = new THREE.BoxGeometry(size, size, size);
  }

  get count() { return this.cubes.length; }
  get full() { return this.cubes.length >= this.max; }

  push() {
    if (this.full) return false;
    const mesh = new THREE.Mesh(this.geo, new THREE.MeshStandardMaterial({
      color: 0x10182c,
      emissive: this.color,
      emissiveIntensity: 0.65,
      roughness: 0.4,
      metalness: 0.3,
      transparent: true,
      opacity: 0.95,
    }));
    const edges = new THREE.LineSegments(
      new THREE.EdgesGeometry(this.geo),
      new THREE.LineBasicMaterial({ color: this.color, transparent: true, opacity: 0.8 }),
    );
    mesh.add(edges);
    mesh.position.y = (this.cubes.length + 2.2) * this.step; // drop in from above
    mesh.scale.setScalar(0.01);
    this.cubes.push(mesh);
    this.group.add(mesh);
    return true;
  }

  /** Removes the oldest (bottom) cube; returns its world position or null. */
  pop() {
    const mesh = this.cubes.shift();
    if (!mesh) return null;
    const world = new THREE.Vector3();
    mesh.getWorldPosition(world);
    this.group.remove(mesh);
    mesh.material.dispose();
    return world;
  }

  update(dt) {
    const k = Math.min(1, dt * 7);
    this.cubes.forEach((mesh, i) => {
      const targetY = i * this.step + this.size / 2;
      mesh.position.y += (targetY - mesh.position.y) * k;
      const s = mesh.scale.x + (1 - mesh.scale.x) * k;
      mesh.scale.setScalar(s);
    });
  }
}

/* ------------------------------------------------------------------ */
/* Device node: a small "router" box with colored edges + glow         */
/* ------------------------------------------------------------------ */
export function deviceNode(color = 0x59e3ff, w = 1.1) {
  const group = new THREE.Group();
  const geo = new THREE.BoxGeometry(w, w * 0.34, w);
  const body = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0x0c1626,
    roughness: 0.45,
    metalness: 0.6,
    emissive: color,
    emissiveIntensity: 0.14,
  }));
  body.add(new THREE.LineSegments(
    new THREE.EdgesGeometry(geo),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.75 }),
  ));
  group.add(body);
  attachGlow(group, color, w * 1.5);
  group.userData.body = body;
  return group;
}

/* ------------------------------------------------------------------ */
/* Starfield backdrop                                                  */
/* ------------------------------------------------------------------ */
export function starfield(count = 420, radius = 42, color = 0x6e87b8) {
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const v = new THREE.Vector3(
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
      Math.random() * 2 - 1,
    ).normalize().multiplyScalar(radius * (0.45 + Math.random() * 0.55));
    positions.set([v.x, v.y, v.z], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({
    color,
    size: 0.07,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  }));
}

/* ------------------------------------------------------------------ */
/* Standard lighting rig                                               */
/* ------------------------------------------------------------------ */
export function lightRig(scene) {
  scene.add(new THREE.AmbientLight(0x6688cc, 0.55));
  const key = new THREE.PointLight(0x59e3ff, 130, 0, 1.9);
  key.position.set(6, 8, 8);
  scene.add(key);
  const fill = new THREE.PointLight(0xff5db1, 60, 0, 1.9);
  fill.position.set(-8, -4, 6);
  scene.add(fill);
}
