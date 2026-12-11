import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Maximize2,
  Minimize2,
  RotateCcw,
  Sun,
  Sunset,
} from 'lucide-react';
import {
  getVillageGroundY,
  getVillageStreamCenterX,
  getVillageStreamHalfWidth,
  VILLAGE_BUILDINGS,
  VILLAGE_CAMERA_PRESETS,
  VILLAGE_WATER_LEVEL_Y,
  type VillageBuildingSpec,
  type VillageZoneId,
} from '../../data/villageMenuCatalog';
import type { AppRoute } from '../../types';
import { playTileClick } from '../../utils/gameSfx';
import {
  buildArchedStoneBridge,
  buildVillageAnimal,
  buildVillageBiplane,
  buildVillageBuilding,
  buildVillageLampPost,
  type BuiltVillageAnimal,
  type BuiltVillageBuilding,
  type VillageAnimalKind,
} from './villageBuilders';
import { createVillageTextures } from './villageTextures';

interface VillageMenu3DSceneProps {
  onSelectRoute: (route: AppRoute) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

type VillageLightingMode = 'day' | 'sunset';

interface AnimalAgent {
  actor: BuiltVillageAnimal;
  curve: THREE.CatmullRomCurve3;
  progress: number;
  speedNorm: number;
  phase: number;
  pauseTimer: number;
}

interface SmokeParticle {
  sprite: THREE.Sprite;
  origin: THREE.Vector3;
  age: number;
  life: number;
  driftX: number;
  driftZ: number;
  riseSpeed: number;
  baseScale: number;
}

interface ContrailPuff {
  mesh: THREE.Mesh;
  age: number;
  life: number;
}

// Reusable math scratchpad outside render loop (zero per-frame GC)
const _vec3 = new THREE.Vector3();
const _vec3b = new THREE.Vector3();
const _tan = new THREE.Vector3();
const _nextTan = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildSculptedTerrain(
  textures: ReturnType<typeof createVillageTextures>
): THREE.Mesh {
  const sizeX = 160;
  const sizeZ = 140;
  const segX = 112;
  const segZ = 98;
  const geom = new THREE.PlaneGeometry(sizeX, sizeZ, segX, segZ);
  geom.rotateX(-Math.PI / 2);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const meadowCol = new THREE.Color(0x95b869);
  const brightMeadowCol = new THREE.Color(0xb2cc76);
  const bankSandCol = new THREE.Color(0xcab68b);
  const alpineRockCol = new THREE.Color(0xa6a39a);
  const hillLushCol = new THREE.Color(0x7ba157);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getVillageGroundY(x, z);
    pos.setY(i, y);

    const streamCx = getVillageStreamCenterX(z);
    const streamHw = getVillageStreamHalfWidth(z);
    const distStream = Math.abs(x - streamCx);

    _color.copy(meadowCol);

    // Subtle sunlit pasture variation
    const patchNoise = Math.sin(x * 0.08) * Math.cos(z * 0.09);
    if (patchNoise > 0.15) {
      _color.lerp(brightMeadowCol, Math.min(0.55, patchNoise * 0.6));
    } else if (patchNoise < -0.15) {
      _color.lerp(hillLushCol, Math.min(0.45, -patchNoise * 0.5));
    }

    // Sandy/pebble stream banks
    if (distStream < streamHw + 1.8 && z > -26 && z < 36) {
      const bankFactor = Math.max(0, 1 - distStream / (streamHw + 1.8));
      _color.lerp(bankSandCol, bankFactor * 0.85);
    }

    // Rocky alpine cliff tint on high elevations
    if (y > 3.6) {
      const rockT = Math.min(1, (y - 3.6) / 4.8);
      _color.lerp(alpineRockCol, rockT * 0.82);
    }

    colors[i * 3] = _color.r;
    colors[i * 3 + 1] = _color.g;
    colors[i * 3 + 2] = _color.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    map: textures.meadowGrass,
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.0,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function buildFlowingStreamMesh(
  textures: ReturnType<typeof createVillageTextures>
): THREE.Mesh {
  const zStart = -27;
  const zEnd = 36;
  const lengthSteps = 84;
  const widthSteps = 6;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i <= lengthSteps; i++) {
    const v = i / lengthSteps;
    const z = THREE.MathUtils.lerp(zStart, zEnd, v);
    const cx = getVillageStreamCenterX(z);
    const hw = getVillageStreamHalfWidth(z) + 0.55;

    for (let j = 0; j <= widthSteps; j++) {
      const u = j / widthSteps;
      const x = cx + (u - 0.5) * 2 * hw;
      positions.push(x, VILLAGE_WATER_LEVEL_Y, z);
      uvs.push(u, v);
    }
  }

  const rowStride = widthSteps + 1;
  for (let i = 0; i < lengthSteps; i++) {
    for (let j = 0; j < widthSteps; j++) {
      const a = i * rowStride + j;
      const b = a + 1;
      const c = (i + 1) * rowStride + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x72c6dd,
    map: textures.waterRipple,
    roughness: 0.14,
    metalness: 0.06,
    clearcoat: 0.9,
    clearcoatRoughness: 0.15,
    transparent: true,
    opacity: 0.9,
  });

  const water = new THREE.Mesh(geom, mat);
  water.receiveShadow = true;
  return water;
}

function buildCobblestoneRoadRibbon(
  points: [number, number][],
  width: number,
  textures: ReturnType<typeof createVillageTextures>
): THREE.Mesh {
  const curvePts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
  const curve = new THREE.CatmullRomCurve3(curvePts);
  const steps = Math.max(24, points.length * 10);

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const totalLen = curve.getLength();

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const p = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const perpX = -tangent.z;
    const perpZ = tangent.x;
    const perpLen = Math.hypot(perpX, perpZ) || 1;
    const nx = (perpX / perpLen) * (width / 2);
    const nz = (perpZ / perpLen) * (width / 2);

    const lx = p.x - nx;
    const lz = p.z - nz;
    const rx = p.x + nx;
    const rz = p.z + nz;

    const ly = Math.max(VILLAGE_WATER_LEVEL_Y + 0.15, getVillageGroundY(lx, lz)) + 0.06;
    const ry = Math.max(VILLAGE_WATER_LEVEL_Y + 0.15, getVillageGroundY(rx, rz)) + 0.06;

    positions.push(lx, ly, lz, rx, ry, rz);
    const vCoord = (t * totalLen) / 4.5;
    uvs.push(0, vCoord, 1, vCoord);

    if (i < steps) {
      const base = i * 2;
      indices.push(base, base + 2, base + 1);
      indices.push(base + 1, base + 2, base + 3);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setIndex(indices);
  geom.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    color: 0xe6d6b5,
    map: textures.cobblestone,
    roughness: 0.92,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const mesh = new THREE.Mesh(geom, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function createSkyDome(): { mesh: THREE.Mesh; uniforms: { uTop: { value: THREE.Color }; uHorizon: { value: THREE.Color } } } {
  const uniforms = {
    uTop: { value: new THREE.Color(0x7ec0e6) },
    uHorizon: { value: new THREE.Color(0xdfeef2) },
  };
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      varying vec3 vWorldPos;
      void main() {
        float h = clamp(normalize(vWorldPos).y * 1.45, 0.0, 1.0);
        vec3 col = mix(uHorizon, uTop, pow(h, 0.65));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(145, 24, 16), mat);
  return { mesh, uniforms };
}

export const VillageMenu3DScene: React.FC<VillageMenu3DSceneProps> = ({
  onSelectRoute,
  isFullscreen,
  onToggleFullscreen,
}) => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const onSelectRouteRef = useRef(onSelectRoute);
  onSelectRouteRef.current = onSelectRoute;

  const [hoveredSpec, setHoveredSpec] = useState<VillageBuildingSpec | null>(null);
  const [enteringSpec, setEnteringSpec] = useState<VillageBuildingSpec | null>(null);
  const [activeZone, setActiveZone] = useState<VillageZoneId>('overview');
  const [lightingMode, setLightingMode] = useState<VillageLightingMode>('day');
  const [showSignposts, setShowSignposts] = useState<boolean>(true);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [webglLost, setWebglLost] = useState<boolean>(false);

  const showSignpostsRef = useRef(showSignposts);
  showSignpostsRef.current = showSignposts;

  // Bridge imperative controls from React dock -> Three.js / GSAP engine
  const engineActionsRef = useRef<{
    flyToZone: (zone: VillageZoneId) => void;
    hoverBuilding: (id: string | null) => void;
    enterBuilding: (id: string) => void;
    setLighting: (mode: VillageLightingMode) => void;
  } | null>(null);

  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(320, container.clientHeight);

    const scene = new THREE.Scene();
    const fogColor = new THREE.Color(0xdbe9ea);
    scene.background = fogColor.clone();
    scene.fog = new THREE.FogExp2(fogColor.getHex(), 0.0068);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.5, 260);
    // Start slightly elevated & pulled back for GSAP opening reveal sweep
    camera.position.set(-14, 46, 62);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Mandatory Studio/Pastoral Environment Reflection (RoomEnvironment)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTarget = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmremGenerator.dispose();

    // Sky dome
    const sky = createSkyDome();
    scene.add(sky.mesh);

    // Warm/Cool Storybook Daylight 3-Point Rig
    const hemiLight = new THREE.HemisphereLight(0xdaf0ff, 0x6f8c4a, 0.95);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.15);
    sunLight.position.set(34, 46, 28);
    sunLight.castShadow = !isSoftwareGl;
    sunLight.shadow.mapSize.width = 2048;
    sunLight.shadow.mapSize.height = 2048;
    sunLight.shadow.camera.near = 6;
    sunLight.shadow.camera.far = 140;
    const shadowBound = 46;
    sunLight.shadow.camera.left = -shadowBound;
    sunLight.shadow.camera.right = shadowBound;
    sunLight.shadow.camera.top = shadowBound;
    sunLight.shadow.camera.bottom = -shadowBound;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.03;
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0xbbe1fa, 0.55);
    rimLight.position.set(-36, 24, -32);
    scene.add(rimLight);

