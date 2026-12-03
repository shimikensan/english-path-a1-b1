import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FARM_PLOT_COUNT,
  SUNFLOWER_SEED_BY_LEVEL,
  type EvaluatedFarmPlot,
} from '../../data/sunflowerFarm';

export type FarmCameraPreset = 'overview' | 'garden' | 'top' | 'windmill';

interface SunflowerFarm3DSceneProps {
  evaluatedPlots: EvaluatedFarmPlot[];
  selectedPlotIndex: number;
  cameraPreset: FarmCameraPreset;
  cameraPresetNonce: number;
  onSelectPlot: (plotIndex: number) => void;
}

const CAMERA_PRESETS: Record<
  FarmCameraPreset,
  { pos: [number, number, number]; target: [number, number, number] }
> = {
  overview: { pos: [0, 12.2, 17.5], target: [0, 1.0, 0.2] },
  garden: { pos: [0, 6.2, 10.2], target: [0, 1.2, 0.4] },
  top: { pos: [0, 18.5, 4.5], target: [0, 0.4, 0] },
  windmill: { pos: [-13.5, 9.2, 13.5], target: [1.5, 1.8, -1.2] },
};

// Reusable math objects (zero per-frame GC)
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _tmpColor = new THREE.Color();

function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  if (dist <= 13.5) return 0;
  const t = Math.min(1, (dist - 13.5) / 22);
  const smooth = t * t * (3 - 2 * t);
  const hills =
    Math.sin(x * 0.085) * Math.cos(z * 0.075) * 3.1 +
    Math.sin((x + z) * 0.05) * 1.6 +
    1.15;
  return Math.max(0, hills * smooth);
}

function getPlotWorldPosition(plotIndex: number): [number, number] {
  const cols = 4;
  const rows = 3;
  const col = plotIndex % cols;
  const row = Math.floor(plotIndex / cols);
  const spacingX = 3.15;
  const spacingZ = 3.15;
  const x = (col - (cols - 1) / 2) * spacingX;
  const z = (row - (rows - 1) / 2) * spacingZ + 0.55;
  return [x, z];
}

function createGrassTexture(maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#559641';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle sunlit pasture variation patches
    for (let i = 0; i < 420; i += 1) {
      const x = (Math.sin(i * 12.9898) * 43758.5453) % 1;
      const y = (Math.sin(i * 78.233) * 43758.5453) % 1;
      const px = Math.abs(x) * 512;
      const py = Math.abs(y) * 512;
      const r = 10 + (i % 26);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(118, 179, 76, 0.25)' : 'rgba(58, 118, 46, 0.22)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp grass blades
    for (let i = 0; i < 1600; i += 1) {
      const rx = Math.abs((Math.sin(i * 45.123) * 19381.11) % 1) * 512;
      const ry = Math.abs((Math.sin(i * 91.771) * 28471.33) % 1) * 512;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(148, 206, 94, 0.45)' : 'rgba(48, 102, 40, 0.4)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + ((i % 5) - 2), ry - 6 - (i % 5));
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(22, 22);
  tex.anisotropy = maxAniso;
  return tex;
}

function createSoilTexture(dry: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = dry ? '#7C6C5A' : '#533722';
    ctx.fillRect(0, 0, 256, 256);

    // Tilled soil furrows
    for (let y = 14; y < 256; y += 30) {
      ctx.fillStyle = dry ? 'rgba(92, 76, 61, 0.55)' : 'rgba(55, 34, 19, 0.65)';
      ctx.fillRect(0, y, 256, 12);
      ctx.fillStyle = dry ? 'rgba(155, 138, 118, 0.4)' : 'rgba(112, 76, 48, 0.4)';
      ctx.fillRect(0, y + 12, 256, 6);
    }

    // Soil granules
    for (let i = 0; i < 420; i += 1) {
      const gx = Math.abs((Math.sin(i * 23.17) * 9812.3) % 1) * 256;
      const gy = Math.abs((Math.sin(i * 67.41) * 7621.9) % 1) * 256;
      ctx.fillStyle = dry
        ? i % 2 === 0
          ? 'rgba(182, 165, 145, 0.4)'
          : 'rgba(72, 60, 48, 0.45)'
        : i % 2 === 0
          ? 'rgba(128, 86, 52, 0.45)'
          : 'rgba(38, 22, 12, 0.5)';
      ctx.fillRect(gx, gy, 3, 3);
    }

    // Dry cracks for withered soil
    if (dry) {
      ctx.strokeStyle = 'rgba(46, 36, 28, 0.72)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 12; i += 1) {
        const sx = (i * 47) % 240;
        const sy = (i * 83) % 240;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + 24, sy + 14);
        ctx.lineTo(sx + 10, sy + 36);
        ctx.stroke();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSunflowerDiscTexture(withered: boolean, maxAniso: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const cx = 128;
    const cy = 128;
    const grad = ctx.createRadialGradient(cx, cy, 8, cx, cy, 124);
    if (withered) {
      grad.addColorStop(0, '#3D3228');
      grad.addColorStop(0.7, '#2B221B');
      grad.addColorStop(1, '#4C3D31');
    } else {
      grad.addColorStop(0, '#4E2A12');
      grad.addColorStop(0.65, '#331A09');
      grad.addColorStop(0.88, '#6B3B13');
      grad.addColorStop(1, '#B46917');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Golden-angle Fibonacci seed spiral
    const goldenAngle = 2.399963229728653;
    for (let i = 0; i < 240; i += 1) {
      const r = Math.sqrt(i / 240) * 112;
      const theta = i * goldenAngle;
      const x = cx + Math.cos(theta) * r;
      const y = cy + Math.sin(theta) * r;
      ctx.fillStyle = withered
        ? i % 2 === 0
          ? '#57483B'
          : '#251D17'
        : i > 180
          ? '#D99124'
          : i % 2 === 0
            ? '#6A3B17'
            : '#261206';
      ctx.beginPath();
      ctx.arc(x, y, withered ? 2.4 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, '#2E78C9');
    grad.addColorStop(0.38, '#65B2EE');
    grad.addColorStop(0.62, '#B6E0FA');
    grad.addColorStop(0.78, '#FCE4B6');
    grad.addColorStop(1, '#E6D6B5');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 512);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPetalGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.11, 0.14, 0.085, 0.36);
  shape.quadraticCurveTo(0.03, 0.52, 0, 0.56);
  shape.quadraticCurveTo(-0.03, 0.52, -0.085, 0.36);
  shape.quadraticCurveTo(-0.11, 0.14, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
    curveSegments: 6,
  });
  geo.center();
  geo.translate(0, 0.28, 0);
  return geo;
}

function createLeafGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.22, 0.06, 0.32, 0.28, 0.14, 0.52);
  shape.quadraticCurveTo(0.04, 0.64, 0, 0.72);
  shape.quadraticCurveTo(-0.04, 0.64, -0.14, 0.52);
  shape.bezierCurveTo(-0.32, 0.28, -0.22, 0.06, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 1,
    curveSegments: 6,
  });
  geo.translate(0, 0, -0.012);
  return geo;
}

