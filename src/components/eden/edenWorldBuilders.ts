import * as THREE from 'three';
import gsap from 'gsap';
import {
  EDEN_BRIDGE,
  EDEN_FRUIT_TREES,
  EDEN_HARVEST_NODES,
  getEdenBridgeDeckY,
  getEdenStreamCenterX,
  getEdenStreamHalfWidth,
  getEdenTerrainY,
  type EdenFlowerVariety,
  type EdenFruitTreeSpec,
  type EdenFruitVariety,
  type EdenHarvestNode,
} from '../../data/edenGardenCatalog';

export interface EdenResourceTracker {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  trackGeo: <T extends THREE.BufferGeometry>(g: T) => T;
  trackMat: <T extends THREE.Material>(m: T) => T;
  trackTex: <T extends THREE.Texture>(t: T) => T;
  disposeAll: () => void;
}

export function createEdenResourceTracker(): EdenResourceTracker {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  return {
    geometries,
    materials,
    textures,
    trackGeo: <T extends THREE.BufferGeometry>(g: T): T => {
      geometries.push(g);
      return g;
    },
    trackMat: <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    },
    trackTex: <T extends THREE.Texture>(t: T): T => {
      textures.push(t);
      return t;
    },
    disposeAll: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export function createEdenSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
    grad.addColorStop(0.0, '#1e88e5'); // Deep sunlit azure zenith
    grad.addColorStop(0.35, '#56b4f9'); // Clear bright sky blue
    grad.addColorStop(0.68, '#bae6fd'); // Soft misty horizon blue
    grad.addColorStop(0.88, '#fef3c7'); // Warm golden sunlight horizon
    grad.addColorStop(1.0, '#fde68a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createEdenSunGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(128, 128, 6, 128, 128, 126);
    grad.addColorStop(0.0, 'rgba(255, 253, 232, 1.0)');
    grad.addColorStop(0.2, 'rgba(254, 240, 138, 0.92)');
    grad.addColorStop(0.5, 'rgba(253, 224, 71, 0.36)');
    grad.addColorStop(1.0, 'rgba(253, 224, 71, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

export function createEdenWaterTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createLinearGradient(0, 0, 256, 0);
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.5, '#0ea5e9');
    grad.addColorStop(1, '#38bdf8');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    // Gentle sunlit water ripple streaks
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 24; i++) {
      const x = ((i * 37) % 230) + 12;
      const y = (i * 23) % 240;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + 8, y + 18, x - 3, y + 38);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 14; i++) {
      const x = ((i * 53 + 18) % 226) + 14;
      const y = (i * 41 + 10) % 220;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 2, y + 46);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 10);
  tex.needsUpdate = true;
  return tex;
}

export function createEdenStoneTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#e7dfd1';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 280; i++) {
      const x = (i * 73) % 256;
      const y = (i * 47) % 256;
      const w = 6 + (i % 14);
      const h = 4 + (i % 10);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(180, 168, 148, 0.25)' : 'rgba(255, 252, 245, 0.25)';
      ctx.fillRect(x, y, w, h);
    }
    // Faint marble veining
    ctx.strokeStyle = 'rgba(168, 162, 152, 0.28)';
    ctx.lineWidth = 1.5;
    for (let v = 0; v < 8; v++) {
      ctx.beginPath();
      ctx.moveTo(0, v * 32 + 8);
      ctx.bezierCurveTo(85, v * 32 + 24, 170, v * 32 - 8, 256, v * 32 + 16);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function buildEdenTerrain(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  isSoftwareGl: boolean
): THREE.Mesh {
  const size = 84;
  const segs = isSoftwareGl ? 68 : 96;
  const geom = tracker.trackGeo(new THREE.PlaneGeometry(size, size, segs, segs));
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);

  const cGrassBright = new THREE.Color('#5fb84c');
  const cGrassSun = new THREE.Color('#84cc16');
  const cBankMoss = new THREE.Color('#4d9e48');
  const cRiverSand = new THREE.Color('#d6c69e');
  const cRuinsMarble = new THREE.Color('#ddd4c4');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getEdenTerrainY(x, z);
    pos.setY(i, y);

    const streamX = getEdenStreamCenterX(z);
    const halfW = getEdenStreamHalfWidth(z);
    const distStream = Math.abs(x - streamX);
    const distRuins = Math.hypot(x - -14, z - -10);

    if (distStream < halfW - 0.1) {
      tmp.copy(cRiverSand).lerp(cBankMoss, Math.max(0, (distStream / halfW) * 0.35));
    } else if (distStream < halfW + 1.35) {
      const blend = (distStream - (halfW - 0.1)) / 1.45;
      tmp.copy(cRiverSand).lerp(cBankMoss, blend);
    } else if (distRuins < 6.2) {
      const blend = Math.max(0, Math.min(1, (distRuins - 4.2) / 2.0));
      tmp.copy(cRuinsMarble).lerp(cGrassBright, blend);
    } else {
      const sunPatch = (Math.sin(x * 0.17) * Math.cos(z * 0.15) + 1) * 0.5;
      tmp.copy(cGrassBright).lerp(cGrassSun, sunPatch * 0.52);
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const mat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = !isSoftwareGl;
  scene.add(mesh);
  return mesh;
}

export function buildEdenStream(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  isSoftwareGl: boolean
): { waterTex: THREE.CanvasTexture; shimmerMesh: THREE.Mesh } {
  const zSegs = isSoftwareGl ? 60 : 96;
  const xSegs = 8;
  const zMin = -41;
  const zMax = 41;

  const waterGeo = tracker.trackGeo(new THREE.BufferGeometry());
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iz = 0; iz <= zSegs; iz++) {
    const v = iz / zSegs;
    const z = THREE.MathUtils.lerp(zMin, zMax, v);
    const cx = getEdenStreamCenterX(z);
    const hw = getEdenStreamHalfWidth(z) + 0.35;

    for (let ix = 0; ix <= xSegs; ix++) {
      const u = ix / xSegs;
      const x = cx + (u - 0.5) * 2 * hw;
      positions.push(x, -0.14, z);
      uvs.push(u, v);
    }
  }

  for (let iz = 0; iz < zSegs; iz++) {
    for (let ix = 0; ix < xSegs; ix++) {
      const a = iz * (xSegs + 1) + ix;
      const b = a + 1;
      const c = a + (xSegs + 1);
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  waterGeo.setIndex(indices);
  waterGeo.computeVertexNormals();

  const waterTex = tracker.trackTex(createEdenWaterTexture());
  const waterMat = tracker.trackMat(
    new THREE.MeshPhysicalMaterial({
      map: waterTex,
      color: '#38bdf8',
      roughness: 0.08,
      metalness: 0.06,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      transparent: true,
      opacity: 0.84,
    })
  );

  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.receiveShadow = !isSoftwareGl;
  scene.add(waterMesh);

  // Subtle sunlit surface highlight ribbon
  const shimmerMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: '#e0f2fe',
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  const shimmerMesh = new THREE.Mesh(waterGeo, shimmerMat);
  shimmerMesh.position.y = 0.025;
  scene.add(shimmerMesh);

  // Decorative smooth river stones along both stream banks
  const stoneGeo = tracker.trackGeo(new THREE.DodecahedronGeometry(0.28, 1));
  const stoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#b8b2a6',
      roughness: 0.85,
      metalness: 0.04,
    })
  );
  const stoneCount = isSoftwareGl ? 36 : 56;
  const stones = new THREE.InstancedMesh(stoneGeo, stoneMat, stoneCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < stoneCount; i++) {
    const z = -26 + (i / stoneCount) * 52;
    const side = i % 2 === 0 ? -1 : 1;
    const cx = getEdenStreamCenterX(z);
    const hw = getEdenStreamHalfWidth(z);
    const x = cx + side * (hw - 0.1 + ((i * 17) % 10) * 0.06);
    const y = getEdenTerrainY(x, z) + 0.04;
    dummy.position.set(x, y, z);
    dummy.scale.set(0.75 + (i % 4) * 0.22, 0.45 + (i % 3) * 0.14, 0.82 + (i % 5) * 0.15);
    dummy.rotation.set((i % 3) * 0.3, i * 0.7, 0);
    dummy.updateMatrix();
    stones.setMatrixAt(i, dummy.matrix);
  }
  stones.instanceMatrix.needsUpdate = true;
  stones.computeBoundingSphere();
  stones.receiveShadow = !isSoftwareGl;
  scene.add(stones);

  return { waterTex, shimmerMesh };
}

