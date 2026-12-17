import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';

export type ClubRaceCameraMode = 'broadcast' | 'chase_p1' | 'chase_p2' | 'overhead';
export type ClubRacePhase = 'waiting' | 'countdown' | 'racing' | 'finished';

interface ClubVocabRaceScene3DProps {
  challengerName: string;
  opponentName: string;
  challengerScore: number;
  opponentScore: number;
  challengerWrong: number;
  opponentWrong: number;
  challengerStreak: number;
  opponentStreak: number;
  targetCorrect: number;
  phase: ClubRacePhase;
  countdownDigit: number; // 3, 2, 1, 0
  winnerRole: 'challenger' | 'opponent' | 'draw' | null;
  cameraMode: ClubRaceCameraMode;
  myRole: 'challenger' | 'opponent' | 'spectator';
}

const START_Z = 34;
const FINISH_Z = -34;
const COURSE_LENGTH = START_Z - FINISH_Z; // 68 units
const P1_LANE_X = -4.3;
const P2_LANE_X = 4.3;

const RAINBOW_RING_COLORS = [
  0xff6b00, // Aviation Orange
  0xffc300, // Solar Gold
  0x10b981, // Emerald
  0x06b6d4, // Electric Cyan
  0x6366f1, // Indigo
  0xec4899, // Vibrant Magenta
];

interface JetRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  propeller: THREE.Group;
  afterburner: THREE.Mesh;
  afterburnerMat: THREE.MeshBasicMaterial;
  badgeSprite: THREE.Sprite;
  badgeCanvas: HTMLCanvasElement;
  badgeCtx: CanvasRenderingContext2D;
  badgeTexture: THREE.CanvasTexture;
  state: {
    z: number;
    yOffset: number;
    roll: number;
    pitch: number;
    flameScale: number;
  };
}

function isSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|Software|ANGLE \(Google, Vulkan/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createSkyDomeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0.0, '#0284c7'); // Crisp Cobalt Sky Zenith
  grad.addColorStop(0.32, '#38bdf8'); // Bright Sky Blue
  grad.addColorStop(0.54, '#bae6fd'); // Luminous Horizon Mist
  grad.addColorStop(0.64, '#fef3c7'); // Warm Sunlight Glow Band
  grad.addColorStop(0.76, '#7dd3fc'); // Lower Sky Reflection
  grad.addColorStop(1.0, '#0369a1'); // Deep Tropical Sea
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 512);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createFireworkSparkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.28, 'rgba(255, 250, 210, 0.95)');
  grad.addColorStop(0.65, 'rgba(255, 200, 120, 0.35)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createBannerTexture(
  text: string,
  variant: 'start' | 'finish'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (variant === 'finish') {
    const sq = 32;
    for (let y = 0; y < 128; y += sq) {
      for (let x = 0; x < 512; x += sq) {
        const isDark = ((x / sq) + (y / sq)) % 2 === 0;
        ctx.fillStyle = isDark ? '#0f172a' : '#ffffff';
        ctx.fillRect(x, y, sq, sq);
      }
    }
    ctx.fillStyle = 'rgba(255, 107, 0, 0.92)';
    ctx.fillRect(106, 20, 300, 88);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 6;
    ctx.strokeRect(106, 20, 300, 88);
  } else {
    const grad = ctx.createLinearGradient(0, 0, 512, 0);
    grad.addColorStop(0, '#0ea5e9');
    grad.addColorStop(0.5, '#2563eb');
    grad.addColorStop(1, '#06b6d4');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 512, 128);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, 500, 116);
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function drawPilotBadge(
  ctx: CanvasRenderingContext2D,
  canvas: HTMLCanvasElement,
  name: string,
  score: number,
  target: number,
  streak: number,
  accentHex: string,
  isMe: boolean
) {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Rounded pill card
  const r = 24;
  ctx.beginPath();
  ctx.roundRect(8, 8, w - 16, h - 16, r);
  ctx.fillStyle = 'rgba(11, 22, 44, 0.88)';
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  // Accent bar
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.roundRect(18, 22, 12, h - 44, 6);
  ctx.fill();

  // Pilot Name
  const trimmed = name.length > 15 ? `${name.slice(0, 14)}…` : name;
  const label = isMe ? `${trimmed} (BẠN)` : trimmed;
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 42, 46);

  // Score + Streak
  ctx.fillStyle = '#fde047';
  ctx.font = '900 28px "Plus Jakarta Sans", system-ui, sans-serif';
  const streakText = streak >= 2 ? `  🔥 x${streak}` : '';
  ctx.fillText(`★ ${score}/${target}${streakText}`, 42, 86);
}