    // OrbitControls tuned for storybook diorama inspection
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.maxPolarAngle = Math.PI / 2.22;
    controls.minPolarAngle = 0.34;
    controls.minDistance = 14;
    controls.maxDistance = 76;
    controls.panSpeed = 0.85;
    controls.target.set(0.5, 0.8, -2.0);
    controls.update();

    // Procedural Textures
    const textures = createVillageTextures(renderer);

    // 1. Sculpted Rolling Terrain
    const terrain = buildSculptedTerrain(textures);
    scene.add(terrain);

    // 2. Winding Flowing Stream
    const streamMesh = buildFlowingStreamMesh(textures);
    scene.add(streamMesh);

    // 3. Cobblestone Village Roads Network
    const roadPaths: { pts: [number, number][]; width: number }[] = [
      // South main street (Roadmap -> Vocab -> IPA -> Patterns -> Reading -> Feedback -> Eden)
      {
        pts: [
          [-24, 16.5],
          [-16, 13.0],
          [-8, 10.2],
          [0, 8.2],
          [8, 9.2],
          [16, 12.2],
          [23, 15.8],
        ],
        width: 2.5,
      },
      // Center-north boulevard across lower bridge & upper bridge to Academy hill
      {
        pts: [
          [-18, 1.5],
          [-11.8, 0.4],
          [-4.8, 1.2],
          [3.6, -2.8],
          [6.8, -13.2],
          [2.0, -17.0],
          [11.5, -15.6],
          [21.0, -14.8],
        ],
        width: 2.35,
      },
      // Eastern farm & games loop
      {
        pts: [
          [7.5, -8.5],
          [13.5, -3.5],
          [19.5, -1.5],
          [18.2, 5.5],
          [13.0, 9.5],
          [6.2, 13.8],
          [-2.2, 17.5],
        ],
        width: 2.15,
      },
      // West airfield road (Hangar -> AI -> Club -> Private Clubs)
      {
        pts: [
          [-24.5, 0.5],
          [-18.5, -2.8],
          [-12.0, -7.8],
          [-5.5, -9.5],
          [-18.5, -12.5],
        ],
        width: 2.1,
      },
    ];
    roadPaths.forEach(({ pts, width: w }) => {
      scene.add(buildCobblestoneRoadRibbon(pts, w, textures));
    });

    // 4. Two Iconic Arched Stone Bridges across the winding stream
    const bridgeConfigs = [
      { z: -13.4, rotY: -0.32, span: 6.4 }, // Upper bridge near TOEIC / Leaderboard
      { z: 0.4, rotY: -0.45, span: 6.8 }, // Lower-left bridge near Hangar / Từ vựng
    ];
    bridgeConfigs.forEach(({ z, rotY, span }) => {
      const bx = getVillageStreamCenterX(z);
      const bridge = buildArchedStoneBridge(textures, span, 2.75);
      bridge.position.set(bx, VILLAGE_WATER_LEVEL_Y + 0.08, z);
      bridge.rotation.y = rotY;
      scene.add(bridge);
    });