function createPlotPlaqueTexture(
  plotNum: number,
  levelLabel: string | null,
  accentHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#2B1B10';
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = levelLabel ? accentHex : '#7C5A3B';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 244, 84);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = 'bold 34px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = levelLabel ? `#${plotNum} · ${levelLabel}` : `Ô #${plotNum}`;
    ctx.fillText(text, 128, 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a composite countryside red barn & silo (12+ distinct parts, grounded at y=0).
 */
function buildFarmhouseBarn(): THREE.Group {
  const barn = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8b8680, roughness: 0.92, metalness: 0.02 });
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xb93829, roughness: 0.78, metalness: 0.04 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xf6efe2, roughness: 0.68, metalness: 0.05 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x3b4859, roughness: 0.55, metalness: 0.2 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85, metalness: 0.04 });
  const windowGlowMat = new THREE.MeshStandardMaterial({
    color: 0xffdf99,
    emissive: 0xffb347,
    emissiveIntensity: 0.45,
    roughness: 0.25,
  });
  const siloMat = new THREE.MeshStandardMaterial({ color: 0xd9cfc1, roughness: 0.62, metalness: 0.12 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x5c7c89, roughness: 0.34, metalness: 0.65 });

  // Stone foundation
  const base = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.55, 4.8), stoneMat);
  base.position.y = 0.275;
  base.castShadow = true;
  base.receiveShadow = true;
  barn.add(base);

  // Main barn body
  const body = new THREE.Mesh(new THREE.BoxGeometry(6.2, 3.1, 4.4), wallMat);
  body.position.y = 0.55 + 1.55;
  body.castShadow = true;
  body.receiveShadow = true;
  barn.add(body);

  // White corner trim posts
  const cornerOffsets = [
    [-3.12, -2.22],
    [3.12, -2.22],
    [-3.12, 2.22],
    [3.12, 2.22],
  ];
  for (const [cx, cz] of cornerOffsets) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.15, 0.18), trimMat);
    post.position.set(cx, 2.12, cz);
    barn.add(post);
  }

  // Extruded gambrel-style pitched roof
  const roofShape = new THREE.Shape();
  roofShape.moveTo(-3.55, 0);
  roofShape.lineTo(-2.35, 1.65);
  roofShape.lineTo(0, 2.5);
  roofShape.lineTo(2.35, 1.65);
  roofShape.lineTo(3.55, 0);
  roofShape.lineTo(3.2, -0.15);
  roofShape.lineTo(2.15, 1.38);
  roofShape.lineTo(0, 2.16);
  roofShape.lineTo(-2.15, 1.38);
  roofShape.lineTo(-3.2, -0.15);
  roofShape.closePath();

  const roofGeo = new THREE.ExtrudeGeometry(roofShape, {
    depth: 5.0,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -2.5);
  const roof = new THREE.Mesh(roofGeo, roofMat);
  roof.position.y = 3.55;
  roof.castShadow = true;
  roof.receiveShadow = true;
  barn.add(roof);

  // Gable filler triangles (front & back)
  const gableShape = new THREE.Shape();
  gableShape.moveTo(-3.1, 0);
  gableShape.lineTo(-2.15, 1.4);
  gableShape.lineTo(0, 2.18);
  gableShape.lineTo(2.15, 1.4);
  gableShape.lineTo(3.1, 0);
  gableShape.closePath();
  const gableGeo = new THREE.ExtrudeGeometry(gableShape, { depth: 4.38, bevelEnabled: false });
  gableGeo.translate(0, 0, -2.19);
  const gable = new THREE.Mesh(gableGeo, wallMat);
  gable.position.y = 3.6;
  barn.add(gable);

  // Barn double doors with white X-trim
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.35, 0.16), trimMat);
  doorFrame.position.set(0, 1.72, 2.22);
  barn.add(doorFrame);
  const doorPanel = new THREE.Mesh(new THREE.BoxGeometry(1.88, 2.15, 0.18), woodMat);
  doorPanel.position.set(0, 1.68, 2.25);
  barn.add(doorPanel);
  const doorMid = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.15, 0.21), trimMat);
  doorMid.position.set(0, 1.68, 2.27);
  barn.add(doorMid);

  // Loft window & side windows
  const loftWin = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.92, 0.16), trimMat);
  loftWin.position.set(0, 4.45, 2.22);
  barn.add(loftWin);
  const loftGlass = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.72, 0.18), windowGlowMat);
  loftGlass.position.set(0, 4.45, 2.25);
  barn.add(loftGlass);

  for (const sx of [-1.9, 1.9]) {
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.92, 0.16), trimMat);
    winFrame.position.set(sx, 2.35, 2.22);
    barn.add(winFrame);
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.74, 0.18), windowGlowMat);
    winGlass.position.set(sx, 2.35, 2.25);
    barn.add(winGlass);
  }

  // Brick chimney
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.7, 0.65), stoneMat);
  chimney.position.set(1.75, 5.4, -0.8);
  chimney.castShadow = true;
  barn.add(chimney);

  // Attached Cylindrical Grain Silo
  const siloGroup = new THREE.Group();
  siloGroup.position.set(4.15, 0, -0.5);
  const siloBase = new THREE.Mesh(new THREE.CylinderGeometry(1.32, 1.38, 0.55, 18), stoneMat);
  siloBase.position.y = 0.275;
  siloGroup.add(siloBase);
  const siloTower = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.28, 5.4, 18), siloMat);
  siloTower.position.y = 0.55 + 2.7;
  siloTower.castShadow = true;
  siloTower.receiveShadow = true;
  siloGroup.add(siloTower);
  // Metallic horizontal bands
  for (const by of [1.8, 3.2, 4.6]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(1.27, 0.045, 8, 24), capMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = by;
    siloGroup.add(band);
  }
  const siloDome = new THREE.Mesh(new THREE.ConeGeometry(1.42, 1.45, 18), capMat);
  siloDome.position.y = 5.95 + 0.725;
  siloDome.castShadow = true;
  siloGroup.add(siloDome);
  barn.add(siloGroup);

  return barn;
}

/**
 * Builds a composite animated wooden windmill returning both the group and spinning rotor.
 */
