import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

interface HeroKeychainCanvasProps {
  playEntrance: boolean;
  onReady: () => void;
}

interface CharmSpec {
  thetaDeg: number;
  phiDeg: number;
  spawnZ: number;
  linkCount: number;
  linkLength: number;
  chainRadius: number;
  offsetY: number;
  mass: number;
  radius: number;
  isBeadChain?: boolean;
}

const CHARM_SPECS: CharmSpec[] = [
  { thetaDeg: -60, phiDeg: -72, spawnZ: -0.1, linkCount: 8, linkLength: 0.14, chainRadius: 0.12, offsetY: 0.61, mass: 1.4, radius: 0.5 },
  { thetaDeg: -26, phiDeg: -24, spawnZ: 0.35, linkCount: 9, linkLength: 0.14, chainRadius: 0.08, offsetY: 0.16, mass: 1.1, radius: 0.28, isBeadChain: true },
  { thetaDeg: 2, phiDeg: 0, spawnZ: 0.65, linkCount: 9, linkLength: 0.14, chainRadius: 0.12, offsetY: 0.58, mass: 1.4, radius: 0.52 },
  { thetaDeg: 38, phiDeg: 46, spawnZ: 0.1, linkCount: 10, linkLength: 0.14, chainRadius: 0.12, offsetY: 0.54, mass: 1.4, radius: 0.48 },
  { thetaDeg: 78, phiDeg: 86, spawnZ: -0.2, linkCount: 9, linkLength: 0.14, chainRadius: 0.12, offsetY: 0.63, mass: 1.8, radius: 0.45 },
];

const RING_CENTER = new THREE.Vector3(0, 3.2, 0);
const RING_RADIUS = 0.5;

function createHolographicTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 320;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 320);
    const stops = ['#b8f1ff', '#c9b8ff', '#ffc2ec', '#fff1b8', '#b8ffd9', '#9fc4ff', '#e2b8ff'];
    stops.forEach((col, i) => grad.addColorStop(i / (stops.length - 1), col));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 320);

    for (let i = 0; i < 24; i++) {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#8fa0ff';
      ctx.beginPath();
      const x = ((i * 73) % 240) + 8;
      const y = ((i * 107) % 300) + 10;
      ctx.ellipse(x, y, 22 + (i % 4) * 8, 9 + (i % 3) * 5, (i * 0.4) % Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = 'rgba(17, 20, 24, 0.72)';
    ctx.font = '700 20px sans-serif';
    ctx.fillText('CV · PROOF', 24, 286);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildHangingLoop(yTop: number, material: THREE.Material): THREE.Mesh {
  const geo = new THREE.TorusGeometry(0.075, 0.0225, 14, 28);
  const mesh = new THREE.Mesh(geo, material);
  mesh.rotation.y = Math.PI / 2;
  mesh.position.y = yTop;
  return mesh;
}

function buildCassetteCharm(loopMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const shell = new THREE.Mesh(
    new RoundedBoxGeometry(0.8, 1.02, 0.15, 5, 0.06),
    new THREE.MeshPhysicalMaterial({
      color: 0xdce6ff,
      roughness: 0.06,
      metalness: 0.05,
      transparent: true,
      opacity: 0.36,
      ior: 1.42,
      iridescence: 1,
      iridescenceIOR: 1.7,
      iridescenceThicknessMinimum: 180,
      iridescenceThicknessMaximum: 820,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    })
  );
  group.add(shell);

  const label = new THREE.Mesh(
    new RoundedBoxGeometry(0.6, 0.82, 0.05, 3, 0.03),
    new THREE.MeshPhysicalMaterial({
      map: createHolographicTexture(),
      metalness: 0.22,
      roughness: 0.2,
      iridescence: 1,
      iridescenceIOR: 1.9,
      iridescenceThicknessMinimum: 250,
      iridescenceThicknessMaximum: 900,
      clearcoat: 1,
    })
  );
  group.add(label);

  const tapeWindow = new THREE.Mesh(
    new RoundedBoxGeometry(0.2, 0.5, 0.07, 2, 0.02),
    new THREE.MeshPhysicalMaterial({
      color: 0x2a3a8c,
      metalness: 0.3,
      roughness: 0.25,
      clearcoat: 1,
    })
  );
  group.add(tapeWindow);

  const reelGeo = new THREE.TorusGeometry(0.07, 0.026, 12, 24);
  const reelTop = new THREE.Mesh(reelGeo, loopMat);
  reelTop.position.set(0, 0.17, 0.035);
  const reelBot = new THREE.Mesh(reelGeo, loopMat);
  reelBot.position.set(0, -0.17, 0.035);
  group.add(reelTop, reelBot);
  group.add(buildHangingLoop(0.59, loopMat));
  return group;
}

function buildCobaltBeadCharm(): THREE.Group {
  const group = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x1430e0,
    roughness: 0.12,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 24), mat);
  group.add(bead);
  return group;
}

