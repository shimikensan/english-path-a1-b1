import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Gamepad2,
  Lock,
  Plane,
  Radar,
  RotateCcw,
} from 'lucide-react';
import {
  AVIATION_AIRPORTS,
  type AviationAirportMeta,
} from '../../data/aviationAdventureData';
import type { LearnerCEFRLevel } from '../../types';

export interface AirportProgressInfo {
  levelId: LearnerCEFRLevel;
  completedLessons: number;
  totalLessons: number;
  percent: number;
  unlocked: boolean;
  bossDefeated: boolean;
  nextLessonId?: string;
}

interface FlightMap3DProps {
  airportProgress: Record<LearnerCEFRLevel, AirportProgressInfo>;
  activeLevel: LearnerCEFRLevel;
  totalExp: number;
  reducedMode?: boolean;
  onOpenLevelLesson: (levelId: LearnerCEFRLevel, lessonId?: string) => void;
  onStartLevelGame: (levelId: LearnerCEFRLevel) => void;
}

function detectSoftwareWebGL(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|mesa|software/i.test(rendererStr);
  } catch {
    return false;
  }
}

function createAirportLabelSprite(code: string, levelId: string, accentHex: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(7, 17, 34, 0.92)';
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.roundRect(8, 8, 240, 80, 18);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = accentHex;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(levelId, 58, 60);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(code, 102, 44);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 18px system-ui, sans-serif';
    ctx.fillText('AIRPORT', 102, 68);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.35, 0.88, 1);
  return sprite;
}

function buildAirportComplex(
  meta: AviationAirportMeta,
  progress: AirportProgressInfo
): {
  group: THREE.Group;
  radarDish: THREE.Mesh;
  beaconRing: THREE.Mesh;
  hitMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const accentColor = new THREE.Color(meta.accentHex);

  // 1. Stylized Island Base
  const islandMat = new THREE.MeshStandardMaterial({
    color: progress.percent === 100 ? 0x166534 : progress.unlocked ? 0x1e4d3b : 0x334155,
    roughness: 0.88,
    flatShading: true,
  });
  const island = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 2.05, 0.48, 8), islandMat);
  island.position.y = -0.24;
  group.add(island);

  // Sandy coastal rim
  const shoreMat = new THREE.MeshStandardMaterial({
    color: 0xd6b888,
    roughness: 0.9,
  });
  const shore = new THREE.Mesh(new THREE.CylinderGeometry(1.82, 2.12, 0.14, 8), shoreMat);
  shore.position.y = -0.44;
  group.add(shore);

  // 2. Asphalt Runway + Painted Dashes + Glowing Approach Lights
  const runwayMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.82,
  });
  const runway = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.06, 0.62), runwayMat);
  runway.position.set(0, 0.03, 0.35);
  group.add(runway);

  const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  for (let i = -3; i <= 3; i++) {
    const dash = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.05), dashMat);
    dash.position.set(i * 0.33, 0.068, 0.35);
    group.add(dash);
  }

  // Runway edge signal lights
  const signalLightMat = new THREE.MeshBasicMaterial({
    color: progress.unlocked ? accentColor : 0x64748b,
  });
  [-1.22, 1.22].forEach((lx) => {
    [-0.25, 0.25].forEach((lz) => {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), signalLightMat);
      lamp.position.set(lx, 0.1, 0.35 + lz);
      group.add(lamp);
    });
  });

  // 3. Modern Terminal Building
  const terminalMat = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    roughness: 0.35,
    metalness: 0.12,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.12,
    metalness: 0.35,
    clearcoat: 0.8,
  });
  const terminal = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.44, 0.56), terminalMat);
  terminal.position.set(-0.35, 0.22, -0.52);
  group.add(terminal);

  const terminalWindow = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.18, 0.58), glassMat);
  terminalWindow.position.set(-0.35, 0.26, -0.52);
  group.add(terminalWindow);

  const roofAccent = new THREE.Mesh(
    new THREE.BoxGeometry(1.22, 0.08, 0.62),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3 })
  );
  roofAccent.position.set(-0.35, 0.47, -0.52);
  group.add(roofAccent);

  // 4. ATC Control Tower + Rotating Radar Dish
  const towerStem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.2, 0.95, 10),
    terminalMat
  );
  towerStem.position.set(0.68, 0.48, -0.55);
  group.add(towerStem);

  const towerCab = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.2, 0.26, 10),
    glassMat
  );
  towerCab.position.set(0.68, 1.02, -0.55);
  group.add(towerCab);

  const towerRoof = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.07, 10),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.3 })
  );
  towerRoof.position.set(0.68, 1.18, -0.55);
  group.add(towerRoof);

  const radarDish = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.08, 0.05),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.8, roughness: 0.25 })
  );
  radarDish.position.set(0.68, 1.32, -0.55);
  group.add(radarDish);

  // 5. Miniature Parked Aircraft near Gate
  const parkedJet = new THREE.Group();
  const pBody = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.12), terminalMat);
  const pWing = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.03, 0.54), terminalMat);
  const pTail = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.16, 0.03),
    new THREE.MeshStandardMaterial({ color: accentColor })
  );
  pTail.position.set(-0.18, 0.08, 0);
  parkedJet.add(pBody, pWing, pTail);
  parkedJet.position.set(-0.85, 0.12, -0.05);
  parkedJet.rotation.y = 0.55;
  group.add(parkedJet);

  // 6. Floating Signboard Sprite
  const labelSprite = createAirportLabelSprite(meta.code, meta.levelId, meta.accentHex);
  labelSprite.position.set(0, 2.05, 0);
  group.add(labelSprite);

  // 7. Glowing Perimeter Beacon Ring
  const beaconRing = new THREE.Mesh(
    new THREE.RingGeometry(1.92, 2.12, 32),
    new THREE.MeshBasicMaterial({
      color: accentColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: progress.unlocked ? 0.72 : 0.24,
    })
  );
  beaconRing.rotation.x = -Math.PI / 2;
  beaconRing.position.y = -0.32;
  group.add(beaconRing);

  // Invisible click hit volume for reliable raycasting
  const hitMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.0, 2.6, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitMesh.position.y = 0.9;
  hitMesh.userData = { levelId: meta.levelId };
  group.add(hitMesh);

  return { group, radarDish, beaconRing, hitMesh };
}

