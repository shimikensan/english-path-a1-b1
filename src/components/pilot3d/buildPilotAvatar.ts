import * as THREE from 'three';
import type { EquippedPilotGear } from '../../data/pilotGearCatalog';
import { buildAnimalCompanion, isAnimalCompanion } from './buildAnimalCompanion';

export interface PilotRigHandles {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  scarfTail: THREE.Object3D | null;
  ponytail: THREE.Object3D | null;
  companionOrbit: THREE.Group | null;
  companionSpinner: THREE.Object3D | null;
  companionGroundGroup: THREE.Group | null;
  companionTail: THREE.Object3D | null;
  companionWingLeft: THREE.Object3D | null;
  companionWingRight: THREE.Object3D | null;
  companionHead: THREE.Object3D | null;
  wingLeft: THREE.Object3D | null;
  wingRight: THREE.Object3D | null;
  jetFlameLeft: THREE.Object3D | null;
  jetFlameRight: THREE.Object3D | null;
  dispose: () => void;
}

function makeRoundedWingShape(length: number, rootWidth: number, tipWidth: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  s.lineTo(length, -tipWidth * 0.35);
  s.quadraticCurveTo(length + 0.08, -tipWidth * 0.1, length, tipWidth * 0.55);
  s.lineTo(0, rootWidth);
  s.closePath();
  return s;
}

/**
 * Generates a high-resolution procedural Audition-style glossy anime eye CanvasTexture.
 * Left and right eyes mirror the upper lash wing and primary catchlight naturally.
 */
