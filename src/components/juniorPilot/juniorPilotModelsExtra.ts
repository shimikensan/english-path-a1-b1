import * as THREE from 'three';
import type { JuniorPilotWordItem } from '../../data/juniorPilotCurriculum';

function mat(
  color: number,
  extra: THREE.MeshStandardMaterialParameters = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.34,
    metalness: 0.08,
    ...extra,
  });
}

function addFriendlyEyes(
  parent: THREE.Object3D,
  opts: { y?: number; z?: number; spacing?: number; size?: number } = {}
) {
  const { y = 0.12, z = 0.65, spacing = 0.24, size = 0.095 } = opts;
  const eyeMat = mat(0x1e293b, { roughness: 0.14 });
  const shineMat = mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.55 });
  const blushMat = mat(0xff8fab, { roughness: 0.55 });

  [-1, 1].forEach((dir) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 14), eyeMat);
    eye.position.set(dir * spacing, y, z);
    parent.add(eye);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(size * 0.36, 10, 10), shineMat);
    shine.position.set(dir * spacing + size * 0.28, y + size * 0.28, z + size * 0.78);
    parent.add(shine);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(size * 0.65, 10, 10), blushMat);
    blush.scale.set(1.3, 0.7, 0.5);
    blush.position.set(dir * (spacing + size * 1.15), y - size * 1.05, z - 0.04);
    parent.add(blush);
  });
}

