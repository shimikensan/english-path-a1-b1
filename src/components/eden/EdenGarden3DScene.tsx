import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Flower2,
  Gem,
  Heart,
  LogOut,
  RefreshCw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import {
  clampEdenWalkPosition,
  EDEN_HARVEST_NODES,
  EDEN_HARVEST_NODE_BY_ID,
  EDEN_REWARD_PER_ITEM_GEMS,
  formatEdenCountdown,
  getEdenWalkY,
} from '../../data/edenGardenCatalog';
import { buildEnglishQuizPool } from '../../data/mountainClimb';
import { DEFAULT_EQUIPPED_GEAR, type EquippedPilotGear } from '../../data/pilotGearCatalog';
import { updateEdenAvatarPosition } from '../../services/edenGardenService';
import type {
  EdenAvatarPos,
  EdenGardenDoc,
  LessonDoc,
  MountainClimbQuestion,
  MountainPilotSnapshot,
} from '../../types';
import {
  playCorrectChime,
  playGoldClink,
  playTileClick,
  playWrongBuzz,
} from '../../utils/gameSfx';
import { buildPilotAvatar, type PilotRigHandles } from '../pilot3d/buildPilotAvatar';
import {
  animateEdenHarvestWithGsap,
  buildAncientEuropeanRuins,
  buildEdenFruitTrees,
  buildEdenGrassAndButterflies,
  buildEdenHarvestNodes,
  buildEdenStream,
  buildEdenSunbeamsAndClouds,
  buildEdenTerrain,
  buildEuropeanBridge,
  createEdenResourceTracker,
  createEdenSkyDomeTexture,
  createEdenStoneTexture,
  playEdenIntroCameraGsap,
  startEdenAmbientGsap,
} from './edenWorldBuilders';

type EdenCameraPreset = 'follow' | 'overview' | 'ruins';

interface ActiveHarvestQuiz {
  nodeId: string;
  nodeNameVi: string;
  category: 'flower' | 'fruit';
  question: MountainClimbQuestion;
  selectedIndex: number | null;
  status: 'answering' | 'submitting' | 'correct' | 'wrong' | 'save_error';
  errorMsg?: string;
}