    // 5. All 24 Interactive Storybook Buildings
    const buildings: BuiltVillageBuilding[] = [];
    const buildingById = new Map<string, BuiltVillageBuilding>();
    const hitProxies: THREE.Object3D[] = [];
    const chimneyOrigins: THREE.Vector3[] = [];

    for (const spec of VILLAGE_BUILDINGS) {
      const built = buildVillageBuilding(spec, textures, isSoftwareGl);
      const gy = Math.max(VILLAGE_WATER_LEVEL_Y + 0.35, getVillageGroundY(spec.x, spec.z));
      built.baseY = gy;
      built.group.position.set(spec.x, gy, spec.z);
      scene.add(built.group);
      buildings.push(built);
      buildingById.set(spec.id, built);
      hitProxies.push(built.hitProxy);

      // Compute world positions for every chimney smoke source
      built.group.updateMatrixWorld(true);
      built.chimneyWorldOffsets.forEach((localOffset) => {
        const worldPos = localOffset.clone().applyMatrix4(built.group.matrixWorld);
        chimneyOrigins.push(worldPos);
      });
    }

    // 6. Parked Vintage Biplane outside Phi công 3D Hangar (like reference artwork)
    const parkedPlane = buildVillageBiplane(0xf4ead3, 0xc84b31);
    const parkedX = -25.4;
    const parkedZ = 1.6;
    const parkedY = getVillageGroundY(parkedX, parkedZ) + 0.62;
    parkedPlane.group.position.set(parkedX, parkedY, parkedZ);
    parkedPlane.group.rotation.y = 1.15;
    parkedPlane.group.scale.setScalar(0.95);
    scene.add(parkedPlane.group);

    // 7. Flying Airplane High in the Sky + Contrail Puffs
    const skyPlane = buildVillageBiplane(0xfff5dc, 0xd63c2f);
    skyPlane.group.scale.setScalar(1.18);
    scene.add(skyPlane.group);

