import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { Camera, ChevronDown, ChevronUp, Flag, Mountain, Users } from 'lucide-react';
import { DEFAULT_EQUIPPED_GEAR, type EquippedPilotGear } from '../../data/pilotGearCatalog';
import type { MountainClimbDoc, MountainPilotSnapshot } from '../../types';
import { buildPilotAvatar, type PilotRigHandles } from '../pilot3d/buildPilotAvatar';

type MountainCameraPreset = 'follow' | 'mountain' | 'summit';

interface MountainClimb3DSceneProps {
  session: MountainClimbDoc;
  currentUid: string;
}

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl =
      (canvas.getContext('webgl2') as WebGLRenderingContext | null) ||
      (canvas.getContext('webgl') as WebGLRenderingContext | null);
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render/i.test(rendererStr)) {
        return true;
      }
    }
  } catch {
    return true;
  }
  return false;
}

function toEquippedGear(snapshot: MountainPilotSnapshot): EquippedPilotGear {
  return {
    gender: snapshot.gender === 'female' ? 'female' : 'male',
    helmet: snapshot.helmet || DEFAULT_EQUIPPED_GEAR.helmet,
    goggles: snapshot.goggles || DEFAULT_EQUIPPED_GEAR.goggles,
    suit: snapshot.suit || DEFAULT_EQUIPPED_GEAR.suit,
    scarf: snapshot.scarf || DEFAULT_EQUIPPED_GEAR.scarf,
    backpack: snapshot.backpack || DEFAULT_EQUIPPED_GEAR.backpack,
    companion: snapshot.companion || DEFAULT_EQUIPPED_GEAR.companion,
    aircraft: DEFAULT_EQUIPPED_GEAR.aircraft,
  };
}

function createPilotTagTexture(
  name: string,
  badgeText: string,
  accentHex: string,
  badgeBgHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Outer rounded dark badge
    ctx.fillStyle = 'rgba(10, 16, 30, 0.94)';
    ctx.beginPath();
    ctx.roundRect(10, 8, 492, 132, 30);
    ctx.fill();

    ctx.lineWidth = 6;
    ctx.strokeStyle = accentHex;
    ctx.beginPath();
    ctx.roundRect(10, 8, 492, 132, 30);
    ctx.stroke();

    // Name line
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 38px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortName = name.length > 17 ? `${name.slice(0, 16)}…` : name;
    ctx.fillText(shortName, 256, 48, 456);

    // Status pill inside canvas
    ctx.fillStyle = badgeBgHex;
    ctx.beginPath();
    ctx.roundRect(76, 80, 360, 44, 18);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px system-ui, -apple-system, sans-serif';
    ctx.fillText(badgeText, 256, 103, 336);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function createStageBadgeTexture(label: string, bgHex: string, borderHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 192;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = bgHex;
    ctx.beginPath();
    ctx.roundRect(12, 12, 168, 72, 22);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = borderHex;
    ctx.beginPath();
    ctx.roundRect(12, 12, 168, 72, 22);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 96, 49);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

interface MountainGeometryData {
  peakHeight: number;
  baseRadius: number;
  waypoints: THREE.Vector3[];
  trailCurve: THREE.CatmullRomCurve3;
}

function computeMountainProfile(totalQuestions: number): MountainGeometryData {
  const peakHeight = totalQuestions === 15 ? 11.5 : totalQuestions === 20 ? 14.0 : 16.8;
  const baseRadius = 11.2;
  const topRadius = 1.45;
  const turns = totalQuestions === 15 ? 2.0 : totalQuestions === 20 ? 2.45 : 3.0;
  const totalWaypoints = totalQuestions + 1; // 0 (base camp) .. totalQuestions (summit)
  const waypoints: THREE.Vector3[] = [];

  for (let i = 0; i < totalWaypoints; i++) {
    const t = i / totalQuestions;
    // Spiral from outer base camp up onto the summit plateau, always outside the mountain slope
    const angle = -Math.PI * 0.35 + t * Math.PI * 2 * turns;
    const y =
      i === totalQuestions
        ? peakHeight + 0.2
        : 0.6 + Math.pow(t, 0.95) * (peakHeight - 0.85);
    const hRatio = Math.max(0, Math.min(1, y / peakHeight));
    const coneR = baseRadius * (1 - hRatio) + topRadius * hRatio;
    const radius = i === totalQuestions ? 0 : coneR + (1.85 - 0.65 * t);
    waypoints.push(new THREE.Vector3(Math.cos(angle) * radius, y, Math.sin(angle) * radius));
  }

  const trailCurve = new THREE.CatmullRomCurve3(waypoints, false, 'catmullrom', 0.45);
  return { peakHeight, baseRadius, waypoints, trailCurve };
}

function buildMountainMeshGeometry(
  peakHeight: number,
  baseRadius: number,
  waypoints: THREE.Vector3[]
): THREE.BufferGeometry {
  const radialSegs = 88;
  const heightSegs = 46;
  const geom = new THREE.CylinderGeometry(1.45, baseRadius, peakHeight, radialSegs, heightSegs, false);
  geom.translate(0, peakHeight / 2, 0);

  const pos = geom.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const cGrass = new THREE.Color('#2f7d44');
  const cMeadow = new THREE.Color('#479557');
  const cRock = new THREE.Color('#5b6779');
  const cSlate = new THREE.Color('#434c5c');
  const cSnow = new THREE.Color('#f2f7ff');
  const tmpColor = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i);
    let vy = pos.getY(i);
    let vz = pos.getZ(i);

    const r = Math.hypot(vx, vz);
    const theta = Math.atan2(vz, vx);
    const hRatio = Math.max(0, Math.min(1, vy / peakHeight));

    // Organic craggy ridges tapering cleanly near base and summit
    const ridgeMask = Math.sin(hRatio * Math.PI);
    const ridge =
      (Math.sin(theta * 5 + hRatio * 4.5) * 0.55 +
        Math.cos(theta * 3 - hRatio * 6.0) * 0.35 +
        Math.sin(theta * 9 + hRatio * 8.0) * 0.16) *
      ridgeMask;

    if (r > 0.15 && hRatio > 0.02 && hRatio < 0.98) {
      const radialScale = 1 + ridge * 0.11;
      vx *= radialScale;
      vz *= radialScale;
      vy += ridge * 0.22;
    }

    // Pull mountain surface gently up right under trail waypoints to form rocky ledges,
    // while keeping ridges clear of the outer trail side so pilots are never occluded.
    for (let w = 0; w < waypoints.length - 1; w++) {
      const wp = waypoints[w];
      const dx = vx - wp.x;
      const dz = vz - wp.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < 3.6 && Math.abs(vy - wp.y) < 1.8) {
        const weight = Math.exp(-d2 / 1.6);
        const targetY = wp.y - 0.22;
        if (vy < targetY) {
          vy = vy * (1 - weight * 0.72) + targetY * (weight * 0.72);
        }
      }
    }

    pos.setXYZ(i, vx, vy, vz);

    // Biome vertex coloring: alpine meadow -> craggy rock -> crisp snow cap
    const snowLine = 0.68 + Math.sin(theta * 4) * 0.05;
    const rockLine = 0.32 + Math.cos(theta * 3) * 0.04;
    if (hRatio >= snowLine) {
      const blend = Math.min(1, (hRatio - snowLine) / 0.12);
      tmpColor.copy(cRock).lerp(cSnow, blend);
    } else if (hRatio >= rockLine) {
      const blend = Math.min(1, (hRatio - rockLine) / 0.16);
      tmpColor.copy(cMeadow).lerp(hRatio % 0.15 < 0.07 ? cSlate : cRock, blend);
    } else {
      const blend = hRatio / rockLine;
      tmpColor.copy(cGrass).lerp(cMeadow, blend);
    }

    colors[i * 3] = tmpColor.r;
    colors[i * 3 + 1] = tmpColor.g;
    colors[i * 3 + 2] = tmpColor.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