function buildRacingJet(params: {
  primaryColor: number;
  secondaryColor: number;
  accentHex: string;
  initialName: string;
  target: number;
  isMe: boolean;
  maxAnisotropy: number;
}): JetRig {
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const primaryMat = new THREE.MeshStandardMaterial({
    color: params.primaryColor,
    metalness: 0.35,
    roughness: 0.25,
  });
  const secondaryMat = new THREE.MeshStandardMaterial({
    color: params.secondaryColor,
    metalness: 0.3,
    roughness: 0.28,
  });
  const whiteTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 0.15,
    roughness: 0.35,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    metalness: 0.65,
    roughness: 0.35,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0xbae6fd,
    metalness: 0.1,
    roughness: 0.08,
    transmission: 0.55,
    transparent: true,
    opacity: 0.82,
  });

  // 1. Sculpted Main Fuselage (pointed toward -Z)
  const fuselageGeo = new THREE.CylinderGeometry(0.42, 0.58, 3.6, 18);
  fuselageGeo.rotateX(Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, primaryMat);
  bodyGroup.add(fuselage);

  // 2. Aerodynamic Nose Cone
  const noseGeo = new THREE.ConeGeometry(0.42, 1.25, 18);
  noseGeo.rotateX(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, secondaryMat);
  nose.position.set(0, 0, -2.42);
  bodyGroup.add(nose);

  // 3. Tail Taper Cone
  const tailConeGeo = new THREE.ConeGeometry(0.58, 1.35, 16);
  tailConeGeo.rotateX(Math.PI / 2);
  const tailCone = new THREE.Mesh(tailConeGeo, whiteTrimMat);
  tailCone.position.set(0, 0, 2.45);
  bodyGroup.add(tailCone);

  // 4. Swept Main Wings (left & right with winglets)
  const wingGeo = new THREE.BoxGeometry(5.6, 0.14, 1.35);
  const wings = new THREE.Mesh(wingGeo, primaryMat);
  wings.position.set(0, -0.08, -0.15);
  bodyGroup.add(wings);

  const stripeGeo = new THREE.BoxGeometry(5.65, 0.16, 0.28);
  const wingStripe = new THREE.Mesh(stripeGeo, whiteTrimMat);
  wingStripe.position.set(0, -0.07, -0.45);
  bodyGroup.add(wingStripe);

  // Upturned Winglets
  const wingletGeo = new THREE.BoxGeometry(0.14, 0.72, 0.95);
  const leftWinglet = new THREE.Mesh(wingletGeo, secondaryMat);
  leftWinglet.position.set(-2.82, 0.25, -0.15);
  leftWinglet.rotation.z = 0.22;
  bodyGroup.add(leftWinglet);

  const rightWinglet = new THREE.Mesh(wingletGeo, secondaryMat);
  rightWinglet.position.set(2.82, 0.25, -0.15);
  rightWinglet.rotation.z = -0.22;
  bodyGroup.add(rightWinglet);

  // 5. Tail Fins (vertical rudder + horizontal stabilizer)
  const hTailGeo = new THREE.BoxGeometry(2.3, 0.11, 0.72);
  const hTail = new THREE.Mesh(hTailGeo, secondaryMat);
  hTail.position.set(0, 0.08, 2.1);
  bodyGroup.add(hTail);

  const vTailGeo = new THREE.BoxGeometry(0.14, 1.25, 0.95);
  const vTail = new THREE.Mesh(vTailGeo, primaryMat);
  vTail.position.set(0, 0.72, 2.05);
  bodyGroup.add(vTail);

  // 6. Tinted Cockpit Canopy + Stylized 3D Pilot with Helmet & Aviation Goggles
  const canopyGeo = new THREE.SphereGeometry(0.52, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.62);
  canopyGeo.scale(0.88, 0.82, 1.65);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.position.set(0, 0.32, -0.25);
  bodyGroup.add(canopy);

  const pilotHead = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 14, 14),
    new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.55 })
  );
  pilotHead.position.set(0, 0.54, -0.25);
  bodyGroup.add(pilotHead);

  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.27, 14, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    secondaryMat
  );
  helmet.position.set(0, 0.56, -0.25);
  bodyGroup.add(helmet);

  const goggles = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0x0ea5e9, metalness: 0.7, roughness: 0.15 })
  );
  goggles.position.set(0, 0.58, -0.46);
  bodyGroup.add(goggles);

  // 7. Spinning Nose Propeller
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, -3.08);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 12), darkMetalMat);
  propeller.add(hub);
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.05), darkMetalMat);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.75, 0.05), darkMetalMat);
  propeller.add(blade1, blade2);
  const blurDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.9, 24),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  propeller.add(blurDisc);
  bodyGroup.add(propeller);

  // 8. Glowing Turbo Afterburner Cone
  const afterburnerMat = new THREE.MeshBasicMaterial({
    color: params.secondaryColor,
    transparent: true,
    opacity: 0.88,
  });
  const afterburnerGeo = new THREE.ConeGeometry(0.42, 2.2, 14);
  afterburnerGeo.rotateX(Math.PI / 2);
  const afterburner = new THREE.Mesh(afterburnerGeo, afterburnerMat);
  afterburner.position.set(0, 0, 3.65);
  bodyGroup.add(afterburner);

  // 9. Twin Under-Wing Thruster Pods
  const podGeo = new THREE.CylinderGeometry(0.16, 0.2, 1.1, 12);
  podGeo.rotateX(Math.PI / 2);
  const leftPod = new THREE.Mesh(podGeo, darkMetalMat);
  leftPod.position.set(-1.35, -0.26, -0.1);
  const rightPod = new THREE.Mesh(podGeo, darkMetalMat);
  rightPod.position.set(1.35, -0.26, -0.1);
  bodyGroup.add(leftPod, rightPod);

  // 10. Floating Crisp Nameplate Sprite
  const badgeCanvas = document.createElement('canvas');
  badgeCanvas.width = 440;
  badgeCanvas.height = 120;
  const badgeCtx = badgeCanvas.getContext('2d')!;
  drawPilotBadge(
    badgeCtx,
    badgeCanvas,
    params.initialName,
    0,
    params.target,
    0,
    params.accentHex,
    params.isMe
  );
  const badgeTexture = new THREE.CanvasTexture(badgeCanvas);
  badgeTexture.colorSpace = THREE.SRGBColorSpace;
  badgeTexture.anisotropy = params.maxAnisotropy;
  const badgeMat = new THREE.SpriteMaterial({
    map: badgeTexture,
    transparent: true,
    depthTest: false,
  });
  const badgeSprite = new THREE.Sprite(badgeMat);
  badgeSprite.scale.set(5.4, 1.48, 1);
  badgeSprite.position.set(0, 2.35, 0);
  badgeSprite.renderOrder = 20;
  root.add(badgeSprite);

  return {
    root,
    bodyGroup,
    propeller,
    afterburner,
    afterburnerMat,
    badgeSprite,
    badgeCanvas,
    badgeCtx,
    badgeTexture,
    state: {
      z: START_Z,
      yOffset: 0,
      roll: 0,
      pitch: 0,
      flameScale: 1,
    },
  };
}

