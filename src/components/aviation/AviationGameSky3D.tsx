import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';
import type { AviationGameMode } from '../../data/aviationAdventureData';

export interface AviationGameSkyHandle {
  pulseBoost: () => void;
  pulseTurbulence: () => void;
  fireLaserAtBoss: () => void;
  triggerLanding: () => void;
  triggerVictoryLoop: () => void;
  setAirspeed: (knots: number) => void;
}

interface AviationGameSky3DProps {
  mode: AviationGameMode;
  bossColorHex?: string;
  bossHpRatio?: number;
  reducedMode?: boolean;
  className?: string;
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

function buildCompactPlayerJet(): {
  group: THREE.Group;
  burner: THREE.Mesh;
} {
  const group = new THREE.Group();
  const whiteMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.24,
    metalness: 0.14,
    clearcoat: 0.6,
  });
  const orangeMat = new THREE.MeshStandardMaterial({
    color: 0xff6b00,
    roughness: 0.3,
  });
  const navyMat = new THREE.MeshStandardMaterial({
    color: 0x0f2544,
    roughness: 0.35,
  });

  // Oriented forward along -Z (flying into the 3D sky horizon!)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.36, 2.2, 14), whiteMat);
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.72, 14), orangeMat);
  nose.rotation.x = -Math.PI / 2;
  nose.position.z = -1.45;
  group.add(nose);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.86), whiteMat);
  wings.position.set(0, -0.04, 0.1);
  group.add(wings);

  const leftTip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.35, 0.42), orangeMat);
  leftTip.position.set(-1.6, 0.14, 0.18);
  group.add(leftTip);
  const rightTip = leftTip.clone();
  rightTip.position.x = 1.6;
  group.add(rightTip);

  const tailFin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.65), orangeMat);
  tailFin.position.set(0, 0.42, 0.85);
  group.add(tailFin);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
    navyMat
  );
  canopy.scale.set(0.85, 0.8, 1.5);
  canopy.position.set(0, 0.22, -0.35);
  group.add(canopy);

  const burner = new THREE.Mesh(
    new THREE.ConeGeometry(0.2, 0.85, 12),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
  );
  burner.rotation.x = Math.PI / 2;
  burner.position.set(0, -0.02, 1.48);
  group.add(burner);

  return { group, burner };
}

/**
 * Fun 3D Cartoon Language Boss (hovering storm-bot with glowing eyes & spinning crown)
 */
function buildCartoonBoss(colorHex: string): {
  group: THREE.Group;
  coreMat: THREE.MeshPhysicalMaterial;
  crown: THREE.Mesh;
} {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(colorHex),
    roughness: 0.25,
    metalness: 0.3,
    clearcoat: 0.65,
  });

  const body = new THREE.Mesh(new THREE.SphereGeometry(1.18, 18, 16), coreMat);
  group.add(body);

  // Cute chunky brow visor
  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(1.45, 0.44, 0.55),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 })
  );
  visor.position.set(0, 0.18, 0.92);
  group.add(visor);

  // Glowing golden eyes
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  [-0.36, 0.36].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), eyeMat);
    eye.position.set(ex, 0.18, 1.16);
    group.add(eye);
  });

  // Spinning golden antenna crown
  const crown = new THREE.Mesh(
    new THREE.TorusGeometry(0.72, 0.08, 10, 24),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.85, roughness: 0.2 })
  );
  crown.rotation.x = Math.PI / 2;
  crown.position.y = 1.32;
  group.add(crown);

  // Side floating turbo-wings
  const podMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.35 });
  [-1.48, 1.48].forEach((sx) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.45), podMat);
    wing.position.set(sx, 0, 0);
    group.add(wing);
  });

  return { group, coreMat, crown };
}