    const planeFlightCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-34, 15.5, -14),
        new THREE.Vector3(-12, 17.8, -26),
        new THREE.Vector3(18, 19.2, -22),
        new THREE.Vector3(34, 16.8, 2),
        new THREE.Vector3(18, 15.2, 22),
        new THREE.Vector3(-8, 16.6, 18),
        new THREE.Vector3(-30, 14.8, 8),
      ],
      true,
      'catmullrom',
      0.5
    );

    const contrailPuffs: ContrailPuff[] = [];
    const contrailGeo = new THREE.SphereGeometry(0.24, 7, 7);
    const contrailMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    for (let i = 0; i < 26; i++) {
      const mesh = new THREE.Mesh(contrailGeo, contrailMat.clone());
      mesh.visible = false;
      scene.add(mesh);
      contrailPuffs.push({ mesh, age: 99, life: 2.2 });
    }
    let contrailCursor = 0;
    let contrailSpawnTimer = 0;

    // 8. Roaming Village Animals (Dogs, Cats, Pigs, Chickens)
    const animalDefinitions: {
      kind: VillageAnimalKind;
      variant: number;
      waypoints: [number, number][];
    }[] = [
      // 3 Playful Dogs running along village streets & meadows
      {
        kind: 'dog',
        variant: 0,
        waypoints: [
          [-16, 13.5],
          [-6, 10.6],
          [3, 9.0],
          [11, 11.2],
          [4, 14.8],
          [-9, 13.0],
        ],
      },
      {
        kind: 'dog',
        variant: 1,
        waypoints: [
          [-19, -2.0],
          [-12, -7.2],
          [-5, -8.5],
          [-13, -3.8],
          [-21, 1.5],
        ],
      },
      {
        kind: 'dog',
        variant: 2,
        waypoints: [
          [7, -13.5],
          [14, -14.2],
          [16, -3.5],
          [11, -3.2],
          [6, -5.8],
        ],
      },
      // 3 Agile Cats patrolling Café, Story Cottage & Garden walls
      {
        kind: 'cat',
        variant: 0,
        waypoints: [
          [2.5, 5.5],
          [8.0, 5.8],
          [8.6, 0.5],
          [3.5, -1.2],
          [1.8, 2.2],
        ],
      },
      {
        kind: 'cat',
        variant: 1,
        waypoints: [
          [16.8, 12.2],
          [21.0, 15.8],
          [26.4, 14.5],
          [26.2, 6.2],
          [18.8, 7.6],
        ],
      },
      {
        kind: 'cat',
        variant: 2,
        waypoints: [
          [-14.0, 11.4],
          [-7.5, 9.2],
          [-6.2, 6.8],
          [-13.5, 9.5],
        ],
      },
      // 3 Rosy Pigs scurrying happily around Nông trại vui vẻ & east meadow
      {
        kind: 'pig',
        variant: 0,
        waypoints: [
          [19.8, -1.0],
          [24.5, 1.2],
          [28.5, -1.6],
          [26.8, -7.8],
          [20.2, -7.2],
        ],
      },
      {
        kind: 'pig',
        variant: 1,
        waypoints: [
          [20.8, 2.2],
          [25.6, 3.8],
          [28.0, 0.2],
          [22.5, -0.4],
        ],
      },
      {
        kind: 'pig',
        variant: 2,
        waypoints: [
          [18.2, -9.8],
          [21.5, -11.5],
          [24.2, -8.8],
          [19.5, -7.5],
        ],
      },
      // 5 Lively Chickens & Rooster pecking around farmyard, plaza & west meadow
      {
        kind: 'chicken',
        variant: 0,
        waypoints: [
          [20.4, -5.2],
          [22.2, -2.2],
          [24.8, -1.4],
          [22.0, -6.4],
        ],
      },
      {
        kind: 'chicken',
        variant: 1,
        waypoints: [
          [18.8, 1.4],
          [20.8, 3.0],
          [19.2, 5.2],
          [17.4, 2.8],
        ],
      },
      {
        kind: 'chicken',
        variant: 2,
        waypoints: [
          [12.4, -10.8],
          [15.4, -11.4],
          [14.2, -3.5],
          [11.2, -5.5],
        ],
      },
      {
        kind: 'chicken',
        variant: 3,
        waypoints: [
          [-20.8, 8.8],
          [-18.6, 11.6],
          [-21.5, 14.5],
          [-23.8, 10.6],
        ],
      },
      {
        kind: 'chicken',
        variant: 4,
        waypoints: [
          [1.2, 16.5],
          [4.2, 14.5],
          [2.8, 19.8],
          [-1.5, 18.8],
        ],
      },
    ];

    const animalAgents: AnimalAgent[] = animalDefinitions.map((def, idx) => {
      const actor = buildVillageAnimal(def.kind, def.variant);
      actor.group.scale.setScalar(def.kind === 'chicken' ? 1.15 : 1.05);
      // Soft contact shadow beneath each animal
      const aShadow = new THREE.Mesh(
        new THREE.CircleGeometry(def.kind === 'chicken' ? 0.34 : 0.56, 10),
        new THREE.MeshBasicMaterial({
          map: textures.contactShadow,
          transparent: true,
          depthWrite: false,
          opacity: 0.45,
        })
      );
      aShadow.rotation.x = -Math.PI / 2;
      aShadow.position.y = 0.03;
      actor.group.add(aShadow);
      scene.add(actor.group);

      const pts = def.waypoints.map(([x, z]) => {
        const y = Math.max(VILLAGE_WATER_LEVEL_Y + 0.3, getVillageGroundY(x, z));
        return new THREE.Vector3(x, y, z);
      });
      const curve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.5);
      const len = Math.max(1, curve.getLength());
      return {
        actor,
        curve,
        progress: (idx * 0.17) % 1,
        speedNorm: actor.speed / len,
        phase: idx * 1.9,
        pauseTimer: 0,
      };
    });

    // 9. Rising Chimney Smoke Particles from EVERY Chimney in the Village
    const smokeParticles: SmokeParticle[] = [];
    const puffsPerChimney = 5;
    chimneyOrigins.forEach((origin, cIdx) => {
      for (let k = 0; k < puffsPerChimney; k++) {
        const mat = new THREE.SpriteMaterial({
          map: textures.smokePuff,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const sprite = new THREE.Sprite(mat);
        const life = 3.2 + ((cIdx + k) % 4) * 0.45;
        const startAge = (k / puffsPerChimney) * life;
        sprite.position.copy(origin);
        scene.add(sprite);
        smokeParticles.push({
          sprite,
          origin,
          age: startAge,
          life,
          driftX: 0.38 + ((cIdx * 7 + k) % 5) * 0.07,
          driftZ: -0.18 + ((cIdx * 3 + k) % 4) * 0.08,
          riseSpeed: 0.85 + ((cIdx + k) % 3) * 0.15,
          baseScale: 0.55 + ((cIdx + k) % 3) * 0.12,
        });
      }
    });

    // 10. Instanced Storybook Trees (Deciduous + Alpine Pines) & Fluffy Sky Clouds
    const treePositions: { x: number; z: number; scale: number; isPine: boolean; tint: number }[] = [];
    let tSeed = 4242;
    const tRand = () => {
      tSeed = (tSeed * 16807) % 2147483647;
      return (tSeed - 1) / 2147483646;
    };

    const isClearOfBuildingsAndStream = (tx: number, tz: number): boolean => {
      const scx = getVillageStreamCenterX(tz);
      if (Math.abs(tx - scx) < getVillageStreamHalfWidth(tz) + 2.4 && tz > -26 && tz < 34) {
        return false;
      }
      for (const b of VILLAGE_BUILDINGS) {
        if (Math.hypot(tx - b.x, tz - b.z) < 4.7) return false;
      }
      // Keep center plaza clear for view clarity
      if (Math.hypot(tx - 0, tz - 4) < 5.5) return false;
      return true;
    };

    // Place curated pastoral & perimeter trees framing the entire valley
    for (let i = 0; i < 240; i++) {
      const angle = tRand() * Math.PI * 2;
      const ringBias = i < 165 ? 27 + tRand() * 34 : 9 + tRand() * 20;
      const tx = Math.cos(angle) * ringBias * 1.18;
      const tz = Math.sin(angle) * ringBias * 0.92;
      if (tx < -66 || tx > 66 || tz < -55 || tz > 48) continue;
      if (!isClearOfBuildingsAndStream(tx, tz)) continue;
      const isPine = (tx > 12 && tz < -8) || tRand() < 0.34;
      treePositions.push({
        x: tx,
        z: tz,
        scale: 0.78 + tRand() * 0.65,
        isPine,
        tint: tRand(),
      });
    }

    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4a2d, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
    const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 });

    const decTrees = treePositions.filter((t) => !t.isPine);
    const pineTrees = treePositions.filter((t) => t.isPine);

    const decTrunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.18, 0.28, 1.5, 6),
      trunkMat,
      Math.max(1, decTrees.length)
    );
    const decCrowns = new THREE.InstancedMesh(
      new THREE.DodecahedronGeometry(1.22, 1),
      leafMat,
      Math.max(1, decTrees.length)
    );
    decTrunks.castShadow = !isSoftwareGl;
    decCrowns.castShadow = !isSoftwareGl;
    decCrowns.receiveShadow = true;

    const leafPalette = [0x6e9c46, 0x7fae4f, 0x5c8c3c, 0x8fb856, 0x689143];
    decTrees.forEach((t, idx) => {
      const gy = getVillageGroundY(t.x, t.z);
      _dummy.position.set(t.x, gy + 0.72 * t.scale, t.z);
      _dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
      _dummy.scale.setScalar(t.scale);
      _dummy.updateMatrix();
      decTrunks.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(t.x, gy + 2.05 * t.scale, t.z);
      _dummy.scale.set(t.scale * 1.05, t.scale * 0.92, t.scale * 1.05);
      _dummy.updateMatrix();
      decCrowns.setMatrixAt(idx, _dummy.matrix);

      _color.setHex(leafPalette[Math.floor(t.tint * leafPalette.length) % leafPalette.length]);
      decCrowns.setColorAt(idx, _color);
    });
    decTrunks.computeBoundingSphere();
    decCrowns.computeBoundingSphere();
    scene.add(decTrunks, decCrowns);

    const pineTrunks = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.16, 0.26, 1.35, 6),
      trunkMat,
      Math.max(1, pineTrees.length)
    );
    const pineCones = new THREE.InstancedMesh(
      new THREE.ConeGeometry(1.1, 3.1, 7),
      pineMat,
      Math.max(1, pineTrees.length)
    );
    pineTrunks.castShadow = !isSoftwareGl;
    pineCones.castShadow = !isSoftwareGl;
    pineCones.receiveShadow = true;

    const pinePalette = [0x456f42, 0x3b623b, 0x517d4a, 0x4b7444];
    pineTrees.forEach((t, idx) => {
      const gy = getVillageGroundY(t.x, t.z);
      _dummy.position.set(t.x, gy + 0.65 * t.scale, t.z);
      _dummy.rotation.set(0, t.tint * Math.PI * 2, 0);
      _dummy.scale.setScalar(t.scale);
      _dummy.updateMatrix();
      pineTrunks.setMatrixAt(idx, _dummy.matrix);

      _dummy.position.set(t.x, gy + 2.55 * t.scale, t.z);
      _dummy.scale.setScalar(t.scale);
      _dummy.updateMatrix();
      pineCones.setMatrixAt(idx, _dummy.matrix);

      _color.setHex(pinePalette[Math.floor(t.tint * pinePalette.length) % pinePalette.length]);
      pineCones.setColorAt(idx, _color);
    });
    pineTrunks.computeBoundingSphere();
    pineCones.computeBoundingSphere();
    scene.add(pineTrunks, pineCones);

    // Village vintage lamp posts along central square & bridges
    const lampCoords: [number, number][] = [
      [-9.5, 4.8],
      [-3.5, 8.6],
      [2.8, 5.2],
      [9.6, -5.2],
      [1.8, -14.2],
      [-14.5, -3.5],
      [14.2, 7.6],
    ];
    lampCoords.forEach(([lx, lz]) => {
      const lamp = buildVillageLampPost();
      lamp.position.set(lx, Math.max(VILLAGE_WATER_LEVEL_Y + 0.35, getVillageGroundY(lx, lz)), lz);
      scene.add(lamp);
    });

    // Fluffy stylized drifting 3D clouds
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      metalness: 0.0,
      transparent: true,
      opacity: 0.9,
    });
    const clouds: { group: THREE.Group; speed: number }[] = [];
    for (let c = 0; c < 9; c++) {
      const cg = new THREE.Group();
      const puffs = 3 + (c % 3);
      for (let p = 0; p < puffs; p++) {
        const s = 1.6 + ((c + p) % 3) * 0.65;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(s, 10, 8), cloudMat);
        puff.position.set((p - (puffs - 1) / 2) * 1.9, (p % 2) * 0.55, ((p + c) % 2 - 0.5) * 0.8);
        puff.scale.set(1.25, 0.72, 0.95);
        cg.add(puff);
      }
      cg.position.set(-55 + c * 14, 24 + (c % 3) * 3.8, -32 + (c % 4) * 16);
      scene.add(cg);
      clouds.push({ group: cg, speed: 0.55 + (c % 3) * 0.22 });
    }

    // Pre-warm shaders once on GPU
    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // --- GSAP Interactive Choreography ---
    let activeCameraTween: gsap.core.Timeline | null = null;
    const cancelCameraTween = () => {
      if (activeCameraTween) {
        activeCameraTween.kill();
        activeCameraTween = null;
      }
    };
    controls.addEventListener('start', cancelCameraTween);

    // Smooth GSAP entrance sweep on mount
    const overviewPreset = VILLAGE_CAMERA_PRESETS[0];
    activeCameraTween = gsap.timeline();
    activeCameraTween.to(camera.position, {
      x: overviewPreset.position[0],
      y: overviewPreset.position[1],
      z: overviewPreset.position[2],
      duration: 1.55,
      ease: 'power3.out',
    });

    let currentHoveredId: string | null = null;
    let isEnteringRoute = false;

    const applyHoverState = (nextId: string | null) => {
      if (nextId === currentHoveredId || isEnteringRoute) return;

      // Restore previous hovered building smoothly via GSAP
      if (currentHoveredId) {
        const prev = buildingById.get(currentHoveredId);
        if (prev) {
          const baseScale = prev.spec.scale ?? 1;
          gsap.to(prev.group.scale, {
            x: baseScale,
            y: baseScale,
            z: baseScale,
            duration: 0.28,
            ease: 'power2.out',
            overwrite: 'auto',
          });
          gsap.to(prev.group.position, {
            y: prev.baseY,
            duration: 0.28,
            ease: 'power2.out',
            overwrite: 'auto',
          });
          prev.windowMeshes.forEach((wm) => {
            const mat = wm.material as THREE.MeshStandardMaterial;
            gsap.to(mat, { emissiveIntensity: 0.35, duration: 0.25, overwrite: 'auto' });
          });
        }
      }

      currentHoveredId = nextId;
      renderer.domElement.style.cursor = nextId ? 'pointer' : 'grab';

      if (nextId) {
        const next = buildingById.get(nextId);
        if (next) {
          const baseScale = next.spec.scale ?? 1;
          gsap.to(next.group.scale, {
            x: baseScale * 1.075,
            y: baseScale * 1.09,
            z: baseScale * 1.075,
            duration: 0.34,
            ease: 'back.out(2.2)',
            overwrite: 'auto',
          });
          gsap.to(next.group.position, {
            y: next.baseY + 0.18,
            duration: 0.3,
            ease: 'power2.out',
            overwrite: 'auto',
          });
          next.windowMeshes.forEach((wm) => {
            const mat = wm.material as THREE.MeshStandardMaterial;
            gsap.to(mat, { emissiveIntensity: 1.05, duration: 0.25, overwrite: 'auto' });
          });
          setHoveredSpec(next.spec);
        }
      } else {
        setHoveredSpec(null);
      }
    };

    const flyToZone = (zoneId: VillageZoneId) => {
      if (isEnteringRoute) return;
      const preset =
        VILLAGE_CAMERA_PRESETS.find((p) => p.id === zoneId) ?? VILLAGE_CAMERA_PRESETS[0];
      cancelCameraTween();
      setActiveZone(preset.id);
      activeCameraTween = gsap.timeline();
      activeCameraTween.to(
        camera.position,
        {
          x: preset.position[0],
          y: preset.position[1],
          z: preset.position[2],
          duration: 1.05,
          ease: 'power3.inOut',
        },
        0
      );
      activeCameraTween.to(
        controls.target,
        {
          x: preset.target[0],
          y: preset.target[1],
          z: preset.target[2],
          duration: 1.05,
          ease: 'power3.inOut',
        },
        0
      );
    };

    const enterBuilding = (buildingId: string) => {
      if (isEnteringRoute) return;
      const target = buildingById.get(buildingId);
      if (!target) return;
      isEnteringRoute = true;
      playTileClick();
      setEnteringSpec(target.spec);
      cancelCameraTween();

      const bx = target.spec.x;
      const by = target.baseY + 1.6;
      const bz = target.spec.z;
      const baseScale = target.spec.scale ?? 1;

      const tl = gsap.timeline({
        onComplete: () => {
          onSelectRouteRef.current(target.spec.route);
        },
      });
      activeCameraTween = tl;

      tl.to(
        target.group.scale,
        {
          x: baseScale * 1.13,
          y: baseScale * 1.15,
          z: baseScale * 1.13,
          duration: 0.22,
          ease: 'back.out(2)',
        },
        0
      );
      tl.to(
        camera.position,
        {
          x: bx + Math.sin(target.spec.rotY) * 8.5,
          y: by + 7.2,
          z: bz + Math.cos(target.spec.rotY) * 10.5,
          duration: 0.62,
          ease: 'power3.inOut',
        },
        0
      );
      tl.to(
        controls.target,
        {
          x: bx,
          y: by,
          z: bz,
          duration: 0.58,
          ease: 'power3.inOut',
        },
        0
      );
    };

    const setLighting = (mode: VillageLightingMode) => {
      setLightingMode(mode);
      const isSunset = mode === 'sunset';
      const targetSkyTop = new THREE.Color(isSunset ? 0x5c6f9e : 0x7ec0e6);
      const targetSkyHorizon = new THREE.Color(isSunset ? 0xf5b982 : 0xdfeef2);
      const targetFog = new THREE.Color(isSunset ? 0xf0be90 : 0xdbe9ea);
      const targetSun = new THREE.Color(isSunset ? 0xffa75e : 0xfff1d6);

      gsap.to(sky.uniforms.uTop.value, {
        r: targetSkyTop.r,
        g: targetSkyTop.g,
        b: targetSkyTop.b,
        duration: 1.0,
        ease: 'power2.inOut',
      });
      gsap.to(sky.uniforms.uHorizon.value, {
        r: targetSkyHorizon.r,
        g: targetSkyHorizon.g,
        b: targetSkyHorizon.b,
        duration: 1.0,
        ease: 'power2.inOut',
      });
      gsap.to(fogColor, {
        r: targetFog.r,
        g: targetFog.g,
        b: targetFog.b,
        duration: 1.0,
        ease: 'power2.inOut',
        onUpdate: () => {
          (scene.fog as THREE.FogExp2).color.copy(fogColor);
          (scene.background as THREE.Color).copy(fogColor);
        },
      });
      gsap.to(sunLight.color, {
        r: targetSun.r,
        g: targetSun.g,
        b: targetSun.b,
        duration: 1.0,
      });
      gsap.to(sunLight.position, {
        x: isSunset ? -38 : 34,
        y: isSunset ? 18 : 46,
        z: isSunset ? 24 : 28,
        duration: 1.1,
        ease: 'power2.inOut',
      });
      gsap.to(sunLight, {
        intensity: isSunset ? 1.85 : 2.15,
        duration: 1.0,
      });
      gsap.to(hemiLight, {
        intensity: isSunset ? 0.65 : 0.95,
        duration: 1.0,
      });
      buildings.forEach((b) => {
        b.windowMeshes.forEach((wm) => {
          const mat = wm.material as THREE.MeshStandardMaterial;
          gsap.to(mat, {
            emissiveIntensity: isSunset ? 1.15 : 0.35,
            duration: 0.9,
          });
        });
      });
    };

    engineActionsRef.current = {
      flyToZone,
      hoverBuilding: applyHoverState,
      enterBuilding,
      setLighting,
    };

    // Raycaster for 3D building hover & click (throttled on pointermove)
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let lastMoveCheck = 0;
    let pointerDownX = 0;
    let pointerDownY = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerMove = (e: PointerEvent) => {
      const now = performance.now();
      if (now - lastMoveCheck < 45) return;
      lastMoveCheck = now;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.buildingId as string | undefined;
        applyHoverState(bId ?? null);
      } else {
        applyHoverState(null);
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownX = e.clientX;
      pointerDownY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      // Distinguish deliberate click from orbit drag
      if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 7) return;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(hitProxies, false);
      if (hits.length > 0) {
        const bId = hits[0].object.userData.buildingId as string | undefined;
        if (bId) enterBuilding(bId);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);

    // Responsive ResizeObserver
    let viewW = width;
    let viewH = height;
    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(320, container.clientHeight);
      if (w === viewW && h === viewH) return;
      viewW = w;
      viewH = h;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    // --- Main Living Village Render Loop (Software-WebGL Paced) ---
    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();
    let planeProgress = 0.08;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const dt = Math.min(0.08, clock.getDelta());
      const elapsed = clock.elapsedTime;

      controls.update();

      // 1. Flowing Stream Current Animation
      textures.waterRipple.offset.y -= dt * 0.45;
      textures.waterRipple.offset.x = Math.sin(elapsed * 0.8) * 0.04;

      // 2. Flying Vintage Biplane + Spinning Propeller + Sky Contrail Puffs
      planeProgress = (planeProgress + dt * 0.036) % 1;
      planeFlightCurve.getPointAt(planeProgress, _vec3);
      planeFlightCurve.getTangentAt(planeProgress, _tan);
      planeFlightCurve.getTangentAt((planeProgress + 0.015) % 1, _nextTan);

      skyPlane.group.position.copy(_vec3);
      skyPlane.group.position.y += Math.sin(elapsed * 1.9) * 0.32;
      _vec3b.copy(skyPlane.group.position).add(_tan);
      skyPlane.group.lookAt(_vec3b);
      // Natural banking roll into turns
      const turnCrossY = _tan.x * _nextTan.z - _tan.z * _nextTan.x;
      skyPlane.group.rotateZ(THREE.MathUtils.clamp(turnCrossY * 6.5, -0.55, 0.55));
      skyPlane.propeller.rotation.z += dt * 28;
      // Gentle idle propeller tick on parked hangar plane
      parkedPlane.propeller.rotation.z += dt * 2.2;

      contrailSpawnTimer += dt;
      if (contrailSpawnTimer >= 0.095) {
        contrailSpawnTimer = 0;
        const puff = contrailPuffs[contrailCursor];
        contrailCursor = (contrailCursor + 1) % contrailPuffs.length;
        puff.age = 0;
        puff.mesh.visible = true;
        puff.mesh.position.copy(skyPlane.group.position).addScaledVector(_tan, -1.65);
        puff.mesh.scale.setScalar(0.55);
        (puff.mesh.material as THREE.MeshBasicMaterial).opacity = 0.58;
      }
      for (let i = 0; i < contrailPuffs.length; i++) {
        const p = contrailPuffs[i];
        if (!p.mesh.visible) continue;
        p.age += dt;
        const u = p.age / p.life;
        if (u >= 1) {
          p.mesh.visible = false;
        } else {
          p.mesh.scale.setScalar(0.55 + u * 2.3);
          p.mesh.position.y += dt * 0.22;
          (p.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - u) * 0.45;
        }
      }

      // 3. Roaming & Running Village Animals (Dogs, Cats, Pigs, Chickens)
      for (let i = 0; i < animalAgents.length; i++) {
        const agent = animalAgents[i];
        const { actor } = agent;
        agent.progress = (agent.progress + dt * agent.speedNorm) % 1;
        agent.curve.getPointAt(agent.progress, _vec3);
        agent.curve.getTangentAt(agent.progress, _tan);

        const groundY = Math.max(VILLAGE_WATER_LEVEL_Y + 0.28, getVillageGroundY(_vec3.x, _vec3.z));
        actor.group.position.set(_vec3.x, groundY, _vec3.z);
        actor.group.rotation.y = Math.atan2(_tan.x, _tan.z);

        const gait = elapsed * actor.strideFreq + agent.phase;
        const bounce = Math.abs(Math.sin(gait)) * (actor.kind === 'dog' ? 0.09 : 0.055);
        actor.bodyPivot.position.y = bounce;

        if (actor.legs.length >= 4) {
          const swing = Math.sin(gait) * (actor.kind === 'dog' ? 0.65 : 0.48);
          actor.legs[0].rotation.x = swing;
          actor.legs[3].rotation.x = swing;
          actor.legs[1].rotation.x = -swing;
          actor.legs[2].rotation.x = -swing;
        } else if (actor.legs.length === 2) {
          const swing = Math.sin(gait) * 0.55;
          actor.legs[0].rotation.x = swing;
          actor.legs[1].rotation.x = -swing;
        }

        if (actor.tailPivot) {
          actor.tailPivot.rotation.z =
            Math.sin(elapsed * (actor.kind === 'dog' ? 14 : 5.5) + agent.phase) *
            (actor.kind === 'dog' ? 0.52 : 0.28);
        }

        if (actor.wings) {
          const flap = Math.max(0, Math.sin(elapsed * 5.2 + agent.phase)) * 0.42;
          actor.wings[0].rotation.z = flap;
          actor.wings[1].rotation.z = -flap;
          actor.headPivot.rotation.x = Math.sin(elapsed * 4.5 + agent.phase) * 0.22;
        } else {
          actor.headPivot.rotation.x = Math.sin(gait * 0.5) * 0.08;
        }
      }

      // 4. Rising Chimney Smoke Puffs
      for (let i = 0; i < smokeParticles.length; i++) {
        const sp = smokeParticles[i];
        sp.age += dt;
        if (sp.age >= sp.life) {
          sp.age -= sp.life;
        }
        const t = sp.age / sp.life;
        sp.sprite.position.set(
          sp.origin.x + sp.driftX * sp.age + Math.sin(elapsed * 1.4 + i) * 0.16 * t,
          sp.origin.y + sp.riseSpeed * sp.age,
          sp.origin.z + sp.driftZ * sp.age
        );
        const s = sp.baseScale * (0.55 + t * 2.15);
        sp.sprite.scale.set(s, s, 1);
        const fade = t < 0.18 ? t / 0.18 : 1 - (t - 0.18) / 0.82;
        (sp.sprite.material as THREE.SpriteMaterial).opacity = Math.max(0, fade * 0.58);
      }

      // 5. Windmill Sails, Courtyard Fountains, School Bell & Drifting Clouds
      for (let i = 0; i < buildings.length; i++) {
        const b = buildings[i];
        if (b.windmillBlades) {
          b.windmillBlades.rotation.z -= dt * 1.15;
        }
        if (b.fountainSpray) {
          b.fountainSpray.rotation.y += dt * 1.8;
          b.fountainSpray.scale.y = 0.88 + Math.sin(elapsed * 5.5 + i) * 0.16;
        }
        if (b.bellPivot) {
          b.bellPivot.rotation.z = Math.sin(elapsed * 2.4) * 0.18;
        }
      }

      for (let i = 0; i < clouds.length; i++) {
        const c = clouds[i];
        c.group.position.x += dt * c.speed;
        if (c.group.position.x > 72) c.group.position.x = -72;
      }

      renderer.render(scene, camera);

      // 6. Project Crisp Storybook Wooden Signposts directly to DOM (Zero React re-renders)
      if (showSignpostsRef.current) {
        const halfW = viewW * 0.5;
        const halfH = viewH * 0.5;
        for (let i = 0; i < buildings.length; i++) {
          const b = buildings[i];
          const el = labelRefs.current[b.spec.id];
          if (!el) continue;
          _proj.set(
            b.spec.x,
            b.baseY + b.spec.labelHeight * (b.spec.scale ?? 1),
            b.spec.z
          );
          _proj.project(camera);
          if (_proj.z > 1 || _proj.x < -1.15 || _proj.x > 1.15 || _proj.y < -1.15 || _proj.y > 1.15) {
            el.style.opacity = '0';
            el.style.pointerEvents = 'none';
            continue;
          }
          const sx = _proj.x * halfW + halfW;
          const sy = -_proj.y * halfH + halfH;
          el.style.opacity = '1';
          el.style.pointerEvents = 'auto';
          el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    tick();

    return () => {
      disposed = true;
      cancelCameraTween();
      gsap.killTweensOf(camera.position);
      gsap.killTweensOf(controls.target);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', cancelCameraTween);
      controls.dispose();
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) {
            m.material.forEach((mat) => mat.dispose());
          } else {
            m.material?.dispose();
          }
        } else if ((obj as THREE.Sprite).isSprite) {
          (obj as THREE.Sprite).material?.dispose();
        }
      });
      textures.dispose();
      envTarget.dispose();
      renderer.dispose();
      engineActionsRef.current = null;
    };
  }, []);

  const handleZoneSelect = useCallback((zone: VillageZoneId) => {
    playTileClick();
    engineActionsRef.current?.flyToZone(zone);
  }, []);

  const handleToggleLighting = useCallback(() => {
    const next: VillageLightingMode = lightingMode === 'day' ? 'sunset' : 'day';
    playTileClick();
    engineActionsRef.current?.setLighting(next);
  }, [lightingMode]);

  return (
    <div
      className={`relative w-full overflow-hidden select-none bg-[#d8e8ec] ${
        isFullscreen
          ? 'fixed inset-0 z-50 h-screen'
          : 'rounded-2xl border border-slate-200 dark:border-slate-800 h-[calc(100vh-8.25rem)] min-h-[540px]'
      }`}
    >
      {/* Dedicated Isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {/* Crisp Projected Storybook Wooden Signposts Layer (Direct DOM transform updates) */}
      <div
        className={`pointer-events-none absolute inset-0 z-10 overflow-hidden transition-opacity duration-200 ${
          showSignposts ? 'opacity-100' : 'opacity-0'
        }`}
      >
        {VILLAGE_BUILDINGS.map((spec) => {
          const isHovered = hoveredSpec?.id === spec.id;
          return (
            <button
              key={spec.id}
              ref={(el) => {
                labelRefs.current[spec.id] = el;
              }}
              type="button"
              onMouseEnter={() => engineActionsRef.current?.hoverBuilding(spec.id)}
              onMouseLeave={() => engineActionsRef.current?.hoverBuilding(null)}
              onClick={() => engineActionsRef.current?.enterBuilding(spec.id)}
              style={{ opacity: 0, willChange: 'transform' }}
              className={`absolute top-0 left-0 px-2.5 py-1 rounded-lg border-2 font-extrabold text-[11px] sm:text-xs leading-tight whitespace-nowrap shadow-md transition-colors cursor-pointer ${
                isHovered
                  ? 'bg-[#FF6B00] text-white border-[#FFF3D6] z-30 shadow-lg'
                  : 'bg-[#F8E7C1]/95 text-[#3B2614] border-[#8A5A32] hover:bg-[#FF6B00] hover:text-white hover:border-[#FFF3D6]'
              }`}
            >
              {spec.label}
            </button>
          );
        })}
      </div>

      {/* Minimal Top-Left Village Title Header */}
      <div className="pointer-events-none absolute top-3.5 left-3.5 z-20 flex items-center gap-2.5">
        <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl bg-slate-950/82 border border-white/15 px-3.5 py-2 text-white shadow-lg">
          <Compass className="w-4 h-4 text-[#FF8C2E] shrink-0" />
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold tracking-tight leading-none whitespace-nowrap">
              Ngôi Làng Học Tập 3D
            </h2>
            <p className="text-[11px] text-slate-300 leading-tight mt-0.5 whitespace-nowrap">
              Kéo để xoay · Cuộn để thu phóng · Nhấp vào nhà để vào
            </p>
          </div>
        </div>
      </div>

      {/* Active Hovered / Entering Landmark Callout (Positioned above bottom dock) */}
      {(enteringSpec || hoveredSpec) && (
        <div className="pointer-events-none absolute bottom-24 left-1/2 -translate-x-1/2 z-20 max-w-[92vw]">
          <div className="rounded-xl bg-slate-950/88 border border-amber-300/35 px-4 py-2 text-center shadow-xl">
            <div className="text-xs sm:text-sm font-extrabold text-amber-300 whitespace-nowrap">
              {enteringSpec ? `Đang vào ${enteringSpec.label}...` : hoveredSpec?.label}
            </div>
            <div className="text-[11px] text-slate-200 mt-0.5 max-w-md truncate">
              {(enteringSpec ?? hoveredSpec)?.subtitle}
            </div>
          </div>
        </div>
      )}

      {/* WebGL Context Lost Fallback */}
      {webglLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/85 p-6 text-center text-white">
          <div className="max-w-sm space-y-2">
            <p className="text-base font-extrabold">Ngữ cảnh đồ họa 3D tạm gián đoạn</p>
            <p className="text-xs text-slate-300">
              Vui lòng tải lại trang hoặc chọn tính năng từ thanh điều hướng bên trái.
            </p>
          </div>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Side-Panel Clutter) */}
      <div
        className={`absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center transition-transform duration-300 ease-out max-w-[95vw] ${
          dockCollapsed ? 'bottom-3 translate-y-[calc(100%-2.1rem)]' : 'bottom-3.5 translate-y-0'
        }`}
      >
        <button
          type="button"
          onClick={() => setDockCollapsed((v) => !v)}
          className="mb-1 inline-flex items-center gap-1.5 rounded-t-lg rounded-b-md bg-slate-950/85 border border-white/15 px-3 py-1 text-[11px] font-bold text-slate-200 hover:text-white cursor-pointer"
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Hiện bảng điều khiển</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Ẩn bảng điều khiển</span>
            </>
          )}
        </button>

        <div className="flex flex-wrap items-center justify-center gap-1.5 rounded-2xl bg-slate-950/86 border border-white/15 px-2.5 py-2 shadow-2xl">
          {/* Camera Zone Presets */}
          <div className="flex items-center gap-1 bg-white/8 rounded-xl p-0.5">
            {VILLAGE_CAMERA_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleZoneSelect(preset.id)}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeZone === preset.id
                    ? 'bg-[#FF6B00] text-white'
                    : 'text-slate-200 hover:bg-white/10 hover:text-white'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="hidden sm:block h-5 w-px bg-white/15 mx-0.5" />

          {/* Lighting Preset (Day / Sunset via GSAP) */}
          <button
            type="button"
            onClick={handleToggleLighting}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-slate-100 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {lightingMode === 'day' ? (
              <>
                <Sunset className="w-3.5 h-3.5 text-amber-300" />
                <span>Hoàng hôn</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-yellow-300" />
                <span>Ban ngày</span>
              </>
            )}
          </button>

          {/* Toggle Floating Wooden Signposts */}
          <button
            type="button"
            onClick={() => setShowSignposts((v) => !v)}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-slate-100 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {showSignposts ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showSignposts ? 'Ẩn biển tên' : 'Hiện biển tên'}</span>
          </button>

          {/* Reset Camera */}
          <button
            type="button"
            onClick={() => handleZoneSelect('overview')}
            title="Đưa góc nhìn về toàn cảnh"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-slate-100 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Đặt lại</span>
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/18 text-slate-100 text-[11px] sm:text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isFullscreen ? 'Thu gọn' : 'Toàn màn hình'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
