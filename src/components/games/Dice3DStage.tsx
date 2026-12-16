import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import { Eye, RotateCcw } from 'lucide-react';
import type { DiceFaceValue } from '../../data/diceQuizBank';
import { playDiceClack, playDiceShakeRattle } from '../../utils/gameSfx';

export interface Dice3DStageHandle {
  rollToFace: (targetFace: DiceFaceValue) => Promise<void>;
  pulseOutcome: (kind: 'match' | 'miss') => void;
  setPreviewFace: (face: DiceFaceValue) => void;
}

interface Dice3DStageProps {
  currentFace: DiceFaceValue;
  predictedFace: DiceFaceValue;
  isRolling: boolean;
  outcomeState: 'idle' | 'quiz' | 'rolling' | 'match' | 'miss' | 'won' | 'lost';
}

const DIE_SIZE = 1.44;
const DIE_HALF = DIE_SIZE / 2;
const TWO_PI = Math.PI * 2;

// Exact Euler (rx, 0, rz) under 'XYZ' order bringing each face's normal to +Y (0, 1, 0):
// +Y = Face 1, -Y = Face 6, +Z = Face 2, -Z = Face 5, +X = Face 3, -X = Face 4
const FACE_TARGET_EULER: Record<DiceFaceValue, { rx: number; rz: number }> = {
  1: { rx: 0, rz: 0 },
  2: { rx: -Math.PI / 2, rz: 0 },
  3: { rx: 0, rz: Math.PI / 2 },
  4: { rx: 0, rz: -Math.PI / 2 },
  5: { rx: Math.PI / 2, rz: 0 },
  6: { rx: Math.PI, rz: 0 },
};