export function buildEuropeanBridge(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  stoneTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: '#ece4d6',
      roughness: 0.78,
      metalness: 0.04,
    })
  );
  const trimStoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#d6cbb8',
      roughness: 0.8,
      metalness: 0.05,
    })
  );
  const woodDeckMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#9a6b44',
      roughness: 0.82,
      metalness: 0.04,
    })
  );

  // Arched stone abutment piers on left & right banks
  const pierGeo = tracker.trackGeo(new THREE.BoxGeometry(1.5, 1.85, 3.6));
  for (const px of [EDEN_BRIDGE.xStart - 0.15, EDEN_BRIDGE.xEnd + 0.15]) {
    const pier = new THREE.Mesh(pierGeo, trimStoneMat);
    pier.position.set(px, 0.12, EDEN_BRIDGE.zCenter);
    pier.castShadow = !isSoftwareGl;
    pier.receiveShadow = !isSoftwareGl;
    group.add(pier);
  }

  // Stepped arched wooden-plank & limestone bridge deck
  const plankCount = 28;
  const plankGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.24, 3.1));
  const curbGeo = tracker.trackGeo(new THREE.BoxGeometry(0.42, 0.3, 0.22));
  const balusterGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.065, 0.085, 0.84, 10));

  for (let i = 0; i <= plankCount; i++) {
    const u = i / plankCount;
    const x = THREE.MathUtils.lerp(EDEN_BRIDGE.xStart, EDEN_BRIDGE.xEnd, u);
    const y = getEdenBridgeDeckY(x);
    const dx = 0.08;
    const slope = (getEdenBridgeDeckY(x + dx) - getEdenBridgeDeckY(x - dx)) / (dx * 2);
    const tiltZ = Math.atan(slope);

    const plank = new THREE.Mesh(plankGeo, woodDeckMat);
    plank.position.set(x, y - 0.1, EDEN_BRIDGE.zCenter);
    plank.rotation.z = tiltZ;
    plank.castShadow = !isSoftwareGl;
    plank.receiveShadow = !isSoftwareGl;
    group.add(plank);

    for (const sideZ of [-1.52, 1.52]) {
      const curb = new THREE.Mesh(curbGeo, stoneMat);
      curb.position.set(x, y - 0.02, EDEN_BRIDGE.zCenter + sideZ);
      curb.rotation.z = tiltZ;
      curb.castShadow = !isSoftwareGl;
      group.add(curb);
    }

    // Classical balusters every 2 planks + taller end posts
    if (i % 3 === 0) {
      for (const sideZ of [-1.5, 1.5]) {
        const post = new THREE.Mesh(balusterGeo, stoneMat);
        post.position.set(x, y + 0.44, EDEN_BRIDGE.zCenter + sideZ);
        post.castShadow = !isSoftwareGl;
        group.add(post);
      }
    }
  }

  // Smooth curved top handrails along both sides
  for (const sideZ of [-1.5, 1.5]) {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 16; i++) {
      const x = THREE.MathUtils.lerp(EDEN_BRIDGE.xStart, EDEN_BRIDGE.xEnd, i / 16);
      pts.push(new THREE.Vector3(x, getEdenBridgeDeckY(x) + 0.88, EDEN_BRIDGE.zCenter + sideZ));
    }
    const railCurve = new THREE.CatmullRomCurve3(pts);
    const railGeo = tracker.trackGeo(new THREE.TubeGeometry(railCurve, 24, 0.08, 8, false));
    const rail = new THREE.Mesh(railGeo, stoneMat);
    rail.castShadow = !isSoftwareGl;
    group.add(rail);
  }

  // 4 Classical Bridge Corner Pillars topped with glowing romantic flower bowls
  const pillarGeo = tracker.trackGeo(new THREE.BoxGeometry(0.46, 1.48, 0.46));
  const capGeo = tracker.trackGeo(new THREE.BoxGeometry(0.58, 0.18, 0.58));
  const bloomMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: '#f43f5e', roughness: 0.48 })
  );
  const leafMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.72 })
  );
  const bushGeo = tracker.trackGeo(new THREE.SphereGeometry(0.24, 10, 8));
  const blossomGeo = tracker.trackGeo(new THREE.SphereGeometry(0.08, 8, 6));

  for (const px of [EDEN_BRIDGE.xStart, EDEN_BRIDGE.xEnd]) {
    const py = getEdenBridgeDeckY(px);
    for (const sideZ of [-1.55, 1.55]) {
      const pillar = new THREE.Mesh(pillarGeo, stoneMat);
      pillar.position.set(px, py + 0.55, sideZ);
      pillar.castShadow = !isSoftwareGl;
      group.add(pillar);

      const cap = new THREE.Mesh(capGeo, trimStoneMat);
      cap.position.set(px, py + 1.32, sideZ);
      group.add(cap);

      const bush = new THREE.Mesh(bushGeo, leafMat);
      bush.position.set(px, py + 1.52, sideZ);
      group.add(bush);

      for (let r = 0; r < 4; r++) {
        const ang = (r / 4) * Math.PI * 2;
        const rose = new THREE.Mesh(blossomGeo, bloomMat);
        rose.position.set(px + Math.cos(ang) * 0.14, py + 1.62, sideZ + Math.sin(ang) * 0.14);
        group.add(rose);
      }
    }
  }

  scene.add(group);
  return group;
}

