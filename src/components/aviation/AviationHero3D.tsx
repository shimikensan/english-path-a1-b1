import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import gsap from 'gsap';

interface AviationHero3DProps {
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

/**
 * Composite 3D Modern Pilot Jet + Young Pilot Character (cap, goggles, scarf)
 */
function buildHeroPilotJet(): {
  jetGroup: THREE.Group;
  pilotHead: THREE.Group;
  wingLeft: THREE.Group;
  wingRight: THREE.Group;
  flameLeft: THREE.Mesh;
  flameRight: THREE.Mesh;
} {
  const jetGroup = new THREE.Group();

  const whiteBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xf8fafc,
    roughness: 0.22,
    metalness: 0.14,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  const navyTrimMat = new THREE.MeshStandardMaterial({
    color: 0x0f2544,
    roughness: 0.34,
    metalness: 0.25,
  });
  const orangeMat = new THREE.MeshPhysicalMaterial({
    color: 0xff6b00,
    roughness: 0.26,
    metalness: 0.12,
    clearcoat: 0.55,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    roughness: 0.24,
    metalness: 0.85,
  });
  const canopyMat = new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    roughness: 0.08,
    metalness: 0.1,
    transparent: true,
    opacity: 0.44,
    clearcoat: 1.0,
  });
  const engineGlowMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.85,
  });

  // 1. Sleek Fuselage (oriented along +X nose -> -X tail for side-3/4 cinematic hero flight)
  const fuselageGeo = new THREE.CylinderGeometry(0.42, 0.56, 3.2, 20);
  fuselageGeo.rotateZ(-Math.PI / 2);
  const fuselage = new THREE.Mesh(fuselageGeo, whiteBodyMat);
  jetGroup.add(fuselage);

  // Nose cone
  const noseGeo = new THREE.ConeGeometry(0.42, 1.15, 20);
  noseGeo.rotateZ(-Math.PI / 2);
  const nose = new THREE.Mesh(noseGeo, orangeMat);
  nose.position.x = 2.16;
  jetGroup.add(nose);

  // Gold racing stripe along fuselage
  const stripeGeo = new THREE.BoxGeometry(2.9, 0.12, 1.04);
  const stripe = new THREE.Mesh(stripeGeo, goldMat);
  stripe.position.set(0.08, -0.05, 0);
  jetGroup.add(stripe);

  // Navy belly fairing
  const bellyGeo = new THREE.BoxGeometry(2.7, 0.24, 0.82);
  const belly = new THREE.Mesh(bellyGeo, navyTrimMat);
  belly.position.set(-0.05, -0.34, 0);
  jetGroup.add(belly);

  // Tail cone
  const tailConeGeo = new THREE.CylinderGeometry(0.56, 0.24, 1.1, 18);
  tailConeGeo.rotateZ(-Math.PI / 2);
  const tailCone = new THREE.Mesh(tailConeGeo, navyTrimMat);
  tailCone.position.x = -2.1;
  jetGroup.add(tailCone);

  // Vertical tail fin
  const tailFinGeo = new THREE.BoxGeometry(0.95, 1.15, 0.1);
  const tailFin = new THREE.Mesh(tailFinGeo, orangeMat);
  tailFin.position.set(-2.05, 0.65, 0);
  tailFin.rotation.z = 0.28;
  jetGroup.add(tailFin);

  // Horizontal stabilizers
  const hStabGeo = new THREE.BoxGeometry(0.65, 0.08, 1.9);
  const hStab = new THREE.Mesh(hStabGeo, whiteBodyMat);
  hStab.position.set(-2.15, 0.15, 0);
  jetGroup.add(hStab);

  // 2. Swept Left & Right Wings (separate groups for subtle aerodynamic flex)
  const wingGeo = new THREE.BoxGeometry(1.35, 0.09, 2.35);
  const wingletGeo = new THREE.BoxGeometry(0.55, 0.42, 0.08);
  const navLightGeo = new THREE.SphereGeometry(0.065, 10, 8);

  const wingLeft = new THREE.Group();
  wingLeft.position.set(0.15, -0.08, 0.46);
  const wL = new THREE.Mesh(wingGeo, whiteBodyMat);
  wL.position.set(-0.25, 0, 1.12);
  wL.rotation.y = -0.26;
  wingLeft.add(wL);
  const wlTip = new THREE.Mesh(wingletGeo, orangeMat);
  wlTip.position.set(-0.62, 0.2, 2.24);
  wlTip.rotation.x = 0.2;
  wingLeft.add(wlTip);
  const greenNav = new THREE.Mesh(
    navLightGeo,
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  greenNav.position.set(-0.48, 0.04, 2.25);
  wingLeft.add(greenNav);
  jetGroup.add(wingLeft);

  const wingRight = new THREE.Group();
  wingRight.position.set(0.15, -0.08, -0.46);
  const wR = new THREE.Mesh(wingGeo, whiteBodyMat);
  wR.position.set(-0.25, 0, -1.12);
  wR.rotation.y = 0.26;
  wingRight.add(wR);
  const wrTip = new THREE.Mesh(wingletGeo, orangeMat);
  wrTip.position.set(-0.62, 0.2, -2.24);
  wrTip.rotation.x = -0.2;
  wingRight.add(wrTip);
  const redNav = new THREE.Mesh(
    navLightGeo,
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  redNav.position.set(-0.48, 0.04, -2.25);
  wingRight.add(redNav);
  jetGroup.add(wingRight);

  // 3. Twin Under-wing Turbofan Engines + Glowing Exhaust Cones
  const podGeo = new THREE.CylinderGeometry(0.22, 0.25, 0.96, 16);
  podGeo.rotateZ(-Math.PI / 2);
  const flameGeo = new THREE.ConeGeometry(0.16, 0.72, 12);
  flameGeo.rotateZ(Math.PI / 2);

  const podL = new THREE.Mesh(podGeo, navyTrimMat);
  podL.position.set(-0.18, -0.34, 1.1);
  jetGroup.add(podL);
  const flameLeft = new THREE.Mesh(flameGeo, engineGlowMat);
  flameLeft.position.set(-0.98, -0.34, 1.1);
  jetGroup.add(flameLeft);

  const podR = new THREE.Mesh(podGeo, navyTrimMat);
  podR.position.set(-0.18, -0.34, -1.1);
  jetGroup.add(podR);
  const flameRight = new THREE.Mesh(flameGeo, engineGlowMat);
  flameRight.position.set(-0.98, -0.34, -1.1);
  jetGroup.add(flameRight);

  // 4. Young Pilot Character seated in open-view glass cockpit
  const cockpitBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.26, 0.72),
    navyTrimMat
  );
  cockpitBase.position.set(0.62, 0.34, 0);
  jetGroup.add(cockpitBase);

  const pilotTorso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18, 0.24, 0.38, 12),
    navyTrimMat
  );
  pilotTorso.position.set(0.58, 0.56, 0);
  jetGroup.add(pilotTorso);

  // Aviation scarf
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.19, 0.055, 8, 18),
    orangeMat
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0.58, 0.74, 0);
  jetGroup.add(scarf);

  const pilotHead = new THREE.Group();
  pilotHead.position.set(0.58, 0.92, 0);

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xffd2b3,
    roughness: 0.65,
  });
  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.21, 16, 14), skinMat);
  pilotHead.add(headMesh);

  // Pilot aviator cap
  const capMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.225, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    navyTrimMat
  );
  capMesh.rotation.z = 0.12;
  pilotHead.add(capMesh);

  // Golden aviator goggles on forehead/eyes
  const goggleBand = new THREE.Mesh(
    new THREE.TorusGeometry(0.215, 0.028, 8, 20),
    goldMat
  );
  goggleBand.rotation.x = Math.PI / 2;
  goggleBand.position.y = 0.06;
  pilotHead.add(goggleBand);

  const lensMat = new THREE.MeshPhysicalMaterial({
    color: 0x38bdf8,
    roughness: 0.1,
    metalness: 0.4,
    clearcoat: 1,
  });
  const lensGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.06, 12);
  lensGeo.rotateZ(Math.PI / 2);
  [-0.08, 0.08].forEach((zOff) => {
    const lens = new THREE.Mesh(lensGeo, lensMat);
    lens.position.set(0.2, 0.06, zOff);
    pilotHead.add(lens);
  });
  jetGroup.add(pilotHead);

  // Translucent bubble canopy dome
  const canopyGeo = new THREE.SphereGeometry(0.62, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55);
  const canopy = new THREE.Mesh(canopyGeo, canopyMat);
  canopy.scale.set(1.55, 1.05, 0.85);
  canopy.position.set(0.58, 0.4, 0);
  jetGroup.add(canopy);

  return { jetGroup, pilotHead, wingLeft, wingRight, flameLeft, flameRight };
}