// Standard pip layout in 2D face coordinates (-1..1)
const PIP_LAYOUTS: Record<DiceFaceValue, readonly [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-0.52, 0.52],
    [0.52, -0.52],
  ],
  3: [
    [-0.54, 0.54],
    [0, 0],
    [0.54, -0.54],
  ],
  4: [
    [-0.52, 0.52],
    [0.52, 0.52],
    [-0.52, -0.52],
    [0.52, -0.52],
  ],
  5: [
    [-0.54, 0.54],
    [0.54, 0.54],
    [0, 0],
    [-0.54, -0.54],
    [0.54, -0.54],
  ],
  6: [
    [-0.52, 0.58],
    [0.52, 0.58],
    [-0.52, 0],
    [0.52, 0],
    [-0.52, -0.58],
    [0.52, -0.58],
  ],
};

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|mesa|software/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createWalnutTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 512, 512);
    grad.addColorStop(0, '#5a3620');
    grad.addColorStop(0.5, '#472916');
    grad.addColorStop(1, '#361d0f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);

    // Organic walnut wood grain streaks
    for (let y = 0; y < 512; y += 2) {
      const wave = Math.sin(y * 0.045) * 14 + Math.cos(y * 0.017) * 9;
      ctx.strokeStyle =
        y % 6 === 0
          ? 'rgba(26, 12, 5, 0.28)'
          : y % 4 === 0
            ? 'rgba(132, 82, 46, 0.16)'
            : 'rgba(18, 9, 4, 0.14)';
      ctx.lineWidth = y % 10 === 0 ? 2.4 : 1.1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(170, y + wave * 0.4, 340, y - wave * 0.35, 512, y + wave * 0.15);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createFeltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich deep emerald-teal casino felt radial gradient
    const radial = ctx.createRadialGradient(256, 256, 28, 256, 256, 360);
    radial.addColorStop(0, '#125c4c');
    radial.addColorStop(0.65, '#0c4338');
    radial.addColorStop(1, '#072a23');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, 512, 512);

    // Subtle woven felt fibers
    for (let i = 0; i < 6500; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      ctx.fillStyle =
        i % 2 === 0 ? 'rgba(255, 255, 255, 0.032)' : 'rgba(0, 0, 0, 0.055)';
      ctx.fillRect(x, y, 2, 1);
    }

    // Gold inner stitched border
    ctx.strokeStyle = 'rgba(229, 184, 96, 0.42)';
    ctx.lineWidth = 3;
    ctx.strokeRect(26, 26, 460, 460);

    ctx.setLineDash([7, 6]);
    ctx.strokeStyle = 'rgba(246, 212, 134, 0.36)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(36, 36, 440, 440);
    ctx.setLineDash([]);

    // Subtle aviation compass rose watermark in center
    ctx.save();
    ctx.translate(256, 256);
    ctx.strokeStyle = 'rgba(232, 192, 110, 0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 118, 0, TWO_PI);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, 104, 0, TWO_PI);
    ctx.stroke();

    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      ctx.beginPath();
      ctx.moveTo(0, -118);
      ctx.lineTo(0, -134);
      ctx.stroke();
    }

    // Center diamond emblem
    ctx.strokeStyle = 'rgba(246, 212, 134, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, -68);
    ctx.lineTo(18, -18);
    ctx.lineTo(68, 0);
    ctx.lineTo(18, 18);
    ctx.lineTo(0, 68);
    ctx.lineTo(-18, 18);
    ctx.lineTo(-68, 0);
    ctx.lineTo(-18, -18);
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createIvoryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 256);
    grad.addColorStop(0, '#fffdf9');
    grad.addColorStop(0.5, '#f8f2e6');
    grad.addColorStop(1, '#f2e8d5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    for (let i = 0; i < 24; i++) {
      ctx.strokeStyle = 'rgba(196, 174, 140, 0.1)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      const y = (i / 24) * 256;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + 6, 170, y - 6, 256, y + 2);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 118);
    grad.addColorStop(0, 'rgba(3, 12, 10, 0.72)');
    grad.addColorStop(0.45, 'rgba(3, 12, 10, 0.42)');
    grad.addColorStop(0.78, 'rgba(3, 12, 10, 0.12)');
    grad.addColorStop(1, 'rgba(3, 12, 10, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

function buildCompositeDiceMesh(
  ivoryTex: THREE.CanvasTexture,
  castShadow: boolean
): THREE.Group {
  const dieGroup = new THREE.Group();

  // 1. Rounded luxury ivory core
  const bodyGeo = new RoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 5, 0.2);
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xfdf9f1,
    map: ivoryTex,
    roughness: 0.19,
    metalness: 0.03,
    clearcoat: 0.68,
    clearcoatRoughness: 0.14,
    reflectivity: 0.9,
  });
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  bodyMesh.castShadow = castShadow;
  bodyMesh.receiveShadow = true;
  dieGroup.add(bodyMesh);

  // 2. Sculpted inlaid 3D pips on all 6 faces
  const pipRadiusNormal = 0.128;
  const pipRadiusAce = 0.195;
  const pipGeoNormal = new THREE.SphereGeometry(pipRadiusNormal, 20, 14);
  const pipGeoAce = new THREE.SphereGeometry(pipRadiusAce, 24, 16);
  const aceRingGeo = new THREE.TorusGeometry(pipRadiusAce + 0.036, 0.02, 12, 32);
  const collarGeo = new THREE.TorusGeometry(pipRadiusNormal + 0.012, 0.012, 8, 22);

  const navyPipMat = new THREE.MeshPhysicalMaterial({
    color: 0x0f172a,
    roughness: 0.16,
    metalness: 0.15,
    clearcoat: 0.8,
  });
  const crimsonPipMat = new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.85,
  });
  const amberCrimsonPipMat = new THREE.MeshPhysicalMaterial({
    color: 0xea580c,
    roughness: 0.18,
    metalness: 0.12,
    clearcoat: 0.82,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xe2b14a,
    roughness: 0.24,
    metalness: 0.88,
  });
  const subtleCollarMat = new THREE.MeshStandardMaterial({
    color: 0xd7cbb5,
    roughness: 0.45,
    metalness: 0.12,
  });

  // Helper to attach pips on a given face plane
  const attachFacePips = (
    face: DiceFaceValue,
    normal: THREE.Vector3,
    uAxis: THREE.Vector3,
    vAxis: THREE.Vector3
  ) => {
    const coords = PIP_LAYOUTS[face];
    const span = DIE_HALF * 0.64;
    const faceQuat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      normal
    );

    coords.forEach(([u, v]) => {
      const isAce = face === 1;
      const mat = isAce
        ? crimsonPipMat
        : face === 4
          ? amberCrimsonPipMat
          : navyPipMat;
      const pip = new THREE.Mesh(isAce ? pipGeoAce : pipGeoNormal, mat);

      // Squash sphere along face normal so it forms a sleek recessed enamel button
      pip.quaternion.copy(faceQuat);
      pip.scale.set(1, 1, 0.32);

      const pos = normal
        .clone()
        .multiplyScalar(DIE_HALF - 0.008)
        .addScaledVector(uAxis, u * span)
        .addScaledVector(vAxis, v * span);
      pip.position.copy(pos);
      dieGroup.add(pip);

      // Subtle bevel collar or gold halo on Face 1
      const ring = new THREE.Mesh(
        isAce ? aceRingGeo : collarGeo,
        isAce ? goldTrimMat : subtleCollarMat
      );
      ring.quaternion.copy(faceQuat);
      ring.position
        .copy(pos)
        .addScaledVector(normal, isAce ? 0.012 : 0.004);
      dieGroup.add(ring);
    });
  };

  // +Y = Face 1
  attachFacePips(
    1,
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 0, -1)
  );
  // -Y = Face 6
  attachFacePips(
    6,
    new THREE.Vector3(0, -1, 0),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 0, 1)
  );
  // +Z = Face 2
  attachFacePips(
    2,
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 1, 0)
  );
  // -Z = Face 5
  attachFacePips(
    5,
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 1, 0)
  );
  // +X = Face 3
  attachFacePips(
    3,
    new THREE.Vector3(1, 0, 0),
    new THREE.Vector3(0, 0, -1),
    new THREE.Vector3(0, 1, 0)
  );
  // -X = Face 4
  attachFacePips(
    4,
    new THREE.Vector3(-1, 0, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 1, 0)
  );

  return dieGroup;
}