function buildWindmill(): { group: THREE.Group; rotor: THREE.Group } {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8d887f, roughness: 0.92 });
  const timberMat = new THREE.MeshStandardMaterial({ color: 0x9b6b3e, roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5d3b1e, roughness: 0.85 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x3b4b5e, roughness: 0.52, metalness: 0.25 });
  const sailMat = new THREE.MeshStandardMaterial({
    color: 0xfdf6e4,
    roughness: 0.72,
    side: THREE.DoubleSide,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.95, 1.3, 8), stoneMat);
  plinth.position.y = 0.65;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.58, 5.2, 8), timberMat);
  tower.position.y = 1.3 + 2.6;
  tower.castShadow = true;
  tower.receiveShadow = true;
  group.add(tower);

  const cap = new THREE.Mesh(new THREE.ConeGeometry(1.22, 1.45, 8), capMat);
  cap.position.y = 6.5 + 0.725;
  cap.castShadow = true;
  group.add(cap);

  const door = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.15, 0.2), darkWoodMat);
  door.position.set(0, 0.62, 1.75);
  group.add(door);

  // Rotating 4-blade sails
  const rotor = new THREE.Group();
  rotor.position.set(0, 5.85, 1.18);

  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.55, 12), darkWoodMat);
  hub.rotation.x = Math.PI / 2;
  rotor.add(hub);

  for (let i = 0; i < 4; i += 1) {
    const armGroup = new THREE.Group();
    armGroup.rotation.z = (i * Math.PI) / 2;

    const spar = new THREE.Mesh(new THREE.BoxGeometry(0.12, 3.25, 0.1), darkWoodMat);
    spar.position.y = 1.65;
    spar.castShadow = true;
    armGroup.add(spar);

    const canvasSail = new THREE.Mesh(new THREE.BoxGeometry(0.78, 2.35, 0.04), sailMat);
    canvasSail.position.set(0.42, 1.95, 0.04);
    canvasSail.rotation.y = 0.12;
    canvasSail.castShadow = true;
    armGroup.add(canvasSail);

    // Cross lattice battens
    for (const ly of [1.1, 1.9, 2.7]) {
      const batten = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.06, 0.07), darkWoodMat);
      batten.position.set(0.4, ly, 0.04);
      armGroup.add(batten);
    }

    rotor.add(armGroup);
  }

  group.add(rotor);
  return { group, rotor };
}

/**
 * Builds a charming farm pond with dock, reeds, and stone border.
 */
function buildFarmPond(): { group: THREE.Group; rippleRing: THREE.Mesh } {
  const group = new THREE.Group();
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x2b95c9,
    roughness: 0.16,
    metalness: 0.25,
  });
  const bankMat = new THREE.MeshStandardMaterial({ color: 0xb99d73, roughness: 0.9 });
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x80878a, roughness: 0.88 });
  const dockMat = new THREE.MeshStandardMaterial({ color: 0x7d512d, roughness: 0.84 });

  const bank = new THREE.Mesh(new THREE.CylinderGeometry(3.55, 3.8, 0.18, 24), bankMat);
  bank.position.y = 0.05;
  bank.scale.set(1.15, 1, 0.82);
  bank.receiveShadow = true;
  group.add(bank);

  const water = new THREE.Mesh(new THREE.CylinderGeometry(3.15, 3.15, 0.14, 24), waterMat);
  water.position.y = 0.11;
  water.scale.set(1.12, 1, 0.78);
  water.receiveShadow = true;
  group.add(water);

  const rippleRing = new THREE.Mesh(
    new THREE.RingGeometry(0.5, 0.65, 24),
    new THREE.MeshBasicMaterial({
      color: 0xd8f3ff,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  rippleRing.rotation.x = -Math.PI / 2;
  rippleRing.position.set(0.4, 0.2, 0.15);
  group.add(rippleRing);

  // Wooden dock extending onto pond
  const dock = new THREE.Group();
  dock.position.set(-2.3, 0, 0.35);
  for (let i = 0; i < 5; i += 1) {
    const plank = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.09, 1.28), dockMat);
    plank.position.set(i * 0.38, 0.42, 0);
    plank.castShadow = true;
    dock.add(plank);
  }
  for (const px of [0.1, 1.55]) {
    for (const pz of [-0.52, 0.52]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.65, 8), dockMat);
      post.position.set(px, 0.32, pz);
      dock.add(post);
    }
  }
  group.add(dock);

  // Shoreline rocks
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const rx = Math.cos(a) * 3.55;
    const rz = Math.sin(a) * 2.55;
    if (rx < -1.5 && Math.abs(rz - 0.35) < 1.0) continue;
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28 + (i % 3) * 0.08, 0), rockMat);
    rock.position.set(rx, 0.16, rz);
    rock.scale.set(1.2, 0.65, 1.0);
    rock.rotation.set(i * 0.4, i * 0.9, 0);
    rock.castShadow = true;
    group.add(rock);
  }

  return { group, rippleRing };
}

/**
 * Builds the wooden picket fence enclosure with a charming front archway gate.
 */
function buildFencePerimeter(): THREE.Group {
  const fence = new THREE.Group();
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x9e6d3e, roughness: 0.82 });
  const postMat = new THREE.MeshStandardMaterial({ color: 0x764c27, roughness: 0.86 });
  const lanternMat = new THREE.MeshStandardMaterial({
    color: 0xffd578,
    emissive: 0xffa62b,
    emissiveIntensity: 0.6,
    roughness: 0.2,
  });

  const minX = -7.6;
  const maxX = 7.6;
  const minZ = -5.4;
  const maxZ = 6.5;

  const addSegment = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);
    const steps = Math.max(1, Math.round(len / 2.2));
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.16), postMat);
      post.position.set(px, 0.525, pz);
      post.castShadow = true;
      fence.add(post);
    }
    for (const ry of [0.35, 0.78]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, len), woodMat);
      rail.position.set((x1 + x2) / 2, ry, (z1 + z2) / 2);
      rail.rotation.y = angle;
      rail.castShadow = true;
      fence.add(rail);
    }
  };

  // Back, left, right, and front (leaving central entrance opening)
  addSegment(minX, minZ, maxX, minZ);
  addSegment(minX, minZ, minX, maxZ);
  addSegment(maxX, minZ, maxX, maxZ);
  addSegment(minX, maxZ, -1.75, maxZ);
  addSegment(1.75, maxZ, maxX, maxZ);

  // Front wooden welcome arch with warm lanterns
  for (const gx of [-1.75, 1.75]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.65, 0.28), postMat);
    pillar.position.set(gx, 1.325, maxZ);
    pillar.castShadow = true;
    fence.add(pillar);

    const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.34, 0.26), lanternMat);
    lantern.position.set(gx, 2.78, maxZ);
    fence.add(lantern);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.24, 0.28), postMat);
  beam.position.set(0, 2.55, maxZ);
  beam.castShadow = true;
  fence.add(beam);

  return fence;
}

/**
 * Creates a procedural multi-stage 3D Sunflower group for a single plot.
 */