function buildPearlRingCharm(loopMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const pearlMat = new THREE.MeshPhysicalMaterial({
    color: 0xf7f4f2,
    metalness: 0.05,
    roughness: 0.26,
    iridescence: 0.9,
    iridescenceIOR: 1.35,
    iridescenceThicknessMinimum: 300,
    iridescenceThicknessMaximum: 700,
    sheen: 1,
    sheenColor: new THREE.Color(0xffe6f6),
    sheenRoughness: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.12,
  });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.15, 36, 72), pearlMat);
  group.add(torus);
  group.add(buildHangingLoop(0.56, loopMat));
  return group;
}

function buildOrangeDStampCharm(loopMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-0.24, -0.34);
  shape.lineTo(0.04, -0.34);
  shape.bezierCurveTo(0.28, -0.34, 0.36, -0.18, 0.36, 0);
  shape.bezierCurveTo(0.36, 0.18, 0.28, 0.34, 0.04, 0.34);
  shape.lineTo(-0.24, 0.34);
  shape.closePath();

  const hole = new THREE.Path();
  hole.moveTo(-0.08, -0.17);
  hole.lineTo(0.02, -0.17);
  hole.bezierCurveTo(0.14, -0.17, 0.19, -0.09, 0.19, 0);
  hole.bezierCurveTo(0.19, 0.09, 0.14, 0.17, 0.02, 0.17);
  hole.lineTo(-0.08, 0.17);
  hole.closePath();
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.045,
    bevelSegments: 6,
    curveSegments: 24,
  });
  geo.center();

  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      color: 0xff5512,
      roughness: 0.22,
      clearcoat: 1,
      clearcoatRoughness: 0.06,
    })
  );
  group.add(mesh);
  group.add(buildHangingLoop(0.52, loopMat));
  return group;
}

function buildKeyCharm(loopMat: THREE.Material): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const arcPts: THREE.Vector2[] = [];
  const steps = 28;
  const startA = -0.32 * Math.PI;
  const endA = 1.32 * Math.PI;
  for (let i = 0; i <= steps; i++) {
    const a = startA + ((endA - startA) * i) / steps;
    arcPts.push(new THREE.Vector2(Math.cos(a) * 0.21, 0.36 + Math.sin(a) * 0.21));
  }
  shape.moveTo(arcPts[0]!.x, arcPts[0]!.y);
  for (let i = 1; i < arcPts.length; i++) {
    shape.lineTo(arcPts[i]!.x, arcPts[i]!.y);
  }
  shape.lineTo(-0.06, 0.12);
  shape.lineTo(-0.06, -0.62);
  shape.lineTo(0.01, -0.7);
  shape.lineTo(0.06, -0.66);

  const teeth: Array<[number, number]> = [
    [0.11, -0.6],
    [0.065, -0.52],
    [0.11, -0.45],
    [0.065, -0.37],
    [0.11, -0.3],
    [0.065, -0.22],
    [0.11, -0.14],
  ];
  for (const [tx, ty] of teeth) {
    shape.lineTo(tx, ty);
  }
  shape.lineTo(0.06, -0.08);
  shape.lineTo(0.06, 0.12);
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0.44, 0.055, 0, Math.PI * 2, false);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.045,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.translate(0, 0.065, -0.0225);

  const keyMesh = new THREE.Mesh(
    geo,
    new THREE.MeshPhysicalMaterial({
      color: 0xe4e6ea,
      metalness: 1,
      roughness: 0.16,
      clearcoat: 0.4,
    })
  );
  group.add(keyMesh);

  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 12, 24), loopMat);
  loop.rotation.y = Math.PI / 2;
  loop.position.y = 0.61;
  group.add(loop);
  return group;
}

