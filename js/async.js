// Async RPC pipeline scene: animated "life of an await".
//   asyncio loop -> ThreadPool (least-loaded worker) -> libssh2/socket ->
//   device -> std::future ready -> AsyncFutureDispatcher ->
//   call_soon_threadsafe -> Future resolved on the loop.
// The primary job broadcasts its stage so the HTML step list stays in sync.
import * as THREE from 'three';
import {
  mountScene, pointer, makeLabel, glowSprite, attachGlow, flash, updateFlash,
  easeInOut, CubeStack, deviceNode, lightRig, starfield,
} from './utils.js';

const RING_POS = new THREE.Vector3(-7.3, 0.9, 0);
const DISPATCH_POS = new THREE.Vector3(-4.5, -2.7, 0);
const INTAKE_POS = new THREE.Vector3(0.3, 2.8, 0);
const DEVICE_POS = new THREE.Vector3(7.1, 0.4, 0);
const WORKER_X = [-1.5, -0.3, 0.9, 2.1];
const WORKER_Y = -1.45;

const COLORS = { rpc: 0x59e3ff, reply: 0xffb454, future: 0xff5db1, done: 0x7cffb2 };

function q(a, b, lift) {
  const mid = a.clone().lerp(b, 0.5).add(lift);
  return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
}