function buildSunflowerPlantMesh(
  evalPlot: EvaluatedFarmPlot,
  shared: {
    petalGeo: THREE.BufferGeometry;
    leafGeo: THREE.BufferGeometry;
    healthyDiscTex: THREE.CanvasTexture;
    witheredDiscTex: THREE.CanvasTexture;
  }
): { plantGroup: THREE.Group; swayPivot: THREE.Group; sparkleGroup: THREE.Group | null } {
  const plantGroup = new THREE.Group();
  const swayPivot = new THREE.Group();
  plantGroup.add(swayPivot);

  if (!evalPlot.plot || evalPlot.stage === 'empty') {
    return { plantGroup, swayPivot, sparkleGroup: null };
  }

  const seedCfg = SUNFLOWER_SEED_BY_LEVEL[evalPlot.plot.levelId];
  const stage = evalPlot.stage;
  const progress = evalPlot.growthProgress;

  // Watered / dry soil mound at base of stem
  const moundMat = new THREE.MeshStandardMaterial({
    color: stage === 'withered' ? 0x6b5c4d : 0x422815,
    roughness: 0.95,
  });
  const mound = new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.22, 12), moundMat);
  mound.position.y = 0.11;
  mound.receiveShadow = true;
  plantGroup.add(mound);

  const isWithered = stage === 'withered';
  const isOverripe = stage === 'harvest_1x';
  const isPeak = stage === 'harvest_2x';

  const stemColor = isWithered ? 0x5c4f3d : isOverripe ? 0x5b7a2c : 0x3b8c32;
  const leafColor = isWithered ? 0x6b5a42 : isOverripe ? 0x6d8730 : 0x4aa33c;
  const stemMat = new THREE.MeshStandardMaterial({ color: stemColor, roughness: 0.78 });
  const leafMat = new THREE.MeshStandardMaterial({
    color: leafColor,
    roughness: 0.68,
    side: THREE.DoubleSide,
  });

  // STAGE: Early sprout (<30% of 24h)
  if (stage === 'growing' && progress < 0.3) {
    const scale = 0.75 + (progress / 0.3) * 0.45;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.55 * scale, 10), stemMat);
    stem.position.y = 0.275 * scale;
    stem.castShadow = true;
    swayPivot.add(stem);

    for (const side of [-1, 1]) {
      const leaf = new THREE.Mesh(shared.leafGeo, leafMat);
      leaf.scale.setScalar(0.55 * scale);
      leaf.position.set(0, 0.45 * scale, 0);
      leaf.rotation.set(0.75, side > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      leaf.castShadow = true;
      swayPivot.add(leaf);
    }
    return { plantGroup, swayPivot, sparkleGroup: null };
  }

  // STAGE: Growing bud (30%..100% of 24h)
  if (stage === 'growing') {
    const t = (progress - 0.3) / 0.7; // 0..1
    const stemHeight = 1.05 + t * 0.95;

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.11, stemHeight, 10), stemMat);
    stem.position.y = stemHeight / 2;
    stem.castShadow = true;
    swayPivot.add(stem);

    // 4 alternating leaves along stem
    for (let i = 0; i < 4; i += 1) {
      const leaf = new THREE.Mesh(shared.leafGeo, leafMat);
      const leafScale = 0.68 + t * 0.28 - i * 0.06;
      leaf.scale.setScalar(leafScale);
      leaf.position.set(0, stemHeight * (0.3 + i * 0.17), 0);
      leaf.rotation.set(0.92, (i * Math.PI) / 2 + 0.4, 0);
      leaf.castShadow = true;
      swayPivot.add(leaf);
    }

    // Closed or peeking flower bud
    const budGroup = new THREE.Group();
    budGroup.position.set(0, stemHeight, 0);
    budGroup.rotation.x = 0.22;

    const calyx = new THREE.Mesh(new THREE.SphereGeometry(0.24 + t * 0.14, 12, 10), stemMat);
    calyx.scale.set(1, 0.85, 1);
    calyx.castShadow = true;
    budGroup.add(calyx);

    // Yellow peeking tip when > 65%
    if (progress >= 0.65) {
      const tipMat = new THREE.MeshStandardMaterial({
        color: seedCfg.petalHex,
        roughness: 0.5,
      });
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.32, 10), tipMat);
      tip.position.y = 0.24;
      budGroup.add(tip);
    }

    swayPivot.add(budGroup);
    return { plantGroup, swayPivot, sparkleGroup: null };
  }

  // STAGE: Mature 2x (24-48h), Overripe 1x (48-72h), or Withered (>72h)
  const stemHeight = isWithered ? 1.55 : isOverripe ? 2.15 : 2.38;

  // Curved stem using TubeGeometry
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.08, 0),
    new THREE.Vector3(0, stemHeight * 0.42, isWithered ? 0.14 : 0.03),
    new THREE.Vector3(0, stemHeight * 0.78, isWithered ? 0.42 : isOverripe ? 0.14 : 0.06),
    new THREE.Vector3(0, stemHeight * (isWithered ? 0.86 : 1), isWithered ? 0.75 : isOverripe ? 0.26 : 0.12),
  ]);
  const stemGeo = new THREE.TubeGeometry(curve, 14, isWithered ? 0.065 : 0.095, 10, false);
  const stemMesh = new THREE.Mesh(stemGeo, stemMat);
  stemMesh.castShadow = true;
  swayPivot.add(stemMesh);

  // Level-colored ribbon band around stem
  if (!isWithered) {
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: seedCfg.ribbonHex,
      roughness: 0.42,
      metalness: 0.18,
    });
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.032, 8, 16), ribbonMat);
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.set(0, stemHeight * 0.56, isOverripe ? 0.08 : 0.04);
    swayPivot.add(ribbon);
  }

  // 4 broad sunflower leaves
  for (let i = 0; i < 4; i += 1) {
    const pt = curve.getPoint(0.24 + i * 0.16);
    const leaf = new THREE.Mesh(shared.leafGeo, leafMat);
    leaf.scale.setScalar(isWithered ? 0.55 : 0.96 - i * 0.08);
    leaf.position.copy(pt);
    leaf.rotation.set(isWithered ? 1.85 : isOverripe ? 1.25 : 0.96, (i * Math.PI) / 2 + 0.45, 0);
    leaf.castShadow = true;
    swayPivot.add(leaf);
  }

  // Flower Head Group at stem tip
  const headTip = curve.getPoint(1);
  const headGroup = new THREE.Group();
  headGroup.position.copy(headTip);
  headGroup.rotation.x = isWithered ? 1.25 : isOverripe ? 0.45 : 0.18;

  // Green/brown sepal backing cup
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.14, 0.24, 14), stemMat);
  cup.rotation.x = Math.PI / 2;
  cup.position.z = -0.1;
  cup.castShadow = true;
  headGroup.add(cup);

  // Textured Fibonacci seed disc
  const discMat = new THREE.MeshStandardMaterial({
    map: isWithered ? shared.witheredDiscTex : shared.healthyDiscTex,
    roughness: isWithered ? 0.95 : 0.82,
  });
  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(isWithered ? 0.34 : 0.44, isWithered ? 0.34 : 0.44, 0.12, 22),
    discMat
  );
  disc.rotation.x = Math.PI / 2;
  disc.castShadow = true;
  headGroup.add(disc);

  // Double-ring Golden Petals
  const outerPetalColor = isWithered
    ? '#6E5B43'
    : isOverripe
      ? '#C87E1A'
      : seedCfg.petalHex;
  const innerPetalColor = isWithered
    ? '#5C4B38'
    : isOverripe
      ? '#DE9B28'
      : seedCfg.petalTipHex;

  const outerPetalMat = new THREE.MeshStandardMaterial({
    color: outerPetalColor,
    roughness: isWithered ? 0.92 : 0.44,
    metalness: isPeak ? 0.08 : 0.02,
    emissive: isPeak ? new THREE.Color(seedCfg.petalHex) : new THREE.Color(0x000000),
    emissiveIntensity: isPeak ? 0.12 : 0,
  });
  const innerPetalMat = new THREE.MeshStandardMaterial({
    color: innerPetalColor,
    roughness: isWithered ? 0.9 : 0.4,
    emissive: isPeak ? new THREE.Color(seedCfg.petalTipHex) : new THREE.Color(0x000000),
    emissiveIntensity: isPeak ? 0.15 : 0,
  });

  const outerCount = isWithered ? 10 : 16;
  for (let i = 0; i < outerCount; i += 1) {
    const angle = (i / outerCount) * Math.PI * 2;
    const petalPivot = new THREE.Group();
    petalPivot.rotation.z = angle;
    const petal = new THREE.Mesh(shared.petalGeo, outerPetalMat);
    petal.position.set(0, isWithered ? 0.25 : 0.36, -0.02);
    petal.rotation.x = isWithered ? -0.68 : isOverripe ? -0.25 : 0.08;
    petal.scale.set(isWithered ? 0.65 : 1.05, isWithered ? 0.68 : 1.05, 1);
    petal.castShadow = true;
    petalPivot.add(petal);
    headGroup.add(petalPivot);
  }

  if (!isWithered) {
    const innerCount = 12;
    for (let i = 0; i < innerCount; i += 1) {
      const angle = ((i + 0.5) / innerCount) * Math.PI * 2;
      const petalPivot = new THREE.Group();
      petalPivot.rotation.z = angle;
      const petal = new THREE.Mesh(shared.petalGeo, innerPetalMat);
      petal.position.set(0, 0.34, 0.02);
      petal.rotation.x = isOverripe ? -0.05 : 0.24;
      petal.scale.set(0.82, 0.85, 1);
      petalPivot.add(petal);
      headGroup.add(petalPivot);
    }
  } else {
    // Fallen dry petals resting on the soil
    for (let i = 0; i < 6; i += 1) {
      const fallen = new THREE.Mesh(shared.petalGeo, outerPetalMat);
      fallen.scale.set(0.65, 0.65, 0.65);
      const a = i * 1.1;
      fallen.position.set(Math.cos(a) * 0.55, 0.06, Math.sin(a) * 0.55);
      fallen.rotation.set(Math.PI / 2, 0, a);
      plantGroup.add(fallen);
    }
  }

  swayPivot.add(headGroup);

  // Orbiting golden shimmer motes for peak 2x harvestable blooms
  let sparkleGroup: THREE.Group | null = null;
  if (isPeak) {
    sparkleGroup = new THREE.Group();
    sparkleGroup.position.set(0, stemHeight + 0.55, 0.1);
    const gemMat = new THREE.MeshStandardMaterial({
      color: seedCfg.accentHex,
      emissive: seedCfg.accentHex,
      emissiveIntensity: 0.75,
      roughness: 0.2,
      metalness: 0.4,
    });
    const sparkleGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let i = 0; i < 5; i += 1) {
      const a = (i / 5) * Math.PI * 2;
      const mote = new THREE.Mesh(sparkleGeo, gemMat);
      mote.position.set(Math.cos(a) * 0.75, Math.sin(i * 1.7) * 0.25, Math.sin(a) * 0.75);
      sparkleGroup.add(mote);
    }
    plantGroup.add(sparkleGroup);
  }

  return { plantGroup, swayPivot, sparkleGroup };
}

