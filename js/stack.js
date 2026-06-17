// Architecture stack scene: the exploded layer cake from the Python
// asyncio app down to Linux sockets/epoll, with calls flowing down the
// left edge and replies/notifications flowing up the right edge.
import * as THREE from 'three';
import { mountScene, pointer, makeLabel, FlowLine, lightRig, starfield } from './utils.js';

const LAYERS = [
  { name: 'Python app · asyncio', color: 0x7cffb2 },
  { name: 'pyNetX API · pybind11 bridge', color: 0x59e3ff },
  { name: 'C++ engine · pool · reactors', color: 0xff5db1 },
  { name: 'libssh2 · SSH-2 · NETCONF', color: 0xffb454 },
  { name: 'kernel · TCP · epoll', color: 0xc792ff },
];

export function initStack(canvas) {
  mountScene(canvas, () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.02);

    const camera = new THREE.PerspectiveCamera(40, 2, 0.1, 120);
    camera.position.set(0, 4.6, 13.2);
    camera.lookAt(0, -0.2, 0);

    lightRig(scene);
    scene.add(starfield(260, 38));

    const world = new THREE.Group();
    scene.add(world);

    const slabGeo = new THREE.BoxGeometry(7.6, 0.34, 4.8);
    const slabs = LAYERS.map((layer, i) => {
      const holder = new THREE.Group();
      const mesh = new THREE.Mesh(slabGeo, new THREE.MeshStandardMaterial({
        color: 0x0b1322,
        roughness: 0.35,
        metalness: 0.55,
        emissive: layer.color,
        emissiveIntensity: 0.13,
        transparent: true,
        opacity: 0.92,
      }));
      mesh.add(new THREE.LineSegments(
        new THREE.EdgesGeometry(slabGeo),
        new THREE.LineBasicMaterial({ color: layer.color, transparent: true, opacity: 0.85 }),
      ));
      holder.add(mesh);

      const label = makeLabel(layer.name, {
        worldHeight: 0.52,
        border: `#${new THREE.Color(layer.color).getHexString()}66`,
      });
      label.position.set(5.95, 0.06, 0.3);
      holder.add(label);

      holder.userData.index = i;
      world.add(holder);
      return holder;
    });

    // request path (down, cyan) and response path (up, amber)
    const top = (LAYERS.length - 1) / 2;
    const span = 2.6; // refined per-frame; static endpoints are fine for a vertical line
    const downCurve = new THREE.LineCurve3(
      new THREE.Vector3(-2.9, top * 1.35 + 0.8, 0.6),
      new THREE.Vector3(-2.9, -top * 1.35 - 0.8, 0.6),
    );
    const upCurve = new THREE.LineCurve3(
      new THREE.Vector3(2.9, -top * 1.35 - 0.8, 0.6),
      new THREE.Vector3(2.9, top * 1.35 + 0.8, 0.6),
    );
    const down = new FlowLine(downCurve, { color: 0x59e3ff, count: 6, speed: 0.22, size: 0.17 });
    const up = new FlowLine(upCurve, { color: 0xffb454, count: 6, speed: 0.19, size: 0.17 });
    world.add(down.group, up.group);

    const callLabel = makeLabel('RPC calls ↓', { worldHeight: 0.5 });
    callLabel.position.set(-2.9, top * 1.35 + 1.6, 0.6);
    const replyLabel = makeLabel('replies · notifications ↑', {
      worldHeight: 0.5, border: 'rgba(255,180,84,0.45)', color: '#ffe2b8',
    });
    replyLabel.position.set(2.9, -top * 1.35 - 1.6, 0.6);
    world.add(callLabel, replyLabel);
    void span;

    return {
      scene,
      camera,
      update(dt, t) {
        // breathing explode/collapse
        const spacing = 1.18 + 0.26 * (0.5 + 0.5 * Math.sin(t * 0.45));
        slabs.forEach((holder) => {
          const i = holder.userData.index;
          const targetY = (top - i) * spacing;
          holder.position.y += (targetY - holder.position.y) * Math.min(1, dt * 4);
        });
        down.update(dt);
        up.update(dt);

        world.rotation.y += ((pointer.x * 0.3 + 0.45) - world.rotation.y) * dt * 2;
        world.rotation.x += ((pointer.y * 0.06) - world.rotation.x) * dt * 2;
      },
    };
  });
}