interface EdenGarden3DSceneProps {
  session: EdenGardenDoc;
  currentUid: string;
  lessons: LessonDoc[];
  pickingNodeId: string | null;
  onPickNode: (nodeId: string) => Promise<boolean>;
  onTimeExpired: () => void;
  onLeaveGarden: () => void;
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
      const str = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
      if (/SwiftShader|llvmpipe|Software Rasterizer|Microsoft Basic Render/i.test(str)) {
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

function createEdenNameplateTexture(
  name: string,
  subLabel: string,
  borderHex: string,
  badgeBgHex: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 148;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(12, 18, 32, 0.92)';
    ctx.beginPath();
    ctx.roundRect(10, 8, 492, 132, 28);
    ctx.fill();

    ctx.lineWidth = 5;
    ctx.strokeStyle = borderHex;
    ctx.beginPath();
    ctx.roundRect(10, 8, 492, 132, 28);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const shortName = name.length > 18 ? `${name.slice(0, 17)}…` : name;
    ctx.fillText(shortName, 256, 48, 456);

    ctx.fillStyle = badgeBgHex;
    ctx.beginPath();
    ctx.roundRect(72, 82, 368, 42, 16);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px system-ui, -apple-system, sans-serif';
    ctx.fillText(subLabel, 256, 104, 344);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

export const EdenGarden3DScene: React.FC<EdenGarden3DSceneProps> = ({
  session,
  currentUid,
  lessons,
  pickingNodeId,
  onPickNode,
  onTimeExpired,
  onLeaveGarden,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [cameraPreset, setCameraPreset] = useState<EdenCameraPreset>('follow');
  const cameraPresetRef = useRef<EdenCameraPreset>('follow');
  cameraPresetRef.current = cameraPreset;

  const [dockExpanded, setDockExpanded] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : true
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [floatingReward, setFloatingReward] = useState<{
    key: number;
    label: string;
  } | null>(null);
  const [hoveredNodeName, setHoveredNodeName] = useState<string | null>(null);
  const [nearestNodeId, setNearestNodeId] = useState<string | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);

  // English MCQ gate for harvesting every flower or fruit
  const questionPool = useMemo(() => buildEnglishQuizPool(lessons, 120), [lessons]);
  const usedQuestionIdsRef = useRef<Set<string>>(new Set());
  const [activeQuiz, setActiveQuiz] = useState<ActiveHarvestQuiz | null>(null);
  const activeQuizRef = useRef<ActiveHarvestQuiz | null>(null);
  activeQuizRef.current = activeQuiz;
  const quizAutoCloseTimerRef = useRef<number | null>(null);

  const isHostViewer = session.hostUid === currentUid;
  const sessionRef = useRef<EdenGardenDoc>(session);
  sessionRef.current = session;

  const onPickNodeRef = useRef(onPickNode);
  onPickNodeRef.current = onPickNode;

  const pickingNodeRef = useRef<string | null>(pickingNodeId);
  pickingNodeRef.current = pickingNodeId;

  const expiredCalledRef = useRef(false);

  const drawNextEnglishQuestion = (excludeId?: string): MountainClimbQuestion => {
    const pool = questionPool;
    let next = pool.find(
      (q) => !usedQuestionIdsRef.current.has(q.id) && q.id !== excludeId
    );
    if (!next) {
      usedQuestionIdsRef.current.clear();
      next = pool.find((q) => q.id !== excludeId) || pool[0];
    }
    usedQuestionIdsRef.current.add(next.id);
    return next;
  };

  useEffect(() => {
    return () => {
      if (quizAutoCloseTimerRef.current) {
        window.clearTimeout(quizAutoCloseTimerRef.current);
      }
    };
  }, []);

  const remainingMs = useMemo(() => {
    if (session.status !== 'active' || !session.endsAtMs) return 0;
    return Math.max(0, session.endsAtMs - nowMs);
  }, [session.status, session.endsAtMs, nowMs]);

  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    if (
      session.status === 'active' &&
      session.endsAtMs > 0 &&
      nowMs >= session.endsAtMs &&
      !expiredCalledRef.current
    ) {
      expiredCalledRef.current = true;
      onTimeExpired();
    }
  }, [session.status, session.endsAtMs, nowMs, onTimeExpired]);

  const myPickedCount = isHostViewer ? session.hostPickedCount : session.partnerPickedCount;
  const partnerPickedCount = isHostViewer ? session.partnerPickedCount : session.hostPickedCount;
  const partnerName = isHostViewer ? session.partnerName : session.hostName;
  const myEarnedGems = myPickedCount * EDEN_REWARD_PER_ITEM_GEMS;

  const hostEquipKey = JSON.stringify(toEquippedGear(session.hostEquipped));
  const partnerEquipKey = JSON.stringify(toEquippedGear(session.partnerEquipped));

  // Refs bridging React controls -> WebGL loop
  const keysPressedRef = useRef<Set<string>>(new Set());
  const virtualMoveRef = useRef<{ x: number; z: number }>({ x: 0, z: 0 });
  const localPosRef = useRef<EdenAvatarPos>(
    isHostViewer ? session.hostPosition : session.partnerPosition
  );
  const remotePosRef = useRef<EdenAvatarPos>(
    isHostViewer ? session.partnerPosition : session.hostPosition
  );
  remotePosRef.current = isHostViewer ? session.partnerPosition : session.hostPosition;

  const targetDestinationRef = useRef<{ x: number; z: number; pickNodeId?: string } | null>(null);
  const pickedLocalSetRef = useRef<Set<string>>(new Set(session.harvestedNodeIds));
  const animatedNodesSetRef = useRef<Set<string>>(new Set(session.harvestedNodeIds));

  const sceneActionsRef = useRef<{
    triggerCameraPreset: (preset: EdenCameraPreset) => void;
    syncHarvestedNodes: (ids: string[]) => void;
    playPickAnimation: (nodeId: string) => void;
    updateNameplates: (hostName: string, partnerName: string, relType: EdenGardenDoc['relationshipType']) => void;
  } | null>(null);

  // Sync harvested node state from Firestore -> 3D scene
  useEffect(() => {
    const nextIds = session.harvestedNodeIds || [];
    pickedLocalSetRef.current = new Set(nextIds);
    sceneActionsRef.current?.syncHarvestedNodes(nextIds);
  }, [session.harvestedNodeIds]);

  useEffect(() => {
    sceneActionsRef.current?.updateNameplates(
      session.hostName,
      session.partnerName,
      session.relationshipType
    );
  }, [session.hostName, session.partnerName, session.relationshipType]);

  useEffect(() => {
    sceneActionsRef.current?.triggerCameraPreset(cameraPreset);
  }, [cameraPreset]);

  const closeActiveQuiz = () => {
    if (quizAutoCloseTimerRef.current) {
      window.clearTimeout(quizAutoCloseTimerRef.current);
      quizAutoCloseTimerRef.current = null;
    }
    setActiveQuiz(null);
  };

  const handleSelectQuizOption = async (optionIdx: number) => {
    const quiz = activeQuizRef.current;
    if (!quiz || quiz.status !== 'answering') return;

    if (quiz.question.correctIndex !== optionIdx) {
      playWrongBuzz();
      setActiveQuiz({
        ...quiz,
        selectedIndex: optionIdx,
        status: 'wrong',
        errorMsg: undefined,
      });
      return;
    }

    // Correct answer! Check if item is still available and harvest atomically
    if (pickedLocalSetRef.current.has(quiz.nodeId)) {
      setActiveQuiz({
        ...quiz,
        selectedIndex: optionIdx,
        status: 'wrong',
        errorMsg: 'Bạn đời vừa hái bông hoa / trái cây này trước đó rồi! Hãy chọn bông khác nhé.',
      });
      return;
    }

    playCorrectChime();
    setActiveQuiz({
      ...quiz,
      selectedIndex: optionIdx,
      status: 'submitting',
      errorMsg: undefined,
    });

    const ok = await onPickNodeRef.current(quiz.nodeId);
    if (ok) {
      pickedLocalSetRef.current.add(quiz.nodeId);
      sceneActionsRef.current?.playPickAnimation(quiz.nodeId);
      playGoldClink();
      setFloatingReward({
        key: Date.now(),
        label: `+${EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp · ${quiz.nodeNameVi}`,
      });
      setActiveQuiz({
        ...quiz,
        selectedIndex: optionIdx,
        status: 'correct',
        errorMsg: undefined,
      });
      if (quizAutoCloseTimerRef.current) {
        window.clearTimeout(quizAutoCloseTimerRef.current);
      }
      quizAutoCloseTimerRef.current = window.setTimeout(() => {
        setActiveQuiz((curr) => (curr?.nodeId === quiz.nodeId ? null : curr));
      }, 1700);
    } else {
      setActiveQuiz({
        ...quiz,
        selectedIndex: optionIdx,
        status: 'save_error',
        errorMsg: 'Bạn đã trả lời đúng nhưng chưa lưu được thưởng lúc này. Hãy bấm thử thu hoạch lại!',
      });
    }
  };

  const handleRetrySaveCorrectHarvest = async () => {
    const quiz = activeQuizRef.current;
    if (!quiz || quiz.status !== 'save_error' || quiz.selectedIndex === null) return;
    if (pickedLocalSetRef.current.has(quiz.nodeId)) {
      closeActiveQuiz();
      return;
    }
    setActiveQuiz({ ...quiz, status: 'submitting', errorMsg: undefined });
    const ok = await onPickNodeRef.current(quiz.nodeId);
    if (ok) {
      pickedLocalSetRef.current.add(quiz.nodeId);
      sceneActionsRef.current?.playPickAnimation(quiz.nodeId);
      playGoldClink();
      setFloatingReward({
        key: Date.now(),
        label: `+${EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp · ${quiz.nodeNameVi}`,
      });
      setActiveQuiz({ ...quiz, status: 'correct', errorMsg: undefined });
      if (quizAutoCloseTimerRef.current) {
        window.clearTimeout(quizAutoCloseTimerRef.current);
      }
      quizAutoCloseTimerRef.current = window.setTimeout(() => {
        setActiveQuiz((curr) => (curr?.nodeId === quiz.nodeId ? null : curr));
      }, 1700);
    } else {
      setActiveQuiz({
        ...quiz,
        status: 'save_error',
        errorMsg: 'Vẫn chưa thể lưu thưởng. Hãy tải lại trang hoặc chọn vật phẩm khác nhé.',
      });
    }
  };

  const handleRetryWithNewQuestion = () => {
    const quiz = activeQuizRef.current;
    if (!quiz) return;
    if (pickedLocalSetRef.current.has(quiz.nodeId)) {
      closeActiveQuiz();
      return;
    }
    playTileClick();
    const freshQuestion = drawNextEnglishQuestion(quiz.question.id);
    setActiveQuiz({
      nodeId: quiz.nodeId,
      nodeNameVi: quiz.nodeNameVi,
      category: quiz.category,
      question: freshQuestion,
      selectedIndex: null,
      status: 'answering',
    });
  };

  const handleSelectQuizOptionRef = useRef(handleSelectQuizOption);
  handleSelectQuizOptionRef.current = handleSelectQuizOption;

  // Keyboard listener (WASD / Arrow keys when walking; 1-4 & Esc when answering quiz)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();

      if (activeQuizRef.current) {
        if (k === 'escape' && activeQuizRef.current.status !== 'submitting') {
          closeActiveQuiz();
          return;
        }
        if (activeQuizRef.current.status === 'answering') {
          if (k === '1' || k === 'a') void handleSelectQuizOptionRef.current(0);
          else if (k === '2' || k === 'b') void handleSelectQuizOptionRef.current(1);
          else if (k === '3' || k === 'c') void handleSelectQuizOptionRef.current(2);
          else if (k === '4' || k === 'd') void handleSelectQuizOptionRef.current(3);
        }
        return;
      }

      keysPressedRef.current.add(k);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysPressedRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  const handleRequestPickNode = (nodeId: string) => {
    if (sessionRef.current.status !== 'active') return;
    if (pickedLocalSetRef.current.has(nodeId) || pickingNodeRef.current || activeQuizRef.current) {
      return;
    }

    const spec = EDEN_HARVEST_NODE_BY_ID[nodeId];
    if (!spec) return;

    targetDestinationRef.current = null;
    keysPressedRef.current.clear();
    virtualMoveRef.current = { x: 0, z: 0 };
    playTileClick();

    const question = drawNextEnglishQuestion();
    setActiveQuiz({
      nodeId: spec.nodeId,
      nodeNameVi: spec.nameVi,
      category: spec.category,
      question,
      selectedIndex: null,
      status: 'answering',
    });
  };

  const handleRequestPickNodeRef = useRef(handleRequestPickNode);
  handleRequestPickNodeRef.current = handleRequestPickNode;

  // Main Three.js + GSAP Scene Initialization
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(320, container.clientWidth);
    const height = Math.max(300, container.clientHeight);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
        alpha: false,
      });
      setWebglError(null);
    } catch {
      setWebglError(
        'Trình duyệt hiện chưa bật WebGL để hiển thị khung cảnh 3D. Vui lòng bật tăng tốc phần cứng (Hardware Acceleration) hoặc thử lại bằng Chrome/Edge.'
      );
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isSoftwareGl ? 1.25 : 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    container.appendChild(renderer.domElement);

    const tracker = createEdenResourceTracker();

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2('#cbeafe', 0.0082);

    // Sky Dome
    const skyTex = tracker.trackTex(createEdenSkyDomeTexture());
    const skyDome = new THREE.Mesh(
      tracker.trackGeo(new THREE.SphereGeometry(95, 24, 16)),
      tracker.trackMat(
        new THREE.MeshBasicMaterial({
          map: skyTex,
          side: THREE.BackSide,
          depthWrite: false,
        })
      )
    );
    scene.add(skyDome);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envTarget = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.25, 220);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 4.2;
    controls.maxDistance = 42;
    controls.maxPolarAngle = Math.PI * 0.465;
    controls.minPolarAngle = 0.22;

    // Warm Golden Sunlight + Cool Sky/Meadow Hemisphere Lighting
    const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#4d7c0f', 0.92);
    scene.add(hemiLight);

    const sunLight = new THREE.DirectionalLight('#fff5d6', 2.15);
    sunLight.position.set(22, 28, -20);
    if (!isSoftwareGl) {
      sunLight.castShadow = true;
      sunLight.shadow.mapSize.set(1536, 1536);
      sunLight.shadow.camera.near = 2;
      sunLight.shadow.camera.far = 85;
      sunLight.shadow.camera.left = -28;
      sunLight.shadow.camera.right = 28;
      sunLight.shadow.camera.top = 28;
      sunLight.shadow.camera.bottom = -28;
      sunLight.shadow.bias = -0.0005;
    }
    scene.add(sunLight);

    const fillLight = new THREE.DirectionalLight('#bae6fd', 0.55);
    fillLight.position.set(-18, 12, 18);
    scene.add(fillLight);

    // Build Rich Eden Environment
    const stoneTex = tracker.trackTex(createEdenStoneTexture());
    const terrainMesh = buildEdenTerrain(scene, tracker, isSoftwareGl);
    const { waterTex } = buildEdenStream(scene, tracker, isSoftwareGl);
    const bridgeGroup = buildEuropeanBridge(scene, tracker, stoneTex, isSoftwareGl);
    buildAncientEuropeanRuins(scene, tracker, stoneTex, isSoftwareGl);
    buildEdenFruitTrees(scene, tracker, isSoftwareGl);
    const nodeGroups = buildEdenHarvestNodes(scene, tracker, isSoftwareGl);
    const { butterflies } = buildEdenGrassAndButterflies(scene, tracker, isSoftwareGl);
    const { sunbeams, clouds } = buildEdenSunbeamsAndClouds(scene, tracker, isSoftwareGl);

    // Mark already-harvested items hidden initially
    const initialHarvested = new Set(sessionRef.current.harvestedNodeIds || []);
    nodeGroups.forEach((grp, id) => {
      if (initialHarvested.has(id)) {
        grp.visible = false;
        animatedNodesSetRef.current.add(id);
      }
    });

    // Build BOTH Couple Pilot Avatars
    const hostRig: PilotRigHandles = buildPilotAvatar(
      toEquippedGear(sessionRef.current.hostEquipped),
      isSoftwareGl
    );
    const partnerRig: PilotRigHandles = buildPilotAvatar(
      toEquippedGear(sessionRef.current.partnerEquipped),
      isSoftwareGl
    );
    const AVATAR_SCALE = 0.78;
    hostRig.root.scale.setScalar(AVATAR_SCALE);
    partnerRig.root.scale.setScalar(AVATAR_SCALE);
    scene.add(hostRig.root, partnerRig.root);

    const relBadge =
      sessionRef.current.relationshipType === 'married'
        ? '❤️ Vợ / Chồng'
        : '💍 Đính hôn';
    const hostTagTex = tracker.trackTex(
      createEdenNameplateTexture(sessionRef.current.hostName, relBadge, '#fb7185', '#e11d48')
    );
    const partnerTagTex = tracker.trackTex(
      createEdenNameplateTexture(sessionRef.current.partnerName, relBadge, '#38bdf8', '#0284c7')
    );
    const hostTagMat = tracker.trackMat(
      new THREE.SpriteMaterial({ map: hostTagTex, transparent: true, depthWrite: false })
    );
    const partnerTagMat = tracker.trackMat(
      new THREE.SpriteMaterial({ map: partnerTagTex, transparent: true, depthWrite: false })
    );
    const hostTag = new THREE.Sprite(hostTagMat);
    const partnerTag = new THREE.Sprite(partnerTagMat);
    hostTag.scale.set(1.65, 0.48, 1);
    partnerTag.scale.set(1.65, 0.48, 1);
    hostTag.renderOrder = 10;
    partnerTag.renderOrder = 10;
    scene.add(hostTag, partnerTag);

    // Initialize local/remote positions
    const startMyPos = isHostViewer
      ? sessionRef.current.hostPosition
      : sessionRef.current.partnerPosition;
    const startPartnerPos = isHostViewer
      ? sessionRef.current.partnerPosition
      : sessionRef.current.hostPosition;
    localPosRef.current = { ...startMyPos };
    const partnerSmoothPos = { ...startPartnerPos };

    // Destination ring indicator when clicking to walk
    const walkMarker = new THREE.Mesh(
      tracker.trackGeo(new THREE.RingGeometry(0.28, 0.42, 24)),
      tracker.trackMat(
        new THREE.MeshBasicMaterial({
          color: '#fde047',
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
        })
      )
    );
    walkMarker.rotation.x = -Math.PI / 2;
    walkMarker.visible = false;
    scene.add(walkMarker);

    // Start GSAP Ambient Animations + Intro Camera Fly-In
    const ambientGsapCtx = startEdenAmbientGsap(butterflies, sunbeams);

    let introPlaying = true;
    const endCamPos = new THREE.Vector3(
      startMyPos.x + 1.5,
      getEdenWalkY(startMyPos.x, startMyPos.z) + 4.4,
      startMyPos.z + 7.2
    );
    const endTarget = new THREE.Vector3(
      startMyPos.x,
      getEdenWalkY(startMyPos.x, startMyPos.z) + 1.25,
      startMyPos.z
    );
    const introTl = playEdenIntroCameraGsap(
      camera,
      controls.target,
      endCamPos,
      endTarget,
      () => {
        introPlaying = false;
      }
    );

    let cameraFollowCooldown = 0;
    const handleControlStart = () => {
      if (introPlaying) {
        introTl.kill();
        introPlaying = false;
      }
      cameraFollowCooldown = 2.6;
    };
    controls.addEventListener('start', handleControlStart);

    // Bridge scene actions back to React
    sceneActionsRef.current = {
      triggerCameraPreset: (preset) => {
        if (introPlaying) {
          introTl.kill();
          introPlaying = false;
        }
        cameraFollowCooldown = 0;
        if (preset === 'overview') {
          controls.target.set(0, 1.4, -1.5);
          camera.position.set(0.5, 16.5, 24.5);
        } else if (preset === 'ruins') {
          controls.target.set(-13.5, 2.2, -9.5);
          camera.position.set(-4.5, 8.2, 2.5);
        } else {
          const me = localPosRef.current;
          const myY = getEdenWalkY(me.x, me.z);
          controls.target.set(me.x, myY + 1.25, me.z);
          camera.position.set(me.x + 1.2, myY + 4.2, me.z + 7.2);
        }
        controls.update();
      },
      syncHarvestedNodes: (ids) => {
        const set = new Set(ids);
        set.forEach((id) => {
          if (!animatedNodesSetRef.current.has(id)) {
            animatedNodesSetRef.current.add(id);
            const grp = nodeGroups.get(id);
            if (grp && grp.visible) {
              animateEdenHarvestWithGsap(scene, grp);
            }
          }
        });
      },
      playPickAnimation: (nodeId) => {
        animatedNodesSetRef.current.add(nodeId);
        const grp = nodeGroups.get(nodeId);
        if (grp && grp.visible) {
          animateEdenHarvestWithGsap(scene, grp);
        }
      },
      updateNameplates: (nextHostName, nextPartnerName, relType) => {
        const nextBadge = relType === 'married' ? '❤️ Vợ / Chồng' : '💍 Đính hôn';
        const nextHostTex = tracker.trackTex(
          createEdenNameplateTexture(nextHostName, nextBadge, '#fb7185', '#e11d48')
        );
        hostTagMat.map = nextHostTex;
        hostTagMat.needsUpdate = true;

        const nextPartnerTex = tracker.trackTex(
          createEdenNameplateTexture(nextPartnerName, nextBadge, '#38bdf8', '#0284c7')
        );
        partnerTagMat.map = nextPartnerTex;
        partnerTagMat.needsUpdate = true;
      },
    };

    // Pointer click / hover raycasting for flowers, fruits & walkable ground/bridge
    const raycaster = new THREE.Raycaster();
    const pointerNdc = new THREE.Vector2();
    let pointerDownPos = { x: 0, y: 0 };

    const pickables: THREE.Object3D[] = Array.from(nodeGroups.values());
    const walkables: THREE.Object3D[] = [terrainMesh, bridgeGroup];

    const updatePointerNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const findNodeIdFromObj = (obj: THREE.Object3D | null): string | null => {
      let cur: THREE.Object3D | null = obj;
      while (cur) {
        if (typeof cur.userData?.nodeId === 'string') {
          return cur.userData.nodeId;
        }
        cur = cur.parent;
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      pointerDownPos = { x: e.clientX, y: e.clientY };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (activeQuizRef.current) {
        setHoveredNodeName(null);
        return;
      }
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(pickables, true);
      const hitNode = hits.find((h) => {
        const id = findNodeIdFromObj(h.object);
        return id && !pickedLocalSetRef.current.has(id);
      });
      if (hitNode) {
        const id = findNodeIdFromObj(hitNode.object);
        const spec = id ? EDEN_HARVEST_NODE_BY_ID[id] : undefined;
        setHoveredNodeName(spec ? `${spec.nameVi} (+50 Ngọc)` : null);
        renderer.domElement.style.cursor = 'pointer';
      } else {
        setHoveredNodeName(null);
        renderer.domElement.style.cursor = 'grab';
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      const dragDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (dragDist > 8) return; // Ignore camera orbit drags

      if (sessionRef.current.status !== 'active' || activeQuizRef.current) return;
      updatePointerNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);

      // 1) Check flower or hanging fruit click first
      const itemHits = raycaster.intersectObjects(pickables, true);
      for (const hit of itemHits) {
        const id = findNodeIdFromObj(hit.object);
        if (id && !pickedLocalSetRef.current.has(id)) {
          const spec = EDEN_HARVEST_NODE_BY_ID[id];
          if (!spec) continue;
          const me = localPosRef.current;
          const dist = Math.hypot(me.x - spec.x, me.z - spec.z);
          if (dist <= 3.6) {
            handleRequestPickNodeRef.current(id);
          } else {
            targetDestinationRef.current = { x: spec.x, z: spec.z, pickNodeId: id };
            walkMarker.position.set(spec.x, getEdenWalkY(spec.x, spec.z) + 0.06, spec.z);
            walkMarker.visible = true;
          }
          return;
        }
      }

      // 2) Otherwise walk smoothly to clicked terrain or arched bridge point
      const groundHits = raycaster.intersectObjects(walkables, true);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const clamped = clampEdenWalkPosition(
          localPosRef.current,
          pt.x,
          pt.z,
          localPosRef.current.rotY
        );
        targetDestinationRef.current = { x: clamped.x, z: clamped.z };
        walkMarker.position.set(clamped.x, getEdenWalkY(clamped.x, clamped.z) + 0.06, clamped.z);
        walkMarker.visible = true;
      }
    };

    renderer.domElement.addEventListener('pointerdown', handlePointerDown);
    renderer.domElement.addEventListener('pointermove', handlePointerMove);
    renderer.domElement.addEventListener('pointerup', handlePointerUp);

    // Avatar locomotion animation helper
    const animateAvatarLimbs = (
      rig: PilotRigHandles,
      phase: number,
      isWalking: boolean
    ) => {
      const bob = isWalking ? Math.abs(Math.sin(phase * 2)) * 0.07 : Math.sin(phase * 0.85) * 0.025;
      rig.bodyGroup.position.y = bob;

      if (isWalking) {
        const swing = Math.sin(phase * 2) * 0.62;
        rig.leftLeg.rotation.x = swing;
        rig.rightLeg.rotation.x = -swing;
        rig.leftArm.rotation.x = -swing * 0.72;
        rig.rightArm.rotation.x = swing * 0.72;
        rig.leftArm.rotation.z = 0.14;
        rig.rightArm.rotation.z = -0.14;
        rig.upperBodyGroup.rotation.x = 0.08;
      } else {
        rig.leftLeg.rotation.x = Math.sin(phase * 0.8) * 0.04;
        rig.rightLeg.rotation.x = -Math.sin(phase * 0.8) * 0.04;
        rig.leftArm.rotation.x = Math.sin(phase * 0.9) * 0.06;
        rig.rightArm.rotation.x = -Math.sin(phase * 0.9) * 0.06;
        rig.leftArm.rotation.z = 0.14 + Math.sin(phase * 0.7) * 0.03;
        rig.rightArm.rotation.z = -0.14 - Math.sin(phase * 0.7) * 0.03;
        rig.upperBodyGroup.rotation.x = Math.sin(phase * 0.8) * 0.02;
      }
      if (rig.scarfTail) rig.scarfTail.rotation.x = 0.14 + Math.sin(phase * 2.1) * 0.14;
      if (rig.ponytail) rig.ponytail.rotation.x = 0.1 + Math.sin(phase * 1.8) * 0.12;
      if (rig.companionOrbit) rig.companionOrbit.rotation.y = phase * 0.85;
      if (rig.companionSpinner) rig.companionSpinner.rotation.y = phase * 2.1;
    };

    const clock = new THREE.Clock();
    let rafId = 0;
    let lastSyncSentAt = 0;
    let lastSyncedMoved = false;
    let nearestCheckTimer = 0;

    const camForward = new THREE.Vector3();
    const camRight = new THREE.Vector3();
    const desiredCamTarget = new THREE.Vector3();
    const desiredCamPos = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());
      const elapsed = clock.elapsedTime;

      // Flowing crystal stream ripple UV scroll
      waterTex.offset.y -= dt * 0.36;

      // Gentle drifting sky clouds
      clouds.forEach((c, idx) => {
        c.mesh.position.x += c.speed * dt;
        if (c.mesh.position.x > 42) c.mesh.position.x = -42;
        c.mesh.position.y = 17 + (idx % 3) * 2.2 + Math.sin(elapsed * 0.5 + idx) * 0.2;
      });

      // Gentle flower & fruit breeze sway
      nodeGroups.forEach((grp) => {
        if (!grp.visible || animatedNodesSetRef.current.has(grp.userData.nodeId)) return;
        const ph = grp.userData.phase || 0;
        grp.rotation.z = Math.sin(elapsed * 1.8 + ph) * 0.055;
      });

      // Local avatar WASD / Arrow Keys OR Click-to-move locomotion
      let moveX = virtualMoveRef.current.x;
      let moveZ = virtualMoveRef.current.z;
      const keys = keysPressedRef.current;
      if (keys.has('w') || keys.has('arrowup')) moveZ -= 1;
      if (keys.has('s') || keys.has('arrowdown')) moveZ += 1;
      if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
      if (keys.has('d') || keys.has('arrowright')) moveX += 1;

      let localWalking = false;
      const speed = 5.4;

      if (sessionRef.current.status === 'active' && !activeQuizRef.current) {
        if (Math.abs(moveX) > 0.05 || Math.abs(moveZ) > 0.05) {
          targetDestinationRef.current = null;
          walkMarker.visible = false;

          camera.getWorldDirection(camForward);
          camForward.y = 0;
          if (camForward.lengthSq() > 1e-4) camForward.normalize();
          else camForward.set(0, 0, -1);
          camRight.set(-camForward.z, 0, camForward.x);

          const worldDx = camRight.x * moveX + camForward.x * -moveZ;
          const worldDz = camRight.z * moveX + camForward.z * -moveZ;
          const len = Math.hypot(worldDx, worldDz) || 1;
          const stepX = (worldDx / len) * speed * dt;
          const stepZ = (worldDz / len) * speed * dt;
          const rotY = Math.atan2(worldDx, worldDz);

          localPosRef.current = clampEdenWalkPosition(
            localPosRef.current,
            localPosRef.current.x + stepX,
            localPosRef.current.z + stepZ,
            rotY
          );
          localWalking = true;
        } else if (targetDestinationRef.current) {
          const dest = targetDestinationRef.current;
          const dx = dest.x - localPosRef.current.x;
          const dz = dest.z - localPosRef.current.z;
          const dist = Math.hypot(dx, dz);
          const stopDist = dest.pickNodeId ? 2.45 : 0.24;

          if (dist > stopDist) {
            const step = Math.min(dist, speed * dt);
            const rotY = Math.atan2(dx, dz);
            const next = clampEdenWalkPosition(
              localPosRef.current,
              localPosRef.current.x + (dx / dist) * step,
              localPosRef.current.z + (dz / dist) * step,
              rotY
            );
            // Stop if blocked by stream edge
            if (Math.hypot(next.x - localPosRef.current.x, next.z - localPosRef.current.z) < 0.002) {
              targetDestinationRef.current = null;
              walkMarker.visible = false;
            } else {
              localPosRef.current = next;
              localWalking = true;
            }
          } else {
            const pickId = dest.pickNodeId;
            targetDestinationRef.current = null;
            walkMarker.visible = false;
            if (pickId && !pickedLocalSetRef.current.has(pickId)) {
              handleRequestPickNodeRef.current(pickId);
            }
          }
        }
      }

      // Smoothly lerp remote partner position
      const remoteTarget = remotePosRef.current;
      const rdx = remoteTarget.x - partnerSmoothPos.x;
      const rdz = remoteTarget.z - partnerSmoothPos.z;
      const remoteDist = Math.hypot(rdx, rdz);
      const partnerWalking = remoteDist > 0.06;
      if (partnerWalking) {
        const lerpAlpha = Math.min(1, dt * 6.5);
        partnerSmoothPos.x += rdx * lerpAlpha;
        partnerSmoothPos.z += rdz * lerpAlpha;
        partnerSmoothPos.rotY = remoteTarget.rotY;
      } else {
        partnerSmoothPos.rotY = remoteTarget.rotY;
      }

      // Position both 3D Pilot Avatars accurately on Meadow / Arched Bridge
      const myRig = isHostViewer ? hostRig : partnerRig;
      const otherRig = isHostViewer ? partnerRig : hostRig;
      const myTag = isHostViewer ? hostTag : partnerTag;
      const otherTag = isHostViewer ? partnerTag : hostTag;

      const myY = getEdenWalkY(localPosRef.current.x, localPosRef.current.z);
      const otherY = getEdenWalkY(partnerSmoothPos.x, partnerSmoothPos.z);

      myRig.root.position.set(localPosRef.current.x, myY, localPosRef.current.z);
      myRig.root.rotation.y = localPosRef.current.rotY;
      myTag.position.set(localPosRef.current.x, myY + 2.45, localPosRef.current.z);

      otherRig.root.position.set(partnerSmoothPos.x, otherY, partnerSmoothPos.z);
      otherRig.root.rotation.y = partnerSmoothPos.rotY;
      otherTag.position.set(partnerSmoothPos.x, otherY + 2.45, partnerSmoothPos.z);

      animateAvatarLimbs(myRig, elapsed * 3.4, localWalking);
      animateAvatarLimbs(otherRig, elapsed * 3.4 + 1.1, partnerWalking);

      // Sync position to Firestore throttled (~450ms) when moving or once on stop
      const nowEpoch = Date.now();
      if (
        sessionRef.current.status === 'active' &&
        ((localWalking && nowEpoch - lastSyncSentAt > 450) || (!localWalking && lastSyncedMoved))
      ) {
        lastSyncSentAt = nowEpoch;
        lastSyncedMoved = localWalking;
        void updateEdenAvatarPosition({
          sessionId: sessionRef.current.sessionId,
          isHost: isHostViewer,
          position: localPosRef.current,
        });
      }

      // Periodically compute nearest unpicked flower/fruit for quick-pick button
      nearestCheckTimer += dt;
      if (nearestCheckTimer > 0.25) {
        nearestCheckTimer = 0;
        let bestId: string | null = null;
        let bestDist = 4.2;
        for (const node of EDEN_HARVEST_NODES) {
          if (pickedLocalSetRef.current.has(node.nodeId)) continue;
          const d = Math.hypot(
            localPosRef.current.x - node.x,
            localPosRef.current.z - node.z
          );
          if (d < bestDist) {
            bestDist = d;
            bestId = node.nodeId;
          }
        }
        setNearestNodeId(bestId);
      }

      // Camera Follow
      if (!introPlaying) {
        if (cameraFollowCooldown > 0) {
          cameraFollowCooldown -= dt;
        } else if (cameraPresetRef.current === 'follow') {
          desiredCamTarget.set(localPosRef.current.x, myY + 1.25, localPosRef.current.z);
          controls.target.lerp(desiredCamTarget, Math.min(1, dt * 4.0));
          if (localWalking) {
            desiredCamPos.set(
              localPosRef.current.x + 1.2,
              myY + 4.3,
              localPosRef.current.z + 7.2
            );
            camera.position.lerp(desiredCamPos, Math.min(1, dt * 1.4));
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
    };

    animate();

    const handleResize = () => {
      if (!container) return;
      const w = Math.max(320, container.clientWidth);
      const h = Math.max(300, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      introTl.kill();
      ambientGsapCtx.revert();
      controls.removeEventListener('start', handleControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      renderer.domElement.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerup', handlePointerUp);
      sceneActionsRef.current = null;
      hostRig.dispose();
      partnerRig.dispose();
      tracker.disposeAll();
      envTarget.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [session.sessionId, hostEquipKey, partnerEquipKey, isHostViewer]);

  const nearestNodeSpec = nearestNodeId ? EDEN_HARVEST_NODE_BY_ID[nearestNodeId] : null;
  const totalHarvested = session.harvestedNodeIds.length;
  const remainingNodes = Math.max(0, EDEN_HARVEST_NODES.length - totalHarvested);
  const lowTime = remainingMs > 0 && remainingMs <= 180_000;

  return (
    <div className="relative w-full h-[640px] sm:h-[710px] rounded-2xl overflow-hidden border border-sky-300/60 dark:border-sky-800/70 bg-sky-100 dark:bg-slate-950 shadow-2xl select-none">
      {/* Isolated WebGL Canvas Container */}
      <div ref={containerRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/90 p-6 text-center">
          <div className="max-w-md rounded-2xl border border-amber-400/50 bg-slate-900 p-6 space-y-3 text-white shadow-2xl">
            <Flower2 className="w-8 h-8 text-rose-400 mx-auto" />
            <div className="text-base font-extrabold">Không thể khởi tạo đồ họa 3D</div>
            <p className="text-xs text-slate-300 leading-relaxed">{webglError}</p>
            <button
              type="button"
              onClick={onLeaveGarden}
              className="px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-extrabold cursor-pointer"
            >
              Quay lại sảnh
            </button>
          </div>
        </div>
      )}

      {/* Top-Left HUD: Countdown Timer + Gem Counter + Partner Status */}
      <div className="pointer-events-none absolute top-3 left-3 z-20 flex flex-col gap-2 max-w-[330px]">
        <div className="pointer-events-auto rounded-2xl bg-slate-950/90 border border-sky-400/40 px-3.5 py-2.5 text-white shadow-xl space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-rose-500 to-amber-400 flex items-center justify-center shrink-0">
                <Flower2 className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold tracking-tight truncate">
                  Vườn địa đàng
                </div>
                <div className="text-[10px] text-rose-300 font-semibold flex items-center gap-1 truncate">
                  <Heart className="w-2.5 h-2.5 fill-rose-400 text-rose-400 shrink-0" />
                  <span className="truncate">Cùng {partnerName}</span>
                </div>
              </div>
            </div>

            <div
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-extrabold tabular-nums shrink-0 ${
                lowTime
                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                  : 'border-sky-400/50 bg-sky-500/20 text-sky-100'
              }`}
              title="Thời gian tối đa 30 phút cho mỗi lần vào Vườn địa đàng"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{formatEdenCountdown(remainingMs)}</span>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-white/10 text-[11px] tabular-nums">
            <div className="rounded-lg bg-white/5 px-2 py-1">
              <div className="text-[10px] text-slate-400">Bạn hái</div>
              <div className="font-extrabold text-emerald-300">{myPickedCount} hoa/quả</div>
            </div>
            <div className="rounded-lg bg-white/5 px-2 py-1">
              <div className="text-[10px] text-slate-400">Bạn đời</div>
              <div className="font-extrabold text-sky-300">{partnerPickedCount} hoa/quả</div>
            </div>
            <div className="rounded-lg bg-amber-500/15 border border-amber-400/30 px-2 py-1">
              <div className="text-[10px] text-amber-200">Ngọc nhận</div>
              <div className="font-extrabold text-amber-300 flex items-center gap-1">
                <Gem className="w-3 h-3 shrink-0" />+{myEarnedGems.toLocaleString('vi-VN')}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Top-Right Leave & Garden Count Badge */}
      <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
        <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-950/90 border border-emerald-400/40 text-emerald-200 text-xs font-bold tabular-nums shadow-lg">
          <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          <span>Còn {remainingNodes} hoa & quả (+50 Ngọc/câu đúng)</span>
        </div>
        <button
          type="button"
          onClick={() => {
            playTileClick();
            onLeaveGarden();
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-950/90 hover:bg-rose-950 border border-rose-400/50 text-rose-200 text-xs font-bold shadow-lg cursor-pointer transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Kết thúc</span>
        </button>
      </div>

      {/* Hover Tooltip & +50 Ngọc Floating Pop */}
      {hoveredNodeName && !activeQuiz && (
        <div className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-xl bg-slate-950/92 border border-amber-400/60 text-amber-200 text-xs font-bold shadow-xl">
          Nhấn & trả lời tiếng Anh để hái: {hoveredNodeName}
        </div>
      )}

      {floatingReward && (
        <div
          key={floatingReward.key}
          className="pointer-events-none absolute top-24 left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-2xl bg-gradient-to-r from-amber-500 to-rose-500 text-white text-sm font-extrabold shadow-2xl flex items-center gap-2 animate-bounce"
        >
          <Gem className="w-4 h-4" />
          <span>{floatingReward.label}</span>
        </div>
      )}

      {/* English Multiple-Choice Quiz Modal Gate for Every Flower / Fruit */}
      {activeQuiz && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-slate-950/72 backdrop-blur-[2px] p-3 sm:p-5 select-text"
          role="dialog"
          aria-modal="true"
          aria-label="Câu hỏi trắc nghiệm tiếng Anh để hái hoa quả"
        >
          <div className="w-full max-w-lg rounded-2xl border border-amber-400/45 bg-slate-950/96 text-white shadow-2xl overflow-hidden">
            {/* Modal Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-white/10 bg-gradient-to-r from-rose-500/20 via-amber-500/15 to-sky-500/20 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-500 to-amber-400 flex items-center justify-center shrink-0 shadow-md">
                  <Flower2 className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300">
                      {activeQuiz.category === 'fruit' ? 'Bứt quả nhận thưởng' : 'Hái hoa nhận thưởng'}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/25 border border-sky-400/40 text-[10px] font-extrabold text-sky-200">
                      {activeQuiz.question.levelId}
                    </span>
                  </div>
                  <div className="text-sm font-extrabold text-white truncate">
                    {activeQuiz.nodeNameVi} ·{' '}
                    <span className="text-amber-300">+{EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={activeQuiz.status === 'submitting'}
                onClick={closeActiveQuiz}
                className="p-1.5 rounded-lg border border-white/15 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer disabled:opacity-40"
                aria-label="Đóng câu hỏi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Question Body */}
            <div className="p-4 sm:p-5 space-y-4 max-h-[74vh] overflow-y-auto">
              <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3.5 sm:p-4 space-y-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-bold text-sky-300">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Trả lời đúng câu hỏi tiếng Anh sau để thu hoạch:</span>
                </div>
                <p className="text-sm sm:text-base font-bold text-white leading-snug">
                  {activeQuiz.question.prompt}
                </p>
              </div>

              {/* 4 Answer Options */}
              <div className="grid grid-cols-1 gap-2">
                {activeQuiz.question.options.map((opt, idx) => {
                  const letter = ['A', 'B', 'C', 'D'][idx] || String(idx + 1);
                  const isSelected = activeQuiz.selectedIndex === idx;
                  const isCorrectOpt = idx === activeQuiz.question.correctIndex;
                  const revealed =
                    activeQuiz.status === 'correct' ||
                    activeQuiz.status === 'wrong' ||
                    activeQuiz.status === 'save_error';

                  let btnClass =
                    'border-slate-700/90 bg-slate-900/80 hover:border-amber-400/70 hover:bg-slate-800/90 text-slate-100';
                  if (revealed) {
                    if (isCorrectOpt) {
                      btnClass =
                        'border-emerald-400 bg-emerald-500/20 text-emerald-100';
                    } else if (isSelected && !isCorrectOpt) {
                      btnClass = 'border-rose-400 bg-rose-500/20 text-rose-100';
                    } else {
                      btnClass = 'border-slate-800 bg-slate-900/40 text-slate-400 opacity-75';
                    }
                  } else if (isSelected && activeQuiz.status === 'submitting') {
                    btnClass = 'border-amber-400 bg-amber-500/20 text-amber-100';
                  }

                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={activeQuiz.status !== 'answering'}
                      onClick={() => void handleSelectQuizOption(idx)}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl border transition-all flex items-center gap-3 cursor-pointer disabled:cursor-default ${btnClass}`}
                    >
                      <span className="w-7 h-7 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center text-xs font-extrabold shrink-0">
                        {letter}
                      </span>
                      <span className="text-xs sm:text-sm font-semibold flex-1 leading-snug">
                        {opt}
                      </span>
                      {revealed && isCorrectOpt && (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      )}
                      {revealed && isSelected && !isCorrectOpt && (
                        <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Submitting Status */}
              {activeQuiz.status === 'submitting' && (
                <div className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-bold text-amber-200 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 animate-spin shrink-0" />
                  <span>Chính xác! Đang thu hoạch {activeQuiz.nodeNameVi} và cộng +{EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp...</span>
                </div>
              )}

              {/* Correct Feedback */}
              {activeQuiz.status === 'correct' && (
                <div className="rounded-xl border border-emerald-400/50 bg-emerald-500/15 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-emerald-300">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>Chính xác! Bạn nhận ngay +{EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp</span>
                    </div>
                  </div>
                  <p className="text-xs text-emerald-100/90 leading-relaxed">
                    {activeQuiz.question.explanationVi}
                  </p>
                  <button
                    type="button"
                    onClick={closeActiveQuiz}
                    className="w-full py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                  >
                    Tiếp tục dạo vườn
                  </button>
                </div>
              )}

              {/* Save Error After Correct Answer */}
              {activeQuiz.status === 'save_error' && (
                <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-amber-200">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>{activeQuiz.errorMsg}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => void handleRetrySaveCorrectHarvest()}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Thử thu hoạch lại (+{EDEN_REWARD_PER_ITEM_GEMS} Ngọc & +15 Exp)</span>
                    </button>
                    <button
                      type="button"
                      onClick={closeActiveQuiz}
                      className="px-3.5 py-2 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Đóng
                    </button>
                  </div>
                </div>
              )}

              {/* Wrong Feedback */}
              {activeQuiz.status === 'wrong' && (
                <div className="rounded-xl border border-rose-400/50 bg-rose-500/15 p-3.5 space-y-2.5">
                  <div className="flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-rose-300">
                    <XCircle className="w-4 h-4 shrink-0" />
                    <span>
                      {activeQuiz.errorMsg || 'Chưa chính xác — chưa nhận được Ngọc!'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    <strong className="text-emerald-300">Giải thích: </strong>
                    {activeQuiz.question.explanationVi}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-0.5">
                    {!pickedLocalSetRef.current.has(activeQuiz.nodeId) && (
                      <button
                        type="button"
                        onClick={handleRetryWithNewQuestion}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950 text-xs font-extrabold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Đổi câu hỏi thử lại</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={closeActiveQuiz}
                      className="px-3.5 py-2 rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                    >
                      Quay lại vườn
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Bottom Collapsible Control Dock */}
      <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 sm:left-3 right-2.5 sm:right-3 z-20 flex flex-col items-center pointer-events-none">
        <div className="pointer-events-auto w-full max-w-3xl rounded-2xl bg-slate-950/92 border border-slate-700/80 text-white shadow-2xl overflow-hidden">
          <div className="px-3 sm:px-3.5 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                Di chuyển: WASD / chạm đất · Chạm hoa/quả &amp; trả lời tiếng Anh nhận +50 Ngọc
              </span>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {nearestNodeSpec && session.status === 'active' && !activeQuiz && (
                <button
                  type="button"
                  disabled={Boolean(pickingNodeId)}
                  onClick={() => handleRequestPickNode(nearestNodeSpec.nodeId)}
                  className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-gradient-to-r from-amber-400 to-rose-500 hover:from-amber-300 hover:to-rose-400 text-slate-950 font-extrabold text-[11px] sm:text-xs cursor-pointer disabled:opacity-60 max-w-[185px] sm:max-w-none"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Hái {nearestNodeSpec.nameVi} (+50 Ngọc)</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setDockExpanded((v) => !v)}
                className="p-1.5 rounded-lg border border-slate-700 hover:bg-slate-800 text-slate-300 cursor-pointer shrink-0"
                aria-label={dockExpanded ? 'Thu gọn bảng điều khiển' : 'Mở bảng điều khiển'}
              >
                {dockExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {dockExpanded && (
            <div className="px-3 sm:px-3.5 pb-2.5 sm:pb-3 pt-1.5 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
              {/* Camera Views */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5 sm:pb-0">
                <span className="text-[11px] font-bold text-slate-400 inline-flex items-center gap-1 mr-1 shrink-0 whitespace-nowrap">
                  <Camera className="w-3.5 h-3.5" />
                  Góc nhìn:
                </span>
                {(
                  [
                    { id: 'follow', label: 'Theo phi công' },
                    { id: 'overview', label: 'Toàn cảnh suối & cầu' },
                    { id: 'ruins', label: 'Thành cổ châu Âu' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => {
                      playTileClick();
                      setCameraPreset(preset.id);
                    }}
                    className={`px-2.5 py-1.5 sm:py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer shrink-0 whitespace-nowrap ${
                      cameraPreset === preset.id
                        ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                        : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Compact On-Screen Touch Walk Pad */}
              <div className="flex items-center justify-end gap-1.5 sm:gap-1 shrink-0">
                <span className="text-[11px] text-slate-400 mr-1 hidden sm:inline">Đi bộ:</span>
                {(
                  [
                    { label: '←', x: -1, z: 0 },
                    { label: '↑', x: 0, z: -1 },
                    { label: '↓', x: 0, z: 1 },
                    { label: '→', x: 1, z: 0 },
                  ] as const
                ).map((dir) => (
                  <button
                    key={dir.label}
                    type="button"
                    onPointerDown={() => {
                      virtualMoveRef.current = { x: dir.x, z: dir.z };
                    }}
                    onPointerUp={() => {
                      virtualMoveRef.current = { x: 0, z: 0 };
                    }}
                    onPointerLeave={() => {
                      virtualMoveRef.current = { x: 0, z: 0 };
                    }}
                    className="w-9 h-8 sm:w-8 sm:h-7 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 active:bg-sky-600 text-xs font-extrabold cursor-pointer"
                  >
                    {dir.label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