export function SunflowerFarm3DScene({
  evaluatedPlots,
  selectedPlotIndex,
  cameraPreset,
  cameraPresetNonce,
  onSelectPlot,
}: SunflowerFarm3DSceneProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglError, setWebglError] = useState(false);

  const onSelectPlotRef = useRef(onSelectPlot);
  onSelectPlotRef.current = onSelectPlot;

  const selectedPlotIndexRef = useRef(selectedPlotIndex);
  selectedPlotIndexRef.current = selectedPlotIndex;

  const evaluatedPlotsRef = useRef(evaluatedPlots);
  evaluatedPlotsRef.current = evaluatedPlots;

  const cameraTransitionRef = useRef<{
    active: boolean;
    preset: FarmCameraPreset;
  }>({ active: false, preset: cameraPreset });

  const syncPlotsFnRef = useRef<(() => void) | null>(null);

  // Trigger smooth damped camera transition when preset button is clicked
  useEffect(() => {
    cameraTransitionRef.current = { active: true, preset: cameraPreset };
  }, [cameraPreset, cameraPresetNonce]);

  // Sync 3D plot visuals whenever farm state or selected plot updates
  useEffect(() => {
    syncPlotsFnRef.current?.();
  }, [evaluatedPlots, selectedPlotIndex]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    // Software WebGL probe (Three.js skill standard)
    const isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 360);

    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    container.innerHTML = '';
    container.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglError(true);
    };
    const handleContextRestored = () => {
      setWebglError(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    // Scene, Environment, Sky Dome & Horizon Fog
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x9fd4f5);
    scene.fog = new THREE.FogExp2(0xc4e3f6, 0.0115);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    const skyTex = createSkyDomeTexture();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(92, 24, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    // Warm Golden Sun Disc in Sky
    const sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(4.2, 16, 16),
      new THREE.MeshBasicMaterial({ color: 0xfff0a8, fog: false })
    );
    sunDisc.position.set(36, 32, -46);
    scene.add(sunDisc);

    // Camera & OrbitControls
    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 220);
    const initialPreset = CAMERA_PRESETS[cameraPreset];
    camera.position.set(...initialPreset.pos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initialPreset.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2 - 0.08;
    controls.minPolarAngle = 0.22;
    controls.minDistance = 7.5;
    controls.maxDistance = 30;
    controls.enablePan = true;
    controls.update();

    controls.addEventListener('start', () => {
      cameraTransitionRef.current.active = false;
    });

    // Warm/Cool Countryside 3-Point Lighting Rig
    const hemiLight = new THREE.HemisphereLight(0xbbe6ff, 0x4d7738, 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1cf, 2.15);
    sunLight.position.set(18, 26, 14);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.set(2048, 2048);
    sunLight.shadow.camera.near = 2;
    sunLight.shadow.camera.far = 70;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 22;
    sunLight.shadow.camera.bottom = -22;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.025;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x88ccff, 0.52);
    rimLight.position.set(-18, 12, -16);
    scene.add(rimLight);

    // Rolling Meadow Terrain extending out into horizon fog
    const grassTex = createGrassTexture(maxAniso);
    const terrainGeo = new THREE.PlaneGeometry(180, 180, 68, 68);
    terrainGeo.rotateX(-Math.PI / 2);
    const posAttr = terrainGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i += 1) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      posAttr.setY(i, groundHeightAt(vx, vz));
    }
    terrainGeo.computeVertexNormals();
    const terrainMesh = new THREE.Mesh(
      terrainGeo,
      new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.92, metalness: 0.02 })
    );
    terrainMesh.receiveShadow = true;
    scene.add(terrainMesh);

    // Warm Gravel Path leading from front gate into the garden
    const pathMat = new THREE.MeshStandardMaterial({
      color: 0xd4be92,
      roughness: 0.94,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const entryPath = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.04, 10.5), pathMat);
    entryPath.position.set(0, 0.025, 10.8);
    entryPath.receiveShadow = true;
    scene.add(entryPath);

    // Scenic Countryside Structures
    const barn = buildFarmhouseBarn();
    barn.position.set(10.8, groundHeightAt(10.8, -8.5), -8.5);
    barn.rotation.y = -0.45;
    scene.add(barn);

    const { group: windmill, rotor: windmillRotor } = buildWindmill();
    windmill.position.set(-11.4, groundHeightAt(-11.4, -7.2), -7.2);
    windmill.rotation.y = 0.55;
    scene.add(windmill);

    const { group: pond, rippleRing: pondRipple } = buildFarmPond();
    pond.position.set(-11.8, groundHeightAt(-11.8, 5.2), 5.2);
    scene.add(pond);

    const fence = buildFencePerimeter();
    scene.add(fence);

    // Instanced Rolling-Hill Pine & Oak Tree Grove around perimeter
    const treePositions: Array<{ x: number; z: number; scale: number; shade: number }> = [];
    for (let i = 0; i < 42; i += 1) {
      const angle = (i / 42) * Math.PI * 2 + (i % 3) * 0.08;
      const radius = 18.5 + (i % 5) * 4.8;
      const tx = Math.cos(angle) * radius;
      const tz = Math.sin(angle) * radius;
      // Keep clear of barn, windmill, pond, and front path
      if (Math.hypot(tx - 10.8, tz + 8.5) < 7.5) continue;
      if (Math.hypot(tx + 11.4, tz + 7.2) < 5.5) continue;
      if (Math.hypot(tx + 11.8, tz - 5.2) < 6.0) continue;
      if (tz > 7 && Math.abs(tx) < 4.5) continue;
      treePositions.push({
        x: tx,
        z: tz,
        scale: 0.85 + ((i * 19) % 30) / 100,
        shade: (i % 4) * 0.04,
      });
    }

    const trunkGeo = new THREE.CylinderGeometry(0.24, 0.38, 2.2, 8);
    trunkGeo.translate(0, 1.1, 0);
    const trunkInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x6f4729, roughness: 0.9 }),
      treePositions.length
    );
    trunkInst.castShadow = !isSoftwareGl;

    const canopyLowerGeo = new THREE.ConeGeometry(1.75, 2.8, 9);
    canopyLowerGeo.translate(0, 3.0, 0);
    const canopyLowerInst = new THREE.InstancedMesh(
      canopyLowerGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b8439, roughness: 0.85 }),
      treePositions.length
    );
    canopyLowerInst.castShadow = !isSoftwareGl;

    const canopyUpperGeo = new THREE.ConeGeometry(1.25, 2.2, 9);
    canopyUpperGeo.translate(0, 4.5, 0);
    const canopyUpperInst = new THREE.InstancedMesh(
      canopyUpperGeo,
      new THREE.MeshStandardMaterial({ color: 0x4ca046, roughness: 0.82 }),
      treePositions.length
    );

    treePositions.forEach((tp, idx) => {
      const y = groundHeightAt(tp.x, tp.z);
      _dummy.position.set(tp.x, y, tp.z);
      _dummy.rotation.set(0, idx * 1.1, 0);
      _dummy.scale.setScalar(tp.scale);
      _dummy.updateMatrix();
      trunkInst.setMatrixAt(idx, _dummy.matrix);
      canopyLowerInst.setMatrixAt(idx, _dummy.matrix);
      canopyUpperInst.setMatrixAt(idx, _dummy.matrix);

      _tmpColor.setHSL(0.32 + tp.shade * 0.4, 0.46, 0.34 + tp.shade);
      canopyLowerInst.setColorAt(idx, _tmpColor);
      _tmpColor.setHSL(0.3 + tp.shade * 0.4, 0.5, 0.42 + tp.shade);
      canopyUpperInst.setColorAt(idx, _tmpColor);
    });
    trunkInst.instanceMatrix.needsUpdate = true;
    canopyLowerInst.instanceMatrix.needsUpdate = true;
    canopyUpperInst.instanceMatrix.needsUpdate = true;
    if (canopyLowerInst.instanceColor) canopyLowerInst.instanceColor.needsUpdate = true;
    if (canopyUpperInst.instanceColor) canopyUpperInst.instanceColor.needsUpdate = true;
    trunkInst.computeBoundingSphere();
    canopyLowerInst.computeBoundingSphere();
    canopyUpperInst.computeBoundingSphere();
    scene.add(trunkInst, canopyLowerInst, canopyUpperInst);

    // Instanced Meadow Wildflowers outside the fence
    const wildflowerCount = 90;
    const wfGeo = new THREE.SphereGeometry(0.14, 7, 6);
    const wfInst = new THREE.InstancedMesh(
      wfGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
      wildflowerCount
    );
    const wfColors = [0xfef08a, 0xfda4af, 0xf8fafc, 0x93c5fd, 0xfdba74];
    for (let i = 0; i < wildflowerCount; i += 1) {
      const a = (i / wildflowerCount) * Math.PI * 2 + (i % 7) * 0.2;
      const r = 9.5 + ((i * 37) % 16);
      const wx = Math.cos(a) * r;
      const wz = Math.sin(a) * r;
      _dummy.position.set(wx, groundHeightAt(wx, wz) + 0.12, wz);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(0.8 + (i % 4) * 0.22);
      _dummy.updateMatrix();
      wfInst.setMatrixAt(i, _dummy.matrix);
      _tmpColor.setHex(wfColors[i % wfColors.length]);
      wfInst.setColorAt(i, _tmpColor);
    }
    wfInst.instanceMatrix.needsUpdate = true;
    if (wfInst.instanceColor) wfInst.instanceColor.needsUpdate = true;
    wfInst.computeBoundingSphere();
    scene.add(wfInst);

    // Fluffy Drifting Clouds
    const clouds: THREE.Group[] = [];
    const cloudMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 });
    const puffGeo = new THREE.SphereGeometry(1, 10, 8);
    for (let i = 0; i < 7; i += 1) {
      const cGroup = new THREE.Group();
      const puffs = [
        [0, 0, 0, 2.2],
        [1.8, -0.3, 0.2, 1.65],
        [-1.7, -0.25, -0.2, 1.55],
        [0.6, 0.85, -0.1, 1.4],
      ];
      for (const [px, py, pz, s] of puffs) {
        const puff = new THREE.Mesh(puffGeo, cloudMat);
        puff.position.set(px, py, pz);
        puff.scale.set(s, s * 0.65, s * 0.8);
        cGroup.add(puff);
      }
      cGroup.position.set(-42 + i * 15, 19 + (i % 3) * 2.8, -28 + (i % 4) * 14);
      scene.add(cGroup);
      clouds.push(cGroup);
    }

    // Drifting Butterflies circling above the sunny garden
    const butterflies: Array<{
      group: THREE.Group;
      wingL: THREE.Mesh;
      wingR: THREE.Mesh;
      radius: number;
      speed: number;
      phase: number;
      baseY: number;
    }> = [];
    const wingGeo = new THREE.PlaneGeometry(0.22, 0.16);
    wingGeo.translate(0.11, 0, 0);
    const bfPalette = [0xfef08a, 0x7dd3fc, 0xfda4af, 0xfdba74, 0xa7f3d0];
    for (let i = 0; i < 5; i += 1) {
      const bGroup = new THREE.Group();
      const wMat = new THREE.MeshStandardMaterial({
        color: bfPalette[i % bfPalette.length],
        roughness: 0.4,
        side: THREE.DoubleSide,
      });
      const wingL = new THREE.Mesh(wingGeo, wMat);
      const wingR = new THREE.Mesh(wingGeo, wMat);
      wingR.scale.x = -1;
      bGroup.add(wingL, wingR);
      scene.add(bGroup);
      butterflies.push({
        group: bGroup,
        wingL,
        wingR,
        radius: 2.8 + i * 1.15,
        speed: 0.45 + (i % 3) * 0.15,
        phase: i * 1.35,
        baseY: 2.6 + (i % 3) * 0.6,
      });
    }

    // Shared geometries & procedural textures for the 12 Raised Garden Plots
    const sharedPlantAssets = {
      petalGeo: createPetalGeometry(),
      leafGeo: createLeafGeometry(),
      healthyDiscTex: createSunflowerDiscTexture(false, maxAniso),
      witheredDiscTex: createSunflowerDiscTexture(true, maxAniso),
    };
    const moistSoilTex = createSoilTexture(false, maxAniso);
    const drySoilTex = createSoilTexture(true, maxAniso);
    const moistSoilMat = new THREE.MeshStandardMaterial({ map: moistSoilTex, roughness: 0.94 });
    const drySoilMat = new THREE.MeshStandardMaterial({ map: drySoilTex, roughness: 0.98 });
    const bedWoodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.84 });
    const bedCornerMat = new THREE.MeshStandardMaterial({ color: 0x5c3919, roughness: 0.88 });

    interface PlotSceneHandle {
      plotIndex: number;
      soilMesh: THREE.Mesh;
      selectionRing: THREE.Mesh;
      plaqueMat: THREE.MeshBasicMaterial;
      plantContainer: THREE.Group;
      swayPivot: THREE.Group | null;
      sparkleGroup: THREE.Group | null;
      visualSignature: string;
    }

    const plotHandles: PlotSceneHandle[] = [];
    const hitboxes: THREE.Mesh[] = [];

    for (let i = 0; i < FARM_PLOT_COUNT; i += 1) {
      const [px, pz] = getPlotWorldPosition(i);
      const bedGroup = new THREE.Group();
      bedGroup.position.set(px, 0, pz);

      // Raised timber bed frame (4 bevelled planks + 4 corner pegs)
      const plankFront = new THREE.Mesh(new THREE.BoxGeometry(2.38, 0.34, 0.14), bedWoodMat);
      plankFront.position.set(0, 0.17, 1.12);
      plankFront.castShadow = true;
      plankFront.receiveShadow = true;
      bedGroup.add(plankFront);

      const plankBack = plankFront.clone();
      plankBack.position.z = -1.12;
      bedGroup.add(plankBack);

      const plankLeft = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 2.38), bedWoodMat);
      plankLeft.position.set(-1.12, 0.17, 0);
      plankLeft.castShadow = true;
      plankLeft.receiveShadow = true;
      bedGroup.add(plankLeft);

      const plankRight = plankLeft.clone();
      plankRight.position.x = 1.12;
      bedGroup.add(plankRight);

      for (const cx of [-1.14, 1.14]) {
        for (const cz of [-1.14, 1.14]) {
          const peg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.42, 0.2), bedCornerMat);
          peg.position.set(cx, 0.21, cz);
          peg.castShadow = true;
          bedGroup.add(peg);
        }
      }

      // Rich tilled soil bed inside frame
      const soilMesh = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.26, 2.12), moistSoilMat);
      soilMesh.position.y = 0.15;
      soilMesh.receiveShadow = true;
      bedGroup.add(soilMesh);

      // Small wooden front plaque displaying Plot # and CEFR level
      const plaqueTex = createPlotPlaqueTexture(i + 1, null, '#7C5A3B');
      const plaqueMat = new THREE.MeshBasicMaterial({ map: plaqueTex });
      const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.34), plaqueMat);
      plaque.position.set(0, 0.2, 1.21);
      bedGroup.add(plaque);

      // Selection highlight ring around plot perimeter
      const selectionRing = new THREE.Mesh(
        new THREE.RingGeometry(1.42, 1.56, 32),
        new THREE.MeshBasicMaterial({
          color: 0xff8524,
          transparent: true,
          opacity: 0.9,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      selectionRing.rotation.x = -Math.PI / 2;
      selectionRing.position.y = 0.04;
      selectionRing.visible = i === selectedPlotIndexRef.current;
      bedGroup.add(selectionRing);

      // Plant anchor sitting flush on top of soil
      const plantContainer = new THREE.Group();
      plantContainer.position.y = 0.28;
      bedGroup.add(plantContainer);

      // Invisible simplified proxy hitbox for crisp raycasting (height covers tall sunflowers)
      const hitbox = new THREE.Mesh(
        new THREE.BoxGeometry(2.5, 3.1, 2.5),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitbox.position.set(0, 1.55, 0);
      hitbox.userData.plotIndex = i;
      bedGroup.add(hitbox);
      hitboxes.push(hitbox);

      scene.add(bedGroup);
      plotHandles.push({
        plotIndex: i,
        soilMesh,
        selectionRing,
        plaqueMat,
        plantContainer,
        swayPivot: null,
        sparkleGroup: null,
        visualSignature: '',
      });
    }

    const disposeObjectTree = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const mesh = child as THREE.Mesh;
          if (
            mesh.geometry !== sharedPlantAssets.petalGeo &&
            mesh.geometry !== sharedPlantAssets.leafGeo
          ) {
            mesh.geometry.dispose();
          }
          if (Array.isArray(mesh.material)) {
            mesh.material.forEach((m) => m.dispose());
          } else if (mesh.material) {
            mesh.material.dispose();
          }
        }
      });
    };

    const syncPlotVisuals = () => {
      const evals = evaluatedPlotsRef.current;
      const selIdx = selectedPlotIndexRef.current;

      for (let i = 0; i < plotHandles.length; i += 1) {
        const handle = plotHandles[i];
        const ev = evals[i];
        handle.selectionRing.visible = i === selIdx;

        if (!ev) continue;
        // Bucket growing progress into 5% increments so we don't rebuild geometry every second
        const growthBucket = ev.stage === 'growing' ? Math.floor(ev.growthProgress * 20) : 20;
        const sig = `${ev.stage}|${ev.plot?.levelId ?? 'none'}|${growthBucket}`;

        if (handle.visualSignature === sig) continue;
        handle.visualSignature = sig;

        // Update soil dryness
        handle.soilMesh.material = ev.stage === 'withered' ? drySoilMat : moistSoilMat;

        // Update front plaque
        const accent = ev.plot ? SUNFLOWER_SEED_BY_LEVEL[ev.plot.levelId].accentHex : '#7C5A3B';
        const oldMap = handle.plaqueMat.map;
        handle.plaqueMat.map = createPlotPlaqueTexture(
          i + 1,
          ev.plot ? ev.plot.levelId : null,
          accent
        );
        handle.plaqueMat.needsUpdate = true;
        oldMap?.dispose();

        // Replace plant mesh cleanly
        while (handle.plantContainer.children.length > 0) {
          const child = handle.plantContainer.children[0];
          handle.plantContainer.remove(child);
          disposeObjectTree(child);
        }

        const built = buildSunflowerPlantMesh(ev, sharedPlantAssets);
        handle.plantContainer.add(built.plantGroup);
        handle.swayPivot = built.swayPivot;
        handle.sparkleGroup = built.sparkleGroup;
      }
    };

    syncPlotsFnRef.current = syncPlotVisuals;
    syncPlotVisuals();

    // Pointer picking (distinguishes click vs orbit drag)
    let pointerDownX = 0;
    let pointerDownY = 0;
    let lastHoverRaycast = 0;

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      _pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      const moved = Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY);
      if (moved > 8) return; // User was orbiting camera
      updatePointerNdc(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(hitboxes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.plotIndex;
        if (typeof idx === 'number') {
          onSelectPlotRef.current(idx);
        }
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastHoverRaycast < 65) return;
      lastHoverRaycast = now;
      updatePointerNdc(e.clientX, e.clientY);
      _raycaster.setFromCamera(_pointer, camera);
      const hits = _raycaster.intersectObjects(hitboxes, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    // ResizeObserver for responsive container sizing
    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const nextW = Math.max(Math.floor(entry.contentRect.width), 300);
      const nextH = Math.max(Math.floor(entry.contentRect.height), 320);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    });
    resizeObserver.observe(container);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Continuous Animation Loop with Software-WebGL afterDraw pacing
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();

      // Smooth damped camera preset transitions
      if (cameraTransitionRef.current.active) {
        const target = CAMERA_PRESETS[cameraTransitionRef.current.preset];
        _targetCamPos.set(...target.pos);
        _targetLookAt.set(...target.target);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _targetCamPos.x, 5.2, delta);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _targetCamPos.y, 5.2, delta);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _targetCamPos.z, 5.2, delta);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetLookAt.x, 5.2, delta);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetLookAt.y, 5.2, delta);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetLookAt.z, 5.2, delta);
        if (
          camera.position.distanceToSquared(_targetCamPos) < 0.01 &&
          controls.target.distanceToSquared(_targetLookAt) < 0.01
        ) {
          cameraTransitionRef.current.active = false;
        }
      }

      controls.update();

      // Rotate windmill sails smoothly
      windmillRotor.rotation.z -= delta * 0.65;

      // Gentle pond water ripple
      const rippleCycle = (elapsed * 0.45) % 1;
      const rippleScale = 0.6 + rippleCycle * 2.2;
      pondRipple.scale.set(rippleScale, rippleScale, 1);
      (pondRipple.material as THREE.MeshBasicMaterial).opacity = (1 - rippleCycle) * 0.45;

      // Drift fluffy clouds lazily across the sky
      for (let i = 0; i < clouds.length; i += 1) {
        const c = clouds[i];
        c.position.x += delta * (0.35 + (i % 3) * 0.12);
        if (c.position.x > 55) c.position.x = -55;
      }

      // Flutter butterflies around the sunflower garden
      for (let i = 0; i < butterflies.length; i += 1) {
        const bf = butterflies[i];
        const t = elapsed * bf.speed + bf.phase;
        const bx = Math.cos(t) * bf.radius;
        const bz = Math.sin(t * 1.3) * (bf.radius * 0.72);
        const by = bf.baseY + Math.sin(elapsed * 2.4 + bf.phase) * 0.35;
        bf.group.position.set(bx, by, bz);
        bf.group.rotation.y = -t + Math.PI / 2;
        const flap = Math.sin(elapsed * 14 + bf.phase) * 0.75;
        bf.wingL.rotation.y = flap;
        bf.wingR.rotation.y = -flap;
      }

      // Gentle breeze sway for planted sunflowers & orbiting shimmer for harvestable 2x blooms
      for (let i = 0; i < plotHandles.length; i += 1) {
        const handle = plotHandles[i];
        if (handle.swayPivot) {
          handle.swayPivot.rotation.z = Math.sin(elapsed * 1.45 + i * 0.7) * 0.045;
          handle.swayPivot.rotation.x = Math.cos(elapsed * 1.1 + i * 0.5) * 0.025;
        }
        if (handle.sparkleGroup) {
          handle.sparkleGroup.rotation.y = elapsed * 1.2 + i;
          handle.sparkleGroup.position.y = 2.95 + Math.sin(elapsed * 2.5 + i) * 0.14;
        }
      }

      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      syncPlotsFnRef.current = null;
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();

      // Dispose all geometries, materials, and textures
      envTarget.dispose();
      skyTex.dispose();
      grassTex.dispose();
      moistSoilTex.dispose();
      drySoilTex.dispose();
      sharedPlantAssets.healthyDiscTex.dispose();
      sharedPlantAssets.witheredDiscTex.dispose();
      sharedPlantAssets.petalGeo.dispose();
      sharedPlantAssets.leafGeo.dispose();
      plotHandles.forEach((h) => {
        h.plaqueMat.map?.dispose();
        h.plaqueMat.dispose();
      });
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        }
      });
      renderer.dispose();
    };
  }, []);

  if (webglError) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center bg-slate-900 text-slate-300 p-6 text-center">
        <p className="text-sm font-bold text-white">Không thể khởi tạo khung cảnh 3D WebGL</p>
        <p className="text-xs text-slate-400 mt-1 max-w-md">
          Trình duyệt của bạn đang tạm tắt tăng tốc đồ họa 3D. Bạn vẫn có thể trồng, theo dõi thời gian và thu hoạch đầy đủ 12 ô hoa hướng dương ở bảng quản lý bên dưới.
        </p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className="w-full h-full select-none touch-none"
      aria-label="Khung cảnh 3D Nông trại vui vẻ với 12 ô hoa hướng dương"
    />
  );
}
