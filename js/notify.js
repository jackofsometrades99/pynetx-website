// Notification subsystem scene:
//   devices (right) push <notification> XML over dedicated SSH sessions ->
//   epoll reactor thread wakes (EPOLLIN) -> on_notification_ready(fd) ->
//   per-client bounded deque (drop-new when full) ->
//   Python consumes with next_notification().
import * as THREE from 'three';
import {
  mountScene, pointer, makeLabel, glowSprite, attachGlow, flash, updateFlash,
  PulseSystem, CubeStack, deviceNode, lightRig, starfield,
} from './utils.js';

const HUB_POS = new THREE.Vector3(0.6, 0, 0);
const PY_POS = new THREE.Vector3(-7.6, 0.6, 0);
const QUEUE_X = -4.1;
const QUEUE_Z = [-2.6, 0, 2.6];

const C = { notif: 0x59e3ff, queued: 0xffb454, consumed: 0x7cffb2, dead: 0xff4d6d };

function q(a, b, lift) {
  const mid = a.clone().lerp(b, 0.5).add(lift);
  return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
}

export function initNotify(canvas) {
  mountScene(canvas, () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.015);

    const camera = new THREE.PerspectiveCamera(44, 2, 0.1, 120);
    camera.position.set(0, 4.4, 13.6);
    camera.lookAt(0, -0.4, 0);

    lightRig(scene);
    scene.add(starfield(240, 36));

    const world = new THREE.Group();
    scene.add(world);

    const pulses = new PulseSystem(world);

    /* --- epoll reactor hub ----------------------------------------------- */
    const hub = new THREE.Group();
    hub.position.copy(HUB_POS);
    const hubCore = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 0.7, 24),
      new THREE.MeshStandardMaterial({
        color: 0x0c1626, emissive: C.notif, emissiveIntensity: 0.4, roughness: 0.35, metalness: 0.6,
      }),
    );
    hub.add(hubCore);
    const hubRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.25, 0.05, 10, 64),
      new THREE.MeshBasicMaterial({ color: C.notif, transparent: true, opacity: 0.7 }),
    );
    hubRing.rotation.x = Math.PI / 2;
    hub.add(hubRing);
    const hubRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.65, 0.035, 10, 64),
      new THREE.MeshBasicMaterial({ color: C.notif, transparent: true, opacity: 0.35 }),
    );
    hubRing2.rotation.x = Math.PI / 2;
    hub.add(hubRing2);
    attachGlow(hub, C.notif, 3.6);
    const hubLabel = makeLabel('epoll reactor thread · epoll_wait()', { worldHeight: 0.56 });
    hubLabel.position.set(0, 1.7, 0);
    hub.add(hubLabel);
    const hubSub = makeLabel('EPOLLIN | EPOLLERR | EPOLLRDHUP', {
      worldHeight: 0.42, bg: 'rgba(7,13,26,0.65)', border: 'rgba(89,227,255,0.25)', color: '#9fd8ef',
    });
    hubSub.position.set(0, -1.35, 0);
    hub.add(hubSub);
    world.add(hub);

    /* --- devices (right arc) ----------------------------------------------- */
    const devices = [];
    const ND = 12;
    for (let i = 0; i < ND; i++) {
      const a = -1.05 + (i / (ND - 1)) * 2.1;
      const r = 7.0;
      const pos = new THREE.Vector3(
        HUB_POS.x + Math.cos(a) * r,
        Math.sin(i * 1.7) * 0.8,
        Math.sin(a) * r * 0.8,
      );
      const dev = deviceNode(C.notif, 0.95);
      dev.position.copy(pos);
      dev.userData.queueIdx = i % QUEUE_Z.length;
      dev.userData.deadUntil = 0;

      // FD wire to the reactor
      const wireGeo = new THREE.BufferGeometry().setFromPoints(
        q(pos, HUB_POS, new THREE.Vector3(0, 1.0, 0)).getPoints(40),
      );
      const wire = new THREE.Line(wireGeo, new THREE.LineBasicMaterial({
        color: C.notif, transparent: true, opacity: 0.14,
      }));
      dev.userData.wire = wire;
      world.add(wire, dev);
      devices.push(dev);
    }
    const devLabel = makeLabel('devices · notification SSH sessions (one FD each)', {
      worldHeight: 0.52, border: 'rgba(255,180,84,0.35)', color: '#ffe2b8',
    });
    devLabel.position.set(4.4, 3.1, 0);
    world.add(devLabel);

    /* --- per-client queues ---------------------------------------------------- */
    const queues = QUEUE_Z.map((z) => {
      const g = new THREE.Group();
      g.position.set(QUEUE_X, -1.3, z);
      const base = new THREE.Mesh(
        new THREE.BoxGeometry(0.7, 0.12, 0.7),
        new THREE.MeshStandardMaterial({
          color: 0x0c1626, emissive: C.queued, emissiveIntensity: 0.4, roughness: 0.4, metalness: 0.4,
        }),
      );
      g.add(base);
      const stack = new CubeStack({ size: 0.4, gap: 0.1, color: C.queued, max: 7 });
      stack.group.position.y = 0.1;
      g.add(stack.group);
      g.userData.stack = stack;
      attachGlow(g, C.queued, 1.4);
      world.add(g);
      return g;
    });
    const qLabel = makeLabel('per-client notification deques (notif_queue_size)', {
      worldHeight: 0.5, border: 'rgba(255,180,84,0.45)', color: '#ffe2b8',
    });
    qLabel.position.set(QUEUE_X - 0.2, -2.4, 0);
    world.add(qLabel);

    /* --- python consumer ring ---------------------------------------------------- */
    const py = new THREE.Group();
    py.position.copy(PY_POS);
    const pyRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.95, 0.06, 12, 56),
      new THREE.MeshStandardMaterial({
        color: 0x0c1626, emissive: C.consumed, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.4,
      }),
    );
    py.add(pyRing);
    const pyMarker = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 12, 12),
      new THREE.MeshBasicMaterial({ color: C.consumed }),
    );
    pyMarker.add(glowSprite(C.consumed, 1.0));
    py.add(pyMarker);
    attachGlow(py, C.consumed, 2.8);
    const pyLabel = makeLabel('Python · client.next_notification()', {
      worldHeight: 0.54, border: 'rgba(124,255,178,0.45)', color: '#d2ffe6',
    });
    pyLabel.position.set(0, -1.7, 0);
    py.add(pyLabel);
    world.add(py);

    /* --- drop indicator -------------------------------------------------------- */
    const dropLabel = makeLabel('queue full → notification dropped + logged', {
      worldHeight: 0.46, border: 'rgba(255,77,109,0.5)', color: '#ffc4cf', bg: 'rgba(26,7,13,0.8)',
    });
    dropLabel.position.set(QUEUE_X - 0.2, 3.2, 0);
    dropLabel.material.opacity = 0;
    world.add(dropLabel);
    let dropFade = 0;

    /* --- timers ------------------------------------------------------------------ */
    let emitTimer = 0.4;
    let consumeTimer = 1.2;
    let faultTimer = 9;

    return {
      scene,
      camera,
      update(dt, t) {
        const now = t;

        /* device emits a notification */
        emitTimer -= dt;
        if (emitTimer <= 0) {
          emitTimer = 0.3 + Math.random() * 0.55;
          const alive = devices.filter((d) => d.userData.deadUntil < now);
          const dev = alive[Math.floor(Math.random() * alive.length)];
          if (dev) {
            flash(dev, 1.6);
            pulses.spawn(q(dev.position, HUB_POS, new THREE.Vector3(0, 1.0, 0)), {
              duration: 0.9, color: C.notif,
              onArrive: () => {
                flash(hub, 1.5);
                const queue = queues[dev.userData.queueIdx];
                pulses.spawn(q(HUB_POS, queue.position.clone().add(new THREE.Vector3(0, 1.6, 0)),
                  new THREE.Vector3(0, 1.6, 0)), {
                  duration: 0.85, color: C.queued,
                  onArrive: () => {
                    const ok = queue.userData.stack.push();
                    if (!ok) { // bounded queue full -> drop-new
                      dropFade = 1;
                      flash(queue, 2.2);
                    }
                  },
                });
              },
            });
          }
        }

        /* python consumes from the deques */
        consumeTimer -= dt;
        if (consumeTimer <= 0) {
          consumeTimer = 0.45 + Math.random() * 0.5;
          const loaded = queues.filter((qg) => qg.userData.stack.count > 0);
          if (loaded.length) {
            const queue = loaded[Math.floor(Math.random() * loaded.length)];
            queue.userData.stack.pop();
            pulses.spawn(q(queue.position.clone().add(new THREE.Vector3(0, 0.4, 0)), PY_POS,
              new THREE.Vector3(-0.6, 1.2, 0)), {
              duration: 0.8, color: C.consumed,
              onArrive: () => flash(py, 1.5),
            });
          }
        }

        /* occasional dead FD: EPOLLRDHUP -> unregister + mark inactive */
        faultTimer -= dt;
        if (faultTimer <= 0) {
          faultTimer = 11 + Math.random() * 6;
          const alive = devices.filter((d) => d.userData.deadUntil < now);
          const dev = alive[Math.floor(Math.random() * alive.length)];
          if (dev) {
            dev.userData.deadUntil = now + 4.5;
            dev.userData.glow.material.color.set(C.dead);
            dev.userData.wire.material.color.set(C.dead);
            flash(dev, 2.4);
            pulses.spawn(q(dev.position, HUB_POS, new THREE.Vector3(0, 1.0, 0)), {
              duration: 0.7, color: C.dead,
              onArrive: () => flash(hub, 2.0),
            });
          }
        }

        devices.forEach((dev) => {
          if (dev.userData.deadUntil !== 0 && dev.userData.deadUntil < now) {
            dev.userData.deadUntil = 0; // re-registered
            dev.userData.glow.material.color.set(C.notif);
            dev.userData.wire.material.color.set(C.notif);
          }
          const dead = dev.userData.deadUntil >= now;
          dev.userData.wire.material.opacity = dead ? 0.4 : 0.14;
          updateFlash(dev, dt);
        });

        pulses.update(dt);
        queues.forEach((qg) => { qg.userData.stack.update(dt); updateFlash(qg, dt); });
        updateFlash(hub, dt);
        updateFlash(py, dt);

        hubRing.rotation.z += dt * 0.9;
        hubRing2.rotation.z -= dt * 0.5;
        hubCore.rotation.y += dt * 0.6;
        const ma = t * 2.4;
        pyMarker.position.set(Math.cos(ma) * 0.95, Math.sin(ma) * 0.95, 0);

        if (dropFade > 0) dropFade = Math.max(0, dropFade - dt * 0.5);
        dropLabel.material.opacity = dropFade;

        world.rotation.y += (pointer.x * 0.08 - world.rotation.y) * dt * 2;
      },
    };
  });
}
