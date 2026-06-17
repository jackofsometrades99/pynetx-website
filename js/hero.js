// Hero scene: the pyNetX C++ core orbited by NETCONF devices, with
// RPC traffic (cyan, outbound) and replies/notifications (amber, inbound)
// streaming along SSH links.
import * as THREE from 'three';
import {
  mountScene, pointer, makeLabel, glowSprite, attachGlow, updateFlash,
  FlowLine, deviceNode, starfield, lightRig,
} from './utils.js';

export function initHero(canvas) {
  mountScene(canvas, ({ renderer }) => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.022);

    const camera = new THREE.PerspectiveCamera(46, 2, 0.1, 120);
    camera.position.set(0, 2.2, 16.5);

    lightRig(scene);
    scene.add(starfield(520, 46));

    const world = new THREE.Group();
    scene.add(world);

    /* --- central core ------------------------------------------------ */
    const core = new THREE.Group();
    const coreGeo = new THREE.IcosahedronGeometry(1.55, 1);
    const coreMesh = new THREE.Mesh(coreGeo, new THREE.MeshStandardMaterial({
      color: 0x0a1424,
      metalness: 0.7,
      roughness: 0.28,
      emissive: 0x59e3ff,
      emissiveIntensity: 0.22,
      flatShading: true,
    }));
    coreMesh.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(coreGeo),
      new THREE.LineBasicMaterial({ color: 0x7deaff, transparent: true, opacity: 0.55 }),
    ));
    core.add(coreMesh);
    core.add(glowSprite(0x59e3ff, 6.5));

    // orbital ring hinting at the reactor/event loops inside
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(2.5, 0.025, 8, 90),
      new THREE.MeshBasicMaterial({ color: 0x59e3ff, transparent: true, opacity: 0.35 }),
    );
    ring.rotation.x = Math.PI / 2.4;
    core.add(ring);
    const ring2 = ring.clone();
    ring2.rotation.x = -Math.PI / 2.6;
    ring2.rotation.y = Math.PI / 3;
    core.add(ring2);

    world.add(core);

    /* --- devices + traffic ------------------------------------------- */
    const flows = [];
    const devices = [];
    const N = 9;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const r = 6.8 + (i % 2) * 1.1;
      const pos = new THREE.Vector3(
        Math.cos(a) * r,
        Math.sin(i * 2.3) * 1.7,
        Math.sin(a) * r,
      );
      const dev = deviceNode(i % 3 === 2 ? 0xffb454 : 0x59e3ff, 0.8);
      dev.position.copy(pos);
      dev.userData.phase = Math.random() * Math.PI * 2;
      world.add(dev);
      devices.push(dev);

      const start = pos.clone().normalize().multiplyScalar(1.9);
      const lift = pos.clone().multiplyScalar(0.5)
        .add(new THREE.Vector3(0, 2.2 + Math.sin(a * 3) * 1.4, 0));

      // outbound RPCs
      flows.push(new FlowLine(new THREE.QuadraticBezierCurve3(start, lift, pos), {
        color: 0x59e3ff, count: 4, speed: 0.16 + Math.random() * 0.1, size: 0.16,
      }));
      // inbound replies / notifications
      const dip = pos.clone().multiplyScalar(0.5)
        .add(new THREE.Vector3(0, -2.0 - Math.cos(a * 2) * 1.2, 0));
      flows.push(new FlowLine(new THREE.QuadraticBezierCurve3(pos, dip, start), {
        color: 0xffb454, count: 3, speed: 0.13 + Math.random() * 0.08, size: 0.15, lineOpacity: 0.1,
      }));
    }
    flows.forEach((f) => world.add(f.group));

    /* --- animation ---------------------------------------------------- */
    return {
      scene,
      camera,
      update(dt, t) {
        world.rotation.y += dt * 0.05;
        coreMesh.rotation.y += dt * 0.25;
        coreMesh.rotation.x = Math.sin(t * 0.4) * 0.2;
        ring.rotation.z += dt * 0.4;
        ring2.rotation.z -= dt * 0.3;

        devices.forEach((dev) => {
          dev.position.y += Math.sin(t * 0.9 + dev.userData.phase) * dt * 0.25;
          const g = dev.userData.glow;
          g.material.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.6 + dev.userData.phase));
          updateFlash(dev, dt);
        });
        flows.forEach((f) => f.update(dt));

        camera.position.x += (pointer.x * 1.6 - camera.position.x) * dt * 1.6;
        camera.position.y += (2.2 - pointer.y * 1.1 - camera.position.y) * dt * 1.6;
        camera.lookAt(0, 0, 0);
      },
    };
  });
}
