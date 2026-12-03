import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  RotateCw,
  Sparkles,
  User,
} from 'lucide-react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { EquippedPilotGear } from '../../data/pilotGearCatalog';
import {
  buildPilotAircraft,
  type AircraftRigHandles,
} from './buildPilotAircraft';
import {
  buildPilotAvatar,
  createContactShadowTexture,
  createHangarPedestalTexture,
  type PilotRigHandles,
} from './buildPilotAvatar';

export type HangarCameraPresetId = 'full' | 'head' | 'aircraft' | 'back';

interface CameraPreset {
  id: HangarCameraPresetId;
  label: string;
  soloPosition: [number, number, number];
  soloTarget: [number, number, number];
  fleetPosition: [number, number, number];
  fleetTarget: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'full',
    label: 'Toàn cảnh',
    soloPosition: [0.28, 1.52, 3.85],
    soloTarget: [0, 1.12, 0],
    fleetPosition: [0.45, 1.95, 5.15],
    fleetTarget: [0.05, 1.04, -0.22],
  },
  {
    id: 'head',
    label: 'Phi công',
    soloPosition: [0.2, 1.98, 1.68],
    soloTarget: [0, 1.88, 0],
    fleetPosition: [-0.85, 1.72, 2.65],
    fleetTarget: [-0.95, 1.42, 0.68],
  },
  {
    id: 'aircraft',
    label: 'Máy bay',
    soloPosition: [2.15, 1.62, 2.75],
    soloTarget: [0, 1.05, 0],
    fleetPosition: [2.65, 1.92, 2.45],
    fleetTarget: [0.58, 0.84, -0.68],
  },
  {
    id: 'back',
    label: 'Góc sau',
    soloPosition: [-1.68, 1.56, -3.45],
    soloTarget: [0, 1.12, 0],
    fleetPosition: [-2.15, 1.95, -4.15],
    fleetTarget: [0.25, 0.98, -0.45],
  },
];

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) ?? '')
      : '';
    const isSoft = /SwiftShader|llvmpipe|Software|Basic Render Driver/i.test(rendererStr);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return isSoft;
  } catch {
    return true;
  }
}

export interface Pilot3DCanvasProps {
  equipped: EquippedPilotGear;
  celebrateTrigger?: number;
  requestedPreset?: HangarCameraPresetId;
  previewBadgeText?: string | null;
  className?: string;
}