function createRoundedFaceTexture(drawFn: (ctx: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    drawFn(ctx, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function hexToCss(hex: number): string {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

/**
 * 3D Montessori Alphabet Toy Cube (A–Z) with crisp painted front/back letter faces,
 * chamfered frame rails, and a floating golden phonics star on top.
 */
function buildAlphabetBlock3D(item: JuniorPilotWordItem): THREE.Group {
  const g = new THREE.Group();
  const accent = item.accentHex ?? 0x38bdf8;
  const accentCss = hexToCss(accent);
  const upper = (item.letterChar || item.word[0] || 'A').toUpperCase();
  const lower = upper.toLowerCase();
  const keyword = item.phonicsKeyword || '';

  const faceTex = createRoundedFaceTexture((ctx, s) => {
    ctx.fillStyle = '#fffdf7';
    ctx.fillRect(0, 0, s, s);

    // Colorful border frame
    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 34;
    ctx.strokeRect(22, 22, s - 44, s - 44);

    // Subtle inner tint
    ctx.fillStyle = `${accentCss}18`;
    ctx.fillRect(46, 46, s - 92, s - 92);

    // Big uppercase + lowercase letter
    ctx.fillStyle = accentCss;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 205px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${upper}${lower}`, s / 2, s * 0.44);

    // Emoji + keyword at bottom
    ctx.fillStyle = '#1e293b';
    ctx.font = '800 54px system-ui, -apple-system, sans-serif';
    ctx.fillText(`${item.emoji} ${keyword}`, s / 2, s * 0.8);
  });

  const sideTex = createRoundedFaceTexture((ctx, s) => {
    ctx.fillStyle = accentCss;
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '900 220px system-ui, -apple-system, sans-serif';
    ctx.fillText(upper, s / 2, s / 2 + 12);
  });

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.24,
    metalness: 0.04,
  });
  const sideMat = new THREE.MeshStandardMaterial({
    map: sideTex,
    roughness: 0.35,
    metalness: 0.06,
  });
  const topBotMat = mat(accent, { roughness: 0.38 });

  // Main wooden-enamel cube
  const cube = new THREE.Mesh(
    new THREE.BoxGeometry(1.42, 1.42, 1.42),
    [sideMat, sideMat, topBotMat, topBotMat, faceMat, faceMat]
  );
  cube.castShadow = true;
  g.add(cube);

  // Warm beechwood corner rail trim (4 vertical pillars)
  const woodMat = mat(0xf6d5a2, { roughness: 0.62, metalness: 0.02 });
  [
    [-0.72, -0.72],
    [0.72, -0.72],
    [-0.72, 0.72],
    [0.72, 0.72],
  ].forEach(([x, z]) => {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.46, 12), woodMat);
    rail.position.set(x, 0, z);
    g.add(rail);
  });

  // Golden star topper
  const goldMat = mat(0xffd166, { metalness: 0.55, roughness: 0.22 });
  const topper = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
  topper.position.set(0, 1.02, 0);
  g.add(topper);

  return g;
}

/**
 * 3D Number Counting Block (0–20) with painted numeral + word AND literal
 * 3D golden counting spheres (or ten-rod + ones for 11–20) so kids can count in 3D!
 */
function buildNumberBlock3D(item: JuniorPilotWordItem): THREE.Group {
  const g = new THREE.Group();
  const n = item.countValue ?? 0;
  const accent = item.accentHex ?? 0x0ea5e9;
  const accentCss = hexToCss(accent);

  const faceTex = createRoundedFaceTexture((ctx, s) => {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, s, s);

    ctx.strokeStyle = accentCss;
    ctx.lineWidth = 34;
    ctx.strokeRect(20, 20, s - 40, s - 40);

    ctx.fillStyle = accentCss;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = n >= 10 ? '900 225px system-ui, sans-serif' : '900 260px system-ui, sans-serif';
    ctx.fillText(String(n), s / 2, s * 0.44);

    ctx.fillStyle = '#0f172a';
    ctx.font = '900 62px system-ui, sans-serif';
    ctx.fillText(item.word, s / 2, s * 0.82);
  });

  const faceMat = new THREE.MeshStandardMaterial({
    map: faceTex,
    roughness: 0.22,
    metalness: 0.05,
  });
  const rimMat = mat(accent, { roughness: 0.36, metalness: 0.12 });

  // Chunky standing number plaque block
  const tablet = new THREE.Mesh(
    new THREE.BoxGeometry(1.38, 1.38, 0.44),
    [rimMat, rimMat, rimMat, rimMat, faceMat, faceMat]
  );
  tablet.position.y = 0.06;
  tablet.castShadow = true;
  g.add(tablet);

  // Pedestal base
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(1.05, 1.15, 0.2, 24),
    mat(0xf8fafc, { roughness: 0.55 })
  );
  base.position.y = -0.74;
  g.add(base);

  const goldMat = mat(0xffc300, { metalness: 0.45, roughness: 0.2 });

  if (n === 0) {
    // Empty golden zero ring floating above
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.06, 12, 24), goldMat);
    hoop.position.set(0, 1.08, 0);
    g.add(hoop);
  } else if (n <= 10) {
    // Exact N golden counting spheres arranged in a neat semicircle arc around the front/top
    const radius = 1.18;
    for (let i = 0; i < n; i++) {
      const frac = n === 1 ? 0.5 : i / (n - 1);
      const angle = Math.PI * 0.12 + frac * Math.PI * 0.76;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), goldMat);
      orb.position.set(
        Math.cos(angle) * radius * (i % 2 === 0 ? 1 : 0.96),
        0.55 + Math.sin(angle) * 0.72,
        0.46
      );
      g.add(orb);
    }
  } else {
    // 11–20: One glowing cyan "Ten-Bar" (10) on the left + (n - 10) golden spheres on the right!
    const tens = Math.floor(n / 10);
    const ones = n % 10;
    const tenBarMat = mat(0x06b6d4, { metalness: 0.35, roughness: 0.22 });
    for (let t = 0; t < tens; t++) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 14), tenBarMat);
      rod.position.set(-1.02 - t * 0.28, 0.02, 0.35);
      g.add(rod);
      // Horizontal score notches on the ten-rod
      for (let k = -4; k <= 4; k += 2) {
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.115, 0.015, 6, 14),
          mat(0xffffff)
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(-1.02 - t * 0.28, 0.02 + k * 0.11, 0.35);
        g.add(ring);
      }
    }
    for (let i = 0; i < ones; i++) {
      const row = Math.floor(i / 3);
      const col = i % 3;
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), goldMat);
      orb.position.set(0.95 + col * 0.27, -0.35 + row * 0.3, 0.38);
      g.add(orb);
    }
  }

  return g;
}

/**
 * 3D Color Paint Bucket + Paintbrush dipped in the exact color!
 */
function buildColorSplash3D(item: JuniorPilotWordItem): THREE.Group {
  const g = new THREE.Group();
  const cHex = item.accentHex ?? 0xef4444;
  const paintMat = mat(cHex, { roughness: 0.16, metalness: 0.05 });
  const metalMat = mat(0xe2e8f0, { metalness: 0.72, roughness: 0.24 });

  // Metallic paint bucket
  const can = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.62, 1.05, 24), metalMat);
  can.position.y = -0.25;
  can.castShadow = true;
  g.add(can);

  // Colored label band around can
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.685, 0.655, 0.45, 24), paintMat);
  band.position.y = -0.25;
  g.add(band);

  // Overflowing glossy paint top puddle + drips
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.65, 0.12, 24), paintMat);
  pool.position.y = 0.28;
  g.add(pool);

  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + 0.4;
    const drip = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), paintMat);
    drip.scale.set(0.8, 1.7, 0.8);
    drip.position.set(Math.cos(ang) * 0.66, 0.14 - (i % 2) * 0.12, Math.sin(ang) * 0.66);
    g.add(drip);
  }

  // Tilted wooden paintbrush sticking out of paint
  const brush = new THREE.Group();
  brush.position.set(0.18, 0.68, 0);
  brush.rotation.z = -0.45;
  const handle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.075, 0.11, 0.95, 14),
    mat(0xd97706, { roughness: 0.58 })
  );
  handle.position.y = 0.35;
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.2, 14), metalMat);
  ferrule.position.y = -0.18;
  const bristles = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.14), paintMat);
  bristles.position.y = -0.42;
  brush.add(handle, ferrule, bristles);
  g.add(brush);

  // Floating glossy paint droplets
  [
    [-0.85, 0.65, 0.25, 0.14],
    [0.88, 0.42, -0.2, 0.12],
    [-0.55, 0.95, -0.3, 0.1],
  ].forEach(([x, y, z, r]) => {
    const drop = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 14), paintMat);
    drop.position.set(x, y, z);
    g.add(drop);
  });

  addFriendlyEyes(g, { y: -0.2, z: 0.68, spacing: 0.22, size: 0.085 });
  return g;
}

/**
 * 3D Stylized Figurine / Emblem Medallion for Family & Body topics
 */
function buildCharacterBadge3D(
  item: JuniorPilotWordItem,
  opts: { hairColor?: number; shirtColor?: number; skinColor?: number; isBaby?: boolean }
): THREE.Group {
  const g = new THREE.Group();
  const accent = item.accentHex ?? 0x38bdf8;
  const skin = mat(opts.skinColor ?? 0xfde2c4, { roughness: 0.48 });
  const shirt = mat(opts.shirtColor ?? accent, { roughness: 0.42 });
  const hair = mat(opts.hairColor ?? 0x3b2f2f, { roughness: 0.6 });

  const scale = opts.isBaby ? 0.82 : 1.0;

  // Shoulders / torso
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42 * scale, 0.58 * scale, 0.72 * scale, 18), shirt);
  body.position.y = -0.42;
  g.add(body);

  // Cute round head
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.52 * scale, 22, 22), skin);
  head.position.y = 0.28;
  g.add(head);

  // Hair cap
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.54 * scale, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hair
  );
  hairCap.position.set(0, 0.32, -0.02);
  g.add(hairCap);

  // Cute smiling mouth arc
  const smile = new THREE.Mesh(
    new THREE.TorusGeometry(0.13 * scale, 0.025, 8, 16, Math.PI),
    mat(0xef4444)
  );
  smile.position.set(0, 0.12, 0.48 * scale);
  smile.rotation.z = Math.PI;
  g.add(smile);

  addFriendlyEyes(g, { y: 0.3, z: 0.47 * scale, spacing: 0.18 * scale, size: 0.068 * scale });

  // Name badge pedestal
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.74, 0.82, 0.22, 24),
    mat(accent, { roughness: 0.32 })
  );
  plinth.position.y = -0.82;
  g.add(plinth);

  return g;
}

/**
 * Returns a handcrafted 3D model for Alphabet, Numbers, Colors, Shapes, and all
 * new in-depth vocabulary topics — or null if the core builder in JuniorPilotWorld3D handles it.
 */
export function buildExtraJuniorToyModel(
  wordId: string,
  item?: JuniorPilotWordItem
): THREE.Group | null {
  if (item?.kind === 'letter' || wordId.startsWith('alpha_')) {
    return buildAlphabetBlock3D(
      item ?? {
        id: wordId,
        word: wordId.slice(-1).toUpperCase(),
        phonetic: '',
        vi: '',
        emoji: '🔤',
        example: '',
        soundText: '',
        kind: 'letter',
        letterChar: wordId.slice(-1).toUpperCase(),
      }
    );
  }

  if (item?.kind === 'number' || wordId.startsWith('num_')) {
    const parsedNum = Number(wordId.replace('num_', ''));
    return buildNumberBlock3D(
      item ?? {
        id: wordId,
        word: String(parsedNum),
        phonetic: '',
        vi: '',
        emoji: '🔢',
        example: '',
        soundText: '',
        kind: 'number',
        countValue: Number.isFinite(parsedNum) ? parsedNum : 1,
      }
    );
  }

  if (item?.kind === 'color' || wordId.startsWith('color_')) {
    return buildColorSplash3D(
      item ?? {
        id: wordId,
        word: 'COLOR',
        phonetic: '',
        vi: '',
        emoji: '🎨',
        example: '',
        soundText: '',
        kind: 'color',
        accentHex: 0xef4444,
      }
    );
  }

  const g = new THREE.Group();
  const goldMat = mat(0xffd166, { metalness: 0.58, roughness: 0.2 });

  switch (wordId) {
    // --- SHAPES ---
    case 'shape_circle': {
      const disc = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 0.32, 36),
        mat(0x38bdf8, { roughness: 0.25 })
      );
      disc.rotation.x = Math.PI / 2;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.93, 0.075, 14, 36), goldMat);
      g.add(disc, ring);
      addFriendlyEyes(g, { y: 0.08, z: 0.19, spacing: 0.28, size: 0.1 });
      return g;
    }

    case 'shape_square': {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(1.45, 1.45, 0.36),
        mat(0x6366f1, { roughness: 0.25 })
      );
      g.add(slab);
      [
        [0, 0.74],
        [0, -0.74],
      ].forEach(([x, y]) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 0.42), goldMat);
        bar.position.set(x, y, 0);
        g.add(bar);
      });
      [
        [0.74, 0],
        [-0.74, 0],
      ].forEach(([x, y]) => {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.56, 0.42), goldMat);
        bar.position.set(x, y, 0);
        g.add(bar);
      });
      addFriendlyEyes(g, { y: 0.08, z: 0.21, spacing: 0.28, size: 0.1 });
      return g;
    }

    case 'shape_triangle': {
      const s = new THREE.Shape();
      s.moveTo(0, 0.96);
      s.lineTo(-0.92, -0.68);
      s.lineTo(0.92, -0.68);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.08,
        bevelSize: 0.07,
        bevelSegments: 4,
      });
      geo.center();
      const tri = new THREE.Mesh(geo, mat(0xf97316, { roughness: 0.24 }));
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.48), goldMat);
      base.position.y = -0.84;
      g.add(tri, base);
      addFriendlyEyes(g, { y: -0.1, z: 0.25, spacing: 0.24, size: 0.095 });
      return g;
    }

    case 'shape_star': {
      const s = new THREE.Shape();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? 1.0 : 0.46;
        const a = (i * Math.PI) / 5 + Math.PI / 2;
        if (i === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, {
        depth: 0.32,
        bevelEnabled: true,
        bevelThickness: 0.1,
        bevelSize: 0.08,
        bevelSegments: 4,
      });
      geo.center();
      const starMesh = new THREE.Mesh(geo, mat(0xfacc15, { metalness: 0.35, roughness: 0.22 }));
      g.add(starMesh);
      addFriendlyEyes(g, { y: 0.02, z: 0.26, spacing: 0.22, size: 0.09 });
      return g;
    }

    case 'shape_diamond': {
      const top = new THREE.Mesh(
        new THREE.ConeGeometry(0.88, 0.72, 6),
        mat(0x06b6d4, { metalness: 0.3, roughness: 0.12 })
      );
      top.position.y = 0.36;
      const bot = new THREE.Mesh(
        new THREE.ConeGeometry(0.88, 0.96, 6),
        mat(0x22d3ee, { metalness: 0.3, roughness: 0.14 })
      );
      bot.rotation.x = Math.PI;
      bot.position.y = -0.48;
      const belt = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.055, 8, 6), goldMat);
      belt.rotation.x = Math.PI / 2;
      g.add(top, bot, belt);
      return g;
    }

    case 'shape_cube': {
      const colors = [0xec4899, 0x38bdf8, 0xfacc15, 0x10b981, 0xf97316, 0x8b5cf6];
      const mats = colors.map((c) => mat(c, { roughness: 0.26 }));
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.32, 1.32), mats);
      cube.rotation.set(0.35, 0.55, 0);
      const wire = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 1.38, 1.38),
        mat(0xffffff, { wireframe: true })
      );
      wire.rotation.copy(cube.rotation);
      g.add(cube, wire);
      return g;
    }

    // --- NEW ANIMALS ---
    case 'lion': {
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.76, 22, 22), mat(0xf59e0b));
      g.add(body);
      // 12 radial mane puffs
      const maneMat = mat(0xb45309, { roughness: 0.65 });
      for (let i = 0; i < 12; i++) {
        const ang = (i * Math.PI * 2) / 12;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 12), maneMat);
        puff.position.set(Math.cos(ang) * 0.78, Math.sin(ang) * 0.78, -0.08);
        g.add(puff);
      }
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 14), mat(0xfef3c7));
      snout.scale.set(1.2, 0.85, 0.8);
      snout.position.set(0, -0.1, 0.68);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), mat(0x78350f));
      nose.position.set(0, 0.02, 0.88);
      [-0.45, 0.45].forEach((x) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 12), mat(0xf59e0b));
        ear.position.set(x, 0.68, 0.14);
        g.add(ear);
      });
      g.add(snout, nose);
      addFriendlyEyes(g, { y: 0.18, z: 0.68, spacing: 0.25, size: 0.095 });
      return g;
    }

    case 'rabbit': {
      const white = mat(0xf8fafc, { roughness: 0.45 });
      const pink = mat(0xf9a8d4, { roughness: 0.4 });
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.74, 22, 22), white);
      head.position.y = -0.15;
      g.add(head);
      [-0.32, 0.32].forEach((x, idx) => {
        const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.72, 8, 14), white);
        ear.position.set(x, 0.82, 0);
        ear.rotation.z = idx === 0 ? 0.14 : -0.14;
        const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.56, 6, 10), pink);
        inner.position.set(x, 0.8, 0.11);
        inner.rotation.z = ear.rotation.z;
        g.add(ear, inner);
      });
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 12), pink);
      nose.position.set(0, -0.18, 0.72);
      const tail = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 12), white);
      tail.position.set(0, -0.58, -0.68);
      g.add(nose, tail);
      addFriendlyEyes(g, { y: -0.02, z: 0.68, spacing: 0.26, size: 0.095 });
      return g;
    }

    // --- NEW TREATS ---
    case 'cake': {
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.92, 0.12, 28), goldMat);
      plate.position.y = -0.78;
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.84, 0.84, 0.55, 24), mat(0xfda4af));
      tier1.position.y = -0.45;
      const frosting1 = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 0.14, 24), mat(0xffffff));
      frosting1.position.y = -0.16;
      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.45, 24), mat(0xfef08a));
      tier2.position.y = 0.12;
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.46, 12), mat(0x38bdf8));
      candle.position.y = 0.56;
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 12),
        mat(0xff9f1c, { emissive: 0xff6b00, emissiveIntensity: 0.85 })
      );
      flame.scale.set(0.75, 1.35, 0.75);
      flame.position.y = 0.9;
      g.add(plate, tier1, frosting1, tier2, candle, flame);
      return g;
    }

    case 'icecream': {
      const cone = new THREE.Mesh(
        new THREE.ConeGeometry(0.56, 1.15, 20),
        mat(0xd97706, { roughness: 0.68 })
      );
      cone.rotation.x = Math.PI;
      cone.position.y = -0.48;
      const scoop1 = new THREE.Mesh(new THREE.SphereGeometry(0.58, 20, 20), mat(0xfef3c7));
      scoop1.position.y = 0.25;
      const scoop2 = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 20), mat(0xf472b6));
      scoop2.position.y = 0.72;
      const cherry = new THREE.Mesh(
        new THREE.SphereGeometry(0.15, 14, 14),
        mat(0xef4444, { roughness: 0.15 })
      );
      cherry.position.y = 1.18;
      g.add(cone, scoop1, scoop2, cherry);
      return g;
    }

    // --- NEW NATURE ---
    case 'rainbow': {
      const bands = [0xef4444, 0xf97316, 0xfacc15, 0x10b981, 0x3b82f6, 0x8b5cf6];
      bands.forEach((c, idx) => {
        const arc = new THREE.Mesh(
          new THREE.TorusGeometry(1.12 - idx * 0.11, 0.06, 10, 28, Math.PI),
          mat(c, { roughness: 0.26 })
        );
        arc.position.y = -0.35;
        g.add(arc);
      });
      const cloudMat = mat(0xffffff, { roughness: 0.7 });
      [-1.05, 1.05].forEach((cx) => {
        [
          [0, 0, 0, 0.34],
          [-0.24, -0.06, 0, 0.25],
          [0.24, -0.06, 0, 0.25],
        ].forEach(([dx, dy, dz, r]) => {
          const p = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 12), cloudMat);
          p.position.set(cx + dx, -0.38 + dy, dz);
          g.add(p);
        });
      });
      return g;
    }

    // --- NEW SCHOOL / TOYS ---
    case 'book': {
      const coverMat = mat(0x2563eb, { roughness: 0.4 });
      const pageMat = mat(0xfffbeb, { roughness: 0.72 });
      const leftCover = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 1.25), coverMat);
      leftCover.position.set(-0.46, -0.14, 0);
      leftCover.rotation.z = 0.26;
      const rightCover = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.1, 1.25), coverMat);
      rightCover.position.set(0.46, -0.14, 0);
      rightCover.rotation.z = -0.26;
      const leftPages = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 1.15), pageMat);
      leftPages.position.set(-0.44, -0.02, 0);
      leftPages.rotation.z = 0.26;
      const rightPages = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 1.15), pageMat);
      rightPages.position.set(0.44, -0.02, 0);
      rightPages.rotation.z = -0.26;
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.04, 1.38), mat(0xef4444));
      ribbon.position.set(0, 0.04, 0.08);
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), goldMat);
      star.position.set(0, 0.62, 0);
      g.add(leftCover, rightCover, leftPages, rightPages, ribbon, star);
      return g;
    }

    case 'pencil': {
      const pGroup = new THREE.Group();
      pGroup.rotation.z = -0.48;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.45, 6), mat(0xfacc15));
      const wood = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.42, 6), mat(0xfde68a, { roughness: 0.7 }));
      wood.position.y = 0.93;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.18, 6), mat(0x1e293b));
      tip.position.y = 1.08;
      const ferrule = new THREE.Mesh(
        new THREE.CylinderGeometry(0.245, 0.245, 0.2, 16),
        mat(0xe2e8f0, { metalness: 0.75, roughness: 0.2 })
      );
      ferrule.position.y = -0.82;
      const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.28, 16), mat(0xf472b6));
      eraser.position.y = -1.04;
      pGroup.add(shaft, wood, tip, ferrule, eraser);
      g.add(pGroup);
      return g;
    }

    case 'backpack': {
      const redMat = mat(0xef4444, { roughness: 0.45 });
      const pack = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.35, 0.62), redMat);
      pack.position.y = -0.05;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.59, 0.62, 18), redMat);
      top.rotation.x = Math.PI / 2;
      top.position.y = 0.62;
      const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.54, 0.24), mat(0x1d4ed8));
      pocket.position.set(0, -0.32, 0.38);
      const zip = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.06, 0.06), goldMat);
      zip.position.set(0, -0.06, 0.5);
      const loop = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 16, Math.PI), mat(0x1e293b));
      loop.position.y = 1.22;
      g.add(pack, top, pocket, zip, loop);
      return g;
    }

    // --- BODY PARTS ---
    case 'body_eye': {
      const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 24), mat(0xffffff, { roughness: 0.16 }));
      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.46, 20, 20), mat(0x0ea5e9, { roughness: 0.14 }));
      iris.position.z = 0.5;
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), mat(0x0f172a, { roughness: 0.1 }));
      pupil.position.z = 0.78;
      const glint = new THREE.Mesh(
        new THREE.SphereGeometry(0.1, 12, 12),
        mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.8 })
      );
      glint.position.set(0.16, 0.16, 0.92);
      g.add(sclera, iris, pupil, glint);
      return g;
    }

    case 'body_hand': {
      const skin = mat(0xfdba74, { roughness: 0.45 });
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.85, 0.34), skin);
      palm.position.y = -0.18;
      g.add(palm);
      const fingers: [number, number, number][] = [
        [-0.33, 0.54, 0.56],
        [-0.11, 0.64, 0.72],
        [0.11, 0.6, 0.65],
        [0.33, 0.48, 0.5],
      ];
      fingers.forEach(([x, y, len]) => {
        const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, len, 6, 12), skin);
        f.position.set(x, y, 0);
        g.add(f);
      });
      const thumb = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.42, 6, 12), skin);
      thumb.position.set(-0.62, -0.08, 0.05);
      thumb.rotation.z = 0.75;
      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.4, 0.24, 16), mat(0x0ea5e9));
      cuff.position.y = -0.72;
      g.add(thumb, cuff);
      return g;
    }

    case 'body_smile':
    case 'body_mouth':
    case 'body_nose':
    case 'body_ear': {
      const face = new THREE.Mesh(
        new THREE.SphereGeometry(0.84, 24, 24),
        mat(wordId === 'body_smile' ? 0xfacc15 : 0xfde2c4, { roughness: 0.34 })
      );
      g.add(face);
      addFriendlyEyes(g, { y: 0.18, z: 0.74, spacing: 0.28, size: 0.1 });
      const mouth = new THREE.Mesh(
        new THREE.TorusGeometry(0.28, 0.06, 10, 20, Math.PI),
        mat(0xef4444)
      );
      mouth.position.set(0, -0.1, 0.76);
      mouth.rotation.z = Math.PI;
      g.add(mouth);
      // Highlight nose or ears depending on word
      const noseHighlight = wordId === 'body_nose';
      const nose = new THREE.Mesh(
        new THREE.SphereGeometry(noseHighlight ? 0.22 : 0.11, 14, 14),
        mat(noseHighlight ? 0xf97316 : 0xfdba74)
      );
      nose.position.set(0, 0.0, 0.86);
      g.add(nose);
      const earScale = wordId === 'body_ear' ? 1.55 : 1.0;
      [-0.82, 0.82].forEach((x) => {
        const ear = new THREE.Mesh(
          new THREE.SphereGeometry(0.2 * earScale, 14, 14),
          mat(wordId === 'body_ear' ? 0xf59e0b : 0xfde2c4)
        );
        ear.position.set(x, 0.05, 0);
        g.add(ear);
      });
      return g;
    }

    // --- FAMILY & HOUSE ---
    case 'fam_mom':
      return buildCharacterBadge3D(item!, { hairColor: 0x5c3a21, shirtColor: 0xec4899 });
    case 'fam_dad':
      return buildCharacterBadge3D(item!, { hairColor: 0x1e293b, shirtColor: 0x2563eb });
    case 'fam_baby':
      return buildCharacterBadge3D(item!, { hairColor: 0xf59e0b, shirtColor: 0x38bdf8, isBaby: true });
    case 'fam_sister':
      return buildCharacterBadge3D(item!, { hairColor: 0x7c2d12, shirtColor: 0xa855f7 });
    case 'fam_brother':
      return buildCharacterBadge3D(item!, { hairColor: 0x334155, shirtColor: 0x10b981 });

    case 'house': {
      const walls = new THREE.Mesh(new THREE.BoxGeometry(1.36, 1.02, 1.18), mat(0xfffbeb, { roughness: 0.62 }));
      walls.position.y = -0.34;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.22, 0.82, 4), mat(0xef4444, { roughness: 0.45 }));
      roof.rotation.y = Math.PI / 4;
      roof.position.y = 0.56;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.24), mat(0xb45309));
      chimney.position.set(0.45, 0.68, -0.2);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.56, 0.08), mat(0x92400e));
      door.position.set(0, -0.57, 0.6);
      [-0.42, 0.42].forEach((x) => {
        const win = new THREE.Mesh(
          new THREE.BoxGeometry(0.26, 0.26, 0.08),
          mat(0x38bdf8, { emissive: 0x7dd3fc, emissiveIntensity: 0.35 })
        );
        win.position.set(x, -0.18, 0.6);
        g.add(win);
      });
      g.add(walls, roof, chimney, door);
      return g;
    }

    // --- NEW AVIATION ---
    case 'runway': {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.14, 2.05),
        mat(0x334155, { roughness: 0.78 })
      );
      strip.position.y = -0.62;
      g.add(strip);
      // White dashed centerlines
      for (let z = -0.7; z <= 0.7; z += 0.45) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, 0.24), mat(0xffffff));
        dash.position.set(0, -0.54, z);
        g.add(dash);
      }
      // Runway edge beacon lights
      [-0.48, 0.48].forEach((x) => {
        [-0.75, 0, 0.75].forEach((z) => {
          const light = new THREE.Mesh(
            new THREE.SphereGeometry(0.065, 10, 10),
            mat(0x10b981, { emissive: 0x34d399, emissiveIntensity: 0.9 })
          );
          light.position.set(x, -0.5, z);
          g.add(light);
        });
      });
      // Mini control tower on side
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.9, 12), mat(0xf8fafc));
      tower.position.set(0.84, -0.18, -0.35);
      const cab = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.24, 0.34, 12),
        mat(0x38bdf8, { metalness: 0.3, roughness: 0.15 })
      );
      cab.position.set(0.84, 0.38, -0.35);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.18, 12), mat(0xff6b00));
      cap.position.set(0.84, 0.64, -0.35);
      g.add(tower, cab, cap);
      return g;
    }

    case 'compass': {
      const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.24, 32), goldMat);
      casing.rotation.x = Math.PI / 2;
      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.08, 12, 32), goldMat);

      const dialTex = createRoundedFaceTexture((ctx, s) => {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(0, 0, s, s);
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 14;
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, s * 0.43, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#0f172a';
        ctx.font = '900 72px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ef4444';
        ctx.fillText('N', s / 2, s * 0.18);
        ctx.fillStyle = '#1e293b';
        ctx.fillText('S', s / 2, s * 0.84);
        ctx.fillText('E', s * 0.84, s / 2);
        ctx.fillText('W', s * 0.16, s / 2);
      });

      const dial = new THREE.Mesh(
        new THREE.CircleGeometry(0.82, 32),
        new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.25 })
      );
      dial.position.z = 0.13;

      const northNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 4), mat(0xef4444));
      northNeedle.position.set(0, 0.3, 0.2);
      const southNeedle = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.62, 4), mat(0x1e293b));
      southNeedle.rotation.z = Math.PI;
      southNeedle.position.set(0, -0.3, 0.2);
      const pin = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), goldMat);
      pin.position.z = 0.22;

      g.add(casing, bezel, dial, northNeedle, southNeedle, pin);
      return g;
    }

    default:
      return null;
  }
}