export const MountainClimb3DScene: React.FC<MountainClimb3DSceneProps> = ({
  session,
  currentUid,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<MountainCameraPreset>('follow');
  const [dockExpanded, setDockExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const cameraPresetRef = useRef<MountainCameraPreset>('follow');
  cameraPresetRef.current = cameraPreset;

  const sessionStateRef = useRef<MountainClimbDoc>(session);
  sessionStateRef.current = session;

  const isHostViewer = session.hostUid === currentUid;
  const targetStepFloat =
    session.status === 'summited'
      ? session.totalQuestions
      : Math.max(0, Math.min(session.totalQuestions, session.currentStepIndex));

  const targetStepRef = useRef<number>(targetStepFloat);
  targetStepRef.current = targetStepFloat;

  const hostEquipKey = JSON.stringify(toEquippedGear(session.hostEquipped));
  const partnerEquipKey = JSON.stringify(toEquippedGear(session.partnerEquipped));

  const sceneHooksRef = useRef<{
    updateCheckpoints: (s: MountainClimbDoc) => void;
    updateNameplates: (s: MountainClimbDoc) => void;
    triggerCameraSnap: (preset: MountainCameraPreset) => void;
  } | null>(null);

  useEffect(() => {
    sceneHooksRef.current?.updateCheckpoints(session);
    sceneHooksRef.current?.updateNameplates(session);
  }, [
    session,
    session.currentStepIndex,
    session.rewardedStepsCount,
    session.status,
    session.stageStatus,
    session.hostAnswerIndex,
    session.partnerAnswerIndex,
  ]);

  useEffect(() => {
    sceneHooksRef.current?.triggerCameraSnap(cameraPreset);
  }, [cameraPreset]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(260, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#a7d7f9');
    scene.fog = new THREE.FogExp2('#bde0fa', 0.0095);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(46, width / height, 0.25, 220);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4.5;
    controls.maxDistance = 46;
    controls.maxPolarAngle = Math.PI * 0.485;
    controls.minPolarAngle = 0.2;

    // Sky dome gradient
    const skyGeo = new THREE.SphereGeometry(90, 28, 18);
    const skyPos = skyGeo.attributes.position as THREE.BufferAttribute;
    const skyColors = new Float32Array(skyPos.count * 3);
    const cHorizon = new THREE.Color('#d2ecff');
    const cZenith = new THREE.Color('#2d6ec4');
    const skyTmp = new THREE.Color();
    for (let i = 0; i < skyPos.count; i++) {
      const yNorm = Math.max(0, Math.min(1, (skyPos.getY(i) + 12) / 85));
      skyTmp.copy(cHorizon).lerp(cZenith, Math.pow(yNorm, 0.72));
      skyColors[i * 3] = skyTmp.r;
      skyColors[i * 3 + 1] = skyTmp.g;
      skyColors[i * 3 + 2] = skyTmp.b;
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(skyColors, 3));
    const skyMat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // 3-Point Alpine Lighting
    const hemiLight = new THREE.HemisphereLight('#e6f4ff', '#3a6643', 0.85);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff5e0', 1.65);
    sunLight.position.set(18, 28, 16);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1024, 1024);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 75;
      const d = 20;
      sunLight.shadow.camera.left = -d;
      sunLight.shadow.camera.right = d;
      sunLight.shadow.camera.top = d;
      sunLight.shadow.camera.bottom = -d;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight('#9ad0ff', 0.55);
    rimLight.position.set(-16, 14, -18);
    scene.add(rimLight);

    // Alpine Valley Floor
    const groundGeo = new THREE.CircleGeometry(56, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#327345',
      roughness: 0.92,
      metalness: 0.02,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = !isSoftwareGl;
    scene.add(groundMesh);

    // Distant Foothill Rings
    const ringGeo = new THREE.RingGeometry(13.2, 42, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshStandardMaterial({
      color: '#2b633c',
      roughness: 0.95,
    });
    const ringMesh = new THREE.Mesh(ringGeo, ringMat);
    ringMesh.position.y = -0.02;
    scene.add(ringMesh);

    // Build Mountain Core + Waypoints + Winding Trail
    const { peakHeight, baseRadius, waypoints, trailCurve } = computeMountainProfile(
      session.totalQuestions
    );
    const mountainGeo = buildMountainMeshGeometry(peakHeight, baseRadius, waypoints);
    const mountainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
      flatShading: true,
    });
    const mountainMesh = new THREE.Mesh(mountainGeo, mountainMat);
    mountainMesh.castShadow = !isSoftwareGl;
    mountainMesh.receiveShadow = !isSoftwareGl;
    scene.add(mountainMesh);

    // Winding Trail Ribbon
    const trailGeo = new THREE.TubeGeometry(trailCurve, session.totalQuestions * 10, 0.34, 8, false);
    const trailMat = new THREE.MeshStandardMaterial({
      color: '#d9a76a',
      roughness: 0.88,
      metalness: 0.05,
    });
    const trailMesh = new THREE.Mesh(trailGeo, trailMat);
    trailMesh.position.y = -0.32;
    trailMesh.receiveShadow = !isSoftwareGl;
    scene.add(trailMesh);

    // Instanced Alpine Pine Trees around foothills (keeping clear of trail waypoints)
    const treeCount = 72;
    const treeTrunkGeo = new THREE.CylinderGeometry(0.11, 0.16, 0.65, 6);
    treeTrunkGeo.translate(0, 0.32, 0);
    const treeTrunkMat = new THREE.MeshStandardMaterial({ color: '#5c3c24', roughness: 0.9 });
    const treeCrownGeo = new THREE.ConeGeometry(0.68, 1.85, 7);
    treeCrownGeo.translate(0, 1.45, 0);
    const treeCrownMat = new THREE.MeshStandardMaterial({
      color: '#205d38',
      roughness: 0.85,
      flatShading: true,
    });
    const trunksInst = new THREE.InstancedMesh(treeTrunkGeo, treeTrunkMat, treeCount);
    const crownsInst = new THREE.InstancedMesh(treeCrownGeo, treeCrownMat, treeCount);
    const dummy = new THREE.Object3D();
    let placedTrees = 0;
    for (let attempt = 0; attempt < 260 && placedTrees < treeCount; attempt++) {
      const ang = attempt * 2.39996;
      const rad = 11.2 + ((attempt * 17) % 180) * 0.085;
      const tx = Math.cos(ang) * rad;
      const tz = Math.sin(ang) * rad;
      const nearTrail = waypoints.some((wp) => Math.hypot(wp.x - tx, wp.z - tz) < 2.2);
      if (nearTrail) continue;
      const sc = 0.72 + ((attempt * 29) % 100) * 0.007;
      dummy.position.set(tx, 0, tz);
      dummy.rotation.y = ang;
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      trunksInst.setMatrixAt(placedTrees, dummy.matrix);
      crownsInst.setMatrixAt(placedTrees, dummy.matrix);
      placedTrees++;
    }
    trunksInst.count = placedTrees;
    crownsInst.count = placedTrees;
    trunksInst.instanceMatrix.needsUpdate = true;
    crownsInst.instanceMatrix.needsUpdate = true;
    scene.add(trunksInst, crownsInst);

    // Summit Monument: Golden Flagpole + Floating Summit Beacon Crystal
    const summitPos = waypoints[waypoints.length - 1];
    const summitGroup = new THREE.Group();
    summitGroup.position.copy(summitPos);
    scene.add(summitGroup);

    const poleGeo = new THREE.CylinderGeometry(0.05, 0.07, 2.3, 8);
    poleGeo.translate(0, 1.15, 0);
    const poleMat = new THREE.MeshStandardMaterial({
      color: '#fbbf24',
      metalness: 0.65,
      roughness: 0.25,
    });
    const poleMesh = new THREE.Mesh(poleGeo, poleMat);
    summitGroup.add(poleMesh);

    const flagGeo = new THREE.PlaneGeometry(1.15, 0.65);
    flagGeo.translate(0.58, 1.95, 0);
    const flagMat = new THREE.MeshStandardMaterial({
      color: '#ef4444',
      side: THREE.DoubleSide,
      roughness: 0.5,
      emissive: '#991b1b',
      emissiveIntensity: 0.25,
    });
    const flagMesh = new THREE.Mesh(flagGeo, flagMat);
    summitGroup.add(flagMesh);

    const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);
    const crystalMat = new THREE.MeshStandardMaterial({
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 0.7,
      metalness: 0.35,
      roughness: 0.15,
    });
    const crystalMesh = new THREE.Mesh(crystalGeo, crystalMat);
    crystalMesh.position.set(0, 2.75, 0);
    summitGroup.add(crystalMesh);

    // Checkpoint Rock Platforms + Stage Number Sprites
    const padGeo = new THREE.CylinderGeometry(1.32, 1.52, 0.34, 18);
    const ringGlowGeo = new THREE.TorusGeometry(1.26, 0.065, 8, 28);
    ringGlowGeo.rotateX(Math.PI / 2);

    interface CheckpointVisual {
      padMat: THREE.MeshStandardMaterial;
      ringMat: THREE.MeshStandardMaterial;
      badgeSprite: THREE.Sprite;
      badgeTex: THREE.CanvasTexture;
      lastState: 'cleared' | 'current' | 'upcoming' | 'summit';
    }
    const checkpoints: CheckpointVisual[] = [];
    const disposableTextures: THREE.Texture[] = [];

    for (let i = 0; i < waypoints.length; i++) {
      const wp = waypoints[i];
      const isSummit = i === waypoints.length - 1;
      const padMat = new THREE.MeshStandardMaterial({
        color: isSummit ? '#fef08a' : '#64748b',
        roughness: 0.78,
        metalness: 0.1,
      });
      const padMesh = new THREE.Mesh(padGeo, padMat);
      padMesh.position.set(wp.x, wp.y - 0.17, wp.z);
      if (isSummit) {
        padMesh.scale.set(1.25, 1.15, 1.25);
      }
      padMesh.receiveShadow = !isSoftwareGl;
      scene.add(padMesh);

      const ringMat = new THREE.MeshStandardMaterial({
        color: isSummit ? '#fbbf24' : '#94a3b8',
        emissive: isSummit ? '#d97706' : '#0f172a',
        emissiveIntensity: isSummit ? 0.65 : 0.1,
        roughness: 0.35,
      });
      const ring = new THREE.Mesh(ringGlowGeo, ringMat);
      ring.position.set(wp.x, wp.y + 0.015, wp.z);
      if (isSummit) ring.scale.setScalar(1.25);
      scene.add(ring);

      const label = isSummit ? 'ĐỈNH' : `${i + 1}`;
      const badgeTex = createStageBadgeTexture(
        label,
        isSummit ? 'rgba(217, 119, 6, 0.92)' : 'rgba(15, 23, 42, 0.88)',
        isSummit ? '#fde047' : '#64748b'
      );
      disposableTextures.push(badgeTex);
      const badgeSpriteMat = new THREE.SpriteMaterial({
        map: badgeTex,
        transparent: true,
        depthWrite: false,
      });
      const badgeSprite = new THREE.Sprite(badgeSpriteMat);
      if (isSummit) {
        badgeSprite.position.set(wp.x, wp.y + 3.55, wp.z);
        badgeSprite.scale.set(1.55, 0.78, 1);
      } else {
        const wpLen = Math.hypot(wp.x, wp.z) || 1;
        const rimOutX = (wp.x / wpLen) * 1.06;
        const rimOutZ = (wp.z / wpLen) * 1.06;
        badgeSprite.position.set(wp.x + rimOutX, wp.y + 0.16, wp.z + rimOutZ);
        badgeSprite.scale.set(0.86, 0.43, 1);
      }
      scene.add(badgeSprite);

      checkpoints.push({
        padMat,
        ringMat,
        badgeSprite,
        badgeTex,
        lastState: isSummit ? 'summit' : 'upcoming',
      });
    }

    // Floating Low-Poly Clouds around upper mountain
    const cloudGroup = new THREE.Group();
    scene.add(cloudGroup);
    const cloudGeo = new THREE.SphereGeometry(0.95, 9, 7);
    const cloudMat = new THREE.MeshStandardMaterial({
      color: '#ffffff',
      roughness: 0.95,
      metalness: 0,
      transparent: true,
      opacity: 0.88,
    });
    const clouds: Array<{ mesh: THREE.Group; radius: number; speed: number; angle: number; y: number }> = [];
    for (let c = 0; c < 9; c++) {
      const puff = new THREE.Group();
      for (let p = 0; p < 3; p++) {
        const m = new THREE.Mesh(cloudGeo, cloudMat);
        m.position.set((p - 1) * 0.9, p === 1 ? 0.25 : 0, (p % 2) * 0.35);
        m.scale.set(p === 1 ? 1.25 : 0.9, 0.68, 0.9);
        puff.add(m);
      }
      const angle = (c / 9) * Math.PI * 2;
      const radius = 9.5 + (c % 3) * 3.8;
      const y = peakHeight * (0.48 + (c % 4) * 0.13);
      puff.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
      cloudGroup.add(puff);
      clouds.push({ mesh: puff, radius, speed: 0.04 + (c % 3) * 0.015, angle, y });
    }

    // Build BOTH Real 3D Pilot Avatars (Host + Partner)
    const hostRig: PilotRigHandles = buildPilotAvatar(
      toEquippedGear(session.hostEquipped),
      isSoftwareGl
    );
    const partnerRig: PilotRigHandles = buildPilotAvatar(
      toEquippedGear(session.partnerEquipped),
      isSoftwareGl
    );

    const PILOT_SCALE = 0.76;
    hostRig.root.scale.setScalar(PILOT_SCALE);
    partnerRig.root.scale.setScalar(PILOT_SCALE);
    scene.add(hostRig.root);
    scene.add(partnerRig.root);

    // Floating Nameplates positioned cleanly above both pilots' heads with zero overlap
    const hostTagTex = createPilotTagTexture(
      session.hostName,
      'Đang leo',
      '#fb923c',
      '#0284c7'
    );
    const partnerTagTex = createPilotTagTexture(
      session.partnerName,
      'Đang leo',
      '#38bdf8',
      '#059669'
    );
    const hostTagMat = new THREE.SpriteMaterial({
      map: hostTagTex,
      transparent: true,
      depthWrite: false,
    });
    const partnerTagMat = new THREE.SpriteMaterial({
      map: partnerTagTex,
      transparent: true,
      depthWrite: false,
    });
    const hostTagSprite = new THREE.Sprite(hostTagMat);
    const partnerTagSprite = new THREE.Sprite(partnerTagMat);
    hostTagSprite.scale.set(1.56, 0.46, 1);
    partnerTagSprite.scale.set(1.56, 0.46, 1);
    hostTagSprite.renderOrder = 10;
    partnerTagSprite.renderOrder = 10;
    scene.add(hostTagSprite, partnerTagSprite);

    let lastNameplateSig = '';
    const updateNameplates = (s: MountainClimbDoc) => {
      const sig = `${s.status}|${s.stageStatus}|${s.hostAnswerIndex}|${s.partnerAnswerIndex}`;
      if (sig === lastNameplateSig) return;
      lastNameplateSig = sig;

      const hostBadge =
        s.status === 'summited'
          ? 'Đã lên đỉnh!'
          : s.status === 'timed_out'
            ? 'Hết giờ · Thất bại'
            : s.status === 'cancelled'
              ? 'Đã hủy chuyến'
              : s.stageStatus === 'failed'
                ? s.hostAnswerIndex === s.questions[s.currentStepIndex]?.correctIndex
                  ? '✓ Chọn đúng'
                  : '✗ Chọn sai'
                : s.hostAnswerIndex >= 0
                  ? '✓ Đã chọn'
                  : 'Đang suy nghĩ...';

      const hostBg =
        s.status === 'summited'
          ? '#d97706'
          : s.status === 'timed_out' || s.status === 'cancelled'
            ? '#e11d48'
            : s.stageStatus === 'failed'
              ? s.hostAnswerIndex === s.questions[s.currentStepIndex]?.correctIndex
                ? '#059669'
                : '#dc2626'
              : s.hostAnswerIndex >= 0
                ? '#059669'
                : '#0369a1';

      const partnerBadge =
        s.status === 'summited'
          ? 'Đã lên đỉnh!'
          : s.status === 'timed_out'
            ? 'Hết giờ · Thất bại'
            : s.status === 'cancelled'
              ? 'Đã hủy chuyến'
              : s.stageStatus === 'failed'
                ? s.partnerAnswerIndex === s.questions[s.currentStepIndex]?.correctIndex
                  ? '✓ Chọn đúng'
                  : '✗ Chọn sai'
                : s.partnerAnswerIndex >= 0
                  ? '✓ Đã chọn'
                  : 'Đang suy nghĩ...';

      const partnerBg =
        s.status === 'summited'
          ? '#d97706'
          : s.status === 'timed_out' || s.status === 'cancelled'
            ? '#e11d48'
            : s.stageStatus === 'failed'
              ? s.partnerAnswerIndex === s.questions[s.currentStepIndex]?.correctIndex
                ? '#059669'
                : '#dc2626'
              : s.partnerAnswerIndex >= 0
                ? '#059669'
                : '#0f766e';

      const nextHostTex = createPilotTagTexture(s.hostName, hostBadge, '#fb923c', hostBg);
      const oldHostTex = hostTagMat.map;
      hostTagMat.map = nextHostTex;
      hostTagMat.needsUpdate = true;
      oldHostTex?.dispose();

      const nextPartnerTex = createPilotTagTexture(
        s.partnerName,
        partnerBadge,
        '#38bdf8',
        partnerBg
      );
      const oldPartnerTex = partnerTagMat.map;
      partnerTagMat.map = nextPartnerTex;
      partnerTagMat.needsUpdate = true;
      oldPartnerTex?.dispose();
    };

    const updateCheckpoints = (s: MountainClimbDoc) => {
      const currentTargetIdx =
        s.status === 'summited' ? s.totalQuestions : Math.min(s.totalQuestions - 1, s.currentStepIndex);
      for (let i = 0; i < checkpoints.length; i++) {
        const cp = checkpoints[i];
        const isSummit = i === checkpoints.length - 1;
        const desiredState: CheckpointVisual['lastState'] = isSummit
          ? 'summit'
          : i < currentTargetIdx
            ? 'cleared'
            : i === currentTargetIdx
              ? 'current'
              : 'upcoming';
        if (cp.lastState === desiredState) continue;
        cp.lastState = desiredState;
        if (desiredState === 'cleared') {
          cp.padMat.color.set('#10b981');
          cp.ringMat.color.set('#34d399');
          cp.ringMat.emissive.set('#059669');
          cp.ringMat.emissiveIntensity = 0.55;
        } else if (desiredState === 'current') {
          cp.padMat.color.set('#f59e0b');
          cp.ringMat.color.set('#fbbf24');
          cp.ringMat.emissive.set('#d97706');
          cp.ringMat.emissiveIntensity = 0.85;
        } else if (desiredState === 'summit') {
          cp.padMat.color.set('#fef08a');
          cp.ringMat.color.set('#fbbf24');
          cp.ringMat.emissive.set('#d97706');
          cp.ringMat.emissiveIntensity = s.status === 'summited' ? 1.15 : 0.65;
        } else {
          cp.padMat.color.set('#64748b');
          cp.ringMat.color.set('#94a3b8');
          cp.ringMat.emissive.set('#0f172a');
          cp.ringMat.emissiveIntensity = 0.1;
        }
      }
    };

    updateCheckpoints(session);
    updateNameplates(session);

    // Pre-allocated animation vectors (zero GC in animation loop!)
    let visualStepFloat = targetStepRef.current;
    const centerPt = new THREE.Vector3();
    const tangentVec = new THREE.Vector3();
    const alongHorizVec = new THREE.Vector3();
    const outwardVec = new THREE.Vector3();
    const hostPos = new THREE.Vector3();
    const partnerPos = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();
    const desiredTarget = new THREE.Vector3();

    const snapCamera = (preset: MountainCameraPreset, immediate = false) => {
      if (preset === 'mountain') {
        desiredTarget.set(0, peakHeight * 0.46, 0);
        desiredCamPos.set(baseRadius * 1.55, peakHeight * 0.85, baseRadius * 1.55);
      } else if (preset === 'summit') {
        desiredTarget.set(summitPos.x, summitPos.y + 1.0, summitPos.z);
        desiredCamPos.set(summitPos.x + 5.8, summitPos.y + 3.2, summitPos.z + 6.4);
      } else {
        const t = Math.max(0, Math.min(1, visualStepFloat / session.totalQuestions));
        trailCurve.getPoint(t, centerPt);
        desiredTarget.set(centerPt.x, centerPt.y + 1.18, centerPt.z);
        const horizLen = Math.hypot(centerPt.x, centerPt.z);
        if (horizLen > 0.25) {
          outwardVec.set(centerPt.x / horizLen, 0, centerPt.z / horizLen);
        } else {
          outwardVec.set(0.35, 0, 0.94);
        }
        const camDist = 6.35;
        desiredCamPos.set(
          centerPt.x + outwardVec.x * camDist,
          centerPt.y + 2.45,
          centerPt.z + outwardVec.z * camDist
        );
      }
      if (immediate) {
        controls.target.copy(desiredTarget);
        camera.position.copy(desiredCamPos);
        controls.update();
      }
    };

    snapCamera('follow', true);

    sceneHooksRef.current = {
      updateCheckpoints,
      updateNameplates,
      triggerCameraSnap: (preset) => snapCamera(preset, false),
    };

    let cameraFollowCooldown = 0;
    const handleControlStart = () => {
      cameraFollowCooldown = 2.8;
    };
    controls.addEventListener('start', handleControlStart);

    const animatePilotRig = (
      rig: PilotRigHandles,
      phase: number,
      isWalking: boolean,
      isCelebrating: boolean,
      isFailed: boolean
    ) => {
      const bob = isWalking
        ? Math.abs(Math.sin(phase * 2)) * 0.08
        : isCelebrating
          ? Math.abs(Math.sin(phase * 1.6)) * 0.24
          : Math.sin(phase * 0.9) * 0.03;
      rig.bodyGroup.position.y = bob;

      if (isWalking) {
        const swing = Math.sin(phase * 2) * 0.65;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftArm.rotation.x = -swing * 0.75;
        rig.rightArm.rotation.x = swing * 0.75;
        rig.leftArm.rotation.z = 0.12;
        rig.rightArm.rotation.z = -0.12;
        rig.upperBodyGroup.rotation.x = 0.12;
        rig.headGroup.rotation.y = Math.sin(phase) * 0.08;
      } else if (isCelebrating) {
        rig.leftLeg.rotation.x = Math.sin(phase * 1.6) * 0.18;
        rig.rightLeg.rotation.x = -Math.sin(phase * 1.6) * 0.18;
        rig.leftArm.rotation.z = 2.45 + Math.sin(phase * 3.2) * 0.28;
        rig.rightArm.rotation.z = -2.45 - Math.cos(phase * 3.2) * 0.28;
        rig.leftArm.rotation.x = 0;
        rig.rightArm.rotation.x = 0;
        rig.upperBodyGroup.rotation.x = -0.05;
        rig.headGroup.rotation.y = Math.sin(phase * 1.4) * 0.22;
      } else if (isFailed) {
        rig.leftLeg.rotation.x = 0.15;
        rig.rightLeg.rotation.x = -0.15;
        rig.leftArm.rotation.z = 0.65;
        rig.rightArm.rotation.z = -0.65;
        rig.upperBodyGroup.rotation.x = 0.22;
        rig.headGroup.rotation.x = 0.22;
      } else {
        // Audition-style idle bounce & groove
        rig.leftLeg.rotation.x = Math.sin(phase * 0.85) * 0.06;
        rig.rightLeg.rotation.x = -Math.sin(phase * 0.85) * 0.06;
        rig.leftArm.rotation.x = Math.sin(phase * 0.9) * 0.08;
        rig.rightArm.rotation.x = -Math.sin(phase * 0.9) * 0.08;
        rig.leftArm.rotation.z = 0.16 + Math.sin(phase * 0.75) * 0.04;
        rig.rightArm.rotation.z = -0.16 - Math.sin(phase * 0.75) * 0.04;
        rig.upperBodyGroup.rotation.x = Math.sin(phase * 0.9) * 0.03;
        rig.headGroup.rotation.x = 0;
        rig.headGroup.rotation.y = Math.sin(phase * 0.55) * 0.14;
      }

      if (rig.scarfTail) {
        rig.scarfTail.rotation.x = 0.15 + Math.sin(phase * 2.2) * 0.16;
      }
      if (rig.ponytail) {
        rig.ponytail.rotation.x = 0.1 + Math.sin(phase * 1.9) * 0.14;
      }
      if (rig.companionOrbit) {
        rig.companionOrbit.rotation.y = phase * 0.85;
      }
      if (rig.companionSpinner) {
        rig.companionSpinner.rotation.y = phase * 2.2;
      }
    };

    const clock = new THREE.Clock();
    let rafId = 0;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      const currentSession = sessionStateRef.current;
      const target = targetStepRef.current;
      const diff = target - visualStepFloat;
      const isMoving = Math.abs(diff) > 0.015;
      if (isMoving) {
        const stepDelta = Math.sign(diff) * Math.min(Math.abs(diff), dt * 2.35);
        visualStepFloat += stepDelta;
      } else {
        visualStepFloat = target;
      }

      const t = Math.max(0, Math.min(1, visualStepFloat / currentSession.totalQuestions));
      trailCurve.getPoint(t, centerPt);
      trailCurve.getTangent(t, tangentVec);

      const horizRadius = Math.hypot(centerPt.x, centerPt.z);
      if (horizRadius > 0.25) {
        outwardVec.set(centerPt.x / horizRadius, 0, centerPt.z / horizRadius);
      } else {
        outwardVec.set(0.35, 0, 0.94);
      }

      alongHorizVec.set(tangentVec.x, 0, tangentVec.z);
      if (horizRadius <= 0.65 || alongHorizVec.lengthSq() <= 1e-4) {
        // Near the summit plateau, stand cleanly side-by-side perpendicular to camera view
        alongHorizVec.set(-outwardVec.z, 0, outwardVec.x).normalize();
      } else {
        alongHorizVec.normalize();
      }

      const sideSep = 0.7;
      const outwardOffset = horizRadius > 0.35 ? 0.14 : 0;
      hostPos
        .copy(centerPt)
        .addScaledVector(outwardVec, outwardOffset)
        .addScaledVector(alongHorizVec, -sideSep);
      partnerPos
        .copy(centerPt)
        .addScaledVector(outwardVec, outwardOffset)
        .addScaledVector(alongHorizVec, sideSep);

      hostRig.root.position.copy(hostPos);
      partnerRig.root.position.copy(partnerPos);

      const faceAngle = isMoving
        ? Math.atan2(alongHorizVec.x, alongHorizVec.z)
        : Math.atan2(outwardVec.x, outwardVec.z);
      hostRig.root.rotation.y = faceAngle - 0.14;
      partnerRig.root.rotation.y = faceAngle + 0.14;

      const tagHeightOffset = 2.54;
      const tagSpreadExtra = 0.18;
      hostTagSprite.position.set(
        hostPos.x - alongHorizVec.x * tagSpreadExtra,
        hostPos.y + tagHeightOffset,
        hostPos.z - alongHorizVec.z * tagSpreadExtra
      );
      partnerTagSprite.position.set(
        partnerPos.x + alongHorizVec.x * tagSpreadExtra,
        partnerPos.y + tagHeightOffset,
        partnerPos.z + alongHorizVec.z * tagSpreadExtra
      );

      const isSummited = currentSession.status === 'summited' && !isMoving;
      const isFailed =
        (currentSession.stageStatus === 'failed' || currentSession.status === 'timed_out') &&
        !isMoving;
      animatePilotRig(hostRig, elapsed * 3.1, isMoving, isSummited, isFailed);
      animatePilotRig(partnerRig, elapsed * 3.1 + 1.2, isMoving, isSummited, isFailed);

      // Gentle environmental life: summit crystal spin, flag wave, drifting clouds
      crystalMesh.rotation.y = elapsed * 1.4;
      crystalMesh.position.y = 2.75 + Math.sin(elapsed * 2.4) * 0.12;
      flagMesh.rotation.y = Math.sin(elapsed * 3.8) * 0.18;

      for (let i = 0; i < clouds.length; i++) {
        const cl = clouds[i];
        cl.angle += cl.speed * dt;
        cl.mesh.position.set(
          Math.cos(cl.angle) * cl.radius,
          cl.y + Math.sin(elapsed * 0.6 + i) * 0.16,
          Math.sin(cl.angle) * cl.radius
        );
      }

      if (cameraFollowCooldown > 0) {
        cameraFollowCooldown -= dt;
      } else if (cameraPresetRef.current === 'follow') {
        desiredTarget.set(centerPt.x, centerPt.y + 1.18, centerPt.z);
        controls.target.lerp(desiredTarget, Math.min(1, dt * 3.5));
        desiredCamPos.set(
          centerPt.x + outwardVec.x * 6.35,
          centerPt.y + 2.45,
          centerPt.z + outwardVec.z * 6.35
        );
        camera.position.lerp(desiredCamPos, Math.min(1, dt * 2.0));
      } else if (cameraPresetRef.current === 'summit') {
        desiredTarget.set(summitPos.x, summitPos.y + 1.0, summitPos.z);
        controls.target.lerp(desiredTarget, Math.min(1, dt * 3.0));
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const nextW = Math.max(300, container.clientWidth);
      const nextH = Math.max(240, container.clientHeight);
      camera.aspect = nextW / nextH;
      camera.updateProjectionMatrix();
      renderer.setSize(nextW, nextH);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      sceneHooksRef.current = null;

      hostRig.dispose();
      partnerRig.dispose();
      hostTagMat.map?.dispose();
      hostTagMat.dispose();
      partnerTagMat.map?.dispose();
      partnerTagMat.dispose();
      disposableTextures.forEach((t) => t.dispose());
      checkpoints.forEach((cp) => {
        cp.padMat.dispose();
        cp.ringMat.dispose();
        (cp.badgeSprite.material as THREE.SpriteMaterial).dispose();
      });

      skyGeo.dispose();
      skyMat.dispose();
      groundGeo.dispose();
      groundMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      mountainGeo.dispose();
      mountainMat.dispose();
      trailGeo.dispose();
      trailMat.dispose();
      treeTrunkGeo.dispose();
      treeTrunkMat.dispose();
      treeCrownGeo.dispose();
      treeCrownMat.dispose();
      poleGeo.dispose();
      poleMat.dispose();
      flagGeo.dispose();
      flagMat.dispose();
      crystalGeo.dispose();
      crystalMat.dispose();
      padGeo.dispose();
      ringGlowGeo.dispose();
      cloudGeo.dispose();
      cloudMat.dispose();
      envTarget.dispose();

      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [
    session.sessionId,
    session.totalQuestions,
    hostEquipKey,
    partnerEquipKey,
    session.hostName,
    session.partnerName,
  ]);

  const currentStageDisplay =
    session.status === 'summited' ? session.totalQuestions : session.currentStepIndex + 1;
  const elevationMeters = Math.round(
    ((session.status === 'summited'
      ? session.totalQuestions
      : session.currentStepIndex) /
      session.totalQuestions) *
      (session.totalQuestions === 15 ? 1500 : session.totalQuestions === 20 ? 2400 : 3800)
  );

  return (
    <div className="relative h-full w-full overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950">
      <div ref={containerRef} className="h-full w-full cursor-grab active:cursor-grabbing" />

      {/* Compact Top-Left Altitude HUD */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-white shadow-lg">
          <Mountain className="h-3.5 w-3.5 text-emerald-400" />
          <span className="tabular-nums">
            Chặng {currentStageDisplay}/{session.totalQuestions}
          </span>
          <span className="text-slate-500">·</span>
          <span className="tabular-nums text-sky-300">{elevationMeters}m</span>
        </div>
        <div className="hidden items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/90 px-3 py-1.5 text-xs text-slate-200 shadow-lg sm:inline-flex">
          <Users className="h-3.5 w-3.5 text-amber-400" />
          <span>
            {isHostViewer ? session.hostName : session.partnerName} &amp;{' '}
            {isHostViewer ? session.partnerName : session.hostName}
          </span>
        </div>
      </div>

      {/* Collapsible Floating Camera Dock */}
      <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 sm:left-auto right-2.5 sm:right-3 z-10 flex flex-col items-end pointer-events-none">
        <button
          type="button"
          onClick={() => setDockExpanded((v) => !v)}
          className="pointer-events-auto inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-white/20 bg-slate-950/90 px-3 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-slate-900 cursor-pointer"
        >
          <Camera className="h-3.5 w-3.5 text-sky-400" />
          <span>Góc nhìn 3D</span>
          {dockExpanded ? (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
          )}
        </button>

        {dockExpanded && (
          <div className="pointer-events-auto mt-2 flex items-center sm:flex-wrap justify-start sm:justify-end gap-1.5 max-w-full overflow-x-auto no-scrollbar flex-nowrap rounded-2xl border border-white/15 bg-slate-950/90 p-2 shadow-xl">
            <button
              type="button"
              onClick={() => setCameraPreset('follow')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                cameraPreset === 'follow'
                  ? 'bg-emerald-500 text-white'
                  : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Theo 2 phi công
            </button>
            <button
              type="button"
              onClick={() => setCameraPreset('mountain')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                cameraPreset === 'mountain'
                  ? 'bg-sky-500 text-white'
                  : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Mountain className="h-3.5 w-3.5" />
              Toàn ngọn núi
            </button>
            <button
              type="button"
              onClick={() => setCameraPreset('summit')}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                cameraPreset === 'summit'
                  ? 'bg-amber-500 text-white'
                  : 'bg-slate-800/90 text-slate-200 hover:bg-slate-700'
              }`}
            >
              <Flag className="h-3.5 w-3.5" />
              Đỉnh núi
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