export function buildAncientEuropeanRuins(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  stoneTex: THREE.CanvasTexture,
  isSoftwareGl: boolean
): THREE.Group {
  const group = new THREE.Group();

  const marbleMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: '#eee7da',
      roughness: 0.72,
      metalness: 0.05,
    })
  );
  const weatheredStoneMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      map: stoneTex,
      color: '#cfc5b4',
      roughness: 0.84,
      metalness: 0.04,
    })
  );
  const vineMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#2e7d32',
      roughness: 0.78,
    })
  );

  // 1) Grand European Temple Colonnade Arc at (-14, -10)
  const centerX = -14;
  const centerZ = -10;
  const baseGroundY = getEdenTerrainY(centerX, centerZ);

  // Stepped circular stylobate platform
  const step1 = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(5.6, 5.9, 0.34, 28)),
    weatheredStoneMat
  );
  step1.position.set(centerX, baseGroundY + 0.12, centerZ);
  step1.receiveShadow = !isSoftwareGl;
  group.add(step1);

  const step2 = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(5.0, 5.2, 0.28, 28)),
    marbleMat
  );
  step2.position.set(centerX, baseGroundY + 0.4, centerZ);
  step2.receiveShadow = !isSoftwareGl;
  group.add(step2);

  // Central carved sundial / floral fountain basin inside colonnade
  const basin = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(1.15, 0.85, 0.55, 18)),
    marbleMat
  );
  basin.position.set(centerX, baseGroundY + 0.78, centerZ);
  basin.castShadow = !isSoftwareGl;
  group.add(basin);

  const basinWater = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.95, 0.95, 0.08, 18)),
    tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: '#38bdf8',
        roughness: 0.08,
        clearcoat: 1.0,
      })
    )
  );
  basinWater.position.set(centerX, baseGroundY + 1.04, centerZ);
  group.add(basinWater);

  // Helper to construct a classical fluted European column
  const buildColumn = (
    x: number,
    y: number,
    z: number,
    height: number,
    broken: boolean,
    withVine: boolean
  ) => {
    const colGroup = new THREE.Group();
    colGroup.position.set(x, y, z);

    // Square plinth
    const plinth = new THREE.Mesh(
      tracker.trackGeo(new THREE.BoxGeometry(0.94, 0.28, 0.94)),
      weatheredStoneMat
    );
    plinth.position.y = 0.14;
    plinth.castShadow = !isSoftwareGl;
    colGroup.add(plinth);

    // Torus base molding
    const torusBase = new THREE.Mesh(
      tracker.trackGeo(new THREE.TorusGeometry(0.36, 0.08, 8, 16)),
      marbleMat
    );
    torusBase.rotation.x = Math.PI / 2;
    torusBase.position.y = 0.34;
    colGroup.add(torusBase);

    // Fluted column shaft (16 ridges)
    const shaft = new THREE.Mesh(
      tracker.trackGeo(new THREE.CylinderGeometry(0.3, 0.36, height, 16)),
      marbleMat
    );
    shaft.position.y = 0.34 + height / 2;
    shaft.castShadow = !isSoftwareGl;
    shaft.receiveShadow = !isSoftwareGl;
    colGroup.add(shaft);

    if (!broken) {
      // Capital & Abacus
      const echinus = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.46, 0.31, 0.24, 16)),
        marbleMat
      );
      echinus.position.y = 0.34 + height + 0.12;
      colGroup.add(echinus);

      const abacus = new THREE.Mesh(
        tracker.trackGeo(new THREE.BoxGeometry(0.96, 0.18, 0.96)),
        weatheredStoneMat
      );
      abacus.position.y = 0.34 + height + 0.32;
      abacus.castShadow = !isSoftwareGl;
      colGroup.add(abacus);
    } else {
      // Weathered jagged top cap on broken antique column
      const chip = new THREE.Mesh(
        tracker.trackGeo(new THREE.DodecahedronGeometry(0.28, 0)),
        weatheredStoneMat
      );
      chip.position.set(0.06, 0.34 + height - 0.02, -0.04);
      chip.scale.set(1.05, 0.55, 0.95);
      colGroup.add(chip);
    }

    if (withVine) {
      const pts: THREE.Vector3[] = [];
      const steps = 10;
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const ang = u * Math.PI * 3.2;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * 0.37,
            0.35 + u * (height * 0.88),
            Math.sin(ang) * 0.37
          )
        );
      }
      const vineCurve = new THREE.CatmullRomCurve3(pts);
      const vineMesh = new THREE.Mesh(
        tracker.trackGeo(new THREE.TubeGeometry(vineCurve, 20, 0.038, 6, false)),
        vineMat
      );
      colGroup.add(vineMesh);
    }

    group.add(colGroup);
  };

  // 7 Columns around semicircle arc
  const colPositions: Array<{ angle: number; height: number; broken: boolean; vine: boolean }> = [
    { angle: Math.PI * 0.72, height: 4.3, broken: false, vine: true },
    { angle: Math.PI * 0.92, height: 4.3, broken: false, vine: false },
    { angle: Math.PI * 1.12, height: 4.3, broken: false, vine: true },
    { angle: Math.PI * 1.32, height: 4.3, broken: false, vine: false },
    { angle: Math.PI * 1.52, height: 2.7, broken: true, vine: true },
    { angle: Math.PI * 1.72, height: 4.3, broken: false, vine: false },
    { angle: Math.PI * 1.92, height: 2.1, broken: true, vine: true },
  ];

  const topPoints: THREE.Vector3[] = [];
  for (let i = 0; i < colPositions.length; i++) {
    const spec = colPositions[i];
    const cx = centerX + Math.cos(spec.angle) * 4.25;
    const cz = centerZ + Math.sin(spec.angle) * 4.25;
    buildColumn(cx, baseGroundY + 0.54, cz, spec.height, spec.broken, spec.vine);
    if (!spec.broken && i < 4) {
      topPoints.push(new THREE.Vector3(cx, baseGroundY + 0.54 + 4.3 + 0.45, cz));
    }
  }

  // Curved Classical Stone Architrave Beam resting across the 4 intact columns
  if (topPoints.length >= 2) {
    const beamCurve = new THREE.CatmullRomCurve3(topPoints);
    const beamGeo = tracker.trackGeo(new THREE.TubeGeometry(beamCurve, 24, 0.34, 6, false));
    const beam = new THREE.Mesh(beamGeo, weatheredStoneMat);
    beam.castShadow = !isSoftwareGl;
    group.add(beam);
  }

  // 2) Romantic East Garden Stone Gateway Pillars on the opposite bank (13, -7.5)
  const eastArchX = 13.5;
  const eastArchZ = -7.5;
  const eastY = getEdenTerrainY(eastArchX, eastArchZ);
  buildColumn(eastArchX - 2.1, eastY, eastArchZ, 3.9, false, true);
  buildColumn(eastArchX + 2.1, eastY, eastArchZ, 3.9, false, true);

  const lintel = new THREE.Mesh(
    tracker.trackGeo(new THREE.BoxGeometry(5.3, 0.46, 0.85)),
    marbleMat
  );
  lintel.position.set(eastArchX, eastY + 4.82, eastArchZ);
  lintel.castShadow = !isSoftwareGl;
  group.add(lintel);

  const pediment = new THREE.Mesh(
    tracker.trackGeo(new THREE.ConeGeometry(2.85, 0.95, 4)),
    weatheredStoneMat
  );
  pediment.position.set(eastArchX, eastY + 5.52, eastArchZ);
  pediment.rotation.y = Math.PI / 4;
  pediment.scale.set(1.2, 0.85, 0.35);
  group.add(pediment);

  // Scattered fallen column drum near broken shaft for classical authenticity
  const fallenDrum = new THREE.Mesh(
    tracker.trackGeo(new THREE.CylinderGeometry(0.32, 0.34, 0.95, 14)),
    weatheredStoneMat
  );
  fallenDrum.position.set(centerX + 3.6, baseGroundY + 0.65, centerZ + 3.2);
  fallenDrum.rotation.set(Math.PI / 2, 0.4, 0.7);
  fallenDrum.castShadow = !isSoftwareGl;
  group.add(fallenDrum);

  scene.add(group);
  return group;
}