function createAuditionEyeTexture(
  isFemale: boolean,
  side: -1 | 1,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const cy = size * 0.52;
  const rx = size * (isFemale ? 0.34 : 0.32);
  const ry = size * (isFemale ? 0.31 : 0.26);

  // Subtle sclera oval clip
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Sclera base with soft top lid shadow
  const scleraGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  scleraGrad.addColorStop(0, '#CBD5E1');
  scleraGrad.addColorStop(0.22, '#F8FAFC');
  scleraGrad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Large glossy iris
  const irisCx = cx + side * -2;
  const irisCy = cy + (isFemale ? 3 : 4);
  const irisRx = rx * (isFemale ? 0.68 : 0.64);
  const irisRy = ry * (isFemale ? 0.8 : 0.8);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.clip();

  const irisGrad = ctx.createLinearGradient(irisCx, irisCy - irisRy, irisCx, irisCy + irisRy);
  if (isFemale) {
    irisGrad.addColorStop(0, '#1E1B4B');
    irisGrad.addColorStop(0.35, '#4F46E5');
    irisGrad.addColorStop(0.68, '#A855F7');
    irisGrad.addColorStop(1, '#F472B6');
  } else {
    irisGrad.addColorStop(0, '#0F172A');
    irisGrad.addColorStop(0.35, '#1D4ED8');
    irisGrad.addColorStop(0.72, '#0EA5E9');
    irisGrad.addColorStop(1, '#67E8F9');
  }
  ctx.fillStyle = irisGrad;
  ctx.fillRect(irisCx - irisRx - 4, irisCy - irisRy - 4, irisRx * 2 + 8, irisRy * 2 + 8);

  // Soft lower iris jewel shimmer
  const shimmerGrad = ctx.createRadialGradient(
    irisCx,
    irisCy + irisRy * 0.45,
    4,
    irisCx,
    irisCy + irisRy * 0.45,
    irisRx * 0.78
  );
  shimmerGrad.addColorStop(0, isFemale ? 'rgba(253, 224, 71, 0.72)' : 'rgba(125, 211, 252, 0.78)');
  shimmerGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = shimmerGrad;
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy + irisRy * 0.36, irisRx * 0.72, irisRy * 0.42, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep pupil
  ctx.fillStyle = '#090D1A';
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy + 2, irisRx * 0.42, irisRy * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  // Top dark lash shadow across iris
  const shadowGrad = ctx.createLinearGradient(0, irisCy - irisRy, 0, irisCy - irisRy * 0.15);
  shadowGrad.addColorStop(0, 'rgba(10, 14, 30, 0.78)');
  shadowGrad.addColorStop(1, 'rgba(10, 14, 30, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(irisCx - irisRx - 4, irisCy - irisRy - 4, irisRx * 2 + 8, irisRy);

  ctx.restore();

  // Crisp iris limbal ring
  ctx.strokeStyle = isFemale ? '#1E1B4B' : '#0F172A';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Signature Audition dual sparkle catchlights (placed cleanly to the left for anime gaze)
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(
    irisCx - irisRx * 0.34,
    irisCy - irisRy * 0.32,
    irisRx * 0.25,
    irisRy * 0.22,
    -0.25,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.beginPath();
  ctx.arc(irisCx + irisRx * 0.34, irisCy + irisRy * 0.34, irisRx * 0.11, 0, Math.PI * 2);
  ctx.fill();

  if (isFemale) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.beginPath();
    ctx.arc(irisCx - irisRx * 0.08, irisCy + irisRy * 0.44, irisRx * 0.075, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Bold sculpted upper eyelash arc + stylish outer wing
  ctx.strokeStyle = '#0F172A';
  ctx.lineCap = 'round';
  ctx.lineWidth = isFemale ? 14 : 11;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.03, ry * 0.98, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  if (isFemale) {
    // Cute winged eyelash flick + 2 dainty outer lashes
    ctx.lineWidth = 8;
    const outerX = cx + side * rx * 0.96;
    const outerY = cy - ry * 0.22;
    ctx.beginPath();
    ctx.moveTo(outerX - side * 8, outerY + 6);
    ctx.quadraticCurveTo(outerX + side * 12, outerY - 4, outerX + side * 22, outerY - 18);
    ctx.stroke();

    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(outerX - side * 4, outerY + 14);
    ctx.lineTo(outerX + side * 16, outerY + 4);
    ctx.stroke();
  }

  // Subtle lower lid hint
  ctx.strokeStyle = 'rgba(30, 41, 59, 0.36)';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, rx * 0.72, ry * 0.92, 0, Math.PI * 0.24, Math.PI * 0.76);
  ctx.stroke();

  // Delicate upper eyelid crease line
  ctx.strokeStyle = 'rgba(148, 88, 66, 0.58)';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.22, rx * 0.86, ry * 0.85, 0, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft airbrushed cheek blush radial alpha texture.
 */
function createCheekBlushTexture(isFemale: boolean): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const grad = ctx.createRadialGradient(cx, cy, 4, cx, cy, size * 0.46);
  grad.addColorStop(0, isFemale ? 'rgba(244, 114, 148, 0.58)' : 'rgba(240, 128, 118, 0.36)');
  grad.addColorStop(0.55, isFemale ? 'rgba(244, 114, 148, 0.22)' : 'rgba(240, 128, 118, 0.12)');
  grad.addColorStop(1, 'rgba(244, 114, 148, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle cute Audition anime blush hash marks on female cheeks
  if (isFemale) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const dx of [-14, 4]) {
      ctx.beginPath();
      ctx.moveTo(cx + dx - 5, cy + 8);
      ctx.lineTo(cx + dx + 5, cy - 8);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds a tapered curved hair strand using TubeGeometry with smooth tip tapering.
 */
function buildTaperedHairStrand(
  points: THREE.Vector3[],
  baseRadius: number,
  tipTaper: number,
  tubularSegments = 14,
  radialSegments = 8
): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const geo = new THREE.TubeGeometry(curve, tubularSegments, baseRadius, radialSegments, false);
  const pos = geo.attributes.position;
  const center = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let tIdx = 0; tIdx <= tubularSegments; tIdx++) {
    const u = tIdx / tubularSegments;
    curve.getPointAt(u, center);
    // Slight fullness near root/mid, smoothly pointed at tip
    const profile =
      u < 0.18
        ? THREE.MathUtils.lerp(0.84, 1.0, u / 0.18)
        : THREE.MathUtils.lerp(1.0, tipTaper, Math.pow((u - 0.18) / 0.82, 1.15));

    for (let rIdx = 0; rIdx <= radialSegments; rIdx++) {
      const idx = tIdx * (radialSegments + 1) + rIdx;
      if (idx >= pos.count) continue;
      vertex.fromBufferAttribute(pos, idx);
      vertex.sub(center).multiplyScalar(profile).add(center);
      pos.setXYZ(idx, vertex.x, vertex.y, vertex.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a procedural radial aviation turntable texture for the 3D hangar floor.
 */
export function createHangarPedestalTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, size * 0.5);
  bg.addColorStop(0, '#1B2D47');
  bg.addColorStop(0.65, '#111E33');
  bg.addColorStop(1, '#09111E');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(148, 163, 184, 0.24)';
  ctx.lineWidth = 2;
  for (const r of [90, 155, 212]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (let deg = 0; deg < 360; deg += 10) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const rIn = isMajor ? 186 : 198;
    const rOut = 212;
    ctx.strokeStyle = isMajor ? 'rgba(255, 133, 36, 0.75)' : 'rgba(148, 163, 184, 0.32)';
    ctx.lineWidth = isMajor ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rIn, cy + Math.sin(rad) * rIn);
    ctx.lineTo(cx + Math.cos(rad) * rOut, cy + Math.sin(rad) * rOut);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 175, cy);
  ctx.lineTo(cx + 175, cy);
  ctx.moveTo(cx, cy - 175);
  ctx.lineTo(cx, cy + 175);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 107, 0, 0.85)';
  ctx.lineWidth = 5;
  ctx.setLineDash([18, 12]);
  ctx.beginPath();
  ctx.arc(cx, cy, 232, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a soft radial alpha shadow texture to ground the pilot firmly on the pedestal.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const grad = ctx.createRadialGradient(cx, cx, 10, cx, cx, cx);
  grad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
  grad.addColorStop(0.55, 'rgba(2, 6, 23, 0.28)');
  grad.addColorStop(1, 'rgba(2, 6, 23, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Builds the Audition-inspired stylized 3D Male & Female Pilot Avatar with all interchangeable gear slots.
 * Bottom-center pivot sits cleanly at y = 0.
 */
export function buildPilotAvatar(equipped: EquippedPilotGear, isSoftwareGl: boolean): PilotRigHandles {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    textures.push(t);
    return t;
  };

  const makeMesh = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    castShadow = true,
    receiveShadow = true
  ) => {
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = !isSoftwareGl && castShadow;
    mesh.receiveShadow = !isSoftwareGl && receiveShadow;
    return mesh;
  };

  const isFemale = equipped.gender === 'female';
  const maxAniso = isSoftwareGl ? 1 : 4;

  // --- Audition Porcelain Anime Skin & Hair Materials ---
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isFemale ? 0xffe0cc : 0xfad2b8,
      roughness: 0.52,
      metalness: 0.02,
    })
  );
  const lipMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isFemale ? 0xf46082 : 0xd4766d,
      roughness: isFemale ? 0.24 : 0.48,
      metalness: 0.02,
      clearcoat: isFemale ? 0.65 : 0.1,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isFemale ? 0x43231d : 0x241916,
      roughness: isFemale ? 0.34 : 0.44,
      metalness: 0.06,
      clearcoat: isFemale ? 0.36 : 0.22,
      clearcoatRoughness: 0.38,
    })
  );
  const hairAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isFemale ? 0x6b382f : 0x4d342a,
      roughness: 0.38,
      metalness: 0.06,
      clearcoat: 0.28,
    })
  );
  const hairRibbonMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isFemale ? 0xf43f5e : 0xff6b00,
      roughness: 0.3,
      metalness: 0.12,
      clearcoat: 0.45,
    })
  );
  const eyeWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.0 })
  );
  const eyeDarkMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.1 })
  );
  const goldMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: 0xf5c451,
      metalness: 0.9,
      roughness: 0.18,
      clearcoat: 0.5,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.18 })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.72, roughness: 0.32 })
  );
  const sneakerWhiteMat = trackMat(
    new THREE.MeshPhysicalMaterial({ color: 0xf8fafc, roughness: 0.36, metalness: 0.04, clearcoat: 0.25 })
  );
  const bootLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isFemale ? 0x261a1b : 0x1e293b,
      roughness: 0.42,
      metalness: 0.08,
    })
  );
  const bootSoleMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.05 })
  );
  const innerTeeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isFemale ? 0xfff5f7 : 0xf8fafc,
      roughness: 0.72,
      metalness: 0.02,
    })
  );

  // --- Suit Palette Selection (Audition Trendy Street/Idol Cuts) ---
  let jacketColor = isFemale ? 0x8d4930 : 0x6f3e24;
  let jacketRoughness = 0.44;
  let jacketMetalness = 0.08;
  let jacketClearcoat = 0.14;
  let pantsColor = isFemale ? 0x1e293b : 0x24344d;
  let skirtColor = isFemale ? 0x283548 : 0x24344d;
  let gloveColor = isFemale ? 0x1e293b : 0x1e293b;
  let collarColor = 0xf5e8d5;
  let shoeAccentColor = isFemale ? 0xf43f5e : 0xff6b00;

  if (equipped.suit === 'suit_navy_captain') {
    jacketColor = 0x172b52;
    jacketRoughness = 0.58;
    jacketMetalness = 0.08;
    jacketClearcoat = 0.06;
    pantsColor = 0x101d38;
    skirtColor = 0x16294f;
    gloveColor = 0xf8fafc;
    collarColor = 0xf8fafc;
    shoeAccentColor = 0xf5c451;
  } else if (equipped.suit === 'suit_orange_test') {
    jacketColor = 0xea580c;
    jacketRoughness = 0.42;
    jacketMetalness = 0.14;
    jacketClearcoat = 0.28;
    pantsColor = 0xc2410c;
    skirtColor = 0x1e293b;
    gloveColor = 0x0f172a;
    collarColor = 0x1e293b;
    shoeAccentColor = 0xfb923c;
  } else if (equipped.suit === 'suit_platinum_ace') {
    jacketColor = 0xe2e8f0;
    jacketRoughness = 0.2;
    jacketMetalness = 0.42;
    jacketClearcoat = 0.88;
    pantsColor = 0x334155;
    skirtColor = 0x1e293b;
    gloveColor = 0x0f172a;
    collarColor = 0x38bdf8;
    shoeAccentColor = 0x38bdf8;
  }

  const jacketMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: jacketColor,
      roughness: jacketRoughness,
      metalness: jacketMetalness,
      clearcoat: jacketClearcoat,
      clearcoatRoughness: 0.22,
    })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.74, metalness: 0.05 })
  );
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: skirtColor, roughness: 0.66, metalness: 0.05 })
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: gloveColor, roughness: 0.48, metalness: 0.1 })
  );
  const collarMat = trackMat(
    new THREE.MeshStandardMaterial({ color: collarColor, roughness: 0.76, metalness: 0.04 })
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: shoeAccentColor,
      roughness: 0.3,
      metalness: 0.18,
      clearcoat: 0.45,
    })
  );

  // ==================== 1. AUDITION LEGS & CHUNKY PLATFORM SNEAKERS / IDOL BOOTS ====================
  const HIP_PIVOT_Y = 0.96;
  const legOffsetX = isFemale ? 0.145 : 0.172;
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();

  // Tapered Lathe legs (slim stylized idol calves & thighs)
  const legCurvePoints = isFemale
    ? [
        new THREE.Vector2(0.056, 0.0), // ankle
        new THREE.Vector2(0.068, 0.18), // calf fullness
        new THREE.Vector2(0.062, 0.34), // knee
        new THREE.Vector2(0.088, 0.56), // upper thigh
        new THREE.Vector2(0.094, 0.66), // hip socket
      ]
    : [
        new THREE.Vector2(0.072, 0.0), // jogger cuff
        new THREE.Vector2(0.095, 0.16), // relaxed baggy calf
        new THREE.Vector2(0.088, 0.34), // knee
        new THREE.Vector2(0.105, 0.56), // thigh
        new THREE.Vector2(0.11, 0.66), // hip
      ];
  const sculptedLegGeo = trackGeo(new THREE.LatheGeometry(legCurvePoints, 20));

  // Female uses bare/tights thigh + stylish mid-calf idol boots for bomber/captain, or fitted cyber leggings for test/ace
  const femaleUsesSkirt = isFemale;
  const femaleBootShaftPoints = [
    new THREE.Vector2(0.074, 0.0),
    new THREE.Vector2(0.078, 0.14),
    new THREE.Vector2(0.088, 0.3),
    new THREE.Vector2(0.082, 0.32),
  ];
  const femaleBootShaftGeo = trackGeo(new THREE.LatheGeometry(femaleBootShaftPoints, 18));

  for (const side of [-1, 1]) {
    const legGroup = side === -1 ? leftLeg : rightLeg;
    legGroup.position.set(side * legOffsetX, HIP_PIVOT_Y, 0);

    // Chunky Audition Platform Outsole (bottom flush at world y = 0)
    const tread = makeMesh(
      trackGeo(new THREE.BoxGeometry(isFemale ? 0.185 : 0.215, 0.032, isFemale ? 0.34 : 0.37)),
      bootSoleMat
    );
    tread.position.set(0, 0.016 - HIP_PIVOT_Y, 0.045);
    legGroup.add(tread);

    // Thick white sculpted Audition sneaker midsole
    const midsole = makeMesh(
      trackGeo(new THREE.BoxGeometry(isFemale ? 0.18 : 0.21, 0.058, isFemale ? 0.33 : 0.36)),
      sneakerWhiteMat
    );
    midsole.position.set(0, 0.06 - HIP_PIVOT_Y, 0.045);
    legGroup.add(midsole);

    // Colored heel bumper stripe
    const heelAccent = makeMesh(
      trackGeo(new THREE.BoxGeometry(isFemale ? 0.186 : 0.216, 0.032, 0.095)),
      shoeAccentMat
    );
    heelAccent.position.set(0, 0.062 - HIP_PIVOT_Y, -0.075);
    legGroup.add(heelAccent);

    // Rounded shoe toe box
    const toeCap = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.092 : 0.106, 16, 12)),
      isFemale ? bootLeatherMat : sneakerWhiteMat
    );
    toeCap.scale.set(0.96, 0.65, 1.32);
    toeCap.position.set(0, 0.112 - HIP_PIVOT_Y, 0.105);
    legGroup.add(toeCap);

    if (isFemale) {
      // Chic Audition idol mid-calf boots with top fold & golden buckle
      const bootBody = makeMesh(femaleBootShaftGeo, bootLeatherMat);
      bootBody.position.set(0, 0.09 - HIP_PIVOT_Y, 0);
      legGroup.add(bootBody);

      const bootCuff = makeMesh(
        trackGeo(new THREE.TorusGeometry(0.084, 0.02, 10, 20)),
        shoeAccentMat
      );
      bootCuff.rotation.x = Math.PI / 2;
      bootCuff.position.set(0, 0.405 - HIP_PIVOT_Y, 0);
      legGroup.add(bootCuff);

      const strap = makeMesh(trackGeo(new THREE.BoxGeometry(0.11, 0.032, 0.04)), goldMat);
      strap.position.set(0, 0.25 - HIP_PIVOT_Y, 0.076);
      legGroup.add(strap);

      // Sleek stylized legs (warm skin tone on classic/captain outfits, fitted dark flight leggings on test/platinum)
      const legMat =
        equipped.suit === 'suit_orange_test' || equipped.suit === 'suit_platinum_ace'
          ? pantsMat
          : skinMat;
      const leg = makeMesh(sculptedLegGeo, legMat);
      leg.position.set(0, 0.34 - HIP_PIVOT_Y, 0);
      legGroup.add(leg);

      // Subtle knee-sock trim when bare legs
      if (legMat === skinMat) {
        const sockRing = makeMesh(
          trackGeo(new THREE.TorusGeometry(0.078, 0.014, 8, 18)),
          sneakerWhiteMat
        );
        sockRing.rotation.x = Math.PI / 2;
        sockRing.position.set(0, 0.43 - HIP_PIVOT_Y, 0);
        legGroup.add(sockRing);
      }
    } else {
      // Audition Boy Chunky High-Top Sneaker Upper + Tongue + Cross Laces
      const shoeUpper = makeMesh(
        trackGeo(new THREE.CylinderGeometry(0.095, 0.105, 0.2, 16)),
        bootLeatherMat
      );
      shoeUpper.position.set(0, 0.18 - HIP_PIVOT_Y, 0.01);
      legGroup.add(shoeUpper);

      const collarPad = makeMesh(
        trackGeo(new THREE.TorusGeometry(0.094, 0.024, 10, 18)),
        shoeAccentMat
      );
      collarPad.rotation.x = Math.PI / 2;
      collarPad.position.set(0, 0.275 - HIP_PIVOT_Y, 0.005);
      legGroup.add(collarPad);

      // Laces accent on front tongue
      for (let l = 0; l < 3; l++) {
        const lace = makeMesh(
          trackGeo(new THREE.BoxGeometry(0.082, 0.015, 0.028)),
          sneakerWhiteMat
        );
        lace.position.set(0, 0.165 + l * 0.036 - HIP_PIVOT_Y, 0.102 - l * 0.008);
        legGroup.add(lace);
      }

      // Trendy tapered Audition street cargo/flight pants
      const leg = makeMesh(sculptedLegGeo, pantsMat);
      leg.position.set(0, 0.3 - HIP_PIVOT_Y, 0);
      legGroup.add(leg);

      // Side cargo pocket detail on outer thigh
      const pocket = makeMesh(trackGeo(new THREE.BoxGeometry(0.045, 0.14, 0.11)), pantsMat);
      pocket.position.set(side * 0.098, 0.64 - HIP_PIVOT_Y, 0.01);
      legGroup.add(pocket);

      const pocketTrim = makeMesh(trackGeo(new THREE.BoxGeometry(0.048, 0.022, 0.112)), shoeAccentMat);
      pocketTrim.position.set(side * 0.099, 0.69 - HIP_PIVOT_Y, 0.01);
      legGroup.add(pocketTrim);
    }

    bodyGroup.add(legGroup);
  }

  // ==================== 2. AUDITION TORSO, WAIST & IDOL SILHOUETTE ====================
  if (isFemale) {
    // Safety shorts / pelvis underneath pleated skirt for clean 360° orbit
    const innerShorts = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.205, 0.23, 0.18, 22)),
      darkMetalMat
    );
    innerShorts.scale.set(1.04, 1, 0.85);
    innerShorts.position.set(0, 0.94, 0);
    bodyGroup.add(innerShorts);

    // Flared pleated Audition mini-skirt (Lathe base + pleated vertical ribs)
    if (femaleUsesSkirt) {
      const skirtPoints = [
        new THREE.Vector2(0.325, 0.0),
        new THREE.Vector2(0.285, 0.09),
        new THREE.Vector2(0.23, 0.2),
        new THREE.Vector2(0.2, 0.25),
      ];
      const skirt = makeMesh(trackGeo(new THREE.LatheGeometry(skirtPoints, 28)), skirtMat);
      skirt.scale.set(1.04, 1, 0.88);
      skirt.position.set(0, 0.81, 0);
      bodyGroup.add(skirt);

      // Subtle crisp hem stripe
      const hemBand = makeMesh(trackGeo(new THREE.TorusGeometry(0.32, 0.011, 8, 30)), shoeAccentMat);
      hemBand.rotation.x = Math.PI / 2;
      hemBand.scale.set(1.04, 0.88, 1);
      hemBand.position.set(0, 0.822, 0);
      bodyGroup.add(hemBand);

      // Pleat folds around the skirt
      const pleatGeo = trackGeo(new THREE.BoxGeometry(0.024, 0.21, 0.032));
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const pleat = makeMesh(pleatGeo, skirtMat);
        pleat.position.set(Math.sin(a) * 0.275, 0.915, Math.cos(a) * 0.236);
        pleat.rotation.y = a;
        pleat.rotation.x = -0.34;
        bodyGroup.add(pleat);
      }
    }

    // Slim Idol Waist Belt + Star/Heart Buckle
    const belt = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.205, 0.215, 0.068, 24)),
      bootLeatherMat
    );
    belt.scale.set(1.02, 1, 0.82);
    belt.position.set(0, 1.07, 0);
    bodyGroup.add(belt);

    const beltBuckle = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.055, 0)), goldMat);
    beltBuckle.scale.set(1.25, 0.95, 0.45);
    beltBuckle.position.set(0, 1.075, 0.19);
    bodyGroup.add(beltBuckle);

    // Slim Sculpted Female Idol Jacket Torso (tapered waist -> softly contoured chest -> neat shoulders)
    const torsoPoints = [
      new THREE.Vector2(0.195, 0.0),
      new THREE.Vector2(0.188, 0.14),
      new THREE.Vector2(0.258, 0.36),
      new THREE.Vector2(0.275, 0.5),
      new THREE.Vector2(0.252, 0.62),
      new THREE.Vector2(0.165, 0.66),
    ];
    const torso = makeMesh(trackGeo(new THREE.LatheGeometry(torsoPoints, 28)), jacketMat);
    torso.scale.set(1.04, 1, 0.78);
    torso.position.set(0, 1.09, 0);
    bodyGroup.add(torso);

    // Crisp inner layered idol top peeking at center V-front
    const innerFront = makeMesh(
      trackGeo(new THREE.BoxGeometry(0.135, 0.46, 0.05)),
      innerTeeMat
    );
    innerFront.position.set(0, 1.44, 0.188);
    bodyGroup.add(innerFront);
  } else {
    // Male: Audition Street-Idol Pelvis + Stylish Belt + Chain Accent
    const pelvis = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.255, 0.245, 0.2, 22)),
      pantsMat
    );
    pelvis.scale.set(1.04, 1, 0.82);
    pelvis.position.set(0, 0.96, 0);
    bodyGroup.add(pelvis);

    const belt = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.268, 0.262, 0.075, 24)),
      bootLeatherMat
    );
    belt.scale.set(1.04, 1, 0.82);
    belt.position.set(0, 1.06, 0);
    bodyGroup.add(belt);

    const beltBuckle = makeMesh(trackGeo(new THREE.BoxGeometry(0.115, 0.082, 0.048)), chromeMat);
    beltBuckle.position.set(0, 1.06, 0.228);
    bodyGroup.add(beltBuckle);

    // Signature Audition Male hip chain accent on right side
    const chainCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.22, 1.05, 0.15),
      new THREE.Vector3(0.27, 0.93, 0.04),
      new THREE.Vector3(0.22, 1.03, -0.13),
    ]);
    const hipChain = makeMesh(trackGeo(new THREE.TubeGeometry(chainCurve, 12, 0.011, 6, false)), chromeMat);
    bodyGroup.add(hipChain);

    // Athletic V-Taper Audition Street Jacket Torso
    const maleTorsoPoints = [
      new THREE.Vector2(0.248, 0.0),
      new THREE.Vector2(0.255, 0.16),
      new THREE.Vector2(0.305, 0.42),
      new THREE.Vector2(0.325, 0.58),
      new THREE.Vector2(0.29, 0.67),
      new THREE.Vector2(0.185, 0.7),
    ];
    const torso = makeMesh(trackGeo(new THREE.LatheGeometry(maleTorsoPoints, 26)), jacketMat);
    torso.scale.set(1.06, 1, 0.78);
    torso.position.set(0, 1.07, 0);
    bodyGroup.add(torso);

    // Layered inner streetwear tee visible down center jacket placket
    const innerTee = makeMesh(trackGeo(new THREE.BoxGeometry(0.15, 0.52, 0.05)), innerTeeMat);
    innerTee.position.set(0, 1.43, 0.228);
    bodyGroup.add(innerTee);

    // Graphic chest accent bar on tee
    const teeStripe = makeMesh(trackGeo(new THREE.BoxGeometry(0.11, 0.032, 0.055)), shoeAccentMat);
    teeStripe.position.set(0, 1.47, 0.23);
    bodyGroup.add(teeStripe);
  }

  const chestFrontZ = isFemale ? 0.225 : 0.258;

  // Suit-specific hero chest accents cleanly fitted to Audition proportions
  if (equipped.suit === 'suit_bomber') {
    const shearling = makeMesh(
      trackGeo(new THREE.TorusGeometry(isFemale ? 0.175 : 0.2, 0.056, 12, 24)),
      collarMat
    );
    shearling.rotation.x = Math.PI / 2;
    shearling.position.set(0, 1.73, 0.01);
    bodyGroup.add(shearling);

    // Open jacket lapels framing inner tee
    for (const side of [-1, 1]) {
      const lapel = makeMesh(trackGeo(new THREE.BoxGeometry(0.032, 0.56, 0.035)), chromeMat);
      lapel.position.set(side * (isFemale ? 0.072 : 0.082), 1.42, chestFrontZ);
      bodyGroup.add(lapel);
    }
  } else if (equipped.suit === 'suit_navy_captain') {
    if (isFemale) {
      const cravatMat = trackMat(
        new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.42, metalness: 0.08 })
      );
      const knot = makeMesh(trackGeo(new THREE.SphereGeometry(0.036, 12, 10)), cravatMat);
      knot.position.set(0, 1.65, chestFrontZ + 0.01);
      bodyGroup.add(knot);

      for (const side of [-1, 1]) {
        const wingRibbon = makeMesh(trackGeo(new THREE.BoxGeometry(0.068, 0.036, 0.022)), cravatMat);
        wingRibbon.position.set(side * 0.044, 1.62, chestFrontZ + 0.01);
        wingRibbon.rotation.z = side * 0.42;
        bodyGroup.add(wingRibbon);
      }
      const clasp = makeMesh(trackGeo(new THREE.SphereGeometry(0.016, 10, 8)), goldMat);
      clasp.position.set(0, 1.65, chestFrontZ + 0.034);
      bodyGroup.add(clasp);
    } else {
      const tie = makeMesh(trackGeo(new THREE.BoxGeometry(0.055, 0.34, 0.036)), darkMetalMat);
      tie.position.set(0, 1.52, chestFrontZ + 0.008);
      bodyGroup.add(tie);
    }

    const epX = isFemale ? 0.235 : 0.285;
    for (const side of [-1, 1]) {
      const ep = makeMesh(trackGeo(new THREE.BoxGeometry(0.135, 0.035, 0.095)), darkMetalMat);
      ep.position.set(side * epX, 1.74, 0);
      ep.rotation.z = -side * 0.16;
      bodyGroup.add(ep);

      const stripe = makeMesh(trackGeo(new THREE.BoxGeometry(0.125, 0.022, 0.105)), goldMat);
      stripe.position.set(side * epX, 1.76, 0);
      stripe.rotation.z = -side * 0.16;
      bodyGroup.add(stripe);
    }
  } else if (equipped.suit === 'suit_orange_test') {
    for (const side of [-1, 1]) {
      const strap = makeMesh(
        trackGeo(new THREE.BoxGeometry(0.062, 0.62, isFemale ? 0.42 : 0.48)),
        darkMetalMat
      );
      strap.position.set(side * (isFemale ? 0.135 : 0.16), 1.43, 0.005);
      bodyGroup.add(strap);
    }
    const chestReg = makeMesh(trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.052, 16)), chromeMat);
    chestReg.rotation.x = Math.PI / 2;
    chestReg.position.set(0, 1.49, chestFrontZ + 0.008);
    bodyGroup.add(chestReg);
  } else if (equipped.suit === 'suit_platinum_ace') {
    const armor = makeMesh(
      trackGeo(new THREE.BoxGeometry(isFemale ? 0.34 : 0.42, 0.34, 0.09)),
      jacketMat
    );
    armor.position.set(0, 1.51, chestFrontZ - 0.036);
    bodyGroup.add(armor);

    const coreMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 1.7,
        roughness: 0.15,
      })
    );
    const core = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.068, 0)), coreMat, false, false);
    core.position.set(0, 1.51, chestFrontZ + 0.022);
    bodyGroup.add(core);
  }

  // Golden Pilot Wing Badge pinned cleanly on left lapel
  const wingBadge = makeMesh(trackGeo(new THREE.BoxGeometry(0.125, 0.036, 0.022)), goldMat);
  wingBadge.position.set(isFemale ? 0.145 : 0.175, 1.56, chestFrontZ + 0.006);
  bodyGroup.add(wingBadge);
  const badgeStar = makeMesh(trackGeo(new THREE.CylinderGeometry(0.025, 0.025, 0.026, 6)), goldMat);
  badgeStar.rotation.x = Math.PI / 2;
  badgeStar.position.set(isFemale ? 0.145 : 0.175, 1.56, chestFrontZ + 0.012);
  bodyGroup.add(badgeStar);

  // ==================== 3. ARTICULATED ARMS & SCULPTED AUDITION HANDS ====================
  const buildArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (isFemale ? 0.305 : 0.36), 1.66, 0);

    const shoulder = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.078 : 0.095, 16, 14)),
      jacketMat
    );
    pivot.add(shoulder);

    const upperArm = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.062 : 0.076, isFemale ? 0.055 : 0.068, 0.31, 14)),
      jacketMat
    );
    upperArm.position.set(side * 0.024, -0.17, 0);
    upperArm.rotation.z = side * 0.11;
    pivot.add(upperArm);

    const cuff = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.06 : 0.074, isFemale ? 0.06 : 0.074, 0.06, 14)),
      collarMat
    );
    cuff.position.set(side * 0.044, -0.34, 0.015);
    pivot.add(cuff);

    const forearm = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.054 : 0.066, isFemale ? 0.046 : 0.056, 0.24, 14)),
      jacketMat
    );
    forearm.position.set(side * 0.048, -0.46, 0.046);
    forearm.rotation.x = -0.22;
    pivot.add(forearm);

    // Stylish Audition wristband / fingerless glove cuff
    const wristBand = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.048 : 0.056, isFemale ? 0.048 : 0.056, 0.045, 14)),
      shoeAccentMat
    );
    wristBand.position.set(side * 0.05, -0.56, 0.072);
    wristBand.rotation.x = -0.22;
    pivot.add(wristBand);

    // Sculpted Audition Hand (palm + angled thumb + curled fingers)
    const handGroup = new THREE.Group();
    handGroup.position.set(side * 0.052, -0.615, 0.088);

    const handMat =
      equipped.suit === 'suit_platinum_ace' || equipped.suit === 'suit_orange_test'
        ? gloveMat
        : skinMat;

    const palm = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.052 : 0.062, 12, 10)),
      handMat
    );
    palm.scale.set(0.88, 1.15, 0.68);
    handGroup.add(palm);

    const fingers = makeMesh(
      trackGeo(new THREE.CapsuleGeometry(isFemale ? 0.026 : 0.032, isFemale ? 0.042 : 0.05, 6, 10)),
      handMat
    );
    fingers.scale.set(1.15, 1, 0.65);
    fingers.position.set(0, -0.055, 0.012);
    fingers.rotation.x = 0.28;
    handGroup.add(fingers);

    const thumb = makeMesh(
      trackGeo(new THREE.CapsuleGeometry(isFemale ? 0.016 : 0.02, 0.032, 6, 8)),
      handMat
    );
    thumb.position.set(-side * (isFemale ? 0.038 : 0.046), -0.012, 0.026);
    thumb.rotation.z = side * 0.55;
    handGroup.add(thumb);

    pivot.add(handGroup);
    return pivot;
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);
  bodyGroup.add(leftArm, rightArm);

  // ==================== 4. SCARF OR AERO-CAPE ====================
  let scarfTail: THREE.Object3D | null = null;
  const scarfColors: Record<string, { main: number; trim: number; isCape?: boolean }> = {
    scarf_white: { main: 0xf8fafc, trim: 0xcbd5e1 },
    scarf_crimson: { main: 0xdc2626, trim: 0xfb923c },
    scarf_gold: { main: 0xeab308, trim: 0xfef08a },
    scarf_aero_cape: { main: 0x1d4ed8, trim: 0x38bdf8, isCape: true },
  };
  const scarfSpec = scarfColors[equipped.scarf] || scarfColors.scarf_white;
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: scarfSpec.main,
      roughness: equipped.scarf === 'scarf_gold' ? 0.35 : 0.78,
      metalness: equipped.scarf === 'scarf_gold' ? 0.65 : 0.06,
      side: THREE.DoubleSide,
    })
  );

  const neckWrap = makeMesh(
    trackGeo(new THREE.TorusGeometry(isFemale ? 0.165 : 0.185, 0.048, 12, 24)),
    scarfMat
  );
  neckWrap.rotation.x = Math.PI / 2;
  neckWrap.position.set(0, 1.76, 0.01);
  bodyGroup.add(neckWrap);

  if (scarfSpec.isCape) {
    const capePivot = new THREE.Group();
    capePivot.position.set(0, 1.73, -0.2);

    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.29, 0);
    capeShape.lineTo(0.29, 0);
    capeShape.quadraticCurveTo(0.43, -0.56, 0.48, -1.12);
    capeShape.lineTo(-0.48, -1.12);
    capeShape.quadraticCurveTo(-0.43, -0.56, -0.29, 0);
    const capeGeo = trackGeo(
      new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.028,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
      })
    );
    const capeMesh = makeMesh(capeGeo, scarfMat);
    capeMesh.rotation.x = 0.16;
    capePivot.add(capeMesh);

    const trimGlowMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: scarfSpec.trim,
        emissive: scarfSpec.trim,
        emissiveIntensity: 1.2,
        roughness: 0.2,
      })
    );
    for (const side of [-1, 1]) {
      const strip = makeMesh(trackGeo(new THREE.BoxGeometry(0.032, 1.08, 0.04)), trimGlowMat, false, false);
      strip.position.set(side * 0.37, -0.54, -0.065);
      strip.rotation.z = side * 0.16;
      strip.rotation.x = 0.16;
      capePivot.add(strip);
    }
    bodyGroup.add(capePivot);
    scarfTail = capePivot;
  } else {
    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.18, 1.75, -0.07);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.16, -0.08, -0.15),
      new THREE.Vector3(-0.31, -0.19, -0.32),
      new THREE.Vector3(-0.46, -0.13, -0.49),
    ]);
    const ribbonGeo = trackGeo(new THREE.TubeGeometry(curve, 16, 0.048, 8, false));
    ribbonGeo.scale(1, 0.42, 1.15);
    const ribbon = makeMesh(ribbonGeo, scarfMat);
    tailPivot.add(ribbon);

    bodyGroup.add(tailPivot);
    scarfTail = tailPivot;
  }

  // ==================== 5. SLENDER NECK & AUDITION STYLIZED ANIME HEAD ====================
  const neck = makeMesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.074 : 0.09, isFemale ? 0.084 : 0.102, 0.17, 16)),
    skinMat
  );
  neck.position.set(0, 1.79, 0);
  bodyGroup.add(neck);

  // Larger expressive Audition anime head centered harmoniously at y = 2.09
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.09, 0);
  bodyGroup.add(headGroup);

  // Sculpted Anime Lathe Head: soft tapered chin at bottom, fuller cheeks, smooth round cranium
  const headProfile = isFemale
    ? [
        new THREE.Vector2(0.0, -0.315),
        new THREE.Vector2(0.115, -0.3),
        new THREE.Vector2(0.245, -0.22),
        new THREE.Vector2(0.328, -0.08),
        new THREE.Vector2(0.352, 0.06),
        new THREE.Vector2(0.335, 0.21),
        new THREE.Vector2(0.22, 0.325),
        new THREE.Vector2(0.0, 0.36),
      ]
    : [
        new THREE.Vector2(0.0, -0.32),
        new THREE.Vector2(0.125, -0.305),
        new THREE.Vector2(0.26, -0.215),
        new THREE.Vector2(0.336, -0.075),
        new THREE.Vector2(0.358, 0.065),
        new THREE.Vector2(0.34, 0.215),
        new THREE.Vector2(0.225, 0.33),
        new THREE.Vector2(0.0, 0.365),
      ];
  const headGeo = trackGeo(new THREE.LatheGeometry(headProfile, 32));
  const headMesh = makeMesh(headGeo, skinMat);
  headMesh.scale.set(isFemale ? 0.99 : 1.01, 1.0, isFemale ? 0.93 : 0.95);
  headGroup.add(headMesh);

  // Cute Anime Ears + Audition Idol Earrings (star drops for Female, metallic stud for Male)
  const earGeo = trackGeo(new THREE.SphereGeometry(isFemale ? 0.062 : 0.068, 12, 10));
  for (const side of [-1, 1]) {
    const ear = makeMesh(earGeo, skinMat);
    ear.scale.set(0.48, 1.05, 0.72);
    ear.position.set(side * (isFemale ? 0.338 : 0.35), -0.04, -0.015);
    headGroup.add(ear);

    if (isFemale) {
      const earringRing = makeMesh(trackGeo(new THREE.TorusGeometry(0.018, 0.005, 6, 12)), goldMat);
      earringRing.position.set(side * 0.344, -0.105, 0.005);
      headGroup.add(earringRing);

      const earringGem = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.022, 0)), hairRibbonMat);
      earringGem.position.set(side * 0.346, -0.132, 0.008);
      headGroup.add(earringGem);
    } else if (side === -1) {
      // Cool left-ear metallic idol stud on Male Pilot
      const stud = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.018, 0)), chromeMat);
      stud.position.set(-0.358, -0.088, 0.012);
      headGroup.add(stud);
    }
  }

  // Delicate Anime Nose
  const nose = makeMesh(trackGeo(new THREE.SphereGeometry(isFemale ? 0.022 : 0.026, 10, 8)), skinMat);
  nose.scale.set(0.88, 1.05, 1.05);
  nose.position.set(0, -0.072, isFemale ? 0.314 : 0.326);
  headGroup.add(nose);

  // ==================== AUDITION PROCEDURAL ANIME EYES & BLUSH ====================
  const eyePatchGeoL = trackGeo(new THREE.SphereGeometry(isFemale ? 0.124 : 0.114, 18, 16, 0, Math.PI, 0, Math.PI));
  const eyePatchGeoR = trackGeo(new THREE.SphereGeometry(isFemale ? 0.124 : 0.114, 18, 16, 0, Math.PI, 0, Math.PI));

  const blushTex = trackTex(createCheekBlushTexture(isFemale));
  const blushDecalMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: blushTex,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    })
  );
  const blushPlaneGeo = trackGeo(new THREE.PlaneGeometry(isFemale ? 0.125 : 0.11, isFemale ? 0.09 : 0.075));

  for (const side of [-1, 1] as const) {
    const eyeTex = trackTex(createAuditionEyeTexture(isFemale, side, maxAniso));
    const eyeMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map: eyeTex,
        transparent: true,
        alphaTest: 0.08,
        roughness: 0.08,
        metalness: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );

    const eyePatch = makeMesh(side === -1 ? eyePatchGeoL : eyePatchGeoR, eyeMat, false, false);
    // SphereGeometry(phiStart=0, phiLength=PI) already centers UV u=0.5 on +Z; tilt slightly outward with cheek curve
    eyePatch.rotation.y = side * 0.24;
    eyePatch.position.set(side * (isFemale ? 0.128 : 0.132), 0.015, isFemale ? 0.238 : 0.25);
    eyePatch.scale.set(isFemale ? 0.9 : 0.92, isFemale ? 0.98 : 0.88, 0.56);
    headGroup.add(eyePatch);

    // Curved Expressive Anime Eyebrow
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.072, isFemale ? 0.146 : 0.134, 0.312),
      new THREE.Vector3(side * 0.135, isFemale ? 0.163 : 0.148, 0.3),
      new THREE.Vector3(side * 0.195, isFemale ? 0.142 : 0.134, 0.268),
    ]);
    const browMesh = makeMesh(
      trackGeo(new THREE.TubeGeometry(browCurve, 10, isFemale ? 0.0085 : 0.0125, 6, false)),
      hairMat,
      false,
      false
    );
    headGroup.add(browMesh);

    // Airbrushed Audition Cheek Blush Decal flush on cheek surface
    const blush = makeMesh(blushPlaneGeo, blushDecalMat, false, false);
    blush.position.set(side * (isFemale ? 0.188 : 0.196), -0.105, isFemale ? 0.238 : 0.248);
    blush.rotation.y = side * 0.62;
    blush.renderOrder = 2;
    headGroup.add(blush);
  }

  // Stylized Audition Smile & Gloss Lips flush on lower face
  const smileCurve = new THREE.CatmullRomCurve3(
    isFemale
      ? [
          new THREE.Vector3(-0.046, -0.156, 0.253),
          new THREE.Vector3(0, -0.17, 0.264),
          new THREE.Vector3(0.046, -0.156, 0.253),
        ]
      : [
          new THREE.Vector3(-0.054, -0.155, 0.27),
          new THREE.Vector3(0.004, -0.168, 0.281),
          new THREE.Vector3(0.06, -0.148, 0.268),
        ]
  );
  const mouthLine = makeMesh(
    trackGeo(new THREE.TubeGeometry(smileCurve, 12, isFemale ? 0.011 : 0.01, 6, false)),
    lipMat,
    false,
    false
  );
  headGroup.add(mouthLine);

  if (isFemale) {
    // Cute lower gloss lip highlight
    const lowerLip = makeMesh(trackGeo(new THREE.SphereGeometry(0.022, 10, 8)), lipMat, false, false);
    lowerLip.scale.set(1.3, 0.52, 0.55);
    lowerLip.position.set(0, -0.181, 0.258);
    headGroup.add(lowerLip);
  }

  // ==================== 6. ICONIC AUDITION LAYERED HAIRSTYLES ====================
  let ponytail: THREE.Object3D | null = null;
  const isFullShellHelmet = equipped.helmet === 'helmet_jet' || equipped.helmet === 'helmet_astro';
  const isCadetHelmet = equipped.helmet === 'helmet_cadet';

  if (isFemale) {
    // Glossy inner hair dome hugging the back & crown
    const hairBackDome = makeMesh(
      trackGeo(new THREE.SphereGeometry(0.354, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.64)),
      hairMat
    );
    hairBackDome.scale.set(1.01, 1.01, 0.97);
    hairBackDome.position.set(0, 0.025, -0.028);
    headGroup.add(hairBackDome);

    // Sleek back nape hair veil so rear silhouette looks full even under caps
    const backVeil = makeMesh(
      trackGeo(new THREE.SphereGeometry(0.33, 20, 14, Math.PI * 0.72, Math.PI * 0.56, Math.PI * 0.32, Math.PI * 0.55)),
      hairMat
    );
    backVeil.position.set(0, 0.0, -0.04);
    headGroup.add(backVeil);

    // Sweeping Fluffy Audition Idol Bangs (multi-strand feathered across forehead)
    const bangSpecs: Array<{ pts: [number, number, number][]; r: number; tip: number; accent?: boolean }> = [
      {
        pts: [
          [-0.08, 0.29, 0.22],
          [-0.14, 0.22, 0.31],
          [-0.18, 0.12, 0.31],
        ],
        r: 0.048,
        tip: 0.22,
      },
      {
        pts: [
          [-0.02, 0.3, 0.23],
          [-0.06, 0.23, 0.335],
          [-0.08, 0.135, 0.335],
        ],
        r: 0.044,
        tip: 0.18,
      },
      {
        pts: [
          [0.03, 0.3, 0.23],
          [0.06, 0.23, 0.335],
          [0.05, 0.14, 0.338],
        ],
        r: 0.04,
        tip: 0.18,
        accent: true,
      },
      {
        pts: [
          [0.08, 0.28, 0.22],
          [0.145, 0.21, 0.308],
          [0.185, 0.12, 0.305],
        ],
        r: 0.046,
        tip: 0.22,
      },
    ];
    for (const b of bangSpecs) {
      const geo = trackGeo(
        buildTaperedHairStrand(
          b.pts.map((p) => new THREE.Vector3(...p)),
          b.r,
          b.tip
        )
      );
      headGroup.add(makeMesh(geo, b.accent ? hairAccentMat : hairMat));
    }

    // Cheek-framing Hime/Idol Side Locks
    for (const side of [-1, 1]) {
      const lockGeo = trackGeo(
        buildTaperedHairStrand(
          [
            new THREE.Vector3(side * 0.285, 0.16, 0.12),
            new THREE.Vector3(side * 0.32, -0.02, 0.145),
            new THREE.Vector3(side * 0.295, -0.2, 0.14),
            new THREE.Vector3(side * 0.245, -0.34, 0.125),
          ],
          0.046,
          0.16
        )
      );
      headGroup.add(makeMesh(lockGeo, hairMat));

      // Cute star hairpins near temple when not wearing full visor shell
      if (!isFullShellHelmet) {
        const clip = makeMesh(trackGeo(new THREE.BoxGeometry(0.052, 0.018, 0.022)), goldMat);
        clip.position.set(side * 0.25, 0.175, 0.225);
        clip.rotation.z = side * -0.45;
        clip.rotation.y = side * 0.45;
        headGroup.add(clip);
      }
    }

    // Signature Audition Twin-Tails (animated together via `ponytail` handle)
    const twinTailGroup = new THREE.Group();
    const tailAnchorY = isFullShellHelmet ? -0.14 : isCadetHelmet ? -0.02 : 0.08;
    const tailAnchorZ = isFullShellHelmet ? -0.22 : -0.15;
    twinTailGroup.position.set(0, tailAnchorY, tailAnchorZ);

    for (const side of [-1, 1]) {
      const xBase = side * (isFullShellHelmet ? 0.27 : 0.31);
      // Scrunchy ribbon tie
      const scrunchy = makeMesh(
        trackGeo(new THREE.TorusGeometry(0.056, 0.02, 10, 18)),
        hairRibbonMat
      );
      scrunchy.position.set(xBase, 0, -0.04);
      scrunchy.rotation.y = side * 0.65;
      twinTailGroup.add(scrunchy);

      const bowGem = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.025, 0)), goldMat);
      bowGem.position.set(xBase + side * 0.03, 0.02, -0.03);
      twinTailGroup.add(bowGem);

      // Sweeping S-curve twin-tail cascade past shoulders
      const mainTailGeo = trackGeo(
        buildTaperedHairStrand(
          [
            new THREE.Vector3(xBase, 0, -0.04),
            new THREE.Vector3(xBase + side * 0.12, -0.12, -0.11),
            new THREE.Vector3(xBase + side * 0.17, -0.34, -0.15),
            new THREE.Vector3(xBase + side * 0.11, -0.56, -0.1),
            new THREE.Vector3(xBase + side * 0.15, -0.74, -0.14),
          ],
          0.082,
          0.2
        )
      );
      twinTailGroup.add(makeMesh(mainTailGeo, hairMat));

      // Secondary airy curl strand
      const innerTailGeo = trackGeo(
        buildTaperedHairStrand(
          [
            new THREE.Vector3(xBase, -0.02, -0.05),
            new THREE.Vector3(xBase + side * 0.06, -0.18, -0.16),
            new THREE.Vector3(xBase + side * 0.08, -0.44, -0.18),
            new THREE.Vector3(xBase + side * 0.04, -0.63, -0.15),
          ],
          0.046,
          0.16
        )
      );
      twinTailGroup.add(makeMesh(innerTailGeo, hairAccentMat));
    }

    headGroup.add(twinTailGroup);
    ponytail = twinTailGroup;
  } else {
    // Male Pilot: Audition K-Pop Layered Spiky & Swept Hairstyle
    const hairBackDome = makeMesh(
      trackGeo(new THREE.SphereGeometry(0.358, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.62)),
      hairMat
    );
    hairBackDome.scale.set(1.01, 1.0, 0.97);
    hairBackDome.position.set(0, 0.025, -0.028);
    headGroup.add(hairBackDome);

    // Feathered asymmetrical K-pop bangs sweeping across forehead
    const maleBangs: Array<{ pts: [number, number, number][]; r: number; accent?: boolean }> = [
      {
        pts: [
          [-0.08, 0.3, 0.22],
          [-0.02, 0.23, 0.342],
          [0.08, 0.145, 0.338],
        ],
        r: 0.048,
      },
      {
        pts: [
          [-0.14, 0.28, 0.2],
          [-0.12, 0.205, 0.33],
          [-0.04, 0.135, 0.335],
        ],
        r: 0.044,
        accent: true,
      },
      {
        pts: [
          [-0.2, 0.24, 0.16],
          [-0.2, 0.155, 0.295],
          [-0.14, 0.085, 0.305],
        ],
        r: 0.04,
      },
      {
        pts: [
          [0.06, 0.29, 0.21],
          [0.14, 0.21, 0.318],
          [0.2, 0.12, 0.295],
        ],
        r: 0.044,
      },
    ];
    for (const mb of maleBangs) {
      const geo = trackGeo(
        buildTaperedHairStrand(
          mb.pts.map((p) => new THREE.Vector3(...p)),
          mb.r,
          0.14
        )
      );
      headGroup.add(makeMesh(geo, mb.accent ? hairAccentMat : hairMat));
    }

    // Sharp anime sideburns framing jawline
    for (const side of [-1, 1]) {
      const sideburn = makeMesh(
        trackGeo(
          buildTaperedHairStrand(
            [
              new THREE.Vector3(side * 0.295, 0.13, 0.11),
              new THREE.Vector3(side * 0.325, -0.01, 0.135),
              new THREE.Vector3(side * 0.285, -0.15, 0.13),
            ],
            0.038,
            0.12
          )
        ),
        hairMat
      );
      headGroup.add(sideburn);
    }

    // Layered back nape spikes (visible at back neck under all helmets)
    for (let i = -2; i <= 2; i++) {
      const angle = i * 0.32;
      const napeSpike = makeMesh(
        trackGeo(
          buildTaperedHairStrand(
            [
              new THREE.Vector3(Math.sin(angle) * 0.28, -0.05, -0.26 * Math.cos(angle)),
              new THREE.Vector3(Math.sin(angle) * 0.32, -0.17, -0.33 * Math.cos(angle)),
              new THREE.Vector3(Math.sin(angle) * 0.28, -0.26, -0.37 * Math.cos(angle)),
            ],
            0.042,
            0.12
          )
        ),
        i % 2 === 0 ? hairMat : hairAccentMat
      );
      headGroup.add(napeSpike);
    }

    // Signature spiky crown volume when wearing open/top-cap helmets (tucks cleanly inside full-shell helmets)
    if (!isFullShellHelmet) {
      const sideSpikeAngles = isCadetHelmet
        ? [-0.95, 0.95] // lower side tufts peeking under cadet cap
        : [-1.0, -0.5, 0.5, 1.0]; // spiky silhouette framing captain cap
      for (const a of sideSpikeAngles) {
        const spike = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(Math.sin(a) * 0.28, 0.15, -0.04),
                new THREE.Vector3(Math.sin(a) * 0.38, 0.22, -0.09),
                new THREE.Vector3(Math.sin(a) * 0.44, 0.26, -0.15),
              ],
              0.045,
              0.12
            )
          ),
          hairMat
        );
        headGroup.add(spike);
      }
    }
  }

  // ==================== 7. INTERCHANGEABLE 3D HELMETS (fitted for Audition head) ====================
  if (equipped.helmet === 'helmet_cadet') {
    const capLeatherMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x6b3e24, roughness: 0.54, metalness: 0.08 })
    );
    const dome = makeMesh(
      trackGeo(new THREE.SphereGeometry(0.372, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.56)),
      capLeatherMat
    );
    dome.position.set(0, 0.035, -0.015);
    headGroup.add(dome);

    for (const side of [-1, 1]) {
      const flap = makeMesh(trackGeo(new THREE.BoxGeometry(0.075, 0.2, 0.15)), capLeatherMat);
      flap.position.set(side * 0.36, -0.02, -0.02);
      headGroup.add(flap);

      const cup = makeMesh(trackGeo(new THREE.CylinderGeometry(0.075, 0.075, 0.055, 16)), goldMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.395, -0.01, -0.02);
      headGroup.add(cup);
    }
  } else if (equipped.helmet === 'helmet_captain') {
    const capNavyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x132743, roughness: 0.62, metalness: 0.08 })
    );
    const visorGlossMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x090e18, roughness: 0.1, metalness: 0.15, clearcoat: 1.0 })
    );

    const band = makeMesh(trackGeo(new THREE.CylinderGeometry(0.345, 0.335, 0.115, 24)), capNavyMat);
    band.position.set(0, 0.27, -0.01);
    headGroup.add(band);

    const crown = makeMesh(trackGeo(new THREE.CylinderGeometry(0.41, 0.345, 0.14, 24)), capNavyMat);
    crown.position.set(0, 0.38, -0.03);
    headGroup.add(crown);

    const goldStrap = makeMesh(trackGeo(new THREE.TorusGeometry(0.345, 0.018, 8, 28)), goldMat);
    goldStrap.rotation.x = Math.PI / 2;
    goldStrap.position.set(0, 0.23, 0.0);
    headGroup.add(goldStrap);

    const brim = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.35, 0.35, 0.025, 20, 1, false, -Math.PI * 0.38, Math.PI * 0.76)),
      visorGlossMat
    );
    brim.position.set(0, 0.22, 0.155);
    brim.rotation.x = 0.14;
    headGroup.add(brim);

    const crest = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.065, 0)), goldMat);
    crest.scale.set(1.5, 0.9, 0.4);
    crest.position.set(0, 0.33, 0.355);
    headGroup.add(crest);
  } else if (equipped.helmet === 'helmet_jet') {
    const shellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        roughness: 0.14,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
      })
    );
    const orangeStripeMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0xff6b00, roughness: 0.2, metalness: 0.1, clearcoat: 0.8 })
    );

    const shell = makeMesh(
      trackGeo(new THREE.SphereGeometry(0.398, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.66)),
      shellMat
    );
    shell.position.set(0, 0.03, -0.02);
    headGroup.add(shell);

    const stripe = makeMesh(trackGeo(new THREE.BoxGeometry(0.09, 0.12, 0.72)), orangeStripeMat);
    stripe.position.set(0, 0.385, -0.03);
    headGroup.add(stripe);

    const boomCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.385, -0.02, 0),
      new THREE.Vector3(-0.365, -0.11, 0.21),
      new THREE.Vector3(-0.1, -0.14, 0.365),
    ]);
    const boom = makeMesh(trackGeo(new THREE.TubeGeometry(boomCurve, 12, 0.014, 6, false)), darkMetalMat);
    headGroup.add(boom);
  } else if (equipped.helmet === 'helmet_astro') {
    const obsidianMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.15,
        metalness: 0.65,
        clearcoat: 1.0,
      })
    );
    const haloMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x38bdf8,
        emissiveIntensity: 1.8,
        roughness: 0.1,
      })
    );

    const shell = makeMesh(
      trackGeo(new THREE.SphereGeometry(0.408, 28, 22, 0, Math.PI * 2, 0, Math.PI * 0.64)),
      obsidianMat
    );
    shell.position.set(0, 0.035, -0.02);
    headGroup.add(shell);

    for (const side of [-1, 1]) {
      const fin = makeMesh(trackGeo(new THREE.BoxGeometry(0.035, 0.24, 0.12)), goldMat);
      fin.position.set(side * 0.395, 0.23, -0.08);
      fin.rotation.x = -0.35;
      headGroup.add(fin);
    }

    const halo = makeMesh(trackGeo(new THREE.TorusGeometry(0.44, 0.018, 10, 36)), haloMat, false, false);
    halo.rotation.x = Math.PI / 2 - 0.18;
    halo.position.set(0, 0.44, -0.02);
    headGroup.add(halo);
  }

  // ==================== 8. INTERCHANGEABLE 3D GOGGLES / VISORS ====================
  if (equipped.goggles === 'goggles_classic') {
    const lensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        roughness: 0.08,
        metalness: 0.25,
        clearcoat: 1.0,
      })
    );
    // Resting stylishly on forehead so expressive Audition eyes shine clearly
    const goggleY = 0.235;
    for (const side of [-1, 1]) {
      const rim = makeMesh(trackGeo(new THREE.TorusGeometry(0.092, 0.02, 10, 22)), goldMat);
      rim.position.set(side * 0.128, goggleY, 0.352);
      rim.rotation.y = side * 0.2;
      headGroup.add(rim);

      const lens = makeMesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 20)), lensMat);
      lens.rotation.x = Math.PI / 2;
      lens.rotation.z = -side * 0.2;
      lens.position.set(side * 0.128, goggleY, 0.348);
      headGroup.add(lens);
    }
    const bridge = makeMesh(trackGeo(new THREE.BoxGeometry(0.09, 0.026, 0.03)), darkMetalMat);
    bridge.position.set(0, goggleY, 0.372);
    headGroup.add(bridge);
  } else if (equipped.goggles === 'goggles_aviator_gold') {
    const mirrorGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        metalness: 0.85,
        roughness: 0.08,
        clearcoat: 1.0,
      })
    );
    for (const side of [-1, 1]) {
      const lens = makeMesh(trackGeo(new THREE.CylinderGeometry(0.095, 0.085, 0.022, 20)), mirrorGoldMat);
      lens.rotation.x = Math.PI / 2;
      lens.scale.set(1.12, 1, 0.9);
      lens.position.set(side * 0.132, 0.025, 0.352);
      headGroup.add(lens);

      const rim = makeMesh(trackGeo(new THREE.TorusGeometry(0.095, 0.012, 8, 20)), goldMat);
      rim.scale.set(1.12, 0.9, 1);
      rim.position.set(side * 0.132, 0.025, 0.358);
      headGroup.add(rim);
    }
    const bar = makeMesh(trackGeo(new THREE.BoxGeometry(0.34, 0.018, 0.018)), goldMat);
    bar.position.set(0, 0.095, 0.362);
    headGroup.add(bar);
  } else if (equipped.goggles === 'goggles_hud_cyan') {
    const hudMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x06b6d4,
        emissive: 0x0891b2,
        emissiveIntensity: 0.9,
        roughness: 0.06,
        metalness: 0.15,
        transparent: true,
        opacity: 0.68,
        clearcoat: 1.0,
        depthWrite: false,
      })
    );
    const visor = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.376, 0.376, 0.15, 28, 1, true, -Math.PI * 0.38, Math.PI * 0.76)),
      hudMat,
      false,
      false
    );
    visor.position.set(0, 0.035, 0.01);
    visor.renderOrder = 4;
    headGroup.add(visor);

    const frame = makeMesh(
      trackGeo(new THREE.TorusGeometry(0.378, 0.015, 8, 28, Math.PI * 0.78)),
      chromeMat
    );
    frame.rotation.x = Math.PI / 2;
    frame.rotation.z = -Math.PI * 0.39 + Math.PI / 2;
    frame.position.set(0, 0.11, 0.01);
    headGroup.add(frame);
  } else if (equipped.goggles === 'goggles_solar_visor') {
    const solarMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xff6b00,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        roughness: 0.06,
        metalness: 0.75,
        clearcoat: 1.0,
      })
    );
    const visor = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.382, 0.372, 0.17, 28, 1, true, -Math.PI * 0.42, Math.PI * 0.84)),
      solarMat
    );
    visor.position.set(0, 0.03, 0.01);
    headGroup.add(visor);

    const brow = makeMesh(trackGeo(new THREE.BoxGeometry(0.48, 0.035, 0.14)), goldMat);
    brow.position.set(0, 0.125, 0.31);
    headGroup.add(brow);
  }

  // ==================== 9. INTERCHANGEABLE BACKPACK / JETPACK / WINGS ====================
  let wingLeft: THREE.Object3D | null = null;
  let wingRight: THREE.Object3D | null = null;
  let jetFlameLeft: THREE.Object3D | null = null;
  let jetFlameRight: THREE.Object3D | null = null;

  if (equipped.backpack === 'backpack_chute') {
    const canvasMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x4d7c5d, roughness: 0.88, metalness: 0.02 })
    );
    const pack = makeMesh(trackGeo(new THREE.BoxGeometry(0.42, 0.52, 0.2)), canvasMat);
    pack.position.set(0, 1.43, -0.31);
    bodyGroup.add(pack);

    for (const yOff of [1.28, 1.54]) {
      const strap = makeMesh(trackGeo(new THREE.BoxGeometry(0.45, 0.052, 0.22)), bootLeatherMat);
      strap.position.set(0, yOff, -0.31);
      bodyGroup.add(strap);
    }
    const ring = makeMesh(trackGeo(new THREE.TorusGeometry(0.052, 0.014, 8, 16)), goldMat);
    ring.position.set(0.13, 1.6, -0.42);
    bodyGroup.add(ring);
  } else if (equipped.backpack === 'backpack_jetpack') {
    const titaniumMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        metalness: 0.9,
        roughness: 0.2,
        clearcoat: 0.4,
      })
    );
    const flameMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 2.2,
        roughness: 0.1,
        transparent: true,
        opacity: 0.9,
      })
    );

    const bridge = makeMesh(trackGeo(new THREE.BoxGeometry(0.4, 0.32, 0.13)), darkMetalMat);
    bridge.position.set(0, 1.46, -0.3);
    bodyGroup.add(bridge);

    for (const side of [-1, 1]) {
      const pod = makeMesh(trackGeo(new THREE.CylinderGeometry(0.1, 0.115, 0.52, 18)), titaniumMat);
      pod.position.set(side * 0.19, 1.44, -0.37);
      bodyGroup.add(pod);

      const cap = makeMesh(trackGeo(new THREE.SphereGeometry(0.1, 16, 12)), darkMetalMat);
      cap.position.set(side * 0.19, 1.7, -0.37);
      bodyGroup.add(cap);

      const nozzle = makeMesh(trackGeo(new THREE.CylinderGeometry(0.07, 0.105, 0.13, 16)), darkMetalMat);
      nozzle.position.set(side * 0.19, 1.13, -0.37);
      bodyGroup.add(nozzle);

      const flame = makeMesh(trackGeo(new THREE.ConeGeometry(0.08, 0.25, 14)), flameMat, false, false);
      flame.rotation.x = Math.PI;
      flame.position.set(side * 0.19, 0.94, -0.37);
      bodyGroup.add(flame);

      if (side === -1) jetFlameLeft = flame;
      else jetFlameRight = flame;
    }
  } else if (equipped.backpack === 'backpack_wings') {
    const wingMetalMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        metalness: 0.72,
        roughness: 0.2,
        clearcoat: 0.8,
      })
    );
    const strobeMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0xff6b00,
        emissive: 0xff6b00,
        emissiveIntensity: 2.0,
        roughness: 0.15,
      })
    );

    const mount = makeMesh(trackGeo(new THREE.BoxGeometry(0.26, 0.32, 0.13)), darkMetalMat);
    mount.position.set(0, 1.5, -0.28);
    bodyGroup.add(mount);

    const primaryBladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(makeRoundedWingShape(0.95, 0.26, 0.1), {
        depth: 0.035,
        bevelEnabled: true,
        bevelThickness: 0.012,
        bevelSize: 0.012,
      })
    );
    const lowerBladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(makeRoundedWingShape(0.68, 0.18, 0.07), {
        depth: 0.03,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
      })
    );

    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.11, 1.54, -0.34);

      const upper = makeMesh(primaryBladeGeo, wingMetalMat);
      upper.scale.x = side;
      upper.rotation.z = side * 0.28;
      upper.rotation.y = -side * 0.24;
      wingPivot.add(upper);

      const lower = makeMesh(lowerBladeGeo, wingMetalMat);
      lower.scale.x = side;
      lower.position.set(0, -0.18, -0.02);
      lower.rotation.z = side * -0.08;
      lower.rotation.y = -side * 0.2;
      wingPivot.add(lower);

      const tipLight = makeMesh(trackGeo(new THREE.SphereGeometry(0.045, 12, 10)), strobeMat, false, false);
      tipLight.position.set(side * 0.92, 0.28, 0.2);
      wingPivot.add(tipLight);

      bodyGroup.add(wingPivot);
      if (side === -1) wingLeft = wingPivot;
      else wingRight = wingPivot;
    }
  }

  // ==================== 10. ORBITING & GROUNDED 3D COMPANIONS ====================
  let companionOrbit: THREE.Group | null = null;
  let companionSpinner: THREE.Object3D | null = null;
  let companionGroundGroup: THREE.Group | null = null;
  let companionTail: THREE.Object3D | null = null;
  let companionWingLeft: THREE.Object3D | null = null;
  let companionWingRight: THREE.Object3D | null = null;
  let companionHead: THREE.Object3D | null = null;

  if (equipped.companion !== 'companion_none') {
    if (isAnimalCompanion(equipped.companion)) {
      const animalResult = buildAnimalCompanion(equipped.companion, {
        root,
        trackGeo,
        trackMat,
        makeMesh,
        goldMat,
        darkMetalMat,
        eyeWhiteMat,
        eyeDarkMat,
      });
      companionOrbit = animalResult.companionOrbit;
      companionGroundGroup = animalResult.companionGroundGroup;
      companionTail = animalResult.companionTail;
      companionWingLeft = animalResult.companionWingLeft;
      companionWingRight = animalResult.companionWingRight;
      companionHead = animalResult.companionHead;
    } else {
      companionOrbit = new THREE.Group();
      companionOrbit.position.set(0, 1.78, 0);
      root.add(companionOrbit);

      const petRoot = new THREE.Group();
      petRoot.position.set(1.08, 0.22, 0.15);
      companionOrbit.add(petRoot);

      if (equipped.companion === 'companion_biplane') {
        const planeOrange = trackMat(
          new THREE.MeshPhysicalMaterial({ color: 0xff6b00, roughness: 0.22, metalness: 0.2, clearcoat: 0.85 })
        );
        const fuselage = makeMesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.035, 0.42, 14)), planeOrange);
        fuselage.rotation.x = Math.PI / 2;
        petRoot.add(fuselage);

        const topWing = makeMesh(trackGeo(new THREE.BoxGeometry(0.46, 0.02, 0.12)), goldMat);
        topWing.position.set(0, 0.08, 0.03);
        petRoot.add(topWing);

        const botWing = makeMesh(trackGeo(new THREE.BoxGeometry(0.42, 0.02, 0.11)), planeOrange);
        botWing.position.set(0, -0.04, 0.03);
        petRoot.add(botWing);

        const tail = makeMesh(trackGeo(new THREE.BoxGeometry(0.02, 0.12, 0.1)), goldMat);
        tail.position.set(0, 0.06, -0.18);
        petRoot.add(tail);

        const prop = makeMesh(trackGeo(new THREE.BoxGeometry(0.22, 0.026, 0.015)), chromeMat);
        prop.position.set(0, 0, 0.23);
        petRoot.add(prop);
        companionSpinner = prop;
      } else if (equipped.companion === 'companion_drone') {
        const eyeGlow = trackMat(
          new THREE.MeshStandardMaterial({
            color: 0x22d3ee,
            emissive: 0x06b6d4,
            emissiveIntensity: 2.0,
            roughness: 0.1,
          })
        );
        const hull = makeMesh(trackGeo(new THREE.SphereGeometry(0.13, 18, 14)), darkMetalMat);
        hull.scale.set(1.15, 0.75, 1.15);
        petRoot.add(hull);

        const eye = makeMesh(trackGeo(new THREE.SphereGeometry(0.055, 14, 12)), eyeGlow, false, false);
        eye.position.set(0, 0, 0.12);
        petRoot.add(eye);

        const rotorGroup = new THREE.Group();
        for (const [rx, rz] of [
          [-0.18, -0.18],
          [0.18, -0.18],
          [-0.18, 0.18],
          [0.18, 0.18],
        ]) {
          const arm = makeMesh(trackGeo(new THREE.BoxGeometry(0.22, 0.02, 0.025)), chromeMat);
          arm.position.set(rx * 0.55, 0.03, rz * 0.55);
          arm.rotation.y = Math.atan2(rz, rx);
          petRoot.add(arm);

          const disc = makeMesh(trackGeo(new THREE.TorusGeometry(0.075, 0.012, 8, 16)), eyeGlow, false, false);
          disc.rotation.x = Math.PI / 2;
          disc.position.set(rx, 0.06, rz);
          rotorGroup.add(disc);
        }
        petRoot.add(rotorGroup);
        companionSpinner = rotorGroup;
      } else if (equipped.companion === 'companion_crystal') {
        const gemMat = trackMat(
          new THREE.MeshPhysicalMaterial({
            color: 0x0ea5e9,
            emissive: 0x0284c7,
            emissiveIntensity: 0.9,
            roughness: 0.08,
            metalness: 0.2,
            clearcoat: 1.0,
          })
        );
        const crystal = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.15, 0)), gemMat, false, false);
        crystal.scale.set(0.85, 1.35, 0.85);
        petRoot.add(crystal);

        const ringGroup = new THREE.Group();
        const ring1 = makeMesh(trackGeo(new THREE.TorusGeometry(0.24, 0.015, 10, 28)), goldMat, false, false);
        ring1.rotation.x = Math.PI / 3;
        const ring2 = makeMesh(trackGeo(new THREE.TorusGeometry(0.29, 0.012, 10, 28)), chromeMat, false, false);
        ring2.rotation.y = Math.PI / 3;
        ringGroup.add(ring1, ring2);
        petRoot.add(ringGroup);
        companionSpinner = ringGroup;
      }
    }
  }

  return {
    root,
    bodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    scarfTail,
    ponytail,
    companionOrbit,
    companionSpinner,
    companionGroundGroup,
    companionTail,
    companionWingLeft,
    companionWingRight,
    companionHead,
    wingLeft,
    wingRight,
    jetFlameLeft,
    jetFlameRight,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}