function buildMapPilotJet(): THREE.Group {
  const g = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: 0xff6b00, roughness: 0.3 });
  const navyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 });

  // Oriented forward along +Z so lookAt works naturally along the flight curve
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.18, 1.1, 12), whiteMat);
  body.rotation.x = Math.PI / 2;
  g.add(body);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.04, 0.32), whiteMat);
  wings.position.set(0, 0, -0.06);
  g.add(wings);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.32, 0.24), orangeMat);
  tail.position.set(0, 0.16, -0.38);
  g.add(tail);

  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), navyMat);
  canopy.position.set(0, 0.1, 0.14);
  g.add(canopy);

  return g;
}

export function FlightMap3D({
  airportProgress,
  activeLevel,
  totalExp,
  reducedMode = false,
  onOpenLevelLesson,
  onStartLevelGame,
}: FlightMap3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const outerRef = useRef<HTMLDivElement | null>(null);
  const [selectedLevel, setSelectedLevel] = useState<LearnerCEFRLevel>(activeLevel);
  const [webglFailed, setWebglFailed] = useState(false);

  const flyToLevelRef = useRef<((lvl: LearnerCEFRLevel) => void) | null>(null);
  const resetViewRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    setSelectedLevel(activeLevel);
  }, [activeLevel]);

  useEffect(() => {
    if (reducedMode) return;
    const mount = mountRef.current;
    const outer = outerRef.current;
    if (!mount || !outer) return;

    let renderer: THREE.WebGLRenderer;
    try {
      const probeCanvas = document.createElement('canvas');
      const probeGl =
        probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
      if (!probeGl) {
        setWebglFailed(true);
        return;
      }
      const isSoftwareGl = detectSoftwareWebGL(probeGl);

      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: isSoftwareGl ? 'low-power' : 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)
      );

      const width = Math.max(mount.clientWidth, 320);
      const height = Math.max(mount.clientHeight, 320);
      renderer.setSize(width, height);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x0b2545, 0.017);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 120);
      const camTarget = new THREE.Vector3(0, 0.5, 0.4);
      camera.position.set(0, 11.5, 16.2);
      camera.lookAt(camTarget);

      // Lighting
      scene.add(new THREE.HemisphereLight(0xdbeafe, 0x0f2942, 1.15));
      const sun = new THREE.DirectionalLight(0xfff3d4, 2.0);
      sun.position.set(10, 16, 10);
      scene.add(sun);

      // Stylized Ocean Plane + Subtle Grid Meridian Lines
      const ocean = new THREE.Mesh(
        new THREE.PlaneGeometry(80, 56),
        new THREE.MeshStandardMaterial({
          color: 0x0c345c,
          roughness: 0.42,
          metalness: 0.25,
        })
      );
      ocean.rotation.x = -Math.PI / 2;
      ocean.position.y = -0.45;
      scene.add(ocean);

      const gridHelper = new THREE.GridHelper(48, 24, 0x1e4d7a, 0x133658);
      gridHelper.position.y = -0.42;
      scene.add(gridHelper);

      // Build 5 Distinct 3D Airports
      const radarDishes: THREE.Mesh[] = [];
      const hitMeshes: THREE.Mesh[] = [];
      const airportPoints: THREE.Vector3[] = [];

      AVIATION_AIRPORTS.forEach((meta) => {
        const prog = airportProgress[meta.levelId];
        const { group, radarDish, hitMesh } = buildAirportComplex(meta, prog);
        group.position.set(...meta.position3D);
        scene.add(group);
        radarDishes.push(radarDish);
        hitMeshes.push(hitMesh);
        airportPoints.push(
          new THREE.Vector3(
            meta.position3D[0],
            meta.position3D[1] + 1.15,
            meta.position3D[2]
          )
        );
      });

      // Glowing Curved Flight Routes between consecutive airports
      for (let i = 0; i < AVIATION_AIRPORTS.length - 1; i++) {
        const from = airportPoints[i];
        const to = airportPoints[i + 1];
        const mid = from.clone().lerp(to, 0.5);
        mid.y += 1.65;

        const legCurve = new THREE.QuadraticBezierCurve3(from, mid, to);
        const legGeo = new THREE.TubeGeometry(legCurve, 28, 0.08, 8, false);
        const fromDone = airportProgress[AVIATION_AIRPORTS[i].levelId].percent === 100;
        const nextUnlocked = airportProgress[AVIATION_AIRPORTS[i + 1].levelId].unlocked;
        const legColor = fromDone ? 0x34d399 : nextUnlocked ? 0xff6b00 : 0x38bdf8;
        const legMat = new THREE.MeshBasicMaterial({
          color: legColor,
          transparent: true,
          opacity: nextUnlocked || fromDone ? 0.9 : 0.35,
        });
        scene.add(new THREE.Mesh(legGeo, legMat));
      }

      // Continuous Master Flight Curve for Smooth GSAP Jet Flight
      const masterCurve = new THREE.CatmullRomCurve3(airportPoints);
      const jet = buildMapPilotJet();
      scene.add(jet);

      const levelIndexMap: Record<LearnerCEFRLevel, number> = {
        A1: 0,
        A2: 1,
        B1: 2,
        B2: 3,
        C1: 4,
      };
      const flightState = {
        u: levelIndexMap[activeLevel] / 4,
      };

      const placeJetOnCurve = (uVal: number) => {
        const clamped = THREE.MathUtils.clamp(uVal, 0, 1);
        const pos = masterCurve.getPointAt(clamped);
        jet.position.copy(pos);
        jet.position.y += 0.48;
        const lookU = Math.min(1, clamped + 0.02);
        const ahead = masterCurve.getPointAt(lookU);
        ahead.y += 0.48;
        if (clamped < 0.98) {
          jet.lookAt(ahead);
        }
      };
      placeJetOnCurve(flightState.u);

      // Floating Map Clouds
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.9,
      });
      const cloudGeo = new THREE.SphereGeometry(0.65, 10, 8);
      const mapClouds: { mesh: THREE.Mesh; speed: number }[] = [];
      for (let i = 0; i < 8; i++) {
        const c = new THREE.Mesh(cloudGeo, cloudMat);
        c.scale.set(1.6, 0.55, 1.1);
        c.position.set(-14 + i * 4.2, 4.4 + (i % 3) * 0.7, -5.5 + (i % 4) * 3.1);
        scene.add(c);
        mapClouds.push({ mesh: c, speed: 0.35 + (i % 3) * 0.16 });
      }

      // GSAP Fly-to-Airport + Camera Focus Helper
      const flyToLevel = (lvl: LearnerCEFRLevel) => {
        const idx = levelIndexMap[lvl];
        const targetMeta = AVIATION_AIRPORTS[idx];
        const targetU = idx / 4;

        gsap.to(flightState, {
          u: targetU,
          duration: 1.15,
          ease: 'power2.inOut',
          onUpdate: () => placeJetOnCurve(flightState.u),
        });

        gsap.to(camera.position, {
          x: targetMeta.position3D[0] * 0.75,
          y: 7.4,
          z: targetMeta.position3D[2] + 9.2,
          duration: 1.05,
          ease: 'power3.out',
        });
        gsap.to(camTarget, {
          x: targetMeta.position3D[0] * 0.85,
          y: targetMeta.position3D[1] + 0.45,
          z: targetMeta.position3D[2],
          duration: 1.05,
          ease: 'power3.out',
        });
      };

      const resetView = () => {
        gsap.to(camera.position, {
          x: 0,
          y: 11.5,
          z: 16.2,
          duration: 0.9,
          ease: 'power3.out',
        });
        gsap.to(camTarget, {
          x: 0,
          y: 0.5,
          z: 0.4,
          duration: 0.9,
          ease: 'power3.out',
        });
      };

      flyToLevelRef.current = flyToLevel;
      resetViewRef.current = resetView;

      // Raycaster for direct clicks on 3D airports
      const raycaster = new THREE.Raycaster();
      const pointerNdc = new THREE.Vector2();
      const onCanvasClick = (e: MouseEvent) => {
        const rect = renderer.domElement.getBoundingClientRect();
        pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(pointerNdc, camera);
        const hits = raycaster.intersectObjects(hitMeshes, false);
        const hitLvl = hits[0]?.object?.userData?.levelId as LearnerCEFRLevel | undefined;
        if (hitLvl) {
          setSelectedLevel(hitLvl);
          flyToLevel(hitLvl);
        }
      };
      renderer.domElement.addEventListener('click', onCanvasClick);

      // Visibility & Animation Loop
      let isVisible = true;
      let disposed = false;
      let rafId = 0;
      let softTimer = 0;
      const clock = new THREE.Clock();

      const intersectionObs = new IntersectionObserver(
        (entries) => {
          isVisible = Boolean(entries[0]?.isIntersecting);
        },
        { threshold: 0.05 }
      );
      intersectionObs.observe(outer);

      const tick = () => {
        if (disposed) return;
        if (!isVisible || document.hidden) {
          softTimer = window.setTimeout(tick, 220);
          return;
        }

        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.getElapsedTime();

        for (const dish of radarDishes) {
          dish.rotation.y += dt * 1.9;
        }
        for (const c of mapClouds) {
          c.mesh.position.x += dt * c.speed;
          if (c.mesh.position.x > 16) c.mesh.position.x = -16;
        }
        // Subtle hover bob on player jet
        jet.position.y =
          masterCurve.getPointAt(THREE.MathUtils.clamp(flightState.u, 0, 1)).y +
          0.48 +
          Math.sin(t * 2.6) * 0.14;

        camera.lookAt(camTarget);
        renderer.render(scene, camera);

        if (isSoftwareGl) {
          softTimer = window.setTimeout(tick, 100);
        } else {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      tick();

      const resizeObs = new ResizeObserver(() => {
        if (disposed || !mount) return;
        const w = Math.max(mount.clientWidth, 260);
        const h = Math.max(mount.clientHeight, 260);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObs.observe(mount);

      return () => {
        disposed = true;
        gsap.killTweensOf(flightState);
        gsap.killTweensOf(camera.position);
        gsap.killTweensOf(camTarget);
        flyToLevelRef.current = null;
        resetViewRef.current = null;
        if (rafId) window.cancelAnimationFrame(rafId);
        if (softTimer) window.clearTimeout(softTimer);
        intersectionObs.disconnect();
        resizeObs.disconnect();
        renderer.domElement.removeEventListener('click', onCanvasClick);

        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.geometry.dispose();
            if (Array.isArray(obj.material)) {
              obj.material.forEach((m) => m.dispose());
            } else {
              obj.material.dispose();
            }
          } else if (obj instanceof THREE.Sprite) {
            obj.material.map?.dispose();
            obj.material.dispose();
          }
        });
        envRT.dispose();
        pmrem.dispose();
        renderer.dispose();
        if (renderer.domElement.parentNode === mount) {
          mount.removeChild(renderer.domElement);
        }
      };
    } catch {
      setWebglFailed(true);
    }
    // Re-build only when reducedMode toggles
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMode]);

  const handleSelectAirport = (lvl: LearnerCEFRLevel) => {
    setSelectedLevel(lvl);
    flyToLevelRef.current?.(lvl);
  };

  const selectedMeta =
    AVIATION_AIRPORTS.find((a) => a.levelId === selectedLevel) || AVIATION_AIRPORTS[0];
  const selectedProg = airportProgress[selectedLevel];

  return (
    <div ref={outerRef} className="space-y-4">
      {/* 3D Interactive Viewport */}
      <div className="relative w-full h-[300px] sm:h-[430px] rounded-2xl overflow-hidden border border-slate-700/80 bg-[radial-gradient(circle_at_50%_20%,#16467a_0%,#09203d_62%,#051021_100%)]">
        {!reducedMode && !webglFailed ? (
          <div
            ref={mountRef}
            className="w-full h-full cursor-pointer"
            aria-label="Bản đồ 5 sân bay 3D A1 đến C1"
          />
        ) : (
          /* Clean 2D Performance Fallback Flight Map */
          <div className="w-full h-full flex flex-col justify-center p-5 sm:p-8">
            <div className="text-xs font-bold uppercase tracking-wider text-sky-300 mb-4 flex items-center gap-2">
              <Radar className="w-4 h-4" />
              <span>Bản đồ Đường bay A1–C1 (Chế độ Tiết kiệm 2D)</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3">
              {AVIATION_AIRPORTS.map((airport) => {
                const p = airportProgress[airport.levelId];
                const isSel = selectedLevel === airport.levelId;
                return (
                  <button
                    key={airport.levelId}
                    type="button"
                    onClick={() => handleSelectAirport(airport.levelId)}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      isSel
                        ? 'border-[#FF6B00] bg-slate-900/95 ring-1 ring-[#FF6B00]/50'
                        : 'border-slate-700 bg-slate-900/75 hover:border-slate-500'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="text-sm font-black"
                        style={{ color: airport.accentHex }}
                      >
                        {airport.levelId}
                      </span>
                      {p.percent === 100 ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : !p.unlocked ? (
                        <Lock className="w-3.5 h-3.5 text-slate-500" />
                      ) : (
                        <Plane className="w-3.5 h-3.5 text-amber-400" />
                      )}
                    </div>
                    <div className="text-xs font-bold text-white mt-1 truncate">
                      {airport.cityTag}
                    </div>
                    <div className="text-[11px] text-slate-400 tabular-nums mt-1">
                      {p.completedLessons}/{p.totalLessons} bài ({p.percent}%)
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Top HUD Controls (Solid dark surface — zero backdrop-blur over WebGL) */}
        <div className="pointer-events-none absolute top-2.5 sm:top-3 left-2.5 sm:left-3 right-2.5 sm:right-3 flex items-start justify-between gap-2 z-10">
          <div className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-700/90 bg-slate-950/90 text-[11px] sm:text-xs font-bold text-slate-100 flex items-center gap-1.5 sm:gap-2 min-w-0">
            <Plane className="w-3.5 h-3.5 text-[#FF8524] shrink-0" />
            <span className="truncate">
              <span className="sm:hidden">Chọn sân bay A1–C1 bên dưới</span>
              <span className="hidden sm:inline">Nhấn trực tiếp vào sân bay 3D hoặc chọn chặng A1–C1 bên dưới</span>
            </span>
          </div>

          {!reducedMode && !webglFailed && (
            <button
              type="button"
              onClick={() => resetViewRef.current?.()}
              aria-label="Đặt lại góc nhìn toàn cảnh"
              className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-700/90 bg-slate-950/90 hover:bg-slate-900 text-slate-200 text-xs font-semibold transition-colors cursor-pointer shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden sm:inline">Toàn cảnh</span>
            </button>
          )}
        </div>

        {/* Bottom-left Quick Airport Selector Strip */}
        <div className="absolute bottom-2.5 sm:bottom-3 left-2.5 sm:left-3 right-2.5 sm:right-3 z-10">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar flex-nowrap sm:flex-wrap pb-0.5">
            {AVIATION_AIRPORTS.map((airport) => {
              const p = airportProgress[airport.levelId];
              const isSel = selectedLevel === airport.levelId;
              return (
                <button
                  key={airport.levelId}
                  type="button"
                  onClick={() => handleSelectAirport(airport.levelId)}
                  className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer tabular-nums whitespace-nowrap shrink-0 ${
                    isSel
                      ? 'border-[#FF6B00] bg-[#FF6B00] text-white shadow-md'
                      : 'border-slate-700 bg-slate-950/90 text-slate-200 hover:border-slate-500'
                  }`}
                >
                  <span>{airport.levelId}</span>
                  <span className="text-[10px] opacity-85">{p.percent}%</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Airport Live Firebase Briefing Card */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-extrabold uppercase tracking-wider">
            <span style={{ color: selectedMeta.accentHex }}>
              {selectedMeta.code} · {selectedMeta.nameEn}
            </span>
            <span className="text-slate-400" aria-hidden="true">
              ·
            </span>
            <span className="text-slate-500 dark:text-slate-400">
              {selectedMeta.cityTag}
            </span>
          </div>
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
            {selectedMeta.nameVi}
          </h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
            <span>
              Tiến độ thực tế:{' '}
              <strong className="text-slate-900 dark:text-white">
                {selectedProg.completedLessons}/{selectedProg.totalLessons} bài ({selectedProg.percent}%)
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span>
              Tổng XP hồ sơ:{' '}
              <strong className="text-amber-600 dark:text-amber-400">
                {totalExp.toLocaleString('vi-VN')} XP
              </strong>
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-purple-500" />
              Boss {selectedMeta.bossName}:{' '}
              <strong
                className={
                  selectedProg.bossDefeated
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-slate-700 dark:text-slate-300'
                }
              >
                {selectedProg.bossDefeated ? 'Đã đánh bại' : 'Chưa chinh phục'}
              </strong>
            </span>
          </div>
          <div className="h-2 max-w-md rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden mt-1.5">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.max(4, selectedProg.percent)}%`,
                backgroundColor: selectedMeta.accentHex,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-stretch sm:items-center gap-2.5 w-full lg:w-auto shrink-0">
          <button
            type="button"
            onClick={() => onOpenLevelLesson(selectedLevel, selectedProg.nextLessonId)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#FF6B00] hover:bg-[#e85f00] text-white text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Vào bài học {selectedLevel}</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
          <button
            type="button"
            onClick={() => onStartLevelGame(selectedLevel)}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl border border-sky-500/45 bg-sky-500/10 hover:bg-sky-500/20 text-sky-700 dark:text-sky-300 text-xs sm:text-sm font-extrabold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Gamepad2 className="w-4 h-4 shrink-0" />
            <span>Bay luyện gõ {selectedLevel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