export function buildEdenFruitTrees(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  isSoftwareGl: boolean
): void {
  const trunkMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#6b4423',
      roughness: 0.92,
      metalness: 0.02,
    })
  );

  const canopyPalettes: Record<EdenFruitVariety, string[]> = {
    apple: ['#2e7d32', '#388e3c', '#43a047'],
    orange: ['#2f855a', '#38a169', '#48bb78'],
    peach: ['#3d8b40', '#55a64a', '#68be5a'],
    pear: ['#2d7a47', '#3f9656', '#56b36b'],
    golden_fruit: ['#15803d', '#22c55e', '#4ade80'],
  };

  const makeCanopyMats = (cols: string[]) =>
    cols.map((hex) =>
      tracker.trackMat(
        new THREE.MeshStandardMaterial({
          color: hex,
          roughness: 0.76,
          metalness: 0.02,
        })
      )
    );

  const canopyMats: Record<EdenFruitVariety, THREE.Material[]> = {
    apple: makeCanopyMats(canopyPalettes.apple),
    orange: makeCanopyMats(canopyPalettes.orange),
    peach: makeCanopyMats(canopyPalettes.peach),
    pear: makeCanopyMats(canopyPalettes.pear),
    golden_fruit: makeCanopyMats(canopyPalettes.golden_fruit),
  };

  const trunkGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.22, 0.36, 2.5, 10));
  const boughGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.09, 0.15, 1.35, 8));
  const lobeGeo = tracker.trackGeo(new THREE.IcosahedronGeometry(1.05, 1));

  EDEN_FRUIT_TREES.forEach((tree: EdenFruitTreeSpec, idx: number) => {
    const tGroup = new THREE.Group();
    const gy = getEdenTerrainY(tree.x, tree.z);
    tGroup.position.set(tree.x, gy - 0.08, tree.z);
    tGroup.scale.setScalar(tree.scale);
    tGroup.rotation.y = idx * 0.95;

    const trunk = new THREE.Mesh(trunkGeo, trunkMat);
    trunk.position.y = 1.25;
    trunk.castShadow = !isSoftwareGl;
    trunk.receiveShadow = !isSoftwareGl;
    tGroup.add(trunk);

    // 3 diagonal supporting branches
    for (let b = 0; b < 3; b++) {
      const ang = (b / 3) * Math.PI * 2;
      const bough = new THREE.Mesh(boughGeo, trunkMat);
      bough.position.set(Math.cos(ang) * 0.42, 2.35, Math.sin(ang) * 0.42);
      bough.rotation.z = -Math.cos(ang) * 0.55;
      bough.rotation.x = Math.sin(ang) * 0.55;
      bough.castShadow = !isSoftwareGl;
      tGroup.add(bough);
    }

    const mats = canopyMats[tree.fruitVariety];
    const lobes = [
      { x: 0, y: 3.45, z: 0, sx: 1.48, sy: 1.15, sz: 1.48, m: mats[0] },
      { x: -0.92, y: 2.95, z: 0.55, sx: 1.08, sy: 0.92, sz: 1.05, m: mats[1] },
      { x: 0.95, y: 2.98, z: -0.45, sx: 1.05, sy: 0.9, sz: 1.08, m: mats[1] },
      { x: 0.15, y: 2.9, z: 0.95, sx: 0.98, sy: 0.88, sz: 0.98, m: mats[2] },
      { x: -0.25, y: 3.85, z: -0.35, sx: 0.95, sy: 0.85, sz: 0.95, m: mats[2] },
    ];
    for (const lb of lobes) {
      const m = new THREE.Mesh(lobeGeo, lb.m);
      m.position.set(lb.x, lb.y, lb.z);
      m.scale.set(lb.sx, lb.sy, lb.sz);
      m.castShadow = !isSoftwareGl;
      m.receiveShadow = !isSoftwareGl;
      tGroup.add(m);
    }

    scene.add(tGroup);
  });
}