function buildCompositeDiceTray(
  walnutTex: THREE.CanvasTexture,
  feltTex: THREE.CanvasTexture,
  enableShadows: boolean
): THREE.Group {
  const trayGroup = new THREE.Group();
  const innerSize = 5.4;
  const railThickness = 0.44;
  const railHeight = 0.62;
  const outerSize = innerSize + railThickness * 2;

  const walnutMat = new THREE.MeshStandardMaterial({
    map: walnutTex,
    roughness: 0.42,
    metalness: 0.06,
  });

  const feltMat = new THREE.MeshStandardMaterial({
    map: feltTex,
    roughness: 0.92,
    metalness: 0.0,
  });

  const leatherTrimMat = new THREE.MeshStandardMaterial({
    color: 0x26160e,
    roughness: 0.68,
    metalness: 0.05,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xdca84a,
    roughness: 0.24,
    metalness: 0.88,
  });

  // 1. Solid wooden base plinth
  const baseGeo = new RoundedBoxGeometry(outerSize + 0.16, 0.34, outerSize + 0.16, 3, 0.08);
  const baseMesh = new THREE.Mesh(baseGeo, walnutMat);
  baseMesh.position.y = -0.17;
  baseMesh.receiveShadow = enableShadows;
  trayGroup.add(baseMesh);

  // 2. Woven emerald-teal felt mat
  const feltGeo = new THREE.PlaneGeometry(innerSize, innerSize);
  const feltMesh = new THREE.Mesh(feltGeo, feltMat);
  feltMesh.rotation.x = -Math.PI / 2;
  feltMesh.position.y = 0.002;
  feltMesh.receiveShadow = enableShadows;
  trayGroup.add(feltMesh);

  // 3. Four beveled walnut rail walls + inner espresso leather bumpers
  const longRailGeo = new RoundedBoxGeometry(outerSize, railHeight, railThickness, 3, 0.07);
  const sideRailGeo = new RoundedBoxGeometry(railThickness, railHeight, innerSize, 3, 0.07);
  const longLeatherGeo = new THREE.BoxGeometry(innerSize, 0.36, 0.06);
  const sideLeatherGeo = new THREE.BoxGeometry(0.06, 0.36, innerSize);

  const railOffset = innerSize / 2 + railThickness / 2;
  const leatherOffset = innerSize / 2 - 0.03;

  // North & South rails
  [-1, 1].forEach((dir) => {
    const rail = new THREE.Mesh(longRailGeo, walnutMat);
    rail.position.set(0, railHeight / 2 - 0.05, dir * railOffset);
    rail.castShadow = enableShadows;
    rail.receiveShadow = enableShadows;
    trayGroup.add(rail);

    const bumper = new THREE.Mesh(longLeatherGeo, leatherTrimMat);
    bumper.position.set(0, 0.18, dir * leatherOffset);
    trayGroup.add(bumper);
  });

  // West & East rails
  [-1, 1].forEach((dir) => {
    const rail = new THREE.Mesh(sideRailGeo, walnutMat);
    rail.position.set(dir * railOffset, railHeight / 2 - 0.05, 0);
    rail.castShadow = enableShadows;
    rail.receiveShadow = enableShadows;
    trayGroup.add(rail);

    const bumper = new THREE.Mesh(sideLeatherGeo, leatherTrimMat);
    bumper.position.set(dir * leatherOffset, 0.18, 0);
    trayGroup.add(bumper);
  });

  // 4. Four brushed-brass corner brackets with domed rivets
  const cornerCapGeo = new RoundedBoxGeometry(0.62, railHeight + 0.04, 0.62, 2, 0.04);
  const rivetGeo = new THREE.SphereGeometry(0.052, 12, 10);
  const cornerPos = outerSize / 2 - 0.25;

  [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ].forEach(([sx, sz]) => {
    const bracket = new THREE.Mesh(cornerCapGeo, brassMat);
    bracket.position.set(sx * cornerPos, railHeight / 2 - 0.04, sz * cornerPos);
    bracket.castShadow = enableShadows;
    trayGroup.add(bracket);

    const rivet = new THREE.Mesh(rivetGeo, brassMat);
    rivet.position.set(sx * cornerPos, railHeight + 0.01, sz * cornerPos);
    trayGroup.add(rivet);
  });

  return trayGroup;
}

