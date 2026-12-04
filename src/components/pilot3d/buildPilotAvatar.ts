import * as THREE from 'three';
import type { EquippedPilotGear } from '../../data/pilotGearCatalog';
import { buildAnimalCompanion, isAnimalCompanion } from './buildAnimalCompanion';

export interface PilotRigHandles {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  upperBodyGroup: THREE.Group;
  headGroup: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  eyePatches: THREE.Object3D[];
  isFemale: boolean;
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
 * Builds a clean symmetric 2D heart Shape for Audition denim & boot heart decals.
 */
function makeHeartShape(scale: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(0, -0.85 * scale);
  s.bezierCurveTo(
    -0.55 * scale,
    -0.45 * scale,
    -1.05 * scale,
    0.15 * scale,
    -0.95 * scale,
    0.62 * scale
  );
  s.bezierCurveTo(
    -0.85 * scale,
    1.05 * scale,
    -0.25 * scale,
    1.08 * scale,
    0,
    0.62 * scale
  );
  s.bezierCurveTo(
    0.25 * scale,
    1.08 * scale,
    0.85 * scale,
    1.05 * scale,
    0.95 * scale,
    0.62 * scale
  );
  s.bezierCurveTo(
    1.05 * scale,
    0.15 * scale,
    0.55 * scale,
    -0.45 * scale,
    0,
    -0.85 * scale
  );
  s.closePath();
  return s;
}

/**
 * Builds a clean symmetric teardrop Aviator lens Shape oriented for left (-1) or right (+1) eye.
 * `side` flares the lower outer teardrop cheekward so inner nose corners stay cleanly separated.
 */
function makeAviatorLensShape(side: -1 | 1): THREE.Shape {
  const s = new THREE.Shape();
  const topY = 0.044;
  const botY = -0.056;
  const outerX = side * 0.064;
  const innerX = -side * 0.050;

  s.moveTo(0, topY + 0.004);
  s.quadraticCurveTo(outerX * 0.85, topY + 0.004, outerX, topY * 0.45);
  s.bezierCurveTo(outerX * 1.04, -0.01, outerX * 0.72, botY, side * 0.012, botY);
  s.bezierCurveTo(innerX * 0.45, botY + 0.006, innerX * 0.96, -0.012, innerX, topY * 0.35);
  s.quadraticCurveTo(innerX * 0.86, topY + 0.002, 0, topY + 0.004);
  s.closePath();
  return s;
}

/**
 * Generates an authentic Audition-style glossy cerulean-teal anime eye CanvasTexture
 * matching the clean sclera, curved upper lash, deep navy->aqua iris, and catchlight.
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
  const rx = size * (isFemale ? 0.35 : 0.34);
  const ry = size * (isFemale ? 0.31 : 0.275);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.clip();

  // Clean bright Audition sclera with subtle upper eyelid shadow
  const scleraGrad = ctx.createLinearGradient(cx, cy - ry, cx, cy + ry);
  scleraGrad.addColorStop(0, '#CBD5E1');
  scleraGrad.addColorStop(0.2, '#F8FAFC');
  scleraGrad.addColorStop(1, '#FFFFFF');
  ctx.fillStyle = scleraGrad;
  ctx.fillRect(0, 0, size, size);

  // Vivid Cerulean -> Cyan-Teal Iris
  const irisCx = cx + side * -2;
  const irisCy = cy + 2;
  const irisRx = rx * (isFemale ? 0.67 : 0.65);
  const irisRy = ry * (isFemale ? 0.82 : 0.83);

  ctx.save();
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.clip();

  const irisGrad = ctx.createLinearGradient(irisCx, irisCy - irisRy, irisCx, irisCy + irisRy);
  irisGrad.addColorStop(0, '#091124');
  irisGrad.addColorStop(0.32, '#035388');
  irisGrad.addColorStop(0.68, '#0284C7');
  irisGrad.addColorStop(1, '#2DD4BF');
  ctx.fillStyle = irisGrad;
  ctx.fillRect(irisCx - irisRx - 4, irisCy - irisRy - 4, irisRx * 2 + 8, irisRy * 2 + 8);

  // Soft glowing aqua crescent along lower iris
  const shimmerGrad = ctx.createRadialGradient(
    irisCx,
    irisCy + irisRy * 0.48,
    4,
    irisCx,
    irisCy + irisRy * 0.48,
    irisRx * 0.82
  );
  shimmerGrad.addColorStop(0, 'rgba(103, 232, 249, 0.85)');
  shimmerGrad.addColorStop(0.65, 'rgba(45, 212, 191, 0.35)');
  shimmerGrad.addColorStop(1, 'rgba(45, 212, 191, 0)');
  ctx.fillStyle = shimmerGrad;
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy + irisRy * 0.36, irisRx * 0.78, irisRy * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  // Deep center pupil
  ctx.fillStyle = '#070B16';
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy + 1, irisRx * 0.42, irisRy * 0.44, 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle dark upper iris rim shadow
  const shadowGrad = ctx.createLinearGradient(0, irisCy - irisRy, 0, irisCy - irisRy * 0.12);
  shadowGrad.addColorStop(0, 'rgba(7, 11, 22, 0.82)');
  shadowGrad.addColorStop(1, 'rgba(7, 11, 22, 0)');
  ctx.fillStyle = shadowGrad;
  ctx.fillRect(irisCx - irisRx - 4, irisCy - irisRy - 4, irisRx * 2 + 8, irisRy);

  ctx.restore();

  // Crisp iris limbal ring
  ctx.strokeStyle = '#0B172A';
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.ellipse(irisCx, irisCy, irisRx, irisRy, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Signature Audition bright crisp catchlight (upper-left) + tiny sparkle dot
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(
    irisCx - irisRx * 0.32,
    irisCy - irisRy * 0.3,
    irisRx * 0.25,
    irisRy * 0.23,
    -0.2,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.arc(irisCx + irisRx * 0.3, irisCy + irisRy * 0.34, irisRx * 0.095, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Refined dark espresso upper eyelash arc (clean, natural Audition weight)
  ctx.strokeStyle = '#18110E';
  ctx.lineCap = 'round';
  ctx.lineWidth = isFemale ? 11 : 9.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx * 1.02, ry * 0.98, 0, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  if (isFemale) {
    // Subtle outer lash flick
    ctx.lineWidth = 6.5;
    const outerX = cx + side * rx * 0.95;
    const outerY = cy - ry * 0.2;
    ctx.beginPath();
    ctx.moveTo(outerX - side * 6, outerY + 5);
    ctx.quadraticCurveTo(outerX + side * 10, outerY - 2, outerX + side * 17, outerY - 12);
    ctx.stroke();
  }

  // Soft lower lid hint
  ctx.strokeStyle = 'rgba(51, 40, 34, 0.28)';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 3, rx * 0.72, ry * 0.9, 0, Math.PI * 0.24, Math.PI * 0.76);
  ctx.stroke();

  // Delicate upper eyelid crease line
  ctx.strokeStyle = 'rgba(138, 92, 68, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.22, rx * 0.84, ry * 0.84, 0, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle, soft warm cheek shading texture matching classic Audition skin shading.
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
  grad.addColorStop(0, isFemale ? 'rgba(235, 130, 128, 0.34)' : 'rgba(224, 130, 114, 0.24)');
  grad.addColorStop(0.6, isFemale ? 'rgba(235, 130, 128, 0.12)' : 'rgba(224, 130, 114, 0.08)');
  grad.addColorStop(1, 'rgba(235, 130, 128, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates a subtle knitted wool/cotton CanvasTexture for Audition trench coat & sweater realism.
 */
function createSubtleFabricTexture(baseHex: string, streakHex: string): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = streakHex;
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.16;
  for (let y = 0; y < size; y += 4) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size, y);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.09;
  for (let x = 0; x < size; x += 6) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, size);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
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
    const profile =
      u < 0.16
        ? THREE.MathUtils.lerp(0.84, 1.0, u / 0.16)
        : THREE.MathUtils.lerp(1.0, tipTaper, Math.pow((u - 0.16) / 0.84, 1.15));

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
 * Builds the Audition-faithful stylized 3D Male & Female Pilot Avatar
 * modeled directly after the classic Audition proportions, face, hairstyles,
 * trench coat, knotted necktie scarf, cuffed jeans with pink hearts, and platform boots.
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

  // --- Audition Warm Porcelain Skin, Natural Lips & Chestnut Hair ---
  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isFemale ? 0xf7dac6 : 0xf2d1ba,
      roughness: 0.56,
      metalness: 0.01,
    })
  );
  const lipMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: isFemale ? 0xc88477 : 0xbd7c6d,
      roughness: 0.55,
      metalness: 0.0,
    })
  );
  const hairMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isFemale ? 0x4b3121 : 0x4d3626,
      roughness: isFemale ? 0.4 : 0.46,
      metalness: 0.04,
      clearcoat: isFemale ? 0.28 : 0.16,
      clearcoatRoughness: 0.44,
    })
  );
  const hairAccentMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isFemale ? 0x64432f : 0x674935,
      roughness: 0.42,
      metalness: 0.04,
      clearcoat: 0.22,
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
      color: 0xe6b84c,
      metalness: 0.88,
      roughness: 0.2,
      clearcoat: 0.45,
    })
  );
  const chromeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.86, roughness: 0.2 })
  );
  const darkMetalMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.34 })
  );
  const pinkHeartMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xf48fb1,
      roughness: 0.46,
      metalness: 0.02,
    })
  );

  // Audition Platform Boot & Denim Materials
  const bootLeatherMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x2c201b,
      roughness: 0.42,
      metalness: 0.06,
    })
  );
  const platformCrepeMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x8f8652, // Olive-tan crepe platform sole from reference
      roughness: 0.78,
      metalness: 0.02,
    })
  );
  const bootSoleBottomMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x45412c,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const denimCuffMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x848b94, // Rolled light grey-blue denim cuff
      roughness: 0.84,
      metalness: 0.02,
    })
  );
  const sneakerWhiteMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.02 })
  );

  // --- Suit Palette Selection ---
  const isStarterTrench = !equipped.suit || equipped.suit === 'suit_bomber';
  const trenchTex = trackTex(createSubtleFabricTexture('#A99482', '#7E6B5B'));

  let coatColor = 0xa99482; // Taupe/khaki trench coat from reference
  let coatRoughness = 0.72;
  let coatMetalness = 0.03;
  let coatClearcoat = 0.04;
  let pantsColor = 0x262931; // Slim washed dark charcoal jeans
  let skirtColor = 0x182848;
  let innerTopColor = isFemale ? 0xf3f5ed : 0x282523; // Cream knit top for girl, charcoal sweater for boy
  let buttonColor = 0x7c6757;
  let cuffPeekColor = isFemale ? 0xf3f5ed : 0x1e1d1c;
  let shoeAccentColor = isFemale ? 0xf48fb1 : 0x8f8652;

  if (equipped.suit === 'suit_navy_captain') {
    coatColor = 0x1a2d54;
    coatRoughness = 0.56;
    coatMetalness = 0.08;
    coatClearcoat = 0.08;
    pantsColor = 0x14223d;
    skirtColor = 0x17294f;
    innerTopColor = 0xf8fafc;
    buttonColor = 0xe6b84c;
    cuffPeekColor = 0xf8fafc;
    shoeAccentColor = 0xe6b84c;
  } else if (equipped.suit === 'suit_orange_test') {
    coatColor = 0xea580c;
    coatRoughness = 0.42;
    coatMetalness = 0.14;
    coatClearcoat = 0.25;
    pantsColor = 0x1e2430;
    skirtColor = 0x1e2430;
    innerTopColor = 0x1e293b;
    buttonColor = 0x0f172a;
    cuffPeekColor = 0x0f172a;
    shoeAccentColor = 0xfb923c;
  } else if (equipped.suit === 'suit_platinum_ace') {
    coatColor = 0xe2e8f0;
    coatRoughness = 0.22;
    coatMetalness = 0.36;
    coatClearcoat = 0.8;
    pantsColor = 0x283244;
    skirtColor = 0x1e293b;
    innerTopColor = 0x0f172a;
    buttonColor = 0x38bdf8;
    cuffPeekColor = 0x38bdf8;
    shoeAccentColor = 0x38bdf8;
  }

  const jacketMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      color: isStarterTrench ? 0xffffff : coatColor,
      map: isStarterTrench ? trenchTex : null,
      roughness: coatRoughness,
      metalness: coatMetalness,
      clearcoat: coatClearcoat,
      clearcoatRoughness: 0.28,
      side: THREE.DoubleSide,
    })
  );
  const pantsMat = trackMat(
    new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.82, metalness: 0.03 })
  );
  const skirtMat = trackMat(
    new THREE.MeshStandardMaterial({ color: skirtColor, roughness: 0.68, metalness: 0.04 })
  );
  const innerTopMat = trackMat(
    new THREE.MeshStandardMaterial({ color: innerTopColor, roughness: 0.78, metalness: 0.02 })
  );
  const buttonMat = trackMat(
    new THREE.MeshStandardMaterial({ color: buttonColor, roughness: 0.38, metalness: 0.22 })
  );
  const cuffPeekMat = trackMat(
    new THREE.MeshStandardMaterial({ color: cuffPeekColor, roughness: 0.72, metalness: 0.02 })
  );
  const gloveMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.46, metalness: 0.1 })
  );
  const shoeAccentMat = trackMat(
    new THREE.MeshStandardMaterial({ color: shoeAccentColor, roughness: 0.45, metalness: 0.12 })
  );

  // ==================== 1. TALL SLIM AUDITION LEGS, HEART JEANS & PLATFORM BOOTS ====================
  const HIP_PIVOT_Y = 1.04;
  const legOffsetX = isFemale ? 0.126 : 0.136;
  const leftLeg = new THREE.Group();
  const rightLeg = new THREE.Group();

  // Long sleek Audition skinny jeans profile from ankle cuff (0.0) up to hip (0.76)
  const legCurvePoints = isFemale
    ? [
        new THREE.Vector2(0.049, 0.0), // slim ankle above cuff
        new THREE.Vector2(0.058, 0.22), // slim calf
        new THREE.Vector2(0.056, 0.38), // knee
        new THREE.Vector2(0.074, 0.62), // slim thigh
        new THREE.Vector2(0.08, 0.77), // hip socket
      ]
    : [
        new THREE.Vector2(0.052, 0.0),
        new THREE.Vector2(0.062, 0.22),
        new THREE.Vector2(0.06, 0.38),
        new THREE.Vector2(0.079, 0.62),
        new THREE.Vector2(0.086, 0.77),
      ];
  const sculptedLegGeo = trackGeo(new THREE.LatheGeometry(legCurvePoints, 20));

  const heartDecalGeo = trackGeo(
    new THREE.ExtrudeGeometry(makeHeartShape(0.028), {
      depth: 0.008,
      bevelEnabled: false,
    })
  );
  const toeHeartGeo = trackGeo(
    new THREE.ExtrudeGeometry(makeHeartShape(0.025), {
      depth: 0.007,
      bevelEnabled: false,
    })
  );

  for (const side of [-1, 1] as const) {
    const legGroup = side === -1 ? leftLeg : rightLeg;
    legGroup.position.set(side * legOffsetX, HIP_PIVOT_Y, 0);

    // Subtle natural A-stance angle like Audition idle pose
    legGroup.rotation.z = side * (isFemale ? 0.014 : 0.018);

    // Bottom dark tread thin strip flush at world y = 0
    const tread = makeMesh(
      trackGeo(new THREE.BoxGeometry(isFemale ? 0.148 : 0.158, 0.016, isFemale ? 0.295 : 0.31)),
      bootSoleBottomMat
    );
    tread.position.set(0, 0.008 - HIP_PIVOT_Y, 0.042);
    legGroup.add(tread);

    // Thick olive-tan crepe platform midsole (signature boots from photo)
    const platformMid = makeMesh(
      trackGeo(new THREE.BoxGeometry(isFemale ? 0.146 : 0.156, 0.054, isFemale ? 0.29 : 0.305)),
      platformCrepeMat
    );
    platformMid.position.set(0, 0.043 - HIP_PIVOT_Y, 0.042);
    legGroup.add(platformMid);

    // Rounded platform toe sole tip
    const platformToe = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.073 : 0.078, isFemale ? 0.074 : 0.079, 0.07, 16)),
      platformCrepeMat
    );
    platformToe.position.set(0, 0.035 - HIP_PIVOT_Y, 0.178);
    legGroup.add(platformToe);

    // Dark espresso leather boot vamp & rounded toe box
    const toeUpper = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.073 : 0.078, 16, 12)),
      bootLeatherMat
    );
    toeUpper.scale.set(0.96, 0.64, 1.42);
    toeUpper.position.set(0, 0.098 - HIP_PIVOT_Y, 0.105);
    legGroup.add(toeUpper);

    // Cute pastel pink heart badge flat on top of toe vamp (just like photo)
    const toeHeart = makeMesh(toeHeartGeo, pinkHeartMat, false, false);
    toeHeart.rotation.x = -Math.PI / 2 + 0.28;
    toeHeart.position.set(0, 0.145 - HIP_PIVOT_Y, 0.148);
    legGroup.add(toeHeart);

    // Ankle boot shaft + criss-cross front laces
    const bootShaft = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.064 : 0.068, isFemale ? 0.07 : 0.074, 0.155, 16)),
      bootLeatherMat
    );
    bootShaft.position.set(0, 0.15 - HIP_PIVOT_Y, 0.004);
    legGroup.add(bootShaft);

    for (let l = 0; l < 3; l++) {
      const lace = makeMesh(
        trackGeo(new THREE.BoxGeometry(0.056, 0.011, 0.022)),
        bootSoleBottomMat
      );
      lace.position.set(0, 0.14 + l * 0.028 - HIP_PIVOT_Y, 0.068 - l * 0.005);
      legGroup.add(lace);
    }

    // Rolled light-grey denim ankle cuff above the boot collar
    const ankleCuff = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.061 : 0.065, isFemale ? 0.062 : 0.066, 0.048, 16)),
      denimCuffMat
    );
    ankleCuff.position.set(0, 0.248 - HIP_PIVOT_Y, 0);
    legGroup.add(ankleCuff);

    const cuffLip = makeMesh(
      trackGeo(new THREE.TorusGeometry(isFemale ? 0.058 : 0.062, 0.009, 8, 18)),
      denimCuffMat
    );
    cuffLip.rotation.x = Math.PI / 2;
    cuffLip.position.set(0, 0.228 - HIP_PIVOT_Y, 0);
    legGroup.add(cuffLip);

    // Slim dark charcoal skinny jeans from rolled cuff (y = 0.27) up to hip (y = 1.04)
    const legMesh = makeMesh(sculptedLegGeo, pantsMat);
    legMesh.position.set(0, 0.27 - HIP_PIVOT_Y, 0);
    legGroup.add(legMesh);

    // Two stacked pastel pink hearts on lower shin (Boy: viewer-left/-X leg; Girl: viewer-right/+X leg)
    const showShinHearts = isFemale ? side === 1 : side === -1;
    if (showShinHearts && (isStarterTrench || equipped.suit === 'suit_navy_captain')) {
      for (const hy of [0.345, 0.425]) {
        const shinHeart = makeMesh(heartDecalGeo, pinkHeartMat, false, false);
        shinHeart.position.set(0, hy - HIP_PIVOT_Y, 0.052);
        legGroup.add(shinHeart);
      }
    }

    bodyGroup.add(legGroup);
  }

  // ==================== 2. AUDITION TORSO, OPEN LONG TRENCH COAT & INNER KNIT TOP ====================
  const upperBodyGroup = new THREE.Group();
  upperBodyGroup.position.set(0, HIP_PIVOT_Y, 0);
  upperBodyGroup.userData.baseY = HIP_PIVOT_Y;
  bodyGroup.add(upperBodyGroup);

  const upperBodyOffset = new THREE.Group();
  upperBodyOffset.position.set(0, -HIP_PIVOT_Y, 0);
  upperBodyGroup.add(upperBodyOffset);

  // Slim denim pelvis under coat
  const pelvis = makeMesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.178 : 0.194, isFemale ? 0.188 : 0.204, 0.16, 22)),
    pantsMat
  );
  pelvis.scale.set(1.04, 1, 0.78);
  pelvis.position.set(0, 1.05, 0);
  upperBodyOffset.add(pelvis);

  // Inner Knit Sweater / Tee visible cleanly down the open V-front
  const innerPoints = isFemale
    ? [
        new THREE.Vector2(0.158, 0.0),
        new THREE.Vector2(0.152, 0.15),
        new THREE.Vector2(0.182, 0.34),
        new THREE.Vector2(0.188, 0.48),
        new THREE.Vector2(0.162, 0.61),
        new THREE.Vector2(0.105, 0.65),
      ]
    : [
        new THREE.Vector2(0.182, 0.0),
        new THREE.Vector2(0.185, 0.16),
        new THREE.Vector2(0.208, 0.38),
        new THREE.Vector2(0.222, 0.52),
        new THREE.Vector2(0.195, 0.63),
        new THREE.Vector2(0.118, 0.67),
      ];
  const innerSweater = makeMesh(trackGeo(new THREE.LatheGeometry(innerPoints, 24)), innerTopMat);
  innerSweater.scale.set(1.04, 1, 0.76);
  innerSweater.position.set(0, 1.09, 0);
  upperBodyOffset.add(innerSweater);

  // Subtle ribbed sweater hem band
  const sweaterHem = makeMesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.165 : 0.19, isFemale ? 0.168 : 0.192, 0.045, 22)),
    innerTopMat
  );
  sweaterHem.scale.set(1.04, 1, 0.76);
  sweaterHem.position.set(0, 1.095, 0);
  upperBodyOffset.add(sweaterHem);

  // --- Long Open Audition Trench Coat (split open at front so inner sweater & jeans show clearly!) ---
  const showLongTrench = isStarterTrench || equipped.suit === 'suit_navy_captain';
  const coatOpenAngle = 0.54; // ~31° front opening around +Z
  const coatArcLen = Math.PI * 2 - coatOpenAngle;

  if (showLongTrench) {
    // Open upper coat body wrapping shoulders, chest sides, and back
    const upperCoatPoints = isFemale
      ? [
          new THREE.Vector2(0.175, 0.0),
          new THREE.Vector2(0.168, 0.16),
          new THREE.Vector2(0.198, 0.36),
          new THREE.Vector2(0.205, 0.5),
          new THREE.Vector2(0.185, 0.61),
          new THREE.Vector2(0.125, 0.65),
        ]
      : [
          new THREE.Vector2(0.198, 0.0),
          new THREE.Vector2(0.2, 0.16),
          new THREE.Vector2(0.226, 0.38),
          new THREE.Vector2(0.24, 0.52),
          new THREE.Vector2(0.215, 0.63),
          new THREE.Vector2(0.135, 0.66),
        ];
    const upperCoat = makeMesh(
      trackGeo(new THREE.LatheGeometry(upperCoatPoints, 28, coatOpenAngle * 0.5, coatArcLen)),
      jacketMat
    );
    upperCoat.scale.set(1.06, 1, 0.8);
    upperCoat.position.set(0, 1.09, 0);
    upperBodyOffset.add(upperCoat);

    // Open mid-thigh flared lower trench coat skirt (exposes dark jeans cleanly down center front!)
    const lowerCoatPoints = isFemale
      ? [
          new THREE.Vector2(0.245, 0.0), // flared mid-thigh hem
          new THREE.Vector2(0.222, 0.16),
          new THREE.Vector2(0.195, 0.34),
          new THREE.Vector2(0.175, 0.44),
        ]
      : [
          new THREE.Vector2(0.258, 0.0),
          new THREE.Vector2(0.236, 0.16),
          new THREE.Vector2(0.212, 0.34),
          new THREE.Vector2(0.198, 0.44),
        ];
    const lowerCoat = makeMesh(
      trackGeo(new THREE.LatheGeometry(lowerCoatPoints, 28, coatOpenAngle * 0.5, coatArcLen)),
      jacketMat
    );
    lowerCoat.scale.set(1.06, 1, 0.8);
    lowerCoat.position.set(0, 0.66, 0);
    upperBodyOffset.add(lowerCoat);

    // Clean vertical front coat edges + notched lapels framing the open V-collar
    const edgeRadius = isFemale ? 0.19 : 0.215;
    for (const side of [-1, 1] as const) {
      // Crisp notched coat lapel at chest
      const lapel = makeMesh(
        trackGeo(new THREE.BoxGeometry(0.056, 0.22, 0.022)),
        jacketMat
      );
      lapel.position.set(side * (isFemale ? 0.085 : 0.095), 1.61, isFemale ? 0.155 : 0.176);
      lapel.rotation.z = side * -0.26;
      lapel.rotation.y = side * 0.22;
      upperBodyOffset.add(lapel);

      const upperNotch = makeMesh(
        trackGeo(new THREE.BoxGeometry(0.048, 0.075, 0.024)),
        jacketMat
      );
      upperNotch.position.set(side * (isFemale ? 0.078 : 0.088), 1.71, isFemale ? 0.132 : 0.148);
      upperNotch.rotation.z = side * 0.32;
      upperNotch.rotation.y = side * 0.24;
      upperBodyOffset.add(upperNotch);
    }

    // 4 Round Coat Buttons neatly spaced down one front placket (Boy: viewer-left/-X; Girl: viewer-right/+X)
    const btnSide = isFemale ? 1 : -1;
    const btnGeo = trackGeo(new THREE.CylinderGeometry(0.017, 0.017, 0.01, 14));
    for (let b = 0; b < 4; b++) {
      const btnY = 1.46 - b * 0.165;
      const btnZ = isFemale ? 0.162 + b * 0.005 : 0.182 + b * 0.004;
      const btnX = btnSide * ((edgeRadius * 0.42) + b * 0.008);
      const btn = makeMesh(btnGeo, buttonMat, false, false);
      btn.rotation.x = Math.PI / 2;
      btn.position.set(btnX, btnY, btnZ);
      upperBodyOffset.add(btn);
    }

    // Back collar wrap around neck
    const backCollar = makeMesh(
      trackGeo(new THREE.TorusGeometry(isFemale ? 0.115 : 0.13, 0.024, 8, 18, Math.PI * 1.25)),
      jacketMat
    );
    backCollar.rotation.x = Math.PI / 2;
    backCollar.rotation.z = Math.PI * 0.875;
    backCollar.position.set(0, 1.745, -0.01);
    upperBodyOffset.add(backCollar);

    if (equipped.suit === 'suit_navy_captain') {
      // Navy Captain gold epaulettes & crisp tie
      const tie = makeMesh(trackGeo(new THREE.BoxGeometry(0.042, 0.28, 0.022)), darkMetalMat);
      tie.position.set(0, 1.54, isFemale ? 0.15 : 0.172);
      upperBodyOffset.add(tie);

      const epX = isFemale ? 0.205 : 0.235;
      for (const side of [-1, 1]) {
        const ep = makeMesh(trackGeo(new THREE.BoxGeometry(0.11, 0.026, 0.078)), darkMetalMat);
        ep.position.set(side * epX, 1.74, 0);
        ep.rotation.z = -side * 0.16;
        upperBodyOffset.add(ep);

        const stripe = makeMesh(trackGeo(new THREE.BoxGeometry(0.1, 0.016, 0.084)), goldMat);
        stripe.position.set(side * epX, 1.755, 0);
        stripe.rotation.z = -side * 0.16;
        upperBodyOffset.add(stripe);
      }
    }
  } else {
    // Sleek tailored jackets for Orange Test & Platinum Ace keeping identical slim Audition silhouette
    const sleekPoints = isFemale
      ? [
          new THREE.Vector2(0.172, 0.0),
          new THREE.Vector2(0.165, 0.15),
          new THREE.Vector2(0.195, 0.36),
          new THREE.Vector2(0.202, 0.5),
          new THREE.Vector2(0.182, 0.61),
          new THREE.Vector2(0.12, 0.65),
        ]
      : [
          new THREE.Vector2(0.195, 0.0),
          new THREE.Vector2(0.196, 0.16),
          new THREE.Vector2(0.222, 0.38),
          new THREE.Vector2(0.236, 0.52),
          new THREE.Vector2(0.21, 0.63),
          new THREE.Vector2(0.132, 0.66),
        ];
    const sleekTorso = makeMesh(trackGeo(new THREE.LatheGeometry(sleekPoints, 26)), jacketMat);
    sleekTorso.scale.set(1.06, 1, 0.78);
    sleekTorso.position.set(0, 1.09, 0);
    upperBodyOffset.add(sleekTorso);

    if (equipped.suit === 'suit_orange_test') {
      for (const side of [-1, 1]) {
        const strap = makeMesh(
          trackGeo(new THREE.BoxGeometry(0.048, 0.58, isFemale ? 0.32 : 0.38)),
          darkMetalMat
        );
        strap.position.set(side * (isFemale ? 0.115 : 0.132), 1.43, 0.005);
        upperBodyOffset.add(strap);
      }
      const chestReg = makeMesh(trackGeo(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 16)), chromeMat);
      chestReg.rotation.x = Math.PI / 2;
      chestReg.position.set(0, 1.49, isFemale ? 0.165 : 0.185);
      upperBodyOffset.add(chestReg);
    } else if (equipped.suit === 'suit_platinum_ace') {
      const armor = makeMesh(
        trackGeo(new THREE.BoxGeometry(isFemale ? 0.28 : 0.33, 0.3, 0.07)),
        jacketMat
      );
      armor.position.set(0, 1.5, isFemale ? 0.138 : 0.16);
      upperBodyOffset.add(armor);

      const coreMat = trackMat(
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0ea5e9,
          emissiveIntensity: 1.7,
          roughness: 0.15,
        })
      );
      const core = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.054, 0)), coreMat, false, false);
      core.position.set(0, 1.5, isFemale ? 0.18 : 0.205);
      upperBodyOffset.add(core);
    }
  }

  // Subtle Golden Pilot Wing Lapel Pin on chest
  const wingPinX = isFemale ? -0.105 : 0.115;
  const wingPinZ = isFemale ? 0.162 : 0.184;
  const wingBadge = makeMesh(trackGeo(new THREE.BoxGeometry(0.068, 0.02, 0.014)), goldMat, false, false);
  wingBadge.position.set(wingPinX, 1.58, wingPinZ);
  upperBodyOffset.add(wingBadge);
  const badgeStar = makeMesh(trackGeo(new THREE.CylinderGeometry(0.014, 0.014, 0.018, 6)), goldMat, false, false);
  badgeStar.rotation.x = Math.PI / 2;
  badgeStar.position.set(wingPinX, 1.58, wingPinZ + 0.004);
  upperBodyOffset.add(badgeStar);

  // ==================== 3. SLIM AUDITION ARMS, ELBOWS & 5-FINGER OPEN HANDS ====================
  const buildArm = (side: -1 | 1): { armPivot: THREE.Group; elbowPivot: THREE.Group } => {
    const armPivot = new THREE.Group();
    armPivot.position.set(side * (isFemale ? 0.228 : 0.258), 1.67, 0);

    const shoulder = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.06 : 0.068, 16, 14)),
      jacketMat
    );
    armPivot.add(shoulder);

    // Tapered sleek upper sleeve
    const upperArm = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.052 : 0.058, isFemale ? 0.046 : 0.052, 0.31, 14)),
      jacketMat
    );
    upperArm.position.set(side * 0.016, -0.165, 0);
    upperArm.rotation.z = side * 0.08;
    armPivot.add(upperArm);

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(side * 0.032, -0.325, 0.01);
    armPivot.add(elbowPivot);

    const elbowSphere = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.045 : 0.051, 12, 10)),
      jacketMat
    );
    elbowPivot.add(elbowSphere);

    // Tapered coat forearm sleeve
    const forearm = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.046 : 0.051, isFemale ? 0.041 : 0.046, 0.25, 14)),
      jacketMat
    );
    forearm.position.set(side * 0.005, -0.125, 0.022);
    forearm.rotation.x = -0.16;
    elbowPivot.add(forearm);

    // Tiny inner sweater sleeve cuff peeking out at wrist (matches reference!)
    const wristPeek = makeMesh(
      trackGeo(new THREE.CylinderGeometry(isFemale ? 0.035 : 0.039, isFemale ? 0.034 : 0.038, 0.045, 14)),
      cuffPeekMat
    );
    wristPeek.position.set(side * 0.007, -0.245, 0.042);
    wristPeek.rotation.x = -0.16;
    elbowPivot.add(wristPeek);

    // Sculpted Audition 5-Finger Open Hand (palm + splayed thumb + 4 slender tapered fingers)
    const handGroup = new THREE.Group();
    handGroup.position.set(side * 0.008, -0.29, 0.052);
    handGroup.rotation.y = side * -0.15;

    const handMat =
      equipped.suit === 'suit_platinum_ace' || equipped.suit === 'suit_orange_test'
        ? gloveMat
        : skinMat;

    const palm = makeMesh(
      trackGeo(new THREE.SphereGeometry(isFemale ? 0.039 : 0.043, 12, 10)),
      handMat
    );
    palm.scale.set(0.62, 1.08, 0.92);
    handGroup.add(palm);

    // 4 slender Audition fingers slightly fanned downward just like the photo
    const fingerSpecs = [
      { z: 0.024, y: -0.056, len: 0.044, rx: 0.14, rz: side * 0.08 }, // index
      { z: 0.008, y: -0.062, len: 0.05, rx: 0.04, rz: side * 0.04 }, // middle
      { z: -0.009, y: -0.058, len: 0.045, rx: -0.04, rz: side * 0.02 }, // ring
      { z: -0.024, y: -0.05, len: 0.036, rx: -0.12, rz: side * 0.01 }, // pinky
    ];
    for (const fs of fingerSpecs) {
      const finger = makeMesh(
        trackGeo(new THREE.CapsuleGeometry(isFemale ? 0.0075 : 0.0085, fs.len, 4, 8)),
        handMat
      );
      finger.position.set(side * 0.004, fs.y, fs.z);
      finger.rotation.x = fs.rx;
      finger.rotation.z = fs.rz;
      handGroup.add(finger);
    }

    // Distinct splayed thumb angled gracefully forward/inward
    const thumb = makeMesh(
      trackGeo(new THREE.CapsuleGeometry(isFemale ? 0.0085 : 0.0095, 0.032, 4, 8)),
      handMat
    );
    thumb.position.set(-side * 0.014, -0.024, 0.034);
    thumb.rotation.x = 0.58;
    thumb.rotation.z = side * 0.35;
    handGroup.add(thumb);

    elbowPivot.add(handGroup);
    return { armPivot, elbowPivot };
  };

  const leftBuiltArm = buildArm(-1);
  const rightBuiltArm = buildArm(1);
  const leftArm = leftBuiltArm.armPivot;
  const rightArm = rightBuiltArm.armPivot;
  const leftForearm = leftBuiltArm.elbowPivot;
  const rightForearm = rightBuiltArm.elbowPivot;
  upperBodyOffset.add(leftArm, rightArm);

  // ==================== 4. AUDITION KNOTTED NECKTIE SCARF OR AERO-CAPE ====================
  let scarfTail: THREE.Object3D | null = null;
  const isStarterScarf = !equipped.scarf || equipped.scarf === 'scarf_white';

  const scarfColors: Record<string, { main: number; trim: number; isCape?: boolean }> = {
    scarf_white: { main: isFemale ? 0x26201d : 0xeae8dc, trim: isFemale ? 0x3b312c : 0xd6d3c4 },
    scarf_crimson: { main: 0xdc2626, trim: 0xfb923c },
    scarf_gold: { main: 0xeab308, trim: 0xfef08a },
    scarf_aero_cape: { main: 0x1d4ed8, trim: 0x38bdf8, isCape: true },
  };
  const scarfSpec = scarfColors[equipped.scarf] || scarfColors.scarf_white;
  const scarfMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: scarfSpec.main,
      roughness: equipped.scarf === 'scarf_gold' ? 0.35 : 0.82,
      metalness: equipped.scarf === 'scarf_gold' ? 0.65 : 0.03,
      side: THREE.DoubleSide,
    })
  );

  if (scarfSpec.isCape) {
    const neckWrap = makeMesh(
      trackGeo(new THREE.TorusGeometry(isFemale ? 0.115 : 0.13, 0.034, 10, 22)),
      scarfMat
    );
    neckWrap.rotation.x = Math.PI / 2;
    neckWrap.position.set(0, 1.75, 0.005);
    upperBodyOffset.add(neckWrap);

    const capePivot = new THREE.Group();
    capePivot.position.set(0, 1.73, -0.17);

    const capeShape = new THREE.Shape();
    capeShape.moveTo(-0.24, 0);
    capeShape.lineTo(0.24, 0);
    capeShape.quadraticCurveTo(0.38, -0.56, 0.42, -1.08);
    capeShape.lineTo(-0.42, -1.08);
    capeShape.quadraticCurveTo(-0.38, -0.56, -0.24, 0);
    const capeGeo = trackGeo(
      new THREE.ExtrudeGeometry(capeShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.008,
        bevelSize: 0.008,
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
      const strip = makeMesh(trackGeo(new THREE.BoxGeometry(0.028, 1.04, 0.036)), trimGlowMat, false, false);
      strip.position.set(side * 0.32, -0.52, -0.06);
      strip.rotation.z = side * 0.16;
      strip.rotation.x = 0.16;
      capePivot.add(strip);
    }
    upperBodyOffset.add(capePivot);
    scarfTail = capePivot;
  } else if (isStarterScarf) {
    // Signature Audition Draped Knotted Necktie Scarf (Boy: cream; Girl: dark espresso!)
    const loopCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.072, 1.78, 0.02),
      new THREE.Vector3(-0.068, 1.72, 0.115),
      new THREE.Vector3(-0.024, 1.62, 0.155),
      new THREE.Vector3(0, 1.58, 0.162),
      new THREE.Vector3(0.024, 1.62, 0.155),
      new THREE.Vector3(0.068, 1.72, 0.115),
      new THREE.Vector3(0.072, 1.78, 0.02),
    ]);
    const loopGeo = trackGeo(new THREE.TubeGeometry(loopCurve, 18, 0.019, 8, false));
    loopGeo.scale(1, 1, 0.85);
    upperBodyOffset.add(makeMesh(loopGeo, scarfMat));

    // Scarf knot at upper chest
    const knot = makeMesh(trackGeo(new THREE.CylinderGeometry(0.026, 0.028, 0.048, 12)), scarfMat);
    knot.scale.set(1.0, 1, 0.72);
    knot.position.set(0, 1.575, isFemale ? 0.154 : 0.168);
    upperBodyOffset.add(knot);

    // Hanging tasseled tails animated gently via `scarfTail`
    const tailPivot = new THREE.Group();
    tailPivot.position.set(0, 1.56, isFemale ? 0.156 : 0.17);
    tailPivot.userData.isNecktie = true;

    const frontDrop = makeMesh(
      trackGeo(new THREE.BoxGeometry(0.038, 0.145, 0.015)),
      scarfMat
    );
    frontDrop.position.set(-0.004, -0.072, 0.004);
    frontDrop.rotation.z = -0.03;
    tailPivot.add(frontDrop);

    const backDrop = makeMesh(
      trackGeo(new THREE.BoxGeometry(0.034, 0.13, 0.012)),
      scarfMat
    );
    backDrop.position.set(0.01, -0.065, -0.005);
    backDrop.rotation.z = 0.07;
    tailPivot.add(backDrop);

    // Subtle fringed hem tips
    for (const fx of [-0.014, -0.004, 0.006]) {
      const fringe = makeMesh(trackGeo(new THREE.BoxGeometry(0.006, 0.026, 0.012)), scarfMat);
      fringe.position.set(fx, -0.152, 0.004);
      tailPivot.add(fringe);
    }

    upperBodyOffset.add(tailPivot);
    scarfTail = tailPivot;
  } else {
    // Crimson / Gold flowing pilot scarf
    const neckWrap = makeMesh(
      trackGeo(new THREE.TorusGeometry(isFemale ? 0.118 : 0.132, 0.036, 10, 22)),
      scarfMat
    );
    neckWrap.rotation.x = Math.PI / 2;
    neckWrap.position.set(0, 1.755, 0.008);
    upperBodyOffset.add(neckWrap);

    const tailPivot = new THREE.Group();
    tailPivot.position.set(-0.13, 1.74, -0.05);

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(-0.14, -0.08, -0.14),
      new THREE.Vector3(-0.27, -0.18, -0.3),
      new THREE.Vector3(-0.4, -0.12, -0.46),
    ]);
    const ribbonGeo = trackGeo(new THREE.TubeGeometry(curve, 16, 0.042, 8, false));
    ribbonGeo.scale(1, 0.42, 1.15);
    tailPivot.add(makeMesh(ribbonGeo, scarfMat));

    upperBodyOffset.add(tailPivot);
    scarfTail = tailPivot;
  }

  // ==================== 5. SLENDER NECK & AUDITION CLASSIC ANIME HEAD ====================
  const neck = makeMesh(
    trackGeo(new THREE.CylinderGeometry(isFemale ? 0.06 : 0.07, isFemale ? 0.068 : 0.08, 0.165, 16)),
    skinMat
  );
  neck.position.set(0, 1.815, 0);
  upperBodyOffset.add(neck);

  // Expressive Audition oval/heart-shaped face centered at y = 2.13
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 2.13, 0);
  upperBodyOffset.add(headGroup);

  // Sculpted Anime Lathe Head: soft tapered chin, smooth slim cheeks, clean oval cranium
  const headProfile = isFemale
    ? [
        new THREE.Vector2(0.0, -0.292),
        new THREE.Vector2(0.095, -0.272),
        new THREE.Vector2(0.205, -0.188),
        new THREE.Vector2(0.276, -0.06),
        new THREE.Vector2(0.294, 0.065),
        new THREE.Vector2(0.28, 0.195),
        new THREE.Vector2(0.185, 0.295),
        new THREE.Vector2(0.0, 0.328),
      ]
    : [
        new THREE.Vector2(0.0, -0.296),
        new THREE.Vector2(0.102, -0.276),
        new THREE.Vector2(0.214, -0.188),
        new THREE.Vector2(0.284, -0.055),
        new THREE.Vector2(0.3, 0.07),
        new THREE.Vector2(0.286, 0.2),
        new THREE.Vector2(0.192, 0.3),
        new THREE.Vector2(0.0, 0.334),
      ];
  const headGeo = trackGeo(new THREE.LatheGeometry(headProfile, 32));
  const headMesh = makeMesh(headGeo, skinMat);
  headMesh.scale.set(isFemale ? 0.98 : 1.0, 1.0, 0.91);
  headGroup.add(headMesh);

  // Neat close-set Audition ears
  const earGeo = trackGeo(new THREE.SphereGeometry(isFemale ? 0.052 : 0.056, 12, 10));
  for (const side of [-1, 1]) {
    const ear = makeMesh(earGeo, skinMat);
    ear.scale.set(0.45, 1.02, 0.68);
    ear.position.set(side * (isFemale ? 0.282 : 0.292), -0.042, -0.015);
    headGroup.add(ear);
  }

  // Subtle delicate nose tip
  const nose = makeMesh(trackGeo(new THREE.SphereGeometry(0.015, 10, 8)), skinMat);
  nose.scale.set(0.85, 1.1, 0.9);
  nose.position.set(0, -0.068, isFemale ? 0.258 : 0.266);
  headGroup.add(nose);

  // ==================== AUDITION CERULEAN-TEAL ANIME EYES & SOFT BLUSH ====================
  const eyePatchGeoL = trackGeo(new THREE.SphereGeometry(isFemale ? 0.112 : 0.106, 18, 16, 0, Math.PI, 0, Math.PI));
  const eyePatchGeoR = trackGeo(new THREE.SphereGeometry(isFemale ? 0.112 : 0.106, 18, 16, 0, Math.PI, 0, Math.PI));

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
  const blushPlaneGeo = trackGeo(new THREE.PlaneGeometry(0.095, 0.068));
  const eyePatches: THREE.Object3D[] = [];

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
    eyePatch.rotation.y = side * (isFemale ? 0.38 : 0.37);
    eyePatch.position.set(side * (isFemale ? 0.108 : 0.112), 0.004, isFemale ? 0.2 : 0.207);
    const baseEyeScaleY = isFemale ? 0.92 : 0.88;
    eyePatch.scale.set(isFemale ? 0.86 : 0.88, baseEyeScaleY, 0.42);
    eyePatch.userData.baseScaleY = baseEyeScaleY;
    headGroup.add(eyePatch);
    eyePatches.push(eyePatch);

    // Clean arched thin Audition eyebrows clearly above eyes
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.06, isFemale ? 0.116 : 0.108, isFemale ? 0.258 : 0.265),
      new THREE.Vector3(side * 0.114, isFemale ? 0.132 : 0.12, isFemale ? 0.244 : 0.251),
      new THREE.Vector3(side * 0.168, isFemale ? 0.11 : 0.104, isFemale ? 0.217 : 0.223),
    ]);
    const browMesh = makeMesh(
      trackGeo(new THREE.TubeGeometry(browCurve, 10, isFemale ? 0.0065 : 0.0085, 6, false)),
      hairMat,
      false,
      false
    );
    headGroup.add(browMesh);

    // Soft subtle cheek shading flush on lower cheeks
    const blush = makeMesh(blushPlaneGeo, blushDecalMat, false, false);
    blush.position.set(side * 0.155, -0.1, isFemale ? 0.184 : 0.19);
    blush.rotation.y = side * 0.62;
    blush.renderOrder = 2;
    headGroup.add(blush);
  }

  // Delicate gentle Audition natural smile line (subtle soft curve, seated cleanly on chin skin)
  const smileCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.04, -0.148, isFemale ? 0.21 : 0.218),
    new THREE.Vector3(0, -0.158, isFemale ? 0.216 : 0.224),
    new THREE.Vector3(0.04, -0.148, isFemale ? 0.21 : 0.218),
  ]);
  const mouthLine = makeMesh(
    trackGeo(new THREE.TubeGeometry(smileCurve, 12, 0.0052, 6, false)),
    lipMat,
    false,
    false
  );
  headGroup.add(mouthLine);

  // ==================== 6. REFERENCE-MATCHED AUDITION HAIRSTYLES (NON-OVERLAPPING) ====================
  let ponytail: THREE.Object3D | null = null;
  const isFullShellHelmet = equipped.helmet === 'helmet_jet' || equipped.helmet === 'helmet_astro';
  const headScaleX = isFemale ? 0.98 : 1.0;
  const headScaleZ = 0.91;

  if (!isFullShellHelmet) {
    // Upper crown scalp cap hugging strictly above the forehead hairline (y >= 0.218) so it never clips brows or pokes hats
    const crownCapProfile = isFemale
      ? [
          new THREE.Vector2(0.278, 0.218),
          new THREE.Vector2(0.262, 0.258),
          new THREE.Vector2(0.204, 0.304),
          new THREE.Vector2(0.0, 0.338),
        ]
      : [
          new THREE.Vector2(0.282, 0.22),
          new THREE.Vector2(0.266, 0.262),
          new THREE.Vector2(0.208, 0.308),
          new THREE.Vector2(0.0, 0.344),
        ];
    const crownCap = makeMesh(trackGeo(new THREE.LatheGeometry(crownCapProfile, 28)), hairMat);
    crownCap.scale.set(headScaleX, 1.0, headScaleZ);
    headGroup.add(crownCap);

    // Back-of-head hair shell strictly spanning phi = [0.96*PI .. 2.04*PI] centered at 1.5*PI (-Z back!)
    // Never enters the front (+Z) face/eye/cheek hemisphere!
    const backHairShell = makeMesh(
      trackGeo(
        new THREE.SphereGeometry(
          0.294,
          24,
          18,
          Math.PI * 0.96,
          Math.PI * 1.08,
          Math.PI * 0.24,
          isFemale ? Math.PI * 0.58 : Math.PI * 0.45
        )
      ),
      hairMat
    );
    backHairShell.scale.set(headScaleX * 1.01, 1.0, headScaleZ * 1.03);
    backHairShell.position.set(0, 0.0, -0.018);
    headGroup.add(backHairShell);
  } else {
    // Sleek close-fitting inner nape liner tucked cleanly inside full-shell flight helmets
    const innerNapeShell = makeMesh(
      trackGeo(
        new THREE.SphereGeometry(
          0.285,
          20,
          14,
          Math.PI * 1.05,
          Math.PI * 0.9,
          Math.PI * 0.45,
          Math.PI * 0.32
        )
      ),
      hairMat
    );
    innerNapeShell.scale.set(headScaleX, 1.0, headScaleZ);
    innerNapeShell.position.set(0, -0.02, -0.018);
    headGroup.add(innerNapeShell);
  }

  if (isFemale) {
    if (!isFullShellHelmet) {
      // Clean Center-Parted Curtain Bangs: single sculpted sweep per side + slim upper highlight layered above
      for (const side of [-1, 1] as const) {
        const outerCurtain = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(side * 0.018, 0.244, 0.236),
                new THREE.Vector3(side * 0.132, 0.204, 0.236),
                new THREE.Vector3(side * 0.238, 0.118, 0.184),
                new THREE.Vector3(side * 0.292, -0.008, 0.088),
              ],
              0.036,
              0.42
            )
          ),
          hairMat
        );
        headGroup.add(outerCurtain);

        const templeRibbon = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(side * 0.038, 0.258, 0.222),
                new THREE.Vector3(side * 0.16, 0.222, 0.208),
                new THREE.Vector3(side * 0.258, 0.138, 0.142),
                new THREE.Vector3(side * 0.296, 0.028, 0.056),
              ],
              0.024,
              0.38
            )
          ),
          hairAccentMat
        );
        headGroup.add(templeRibbon);
      }

      // Chin-Length Wavy Bob Curls neatly spaced along outer jaw & nape (no collision with curtain bangs or ears)
      const bobCurlsGroup = new THREE.Group();
      bobCurlsGroup.position.set(0, -0.015, -0.02);

      for (const side of [-1, 1] as const) {
        const bobWaveFront = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(side * 0.282, 0.055, 0.035),
                new THREE.Vector3(side * 0.302, -0.08, 0.04),
                new THREE.Vector3(side * 0.308, -0.2, 0.034),
                new THREE.Vector3(side * 0.334, -0.275, 0.054),
              ],
              0.052,
              0.46
            )
          ),
          hairMat
        );
        bobCurlsGroup.add(bobWaveFront);

        const bobWaveMid = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(side * 0.248, 0.05, -0.095),
                new THREE.Vector3(side * 0.276, -0.1, -0.115),
                new THREE.Vector3(side * 0.28, -0.22, -0.095),
                new THREE.Vector3(side * 0.248, -0.29, -0.052),
              ],
              0.052,
              0.4
            )
          ),
          hairAccentMat
        );
        bobCurlsGroup.add(bobWaveMid);
      }

      // Back nape wavy bob curls evenly spaced behind -Z
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.34;
        const rearCurl = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(Math.sin(a) * 0.23, -0.05, -0.23 * Math.cos(a)),
                new THREE.Vector3(Math.sin(a) * 0.258, -0.175, -0.258 * Math.cos(a)),
                new THREE.Vector3(Math.sin(a) * 0.268, -0.272, -0.23 * Math.cos(a)),
              ],
              0.048,
              0.44
            )
          ),
          i % 2 === 0 ? hairMat : hairAccentMat
        );
        bobCurlsGroup.add(rearCurl);
      }

      headGroup.add(bobCurlsGroup);
      ponytail = bobCurlsGroup;
    } else {
      // Subtle tucked chin-corner wisps visible cleanly below flight-helmet cheek pads
      for (const side of [-1, 1] as const) {
        const cheekWisp = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(side * 0.268, -0.075, 0.068),
                new THREE.Vector3(side * 0.254, -0.175, 0.078),
                new THREE.Vector3(side * 0.228, -0.245, 0.092),
              ],
              0.026,
              0.28
            )
          ),
          hairMat
        );
        headGroup.add(cheekWisp);
      }
    }
  } else {
    // Male Pilot: Short Neat Textured Chestnut Hair (spaced locks, zero overlap with brow/beret/eyewear)
    if (!isFullShellHelmet) {
      for (let i = -3; i <= 3; i++) {
        const angle = i * 0.185;
        const rx = 0.284;
        const rz = 0.26;
        const x = Math.sin(angle) * rx;
        const z = Math.cos(angle) * rz;
        const drop = 0.05 + ((i * i) % 2) * 0.01;
        const microBang = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(x * 0.96, 0.232, z * 0.96),
                new THREE.Vector3(x, 0.206, z + 0.008),
                new THREE.Vector3(x * 1.02, 0.206 - drop, z + 0.006),
              ],
              0.02,
              0.24,
              8,
              6
            )
          ),
          i % 2 === 0 ? hairMat : hairAccentMat
        );
        headGroup.add(microBang);
      }

      // Neat short tapered sideburns tucked right in front of ears (inside temple-arm line)
      for (const side of [-1, 1] as const) {
        const sideburn = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(side * 0.272, 0.125, 0.052),
                new THREE.Vector3(side * 0.278, 0.035, 0.048),
                new THREE.Vector3(side * 0.268, -0.05, 0.035),
              ],
              0.02,
              0.2
            )
          ),
          hairMat
        );
        headGroup.add(sideburn);
      }

      // Clean cropped back nape hair strictly behind -Z
      for (let i = -2; i <= 2; i++) {
        const angle = i * 0.34;
        const nape = makeMesh(
          trackGeo(
            buildTaperedHairStrand(
              [
                new THREE.Vector3(Math.sin(angle) * 0.24, -0.03, -0.24 * Math.cos(angle)),
                new THREE.Vector3(Math.sin(angle) * 0.244, -0.135, -0.24 * Math.cos(angle)),
                new THREE.Vector3(Math.sin(angle) * 0.212, -0.195, -0.212 * Math.cos(angle)),
              ],
              0.034,
              0.28
            )
          ),
          hairMat
        );
        headGroup.add(nape);
      }
    }
  }

  // ==================== 7. INTERCHANGEABLE 3D HELMETS / AUDITION BERET (CLEAR OF HAIR & EYES) ====================
  if (equipped.helmet === 'helmet_cadet') {
    // Dark Espresso Knitted Audition Beret sized cleanly outside the crown cap so hair never pokes through
    const beretMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x261d1a,
        roughness: 0.86,
        metalness: 0.02,
      })
    );
    const beretRibMat = trackMat(
      new THREE.MeshStandardMaterial({
        color: 0x1c1513,
        roughness: 0.9,
        metalness: 0.02,
      })
    );

    const beretGroup = new THREE.Group();
    if (isFemale) {
      beretGroup.position.set(0.022, 0.22, -0.032);
      beretGroup.rotation.set(-0.12, 0.06, -0.2);
    } else {
      beretGroup.position.set(0, 0.23, -0.032);
      beretGroup.rotation.set(-0.14, 0, 0);
    }

    // Snug ribbed beret band clearing crown hair cap cleanly
    const beretBand = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.296, 0.29, 0.062, 26)),
      beretRibMat
    );
    beretBand.scale.set(1.01, 1.0, 0.95);
    beretGroup.add(beretBand);

    // Soft puffy knitted beret crown clearing skull top (y = +0.235 local -> > 0.44 world head)
    const beretCrownPoints = [
      new THREE.Vector2(0.292, 0.018),
      new THREE.Vector2(0.344, 0.078),
      new THREE.Vector2(0.33, 0.155),
      new THREE.Vector2(0.238, 0.218),
      new THREE.Vector2(0.0, 0.242),
    ];
    const beretCrown = makeMesh(
      trackGeo(new THREE.LatheGeometry(beretCrownPoints, 28)),
      beretMat
    );
    beretCrown.scale.set(1.01, 0.9, 0.96);
    beretGroup.add(beretCrown);

    // Subtle brass pilot wing emblem seated flush on the front beret rim
    const beretPin = makeMesh(trackGeo(new THREE.BoxGeometry(0.048, 0.016, 0.012)), goldMat, false, false);
    beretPin.position.set(isFemale ? -0.155 : 0.155, 0.042, 0.264);
    beretPin.rotation.y = isFemale ? -0.46 : 0.46;
    beretGroup.add(beretPin);

    headGroup.add(beretGroup);
  } else if (equipped.helmet === 'helmet_captain') {
    const capNavyMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0x132743, roughness: 0.62, metalness: 0.08 })
    );
    const visorGlossMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0x090e18, roughness: 0.1, metalness: 0.15, clearcoat: 1.0 })
    );

    const band = makeMesh(trackGeo(new THREE.CylinderGeometry(0.304, 0.296, 0.1, 26)), capNavyMat);
    band.scale.set(1.01, 1.0, 0.94);
    band.position.set(0, 0.258, -0.016);
    headGroup.add(band);

    const crown = makeMesh(trackGeo(new THREE.CylinderGeometry(0.358, 0.304, 0.125, 26)), capNavyMat);
    crown.scale.set(1.01, 1.0, 0.94);
    crown.position.set(0, 0.354, -0.032);
    headGroup.add(crown);

    const goldStrap = makeMesh(trackGeo(new THREE.TorusGeometry(0.304, 0.014, 8, 28)), goldMat);
    goldStrap.rotation.x = Math.PI / 2;
    goldStrap.scale.set(1.01, 0.94, 1.0);
    goldStrap.position.set(0, 0.214, -0.016);
    headGroup.add(goldStrap);

    // Visor peak angled cleanly forward above eyebrows (y = 0.145..0.205, clear of eye-level glasses)
    const brim = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.275, 0.275, 0.018, 22, 1, false, -Math.PI * 0.34, Math.PI * 0.68)),
      visorGlossMat
    );
    brim.position.set(0, 0.206, 0.088);
    brim.rotation.x = 0.22;
    headGroup.add(brim);

    const crest = makeMesh(trackGeo(new THREE.OctahedronGeometry(0.052, 0)), goldMat);
    crest.scale.set(1.5, 0.9, 0.38);
    crest.position.set(0, 0.292, 0.282);
    headGroup.add(crest);
  } else if (equipped.helmet === 'helmet_jet') {
    const shellMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf1f5f9,
        roughness: 0.14,
        metalness: 0.15,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        side: THREE.DoubleSide,
      })
    );
    const orangeStripeMat = trackMat(
      new THREE.MeshPhysicalMaterial({ color: 0xff6b00, roughness: 0.2, metalness: 0.1, clearcoat: 0.8 })
    );

    // Open-face flight helmet: rear/side protective shell + upper brow dome (y >= 0.22 in front, leaves face & goggles 100% open)
    const rearSideShell = makeMesh(
      trackGeo(
        new THREE.SphereGeometry(0.326, 28, 22, Math.PI * 0.85, Math.PI * 1.3, 0, Math.PI * 0.68)
      ),
      shellMat
    );
    rearSideShell.scale.set(1.0, 1.02, 0.95);
    rearSideShell.position.set(0, 0.028, -0.022);
    headGroup.add(rearSideShell);

    const frontBrowCap = makeMesh(
      trackGeo(
        new THREE.SphereGeometry(0.326, 24, 12, Math.PI * 0.15, Math.PI * 0.7, 0, Math.PI * 0.3)
      ),
      shellMat
    );
    frontBrowCap.scale.set(1.0, 1.02, 0.95);
    frontBrowCap.position.set(0, 0.028, -0.022);
    headGroup.add(frontBrowCap);

    // Padded intercom ear cups
    for (const side of [-1, 1] as const) {
      const earPod = makeMesh(trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.045, 16)), darkMetalMat);
      earPod.rotation.z = Math.PI / 2;
      earPod.position.set(side * 0.314, -0.02, -0.022);
      headGroup.add(earPod);
    }

    // Contoured crown racing stripe curving smoothly along top skull
    const stripeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.235, 0.228),
      new THREE.Vector3(0, 0.352, 0.06),
      new THREE.Vector3(0, 0.332, -0.175),
      new THREE.Vector3(0, 0.17, -0.315),
    ]);
    const stripe = makeMesh(trackGeo(new THREE.TubeGeometry(stripeCurve, 20, 0.028, 8, false)), orangeStripeMat);
    stripe.scale.set(1.35, 0.55, 1.0);
    headGroup.add(stripe);

    const boomCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.315, -0.03, 0.0),
      new THREE.Vector3(-0.295, -0.105, 0.175),
      new THREE.Vector3(-0.082, -0.142, 0.278),
    ]);
    const boom = makeMesh(trackGeo(new THREE.TubeGeometry(boomCurve, 12, 0.011, 6, false)), darkMetalMat);
    headGroup.add(boom);
  } else if (equipped.helmet === 'helmet_astro') {
    const obsidianMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x0f172a,
        roughness: 0.15,
        metalness: 0.65,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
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

    // Open-face command helmet shell leaving facial zone (y <= 0.22 in front) completely unobstructed
    const rearSideShell = makeMesh(
      trackGeo(
        new THREE.SphereGeometry(0.332, 28, 22, Math.PI * 0.84, Math.PI * 1.32, 0, Math.PI * 0.66)
      ),
      obsidianMat
    );
    rearSideShell.scale.set(1.0, 1.02, 0.95);
    rearSideShell.position.set(0, 0.03, -0.022);
    headGroup.add(rearSideShell);

    const frontBrowCap = makeMesh(
      trackGeo(
        new THREE.SphereGeometry(0.332, 24, 12, Math.PI * 0.16, Math.PI * 0.68, 0, Math.PI * 0.29)
      ),
      obsidianMat
    );
    frontBrowCap.scale.set(1.0, 1.02, 0.95);
    frontBrowCap.position.set(0, 0.03, -0.022);
    headGroup.add(frontBrowCap);

    for (const side of [-1, 1] as const) {
      const earPod = makeMesh(trackGeo(new THREE.CylinderGeometry(0.082, 0.082, 0.044, 16)), darkMetalMat);
      earPod.rotation.z = Math.PI / 2;
      earPod.position.set(side * 0.318, -0.02, -0.022);
      headGroup.add(earPod);

      const fin = makeMesh(trackGeo(new THREE.BoxGeometry(0.028, 0.19, 0.095)), goldMat);
      fin.position.set(side * 0.33, 0.18, -0.07);
      fin.rotation.x = -0.35;
      headGroup.add(fin);
    }

    const halo = makeMesh(trackGeo(new THREE.TorusGeometry(0.36, 0.014, 10, 36)), haloMat, false, false);
    halo.rotation.x = Math.PI / 2 - 0.16;
    halo.position.set(0, 0.405, -0.02);
    headGroup.add(halo);
  }

  // ==================== 8. INTERCHANGEABLE 3D GOGGLES / VISORS (EYE-LEVEL, ZERO OVERLAP) ====================
  if (equipped.goggles === 'goggles_classic') {
    // Sleek round antique-brass classic pilot glasses seated cleanly at eye level (translucent cyan glass so Audition eyes stay crisp)
    const classicLensMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0x7dd3fc,
        roughness: 0.06,
        metalness: 0.1,
        transparent: true,
        opacity: 0.28,
        depthWrite: false,
        clearcoat: 1.0,
      })
    );

    for (const side of [-1, 1] as const) {
      const eyeFrameGroup = new THREE.Group();
      eyeFrameGroup.position.set(side * 0.108, 0.004, 0.286);
      eyeFrameGroup.rotation.y = side * 0.2;

      const rim = makeMesh(trackGeo(new THREE.TorusGeometry(0.065, 0.007, 10, 26)), goldMat);
      eyeFrameGroup.add(rim);

      // Thin glass cylinder strictly thinner than torus tube (0.004 vs 0.014) -> zero Z-fighting
      const lens = makeMesh(trackGeo(new THREE.CylinderGeometry(0.061, 0.061, 0.004, 24)), classicLensMat, false, false);
      lens.rotation.x = Math.PI / 2;
      lens.renderOrder = 3;
      eyeFrameGroup.add(lens);

      headGroup.add(eyeFrameGroup);

      // Slim brass temple arm resting neatly over ear (outside male sideburns, inside full-shell helmet)
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.17, 0.012, 0.27),
        new THREE.Vector3(side * 0.278, 0.01, 0.155),
        new THREE.Vector3(side * 0.284, -0.006, 0.004),
      ]);
      headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(armCurve, 12, 0.0048, 6, false)), goldMat));
    }

    // Arched brass nose bridge connecting both rims cleanly ahead of nose
    const bridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.046, 0.008, 0.292),
      new THREE.Vector3(0, 0.017, 0.299),
      new THREE.Vector3(0.046, 0.008, 0.292),
    ]);
    headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(bridgeCurve, 10, 0.0055, 6, false)), goldMat));
  } else if (equipped.goggles === 'goggles_aviator_gold') {
    const mirrorGoldMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xf59e0b,
        metalness: 0.86,
        roughness: 0.08,
        clearcoat: 1.0,
      })
    );

    for (const side of [-1, 1] as const) {
      const avGroup = new THREE.Group();
      avGroup.position.set(side * 0.108, -0.002, 0.288);
      avGroup.rotation.y = side * 0.2;

      const lensShape = makeAviatorLensShape(side);
      const lensGeo = trackGeo(
        new THREE.ExtrudeGeometry(lensShape, {
          depth: 0.003,
          bevelEnabled: false,
          curveSegments: 14,
        })
      );
      lensGeo.translate(0, 0, -0.0015);
      const lens = makeMesh(lensGeo, mirrorGoldMat);
      avGroup.add(lens);

      // Perimeter gold rim built from exact shape outline -> hugs edge with zero coplanar overlap
      const perimeterPts = lensShape.getPoints(28).map((p) => new THREE.Vector3(p.x, p.y, 0));
      const rimCurve = new THREE.CatmullRomCurve3(perimeterPts, true);
      const rim = makeMesh(trackGeo(new THREE.TubeGeometry(rimCurve, 36, 0.006, 8, true)), goldMat);
      avGroup.add(rim);

      headGroup.add(avGroup);

      // Slim gold temple arm back to ear
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.168, 0.022, 0.27),
        new THREE.Vector3(side * 0.278, 0.014, 0.155),
        new THREE.Vector3(side * 0.284, -0.006, 0.004),
      ]);
      headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(armCurve, 12, 0.0048, 6, false)), goldMat));
    }

    // Classic double aviator bridge (curved brow bar + lower nose bridge)
    const browBarCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.092, 0.044, 0.285),
      new THREE.Vector3(0, 0.052, 0.301),
      new THREE.Vector3(0.092, 0.044, 0.285),
    ]);
    headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(browBarCurve, 12, 0.0052, 6, false)), goldMat));

    const noseBridgeCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.054, 0.014, 0.294),
      new THREE.Vector3(0, 0.019, 0.3),
      new THREE.Vector3(0.054, 0.014, 0.294),
    ]);
    headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(noseBridgeCurve, 10, 0.0048, 6, false)), goldMat));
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
    const visorArc = Math.PI * 0.68;
    const visor = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.308, 0.302, 0.112, 32, 1, true, -visorArc / 2, visorArc)),
      hudMat,
      false,
      false
    );
    visor.position.set(0, 0.008, 0.008);
    visor.renderOrder = 4;
    headGroup.add(visor);

    // Top & bottom curved chrome rails sitting cleanly on visor edges (not cutting through face/glass)
    const topRail = makeMesh(
      trackGeo(new THREE.TorusGeometry(0.309, 0.0075, 8, 32, visorArc)),
      chromeMat
    );
    topRail.rotation.set(Math.PI / 2, 0, Math.PI / 2 - visorArc / 2);
    topRail.position.set(0, 0.066, 0.008);
    headGroup.add(topRail);

    const botRail = makeMesh(
      trackGeo(new THREE.TorusGeometry(0.303, 0.0055, 8, 32, visorArc)),
      chromeMat
    );
    botRail.rotation.set(Math.PI / 2, 0, Math.PI / 2 - visorArc / 2);
    botRail.position.set(0, -0.05, 0.008);
    headGroup.add(botRail);

    for (const side of [-1, 1] as const) {
      const hingeArm = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.27, 0.02, 0.155),
        new THREE.Vector3(side * 0.284, 0.004, 0.0),
      ]);
      headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(hingeArm, 8, 0.0065, 6, false)), chromeMat));
    }
  } else if (equipped.goggles === 'goggles_solar_visor') {
    const solarMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        color: 0xff6b00,
        emissive: 0xea580c,
        emissiveIntensity: 0.55,
        roughness: 0.06,
        metalness: 0.75,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      })
    );
    const visorArc = Math.PI * 0.72;
    const visor = makeMesh(
      trackGeo(new THREE.CylinderGeometry(0.312, 0.304, 0.118, 32, 1, true, -visorArc / 2, visorArc)),
      solarMat
    );
    visor.position.set(0, 0.008, 0.008);
    headGroup.add(visor);

    // Contoured curved gold brow frame matching cylinder arc (zero protruding flat box corners)
    const browRail = makeMesh(
      trackGeo(new THREE.TorusGeometry(0.314, 0.01, 10, 32, visorArc)),
      goldMat
    );
    browRail.rotation.set(Math.PI / 2, 0, Math.PI / 2 - visorArc / 2);
    browRail.position.set(0, 0.07, 0.008);
    headGroup.add(browRail);

    for (const side of [-1, 1] as const) {
      const hingeArm = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.282, 0.022, 0.138),
        new THREE.Vector3(side * 0.288, 0.004, 0.0),
      ]);
      headGroup.add(makeMesh(trackGeo(new THREE.TubeGeometry(hingeArm, 8, 0.007, 6, false)), goldMat));
    }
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
    const pack = makeMesh(trackGeo(new THREE.BoxGeometry(0.34, 0.44, 0.17)), canvasMat);
    pack.position.set(0, 1.44, -0.25);
    upperBodyOffset.add(pack);

    for (const yOff of [1.31, 1.55]) {
      const strap = makeMesh(trackGeo(new THREE.BoxGeometry(0.37, 0.044, 0.19)), bootLeatherMat);
      strap.position.set(0, yOff, -0.25);
      upperBodyOffset.add(strap);
    }
    const ring = makeMesh(trackGeo(new THREE.TorusGeometry(0.045, 0.012, 8, 16)), goldMat);
    ring.position.set(0.11, 1.6, -0.34);
    upperBodyOffset.add(ring);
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

    const bridge = makeMesh(trackGeo(new THREE.BoxGeometry(0.34, 0.28, 0.11)), darkMetalMat);
    bridge.position.set(0, 1.47, -0.24);
    upperBodyOffset.add(bridge);

    for (const side of [-1, 1]) {
      const pod = makeMesh(trackGeo(new THREE.CylinderGeometry(0.088, 0.1, 0.46, 18)), titaniumMat);
      pod.position.set(side * 0.16, 1.46, -0.3);
      upperBodyOffset.add(pod);

      const cap = makeMesh(trackGeo(new THREE.SphereGeometry(0.088, 16, 12)), darkMetalMat);
      cap.position.set(side * 0.16, 1.69, -0.3);
      upperBodyOffset.add(cap);

      const nozzle = makeMesh(trackGeo(new THREE.CylinderGeometry(0.06, 0.09, 0.11, 16)), darkMetalMat);
      nozzle.position.set(side * 0.16, 1.18, -0.3);
      upperBodyOffset.add(nozzle);

      const flame = makeMesh(trackGeo(new THREE.ConeGeometry(0.07, 0.22, 14)), flameMat, false, false);
      flame.rotation.x = Math.PI;
      flame.position.set(side * 0.16, 1.02, -0.3);
      upperBodyOffset.add(flame);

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

    const mount = makeMesh(trackGeo(new THREE.BoxGeometry(0.22, 0.28, 0.11)), darkMetalMat);
    mount.position.set(0, 1.5, -0.23);
    upperBodyOffset.add(mount);

    const primaryBladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(makeRoundedWingShape(0.88, 0.24, 0.09), {
        depth: 0.032,
        bevelEnabled: true,
        bevelThickness: 0.01,
        bevelSize: 0.01,
      })
    );
    const lowerBladeGeo = trackGeo(
      new THREE.ExtrudeGeometry(makeRoundedWingShape(0.62, 0.16, 0.06), {
        depth: 0.026,
        bevelEnabled: true,
        bevelThickness: 0.009,
        bevelSize: 0.009,
      })
    );

    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.095, 1.54, -0.28);

      const upper = makeMesh(primaryBladeGeo, wingMetalMat);
      upper.scale.x = side;
      upper.rotation.z = side * 0.28;
      upper.rotation.y = -side * 0.24;
      wingPivot.add(upper);

      const lower = makeMesh(lowerBladeGeo, wingMetalMat);
      lower.scale.x = side;
      lower.position.set(0, -0.16, -0.02);
      lower.rotation.z = side * -0.08;
      lower.rotation.y = -side * 0.2;
      wingPivot.add(lower);

      const tipLight = makeMesh(trackGeo(new THREE.SphereGeometry(0.04, 12, 10)), strobeMat, false, false);
      tipLight.position.set(side * 0.84, 0.26, 0.18);
      wingPivot.add(tipLight);

      upperBodyOffset.add(wingPivot);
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
      companionOrbit.position.set(0, 1.82, 0);
      root.add(companionOrbit);

      const petRoot = new THREE.Group();
      petRoot.position.set(1.05, 0.22, 0.15);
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
    upperBodyGroup,
    headGroup,
    leftArm,
    rightArm,
    leftForearm,
    rightForearm,
    leftLeg,
    rightLeg,
    eyePatches,
    isFemale,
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