export function buildEdenHarvestNodes(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  isSoftwareGl: boolean
): Map<string, THREE.Group> {
  const map = new Map<string, THREE.Group>();

  const stemMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: '#16a34a', roughness: 0.72 })
  );
  const darkCenterMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: '#713f12', roughness: 0.82 })
  );
  const glowRingMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fde047',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );

  const stemGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.032, 0.045, 0.62, 6));
  const tallStemGeo = tracker.trackGeo(new THREE.CylinderGeometry(0.038, 0.055, 0.96, 6));
  const leafGeo = tracker.trackGeo(new THREE.SphereGeometry(0.11, 8, 6));
  const hitboxGeo = tracker.trackGeo(new THREE.SphereGeometry(0.46, 8, 6));
  const invisibleHitMat = tracker.trackMat(
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  const ringGeo = tracker.trackGeo(new THREE.RingGeometry(0.24, 0.34, 18));

  const getFlowerPetalMat = (hex: string) =>
    tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.14,
        roughness: 0.42,
        metalness: 0.05,
        side: THREE.DoubleSide,
      })
    );

  const getAccentMat = (hex: string) =>
    tracker.trackMat(
      new THREE.MeshStandardMaterial({
        color: hex,
        emissive: hex,
        emissiveIntensity: 0.25,
        roughness: 0.35,
      })
    );

  const getFruitMat = (hex: string, variety: EdenFruitVariety) =>
    tracker.trackMat(
      new THREE.MeshPhysicalMaterial({
        color: hex,
        emissive: variety === 'golden_fruit' ? '#f59e0b' : hex,
        emissiveIntensity: variety === 'golden_fruit' ? 0.35 : 0.12,
        roughness: 0.24,
        metalness: variety === 'golden_fruit' ? 0.25 : 0.04,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
      })
    );

  EDEN_HARVEST_NODES.forEach((node: EdenHarvestNode, idx: number) => {
    const group = new THREE.Group();
    group.position.set(node.x, node.y, node.z);
    group.scale.setScalar(node.scale);
    group.userData.nodeId = node.nodeId;
    group.userData.baseY = node.y;
    group.userData.phase = idx * 0.47;

    if (node.category === 'flower') {
      const variety = node.variety as EdenFlowerVariety;
      const pMat = getFlowerPetalMat(node.petalHex);
      const aMat = getAccentMat(node.accentHex);

      const isTall = variety === 'sunflower' || variety === 'lavender';
      const stem = new THREE.Mesh(isTall ? tallStemGeo : stemGeo, stemMat);
      stem.position.y = isTall ? 0.48 : 0.31;
      stem.castShadow = !isSoftwareGl;
      group.add(stem);

      for (const side of [-1, 1]) {
        const lf = new THREE.Mesh(leafGeo, stemMat);
        lf.position.set(side * 0.12, 0.22, 0);
        lf.scale.set(1.2, 0.32, 0.65);
        lf.rotation.z = side * 0.45;
        group.add(lf);
      }

      const headY = isTall ? 0.96 : 0.62;
      if (variety === 'rose') {
        for (let p = 0; p < 6; p++) {
          const ang = (p / 6) * Math.PI * 2;
          const petal = new THREE.Mesh(
            tracker.trackGeo(new THREE.SphereGeometry(0.13, 8, 6)),
            pMat
          );
          petal.position.set(Math.cos(ang) * 0.11, headY + 0.04, Math.sin(ang) * 0.11);
          petal.scale.set(0.9, 1.1, 0.55);
          group.add(petal);
        }
        const bud = new THREE.Mesh(
          tracker.trackGeo(new THREE.SphereGeometry(0.11, 10, 8)),
          aMat
        );
        bud.position.y = headY + 0.08;
        group.add(bud);
      } else if (variety === 'tulip') {
        for (let p = 0; p < 4; p++) {
          const ang = (p / 4) * Math.PI * 2;
          const cup = new THREE.Mesh(
            tracker.trackGeo(new THREE.SphereGeometry(0.14, 10, 8)),
            pMat
          );
          cup.position.set(Math.cos(ang) * 0.075, headY + 0.08, Math.sin(ang) * 0.075);
          cup.scale.set(0.75, 1.45, 0.65);
          group.add(cup);
        }
      } else if (variety === 'sunflower') {
        const disc = new THREE.Mesh(
          tracker.trackGeo(new THREE.CylinderGeometry(0.18, 0.18, 0.07, 14)),
          darkCenterMat
        );
        disc.position.y = headY + 0.04;
        disc.rotation.x = 0.42;
        group.add(disc);
        for (let p = 0; p < 10; p++) {
          const ang = (p / 10) * Math.PI * 2;
          const ray = new THREE.Mesh(
            tracker.trackGeo(new THREE.BoxGeometry(0.08, 0.03, 0.22)),
            pMat
          );
          ray.position.set(
            Math.cos(ang) * 0.23,
            headY + 0.04 - Math.sin(ang) * 0.09,
            Math.sin(ang) * 0.21
          );
          ray.rotation.y = -ang;
          group.add(ray);
        }
      } else if (variety === 'lavender') {
        for (let s = 0; s < 5; s++) {
          const floret = new THREE.Mesh(
            tracker.trackGeo(new THREE.SphereGeometry(0.075 - s * 0.008, 8, 6)),
            s % 2 === 0 ? pMat : aMat
          );
          floret.position.set(0, headY - 0.16 + s * 0.095, 0);
          floret.scale.set(0.85, 1.25, 0.85);
          group.add(floret);
        }
      } else {
        // Lily / Daisy
        const core = new THREE.Mesh(
          tracker.trackGeo(new THREE.SphereGeometry(0.09, 10, 8)),
          aMat
        );
        core.position.y = headY + 0.04;
        group.add(core);
        const petalCount = variety === 'lily' ? 6 : 8;
        for (let p = 0; p < petalCount; p++) {
          const ang = (p / petalCount) * Math.PI * 2;
          const petal = new THREE.Mesh(
            tracker.trackGeo(new THREE.BoxGeometry(0.09, 0.03, 0.22)),
            pMat
          );
          petal.position.set(Math.cos(ang) * 0.17, headY + 0.03, Math.sin(ang) * 0.17);
          petal.rotation.y = -ang + Math.PI / 2;
          group.add(petal);
        }
      }

      // Ground sparkle ring marking clickable flower
      const ring = new THREE.Mesh(ringGeo, glowRingMat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.06;
      group.add(ring);

      const hit = new THREE.Mesh(hitboxGeo, invisibleHitMat);
      hit.position.y = headY;
      hit.userData.nodeId = node.nodeId;
      group.add(hit);
    } else {
      // Fruit hanging on fruit tree branch
      const variety = node.variety as EdenFruitVariety;
      const fMat = getFruitMat(node.petalHex, variety);

      const twig = new THREE.Mesh(
        tracker.trackGeo(new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6)),
        stemMat
      );
      twig.position.y = 0.24;
      group.add(twig);

      const fruitLeaf = new THREE.Mesh(leafGeo, stemMat);
      fruitLeaf.position.set(0.11, 0.22, 0);
      fruitLeaf.scale.set(1.0, 0.3, 0.55);
      fruitLeaf.rotation.z = -0.35;
      group.add(fruitLeaf);

      const body = new THREE.Mesh(
        tracker.trackGeo(new THREE.SphereGeometry(0.22, 14, 12)),
        fMat
      );
      if (variety === 'pear') {
        body.scale.set(0.92, 1.24, 0.92);
      }
      body.castShadow = !isSoftwareGl;
      group.add(body);

      // Subtle glowing halo ring around pickable fruit
      const halo = new THREE.Mesh(ringGeo, glowRingMat);
      halo.scale.setScalar(0.95);
      group.add(halo);

      const hit = new THREE.Mesh(hitboxGeo, invisibleHitMat);
      hit.userData.nodeId = node.nodeId;
      group.add(hit);
    }

    scene.add(group);
    map.set(node.nodeId, group);
  });

  return map;
}