export const Dice3DStage = forwardRef<Dice3DStageHandle, Dice3DStageProps>(
  function Dice3DStage({ currentFace, predictedFace, isRolling, outcomeState }, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [topDownView, setTopDownView] = useState(false);
    const [webglUnavailable, setWebglUnavailable] = useState(false);

    // Imperative refs to Three.js scene objects for GSAP choreography
    const sceneRefs = useRef<{
      dieYawGroup: THREE.Group;
      dieBody: THREE.Group;
      contactShadow: THREE.Mesh;
      impactRing: THREE.Mesh;
      impactRingMat: THREE.MeshBasicMaterial;
      camera: THREE.PerspectiveCamera;
      cameraRig: { angle: number; radius: number; height: number; lookY: number };
      requestRender: () => void;
      activeTimeline: gsap.core.Timeline | null;
      pulseTimeline: gsap.core.Timeline | null;
      setCameraPreset: (topDown: boolean) => void;
    } | null>(null);

    const dragRef = useRef<{
      active: boolean;
      lastX: number;
    }>({ active: false, lastX: 0 });

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      let renderer: THREE.WebGLRenderer;
      try {
        // Probe for software WebGL first using a lightweight temporary context
        const probeCanvas = document.createElement('canvas');
        const probeGl =
          probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
        if (!probeGl) {
          setWebglUnavailable(true);
          return;
        }
        const isSoftwareGl = detectSoftwareWebGL(probeGl);

        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          alpha: true,
          powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
        });

        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.08;
        renderer.setPixelRatio(
          isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
        );
        renderer.shadowMap.enabled = !isSoftwareGl;
        if (!isSoftwareGl) {
          renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        }

        const width = Math.max(container.clientWidth, 320);
        const height = Math.max(container.clientHeight, 300);
        renderer.setSize(width, height);
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        container.appendChild(renderer.domElement);

        // Scene + Studio PBR Environment
        const scene = new THREE.Scene();
        const pmremGenerator = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        roomEnv.dispose();

        // Camera
        const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
        const cameraRig = {
          angle: 0,
          radius: 4.9,
          height: 5.1,
          lookY: 0.45,
        };

        const updateCameraFromRig = () => {
          camera.position.set(
            Math.sin(cameraRig.angle) * cameraRig.radius,
            cameraRig.height,
            Math.cos(cameraRig.angle) * cameraRig.radius
          );
          camera.lookAt(0, cameraRig.lookY, 0);
        };
        updateCameraFromRig();

        // Three-point Studio Lighting
        const hemiLight = new THREE.HemisphereLight(0xd8e8ff, 0x3b2414, 0.9);
        scene.add(hemiLight);

        const keyLight = new THREE.DirectionalLight(0xfff4df, 2.15);
        keyLight.position.set(4.5, 8.8, 5.2);
        if (!isSoftwareGl) {
          keyLight.castShadow = true;
          keyLight.shadow.mapSize.set(1024, 1024);
          keyLight.shadow.camera.near = 1;
          keyLight.shadow.camera.far = 24;
          keyLight.shadow.camera.left = -4.5;
          keyLight.shadow.camera.right = 4.5;
          keyLight.shadow.camera.top = 4.5;
          keyLight.shadow.camera.bottom = -4.5;
          keyLight.shadow.bias = -0.0005;
        }
        scene.add(keyLight);

        const rimLight = new THREE.DirectionalLight(0xffb56b, 0.95);
        rimLight.position.set(-5.2, 4.2, -4.8);
        scene.add(rimLight);

        // Procedural Textures
        const maxAnisotropy = Math.min(renderer.capabilities.getMaxAnisotropy(), 8);
        const walnutTex = createWalnutTexture(maxAnisotropy);
        const feltTex = createFeltTexture(maxAnisotropy);
        const ivoryTex = createIvoryTexture(maxAnisotropy);
        const contactShadowTex = createContactShadowTexture();

        // Composite 3D Tray
        const tray = buildCompositeDiceTray(walnutTex, feltTex, !isSoftwareGl);
        scene.add(tray);

        // Soft Contact Shadow beneath Die
        const contactShadowGeo = new THREE.PlaneGeometry(DIE_SIZE * 1.65, DIE_SIZE * 1.65);
        const contactShadowMat = new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: 0.72,
          depthWrite: false,
        });
        const contactShadow = new THREE.Mesh(contactShadowGeo, contactShadowMat);
        contactShadow.rotation.x = -Math.PI / 2;
        contactShadow.position.set(0, 0.012, 0);
        scene.add(contactShadow);

        // Impact & Outcome Aura Ring on Felt
        const impactRingGeo = new THREE.RingGeometry(0.68, 0.84, 48);
        const impactRingMat = new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        const impactRing = new THREE.Mesh(impactRingGeo, impactRingMat);
        impactRing.rotation.x = -Math.PI / 2;
        impactRing.position.set(0, 0.018, 0);
        scene.add(impactRing);

        // Composite 3D Die with Yaw Parent -> Body Child (guarantees exact top face)
        const dieYawGroup = new THREE.Group();
        dieYawGroup.position.set(0, DIE_HALF, 0);
        dieYawGroup.rotation.y = 0.24;

        const dieBody = buildCompositeDiceMesh(ivoryTex, !isSoftwareGl);
        dieBody.rotation.order = 'XYZ';
        const initTarget = FACE_TARGET_EULER[currentFace] ?? FACE_TARGET_EULER[1];
        dieBody.rotation.set(initTarget.rx, 0, initTarget.rz);
        dieYawGroup.add(dieBody);
        scene.add(dieYawGroup);

        // Render scheduling (on-demand + paced on software WebGL)
        let disposed = false;
        let renderQueued = false;
        let rafId = 0;
        let softwareTimer = 0;

        const syncShadowAndRender = () => {
          if (disposed) return;
          updateCameraFromRig();
          const elevation = Math.max(0, dieYawGroup.position.y - DIE_HALF);
          const shadowScale = 1 + elevation * 0.26;
          contactShadow.position.x = dieYawGroup.position.x;
          contactShadow.position.z = dieYawGroup.position.z;
          contactShadow.scale.set(shadowScale, shadowScale, 1);
          contactShadowMat.opacity = Math.max(0.18, 0.76 - elevation * 0.2);

          renderer.render(scene, camera);
        };

        const requestRender = () => {
          if (disposed || renderQueued) return;
          renderQueued = true;
          if (isSoftwareGl) {
            softwareTimer = window.setTimeout(() => {
              renderQueued = false;
              syncShadowAndRender();
            }, 32);
          } else {
            rafId = window.requestAnimationFrame(() => {
              renderQueued = false;
              syncShadowAndRender();
            });
          }
        };

        // Initial draw
        syncShadowAndRender();

        const setCameraPreset = (topDown: boolean) => {
          gsap.to(cameraRig, {
            radius: topDown ? 1.55 : 4.9,
            height: topDown ? 6.45 : 5.1,
            lookY: topDown ? 0.2 : 0.45,
            angle: topDown ? 0 : cameraRig.angle,
            duration: 0.65,
            ease: 'power3.inOut',
            onUpdate: requestRender,
          });
        };

        sceneRefs.current = {
          dieYawGroup,
          dieBody,
          contactShadow,
          impactRing,
          impactRingMat,
          camera,
          cameraRig,
          requestRender,
          activeTimeline: null,
          pulseTimeline: null,
          setCameraPreset,
        };

        // Responsive sizing via ResizeObserver
        const handleResize = () => {
          if (disposed || !container) return;
          const w = Math.max(container.clientWidth, 260);
          const h = Math.max(container.clientHeight, 260);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
          requestRender();
        };
        const resizeObserver = new ResizeObserver(handleResize);
        resizeObserver.observe(container);

        // WebGL context loss safety
        const onContextLost = (e: Event) => {
          e.preventDefault();
          setWebglUnavailable(true);
        };
        const onContextRestored = () => {
          setWebglUnavailable(false);
          requestRender();
        };
        renderer.domElement.addEventListener('webglcontextlost', onContextLost);
        renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

        // Gentle horizontal orbit drag to inspect the 3D die & tray
        const onPointerDown = (e: PointerEvent) => {
          dragRef.current = { active: true, lastX: e.clientX };
        };
        const onPointerMove = (e: PointerEvent) => {
          if (!dragRef.current.active) return;
          const dx = e.clientX - dragRef.current.lastX;
          dragRef.current.lastX = e.clientX;
          cameraRig.angle = THREE.MathUtils.clamp(
            cameraRig.angle - dx * 0.0085,
            -0.85,
            0.85
          );
          requestRender();
        };
        const onPointerUp = () => {
          dragRef.current.active = false;
        };

        renderer.domElement.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);

        return () => {
          disposed = true;
          if (rafId) window.cancelAnimationFrame(rafId);
          if (softwareTimer) window.clearTimeout(softwareTimer);
          sceneRefs.current?.activeTimeline?.kill();
          sceneRefs.current?.pulseTimeline?.kill();
          gsap.killTweensOf(cameraRig);
          sceneRefs.current = null;

          resizeObserver.disconnect();
          renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
          renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
          renderer.domElement.removeEventListener('pointerdown', onPointerDown);
          window.removeEventListener('pointermove', onPointerMove);
          window.removeEventListener('pointerup', onPointerUp);

          scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.geometry.dispose();
              if (Array.isArray(obj.material)) {
                obj.material.forEach((m) => m.dispose());
              } else {
                obj.material.dispose();
              }
            }
          });

          walnutTex.dispose();
          feltTex.dispose();
          ivoryTex.dispose();
          contactShadowTex.dispose();
          envRT.dispose();
          pmremGenerator.dispose();
          renderer.dispose();

          if (renderer.domElement.parentNode === container) {
            container.removeChild(renderer.domElement);
          }
        };
      } catch {
        setWebglUnavailable(true);
      }
      // Mount once; face updates handled imperatively via ref
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useImperativeHandle(
      ref,
      () => ({
        setPreviewFace(face: DiceFaceValue) {
          const refs = sceneRefs.current;
          if (!refs) return;
          const target = FACE_TARGET_EULER[face];
          gsap.to(refs.dieBody.rotation, {
            x: target.rx,
            y: 0,
            z: target.rz,
            duration: 0.45,
            ease: 'power2.out',
            onUpdate: refs.requestRender,
          });
        },

        pulseOutcome(kind: 'match' | 'miss') {
          const refs = sceneRefs.current;
          if (!refs) return;
          refs.pulseTimeline?.kill();

          refs.impactRingMat.color.setHex(kind === 'match' ? 0x10b981 : 0xf43f5e);
          refs.impactRing.position.set(
            refs.dieYawGroup.position.x,
            0.018,
            refs.dieYawGroup.position.z
          );
          refs.impactRing.scale.set(0.75, 0.75, 1);
          refs.impactRingMat.opacity = 0.85;

          refs.pulseTimeline = gsap.timeline({ onUpdate: refs.requestRender });
          refs.pulseTimeline.to(refs.impactRing.scale, {
            x: kind === 'match' ? 2.15 : 1.65,
            y: kind === 'match' ? 2.15 : 1.65,
            duration: 0.65,
            ease: 'power2.out',
          });
          refs.pulseTimeline.to(
            refs.impactRingMat,
            {
              opacity: 0,
              duration: 0.65,
              ease: 'power2.out',
            },
            0
          );
        },

        rollToFace(targetFace: DiceFaceValue): Promise<void> {
          return new Promise((resolve) => {
            const refs = sceneRefs.current;
            if (!refs) {
              // Graceful fallback timing if WebGL is unavailable
              window.setTimeout(resolve, 750);
              return;
            }

            refs.activeTimeline?.kill();
            refs.pulseTimeline?.kill();

            const { dieYawGroup, dieBody, impactRing, impactRingMat, requestRender } = refs;
            const target = FACE_TARGET_EULER[targetFace];

            // Compute exact final Euler angles that land on targetFace (mod 2π)
            const turnsX = (2 + Math.floor(Math.random() * 2)) * (Math.random() < 0.5 ? 1 : -1);
            const turnsZ = (2 + Math.floor(Math.random() * 2)) * (Math.random() < 0.5 ? 1 : -1);
            const baseTurnsX = Math.round((dieBody.rotation.x - target.rx) / TWO_PI) * TWO_PI;
            const baseTurnsZ = Math.round((dieBody.rotation.z - target.rz) / TWO_PI) * TWO_PI;

            const finalRx = target.rx + baseTurnsX + turnsX * TWO_PI;
            const finalRz = target.rz + baseTurnsZ + turnsZ * TWO_PI;

            const yawSpins = (1 + Math.floor(Math.random() * 2)) * (Math.random() < 0.5 ? 1 : -1);
            const finalYaw =
              Math.round(dieYawGroup.rotation.y / TWO_PI) * TWO_PI +
              yawSpins * TWO_PI +
              (Math.random() - 0.5) * 0.44;

            // Natural landing spot within the emerald felt tray
            const midX = (Math.random() - 0.5) * 1.4;
            const midZ = (Math.random() - 0.5) * 1.2;
            const landX = (Math.random() - 0.5) * 0.65;
            const landZ = (Math.random() - 0.5) * 0.55;

            const triggerFeltImpact = (intensity: number) => {
              playDiceClack(intensity);
              impactRingMat.color.setHex(0xf59e0b);
              impactRing.position.set(dieYawGroup.position.x, 0.018, dieYawGroup.position.z);
              impactRing.scale.set(0.7, 0.7, 1);
              impactRingMat.opacity = 0.48 * intensity;
              gsap.to(impactRing.scale, {
                x: 1.55,
                y: 1.55,
                duration: 0.32,
                ease: 'power2.out',
                onUpdate: requestRender,
              });
              gsap.to(impactRingMat, {
                opacity: 0,
                duration: 0.32,
                ease: 'power2.out',
                onUpdate: requestRender,
              });
            };

            playDiceShakeRattle();

            const tl = gsap.timeline({
              onUpdate: requestRender,
              onComplete: () => {
                // Lock exact resting orientation & height
                dieBody.rotation.set(target.rx, 0, target.rz);
                dieYawGroup.position.y = DIE_HALF;
                requestRender();
                resolve();
              },
            });

            refs.activeTimeline = tl;

            // Phase 1: Anticipation rattle (0.00 -> 0.26s)
            tl.to(dieYawGroup.position, {
              x: -0.14,
              z: 0.1,
              y: DIE_HALF + 0.08,
              duration: 0.065,
              ease: 'power1.inOut',
            })
              .to(dieYawGroup.position, {
                x: 0.16,
                z: -0.12,
                y: DIE_HALF + 0.14,
                duration: 0.065,
                ease: 'power1.inOut',
              })
              .to(dieYawGroup.position, {
                x: -0.12,
                z: 0.08,
                y: DIE_HALF + 0.18,
                duration: 0.065,
                ease: 'power1.inOut',
              })
              .to(dieYawGroup.position, {
                x: 0.08,
                z: -0.06,
                y: DIE_HALF + 0.05,
                duration: 0.065,
                ease: 'power1.inOut',
              });

            // Phase 2: High parabolic toss + primary impact (0.26 -> 0.94s)
            tl.to(
              dieYawGroup.position,
              {
                y: DIE_HALF + 2.55,
                duration: 0.34,
                ease: 'power2.out',
              },
              0.26
            )
              .to(
                dieYawGroup.position,
                {
                  y: DIE_HALF,
                  duration: 0.34,
                  ease: 'power2.in',
                  onComplete: () => triggerFeltImpact(1.0),
                },
                0.6
              )
              .to(
                dieYawGroup.position,
                {
                  x: midX,
                  z: midZ,
                  duration: 0.68,
                  ease: 'power1.out',
                },
                0.26
              );

            // Continuous full-3D tumbling spin across toss + bounces (0.26 -> 1.56s)
            tl.to(
              dieBody.rotation,
              {
                x: finalRx,
                y: 0,
                z: finalRz,
                duration: 1.32,
                ease: 'power3.out',
              },
              0.26
            );

            tl.to(
              dieYawGroup.rotation,
              {
                y: finalYaw,
                duration: 1.36,
                ease: 'power3.out',
              },
              0.26
            );

            // Phase 3: Rebound #1 (0.94 -> 1.32s)
            tl.to(
              dieYawGroup.position,
              {
                y: DIE_HALF + 0.72,
                duration: 0.19,
                ease: 'power2.out',
              },
              0.94
            )
              .to(
                dieYawGroup.position,
                {
                  y: DIE_HALF,
                  duration: 0.19,
                  ease: 'power2.in',
                  onComplete: () => triggerFeltImpact(0.62),
                },
                1.13
              )
              .to(
                dieYawGroup.position,
                {
                  x: landX,
                  z: landZ,
                  duration: 0.62,
                  ease: 'power2.out',
                },
                0.94
              );

            // Phase 4: Rebound #2 & gentle settle (1.32 -> 1.62s)
            tl.to(
              dieYawGroup.position,
              {
                y: DIE_HALF + 0.18,
                duration: 0.13,
                ease: 'power2.out',
              },
              1.32
            ).to(
              dieYawGroup.position,
              {
                y: DIE_HALF,
                duration: 0.14,
                ease: 'power2.in',
                onComplete: () => triggerFeltImpact(0.3),
              },
              1.45
            );
          });
        },
      }),
      []
    );

    const handleToggleCamera = () => {
      const next = !topDownView;
      setTopDownView(next);
      sceneRefs.current?.setCameraPreset(next);
    };

    const handleResetOrbit = () => {
      const refs = sceneRefs.current;
      if (!refs) return;
      setTopDownView(false);
      gsap.to(refs.cameraRig, {
        angle: 0,
        radius: 4.9,
        height: 5.1,
        lookY: 0.45,
        duration: 0.55,
        ease: 'power3.out',
        onUpdate: refs.requestRender,
      });
    };

    const statusBadgeText =
      outcomeState === 'quiz'
        ? `Trả lời đúng câu hỏi để lắc xúc xắc · Đang đoán mặt ${predictedFace}`
        : outcomeState === 'rolling'
          ? 'Trả lời đúng! Đang lắc xúc xắc 3D...'
          : outcomeState === 'match' || outcomeState === 'won'
            ? `Chiến thắng hoàn hảo! Mặt trên: ${currentFace} (Đoán trúng)`
            : outcomeState === 'miss'
              ? `Mặt trên là ${currentFace} (Bạn đoán ${predictedFace})`
              : outcomeState === 'lost'
                ? 'Hết 3 lượt thử · Hãy đặt cược lại từ đầu'
                : `Đang đoán mặt ${predictedFace} · Kéo để xoay góc 3D`;

    const statusBadgeTone =
      outcomeState === 'match' || outcomeState === 'won'
        ? 'border-emerald-500/50 bg-emerald-950/90 text-emerald-200'
        : outcomeState === 'miss' || outcomeState === 'lost'
          ? 'border-rose-500/50 bg-rose-950/90 text-rose-200'
          : outcomeState === 'rolling' || outcomeState === 'quiz'
            ? 'border-amber-500/50 bg-amber-950/90 text-amber-200'
            : 'border-slate-700/80 bg-slate-950/88 text-slate-200';

    return (
      <div className="relative w-full h-[340px] sm:h-[400px] lg:h-[440px] rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-[radial-gradient(circle_at_50%_28%,#18293b_0%,#0c1524_58%,#060b14_100%)] select-none">
        {/* Isolated WebGL mount — zero React children inside */}
        {!webglUnavailable ? (
          <div
            ref={mountRef}
            className="w-full h-full cursor-grab active:cursor-grabbing"
            aria-label="Bối cảnh khay xúc xắc 3D 6 mặt"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-slate-200">
            <div className="w-24 h-24 rounded-2xl bg-[#fbf7ef] text-slate-900 border-4 border-amber-400/70 shadow-xl flex items-center justify-center text-5xl font-black tabular-nums mb-3">
              {isRolling ? '?' : currentFace}
            </div>
            <p className="text-sm font-bold text-white">Xúc xắc 6 mặt</p>
            <p className="text-xs text-slate-400 mt-1">
              Trình duyệt tạm thời không hỗ trợ WebGL 3D — trò chơi vẫn hoạt động đầy đủ ở chế độ 2D.
            </p>
          </div>
        )}

        {/* Top-left semantic status HUD (no backdrop-blur over active WebGL canvas) */}
        <div className="pointer-events-none absolute top-3 left-3 right-3 flex items-start justify-between gap-2 z-10">
          <div
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold shadow-md ${statusBadgeTone}`}
          >
            {statusBadgeText}
          </div>

          <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleToggleCamera}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 hover:bg-slate-900 text-slate-200 text-xs font-semibold transition-colors cursor-pointer"
              title="Đổi góc camera 3D / Nhìn thẳng từ trên xuống"
            >
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">{topDownView ? 'Góc 3D' : 'Nhìn trên'}</span>
            </button>
            <button
              type="button"
              onClick={handleResetOrbit}
              className="inline-flex items-center justify-center p-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 hover:bg-slate-900 text-slate-300 transition-colors cursor-pointer"
              title="Đặt lại góc nhìn"
              aria-label="Đặt lại góc nhìn"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Bottom-right live top-face readout */}
        {!isRolling && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-10 px-3 py-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 text-xs font-bold text-slate-200 tabular-nums">
            Mặt trên: <span className="text-amber-400 text-sm ml-1">{currentFace}</span>
          </div>
        )}
      </div>
    );
  }
);