export function initAsync(canvas) {
  mountScene(canvas, () => {
    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x05070f, 0.016);

    const camera = new THREE.PerspectiveCamera(44, 2, 0.1, 120);
    camera.position.set(0, 0.4, 13.4);
    camera.lookAt(0, 0, 0);

    lightRig(scene);
    scene.add(starfield(240, 36));

    const world = new THREE.Group();
    scene.add(world);

    /* --- asyncio event loop ring -------------------------------------- */
    const ringGroup = new THREE.Group();
    ringGroup.position.copy(RING_POS);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.15, 0.07, 12, 64),
      new THREE.MeshStandardMaterial({
        color: 0x0c1626, emissive: COLORS.done, emissiveIntensity: 0.5, roughness: 0.35, metalness: 0.4,
      }),
    );
    ringGroup.add(ring);
    const marker = new THREE.Mesh(
      new THREE.SphereGeometry(0.15, 12, 12),
      new THREE.MeshBasicMaterial({ color: COLORS.done }),
    );
    marker.add(glowSprite(COLORS.done, 1.1));
    ringGroup.add(marker);
    attachGlow(ringGroup, COLORS.done, 3.4);
    const ringLabel = makeLabel('asyncio event loop', {
      worldHeight: 0.56, border: 'rgba(124,255,178,0.45)', color: '#d2ffe6',
    });
    ringLabel.position.set(0, -1.95, 0);
    ringGroup.add(ringLabel);
    world.add(ringGroup);

    /* --- dispatcher ----------------------------------------------------- */
    const dispatcher = new THREE.Group();
    dispatcher.position.copy(DISPATCH_POS);
    const dGeo = new THREE.OctahedronGeometry(0.55, 0);
    const dMesh = new THREE.Mesh(dGeo, new THREE.MeshStandardMaterial({
      color: 0x130d1d, emissive: COLORS.future, emissiveIntensity: 0.45, roughness: 0.3, metalness: 0.6, flatShading: true,
    }));
    dMesh.add(new THREE.LineSegments(
      new THREE.EdgesGeometry(dGeo),
      new THREE.LineBasicMaterial({ color: COLORS.future, transparent: true, opacity: 0.85 }),
    ));
    dispatcher.add(dMesh);
    attachGlow(dispatcher, COLORS.future, 2.6);
    const dLabel = makeLabel('AsyncFutureDispatcher · 50 ms batch poll', {
      worldHeight: 0.52, border: 'rgba(255,93,177,0.45)', color: '#ffd6ea',
    });
    dLabel.position.set(0.3, -1.25, 0);
    dispatcher.add(dLabel);
    world.add(dispatcher);

    /* --- thread pool ----------------------------------------------------- */
    const workers = WORKER_X.map((x) => {
      const g = new THREE.Group();
      g.position.set(x, WORKER_Y, 0);
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.3, 0.36, 0.5, 18),
        new THREE.MeshStandardMaterial({
          color: 0x0c1626, emissive: COLORS.rpc, emissiveIntensity: 0.3, roughness: 0.4, metalness: 0.5,
        }),
      );
      g.add(body);
      attachGlow(g, COLORS.rpc, 1.5);
      const stack = new CubeStack({ size: 0.3, gap: 0.09, color: COLORS.rpc, max: 6 });
      stack.group.position.set(0, 0.45, 0);
      g.add(stack.group);
      g.userData.stack = stack;
      world.add(g);
      return g;
    });
    const poolLabel = makeLabel('ThreadPool workers · least-loaded enqueue()', { worldHeight: 0.52 });
    poolLabel.position.set(0.3, WORKER_Y - 1.05, 0);
    world.add(poolLabel);

    /* --- device ----------------------------------------------------------- */
    const device = deviceNode(COLORS.reply, 1.5);
    device.position.copy(DEVICE_POS);
    world.add(device);
    const devLabel = makeLabel('NETCONF device · SSH :830', {
      worldHeight: 0.52, border: 'rgba(255,180,84,0.45)', color: '#ffe2b8',
    });
    devLabel.position.set(7.0, -0.85, 0);
    world.add(devLabel);

    /* --- path annotations -------------------------------------------------- */
    const noteWire = makeLabel('libssh2 write → read until ]]>]]>', {
      worldHeight: 0.44, bg: 'rgba(7,13,26,0.65)', border: 'rgba(89,227,255,0.25)', color: '#9fd8ef',
    });
    noteWire.position.set(4.2, -1.9, 0);
    world.add(noteWire);
    const noteSoon = makeLabel('loop.call_soon_threadsafe(set_result)', {
      worldHeight: 0.44, bg: 'rgba(7,13,26,0.65)', border: 'rgba(124,255,178,0.25)', color: '#b9efcf',
    });
    noteSoon.position.set(-6.6, -2.45, 0);
    world.add(noteSoon);

    /* --- job choreography --------------------------------------------------- */
    // stage: [build curve(workerPos), duration, color, html step]
    const stageDefs = [
      { mk: () => q(RING_POS, INTAKE_POS, new THREE.Vector3(0, 2.4, 0)), dur: 1.5, color: COLORS.rpc, step: 0 },
      { mk: (w) => q(INTAKE_POS, w.clone().add(new THREE.Vector3(0, 2.0, 0)), new THREE.Vector3(0, 0.7, 0)), dur: 0.7, color: COLORS.rpc, step: 0 },
      { mk: (w) => q(w.clone().add(new THREE.Vector3(0, 2.0, 0)), w, new THREE.Vector3(0.15, 0, 0)), dur: 0.8, color: COLORS.rpc, step: 1 },
      { mk: (w) => q(w, DEVICE_POS, new THREE.Vector3(0, -1.8, 0.4)), dur: 1.5, color: COLORS.rpc, step: 2 },
      { mk: (w) => q(DEVICE_POS, w, new THREE.Vector3(0, 1.7, -0.4)), dur: 1.5, color: COLORS.reply, step: 3 },
      { mk: (w) => q(w, DISPATCH_POS, new THREE.Vector3(0, -1.3, 0)), dur: 1.1, color: COLORS.future, step: 4 },
      { mk: () => q(DISPATCH_POS, RING_POS, new THREE.Vector3(-1.4, -0.4, 0)), dur: 1.2, color: COLORS.done, step: 5 },
    ];
    const CYCLE_GAP = 1.4; // idle pause at the loop between cycles

    function makeJobMesh() {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.17, 14, 14),
        new THREE.MeshBasicMaterial({ color: COLORS.rpc }),
      );
      m.add(glowSprite(COLORS.rpc, 1.7));
      world.add(m);
      return m;
    }

    const jobs = [0, 1, 2].map((i) => ({
      mesh: makeJobMesh(),
      stage: -1,
      t: -i * 3.4, // staggered starts (negative t = waiting)
      worker: i % WORKER_X.length,
      curve: null,
      primary: i === 0,
      cycles: i,
    }));

    let lastBroadcast = -1;
    function broadcast(step) {
      if (step === lastBroadcast) return;
      lastBroadcast = step;
      window.dispatchEvent(new CustomEvent('pipeline:stage', { detail: step }));
    }

    function enterStage(job, stage) {
      job.stage = stage;
      job.t = 0;
      const def = stageDefs[stage];
      const wpos = new THREE.Vector3(WORKER_X[job.worker], WORKER_Y, 0);
      job.curve = def.mk(wpos);
      job.mesh.material.color.set(def.color);
      job.mesh.children[0].material.color.set(def.color);
      if (job.primary) broadcast(def.step);

      const workerGroup = workers[job.worker];
      if (stage === 2) { workerGroup.userData.stack.push(); flash(workerGroup, 1.4); }
      if (stage === 3) workerGroup.userData.stack.pop();
    }

    function finishStage(job) {
      const stage = job.stage;
      if (stage === 3) flash(device, 1.8);
      if (stage === 5) flash(dispatcher, 1.8);
      if (stage === 6) flash(ringGroup, 1.6);

      if (stage >= stageDefs.length - 1) {
        job.stage = -1;
        job.t = -CYCLE_GAP;
        job.cycles += 1;
        job.worker = (job.worker + 1 + Math.floor(Math.random() * 2)) % WORKER_X.length;
        job.mesh.visible = false;
      } else {
        enterStage(job, stage + 1);
      }
    }

    /* --- ambient queue churn (other clients sharing the pool) ----------------- */
    let churnTimer = 0;

    return {
      scene,
      camera,
      update(dt, t) {
        jobs.forEach((job) => {
          if (job.stage === -1) {
            job.t += dt;
            if (job.t >= 0) {
              job.mesh.visible = true;
              enterStage(job, 0);
            }
            return;
          }
          job.t += dt / stageDefs[job.stage].dur;
          if (job.t >= 1) {
            finishStage(job);
          } else if (job.curve) {
            job.mesh.position.copy(job.curve.getPoint(easeInOut(job.t)));
          }
        });

        // ambient tasks from "other clients": keep queues alive & uneven
        churnTimer -= dt;
        if (churnTimer <= 0) {
          churnTimer = 0.9 + Math.random() * 1.4;
          const stacks = workers.map((w) => w.userData.stack);
          if (Math.random() < 0.62) {
            // least-loaded selection, exactly like ThreadPool::enqueue
            const target = stacks.reduce((a, b) => (a.count <= b.count ? a : b));
            target.push();
          } else {
            const busy = stacks.filter((s) => s.count > 0);
            if (busy.length) busy[Math.floor(Math.random() * busy.length)].pop();
          }
        }

        workers.forEach((w) => {
          w.userData.stack.update(dt);
          updateFlash(w, dt);
        });
        updateFlash(device, dt);
        updateFlash(dispatcher, dt);
        updateFlash(ringGroup, dt);

        ring.rotation.z += dt * 0.6;
        const ma = t * 2.1;
        marker.position.set(Math.cos(ma) * 1.15, Math.sin(ma) * 1.15, 0);
        dMesh.rotation.y += dt * 0.8;
        device.userData.body.rotation.y += dt * 0.2;

        world.rotation.y += (pointer.x * 0.07 - world.rotation.y) * dt * 2;
        world.rotation.x += (pointer.y * 0.04 - world.rotation.x) * dt * 2;
      },
    };
  });
}