export function buildEdenGrassAndButterflies(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  isSoftwareGl: boolean
): { butterflies: THREE.Group[] } {
  // Instanced grass tufts scattered around meadows
  const bladeGeo = tracker.trackGeo(new THREE.ConeGeometry(0.055, 0.36, 4));
  bladeGeo.translate(0, 0.18, 0);
  const bladeMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({ color: '#4ade80', roughness: 0.85 })
  );
  const grassCount = isSoftwareGl ? 320 : 620;
  const grass = new THREE.InstancedMesh(bladeGeo, bladeMat, grassCount);
  const dummy = new THREE.Object3D();
  let placed = 0;

  for (let i = 0; i < grassCount * 2 && placed < grassCount; i++) {
    const ang = i * 2.39996;
    const rad = 4.5 + ((i * 19) % 210) * 0.1;
    const gx = Math.cos(ang) * rad;
    const gz = Math.sin(ang) * rad;
    const scx = getEdenStreamCenterX(gz);
    const shw = getEdenStreamHalfWidth(gz);
    if (Math.abs(gx - scx) < shw + 0.5) continue;
    if (Math.hypot(gx - -14, gz - -10) < 5.6) continue;

    const gy = getEdenTerrainY(gx, gz);
    dummy.position.set(gx, gy, gz);
    dummy.rotation.set(0, (i * 0.6) % (Math.PI * 2), 0);
    dummy.scale.setScalar(0.75 + (i % 4) * 0.22);
    dummy.updateMatrix();
    grass.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  grass.count = placed;
  grass.instanceMatrix.needsUpdate = true;
  grass.computeBoundingSphere();
  scene.add(grass);

  // Butterflies animated later by GSAP
  const wingGeo = tracker.trackGeo(new THREE.PlaneGeometry(0.18, 0.14));
  const butterflyColors = ['#fb7185', '#facc15', '#38bdf8', '#c084fc', '#fb923c'];
  const butterflies: THREE.Group[] = [];

  const butterflyCount = isSoftwareGl ? 6 : 11;
  for (let b = 0; b < butterflyCount; b++) {
    const bGroup = new THREE.Group();
    const wingMat = tracker.trackMat(
      new THREE.MeshBasicMaterial({
        color: butterflyColors[b % butterflyColors.length],
        side: THREE.DoubleSide,
      })
    );
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.x = -0.09;
    leftWing.rotation.x = -Math.PI / 2;
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.x = 0.09;
    rightWing.rotation.x = -Math.PI / 2;
    bGroup.add(leftWing, rightWing);
    bGroup.userData.leftWing = leftWing;
    bGroup.userData.rightWing = rightWing;

    const bx = ((b % 2 === 0 ? -1 : 1) * (6 + (b % 4) * 2.8));
    const bz = -10 + b * 2.1;
    bGroup.position.set(bx, getEdenTerrainY(bx, bz) + 1.45, bz);
    scene.add(bGroup);
    butterflies.push(bGroup);
  }

  return { butterflies };
}