export const ClubVocabRaceScene3D: React.FC<ClubVocabRaceScene3DProps> = ({
  challengerName,
  opponentName,
  challengerScore,
  opponentScore,
  challengerWrong,
  opponentWrong,
  challengerStreak,
  opponentStreak,
  targetCorrect,
  phase,
  countdownDigit,
  winnerRole,
  cameraMode,
  myRole,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  const p1RigRef = useRef<JetRig | null>(null);
  const p2RigRef = useRef<JetRig | null>(null);
  const ringsRef = useRef<{ mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; z: number; popped: boolean }[]>([]);
  const startLampsRef = useRef<THREE.MeshBasicMaterial[]>([]);
  const confettiRef = useRef<{
    group: THREE.Group;
    particles: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; rx: number; ry: number }[];
    active: boolean;
  } | null>(null);
  const fireworksRef = useRef<{
    active: boolean;
    launchTimer: number;
    shells: {
      points: THREE.Points;
      mat: THREE.PointsMaterial;
      positions: Float32Array;
      velocities: Float32Array;
      age: number;
      maxAge: number;
      flashRing: THREE.Mesh;
      flashMat: THREE.MeshBasicMaterial;
      centerX: number;
      centerY: number;
      centerZ: number;
    }[];
    nextShellIdx: number;
  } | null>(null);

  const cameraModeRef = useRef<ClubRaceCameraMode>(cameraMode);
  const phaseRef = useRef<ClubRacePhase>(phase);
  const cameraIntroRef = useRef({ t: 0 });

  const prevP1ScoreRef = useRef(challengerScore);
  const prevP2ScoreRef = useRef(opponentScore);
  const prevP1WrongRef = useRef(challengerWrong);
  const prevP2WrongRef = useRef(opponentWrong);
  const prevPhaseRef = useRef<ClubRacePhase>(phase);

  useEffect(() => {
    cameraModeRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  // Mount Three.js scene once per targetCorrect
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const softGl = isSoftwareGl();
    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 240);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xbfe8ff, 72, 205);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.25, 340);
    camera.position.set(0, 10.5, START_Z + 17);
    camera.lookAt(0, 1.5, START_Z - 14);

    const renderer = new THREE.WebGLRenderer({
      antialias: !softGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, softGl ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const maxAnisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

    // PMREM Environment for crisp aircraft reflections
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    // Vibrant Sky Dome
    const skyTex = createSkyDomeTexture();
    const skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(220, 28, 20),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
    );
    scene.add(skyDome);

    // Lighting — Daylight Aviation Festival
    const hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x38bdf8, 1.05);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight(0xfffbeb, 2.05);
    sunLight.position.set(28, 48, 22);
    scene.add(sunLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.75);
    rimLight.position.set(-24, 16, -30);
    scene.add(rimLight);

    // Shimmering Ocean Far Below
    const ocean = new THREE.Mesh(
      new THREE.PlaneGeometry(420, 420),
      new THREE.MeshStandardMaterial({
        color: 0x0284c7,
        roughness: 0.25,
        metalness: 0.35,
      })
    );
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.y = -22;
    scene.add(ocean);

    // Luminous Twin Sky-Lanes (Start -> Finish)
    const buildLaneTrack = (laneX: number, colorHex: number) => {
      const group = new THREE.Group();
      const railGeo = new THREE.BoxGeometry(0.18, 0.12, COURSE_LENGTH + 4);
      const railMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.72,
      });
      const leftRail = new THREE.Mesh(railGeo, railMat);
      leftRail.position.set(laneX - 2.35, -1.6, 0);
      const rightRail = new THREE.Mesh(railGeo, railMat);
      rightRail.position.set(laneX + 2.35, -1.6, 0);
      group.add(leftRail, rightRail);

      const deckMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.14,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const deck = new THREE.Mesh(new THREE.PlaneGeometry(4.5, COURSE_LENGTH + 4), deckMat);
      deck.rotation.x = -Math.PI / 2;
      deck.position.set(laneX, -1.62, 0);
      group.add(deck);

      // Speed Chevrons along lane
      const chevronMat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.42,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      for (let z = START_Z - 4; z >= FINISH_Z + 4; z -= 6.5) {
        const bar = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.32), chevronMat);
        bar.rotation.x = -Math.PI / 2;
        bar.position.set(laneX, -1.58, z);
        group.add(bar);
      }
      return group;
    };

    scene.add(buildLaneTrack(P1_LANE_X, 0xff6b00));
    scene.add(buildLaneTrack(P2_LANE_X, 0x06b6d4));

    // Start Launch Gantry at START_Z
    const startArch = new THREE.Group();
    startArch.position.set(0, 0, START_Z + 1.5);
    const pillarGeo = new THREE.CylinderGeometry(0.45, 0.55, 11.5, 14);
    const startPillarMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      metalness: 0.4,
      roughness: 0.3,
    });
    const spLeft = new THREE.Mesh(pillarGeo, startPillarMat);
    spLeft.position.set(-9.5, 3.6, 0);
    const spRight = new THREE.Mesh(pillarGeo, startPillarMat);
    spRight.position.set(9.5, 3.6, 0);
    startArch.add(spLeft, spRight);

    const startBannerTex = createBannerTexture('XUẤT PHÁT · START', 'start');
    startBannerTex.anisotropy = maxAnisotropy;
    const startBanner = new THREE.Mesh(
      new THREE.BoxGeometry(19.6, 2.4, 0.65),
      new THREE.MeshStandardMaterial({ map: startBannerTex, roughness: 0.35 })
    );
    startBanner.position.set(0, 8.8, 0);
    startArch.add(startBanner);

    // 3 Launch Signal Lamps (Red, Amber, Green)
    const lampMats: THREE.MeshBasicMaterial[] = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x334155 });
      lampMats.push(mat);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.55, 14, 14), mat);
      lamp.position.set((i - 1) * 2.2, 6.7, 0.45);
      startArch.add(lamp);
    }
    startLampsRef.current = lampMats;
    scene.add(startArch);

    // Finish Checkered Arch at FINISH_Z
    const finishArch = new THREE.Group();
    finishArch.position.set(0, 0, FINISH_Z);
    const finishPillarMat = new THREE.MeshStandardMaterial({
      color: 0xffd166,
      metalness: 0.6,
      roughness: 0.22,
    });
    const fpLeft = new THREE.Mesh(pillarGeo, finishPillarMat);
    fpLeft.position.set(-9.5, 3.6, 0);
    const fpRight = new THREE.Mesh(pillarGeo, finishPillarMat);
    fpRight.position.set(9.5, 3.6, 0);
    finishArch.add(fpLeft, fpRight);

    const finishBannerTex = createBannerTexture('ĐÍCH ĐẾN · FINISH', 'finish');
    finishBannerTex.anisotropy = maxAnisotropy;
    const finishBanner = new THREE.Mesh(
      new THREE.BoxGeometry(19.8, 2.7, 0.7),
      new THREE.MeshStandardMaterial({ map: finishBannerTex, roughness: 0.3 })
    );
    finishBanner.position.set(0, 9.1, 0);
    finishArch.add(finishBanner);

    // Rotating Golden Victory Star atop Finish Arch
    const trophyStar = new THREE.Mesh(
      new THREE.OctahedronGeometry(1.55, 0),
      new THREE.MeshStandardMaterial({
        color: 0xfacc15,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.5,
        metalness: 0.75,
        roughness: 0.18,
      })
    );
    trophyStar.position.set(0, 12.1, 0);
    finishArch.add(trophyStar);
    scene.add(finishArch);

    // Rainbow Glowing Checkpoint Boost Rings along course
    const ringCount = Math.max(6, Math.min(15, targetCorrect));
    const rings: { mesh: THREE.Mesh; mat: THREE.MeshStandardMaterial; z: number; popped: boolean }[] = [];
    for (let i = 1; i <= ringCount; i++) {
      const frac = i / (ringCount + 0.35);
      const z = START_Z - frac * COURSE_LENGTH;
      const color = RAINBOW_RING_COLORS[(i - 1) % RAINBOW_RING_COLORS.length];
      const ringMat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.38,
        metalness: 0.35,
        roughness: 0.25,
      });
      // Wide grand sky ring encompassing both lanes
      const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(9.6, 0.24, 12, 44, Math.PI), ringMat);
      ringMesh.position.set(0, -1.6, z);
      scene.add(ringMesh);
      rings.push({ mesh: ringMesh, mat: ringMat, z, popped: false });
    }
    ringsRef.current = rings;

    // Colorful Hot-Air Balloons flanking the race corridor
    const balloonColors = [0xff6b6b, 0xfbbf24, 0x34d399, 0xa78bfa, 0x38bdf8, 0xf472b6];
    const balloons: { group: THREE.Group; baseY: number; phase: number }[] = [];
    for (let i = 0; i < 6; i++) {
      const bGroup = new THREE.Group();
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (17 + (i % 3) * 5.5);
      const y = 4 + (i % 3) * 4.2;
      const z = START_Z - 6 - i * 11.5;
      const col = balloonColors[i % balloonColors.length];

      const envelope = new THREE.Mesh(
        new THREE.SphereGeometry(2.35, 16, 14),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.4, metalness: 0.1 })
      );
      envelope.scale.set(1, 1.22, 1);
      bGroup.add(envelope);

      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(2.36, 0.16, 8, 24),
        new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 })
      );
      stripe.rotation.x = Math.PI / 2;
      bGroup.add(stripe);

      const basket = new THREE.Mesh(
        new THREE.BoxGeometry(0.95, 0.85, 0.95),
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 })
      );
      basket.position.y = -3.65;
      bGroup.add(basket);

      bGroup.position.set(x, y, z);
      scene.add(bGroup);
      balloons.push({ group: bGroup, baseY: y, phase: i * 1.1 });
    }

    // Floating Stylized Sky Islands + Fluffy Clouds
    const clouds: { group: THREE.Group; speed: number }[] = [];
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.85,
      metalness: 0.0,
    });
    for (let i = 0; i < 16; i++) {
      const cGroup = new THREE.Group();
      const puffCount = 3 + (i % 3);
      for (let p = 0; p < puffCount; p++) {
        const r = 1.8 + ((i + p) % 3) * 0.75;
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), cloudMat);
        puff.position.set((p - 1.2) * 1.9, (p % 2) * 0.7, (p % 3 - 1) * 0.9);
        cGroup.add(puff);
      }
      const side = i % 2 === 0 ? -1 : 1;
      cGroup.position.set(
        side * (14 + (i % 5) * 9),
        -7 + (i % 4) * 5.8,
        START_Z + 12 - i * 6.4
      );
      scene.add(cGroup);
      clouds.push({ group: cGroup, speed: 0.35 + (i % 3) * 0.25 });
    }

    // 4 Colorful Floating Islands
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.65 });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.8 });
    const islandPositions: [number, number, number][] = [
      [-23, -10, 14],
      [25, -11, -2],
      [-26, -9, -22],
      [22, -10, 22],
    ];
    for (const [ix, iy, iz] of islandPositions) {
      const island = new THREE.Group();
      const top = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 4.8, 1.4, 12), grassMat);
      const base = new THREE.Mesh(new THREE.ConeGeometry(4.8, 5.2, 10), rockMat);
      base.rotation.x = Math.PI;
      base.position.y = -3.2;
      island.add(top, base);
      island.position.set(ix, iy, iz);
      scene.add(island);
    }

    // Build Pilot 1 (Challenger - Sunset Orange/Gold) & Pilot 2 (Opponent - Electric Cyan/Magenta)
    const p1Rig = buildRacingJet({
      primaryColor: 0xff6b00,
      secondaryColor: 0xffd166,
      accentHex: '#FF6B00',
      initialName: challengerName,
      target: targetCorrect,
      isMe: myRole === 'challenger',
      maxAnisotropy,
    });
    p1Rig.root.position.set(P1_LANE_X, 0.8, START_Z);
    scene.add(p1Rig.root);
    p1RigRef.current = p1Rig;

    const p2Rig = buildRacingJet({
      primaryColor: 0x06b6d4,
      secondaryColor: 0xec4899,
      accentHex: '#06B6D4',
      initialName: opponentName,
      target: targetCorrect,
      isMe: myRole === 'opponent',
      maxAnisotropy,
    });
    p2Rig.root.position.set(P2_LANE_X, 0.8, START_Z);
    scene.add(p2Rig.root);
    p2RigRef.current = p2Rig;

    // 3D Victory Confetti Group (hidden until finished)
    const confettiGroup = new THREE.Group();
    confettiGroup.visible = false;
    const confettiColors = [0xff6b00, 0xfacc15, 0x10b981, 0x06b6d4, 0xec4899, 0x8b5cf6];
    const confettiGeo = new THREE.BoxGeometry(0.42, 0.24, 0.08);
    const confettiParticles: {
      mesh: THREE.Mesh;
      vx: number;
      vy: number;
      vz: number;
      rx: number;
      ry: number;
    }[] = [];
    for (let i = 0; i < 72; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: confettiColors[i % confettiColors.length],
      });
      const mesh = new THREE.Mesh(confettiGeo, mat);
      confettiGroup.add(mesh);
      confettiParticles.push({
        mesh,
        vx: (Math.random() - 0.5) * 14,
        vy: 5 + Math.random() * 10,
        vz: (Math.random() - 0.5) * 14,
        rx: (Math.random() - 0.5) * 8,
        ry: (Math.random() - 0.5) * 8,
      });
    }
    scene.add(confettiGroup);
    confettiRef.current = { group: confettiGroup, particles: confettiParticles, active: false };

    // 3D Multi-Shell Aerial Fireworks System above Finish Arch
    const sparkTex = createFireworkSparkTexture();
    const FIREWORK_PALETTES = [
      [0xff6b00, 0xfde047, 0xffffff],
      [0x06b6d4, 0xec4899, 0xfef08a],
      [0x10b981, 0x38bdf8, 0xffffff],
      [0xa855f7, 0xf472b6, 0xfacc15],
      [0xf43f5e, 0xfbbf24, 0x34d399],
    ];
    const SHELL_COUNT = 5;
    const SPARKS_PER_SHELL = 48;
    const fireworkShells: {
      points: THREE.Points;
      mat: THREE.PointsMaterial;
      positions: Float32Array;
      velocities: Float32Array;
      age: number;
      maxAge: number;
      flashRing: THREE.Mesh;
      flashMat: THREE.MeshBasicMaterial;
      centerX: number;
      centerY: number;
      centerZ: number;
    }[] = [];

    const flashRingGeo = new THREE.RingGeometry(0.4, 0.95, 24);
    for (let s = 0; s < SHELL_COUNT; s++) {
      const positions = new Float32Array(SPARKS_PER_SHELL * 3);
      const colors = new Float32Array(SPARKS_PER_SHELL * 3);
      const velocities = new Float32Array(SPARKS_PER_SHELL * 3);
      const palette = FIREWORK_PALETTES[s % FIREWORK_PALETTES.length];
      const tmpColor = new THREE.Color();

      for (let i = 0; i < SPARKS_PER_SHELL; i++) {
        tmpColor.setHex(palette[i % palette.length]);
        colors[i * 3] = tmpColor.r;
        colors[i * 3 + 1] = tmpColor.g;
        colors[i * 3 + 2] = tmpColor.b;
      }

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

      const mat = new THREE.PointsMaterial({
        size: 1.55,
        map: sparkTex,
        vertexColors: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });

      const points = new THREE.Points(geo, mat);
      points.visible = false;
      points.frustumCulled = false;
      scene.add(points);

      const flashMat = new THREE.MeshBasicMaterial({
        color: palette[0],
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const flashRing = new THREE.Mesh(flashRingGeo, flashMat);
      flashRing.visible = false;
      scene.add(flashRing);

      fireworkShells.push({
        points,
        mat,
        positions,
        velocities,
        age: 99,
        maxAge: 1.75,
        flashRing,
        flashMat,
        centerX: 0,
        centerY: 14,
        centerZ: FINISH_Z,
      });
    }

    const triggerFireworkShell = (shellIdx: number) => {
      const sh = fireworkShells[shellIdx % fireworkShells.length];
      const cx = (Math.random() - 0.5) * 24;
      const cy = 9.5 + Math.random() * 9.5;
      const cz = FINISH_Z - 3 + (Math.random() - 0.5) * 10;
      sh.centerX = cx;
      sh.centerY = cy;
      sh.centerZ = cz;
      sh.age = 0;
      sh.maxAge = 1.65 + Math.random() * 0.45;

      for (let i = 0; i < SPARKS_PER_SHELL; i++) {
        sh.positions[i * 3] = cx;
        sh.positions[i * 3 + 1] = cy;
        sh.positions[i * 3 + 2] = cz;

        // Uniform spherical starburst distribution with inner & outer rings
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = (i % 3 === 0 ? 11.5 : 7.8) + Math.random() * 4.5;
        sh.velocities[i * 3] = Math.sin(phi) * Math.cos(theta) * speed;
        sh.velocities[i * 3 + 1] = Math.cos(phi) * speed + 2.2;
        sh.velocities[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * speed;
      }
      (sh.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      sh.points.visible = true;
      sh.mat.opacity = 1;

      sh.flashRing.position.set(cx, cy, cz);
      sh.flashRing.scale.set(0.6, 0.6, 0.6);
      sh.flashRing.visible = true;
      sh.flashMat.opacity = 0.95;
    };

    fireworksRef.current = {
      active: false,
      launchTimer: 0,
      shells: fireworkShells,
      nextShellIdx: 0,
    };

    // Reusable vectors for animation loop
    const desiredCamPos = new THREE.Vector3();
    const desiredLookAt = new THREE.Vector3();
    const currentLookAt = new THREE.Vector3(0, 1.5, START_Z - 14);
    const clock = new THREE.Clock();

    let rafId = 0;
    let pacingTimer: number | null = null;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync !== 'function') {
        pacingTimer = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          pacingTimer = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          pacingTimer = window.setTimeout(cb, 80);
        }
      };
      pacingTimer = window.setTimeout(poll, 5);
    };

    const animate = () => {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;

      // Rotate Trophy Star
      trophyStar.rotation.y += dt * 1.4;
      trophyStar.position.y = 12.1 + Math.sin(elapsed * 2.4) * 0.38;

      // Bob Balloons
      for (const b of balloons) {
        b.group.position.y = b.baseY + Math.sin(elapsed * 1.15 + b.phase) * 0.85;
        b.group.rotation.y = Math.sin(elapsed * 0.4 + b.phase) * 0.3;
      }

      // Drift Clouds
      for (const c of clouds) {
        c.group.position.z += dt * c.speed;
        if (c.group.position.z > START_Z + 22) {
          c.group.position.z = FINISH_Z - 26;
        }
      }

      // Update Both Racing Jets
      const activeSpeed = phaseRef.current === 'racing' ? 28 : 13;
      const p1 = p1RigRef.current;
      const p2 = p2RigRef.current;

      if (p1) {
        p1.propeller.rotation.z += dt * activeSpeed;
        const bob = Math.sin(elapsed * 3.1) * 0.24;
        p1.root.position.set(P1_LANE_X, 0.8 + bob + p1.state.yOffset, p1.state.z);
        p1.bodyGroup.rotation.z = p1.state.roll + Math.sin(elapsed * 2.1) * 0.04;
        p1.bodyGroup.rotation.x = p1.state.pitch;
        const fPulse = p1.state.flameScale * (0.9 + Math.sin(elapsed * 26) * 0.16);
        p1.afterburner.scale.set(1, 1, fPulse);
      }

      if (p2) {
        p2.propeller.rotation.z += dt * activeSpeed;
        const bob = Math.sin(elapsed * 3.1 + 1.4) * 0.24;
        p2.root.position.set(P2_LANE_X, 0.8 + bob + p2.state.yOffset, p2.state.z);
        p2.bodyGroup.rotation.z = p2.state.roll + Math.cos(elapsed * 2.0) * 0.04;
        p2.bodyGroup.rotation.x = p2.state.pitch;
        const fPulse = p2.state.flameScale * (0.9 + Math.cos(elapsed * 25) * 0.16);
        p2.afterburner.scale.set(1, 1, fPulse);
      }

      // Update 3D Victory Confetti if active
      if (confettiRef.current?.active) {
        for (const p of confettiRef.current.particles) {
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          p.vy -= 9.5 * dt;
          p.mesh.rotation.x += p.rx * dt;
          p.mesh.rotation.y += p.ry * dt;
          if (p.mesh.position.y < -10) {
            p.mesh.position.set(
              (Math.random() - 0.5) * 14,
              10 + Math.random() * 4,
              FINISH_Z + (Math.random() - 0.5) * 8
            );
            p.vy = 2 + Math.random() * 5;
          }
        }
      }

      // Update 3D Aerial Fireworks when Victory Active
      const fw = fireworksRef.current;
      if (fw) {
        if (fw.active) {
          fw.launchTimer -= dt;
          if (fw.launchTimer <= 0) {
            triggerFireworkShell(fw.nextShellIdx);
            fw.nextShellIdx = (fw.nextShellIdx + 1) % fw.shells.length;
            fw.launchTimer = 0.58 + Math.random() * 0.28;
          }
        }
        for (const sh of fw.shells) {
          if (sh.age >= sh.maxAge) {
            if (sh.points.visible) {
              sh.points.visible = false;
              sh.flashRing.visible = false;
            }
            continue;
          }
          sh.age += dt;
          const progress = Math.min(1, sh.age / sh.maxAge);
          const drag = Math.exp(-dt * 1.45);
          for (let i = 0; i < SPARKS_PER_SHELL; i++) {
            const idx = i * 3;
            sh.velocities[idx] *= drag;
            sh.velocities[idx + 1] = sh.velocities[idx + 1] * drag - 6.8 * dt;
            sh.velocities[idx + 2] *= drag;

            sh.positions[idx] += sh.velocities[idx] * dt;
            sh.positions[idx + 1] += sh.velocities[idx + 1] * dt;
            sh.positions[idx + 2] += sh.velocities[idx + 2] * dt;
          }
          (sh.points.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
          // Sparkle twinkle + smooth fade-out
          const twinkle = 0.85 + 0.15 * Math.sin(elapsed * 24 + sh.centerX);
          sh.mat.opacity = Math.max(0, (1 - progress * progress) * twinkle);
          sh.mat.size = 1.65 * (1 - progress * 0.35);

          // Expanding shockwave glow ring right after burst
          if (progress < 0.45) {
            const rp = progress / 0.45;
            const sc = 0.8 + rp * 7.5;
            sh.flashRing.scale.set(sc, sc, sc);
            sh.flashRing.lookAt(camera.position);
            sh.flashMat.opacity = (1 - rp) * 0.65;
          } else {
            sh.flashRing.visible = false;
          }
        }
      }

      // Smooth Cinematic Camera Tracking
      const p1z = p1 ? p1.state.z : START_Z;
      const p2z = p2 ? p2.state.z : START_Z;
      const leadZ = Math.min(p1z, p2z);
      const midZ = (p1z + p2z) * 0.5;
      const mode = cameraModeRef.current;

      if (mode === 'chase_p1') {
        desiredCamPos.set(P1_LANE_X - 1.2, 4.4, p1z + 11.5);
        desiredLookAt.set(P1_LANE_X + 0.8, 1.3, p1z - 16);
      } else if (mode === 'chase_p2') {
        desiredCamPos.set(P2_LANE_X + 1.2, 4.4, p2z + 11.5);
        desiredLookAt.set(P2_LANE_X - 0.8, 1.3, p2z - 16);
      } else if (mode === 'overhead') {
        desiredCamPos.set(0, 26, midZ + 18);
        desiredLookAt.set(0, 0, midZ - 8);
      } else {
        // Broadcast dynamic view tracking the duel
        const sway = Math.sin(elapsed * 0.45) * 1.4;
        const focusZ = Math.min(midZ + 2, leadZ + 6);
        desiredCamPos.set(sway, 8.2 + cameraIntroRef.current.t * 3.5, focusZ + 17.5);
        desiredLookAt.set(0, 1.4, focusZ - 13);
      }

      const lerpAlpha = 1 - Math.exp(-dt * 4.5);
      camera.position.lerp(desiredCamPos, lerpAlpha);
      currentLookAt.lerp(desiredLookAt, lerpAlpha);
      camera.lookAt(currentLookAt);

      renderer.render(scene, camera);

      if (softGl) {
        afterDraw(animate);
      } else {
        rafId = requestAnimationFrame(animate);
      }
    };

    rafId = requestAnimationFrame(animate);

    // Resize handling
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(Math.floor(entry.contentRect.width), 280);
        const h = Math.max(Math.floor(entry.contentRect.height), 200);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      }
    });
    ro.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (pacingTimer !== null) window.clearTimeout(pacingTimer);
      ro.disconnect();

      if (p1RigRef.current) gsap.killTweensOf(p1RigRef.current.state);
      if (p2RigRef.current) gsap.killTweensOf(p2RigRef.current.state);
      gsap.killTweensOf(cameraIntroRef.current);
      for (const r of ringsRef.current) {
        gsap.killTweensOf(r.mesh.scale);
        gsap.killTweensOf(r.mat);
      }

      envTarget.dispose();
      skyTex.dispose();
      sparkTex.dispose();
      startBannerTex.dispose();
      finishBannerTex.dispose();
      p1Rig.badgeTexture.dispose();
      p2Rig.badgeTexture.dispose();

      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).geometry) {
          (obj as THREE.Mesh).geometry.dispose();
        }
        const mat = (obj as THREE.Mesh).material;
        if (Array.isArray(mat)) {
          mat.forEach((m) => m.dispose());
        } else if (mat) {
          mat.dispose();
        }
      });

      renderer.dispose();
      p1RigRef.current = null;
      p2RigRef.current = null;
      ringsRef.current = [];
      startLampsRef.current = [];
      confettiRef.current = null;
      fireworksRef.current = null;
    };
  }, [targetCorrect]); // eslint-disable-line react-hooks/exhaustive-deps

  // Update floating pilot nameplates whenever names/scores/streaks change
  useEffect(() => {
    const p1 = p1RigRef.current;
    if (p1) {
      drawPilotBadge(
        p1.badgeCtx,
        p1.badgeCanvas,
        challengerName,
        challengerScore,
        targetCorrect,
        challengerStreak,
        '#FF6B00',
        myRole === 'challenger'
      );
      p1.badgeTexture.needsUpdate = true;
    }
    const p2 = p2RigRef.current;
    if (p2) {
      drawPilotBadge(
        p2.badgeCtx,
        p2.badgeCanvas,
        opponentName,
        opponentScore,
        targetCorrect,
        opponentStreak,
        '#06B6D4',
        myRole === 'opponent'
      );
      p2.badgeTexture.needsUpdate = true;
    }
  }, [
    challengerName,
    opponentName,
    challengerScore,
    opponentScore,
    challengerStreak,
    opponentStreak,
    targetCorrect,
    myRole,
  ]);

  // Update Start Gantry Launch Lamps during countdown/racing
  useEffect(() => {
    const lamps = startLampsRef.current;
    if (lamps.length < 3) return;
    if (phase === 'waiting') {
      lamps[0].color.setHex(0x334155);
      lamps[1].color.setHex(0x334155);
      lamps[2].color.setHex(0x334155);
    } else if (phase === 'countdown') {
      lamps[0].color.setHex(countdownDigit <= 3 ? 0xef4444 : 0x334155);
      lamps[1].color.setHex(countdownDigit <= 2 ? 0xf59e0b : 0x334155);
      lamps[2].color.setHex(countdownDigit <= 1 ? 0xfacc15 : 0x334155);
    } else {
      lamps[0].color.setHex(0x10b981);
      lamps[1].color.setHex(0x10b981);
      lamps[2].color.setHex(0x10b981);
    }
  }, [phase, countdownDigit]);

  // GSAP Flight Animation for Challenger Score & Streak
  useEffect(() => {
    const rig = p1RigRef.current;
    if (!rig) return;
    const progress = Math.min(1, challengerScore / Math.max(1, targetCorrect));
    const targetZ = START_Z - progress * COURSE_LENGTH;
    const didAdvance = challengerScore > prevP1ScoreRef.current;
    prevP1ScoreRef.current = challengerScore;

    gsap.to(rig.state, {
      z: targetZ,
      duration: didAdvance ? 0.78 : 0.35,
      ease: 'power3.out',
      overwrite: 'auto',
    });

    if (didAdvance) {
      // Afterburner turbo flare + slight climb pitch
      gsap.fromTo(
        rig.state,
        { flameScale: 2.35, pitch: 0.16, yOffset: 0.55 },
        { flameScale: 1, pitch: 0, yOffset: 0, duration: 0.85, ease: 'power2.out' }
      );
      // 360° Barrel Roll on streak >= 3
      if (challengerStreak >= 3) {
        gsap.to(rig.state, {
          roll: rig.state.roll + Math.PI * 2,
          duration: 0.82,
          ease: 'power2.inOut',
        });
      }
      // Pop passed checkpoint rings
      for (const ring of ringsRef.current) {
        if (!ring.popped && targetZ <= ring.z + 1.5) {
          ring.popped = true;
          gsap.fromTo(
            ring.mesh.scale,
            { x: 1.18, y: 1.18, z: 1.18 },
            { x: 1, y: 1, z: 1, duration: 0.65, ease: 'elastic.out(1, 0.45)' }
          );
          gsap.fromTo(
            ring.mat,
            { emissiveIntensity: 1.45 },
            { emissiveIntensity: 0.45, duration: 0.85 }
          );
        }
      }
    }
  }, [challengerScore, challengerStreak, targetCorrect]);

  // GSAP Flight Animation for Opponent Score & Streak
  useEffect(() => {
    const rig = p2RigRef.current;
    if (!rig) return;
    const progress = Math.min(1, opponentScore / Math.max(1, targetCorrect));
    const targetZ = START_Z - progress * COURSE_LENGTH;
    const didAdvance = opponentScore > prevP2ScoreRef.current;
    prevP2ScoreRef.current = opponentScore;

    gsap.to(rig.state, {
      z: targetZ,
      duration: didAdvance ? 0.78 : 0.35,
      ease: 'power3.out',
      overwrite: 'auto',
    });

    if (didAdvance) {
      gsap.fromTo(
        rig.state,
        { flameScale: 2.35, pitch: 0.16, yOffset: 0.55 },
        { flameScale: 1, pitch: 0, yOffset: 0, duration: 0.85, ease: 'power2.out' }
      );
      if (opponentStreak >= 3) {
        gsap.to(rig.state, {
          roll: rig.state.roll - Math.PI * 2,
          duration: 0.82,
          ease: 'power2.inOut',
        });
      }
      for (const ring of ringsRef.current) {
        if (!ring.popped && targetZ <= ring.z + 1.5) {
          ring.popped = true;
          gsap.fromTo(
            ring.mesh.scale,
            { x: 1.18, y: 1.18, z: 1.18 },
            { x: 1, y: 1, z: 1, duration: 0.65, ease: 'elastic.out(1, 0.45)' }
          );
          gsap.fromTo(
            ring.mat,
            { emissiveIntensity: 1.45 },
            { emissiveIntensity: 0.45, duration: 0.85 }
          );
        }
      }
    }
  }, [opponentScore, opponentStreak, targetCorrect]);

  // GSAP Turbulence Wobble on Wrong Answers
  useEffect(() => {
    if (challengerWrong > prevP1WrongRef.current && p1RigRef.current) {
      const st = p1RigRef.current.state;
      gsap.timeline()
        .to(st, { roll: st.roll + 0.38, pitch: -0.14, duration: 0.12 })
        .to(st, { roll: st.roll - 0.32, pitch: -0.06, duration: 0.14 })
        .to(st, { roll: st.roll, pitch: 0, duration: 0.22, ease: 'power2.out' });
    }
    prevP1WrongRef.current = challengerWrong;
  }, [challengerWrong]);

  useEffect(() => {
    if (opponentWrong > prevP2WrongRef.current && p2RigRef.current) {
      const st = p2RigRef.current.state;
      gsap.timeline()
        .to(st, { roll: st.roll - 0.38, pitch: -0.14, duration: 0.12 })
        .to(st, { roll: st.roll + 0.32, pitch: -0.06, duration: 0.14 })
        .to(st, { roll: st.roll, pitch: 0, duration: 0.22, ease: 'power2.out' });
    }
    prevP2WrongRef.current = opponentWrong;
  }, [opponentWrong]);

  // GSAP Launch Camera Sweep & Victory Celebration
  useEffect(() => {
    const prev = prevPhaseRef.current;
    prevPhaseRef.current = phase;

    if (phase === 'racing' && prev !== 'racing') {
      gsap.fromTo(
        cameraIntroRef.current,
        { t: 1.6 },
        { t: 0, duration: 1.25, ease: 'power3.out' }
      );
    }

    if (phase === 'finished') {
      if (confettiRef.current) {
        confettiRef.current.group.visible = true;
        confettiRef.current.active = true;
        for (const p of confettiRef.current.particles) {
          p.mesh.position.set(
            (Math.random() - 0.5) * 14,
            3 + Math.random() * 5,
            FINISH_Z + (Math.random() - 0.5) * 6
          );
          p.vy = 5 + Math.random() * 8;
        }
      }
      if (fireworksRef.current) {
        fireworksRef.current.active = true;
        fireworksRef.current.launchTimer = 0.05;
      }
      const winnerRig =
        winnerRole === 'challenger'
          ? p1RigRef.current
          : winnerRole === 'opponent'
            ? p2RigRef.current
            : null;
      if (winnerRig) {
        gsap.to(winnerRig.state, {
          z: Math.min(winnerRig.state.z, FINISH_Z - 4),
          yOffset: 2.4,
          pitch: 0.24,
          roll: winnerRig.state.roll + Math.PI * 2,
          flameScale: 2.8,
          duration: 1.25,
          ease: 'power2.out',
        });
      }
    } else {
      if (confettiRef.current) {
        confettiRef.current.group.visible = false;
        confettiRef.current.active = false;
      }
      if (fireworksRef.current) {
        fireworksRef.current.active = false;
      }
    }
  }, [phase, winnerRole]);

  return (
    <div
      ref={containerRef}
      className="w-full h-full select-none overflow-hidden"
      aria-label="Đấu trường máy bay 3D đua từ vựng"
    />
  );
};
