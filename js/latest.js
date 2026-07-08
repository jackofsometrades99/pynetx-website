// v2.0.7 stream-parser + labeled observability scene:
//   coalesced / fragmented / malformed device bytes -> persistent parser buffer ->
//   bounded queue + process-wide NotificationEventBus -> async health monitor, plus
//   next_notification_async() completing through the shared worker/async bridge.
import * as THREE from 'three';
import {
  mountScene, pointer, makeLabel, glowSprite, attachGlow, flash, updateFlash,
  PulseSystem, CubeStack, deviceNode, lightRig, starfield,
} from './utils.js';

const C = {
  notif: 0x59e3ff,
  queued: 0xffb454,
  event: 0xff5db1,
  async: 0x7cffb2,
  guard: 0xc792ff,
  bad: 0xff4d6d,
};

const DEVICE_POS = new THREE.Vector3(6.9, 1.3, 0);
const PARSER_POS = new THREE.Vector3(3.6, 1.15, 0);
const QUEUE_POS = new THREE.Vector3(0.9, 1.05, -1.65);
const BUS_POS = new THREE.Vector3(-1.7, 0.3, 0.1);
const MONITOR_POS = new THREE.Vector3(-6.6, 1.3, 0);
const ASYNC_POS = new THREE.Vector3(-4.7, -2.45, 1.4);
const PY_QUEUE_POS = new THREE.Vector3(-1.15, -2.25, -1.35);

function q(a, b, lift = new THREE.Vector3(0, 1, 0)) {
  const mid = a.clone().lerp(b, 0.5).add(lift);
  return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
}

function station({ color, label, sub = '', shape = 'box', scale = 1 }) {
  const g = new THREE.Group();
  let mesh;
  if (shape === 'diamond') {
    const geo = new THREE.OctahedronGeometry(0.62 * scale, 0);
    mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x0c1626,
      emissive: color,
      emissiveIntensity: 0.45,
      roughness: 0.32,
      metalness: 0.55,
      flatShading: true,
    }));
    mesh.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 }),
    ));
  } else if (shape === 'ring') {
    mesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.85 * scale, 0.07 * scale, 12, 68),
      new THREE.MeshStandardMaterial({
        color: 0x0c1626,
        emissive: color,
        emissiveIntensity: 0.52,
        roughness: 0.35,
        metalness: 0.45,
      }),
    );
  } else if (shape === 'shield') {
    const geo = new THREE.CylinderGeometry(0.55 * scale, 0.75 * scale, 0.72 * scale, 5);
    mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x0c1626,
      emissive: color,
      emissiveIntensity: 0.42,
      roughness: 0.4,
      metalness: 0.5,
    }));
    mesh.rotation.z = Math.PI / 5;
    mesh.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 }),
    ));
  } else {
    const geo = new THREE.BoxGeometry(1.0 * scale, 0.62 * scale, 1.0 * scale);
    mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x0c1626,
      emissive: color,
      emissiveIntensity: 0.36,
      roughness: 0.38,
      metalness: 0.55,
    }));
    mesh.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(geo),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.8 }),
    ));
  }
  g.add(mesh);
  attachGlow(g, color, 2.1 * scale);
  const main = makeLabel(label, {
    worldHeight: 0.48,
    border: `rgba(${(color >> 16) & 255},${(color >> 8) & 255},${color & 255},0.45)`,
  });
  main.position.set(0, -1.18 * scale, 0);
  g.add(main);
  if (sub) {
    const subLabel = makeLabel(sub, {
      worldHeight: 0.36,
      fontSize: 31,
      color: '#a9bdd8',
      bg: 'rgba(7,13,26,0.7)',
      border: 'rgba(94,140,210,0.18)',
    });
    subLabel.position.set(0, -1.72 * scale, 0);
    g.add(subLabel);
  }
  g.userData.mesh = mesh;
  return g;
}