function buildFluffyCloud(cloudMat: THREE.Material, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const puffs: [number, number, number, number][] = [
    [0, 0, 0, 0.88],
    [-0.75, -0.12, 0.1, 0.66],
    [0.78, -0.1, -0.05, 0.72],
    [0.24, 0.35, -0.06, 0.62],
    [-0.36, 0.24, 0.12, 0.56],
  ];
  const sphereGeo = new THREE.SphereGeometry(1, 12, 10);
  puffs.forEach(([x, y, z, r]) => {
    const m = new THREE.Mesh(sphereGeo, cloudMat);
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    g.add(m);
  });
  g.scale.setScalar(scale);
  return g;
}

export function AviationHero3D({ reducedMode = false, className = '' }: AviationHero3DProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    if (reducedMode) return;
    const mount = mountRef.current;
    const outer = containerRef.current;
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
      renderer.toneMappingExposure = 1.06;
      renderer.setPixelRatio(
        isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 1.75)
      );

      const width = Math.max(mount.clientWidth, 320);
      const height = Math.max(mount.clientHeight, 260);
      renderer.setSize(width, height);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.fog = new THREE.FogExp2(0x164e8c, 0.018);

      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envRT = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envRT.texture;
      roomEnv.dispose();

      const camera = new THREE.PerspectiveCamera(40, width / height, 0.1, 120);
      camera.position.set(1.2, 1.9, 9.2);
      camera.lookAt(1.8, 0.25, 0);

      // Sunlit Aviation Lighting
      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x1e3a5f, 1.15);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xfff1cc, 2.2);
      sunLight.position.set(12, 10, 6);
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x38bdf8, 1.0);
      rimLight.position.set(-8, 3, -6);
      scene.add(rimLight);

      // Golden Sun Orb in upper right distance
      const sunOrb = new THREE.Mesh(
        new THREE.SphereGeometry(2.1, 20, 16),
        new THREE.MeshBasicMaterial({ color: 0xfde68a })
      );
      sunOrb.position.set(17, 9.2, -26);
      scene.add(sunOrb);

      // Distant Mountain Range along bottom horizon
      const mountainMat = new THREE.MeshStandardMaterial({
        color: 0x1b3a63,
        roughness: 0.9,
        flatShading: true,
      });
      const snowCapMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.78,
        flatShading: true,
      });
      const mountainSpecs: [number, number, number, number][] = [
        [-14, -5.6, -20, 4.6],
        [-7, -5.4, -22, 6.2],
        [1, -5.8, -24, 5.4],
        [9, -5.2, -21, 6.8],
        [17, -5.6, -23, 5.0],
      ];
      mountainSpecs.forEach(([x, y, z, h]) => {
        const peak = new THREE.Mesh(new THREE.ConeGeometry(h * 0.72, h, 5), mountainMat);
        peak.position.set(x, y, z);
        scene.add(peak);

        const cap = new THREE.Mesh(new THREE.ConeGeometry(h * 0.24, h * 0.34, 5), snowCapMat);
        cap.position.set(x, y + h * 0.33, z);
        scene.add(cap);
      });

      // Moving 3D Clouds
      const cloudMat = new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        roughness: 0.92,
        metalness: 0.0,
      });
      const clouds: { mesh: THREE.Group; speed: number }[] = [];
      const cloudConfigs: [number, number, number, number, number][] = [
        [-9, 2.4, -8, 1.25, 0.75],
        [-1, -2.1, -6, 1.45, 1.05],
        [8, 2.8, -11, 1.65, 0.62],
        [14, -1.2, -9, 1.3, 0.88],
        [-14, -0.6, -12, 1.75, 0.55],
        [5, -2.8, -4.5, 1.1, 1.28],
      ];
      cloudConfigs.forEach(([x, y, z, sc, sp]) => {
        const c = buildFluffyCloud(cloudMat, sc);
        c.position.set(x, y, z);
        scene.add(c);
        clouds.push({ mesh: c, speed: sp });
      });

      // Distant Small Background Aircraft
      const miniPlaneMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        roughness: 0.4,
      });
      const bgPlane = new THREE.Group();
      const bgBody = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.14, 0.16), miniPlaneMat);
      const bgWing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 0.9), miniPlaneMat);
      bgPlane.add(bgBody, bgWing);
      bgPlane.position.set(12, 2.7, -14);
      scene.add(bgPlane);

      // Small Flock of Stylized Sky Birds
      const birdMat = new THREE.MeshBasicMaterial({ color: 0xfef3c7 });
      const birds: { group: THREE.Group; phase: number; speed: number }[] = [];
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Group();
        const lw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.08), birdMat);
        lw.position.x = -0.11;
        const rw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.08), birdMat);
        rw.position.x = 0.11;
        b.add(lw, rw);
        b.position.set(-8 + i * 3.5, 2.1 + (i % 2) * 0.65, -7 - i * 1.4);
        scene.add(b);
        birds.push({ group: b, phase: i * 1.4, speed: 1.45 + i * 0.12 });
      }

      // Subtle Wind Streak Lines
      const streakMat = new THREE.MeshBasicMaterial({
        color: 0xbae6fd,
        transparent: true,
        opacity: 0.38,
      });
      const streaks: { mesh: THREE.Mesh; speed: number }[] = [];
      for (let i = 0; i < 7; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.022, 0.022), streakMat);
        s.position.set(-8 + i * 3, -1.6 + (i % 4) * 1.15, -2 - (i % 3) * 2.2);
        scene.add(s);
        streaks.push({ mesh: s, speed: 6.5 + (i % 3) * 2.2 });
      }

      // Hero Pilot Jet positioned cleanly on the right side so left text stays ultra-legible!
      const { jetGroup, pilotHead, wingLeft, wingRight, flameLeft, flameRight } =
        buildHeroPilotJet();
      jetGroup.position.set(-6.5, -1.2, 0.4);
      jetGroup.rotation.set(0.08, -0.34, 0.12);
      jetGroup.scale.setScalar(0.92);
      scene.add(jetGroup);

      // GSAP Cinematic Entrance Choreography (fly-in + camera zoom)
      const introTl = gsap.timeline();
      introTl.to(
        jetGroup.position,
        {
          x: 2.55,
          y: 0.15,
          z: 0.6,
          duration: 1.55,
          ease: 'power3.out',
        },
        0
      );
      introTl.to(
        jetGroup.rotation,
        {
          x: 0.06,
          y: -0.44,
          z: 0.04,
          duration: 1.6,
          ease: 'power2.out',
        },
        0
      );
      introTl.fromTo(
        camera.position,
        { z: 11.4, y: 2.6 },
        { z: 8.6, y: 1.65, duration: 1.75, ease: 'power3.out' },
        0
      );

      // Mouse parallax target
      const pointer = { x: 0, y: 0 };
      const onPointerMove = (e: PointerEvent) => {
        const rect = outer.getBoundingClientRect();
        if (rect.width <= 0 || rect.height <= 0) return;
        pointer.x = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        pointer.y = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      };
      outer.addEventListener('pointermove', onPointerMove, { passive: true });

      // Pause rendering automatically when off-screen or tab hidden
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

      const onVisibilityChange = () => {
        if (!document.hidden) clock.getDelta();
      };
      document.addEventListener('visibilitychange', onVisibilityChange);

      const tick = () => {
        if (disposed) return;

        if (!isVisible || document.hidden) {
          softTimer = window.setTimeout(tick, 220);
          return;
        }

        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.getElapsedTime();

        // Smooth organic jet flight motion after intro settles
        if (!introTl.isActive()) {
          jetGroup.position.y = 0.15 + Math.sin(t * 1.65) * 0.22;
          jetGroup.rotation.z = 0.04 + Math.cos(t * 1.15) * 0.065;
          jetGroup.rotation.x = 0.06 + Math.sin(t * 0.9) * 0.04;
        }

        // Pilot head gentle look & wing aerodynamic micro-flex
        pilotHead.rotation.y = Math.sin(t * 1.3) * 0.18;
        pilotHead.rotation.z = Math.cos(t * 1.8) * 0.06;
        wingLeft.rotation.x = Math.sin(t * 3.8) * 0.025;
        wingRight.rotation.x = -Math.sin(t * 3.8) * 0.025;

        // Turbofan afterburner shimmer
        const flamePulse = 0.88 + Math.sin(t * 24) * 0.16;
        flameLeft.scale.set(flamePulse, 1, 1);
        flameRight.scale.set(flamePulse, 1, 1);

        // Clouds drift right -> left
        for (const c of clouds) {
          c.mesh.position.x -= dt * c.speed;
          if (c.mesh.position.x < -18) c.mesh.position.x = 18;
        }

        // Distant airplane glides across
        bgPlane.position.x -= dt * 1.65;
        if (bgPlane.position.x < -16) bgPlane.position.x = 16;

        // Birds flap & soar
        for (const b of birds) {
          b.group.position.x += dt * b.speed;
          if (b.group.position.x > 14) b.group.position.x = -14;
          const flap = Math.sin(t * 7.5 + b.phase) * 0.35;
          if (b.group.children[0]) b.group.children[0].rotation.z = flap;
          if (b.group.children[1]) b.group.children[1].rotation.z = -flap;
        }

        // Wind streaks rush past
        for (const s of streaks) {
          s.mesh.position.x -= dt * s.speed;
          if (s.mesh.position.x < -12) s.mesh.position.x = 13;
        }

        // Gentle mouse parallax on camera
        const targetCamX = 1.2 + pointer.x * 0.55;
        const targetCamY = 1.65 - pointer.y * 0.35;
        camera.position.x += (targetCamX - camera.position.x) * Math.min(1, dt * 3.5);
        if (!introTl.isActive()) {
          camera.position.y += (targetCamY - camera.position.y) * Math.min(1, dt * 3.5);
        }
        camera.lookAt(1.3, 0.18, 0);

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
        const h = Math.max(mount.clientHeight, 220);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
      });
      resizeObs.observe(mount);

      const onContextLost = (e: Event) => {
        e.preventDefault();
        setWebglFailed(true);
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);

      return () => {
        disposed = true;
        introTl.kill();
        if (rafId) window.cancelAnimationFrame(rafId);
        if (softTimer) window.clearTimeout(softTimer);
        intersectionObs.disconnect();
        resizeObs.disconnect();
        outer.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);

        scene.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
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
  }, [reducedMode]);

  return (
    <div
      ref={containerRef}
      className={`absolute inset-0 overflow-hidden pointer-events-auto ${className}`}
      aria-hidden="true"
    >
      {/* Rich Aviation Sky Backdrop (serves as ambient background & 2D fallback) */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_78%_22%,rgba(253,224,71,0.22)_0%,rgba(14,116,144,0.26)_32%,rgba(7,24,49,0.96)_84%)]" />
      {!reducedMode && !webglFailed && (
        <div ref={mountRef} className="absolute inset-0 w-full h-full" />
      )}
      {/* Readability gradient veil on left side so hero copy stays crisp (no backdrop-blur over WebGL) */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#071429]/95 via-[#0A1E3D]/72 to-transparent" />
    </div>
  );
}