export function Pilot3DCanvas({
  equipped,
  celebrateTrigger = 0,
  requestedPreset,
  previewBadgeText = null,
  className = '',
}: Pilot3DCanvasProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [activePreset, setActivePreset] = useState<HangarCameraPresetId>('full');
  const [autoRotate, setAutoRotate] = useState(true);
  const [dockExpanded, setDockExpanded] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 640 : true)
  );
  const [webglError, setWebglError] = useState<string | null>(null);

  const hasAircraft = Boolean(equipped.aircraft && equipped.aircraft !== 'aircraft_none');
  const hasAircraftRef = useRef<boolean>(hasAircraft);
  hasAircraftRef.current = hasAircraft;

  // Refs shared between React controls and Three.js loop without recreating renderer
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rigRef = useRef<PilotRigHandles | null>(null);
  const aircraftRigRef = useRef<AircraftRigHandles | null>(null);
  const isSoftRef = useRef<boolean>(false);
  const autoRotateRef = useRef<boolean>(autoRotate);
  const desiredCamPosRef = useRef<THREE.Vector3 | null>(null);
  const desiredTargetRef = useRef<THREE.Vector3 | null>(null);
  const celebrateTimerRef = useRef<number>(0);
  const pilotKeyRef = useRef<string>('');
  const aircraftKeyRef = useRef<string>('');

  useEffect(() => {
    autoRotateRef.current = autoRotate;
  }, [autoRotate]);

  const applyCameraPreset = (presetId: HangarCameraPresetId, fleetMode = hasAircraftRef.current) => {
    const found = CAMERA_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setActivePreset(presetId);
    const pos = fleetMode ? found.fleetPosition : found.soloPosition;
    const tgt = fleetMode ? found.fleetTarget : found.soloTarget;
    desiredCamPosRef.current = new THREE.Vector3(...pos);
    desiredTargetRef.current = new THREE.Vector3(...tgt);
  };

  const triggerWaveEmote = () => {
    celebrateTimerRef.current = 1.35;
  };

  useEffect(() => {
    if (celebrateTrigger > 0) {
      celebrateTimerRef.current = 1.45;
    }
  }, [celebrateTrigger]);

  // Respond smoothly when parent switches between Pilot Shop and Aircraft Store
  useEffect(() => {
    if (!requestedPreset) return;
    applyCameraPreset(requestedPreset, hasAircraft);
  }, [requestedPreset, hasAircraft]);

  // Mount Three.js scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    isSoftRef.current = isSoftwareGl;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: 'high-performance',
        alpha: false,
      });
    } catch {
      setWebglError('Trình duyệt hiện chưa bật WebGL để hiển thị nhân vật phi công 3D.');
      return;
    }

    const width = Math.max(container.clientWidth, 300);
    const height = Math.max(container.clientHeight, 360);

    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    if (!isSoftwareGl) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#07111F');
    scene.fog = new THREE.FogExp2('#07111F', 0.036);
    sceneRef.current = scene;

    // Studio IBL reflections via RoomEnvironment
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;

    // Camera & OrbitControls
    const initialPreset = CAMERA_PRESETS[0];
    const startPos = hasAircraftRef.current
      ? initialPreset.fleetPosition
      : initialPreset.soloPosition;
    const startTgt = hasAircraftRef.current
      ? initialPreset.fleetTarget
      : initialPreset.soloTarget;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 70);
    camera.position.set(...startPos);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...startTgt);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = 1.65;
    controls.maxDistance = 8.4;
    controls.minPolarAngle = 0.24;
    controls.maxPolarAngle = Math.PI * 0.49;
    controls.autoRotate = autoRotateRef.current;
    controls.autoRotateSpeed = 0.9;
    controls.update();

    const handleControlsStart = () => {
      desiredCamPosRef.current = null;
      desiredTargetRef.current = null;
    };
    controls.addEventListener('start', handleControlsStart);

    // 3-Point Studio Hangar Lighting
    const hemiLight = new THREE.HemisphereLight('#DCEBFF', '#1E293B', 0.85);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF3E0', 2.25);
    keyLight.position.set(4.2, 6.2, 4.6);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 18;
      keyLight.shadow.camera.left = -3.8;
      keyLight.shadow.camera.right = 3.8;
      keyLight.shadow.camera.top = 3.8;
      keyLight.shadow.camera.bottom = -2.2;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#FF8524', 1.3);
    rimLight.position.set(-4.2, 3.2, -3.8);
    scene.add(rimLight);

    const coolFill = new THREE.DirectionalLight('#38BDF8', 0.72);
    coolFill.position.set(-3.0, 2.2, 3.2);
    scene.add(coolFill);

    const envGeometries: THREE.BufferGeometry[] = [];
    const envMaterials: THREE.Material[] = [];
    const envTextures: THREE.Texture[] = [];

    // --- Expanded Hangar Turntable Apron (accommodates Pilot + Full 3D Aircraft) ---
    const pedestalGroup = new THREE.Group();
    const maxAniso = isSoftwareGl ? 1 : Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const topDeckTex = createHangarPedestalTexture(maxAniso);
    envTextures.push(topDeckTex);

    const baseCylGeo = new THREE.CylinderGeometry(2.45, 2.68, 0.16, 64);
    const baseSideMat = new THREE.MeshStandardMaterial({
      color: '#132238',
      roughness: 0.42,
      metalness: 0.72,
    });
    const baseTopMat = new THREE.MeshStandardMaterial({
      map: topDeckTex,
      roughness: 0.45,
      metalness: 0.35,
    });
    envGeometries.push(baseCylGeo);
    envMaterials.push(baseSideMat, baseTopMat);

    const pedestalMesh = new THREE.Mesh(baseCylGeo, [baseSideMat, baseTopMat, baseSideMat]);
    pedestalMesh.position.y = -0.08;
    pedestalMesh.receiveShadow = !isSoftwareGl;
    pedestalGroup.add(pedestalMesh);

    const rimRingGeo = new THREE.TorusGeometry(2.46, 0.026, 12, 72);
    const rimRingMat = new THREE.MeshStandardMaterial({
      color: '#FF7E1F',
      emissive: '#FF6B00',
      emissiveIntensity: 1.45,
      roughness: 0.25,
      metalness: 0.5,
    });
    envGeometries.push(rimRingGeo);
    envMaterials.push(rimRingMat);
    const rimRing = new THREE.Mesh(rimRingGeo, rimRingMat);
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = -0.004;
    pedestalGroup.add(rimRing);

    const lowerStepGeo = new THREE.CylinderGeometry(2.78, 2.94, 0.08, 64);
    const lowerStepMat = new THREE.MeshStandardMaterial({
      color: '#0C1728',
      roughness: 0.55,
      metalness: 0.65,
    });
    envGeometries.push(lowerStepGeo);
    envMaterials.push(lowerStepMat);
    const lowerStep = new THREE.Mesh(lowerStepGeo, lowerStepMat);
    lowerStep.position.y = -0.2;
    pedestalGroup.add(lowerStep);

    const floorGeo = new THREE.CircleGeometry(18, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#081324',
      roughness: 0.78,
      metalness: 0.22,
    });
    envGeometries.push(floorGeo);
    envMaterials.push(floorMat);
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.242;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Contact shadow for Pilot & secondary soft shadow pad
    const contactShadowTex = createContactShadowTexture();
    envTextures.push(contactShadowTex);
    const contactGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const contactMat = new THREE.MeshBasicMaterial({
      map: contactShadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.8,
    });
    envGeometries.push(contactGeo);
    envMaterials.push(contactMat);
    const pilotShadow = new THREE.Mesh(contactGeo, contactMat);
    pilotShadow.rotation.x = -Math.PI / 2;
    pilotShadow.position.set(hasAircraftRef.current ? -0.95 : 0, 0.003, hasAircraftRef.current ? 0.68 : 0);
    pedestalGroup.add(pilotShadow);

    scene.add(pedestalGroup);

    // --- Decorative Floating Knowledge Gems around Hangar Perimeter ---
    const gemOrbitGroup = new THREE.Group();
    const gemGeo = new THREE.OctahedronGeometry(0.072, 0);
    const gemMatCyan = new THREE.MeshStandardMaterial({
      color: '#38BDF8',
      emissive: '#0284C7',
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.25,
    });
    const gemMatOrange = new THREE.MeshStandardMaterial({
      color: '#FB923C',
      emissive: '#EA580C',
      emissiveIntensity: 0.75,
      roughness: 0.16,
      metalness: 0.3,
    });
    envGeometries.push(gemGeo);
    envMaterials.push(gemMatCyan, gemMatOrange);

    const floatingGems: Array<{ mesh: THREE.Mesh; baseY: number; phase: number }> = [];
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      const radius = 3.05 + (i % 2) * 0.28;
      const baseY = 0.65 + (i % 3) * 0.45;
      const mesh = new THREE.Mesh(gemGeo, i % 2 === 0 ? gemMatCyan : gemMatOrange);
      mesh.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
      gemOrbitGroup.add(mesh);
      floatingGems.push({ mesh, baseY, phase: i * 1.1 });
    }
    scene.add(gemOrbitGroup);

    // --- Initial Pilot Avatar ---
    const initialRig = buildPilotAvatar(equipped, isSoftwareGl);
    if (hasAircraftRef.current) {
      initialRig.root.position.set(-0.95, 0, 0.68);
      initialRig.root.rotation.y = 0.32;
    }
    scene.add(initialRig.root);
    rigRef.current = initialRig;
    pilotKeyRef.current = JSON.stringify({
      gender: equipped.gender || 'male',
      helmet: equipped.helmet,
      goggles: equipped.goggles,
      suit: equipped.suit,
      scarf: equipped.scarf,
      backpack: equipped.backpack,
      companion: equipped.companion,
    });

    // --- Initial Aircraft ---
    const initialAircraft = buildPilotAircraft(equipped.aircraft, isSoftwareGl);
    if (initialAircraft) {
      initialAircraft.root.position.set(0.58, initialAircraft.baseY, -0.68);
      initialAircraft.root.rotation.y = -0.52;
      scene.add(initialAircraft.root);
      aircraftRigRef.current = initialAircraft;
    }
    aircraftKeyRef.current = equipped.aircraft || 'aircraft_none';

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 240);
        const h = Math.max(Math.floor(entry.contentRect.height), 280);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      }
    });
    resizeObserver.observe(container);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    let disposed = false;
    let rafId = 0;
    let timerId = 0;
    let lastTime = performance.now();
    let elapsed = 0;

    const afterDraw = (next: () => void) => {
      const gl = renderer.getContext();
      if (gl instanceof WebGL2RenderingContext) {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          if (!sync || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
            if (sync) gl.deleteSync(sync);
            timerId = window.setTimeout(() => {
              if (!disposed) next();
            }, 80);
          } else {
            timerId = window.setTimeout(poll, 16);
          }
        };
        timerId = window.setTimeout(poll, 16);
      } else {
        timerId = window.setTimeout(() => {
          if (!disposed) next();
        }, 120);
      }
    };

    const tick = () => {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      elapsed += dt;

      controls.autoRotate = autoRotateRef.current && desiredCamPosRef.current === null;

      // Damped camera preset transitions
      if (desiredCamPosRef.current && desiredTargetRef.current) {
        const lambda = 6.2;
        camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredCamPosRef.current.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredCamPosRef.current.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredCamPosRef.current.z, lambda, dt);
        controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTargetRef.current.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTargetRef.current.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTargetRef.current.z, lambda, dt);

        if (
          camera.position.distanceTo(desiredCamPosRef.current) < 0.015 &&
          controls.target.distanceTo(desiredTargetRef.current) < 0.015
        ) {
          desiredCamPosRef.current = null;
          desiredTargetRef.current = null;
        }
      }

      // Smoothly position Pilot & contact shadow depending on whether an aircraft is deployed
      const targetPilotX = hasAircraftRef.current ? -0.95 : 0;
      const targetPilotZ = hasAircraftRef.current ? 0.68 : 0;
      const targetPilotRot = hasAircraftRef.current ? 0.32 : 0;

      const rig = rigRef.current;
      if (rig) {
        rig.root.position.x = THREE.MathUtils.damp(rig.root.position.x, targetPilotX, 6.5, dt);
        rig.root.position.z = THREE.MathUtils.damp(rig.root.position.z, targetPilotZ, 6.5, dt);
        rig.root.rotation.y = THREE.MathUtils.damp(rig.root.rotation.y, targetPilotRot, 6.5, dt);
        pilotShadow.position.x = rig.root.position.x;
        pilotShadow.position.z = rig.root.position.z;

        const breathPhase = elapsed * 1.85;
        const breath = Math.sin(breathPhase) * 0.5 + 0.5;
        const groovePhase = elapsed * 2.55;
        const sway = Math.sin(groovePhase);
        const beatDip = Math.abs(Math.sin(groovePhase)) * 0.015;
        const isCelebrating = celebrateTimerRef.current > 0;

        let jumpY = 0;
        let celebrateWave = 0;
        let celebrateTilt = 0;

        if (isCelebrating) {
          celebrateTimerRef.current = Math.max(0, celebrateTimerRef.current - dt);
          const progress = 1 - celebrateTimerRef.current / 1.45;
          jumpY = Math.abs(Math.sin(progress * Math.PI * 3)) * 0.09;
          celebrateWave = Math.sin(elapsed * 14) * 0.34;
          celebrateTilt = Math.sin(progress * Math.PI * 2) * 0.075;
        }

        // Keep feet planted firmly at y = 0 during Idle; hop cleanly only on Wave emote
        rig.bodyGroup.position.y = THREE.MathUtils.damp(
          rig.bodyGroup.position.y,
          isCelebrating ? jumpY : 0,
          12,
          dt
        );
        rig.bodyGroup.rotation.z = THREE.MathUtils.damp(
          rig.bodyGroup.rotation.z,
          isCelebrating ? celebrateTilt * 0.4 : 0,
          10,
          dt
        );

        // Grounded Audition breathing + musical hip/waist sway pivoted cleanly at hips
        const baseUpperY =
          typeof rig.upperBodyGroup.userData.baseY === 'number'
            ? rig.upperBodyGroup.userData.baseY
            : 1.04;
        const targetUpperY = isCelebrating ? baseUpperY : baseUpperY + breath * 0.011 - beatDip;
        const targetUpperRotZ = isCelebrating
          ? celebrateTilt
          : sway * (rig.isFemale ? 0.036 : 0.025);
        const targetUpperRotY = isCelebrating
          ? Math.sin(elapsed * 5.2) * 0.09
          : Math.sin(groovePhase * 0.5 + 0.35) * (rig.isFemale ? 0.068 : 0.048);
        const targetUpperRotX = isCelebrating
          ? -0.04
          : -Math.sin(breathPhase) * 0.016 + Math.sin(groovePhase * 2) * 0.012;

        rig.upperBodyGroup.position.y = THREE.MathUtils.damp(
          rig.upperBodyGroup.position.y,
          targetUpperY,
          10,
          dt
        );
        rig.upperBodyGroup.rotation.z = THREE.MathUtils.damp(
          rig.upperBodyGroup.rotation.z,
          targetUpperRotZ,
          8,
          dt
        );
        rig.upperBodyGroup.rotation.y = THREE.MathUtils.damp(
          rig.upperBodyGroup.rotation.y,
          targetUpperRotY,
          8,
          dt
        );
        rig.upperBodyGroup.rotation.x = THREE.MathUtils.damp(
          rig.upperBodyGroup.rotation.x,
          targetUpperRotX,
          8,
          dt
        );

        // Subtle ribcage inhale expansion (kept refined so clothes/badges never distort)
        const chestScaleX = 1 + breath * 0.01;
        const chestScaleY = 1 + breath * 0.007;
        const chestScaleZ = 1 + breath * 0.016;
        rig.upperBodyGroup.scale.set(
          THREE.MathUtils.damp(rig.upperBodyGroup.scale.x, chestScaleX, 8, dt),
          THREE.MathUtils.damp(rig.upperBodyGroup.scale.y, chestScaleY, 8, dt),
          THREE.MathUtils.damp(rig.upperBodyGroup.scale.z, chestScaleZ, 8, dt)
        );

        // Expressive contrapposto head nod, curious gaze scan & counter-tilt
        rig.headGroup.rotation.y = THREE.MathUtils.damp(
          rig.headGroup.rotation.y,
          isCelebrating
            ? Math.sin(elapsed * 4.5) * 0.14
            : Math.sin(elapsed * 0.72) * 0.13 + sway * 0.035,
          8,
          dt
        );
        rig.headGroup.rotation.x = THREE.MathUtils.damp(
          rig.headGroup.rotation.x,
          isCelebrating
            ? -0.06
            : -0.012 + Math.sin(groovePhase * 2 - 0.45) * 0.032 - Math.sin(breathPhase) * 0.015,
          8,
          dt
        );
        rig.headGroup.rotation.z = THREE.MathUtils.damp(
          rig.headGroup.rotation.z,
          isCelebrating
            ? Math.sin(elapsed * 7) * 0.08
            : -sway * (rig.isFemale ? 0.065 : 0.038),
          8,
          dt
        );

        // Natural periodic anime eye blink every ~3.8s
        const blinkCycle = elapsed % 3.8;
        let blinkFactor = 1;
        if (blinkCycle < 0.16) {
          blinkFactor = 1 - Math.sin((blinkCycle / 0.16) * Math.PI) * 0.88;
        }
        for (let i = 0; i < rig.eyePatches.length; i++) {
          const eye = rig.eyePatches[i];
          const baseScaleY =
            typeof eye.userData.baseScaleY === 'number' ? eye.userData.baseScaleY : 0.92;
          eye.scale.y = baseScaleY * blinkFactor;
        }

        // Gender-styled Audition shoulder & elbow poise
        if (isCelebrating) {
          rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, 2.48 + celebrateWave, 11, dt);
          rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, -0.18, 10, dt);
          rig.rightForearm.rotation.x = THREE.MathUtils.damp(
            rig.rightForearm.rotation.x,
            -0.32 + Math.cos(elapsed * 14) * 0.22,
            12,
            dt
          );
          rig.rightForearm.rotation.z = THREE.MathUtils.damp(rig.rightForearm.rotation.z, 0.12, 10, dt);

          rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, -0.44, 9, dt);
          rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, 0.12, 9, dt);
          rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, -0.34, 9, dt);
          rig.leftForearm.rotation.z = THREE.MathUtils.damp(rig.leftForearm.rotation.z, 0.14, 9, dt);
        } else if (rig.isFemale) {
          // Audition Female Idol Idle: poised right elbow, soft waist-balanced left arm
          rig.rightArm.rotation.z = THREE.MathUtils.damp(
            rig.rightArm.rotation.z,
            0.18 + breath * 0.03 + sway * 0.038,
            7,
            dt
          );
          rig.rightArm.rotation.x = THREE.MathUtils.damp(
            rig.rightArm.rotation.x,
            0.03 + Math.sin(groovePhase) * 0.045,
            7,
            dt
          );
          rig.rightForearm.rotation.x = THREE.MathUtils.damp(
            rig.rightForearm.rotation.x,
            -0.32 + Math.sin(groovePhase - 0.5) * 0.065,
            7,
            dt
          );
          rig.rightForearm.rotation.z = THREE.MathUtils.damp(
            rig.rightForearm.rotation.z,
            -0.08 + sway * 0.03,
            7,
            dt
          );

          rig.leftArm.rotation.z = THREE.MathUtils.damp(
            rig.leftArm.rotation.z,
            -0.16 - breath * 0.03 + sway * 0.038,
            7,
            dt
          );
          rig.leftArm.rotation.x = THREE.MathUtils.damp(
            rig.leftArm.rotation.x,
            -0.02 - Math.sin(groovePhase) * 0.04,
            7,
            dt
          );
          rig.leftForearm.rotation.x = THREE.MathUtils.damp(
            rig.leftForearm.rotation.x,
            -0.2 + Math.cos(groovePhase - 0.4) * 0.05,
            7,
            dt
          );
          rig.leftForearm.rotation.z = THREE.MathUtils.damp(
            rig.leftForearm.rotation.z,
            0.06 + sway * 0.025,
            7,
            dt
          );
        } else {
          // Audition Male Dancer Idle: relaxed cool open shoulders & rhythmic elbow bounce
          rig.rightArm.rotation.z = THREE.MathUtils.damp(
            rig.rightArm.rotation.z,
            0.16 + breath * 0.028 + sway * 0.03,
            7,
            dt
          );
          rig.rightArm.rotation.x = THREE.MathUtils.damp(
            rig.rightArm.rotation.x,
            Math.sin(groovePhase) * 0.045,
            7,
            dt
          );
          rig.rightForearm.rotation.x = THREE.MathUtils.damp(
            rig.rightForearm.rotation.x,
            -0.25 + Math.sin(groovePhase * 2 - 0.45) * 0.055,
            7,
            dt
          );
          rig.rightForearm.rotation.z = THREE.MathUtils.damp(rig.rightForearm.rotation.z, -0.05, 7, dt);

          rig.leftArm.rotation.z = THREE.MathUtils.damp(
            rig.leftArm.rotation.z,
            -0.16 - breath * 0.028 + sway * 0.03,
            7,
            dt
          );
          rig.leftArm.rotation.x = THREE.MathUtils.damp(
            rig.leftArm.rotation.x,
            -Math.sin(groovePhase) * 0.045,
            7,
            dt
          );
          rig.leftForearm.rotation.x = THREE.MathUtils.damp(
            rig.leftForearm.rotation.x,
            -0.23 + Math.sin(groovePhase * 2 - 0.45) * 0.05,
            7,
            dt
          );
          rig.leftForearm.rotation.z = THREE.MathUtils.damp(rig.leftForearm.rotation.z, 0.05, 7, dt);
        }

        if (rig.scarfTail) {
          if (rig.scarfTail.userData.isNecktie) {
            rig.scarfTail.rotation.x = -0.04 - breath * 0.025 + Math.sin(elapsed * 2.6) * 0.02;
            rig.scarfTail.rotation.z = Math.sin(elapsed * 2.1) * 0.035 - sway * 0.025;
          } else {
            rig.scarfTail.rotation.x = 0.22 + Math.sin(elapsed * 3.1) * 0.11 + breath * 0.04;
            rig.scarfTail.rotation.z = Math.sin(elapsed * 2.1) * 0.075 - sway * 0.04;
          }
        }

        if (rig.ponytail) {
          const swingBoost = isCelebrating ? 2.1 : 1.0;
          rig.ponytail.rotation.x = 0.03 + Math.sin(groovePhase * 2 - 0.55) * 0.045 * swingBoost;
          rig.ponytail.rotation.z = Math.sin(groovePhase - 0.55) * 0.05 * swingBoost;
        }

        if (rig.wingLeft && rig.wingRight) {
          const flutter = Math.sin(elapsed * 2.9) * 0.07 + breath * 0.03;
          rig.wingLeft.rotation.y = 0.28 + flutter;
          rig.wingRight.rotation.y = -0.28 - flutter;
        }

        if (rig.jetFlameLeft && rig.jetFlameRight) {
          const flicker = 0.85 + Math.sin(elapsed * 24) * 0.22;
          rig.jetFlameLeft.scale.set(1, flicker, 1);
          rig.jetFlameRight.scale.set(1, 0.9 + Math.cos(elapsed * 26) * 0.2, 1);
        }

        if (rig.companionOrbit) {
          rig.companionOrbit.rotation.y = elapsed * 0.78;
          rig.companionOrbit.position.y = 1.72 + Math.sin(elapsed * 2.8) * 0.09;
        }
        if (rig.companionSpinner) {
          rig.companionSpinner.rotation.z = elapsed * 14;
        }
        if (rig.companionGroundGroup) {
          const petHop =
            celebrateTimerRef.current > 0
              ? Math.abs(Math.sin(elapsed * 12)) * 0.13
              : Math.abs(Math.sin(elapsed * 2.4)) * 0.012;
          rig.companionGroundGroup.position.y = petHop;
        }
        if (rig.companionTail) {
          if (rig.companionWingLeft && rig.companionWingRight) {
            // Flying parrot tail pitch
            rig.companionTail.rotation.x = Math.sin(elapsed * 7.5) * 0.14;
          } else {
            // Grounded animal cheerful tail wag / swish
            rig.companionTail.rotation.y = Math.sin(elapsed * 6.8) * 0.34;
            rig.companionTail.rotation.z = Math.sin(elapsed * 4.2) * 0.12;
          }
        }
        if (rig.companionHead) {
          rig.companionHead.rotation.y = Math.sin(elapsed * 1.5) * 0.16;
          rig.companionHead.rotation.z = Math.sin(elapsed * 1.1) * 0.06;
        }
        if (rig.companionWingLeft && rig.companionWingRight) {
          const flap = Math.sin(elapsed * 13.5) * 0.56;
          rig.companionWingLeft.rotation.z = flap;
          rig.companionWingRight.rotation.z = -flap;
        }
      }

      // Animate Deployed 3D Aircraft
      const craft = aircraftRigRef.current;
      if (craft) {
        if (craft.isHovering) {
          craft.root.position.y = craft.baseY + Math.sin(elapsed * 1.9) * 0.08;
          craft.bodyGroup.rotation.z = Math.sin(elapsed * 1.1) * 0.03;
          craft.bodyGroup.rotation.x = Math.cos(elapsed * 1.3) * 0.02;
        }
        if (craft.mainRotor) {
          craft.mainRotor.rotation.y = elapsed * 14.5;
        }
        if (craft.coaxialRotor) {
          craft.coaxialRotor.rotation.y = -elapsed * 15.2;
        }
        if (craft.tailRotor) {
          craft.tailRotor.rotation.x = elapsed * 22;
        }
        if (craft.propeller) {
          craft.propeller.rotation.z = elapsed * 20;
        }
        if (craft.energyRing) {
          craft.energyRing.rotation.z = elapsed * 2.4;
          craft.energyRing.rotation.x = Math.sin(elapsed * 1.5) * 0.16;
        }
        for (let i = 0; i < craft.afterburners.length; i++) {
          const flame = craft.afterburners[i];
          const pulse = 0.84 + Math.sin(elapsed * 22 + i * 1.7) * 0.24;
          flame.scale.set(1, pulse, 1);
        }
        const navBlink = Math.sin(elapsed * 5.2) > 0.2 ? 2.4 : 0.45;
        for (const mat of craft.navLights) {
          mat.emissiveIntensity = navBlink;
        }
      }

      // Orbit perimeter knowledge gems
      gemOrbitGroup.rotation.y = elapsed * 0.14;
      for (const item of floatingGems) {
        item.mesh.position.y = item.baseY + Math.sin(elapsed * 1.8 + item.phase) * 0.09;
        item.mesh.rotation.y = elapsed * 1.4 + item.phase;
        item.mesh.rotation.x = Math.sin(elapsed * 0.9 + item.phase) * 0.25;
      }

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      tick();
    } else {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timerId);
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlsStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);

      if (rigRef.current) {
        scene.remove(rigRef.current.root);
        rigRef.current.dispose();
        rigRef.current = null;
      }
      if (aircraftRigRef.current) {
        scene.remove(aircraftRigRef.current.root);
        aircraftRigRef.current.dispose();
        aircraftRigRef.current = null;
      }

      for (const g of envGeometries) g.dispose();
      for (const m of envMaterials) m.dispose();
      for (const t of envTextures) t.dispose();

      envTarget.dispose();
      pmrem.dispose();
      renderer.dispose();

      if (renderer.domElement.parentElement === container) {
        container.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Hot-swap 3D pilot rig when personal gear changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const nextKey = JSON.stringify({
      gender: equipped.gender || 'male',
      helmet: equipped.helmet,
      goggles: equipped.goggles,
      suit: equipped.suit,
      scarf: equipped.scarf,
      backpack: equipped.backpack,
      companion: equipped.companion,
    });
    if (nextKey === pilotKeyRef.current) return;
    pilotKeyRef.current = nextKey;

    const prevPos = rigRef.current?.root.position.clone();
    const prevRotY = rigRef.current?.root.rotation.y ?? 0;
    if (rigRef.current) {
      scene.remove(rigRef.current.root);
      rigRef.current.dispose();
      rigRef.current = null;
    }

    const nextRig = buildPilotAvatar(equipped, isSoftRef.current);
    if (prevPos) {
      nextRig.root.position.copy(prevPos);
      nextRig.root.rotation.y = prevRotY;
    }
    scene.add(nextRig.root);
    rigRef.current = nextRig;
    celebrateTimerRef.current = 1.15;
  }, [
    equipped.gender,
    equipped.helmet,
    equipped.goggles,
    equipped.suit,
    equipped.scarf,
    equipped.backpack,
    equipped.companion,
    equipped,
  ]);

  // Hot-swap 3D Aircraft when equipped or previewed aircraft changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const nextCraftId = equipped.aircraft || 'aircraft_none';
    if (nextCraftId === aircraftKeyRef.current) return;
    aircraftKeyRef.current = nextCraftId;

    if (aircraftRigRef.current) {
      scene.remove(aircraftRigRef.current.root);
      aircraftRigRef.current.dispose();
      aircraftRigRef.current = null;
    }

    const nextCraft = buildPilotAircraft(nextCraftId, isSoftRef.current);
    if (nextCraft) {
      nextCraft.root.position.set(0.58, nextCraft.baseY, -0.68);
      nextCraft.root.rotation.y = -0.52;
      scene.add(nextCraft.root);
      aircraftRigRef.current = nextCraft;
      celebrateTimerRef.current = 1.25;
      // Smoothly frame the hangar fleet when an aircraft enters the bay
      applyCameraPreset(activePreset === 'head' ? 'full' : activePreset, true);
    } else {
      applyCameraPreset('full', false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [equipped.aircraft]);

  if (webglError) {
    return (
      <div
        className={`relative rounded-2xl bg-[#07111F] border border-slate-800 flex flex-col items-center justify-center p-8 text-center text-slate-300 ${className}`}
      >
        <User className="w-10 h-10 text-[#FF8524] mb-3" />
        <p className="text-sm font-semibold text-white">{webglError}</p>
        <p className="text-xs text-slate-400 mt-1">
          Vui lòng thử mở trên Chrome, Edge hoặc bật tăng tốc phần cứng WebGL.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl bg-[#07111F] border border-slate-800 select-none min-h-[260px] ${className}`}
    >
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top minimal unboxed preview notice (solid dark surface, zero backdrop-filter) */}
      {previewBadgeText && (
        <div
          className="absolute top-3 left-3 right-3 sm:right-auto pointer-events-none flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#FF6B00]/60 text-xs font-semibold text-amber-200"
          style={{ backgroundColor: 'rgba(12, 23, 40, 0.92)' }}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#FF8524] shrink-0" />
          <span className="truncate">{previewBadgeText}</span>
        </div>
      )}

      {/* Collapsible Bottom Control Dock (solid dark surface, zero backdrop-filter, zero side cards) */}
      <div className="absolute bottom-2.5 left-2.5 right-2.5 flex justify-center pointer-events-none">
        <div
          className="pointer-events-auto rounded-xl border border-slate-700/90 text-slate-100 shadow-lg max-w-full"
          style={{ backgroundColor: 'rgba(9, 17, 30, 0.92)' }}
        >
          <div className="flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-300">
              <Camera className="w-3.5 h-3.5 text-[#FF8524] shrink-0" />
              <span>Góc nhìn Hangar 3D</span>
              <span className="hidden sm:inline text-slate-500">· Kéo xoay / Cuộn thu phóng</span>
            </div>
            <button
              type="button"
              onClick={() => setDockExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
              aria-expanded={dockExpanded}
              aria-label={dockExpanded ? 'Thu gọn thanh điều khiển 3D' : 'Mở rộng thanh điều khiển 3D'}
            >
              <span>{dockExpanded ? 'Thu gọn' : 'Mở điều khiển'}</span>
              {dockExpanded ? (
                <ChevronDown className="w-3.5 h-3.5" />
              ) : (
                <ChevronUp className="w-3.5 h-3.5" />
              )}
            </button>
          </div>

          {dockExpanded && (
            <div className="flex flex-wrap items-center justify-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 pb-2 pt-1 border-t border-slate-800">
              {CAMERA_PRESETS.filter((p) => (p.id === 'aircraft' ? hasAircraft : true)).map((preset) => {
                const isSelected = activePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyCameraPreset(preset.id)}
                    className={`px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[#FF6B00] text-white'
                        : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}

              <span className="h-4 w-px bg-slate-700 mx-0.5 hidden sm:inline-block" aria-hidden="true" />

              <button
                type="button"
                onClick={() => setAutoRotate((prev) => !prev)}
                aria-pressed={autoRotate}
                className={`inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  autoRotate
                    ? 'bg-sky-600/25 text-sky-300 border border-sky-500/40'
                    : 'bg-slate-800/90 text-slate-300 hover:bg-slate-700 hover:text-white'
                }`}
              >
                <RotateCw className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>{autoRotate ? 'Đang xoay' : 'Tự xoay'}</span>
              </button>

              <button
                type="button"
                onClick={triggerWaveEmote}
                className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-lg bg-slate-800/90 hover:bg-slate-700 text-amber-300 text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Sparkles className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                <span>Vẫy chào</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