export function buildEdenSunbeamsAndClouds(
  scene: THREE.Scene,
  tracker: EdenResourceTracker,
  isSoftwareGl: boolean
): {
  sunbeams: THREE.Mesh[];
  clouds: Array<{ mesh: THREE.Group; baseX: number; z: number; speed: number }>;
} {
  // Bright Golden Sun Sphere + Halo
  const sunPos = new THREE.Vector3(24, 29, -24);
  const sunCore = new THREE.Mesh(
    tracker.trackGeo(new THREE.SphereGeometry(2.6, 18, 14)),
    tracker.trackMat(
      new THREE.MeshBasicMaterial({ color: '#fef9c3' })
    )
  );
  sunCore.position.copy(sunPos);
  scene.add(sunCore);

  const glowTex = tracker.trackTex(createEdenSunGlowTexture());
  const sunHalo = new THREE.Sprite(
    tracker.trackMat(
      new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      })
    )
  );
  sunHalo.position.copy(sunPos);
  sunHalo.scale.set(16, 16, 1);
  scene.add(sunHalo);

  // Soft Diagonal Sunlight Beams
  const sunbeams: THREE.Mesh[] = [];
  if (!isSoftwareGl) {
    const beamGeo = tracker.trackGeo(new THREE.ConeGeometry(4.2, 34, 16, 1, true));
    const beamAnchors = [
      new THREE.Vector3(-12, 9, -8),
      new THREE.Vector3(0, 9.5, 0),
      new THREE.Vector3(10, 9, 6),
    ];
    for (const anchor of beamAnchors) {
      const beamMat = tracker.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fef08a',
          transparent: true,
          opacity: 0.08,
          side: THREE.DoubleSide,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
        })
      );
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.copy(anchor);
      beam.rotation.z = -0.45;
      beam.rotation.x = 0.36;
      scene.add(beam);
      sunbeams.push(beam);
    }
  }

  // Fluffy Clouds in the blue sky
  const cloudGeo = tracker.trackGeo(new THREE.SphereGeometry(1.4, 10, 8));
  const cloudMat = tracker.trackMat(
    new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      transparent: true,
      opacity: 0.9,
    })
  );
  const clouds: Array<{ mesh: THREE.Group; baseX: number; z: number; speed: number }> = [];
  for (let c = 0; c < 8; c++) {
    const puff = new THREE.Group();
    for (let p = 0; p < 3; p++) {
      const m = new THREE.Mesh(cloudGeo, cloudMat);
      m.position.set((p - 1) * 1.25, p === 1 ? 0.35 : 0, (p % 2) * 0.45);
      m.scale.set(p === 1 ? 1.35 : 0.92, 0.62, 0.9);
      puff.add(m);
    }
    const baseX = -32 + c * 9;
    const cz = -28 + (c % 4) * 16;
    puff.position.set(baseX, 17 + (c % 3) * 2.2, cz);
    scene.add(puff);
    clouds.push({ mesh: puff, baseX, z: cz, speed: 0.45 + (c % 3) * 0.18 });
  }

  return { sunbeams, clouds };
}