export const AviationGameSky3D = forwardRef<AviationGameSkyHandle, AviationGameSky3DProps>(
  function AviationGameSky3D(
    { mode, bossColorHex = '#FF6B00', bossHpRatio = 1, reducedMode = false, className = '' },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const outerRef = useRef<HTMLDivElement | null>(null);
    const [webglFailed, setWebglFailed] = useState(false);

    const rigRef = useRef<{
      jet: THREE.Group;
      burner: THREE.Mesh;
      boss: THREE.Group;
      bossCoreMat: THREE.MeshPhysicalMaterial;
      laser: THREE.Mesh;
      runway: THREE.Group;
      speedState: { value: number };
    } | null>(null);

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
        renderer.toneMappingExposure = 1.05;
        renderer.setPixelRatio(
          isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.5)
        );

        const width = Math.max(mount.clientWidth, 300);
        const height = Math.max(mount.clientHeight, 180);
        renderer.setSize(width, height);
        renderer.domElement.style.display = 'block';
        renderer.domElement.style.width = '100%';
        renderer.domElement.style.height = '100%';
        mount.appendChild(renderer.domElement);

        const scene = new THREE.Scene();
        scene.fog = new THREE.FogExp2(0x0b2545, 0.025);

        const pmrem = new THREE.PMREMGenerator(renderer);
        const roomEnv = new RoomEnvironment();
        const envRT = pmrem.fromScene(roomEnv, 0.04);
        scene.environment = envRT.texture;
        roomEnv.dispose();

        const camera = new THREE.PerspectiveCamera(46, width / height, 0.1, 90);
        camera.position.set(0, 2.3, 7.6);
        camera.lookAt(0, 0.4, -4);

        scene.add(new THREE.HemisphereLight(0xe0f2fe, 0x1e3a5f, 1.2));
        const key = new THREE.DirectionalLight(0xfff4d6, 1.9);
        key.position.set(6, 10, 6);
        scene.add(key);

        // Instanced Clouds rushing past player jet for silky performance
        const cloudGeo = new THREE.SphereGeometry(0.95, 10, 8);
        const cloudMat = new THREE.MeshStandardMaterial({
          color: 0xf1f5f9,
          roughness: 0.92,
        });
        const cloudCount = 16;
        const cloudInst = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
        const cloudData = Array.from({ length: cloudCount }, (_, idx) => ({
          x: (idx % 2 === 0 ? -1 : 1) * (3.2 + (idx % 5) * 1.9),
          y: -1.6 + (idx % 4) * 1.25,
          z: -idx * 3.4 - 2,
          sx: 1.5 + (idx % 3) * 0.5,
          sy: 0.55 + (idx % 2) * 0.25,
          sz: 1.2,
        }));
        const dummy = new THREE.Object3D();
        scene.add(cloudInst);

        // Player Jet
        const { group: jet, burner } = buildCompactPlayerJet();
        jet.position.set(0, -0.35, 2.1);
        jet.scale.setScalar(0.75);
        scene.add(jet);

        // Cartoon 3D Boss (shown in boss-flight mode)
        const { group: boss, coreMat: bossCoreMat, crown: bossCrown } =
          buildCartoonBoss(bossColorHex);
        boss.position.set(0, 1.0, -7.2);
        boss.visible = mode === 'boss-flight';
        scene.add(boss);

        // Laser beam pulse mesh
        const laser = new THREE.Mesh(
          new THREE.CylinderGeometry(0.08, 0.08, 9.5, 8),
          new THREE.MeshBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0,
          })
        );
        laser.rotation.x = Math.PI / 2;
        laser.position.set(0, 0.25, -2.8);
        scene.add(laser);

        // Approach Runway (slides into view on landing completion)
        const runway = new THREE.Group();
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(4.6, 0.12, 26),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
        );
        runway.add(strip);
        const dashMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
        for (let i = -5; i <= 5; i++) {
          const d = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.02, 1.2), dashMat);
          d.position.set(0, 0.08, i * 2.2);
          runway.add(d);
        }
        runway.position.set(0, -4.5, -18);
        runway.visible = false;
        scene.add(runway);

        const speedState = { value: 1.0 };

        rigRef.current = {
          jet,
          burner,
          boss,
          bossCoreMat,
          laser,
          runway,
          speedState,
        };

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
          const speed = speedState.value;

          // Update instanced clouds flying toward camera
          for (let i = 0; i < cloudCount; i++) {
            const c = cloudData[i];
            c.z += dt * (9.5 * speed);
            if (c.z > 8) c.z = -46;
            dummy.position.set(c.x, c.y, c.z);
            dummy.scale.set(c.sx, c.sy, c.sz);
            dummy.updateMatrix();
            cloudInst.setMatrixAt(i, dummy.matrix);
          }
          cloudInst.instanceMatrix.needsUpdate = true;

          // Subtle flight motion
          jet.position.y = -0.35 + Math.sin(t * 2.1) * 0.14;
          burner.scale.set(1, 0.8 + speed * 0.35 + Math.sin(t * 26) * 0.12, 1);

          if (boss.visible) {
            boss.position.y = 1.0 + Math.sin(t * 2.4) * 0.25;
            boss.position.x = Math.cos(t * 1.1) * 0.85;
            bossCrown.rotation.z += dt * 2.8;
          }

          renderer.render(scene, camera);

          if (isSoftwareGl) {
            softTimer = window.setTimeout(tick, 95);
          } else {
            rafId = window.requestAnimationFrame(tick);
          }
        };
        tick();

        const resizeObs = new ResizeObserver(() => {
          if (disposed || !mount) return;
          const w = Math.max(mount.clientWidth, 260);
          const h = Math.max(mount.clientHeight, 160);
          camera.aspect = w / h;
          camera.updateProjectionMatrix();
          renderer.setSize(w, h);
        });
        resizeObs.observe(mount);

        return () => {
          disposed = true;
          gsap.killTweensOf(jet.position);
          gsap.killTweensOf(jet.rotation);
          gsap.killTweensOf(boss.scale);
          gsap.killTweensOf(laser.material);
          gsap.killTweensOf(runway.position);
          gsap.killTweensOf(speedState);
          rigRef.current = null;
          if (rafId) window.cancelAnimationFrame(rafId);
          if (softTimer) window.clearTimeout(softTimer);
          intersectionObs.disconnect();
          resizeObs.disconnect();

          scene.traverse((obj) => {
            if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
              obj.geometry.dispose();
              if (Array.isArray(obj.material)) {
                obj.material.forEach((m) => m.dispose());
              } else {
                obj.material.dispose();
              }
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
      // Mount once per reducedMode toggle
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [reducedMode]);

    // Sync Boss visibility & color without re-creating the WebGL context
    useEffect(() => {
      const rig = rigRef.current;
      if (!rig) return;
      rig.boss.visible = mode === 'boss-flight';
      rig.bossCoreMat.color.set(bossColorHex);
      if (mode !== 'speed-typing') {
        rig.runway.visible = false;
      }
    }, [mode, bossColorHex]);

    // Subtle scale reaction as Boss HP drops
    useEffect(() => {
      const rig = rigRef.current;
      if (!rig || mode !== 'boss-flight') return;
      const targetScale = 0.72 + Math.max(0, Math.min(1, bossHpRatio)) * 0.34;
      gsap.to(rig.boss.scale, {
        x: targetScale,
        y: targetScale,
        z: targetScale,
        duration: 0.35,
        ease: 'back.out(1.6)',
      });
    }, [bossHpRatio, mode]);

    useImperativeHandle(
      ref,
      () => ({
        pulseBoost() {
          const rig = rigRef.current;
          if (!rig) return;
          gsap.fromTo(
            rig.jet.position,
            { z: 1.65 },
            { z: 2.1, duration: 0.36, ease: 'power2.out' }
          );
          gsap.fromTo(
            rig.speedState,
            { value: Math.min(2.6, rig.speedState.value + 0.65) },
            { value: Math.max(1.0, rig.speedState.value), duration: 0.5, ease: 'power2.out' }
          );
        },

        pulseTurbulence() {
          const rig = rigRef.current;
          if (!rig) return;
          gsap.fromTo(
            rig.jet.rotation,
            { z: -0.24 },
            { z: 0, duration: 0.32, ease: 'elastic.out(1.2, 0.45)' }
          );
        },

        fireLaserAtBoss() {
          const rig = rigRef.current;
          if (!rig) return;
          const mat = rig.laser.material as THREE.MeshBasicMaterial;
          gsap.fromTo(mat, { opacity: 0.95 }, { opacity: 0, duration: 0.3, ease: 'power2.out' });
          if (rig.boss.visible) {
            gsap.fromTo(
              rig.boss.position,
              { z: -7.85 },
              { z: -7.2, duration: 0.32, ease: 'back.out(2)' }
            );
          }
          gsap.fromTo(
            rig.jet.position,
            { z: 2.35 },
            { z: 2.1, duration: 0.25, ease: 'power2.out' }
          );
        },

        triggerLanding() {
          const rig = rigRef.current;
          if (!rig) return;
          rig.runway.visible = true;
          gsap.fromTo(
            rig.runway.position,
            { y: -4.5, z: -22 },
            { y: -1.15, z: -3, duration: 1.4, ease: 'power3.out' }
          );
          gsap.to(rig.speedState, { value: 0.45, duration: 1.2, ease: 'power2.out' });
        },

        triggerVictoryLoop() {
          const rig = rigRef.current;
          if (!rig) return;
          gsap.fromTo(
            rig.jet.rotation,
            { z: 0 },
            { z: Math.PI * 2, duration: 0.95, ease: 'power2.inOut' }
          );
        },

        setAirspeed(knots: number) {
          const rig = rigRef.current;
          if (!rig) return;
          const mapped = THREE.MathUtils.clamp(knots / 280, 0.55, 2.4);
          gsap.to(rig.speedState, { value: mapped, duration: 0.4, ease: 'power1.out' });
        },
      }),
      []
    );

    return (
      <div
        ref={outerRef}
        className={`relative w-full h-[210px] sm:h-[245px] rounded-2xl overflow-hidden border border-slate-700/80 bg-[radial-gradient(circle_at_50%_20%,#174c86_0%,#0b2140_58%,#061124_100%)] ${className}`}
      >
        {!reducedMode && !webglFailed ? (
          <div
            ref={mountRef}
            className="w-full h-full pointer-events-none"
            aria-hidden="true"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-sky-200/90 px-4 text-center">
            Bối cảnh Hàng không 2D Tiết kiệm Hiệu năng · Phản hồi gõ phím tức thời
          </div>
        )}
      </div>
    );
  }
);