export function HeroKeychainCanvas({ playEntrance, onReady }: HeroKeychainCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const entranceControlsRef = useRef<{
    triggerEntrance: () => void;
  } | null>(null);
  const hasPlayedEntranceRef = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    let pmrem: THREE.PMREMGenerator;
    let envRT: THREE.WebGLRenderTarget;

    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.setClearColor(0xe3e9f2, 0);
      pmrem = new THREE.PMREMGenerator(renderer);
      envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    } catch {
      setWebglFailed(true);
      onReadyRef.current();
      return;
    }

    const scene = new THREE.Scene();
    scene.environment = envRT.texture;
    scene.environmentIntensity = 1.05;

    const rimLight = new THREE.DirectionalLight(0xffffff, 1.6);
    rimLight.position.set(-29, -14.8, -35);
    rimLight.target.position.set(0, 2.2, 0);
    scene.add(rimLight, rimLight.target);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.1);
    keyLight.position.set(6, 10, 12);
    scene.add(keyLight);

    const cameraRig = new THREE.Group();
    cameraRig.position.set(0, reducedMotion ? 0 : -4, 10);
    scene.add(cameraRig);

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 500);
    cameraRig.add(camera);

    const steelMat = new THREE.MeshStandardMaterial({
      color: 0xa9afba,
      metalness: 1,
      roughness: 0.2,
    });
    const loopMat = new THREE.MeshStandardMaterial({
      color: 0xcfd3da,
      metalness: 1,
      roughness: 0.18,
    });
    const cobaltMat = new THREE.MeshPhysicalMaterial({
      color: 0x1430e0,
      roughness: 0.12,
      clearcoat: 1,
      clearcoatRoughness: 0.04,
    });

    const mainRing = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 0.04, 24, 64), steelMat);
    mainRing.position.copy(RING_CENTER);
    scene.add(mainRing);

    const metalLinkGeo = new THREE.TorusGeometry(0.062, 0.02, 10, 22);
    metalLinkGeo.scale(1, 1.5, 1);
    const beadGeo = new THREE.SphereGeometry(0.068, 16, 16);

    interface ChainRuntime {
      spec: CharmSpec;
      anchor: THREE.Vector3;
      nodes: THREE.Vector3[];
      prevNodes: THREE.Vector3[];
      charmMesh: THREE.Group;
      instancedMesh: THREE.InstancedMesh;
      smoothedDirs: THREE.Vector3[];
      startRing: THREE.Mesh;
      endRing: THREE.Mesh;
      outForce: THREE.Vector3;
      rotVel: THREE.Vector3;
      charmRot: THREE.Euler;
    }

    const chains: ChainRuntime[] = CHARM_SPECS.map((spec, idx) => {
      const rad = THREE.MathUtils.degToRad(spec.thetaDeg - 90);
      const anchor = new THREE.Vector3(
        RING_CENTER.x + RING_RADIUS * Math.cos(rad),
        RING_CENTER.y + RING_RADIUS * Math.sin(rad),
        0
      );

      const fanRad = THREE.MathUtils.degToRad(spec.phiDeg - 90);
      const outForce = new THREE.Vector3(
        0.7 * Math.cos(fanRad),
        0.7 * Math.sin(fanRad),
        spec.spawnZ
      );

      const totalNodes = spec.linkCount + 1;
      const nodes: THREE.Vector3[] = [];
      const prevNodes: THREE.Vector3[] = [];
      for (let k = 0; k < totalNodes; k++) {
        const y = anchor.y - k * spec.linkLength;
        const x = anchor.x + k * outForce.x * 0.04;
        const z = anchor.z + (k / spec.linkCount) * spec.spawnZ;
        const v = new THREE.Vector3(x, y, z);
        nodes.push(v);
        prevNodes.push(v.clone());
      }

      const startRing = new THREE.Mesh(
        new THREE.TorusGeometry(spec.chainRadius, spec.chainRadius * 0.12, 10, 24),
        steelMat
      );
      startRing.rotation.y = Math.PI / 2;
      startRing.position.copy(anchor);
      scene.add(startRing);

      const endRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.08, 0.01, 10, 20),
        steelMat
      );
      endRing.rotation.y = Math.PI / 2;
      scene.add(endRing);

      const instancedMesh = new THREE.InstancedMesh(
        spec.isBeadChain ? beadGeo : metalLinkGeo,
        spec.isBeadChain ? cobaltMat : steelMat,
        spec.linkCount
      );
      scene.add(instancedMesh);

      const charmMesh =
        idx === 0
          ? buildCassetteCharm(loopMat)
          : idx === 1
            ? buildCobaltBeadCharm()
            : idx === 2
              ? buildPearlRingCharm(loopMat)
              : idx === 3
                ? buildOrangeDStampCharm(loopMat)
                : buildKeyCharm(loopMat);
      scene.add(charmMesh);

      const smoothedDirs = Array.from({ length: spec.linkCount }, () => new THREE.Vector3(0, -1, 0));

      return {
        spec,
        anchor,
        nodes,
        prevNodes,
        charmMesh,
        instancedMesh,
        smoothedDirs,
        startRing,
        endRing,
        outForce,
        rotVel: new THREE.Vector3(),
        charmRot: new THREE.Euler(),
      };
    });

    const updateSize = () => {
      const w = container.clientWidth || 1280;
      const h = container.clientHeight || 720;
      renderer.setSize(w, h, false);
      const aspect = w / h;
      camera.aspect = aspect;
      if (aspect >= 0.9) {
        camera.position.set(0, 1.06, -4.4);
      } else {
        camera.position.set(0, -0.55, 2.6);
      }
      camera.rotation.set(0, 0, 0);
      camera.updateProjectionMatrix();
    };
    updateSize();
    window.addEventListener('resize', updateSize);

    let gravityScale = reducedMotion ? 1 : -0.25;
    const physicsFrozen = reducedMotion;

    const raycaster = new THREE.Raycaster();
    const pointerNDC = new THREE.Vector2();
    const zPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const pointerWorld = new THREE.Vector3();
    let pointerInside = false;

    const onPointerMove = (e: PointerEvent) => {
      if (physicsFrozen) return;
      const rect = canvas.getBoundingClientRect();
      if (e.clientY < rect.top || e.clientY > rect.bottom) {
        pointerInside = false;
        return;
      }
      pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      pointerInside = true;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const tmpDiff = new THREE.Vector3();
    const tmpDir = new THREE.Vector3();
    const tmpUp = new THREE.Vector3(0, 1, 0);
    const tmpMat = new THREE.Matrix4();
    const tmpQuat = new THREE.Quaternion();
    const twistQuat = new THREE.Quaternion();
    const tmpScale = new THREE.Vector3(1, 1, 1);
    const tmpPos = new THREE.Vector3();

    const stepPhysics = (dt: number) => {
      const damp = Math.exp(-2.3 * dt);
      const rotDamp = Math.exp(-2.9 * dt);
      const gY = -9.81 * gravityScale;

      if (pointerInside && !physicsFrozen) {
        raycaster.setFromCamera(pointerNDC, camera);
        if (raycaster.ray.intersectPlane(zPlane, pointerWorld)) {
          for (const ch of chains) {
            const charmNode = ch.nodes[ch.nodes.length - 1]!;
            tmpDiff.subVectors(charmNode, pointerWorld);
            tmpDiff.z *= 0.35;
            const d = tmpDiff.length();
            if (d > 0.001 && d < 2.2) {
              const mag = (4.4 * Math.pow(1 - d / 2.2, 2) * dt) / d;
              const prev = ch.prevNodes[ch.prevNodes.length - 1]!;
              prev.x -= tmpDiff.x * mag * 0.25;
              prev.y -= tmpDiff.y * mag * 0.25;
              prev.z -= tmpDiff.z * mag * 0.16;
              ch.rotVel.y += ((tmpDiff.x * mag) / ch.spec.mass) * 3.5;
              ch.rotVel.x -= ((tmpDiff.y * mag) / ch.spec.mass) * 2.2;
            }
          }
        }
      }

      for (const ch of chains) {
        const n = ch.nodes.length;
        ch.nodes[0]!.copy(ch.anchor);
        ch.prevNodes[0]!.copy(ch.anchor);

        for (let k = 1; k < n; k++) {
          const cur = ch.nodes[k]!;
          const prev = ch.prevNodes[k]!;
          const vx = (cur.x - prev.x) * damp;
          const vy = (cur.y - prev.y) * damp;
          const vz = (cur.z - prev.z) * damp;
          prev.copy(cur);

          const isTip = k === n - 1;
          const fx = isTip ? ch.outForce.x * 4.6 : ch.outForce.x * 0.65;
          const fy = gY + (isTip ? ch.outForce.y * 1.4 : 0);
          const fz = isTip ? ch.outForce.z * 2.4 : ch.outForce.z * 0.5;

          cur.x += vx + fx * dt * dt;
          cur.y += vy + fy * dt * dt;
          cur.z += vz + fz * dt * dt;
        }

        for (let iter = 0; iter < 10; iter++) {
          ch.nodes[0]!.copy(ch.anchor);
          for (let k = 0; k < n - 1; k++) {
            const a = ch.nodes[k]!;
            const b = ch.nodes[k + 1]!;
            tmpDiff.subVectors(b, a);
            const dist = tmpDiff.length() || 0.0001;
            const diff = (dist - ch.spec.linkLength) / dist;
            if (k === 0) {
              b.addScaledVector(tmpDiff, -diff);
            } else {
              a.addScaledVector(tmpDiff, diff * 0.45);
              b.addScaledVector(tmpDiff, -diff * 0.55);
            }
          }
        }

        // Update charm visual orientation cleanly with yaw constraint ±12°
        const topLink = ch.nodes[n - 2]!;
        const tipNode = ch.nodes[n - 1]!;
        tmpDir.subVectors(topLink, tipNode).normalize();
        const tiltZ = THREE.MathUtils.clamp(-tmpDir.x * 0.65, -0.45, 0.45);
        const tiltX = THREE.MathUtils.clamp(tmpDir.z * 0.55, -0.35, 0.35);

        ch.rotVel.multiplyScalar(rotDamp);
        ch.charmRot.x = THREE.MathUtils.lerp(ch.charmRot.x + ch.rotVel.x * dt, tiltX, 0.14);
        ch.charmRot.y = THREE.MathUtils.clamp(
          (ch.charmRot.y + ch.rotVel.y * dt) * 0.96,
          -0.21,
          0.21
        );
        ch.charmRot.z = THREE.MathUtils.lerp(ch.charmRot.z + ch.rotVel.z * dt, tiltZ, 0.14);

        ch.charmMesh.position.set(tipNode.x, tipNode.y - ch.spec.offsetY, tipNode.z);
        ch.charmMesh.rotation.copy(ch.charmRot);
        ch.endRing.position.copy(tipNode);

        // Update instanced links oriented cleanly along smoothed segments
        for (let k = 0; k < ch.spec.linkCount; k++) {
          const pA = ch.nodes[k]!;
          const pB = ch.nodes[k + 1]!;
          tmpDir.subVectors(pB, pA);
          if (tmpDir.lengthSq() > 1e-6) {
            tmpDir.normalize();
            ch.smoothedDirs[k]!.lerp(tmpDir, Math.min(1, 10 * dt)).normalize();
          }
          tmpPos.addVectors(pA, pB).multiplyScalar(0.5);
          tmpQuat.setFromUnitVectors(tmpUp, ch.smoothedDirs[k]!);
          if (!ch.spec.isBeadChain) {
            const angle = THREE.MathUtils.degToRad(k * 16 + (k % 2) * 90);
            twistQuat.setFromAxisAngle(tmpUp, angle);
            tmpQuat.multiply(twistQuat);
          }
          tmpMat.compose(tmpPos, tmpQuat, tmpScale);
          ch.instancedMesh.setMatrixAt(k, tmpMat);
        }
        ch.instancedMesh.instanceMatrix.needsUpdate = true;
      }

      // Soft repulsion between charms so they never overlap
      for (let i = 0; i < chains.length; i++) {
        for (let j = i + 1; j < chains.length; j++) {
          const a = chains[i]!.nodes[chains[i]!.nodes.length - 1]!;
          const b = chains[j]!.nodes[chains[j]!.nodes.length - 1]!;
          const minDist = chains[i]!.spec.radius + chains[j]!.spec.radius;
          tmpDiff.subVectors(b, a);
          const dist = tmpDiff.length() || 0.001;
          if (dist < minDist) {
            const push = ((minDist - dist) / dist) * 0.4;
            a.addScaledVector(tmpDiff, -push);
            b.addScaledVector(tmpDiff, push);
          }
        }
      }
    };

    // Pre-settle physics so charms start neatly arranged
    for (let i = 0; i < (reducedMotion ? 240 : 60); i++) {
      stepPhysics(1 / 60);
    }

    entranceControlsRef.current = {
      triggerEntrance: () => {
        if (reducedMotion || hasPlayedEntranceRef.current) return;
        hasPlayedEntranceRef.current = true;
        const progress = { v: 0 };
        const tl = gsap.timeline({ defaults: { duration: 1.5, delay: 0.45, ease: 'elastic.out(1, 1)' } });
        tl.to(cameraRig.position, { y: 0 }, 0);
        tl.to(
          progress,
          {
            v: 1,
            ease: 'none',
            duration: 1.35,
            onUpdate: () => {
              gravityScale = progress.v < 0.72 ? -0.25 : 1;
            },
            onComplete: () => {
              gravityScale = 1;
            },
          },
          0
        );
      },
    };

    if (playEntrance && !hasPlayedEntranceRef.current) {
      entranceControlsRef.current.triggerEntrance();
    }

    let inView = true;
    const observer = new IntersectionObserver(
      ([entry]) => {
        inView = entry?.isIntersecting ?? true;
      },
      { threshold: 0.01 }
    );
    observer.observe(container);

    let rafId = 0;
    let lastTime = performance.now();
    let acc = 0;

    // Render first frame synchronously so loader guarantees immediate readiness
    renderer.render(scene, camera);
    const readyNotified = true;
    onReadyRef.current();

    const renderFrame = (now: number) => {
      rafId = requestAnimationFrame(renderFrame);
      const rawDt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (!inView && readyNotified) return;

      if (!physicsFrozen) {
        acc += rawDt;
        const fixedDt = 1 / 60;
        while (acc >= fixedDt) {
          stepPhysics(fixedDt);
          acc -= fixedDt;
        }
      }

      renderer.render(scene, camera);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      window.removeEventListener('resize', updateSize);
      window.removeEventListener('pointermove', onPointerMove);
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    if (playEntrance && entranceControlsRef.current && !hasPlayedEntranceRef.current) {
      entranceControlsRef.current.triggerEntrance();
    }
  }, [playEntrance]);

  return (
    <div ref={containerRef} className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {webglFailed ? (
        <div className="w-full h-full flex justify-center pt-10 opacity-75">
          <svg width="460" height="220" viewBox="0 0 460 220" fill="none">
            <circle cx="230" cy="18" r="24" stroke="#a9afba" strokeWidth="4" />
            <line x1="120" y1="30" x2="100" y2="120" stroke="#a9afba" strokeWidth="2.5" strokeDasharray="5 4" />
            <rect x="74" y="120" width="52" height="66" rx="10" fill="#DCE8FB" stroke="#a9afba" strokeWidth="2" />
            <line x1="185" y1="36" x2="170" y2="145" stroke="#1430e0" strokeWidth="4" strokeDasharray="6 6" />
            <circle cx="170" cy="152" r="12" fill="#1430e0" />
            <line x1="230" y1="42" x2="230" y2="132" stroke="#a9afba" strokeWidth="2.5" strokeDasharray="5 4" />
            <circle cx="230" cy="155" r="26" stroke="#f7f4f2" strokeWidth="14" />
            <line x1="275" y1="36" x2="295" y2="124" stroke="#a9afba" strokeWidth="2.5" strokeDasharray="5 4" />
            <rect x="271" y="124" width="48" height="52" rx="12" fill="#ff5512" />
            <line x1="340" y1="30" x2="365" y2="112" stroke="#a9afba" strokeWidth="2.5" strokeDasharray="5 4" />
            <rect x="357" y="112" width="16" height="72" rx="8" fill="#e4e6ea" stroke="#a9afba" strokeWidth="1.5" />
          </svg>
        </div>
      ) : (
        <canvas ref={canvasRef} className="w-full h-full block" />
      )}
    </div>
  );
}