/**
 * Attaches GSAP ambient animations for butterflies & sunbeams inside a scoped gsap.context().
 */
export function startEdenAmbientGsap(
  butterflies: THREE.Group[],
  sunbeams: THREE.Mesh[]
): gsap.Context {
  return gsap.context(() => {
    butterflies.forEach((bf, i) => {
      const leftWing = bf.userData.leftWing as THREE.Mesh | undefined;
      const rightWing = bf.userData.rightWing as THREE.Mesh | undefined;
      if (leftWing && rightWing) {
        gsap.to(leftWing.rotation, {
          z: 0.85,
          duration: 0.18 + (i % 3) * 0.03,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
        gsap.to(rightWing.rotation, {
          z: -0.85,
          duration: 0.18 + (i % 3) * 0.03,
          repeat: -1,
          yoyo: true,
          ease: 'sine.inOut',
        });
      }

      gsap.to(bf.position, {
        x: bf.position.x + (i % 2 === 0 ? 3.2 : -3.2),
        y: bf.position.y + 0.65,
        z: bf.position.z + (i % 3 === 0 ? 2.4 : -2.4),
        duration: 3.4 + (i % 4) * 0.65,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    });

    sunbeams.forEach((beam, i) => {
      const mat = beam.material as THREE.MeshBasicMaterial;
      gsap.to(mat, {
        opacity: 0.14,
        duration: 3.2 + i * 0.7,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    });
  });
}

/**
 * GSAP Intro Camera Swoop across Ancient Ruins, Stream & Bridge.
 */
export function playEdenIntroCameraGsap(
  camera: THREE.PerspectiveCamera,
  controlsTarget: THREE.Vector3,
  endCamPos: THREE.Vector3,
  endTargetPos: THREE.Vector3,
  onComplete: () => void
): gsap.core.Timeline {
  camera.position.set(-18, 12.5, 19);
  controlsTarget.set(-3, 1.4, -2);

  const tl = gsap.timeline({ onComplete });
  tl.to(camera.position, {
    x: endCamPos.x,
    y: endCamPos.y,
    z: endCamPos.z,
    duration: 2.1,
    ease: 'power2.inOut',
  }).to(
    controlsTarget,
    {
      x: endTargetPos.x,
      y: endTargetPos.y,
      z: endTargetPos.z,
      duration: 2.1,
      ease: 'power2.inOut',
    },
    0
  );
  return tl;
}

/**
 * GSAP Flower/Fruit Picking Celebration + Sparkling 3D Gem Burst Particles.
 */
export function animateEdenHarvestWithGsap(
  scene: THREE.Scene,
  nodeGroup: THREE.Group,
  onFinished?: () => void
): void {
  const origin = nodeGroup.position.clone();

  // Burst 7 sparkling golden gem shards using GSAP
  const gemGeo = new THREE.OctahedronGeometry(0.14, 0);
  const gemMat = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#fbbf24',
    emissiveIntensity: 0.9,
    roughness: 0.15,
    metalness: 0.5,
    transparent: true,
    opacity: 1,
  });

  const particles: THREE.Mesh[] = [];
  for (let p = 0; p < 7; p++) {
    const shard = new THREE.Mesh(gemGeo, gemMat);
    shard.position.copy(origin).add(new THREE.Vector3(0, 0.45, 0));
    scene.add(shard);
    particles.push(shard);
  }

  const tl = gsap.timeline({
    onComplete: () => {
      nodeGroup.visible = false;
      particles.forEach((m) => scene.remove(m));
      gemGeo.dispose();
      gemMat.dispose();
      onFinished?.();
    },
  });

  tl.to(nodeGroup.position, {
    y: origin.y + 1.35,
    duration: 0.52,
    ease: 'back.out(1.7)',
  })
    .to(
      nodeGroup.rotation,
      {
        y: nodeGroup.rotation.y + Math.PI * 2.5,
        duration: 0.52,
        ease: 'power2.out',
      },
      0
    )
    .to(
      nodeGroup.scale,
      {
        x: 0.01,
        y: 0.01,
        z: 0.01,
        duration: 0.35,
        ease: 'power2.in',
      },
      0.32
    );

  particles.forEach((shard, idx) => {
    const ang = (idx / particles.length) * Math.PI * 2;
    const radius = 0.85 + (idx % 2) * 0.4;
    tl.to(
      shard.position,
      {
        x: origin.x + Math.cos(ang) * radius,
        y: origin.y + 1.65 + (idx % 3) * 0.35,
        z: origin.z + Math.sin(ang) * radius,
        duration: 0.72,
        ease: 'power2.out',
      },
      0.08
    );
    tl.to(
      shard.rotation,
      {
        y: Math.PI * 3,
        x: Math.PI * 1.5,
        duration: 0.72,
      },
      0.08
    );
    tl.to(
      shard.scale,
      {
        x: 0.01,
        y: 0.01,
        z: 0.01,
        duration: 0.35,
        ease: 'power1.in',
      },
      0.46
    );
  });
}