export function initLatest(canvas) {
  mountScene(canvas, () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.015);

    const camera = new THREE.PerspectiveCamera(44, 2, 0.1, 120);
    camera.position.set(0, 3.6, 14.5);
    camera.lookAt(0, -0.3, 0);

    lightRig(scene);
    scene.add(starfield(260, 38));

    const world = new THREE.Group();
    scene.add(world);
    const pulses = new PulseSystem(world);

    const device = deviceNode(C.bad, 1.25);
    device.position.copy(DEVICE_POS);
    world.add(device);
    const deviceLabel = makeLabel('coalesced / malformed NETCONF stream', {
      worldHeight: 0.48,
      border: 'rgba(255,77,109,0.45)',
      color: '#ffd0d8',
    });
    deviceLabel.position.set(DEVICE_POS.x, DEVICE_POS.y - 1.35, DEVICE_POS.z);
    world.add(deviceLabel);

    const guard = station({
      color: C.guard,
      label: 'v2.0.7 stream parser',
      sub: 'rx buffer · EOM split · partial guard',
      shape: 'shield',
      scale: 1.05,
    });
    guard.position.copy(PARSER_POS);
    world.add(guard);

    const queue = new THREE.Group();
    queue.position.copy(QUEUE_POS);
    const qBase = new THREE.Mesh(
      new THREE.BoxGeometry(1.25, 0.16, 1.25),
      new THREE.MeshStandardMaterial({
        color: 0x0c1626,
        emissive: C.queued,
        emissiveIntensity: 0.4,
        roughness: 0.4,
        metalness: 0.4,
      }),
    );
    queue.add(qBase);
    const qStack = new CubeStack({ size: 0.34, gap: 0.09, color: C.queued, max: 6 });
    qStack.group.position.y = 0.18;
    queue.add(qStack.group);
    queue.userData.stack = qStack;
    attachGlow(queue, C.queued, 2.0);
    const qLabel = makeLabel('bounded notification queue', {
      worldHeight: 0.48,
      border: 'rgba(255,180,84,0.45)',
      color: '#ffe2b8',
    });
    qLabel.position.set(0, -1.1, 0);
    queue.add(qLabel);
    world.add(queue);

    const bus = station({
      color: C.event,
      label: 'NotificationEventBus',
      sub: 'malformed + incomplete events',
      shape: 'diamond',
      scale: 1.15,
    });
    bus.position.copy(BUS_POS);
    world.add(bus);

    const monitor = station({
      color: C.async,
      label: 'async health monitor',
      sub: 'event.as_dict() with parser diagnostics',
      shape: 'ring',
      scale: 1.08,
    });
    monitor.position.copy(MONITOR_POS);
    world.add(monitor);

    const asyncWait = station({
      color: C.async,
      label: 'next_notification_async()',
      sub: 'awaitable queue read via worker pool',
      shape: 'ring',
      scale: 0.95,
    });
    asyncWait.position.copy(ASYNC_POS);
    world.add(asyncWait);

    const pyQueue = station({
      color: C.notif,
      label: 'Python notification consumer',
      sub: 'GIL-free next_notification() wait',
      shape: 'box',
      scale: 0.95,
    });
    pyQueue.position.copy(PY_QUEUE_POS);
    world.add(pyQueue);

    const thresholdLabel = makeLabel('malformed_notification + incomplete_notification feed the same event bus', {
      worldHeight: 0.45,
      fontSize: 31,
      bg: 'rgba(26,7,13,0.8)',
      border: 'rgba(255,93,177,0.45)',
      color: '#ffd6ea',
    });
    thresholdLabel.position.set(0.2, 3.35, -0.4);
    world.add(thresholdLabel);

    const partialLabel = makeLabel('coalesced or fragmented XML → persistent buffer → FIFO queue', {
      worldHeight: 0.44,
      fontSize: 30,
      bg: 'rgba(12,8,26,0.78)',
      border: 'rgba(199,146,255,0.42)',
      color: '#ead7ff',
    });
    partialLabel.position.set(2.7, 2.85, 0);
    world.add(partialLabel);

    let partialTimer = 0.3;
    let dropTimer = 1.4;
    let consumeTimer = 1.9;
    let monitorTimer = 2.4;

    function emitHealthEvent(type = 'event') {
      flash(bus, 1.8);
      pulses.spawn(q(BUS_POS, MONITOR_POS, new THREE.Vector3(-0.2, 1.35, 0)), {
        duration: 0.9,
        color: type === 'bad' ? C.bad : C.event,
        glow: 2.4,
        onArrive: () => flash(monitor, 1.5),
      });
    }

    return {
      scene,
      camera,
      update(dt, t) {
        partialTimer -= dt;
        dropTimer -= dt;
        consumeTimer -= dt;
        monitorTimer -= dt;

        // A device can coalesce, fragment or corrupt notification bytes. The parser
        // splits complete frames, buffers tails, and emits health when data is broken.
        if (partialTimer <= 0) {
          partialTimer = 3.4 + Math.random() * 1.8;
          flash(device, 2.2);
          pulses.spawn(q(DEVICE_POS, PARSER_POS, new THREE.Vector3(0, 1.15, 0)), {
            duration: 0.8,
            color: C.bad,
            glow: 2.6,
            onArrive: () => {
              flash(guard, 2.0);
              pulses.spawn(q(PARSER_POS, QUEUE_POS.clone().add(new THREE.Vector3(0, 0.9, 0)), new THREE.Vector3(0, 1.0, 0)), {
                duration: 0.7,
                color: C.guard,
                onArrive: () => {
                  queue.userData.stack.push();
                  flash(queue, 1.4);
                },
              });
              pulses.spawn(q(PARSER_POS, BUS_POS, new THREE.Vector3(0, 1.45, 0)), {
                duration: 0.75,
                color: C.bad,
                glow: 2.3,
                onArrive: () => emitHealthEvent('bad'),
              });
            },
          });
        }

        // Queue pressure: full bounded queue emits queue_full / drop summaries.
        if (dropTimer <= 0) {
          dropTimer = 0.55 + Math.random() * 0.45;
          const ok = queue.userData.stack.push();
          if (!ok) {
            flash(queue, 2.1);
            pulses.spawn(q(QUEUE_POS.clone().add(new THREE.Vector3(0, 1.4, 0)), BUS_POS, new THREE.Vector3(-0.4, 1.2, 0)), {
              duration: 0.72,
              color: C.event,
              glow: 2.5,
              onArrive: () => emitHealthEvent('drop'),
            });
          }
        }

        // Normal notification consumption through the new awaitable helper.
        if (consumeTimer <= 0) {
          consumeTimer = 0.95 + Math.random() * 0.75;
          if (queue.userData.stack.count > 0) {
            queue.userData.stack.pop();
            pulses.spawn(q(QUEUE_POS, ASYNC_POS, new THREE.Vector3(-0.3, 0.9, 0)), {
              duration: 0.78,
              color: C.async,
              onArrive: () => flash(asyncWait, 1.6),
            });
            pulses.spawn(q(ASYNC_POS, PY_QUEUE_POS, new THREE.Vector3(0.1, 0.95, 0)), {
              duration: 0.72,
              color: C.notif,
              onArrive: () => flash(pyQueue, 1.45),
            });
          }
        }

        // Health monitors can also poll; keep the ring alive even between events.
        if (monitorTimer <= 0) {
          monitorTimer = 2.8;
          flash(monitor, 0.8);
        }

        pulses.update(dt);
        queue.userData.stack.update(dt);

        [device, guard, queue, bus, monitor, asyncWait, pyQueue].forEach((obj) => updateFlash(obj, dt));
        bus.userData.mesh.rotation.y += dt * 1.0;
        bus.userData.mesh.rotation.x += dt * 0.6;
        guard.userData.mesh.rotation.y += dt * 0.6;
        monitor.userData.mesh.rotation.z += dt * 0.9;
        asyncWait.userData.mesh.rotation.z -= dt * 0.8;
        device.rotation.y += dt * 0.25;

        thresholdLabel.material.opacity = 0.82 + Math.sin(t * 1.8) * 0.12;
        partialLabel.material.opacity = 0.76 + Math.sin(t * 2.1 + 1.2) * 0.1;

        world.rotation.y += (pointer.x * 0.08 - world.rotation.y) * dt * 2;
        world.rotation.x += (-pointer.y * 0.035 - world.rotation.x) * dt * 2;
      },
    };
  });
}
