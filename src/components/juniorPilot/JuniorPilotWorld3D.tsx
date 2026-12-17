import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import gsap from 'gsap';
import type { JuniorPilotPlaneColor } from '../../types';
import {
  getJuniorPlaneColorHex,
  JUNIOR_WORD_BY_ID,
  type JuniorPilotTopic,
  type JuniorPilotWordItem,
} from '../../data/juniorPilotCurriculum';
import { buildExtraJuniorToyModel } from './juniorPilotModelsExtra';

export type JuniorWorldMode = 'explore' | 'quiz' | 'spell';

export interface JuniorPilotWorld3DHandle {
  triggerHeroBounce: (withConfetti?: boolean) => void;
  animateQuizResult: (wordId: string, isCorrect: boolean) => void;
}

interface JuniorPilotWorld3DProps {
  mode: JuniorWorldMode;
  topic: JuniorPilotTopic;
  activeWordId: string;
  quizChoices: JuniorPilotWordItem[];
  planeColor: JuniorPilotPlaneColor;
  onModelTap: () => void;
  onQuizPick: (wordId: string) => void;
}

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createMat(
  color: number,
  extra: THREE.MeshStandardMaterialParameters = {}
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.32,
    metalness: 0.06,
    ...extra,
  });
}

function addCuteEyes(
  parent: THREE.Object3D,
  opts: { y?: number; z?: number; spacing?: number; size?: number } = {}
) {
  const { y = 0.2, z = 0.85, spacing = 0.32, size = 0.11 } = opts;
  const eyeMat = createMat(0x1d1e2c, { roughness: 0.15 });
  const shineMat = createMat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 0.5 });
  const blushMat = createMat(0xff8fab, { roughness: 0.5 });

  [-1, 1].forEach((dir) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(size, 14, 14), eyeMat);
    eye.position.set(dir * spacing, y, z);
    parent.add(eye);

    const shine = new THREE.Mesh(new THREE.SphereGeometry(size * 0.36, 10, 10), shineMat);
    shine.position.set(dir * spacing + size * 0.3, y + size * 0.3, z + size * 0.78);
    parent.add(shine);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(size * 0.65, 10, 10), blushMat);
    blush.scale.set(1.3, 0.7, 0.5);
    blush.position.set(dir * (spacing + size * 1.15), y - size * 1.05, z - 0.04);
    parent.add(blush);
  });
}

function createCapsule(radius: number, length: number, color: number): THREE.Group {
  const g = new THREE.Group();
  const mat = createMat(color);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 16), mat);
  const top = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 16), mat);
  top.position.y = length / 2;
  const bot = new THREE.Mesh(new THREE.SphereGeometry(radius, 16, 16), mat);
  bot.position.y = -length / 2;
  g.add(cyl, top, bot);
  return g;
}

function createMiniIsland(radius: number, topColor: number): THREE.Group {
  const g = new THREE.Group();
  const topMat = createMat(topColor, { roughness: 0.55 });
  const top = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius * 0.94, 0.42, 28), topMat);
  top.name = 'islandTop';
  top.receiveShadow = true;
  g.add(top);

  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius * 0.96, 0.09, 10, 32),
    createMat(0xffffff, { roughness: 0.4 })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.19;
  g.add(rim);

  const earth = new THREE.Mesh(
    new THREE.ConeGeometry(radius * 0.93, radius * 0.75, 22),
    createMat(0xd4a373, { roughness: 0.78 })
  );
  earth.rotation.x = Math.PI;
  earth.position.y = -0.21 - radius * 0.37;
  g.add(earth);

  return g;
}

function buildOrbitingMiniPlane(colorHex: number): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = createMat(colorHex, { roughness: 0.24, metalness: 0.2 });
  const whiteMat = createMat(0xffffff, { roughness: 0.3 });
  const accentMat = createMat(0xffd166, { roughness: 0.25, metalness: 0.25 });

  const hull = createCapsule(0.18, 0.72, colorHex);
  hull.rotation.z = Math.PI / 2;
  g.add(hull);

  const wings = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 1.12), whiteMat);
  wings.position.set(0.05, 0, 0);
  g.add(wings);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.3, 0.06), accentMat);
  tail.position.set(-0.42, 0.16, 0);
  g.add(tail);

  const canopy = new THREE.Mesh(
    new THREE.SphereGeometry(0.15, 12, 10),
    createMat(0xbae6fd, { roughness: 0.1, metalness: 0.2 })
  );
  canopy.position.set(0.06, 0.15, 0);
  g.add(canopy);

  const prop = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.06), bodyMat);
  prop.position.set(0.55, 0, 0);
  prop.name = 'orbitProp';
  g.add(prop);

  return g;
}

function buildToyModel(id: string): THREE.Group {
  const extra = buildExtraJuniorToyModel(id, JUNIOR_WORD_BY_ID[id]);
  if (extra) return extra;

  const g = new THREE.Group();

  switch (id) {
    /* ---------------- 1. ANIMALS ---------------- */
    case 'cat': {
      const orange = createMat(0xff9f1c);
      const cream = createMat(0xfff3b0);
      const pink = createMat(0xff758f);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.78, 22, 22), orange);
      body.position.y = -0.35;
      body.scale.set(1, 0.9, 0.95);
      g.add(body);
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 18), cream);
      belly.position.set(0, -0.38, 0.32);
      g.add(belly);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.72, 22, 22), orange);
      head.position.y = 0.56;
      g.add(head);
      [-1, 1].forEach((dir) => {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 12), orange);
        ear.position.set(dir * 0.45, 1.18, 0);
        ear.rotation.z = -dir * 0.28;
        g.add(ear);
        const inner = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.32, 10), pink);
        inner.position.set(dir * 0.45, 1.15, 0.1);
        inner.rotation.z = -dir * 0.28;
        g.add(inner);
      });
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 12), pink);
      nose.position.set(0, 0.5, 0.7);
      g.add(nose);
      const tail = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.11, 10, 20, Math.PI * 1.15), orange);
      tail.position.set(0.6, -0.35, -0.5);
      tail.rotation.y = Math.PI / 2;
      g.add(tail);
      addCuteEyes(g, { y: 0.65, z: 0.64, spacing: 0.27, size: 0.095 });
      break;
    }

    case 'dog': {
      const tan = createMat(0xe09f3e);
      const darkBrown = createMat(0x7f4f24);
      const cream = createMat(0xfff3b0);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.8, 22, 22), tan);
      body.position.y = -0.38;
      body.scale.set(1, 0.9, 1.1);
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.72, 22, 22), tan);
      head.position.set(0, 0.55, 0.1);
      g.add(head);
      const snout = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), cream);
      snout.position.set(0, 0.42, 0.68);
      g.add(snout);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), createMat(0x2b2d42));
      nose.position.set(0, 0.5, 0.96);
      g.add(nose);
      [-1, 1].forEach((dir) => {
        const ear = createCapsule(0.2, 0.56, 0x7f4f24);
        ear.position.set(dir * 0.72, 0.52, 0.05);
        ear.rotation.z = dir * 0.22;
        g.add(ear);
      });
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.09, 10, 24), createMat(0xff4d6d));
      collar.rotation.x = Math.PI / 2;
      collar.position.set(0, 0.05, 0.06);
      g.add(collar);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.55, 10), darkBrown);
      tail.position.set(0, -0.1, -0.95);
      tail.rotation.x = -0.65;
      g.add(tail);
      addCuteEyes(g, { y: 0.66, z: 0.72, spacing: 0.27, size: 0.095 });
      break;
    }

    case 'duck': {
      const yellow = createMat(0xffd60a);
      const orange = createMat(0xff7b00);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.82, 22, 22), yellow);
      body.scale.set(1.02, 0.86, 1.18);
      body.position.y = -0.35;
      g.add(body);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.62, 22, 22), yellow);
      head.position.set(0, 0.55, 0.22);
      g.add(head);
      const bill = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 16), orange);
      bill.scale.set(1.05, 0.42, 1.2);
      bill.position.set(0, 0.45, 0.82);
      g.add(bill);
      [-1, 1].forEach((dir) => {
        const wing = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 16), yellow);
        wing.scale.set(0.35, 0.7, 1.1);
        wing.position.set(dir * 0.82, -0.25, 0);
        g.add(wing);
      });
      addCuteEyes(g, { y: 0.65, z: 0.76, spacing: 0.25, size: 0.095 });
      break;
    }

    case 'bear': {
      const brown = createMat(0x9c6644);
      const tan = createMat(0xe6ccb2);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 22, 22), brown);
      body.position.y = -0.38;
      g.add(body);
      const belly = new THREE.Mesh(new THREE.SphereGeometry(0.56, 18, 18), tan);
      belly.position.set(0, -0.38, 0.36);
      g.add(belly);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.74, 22, 22), brown);
      head.position.y = 0.56;
      g.add(head);
      const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 16), tan);
      muzzle.position.set(0, 0.44, 0.62);
      g.add(muzzle);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), createMat(0x2b2d42));
      nose.position.set(0, 0.5, 0.88);
      g.add(nose);
      [-1, 1].forEach((dir) => {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.27, 16, 16), brown);
        ear.position.set(dir * 0.56, 1.12, 0);
        g.add(ear);
        const inner = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), tan);
        inner.position.set(dir * 0.56, 1.12, 0.15);
        g.add(inner);
      });
      addCuteEyes(g, { y: 0.66, z: 0.66, spacing: 0.27, size: 0.095 });
      break;
    }

    case 'fish': {
      const orange = createMat(0xff6b35);
      const white = createMat(0xffffff);
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.85, 24, 24), orange);
      body.scale.set(1.25, 0.88, 0.68);
      g.add(body);
      const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.11, 12, 24), white);
      stripe.rotation.y = Math.PI / 2;
      stripe.scale.set(0.78, 1.05, 1);
      g.add(stripe);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.78, 4), orange);
      tail.rotation.z = -Math.PI / 2;
      tail.position.x = -1.25;
      tail.scale.set(1, 1, 0.35);
      g.add(tail);
      const topFin = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.5, 12), orange);
      topFin.position.set(-0.1, 0.82, 0);
      topFin.rotation.z = 0.35;
      g.add(topFin);
      const eyeMat = createMat(0x1d1e2c);
      const shineMat = createMat(0xffffff);
      [-1, 1].forEach((dir) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 14), eyeMat);
        eye.position.set(0.62, 0.16, dir * 0.45);
        g.add(eye);
        const shine = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 10), shineMat);
        shine.position.set(0.68, 0.2, dir * 0.53);
        g.add(shine);
      });
      break;
    }

    /* ---------------- 2. FRUITS ---------------- */
    case 'apple': {
      const red = createMat(0xff3b30, { roughness: 0.2 });
      const apple = new THREE.Mesh(new THREE.SphereGeometry(0.95, 24, 24), red);
      apple.scale.set(1.05, 0.96, 1.05);
      g.add(apple);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.45, 12), createMat(0x6f4e37));
      stem.position.y = 0.98;
      stem.rotation.z = -0.15;
      g.add(stem);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 14), createMat(0x38b000));
      leaf.scale.set(1.4, 0.35, 0.7);
      leaf.position.set(0.28, 1.05, 0);
      leaf.rotation.z = 0.35;
      g.add(leaf);
      addCuteEyes(g, { y: 0.1, z: 0.92, spacing: 0.3, size: 0.11 });
      break;
    }

    case 'banana': {
      const yellow = createMat(0xffea00, { roughness: 0.28 });
      const tipMat = createMat(0x7f4f24);
      const arc = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.34, 18, 28, Math.PI * 0.78), yellow);
      arc.rotation.z = Math.PI * 0.62;
      arc.position.set(0.25, 0.1, 0);
      g.add(arc);
      const topTip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.16, 0.25, 12), tipMat);
      topTip.position.set(-0.2, 1.12, 0);
      topTip.rotation.z = 0.5;
      g.add(topTip);
      addCuteEyes(g, { y: 0.1, z: 0.34, spacing: 0.2, size: 0.09 });
      break;
    }

    case 'orange': {
      const orangeMat = createMat(0xff8800, { roughness: 0.38 });
      const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.98, 24, 24), orangeMat);
      g.add(sphere);
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 14, 14), createMat(0x2dc653));
      leaf.scale.set(1.4, 0.32, 0.75);
      leaf.position.set(0.2, 1.0, 0);
      leaf.rotation.z = 0.25;
      g.add(leaf);
      addCuteEyes(g, { y: 0.1, z: 0.92, spacing: 0.32, size: 0.11 });
      break;
    }

    case 'grape': {
      const purple = createMat(0x9d4edd, { roughness: 0.22 });
      const coords: [number, number, number][] = [
        [-0.38, 0.48, 0], [0, 0.52, 0.12], [0.38, 0.48, 0],
        [-0.48, 0.1, 0.05], [-0.15, 0.12, 0.25], [0.18, 0.12, 0.25], [0.48, 0.1, 0.05],
        [-0.28, -0.28, 0.1], [0.05, -0.26, 0.24], [0.3, -0.28, 0.1],
        [-0.12, -0.62, 0.12], [0.15, -0.62, 0.12],
        [0, -0.92, 0.08],
      ];
      coords.forEach(([x, y, z]) => {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.31, 14, 14), purple);
        b.position.set(x, y, z);
        g.add(b);
      });
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.45, 12), createMat(0x52b788));
      stem.position.y = 0.95;
      g.add(stem);
      addCuteEyes(g, { y: 0.18, z: 0.53, spacing: 0.24, size: 0.09 });
      break;
    }

    case 'pear': {
      const green = createMat(0xaacc00, { roughness: 0.28 });
      const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.85, 22, 22), green);
      bottom.position.y = -0.28;
      g.add(bottom);
      const top = new THREE.Mesh(new THREE.SphereGeometry(0.56, 20, 20), green);
      top.position.y = 0.5;
      g.add(top);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.35, 12), createMat(0x6f4e37));
      stem.position.y = 1.12;
      g.add(stem);
      addCuteEyes(g, { y: -0.1, z: 0.78, spacing: 0.28, size: 0.1 });
      break;
    }

    /* ---------------- 3. VEHICLES ---------------- */
    case 'car': {
      const red = createMat(0xff4d6d, { roughness: 0.2 });
      const glass = createMat(0x90e0ef, { roughness: 0.1 });
      const wheelMat = createMat(0x2b2d42);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.62, 1.15), red);
      base.position.y = -0.2;
      g.add(base);
      const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.58, 0.98), glass);
      cabin.position.set(-0.1, 0.35, 0);
      g.add(cabin);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.12, 1.02), red);
      roof.position.set(-0.1, 0.66, 0);
      g.add(roof);
      [[-0.65, -0.52, 0.58], [0.65, -0.52, 0.58], [-0.65, -0.52, -0.58], [0.65, -0.52, -0.58]].forEach(([x, y, z]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 16), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(x, y, z);
        g.add(w);
      });
      [-0.35, 0.35].forEach((z) => {
        const hl = new THREE.Mesh(
          new THREE.SphereGeometry(0.13, 12, 12),
          createMat(0xfff3b0, { emissive: 0xffd166, emissiveIntensity: 0.5 })
        );
        hl.position.set(1.05, -0.15, z);
        g.add(hl);
      });
      break;
    }

    case 'bus': {
      const yellow = createMat(0xffbe0b, { roughness: 0.28 });
      const glass = createMat(0xa2d2ff, { roughness: 0.12 });
      const wheelMat = createMat(0x2b2d42);
      const body = new THREE.Mesh(new THREE.BoxGeometry(2.35, 1.15, 1.12), yellow);
      body.position.y = 0.08;
      g.add(body);
      const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.45, 0.94), glass);
      frontGlass.position.set(1.18, 0.25, 0);
      g.add(frontGlass);
      [-0.68, 0, 0.68].forEach((x) => {
        [-0.57, 0.57].forEach((z) => {
          const win = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.05), glass);
          win.position.set(x, 0.25, z);
          g.add(win);
        });
      });
      [[-0.7, -0.52, 0.58], [0.7, -0.52, 0.58], [-0.7, -0.52, -0.58], [0.7, -0.52, -0.58]].forEach(([x, y, z]) => {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.2, 16), wheelMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(x, y, z);
        g.add(w);
      });
      break;
    }

    case 'plane': {
      const blue = createMat(0x0ea5e9, { roughness: 0.22 });
      const red = createMat(0xff595e, { roughness: 0.24 });
      const fuselage = createCapsule(0.42, 1.4, 0xffffff);
      fuselage.rotation.z = Math.PI / 2;
      g.add(fuselage);
      const wings = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 2.35), blue);
      wings.position.set(0.1, 0, 0);
      g.add(wings);
      const tailFin = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.65, 4), red);
      tailFin.position.set(-0.85, 0.45, 0);
      g.add(tailFin);
      const prop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.14), red);
      prop.position.set(1.18, 0, 0);
      prop.name = 'propeller';
      g.add(prop);
      break;
    }

    case 'rocket': {
      const bodyMat = createMat(0xf8f9fa, { roughness: 0.2 });
      const red = createMat(0xff4757);
      const glass = createMat(0x48cae4);
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.55, 1.35, 22), bodyMat);
      g.add(cyl);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.7, 22), red);
      nose.position.y = 1.02;
      g.add(nose);
      const porthole = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 16), glass);
      porthole.position.set(0, 0.2, 0.4);
      g.add(porthole);
      for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI * 2) / 3;
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.55, 0.45), red);
        fin.position.set(Math.sin(angle) * 0.58, -0.5, Math.cos(angle) * 0.58);
        fin.rotation.y = angle;
        g.add(fin);
      }
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.32, 0.62, 14),
        createMat(0xffbe0b, { emissive: 0xfb5607, emissiveIntensity: 0.6 })
      );
      flame.rotation.x = Math.PI;
      flame.position.y = -0.95;
      g.add(flame);
      break;
    }

    case 'boat': {
      const hullMat = createMat(0xe63946);
      const hull = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.7, 0.55, 18), hullMat);
      hull.scale.set(1.2, 1, 0.68);
      hull.position.y = -0.45;
      g.add(hull);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.6, 12), createMat(0x8d5524));
      mast.position.y = 0.5;
      g.add(mast);
      const sailShape = new THREE.Shape();
      sailShape.moveTo(0, 0);
      sailShape.lineTo(0.95, 0.1);
      sailShape.lineTo(0, 1.25);
      sailShape.closePath();
      const sailGeo = new THREE.ExtrudeGeometry(sailShape, { depth: 0.06, bevelEnabled: false });
      const sail = new THREE.Mesh(sailGeo, createMat(0xffffff));
      sail.position.set(0.05, -0.05, -0.03);
      g.add(sail);
      break;
    }

    /* ---------------- 4. NATURE ---------------- */
    case 'sun': {
      const gold = createMat(0xffd60a, { emissive: 0xffaa00, emissiveIntensity: 0.28 });
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.82, 24, 24), gold);
      g.add(core);
      const rayMat = createMat(0xff9e00, { emissive: 0xff8800, emissiveIntensity: 0.25 });
      for (let i = 0; i < 10; i++) {
        const angle = (i * Math.PI * 2) / 10;
        const ray = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.45, 10), rayMat);
        ray.position.set(Math.cos(angle) * 1.08, Math.sin(angle) * 1.08, 0);
        ray.rotation.z = angle - Math.PI / 2;
        g.add(ray);
      }
      addCuteEyes(g, { y: 0.1, z: 0.76, spacing: 0.28, size: 0.1 });
      break;
    }

    case 'moon': {
      const yellow = createMat(0xffe66d, { emissive: 0xf4a261, emissiveIntensity: 0.18 });
      const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.34, 18, 32, Math.PI * 1.25), yellow);
      crescent.rotation.z = Math.PI * 0.4;
      g.add(crescent);
      const miniStar = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        createMat(0xffffff, { emissive: 0xfff3b0, emissiveIntensity: 0.5 })
      );
      miniStar.position.set(0.45, 0.35, 0.15);
      g.add(miniStar);
      break;
    }

    case 'star': {
      const shape = new THREE.Shape();
      const outer = 1.12;
      const inner = 0.52;
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = -Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
      const starGeo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.36,
        bevelEnabled: true,
        bevelThickness: 0.12,
        bevelSize: 0.1,
        bevelSegments: 4,
      });
      starGeo.center();
      const starMesh = new THREE.Mesh(
        starGeo,
        createMat(0xffd166, { roughness: 0.22, emissive: 0xffb703, emissiveIntensity: 0.2 })
      );
      g.add(starMesh);
      addCuteEyes(g, { y: 0.05, z: 0.28, spacing: 0.24, size: 0.095 });
      break;
    }

    case 'tree': {
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.0, 14), createMat(0x8d5524));
      trunk.position.y = -0.58;
      g.add(trunk);
      const leafMat = createMat(0x38b000);
      [[0, 0.28, 0, 0.82], [-0.45, 0.05, 0.2, 0.55], [0.45, 0.08, 0.15, 0.55], [0, 0.78, 0, 0.6]].forEach(([x, y, z, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 16), leafMat);
        puff.position.set(x, y, z);
        g.add(puff);
      });
      const red = createMat(0xff4d6d);
      [[-0.35, 0.35, 0.65], [0.38, 0.2, 0.6], [0.05, 0.75, 0.55]].forEach(([x, y, z]) => {
        const ap = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), red);
        ap.position.set(x, y, z);
        g.add(ap);
      });
      break;
    }

    case 'cloud': {
      const white = createMat(0xffffff, { roughness: 0.35 });
      [[0, 0.15, 0, 0.72], [-0.62, -0.05, 0, 0.54], [0.62, -0.05, 0, 0.54], [0.22, 0.45, 0, 0.5], [-0.25, 0.42, 0, 0.48]].forEach(([x, y, z, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 18), white);
        puff.position.set(x, y, z);
        g.add(puff);
      });
      addCuteEyes(g, { y: 0.12, z: 0.68, spacing: 0.28, size: 0.1 });
      break;
    }

    /* ---------------- 5. TOYS ---------------- */
    case 'ball': {
      const colors = [0xff595e, 0xffca3a, 0x8ac926, 0x1982c4, 0x6a4c93, 0xffffff];
      for (let i = 0; i < 6; i++) {
        const slice = new THREE.Mesh(
          new THREE.SphereGeometry(0.98, 20, 20, (i * Math.PI) / 3, Math.PI / 3),
          createMat(colors[i], { roughness: 0.2 })
        );
        g.add(slice);
      }
      const capTop = new THREE.Mesh(new THREE.SphereGeometry(0.25, 14, 14), createMat(0xffffff));
      capTop.position.y = 0.86;
      g.add(capTop);
      break;
    }

    case 'robot': {
      const teal = createMat(0x4cc9f0, { metalness: 0.25, roughness: 0.25 });
      const silver = createMat(0xe2e8f0, { metalness: 0.3, roughness: 0.3 });
      const yellow = createMat(0xffd166, { emissive: 0xffb703, emissiveIntensity: 0.5 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.0, 0.82), teal);
      body.position.y = -0.35;
      g.add(body);
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.48, 0.08), createMat(0x1d3557));
      screen.position.set(0, -0.32, 0.42);
      g.add(screen);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.76, 0.76), silver);
      head.position.y = 0.62;
      g.add(head);
      const antennaStick = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.35, 10), silver);
      antennaStick.position.y = 1.15;
      g.add(antennaStick);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.13, 12, 12),
        createMat(0xff595e, { emissive: 0xff595e, emissiveIntensity: 0.6 })
      );
      bulb.position.y = 1.34;
      g.add(bulb);
      [-0.22, 0.22].forEach((x) => {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 12), yellow);
        eye.position.set(x, 0.64, 0.39);
        g.add(eye);
      });
      [-0.75, 0.75].forEach((x) => {
        const arm = createCapsule(0.13, 0.48, 0xe2e8f0);
        arm.position.set(x, -0.25, 0);
        g.add(arm);
      });
      break;
    }

    case 'cake': {
      const sponge = createMat(0xffcad4);
      const cream = createMat(0xffffff);
      const pink = createMat(0xff5d8f);
      const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 0.62, 24), sponge);
      tier1.position.y = -0.45;
      g.add(tier1);
      const icing1 = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.16, 24), cream);
      icing1.position.y = -0.12;
      g.add(icing1);
      const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.68, 0.52, 22), pink);
      tier2.position.y = 0.2;
      g.add(tier2);
      const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.46, 12), createMat(0x4cc9f0));
      candle.position.y = 0.68;
      g.add(candle);
      const flame = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 12, 12),
        createMat(0xffd166, { emissive: 0xff9f1c, emissiveIntensity: 0.8 })
      );
      flame.scale.set(0.8, 1.4, 0.8);
      flame.position.y = 1.0;
      g.add(flame);
      break;
    }

    case 'crown': {
      const gold = createMat(0xffd166, { metalness: 0.45, roughness: 0.2 });
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.78, 0.55, 24), gold);
      band.position.y = -0.25;
      g.add(band);
      const gems = [0xff595e, 0x06d6a0, 0x4cc9f0, 0x9b5de5, 0xff595e, 0x06d6a0];
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI * 2) / 6;
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.62, 10), gold);
        spike.position.set(Math.sin(a) * 0.76, 0.3, Math.cos(a) * 0.76);
        g.add(spike);
        const pearl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), gold);
        pearl.position.set(Math.sin(a) * 0.76, 0.62, Math.cos(a) * 0.76);
        g.add(pearl);
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), createMat(gems[i]));
        gem.position.set(Math.sin(a) * 0.85, -0.22, Math.cos(a) * 0.85);
        g.add(gem);
      }
      break;
    }

    /* ---------------- 6. LITTLE PILOT (AVIATION KIDS) ---------------- */
    case 'helmet': {
      const shell = new THREE.Mesh(
        new THREE.SphereGeometry(0.92, 24, 20, 0, Math.PI * 2, 0, Math.PI * 0.72),
        createMat(0xff6b00, { roughness: 0.22, metalness: 0.2 })
      );
      shell.position.y = 0.05;
      g.add(shell);
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.93, 0.07, 10, 28, Math.PI * 0.72),
        createMat(0xffffff, { roughness: 0.3 })
      );
      stripe.rotation.y = Math.PI / 2;
      stripe.rotation.z = Math.PI * 0.14;
      stripe.position.y = 0.05;
      g.add(stripe);
      const visor = new THREE.Mesh(
        new THREE.CylinderGeometry(0.95, 0.92, 0.44, 24, 1, true, -Math.PI * 0.36, Math.PI * 0.72),
        createMat(0x38bdf8, { roughness: 0.1, metalness: 0.55, side: THREE.DoubleSide })
      );
      visor.position.y = 0.18;
      g.add(visor);
      [-1, 1].forEach((dir) => {
        const earCup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.28, 0.16, 16),
          createMat(0x1e293b, { roughness: 0.35, metalness: 0.4 })
        );
        earCup.rotation.z = Math.PI / 2;
        earCup.position.set(dir * 0.92, -0.08, 0);
        g.add(earCup);
      });
      break;
    }

    case 'wings': {
      const gold = createMat(0xffd166, { metalness: 0.55, roughness: 0.2 });
      const navy = createMat(0x1d4ed8, { metalness: 0.35, roughness: 0.25 });
      const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.32, 0.22, 16), navy);
      shield.rotation.x = Math.PI / 2;
      g.add(shield);
      const star = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        createMat(0xffffff, { emissive: 0xfde047, emissiveIntensity: 0.45 })
      );
      star.position.z = 0.16;
      g.add(star);
      [-1, 1].forEach((dir) => {
        for (let f = 0; f < 3; f++) {
          const feather = new THREE.Mesh(new THREE.BoxGeometry(0.92 - f * 0.16, 0.2, 0.14), gold);
          feather.position.set(dir * (0.78 - f * 0.08), 0.26 - f * 0.24, 0);
          feather.rotation.z = dir * (0.14 - f * 0.06);
          g.add(feather);
        }
      });
      break;
    }

    case 'balloon': {
      const colors = [0xff595e, 0xffca3a, 0x06d6a0, 0x38bdf8, 0xa855f7, 0xff9f1c];
      for (let i = 0; i < 6; i++) {
        const panel = new THREE.Mesh(
          new THREE.SphereGeometry(0.84, 18, 18, (i * Math.PI) / 3, Math.PI / 3),
          createMat(colors[i], { roughness: 0.28 })
        );
        panel.scale.set(1, 1.18, 1);
        panel.position.y = 0.36;
        g.add(panel);
      }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.06, 10, 24), createMat(0xffffff));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.36;
      g.add(ring);
      const basket = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.36, 0.44), createMat(0xb45309, { roughness: 0.75 }));
      basket.position.y = -0.82;
      g.add(basket);
      [-0.18, 0.18].forEach((x) => {
        const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.48, 8), createMat(0xd6d3d1));
        rope.position.set(x, -0.45, 0);
        g.add(rope);
      });
      break;
    }

    case 'radar': {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 0.32, 20), createMat(0x334155, { metalness: 0.45, roughness: 0.3 }));
      base.position.y = -0.78;
      g.add(base);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.72, 14), createMat(0xe2e8f0, { metalness: 0.4, roughness: 0.28 }));
      mast.position.y = -0.28;
      g.add(mast);
      const dishGroup = new THREE.Group();
      dishGroup.position.y = 0.28;
      dishGroup.rotation.x = -0.35;
      const dish = new THREE.Mesh(
        new THREE.SphereGeometry(0.82, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.42),
        createMat(0x38bdf8, { roughness: 0.22, metalness: 0.25, side: THREE.DoubleSide })
      );
      dish.rotation.x = Math.PI;
      dishGroup.add(dish);
      const beacon = new THREE.Mesh(
        new THREE.SphereGeometry(0.16, 14, 14),
        createMat(0x10b981, { emissive: 0x34d399, emissiveIntensity: 0.85 })
      );
      beacon.position.y = 0.32;
      dishGroup.add(beacon);
      g.add(dishGroup);
      break;
    }

    case 'trophy': {
      const gold = createMat(0xffd166, { metalness: 0.62, roughness: 0.18 });
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.34, 0.95), createMat(0x1e293b, { roughness: 0.45 }));
      plinth.position.y = -0.82;
      g.add(plinth);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.52, 16), gold);
      stem.position.y = -0.4;
      g.add(stem);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.34, 0.92, 24), gold);
      cup.position.y = 0.28;
      g.add(cup);
      [-1, 1].forEach((dir) => {
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.075, 10, 20, Math.PI), gold);
        handle.position.set(dir * 0.64, 0.34, 0);
        handle.rotation.z = dir * -Math.PI / 2;
        g.add(handle);
      });
      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        createMat(0xff6b00, { emissive: 0xff6b00, emissiveIntensity: 0.45 })
      );
      gem.position.set(0, 0.95, 0);
      g.add(gem);
      break;
    }

    case 'heart':
    default: {
      const s = new THREE.Shape();
      s.moveTo(0, -0.85);
      s.bezierCurveTo(0.95, -0.25, 1.25, 0.55, 0.62, 0.92);
      s.bezierCurveTo(0.25, 1.12, 0, 0.82, 0, 0.62);
      s.bezierCurveTo(0, 0.82, -0.25, 1.12, -0.62, 0.92);
      s.bezierCurveTo(-1.25, 0.55, -0.95, -0.25, 0, -0.85);
      const heartGeo = new THREE.ExtrudeGeometry(s, {
        depth: 0.42,
        bevelEnabled: true,
        bevelThickness: 0.16,
        bevelSize: 0.14,
        bevelSegments: 5,
      });
      heartGeo.center();
      const heart = new THREE.Mesh(heartGeo, createMat(0xff4d6d, { roughness: 0.18 }));
      g.add(heart);
      addCuteEyes(g, { y: 0.1, z: 0.34, spacing: 0.28, size: 0.1 });
      break;
    }
  }

  return g;
}

function disposeObject3D(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
    if (mesh.material) {
      const disposeMat = (m: THREE.Material) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.map) std.map.dispose();
        m.dispose();
      };
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach(disposeMat);
      } else {
        disposeMat(mesh.material);
      }
    }
  });
}

export const JuniorPilotWorld3D = forwardRef<JuniorPilotWorld3DHandle, JuniorPilotWorld3DProps>(
  ({ mode, topic, activeWordId, quizChoices, planeColor, onModelTap, onQuizPick }, ref) => {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);

    // Keep latest callbacks & props in refs so WebGL mounts once
    const onModelTapRef = useRef(onModelTap);
    onModelTapRef.current = onModelTap;
    const onQuizPickRef = useRef(onQuizPick);
    onQuizPickRef.current = onQuizPick;
    const modeRef = useRef<JuniorWorldMode>(mode);
    modeRef.current = mode;

    // Scene internals stored in ref for imperative updates
    const engineRef = useRef<{
      scene: THREE.Scene;
      camera: THREE.PerspectiveCamera;
      renderer: THREE.WebGLRenderer;
      mainIsland: THREE.Group;
      heroAnchor: THREE.Group;
      quizRoot: THREE.Group;
      orbitPlanePivot: THREE.Group;
      orbitPlane: THREE.Group;
      activeModel: THREE.Group | null;
      quizGroups: THREE.Group[];
      spawnStarBurst: (origin: THREE.Vector3, count?: number) => void;
      updateCameraForAspect: (w: number, h: number) => void;
      setTopicTheme: (topHex: number, islandHex: number) => void;
      showWord: (wordId: string) => void;
      showQuiz: (items: JuniorPilotWordItem[]) => void;
      setPlaneColor: (hex: number) => void;
    } | null>(null);

    useImperativeHandle(ref, () => ({
      triggerHeroBounce(withConfetti = false) {
        const eng = engineRef.current;
        if (!eng || !eng.activeModel) return;
        const m = eng.activeModel;
        gsap.killTweensOf(m.scale);
        gsap.killTweensOf(m.position);
        const tl = gsap.timeline();
        tl.to(m.scale, { x: 1.22, y: 0.78, z: 1.22, duration: 0.11, ease: 'power2.out' })
          .to(m.scale, { x: 0.88, y: 1.2, z: 0.88, duration: 0.16, ease: 'power2.out' })
          .to(m.position, { y: 0.85, duration: 0.22, ease: 'power2.out' }, '<')
          .to(m.rotation, { y: m.rotation.y + Math.PI * 2, duration: 0.62, ease: 'power2.inOut' }, '<')
          .to(m.position, { y: 0, duration: 0.42, ease: 'bounce.out' })
          .to(m.scale, { x: 1, y: 1, z: 1, duration: 0.35, ease: 'elastic.out(1, 0.4)' }, '-=0.35');
        eng.spawnStarBurst(new THREE.Vector3(0, 0.55, 0), withConfetti ? 24 : 10);
      },
      animateQuizResult(wordId: string, isCorrect: boolean) {
        const eng = engineRef.current;
        if (!eng) return;
        const target = eng.quizGroups.find((grp) => grp.userData.wordId === wordId);
        if (!target) return;
        if (isCorrect) {
          eng.spawnStarBurst(target.position.clone().add(new THREE.Vector3(0, 0.4, 0)), 26);
          const toy = target.userData.toy as THREE.Object3D | undefined;
          if (toy) {
            gsap.to(toy.rotation, {
              y: toy.rotation.y + Math.PI * 2,
              duration: 0.65,
              ease: 'back.out(1.6)',
            });
          }
          gsap.fromTo(
            target.scale,
            { x: 1.25, y: 1.25, z: 1.25 },
            { x: 1.08, y: 1.08, z: 1.08, duration: 0.5, ease: 'elastic.out(1.2, 0.4)' }
          );
        } else {
          gsap.fromTo(
            target.rotation,
            { z: -0.22 },
            { z: 0, duration: 0.5, ease: 'elastic.out(1.5, 0.25)' }
          );
        }
      },
    }));

    // Mount Three.js engine once
    useEffect(() => {
      const container = containerRef.current;
      if (!container) return;

      const softGl = detectSoftwareGl();
      const width = Math.max(container.clientWidth, 320);
      const height = Math.max(container.clientHeight, 260);

      const scene = new THREE.Scene();
      const bgColor = new THREE.Color(topic.skyTopHex);
      scene.background = bgColor;
      scene.fog = new THREE.Fog(topic.skyTopHex, 18, 42);

      const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      const renderer = new THREE.WebGLRenderer({
        antialias: !softGl,
        powerPreference: 'high-performance',
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.08;
      renderer.setPixelRatio(softGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height);
      renderer.shadowMap.enabled = !softGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.touchAction = 'none';
      renderer.domElement.style.cursor = 'grab';

      const handleContextLost = (ev: Event) => {
        ev.preventDefault();
        setContextLost(true);
      };
      const handleContextRestored = () => setContextLost(false);
      renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

      // Studio PMREM reflection map for glossy toy finish
      const pmrem = new THREE.PMREMGenerator(renderer);
      const roomEnv = new RoomEnvironment();
      const envTarget = pmrem.fromScene(roomEnv, 0.04);
      scene.environment = envTarget.texture;
      roomEnv.dispose();
      pmrem.dispose();

      // Balanced Three-Point Daylight Rig
      const hemi = new THREE.HemisphereLight(0xffffff, 0x93c5fd, 1.05);
      scene.add(hemi);

      const sunLight = new THREE.DirectionalLight(0xfffbeb, 1.65);
      sunLight.position.set(6, 10, 7);
      if (!softGl) {
        sunLight.castShadow = true;
        sunLight.shadow.mapSize.set(1024, 1024);
        sunLight.shadow.bias = -0.0005;
        sunLight.shadow.normalBias = 0.02;
      }
      scene.add(sunLight);

      const rimLight = new THREE.DirectionalLight(0x7dd3fc, 0.65);
      rimLight.position.set(-7, 4, -6);
      scene.add(rimLight);

      // Drifting Fluffy Sky Clouds
      const clouds: THREE.Group[] = [];
      const cloudMat = createMat(0xffffff, { roughness: 0.72 });
      const cloudCoords: [number, number, number, number][] = [
        [-6.2, 2.9, -6.5, 0.95],
        [5.6, 3.3, -8.2, 1.15],
        [-4.2, -1.6, -9.2, 0.8],
        [6.4, -0.9, -7.4, 0.9],
        [0.4, 3.8, -10.5, 1.25],
      ];
      cloudCoords.forEach(([x, y, z, s], idx) => {
        const cg = new THREE.Group();
        [
          [0, 0, 0, 0.72],
          [-0.6, -0.1, 0, 0.54],
          [0.62, -0.08, 0, 0.52],
          [0.18, 0.34, 0, 0.48],
        ].forEach(([px, py, pz, r]) => {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 14, 12), cloudMat);
          puff.position.set(px, py, pz);
          cg.add(puff);
        });
        cg.position.set(x, y, z);
        cg.scale.setScalar(s);
        cg.userData = { speed: 0.16 + idx * 0.04, baseY: y, phase: idx * 1.4 };
        scene.add(cg);
        clouds.push(cg);
      });

      // Main Floating Island + Toy Anchor
      const mainIsland = createMiniIsland(2.15, topic.islandColorHex);
      mainIsland.position.set(0, -1.35, 0);
      scene.add(mainIsland);

      const heroAnchor = new THREE.Group();
      heroAnchor.position.set(0, 0.15, 0);
      scene.add(heroAnchor);

      // Gentle Orbiting Junior Pilot Mini Airplane around the island
      const orbitPlanePivot = new THREE.Group();
      orbitPlanePivot.position.set(0, 1.35, 0);
      let orbitPlane = buildOrbitingMiniPlane(getJuniorPlaneColorHex(planeColor));
      orbitPlane.position.set(3.45, 0.35, 0);
      orbitPlane.rotation.y = Math.PI / 2;
      orbitPlanePivot.add(orbitPlane);
      scene.add(orbitPlanePivot);

      // Quiz Root (3 Mini-Islands)
      const quizRoot = new THREE.Group();
      scene.add(quizRoot);

      // Reusable Star Burst Particle Pool
      const starGeo = new THREE.OctahedronGeometry(0.14, 0);
      const starPalette = [0xffd166, 0xff6b6b, 0x06d6a0, 0x38bdf8, 0xc084fc, 0xff9f1c];
      const spawnStarBurst = (origin: THREE.Vector3, count = 18) => {
        const safeCount = softGl ? Math.min(count, 12) : count;
        for (let i = 0; i < safeCount; i++) {
          const col = starPalette[i % starPalette.length];
          const mat = createMat(col, { emissive: col, emissiveIntensity: 0.4 });
          const p = new THREE.Mesh(starGeo, mat);
          p.position.copy(origin);
          const angle = Math.random() * Math.PI * 2;
          const spread = 1.2 + Math.random() * 1.9;
          scene.add(p);

          gsap.to(p.position, {
            x: origin.x + Math.cos(angle) * spread,
            y: origin.y + 1.3 + Math.random() * 2.1 - 1.1,
            z: origin.z + (Math.random() - 0.5) * 2.0,
            duration: 0.8 + Math.random() * 0.3,
            ease: 'power2.out',
          });
          gsap.to(p.rotation, {
            x: Math.random() * 7,
            y: Math.random() * 7,
            duration: 0.95,
          });
          gsap.to(p.scale, {
            x: 0.01,
            y: 0.01,
            z: 0.01,
            duration: 0.85,
            delay: 0.14,
            ease: 'power2.in',
            onComplete: () => {
              scene.remove(p);
              mat.dispose();
            },
          });
        }
      };

      const updateCameraForAspect = (w: number, h: number) => {
        const aspect = w / Math.max(h, 1);
        camera.aspect = aspect;
        if (modeRef.current === 'quiz') {
          if (aspect < 0.78) {
            camera.position.set(0, 1.3, 9.6);
            camera.lookAt(0, 0.1, 0);
          } else {
            camera.position.set(0, 1.45, 8.7);
            camera.lookAt(0, 0.05, 0);
          }
        } else {
          camera.position.set(0, 1.25, aspect < 0.8 ? 7.6 : 6.4);
          camera.lookAt(0, 0.05, 0);
        }
        camera.updateProjectionMatrix();
      };

      updateCameraForAspect(width, height);

      const clearQuiz = () => {
        const eng = engineRef.current;
        if (!eng) return;
        eng.quizGroups.forEach((grp) => {
          gsap.killTweensOf(grp.position);
          gsap.killTweensOf(grp.scale);
          gsap.killTweensOf(grp.rotation);
          quizRoot.remove(grp);
          disposeObject3D(grp);
        });
        eng.quizGroups = [];
      };

      const showWord = (wordId: string) => {
        const eng = engineRef.current;
        if (!eng) return;
        clearQuiz();
        mainIsland.visible = true;
        heroAnchor.visible = true;
        orbitPlanePivot.visible = true;
        updateCameraForAspect(container.clientWidth || width, container.clientHeight || height);

        if (eng.activeModel) {
          const old = eng.activeModel;
          gsap.killTweensOf(old.scale);
          gsap.killTweensOf(old.position);
          gsap.to(old.scale, {
            x: 0.01,
            y: 0.01,
            z: 0.01,
            duration: 0.18,
            onComplete: () => {
              heroAnchor.remove(old);
              disposeObject3D(old);
            },
          });
        }

        const model = buildToyModel(wordId);
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = !softGl;
            obj.receiveShadow = !softGl;
          }
        });
        model.scale.set(0.01, 0.01, 0.01);
        model.rotation.y = -0.35;
        heroAnchor.add(model);
        eng.activeModel = model;

        gsap.to(model.scale, {
          x: 1,
          y: 1,
          z: 1,
          duration: 0.62,
          delay: 0.06,
          ease: 'elastic.out(1.1, 0.55)',
        });
        gsap.fromTo(
          model.position,
          { y: 0.85 },
          { y: 0, duration: 0.52, delay: 0.06, ease: 'bounce.out' }
        );
      };

      const showQuiz = (items: JuniorPilotWordItem[]) => {
        const eng = engineRef.current;
        if (!eng) return;
        mainIsland.visible = false;
        heroAnchor.visible = false;
        orbitPlanePivot.visible = false;
        clearQuiz();

        const cw = container.clientWidth || width;
        const ch = container.clientHeight || height;
        updateCameraForAspect(cw, ch);
        const aspect = cw / Math.max(ch, 1);

        const positions =
          aspect < 0.78
            ? [
                { x: -1.65, y: 1.05, z: 0 },
                { x: 1.65, y: 1.05, z: 0 },
                { x: 0, y: -1.1, z: 0.35 },
              ]
            : [
                { x: -2.85, y: 0.15, z: 0 },
                { x: 0, y: 0.35, z: 0.3 },
                { x: 2.85, y: 0.15, z: 0 },
              ];
        const islandColors = [0xffadad, 0xa0c4ff, 0xcaffbf];

        items.slice(0, 3).forEach((item, idx) => {
          const slot = new THREE.Group();
          const pos = positions[idx];
          slot.position.set(pos.x, pos.y, pos.z);

          const pedestal = createMiniIsland(1.12, islandColors[idx % 3]);
          pedestal.position.y = -1.05;
          slot.add(pedestal);

          const toy = buildToyModel(item.id);
          toy.scale.setScalar(0.76);
          toy.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.castShadow = !softGl;
              obj.userData.quizWordId = item.id;
            }
          });
          pedestal.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              obj.userData.quizWordId = item.id;
            }
          });
          slot.add(toy);
          slot.userData = { wordId: item.id, toy, baseY: pos.y };
          slot.scale.set(0.01, 0.01, 0.01);
          quizRoot.add(slot);
          eng.quizGroups.push(slot);

          gsap.to(slot.scale, {
            x: 1,
            y: 1,
            z: 1,
            duration: 0.58,
            delay: idx * 0.09,
            ease: 'back.out(1.7)',
          });
          gsap.to(slot.position, {
            y: pos.y + 0.14,
            duration: 1.7 + idx * 0.25,
            repeat: -1,
            yoyo: true,
            ease: 'sine.inOut',
          });
        });
      };

      const setTopicTheme = (topHex: number, islandHex: number) => {
        const targetBg = new THREE.Color(topHex);
        gsap.to(bgColor, {
          r: targetBg.r,
          g: targetBg.g,
          b: targetBg.b,
          duration: 0.55,
          onUpdate: () => {
            if (scene.fog instanceof THREE.Fog) {
              scene.fog.color.copy(bgColor);
            }
          },
        });
        const topMesh = mainIsland.getObjectByName('islandTop') as THREE.Mesh | undefined;
        if (topMesh && topMesh.material instanceof THREE.MeshStandardMaterial) {
          const targetIsland = new THREE.Color(islandHex);
          gsap.to(topMesh.material.color, {
            r: targetIsland.r,
            g: targetIsland.g,
            b: targetIsland.b,
            duration: 0.55,
          });
        }
      };

      const setPlaneColor = (hex: number) => {
        orbitPlanePivot.remove(orbitPlane);
        disposeObject3D(orbitPlane);
        orbitPlane = buildOrbitingMiniPlane(hex);
        orbitPlane.position.set(3.45, 0.35, 0);
        orbitPlane.rotation.y = Math.PI / 2;
        orbitPlanePivot.add(orbitPlane);
        if (engineRef.current) {
          engineRef.current.orbitPlane = orbitPlane;
        }
      };

      engineRef.current = {
        scene,
        camera,
        renderer,
        mainIsland,
        heroAnchor,
        quizRoot,
        orbitPlanePivot,
        orbitPlane,
        activeModel: null,
        quizGroups: [],
        spawnStarBurst,
        updateCameraForAspect,
        setTopicTheme,
        showWord,
        showQuiz,
        setPlaneColor,
      };

      // Pointer drag-to-rotate + raycasted tap interaction
      const raycaster = new THREE.Raycaster();
      const pointer = new THREE.Vector2();
      let isDragging = false;
      let dragMoved = false;
      let prevX = 0;
      let prevY = 0;
      let downX = 0;
      let downY = 0;

      const onPointerDown = (e: PointerEvent) => {
        isDragging = true;
        dragMoved = false;
        prevX = e.clientX;
        prevY = e.clientY;
        downX = e.clientX;
        downY = e.clientY;
        renderer.domElement.style.cursor = 'grabbing';
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!isDragging) return;
        const dx = e.clientX - prevX;
        const dy = e.clientY - prevY;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 8) {
          dragMoved = true;
        }
        prevX = e.clientX;
        prevY = e.clientY;
        const eng = engineRef.current;
        if (eng && modeRef.current !== 'quiz' && eng.activeModel) {
          eng.activeModel.rotation.y += dx * 0.012;
          eng.activeModel.rotation.x = Math.max(
            -0.45,
            Math.min(0.45, eng.activeModel.rotation.x + dy * 0.006)
          );
        }
      };

      const onPointerUp = (e: PointerEvent) => {
        if (!isDragging) return;
        isDragging = false;
        renderer.domElement.style.cursor = 'grab';
        const eng = engineRef.current;
        if (eng?.activeModel) {
          gsap.to(eng.activeModel.rotation, { x: 0, duration: 0.4, ease: 'power2.out' });
        }
        if (!dragMoved && eng) {
          const rect = renderer.domElement.getBoundingClientRect();
          pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
          pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
          raycaster.setFromCamera(pointer, camera);

          if (modeRef.current === 'quiz') {
            const hits = raycaster.intersectObjects(quizRoot.children, true);
            if (hits.length > 0) {
              let obj: THREE.Object3D | null = hits[0].object;
              while (obj && !obj.userData.quizWordId && !obj.userData.wordId) {
                obj = obj.parent;
              }
              const pickedId = (obj?.userData.quizWordId || obj?.userData.wordId) as
                | string
                | undefined;
              if (pickedId) onQuizPickRef.current(pickedId);
            }
          } else if (eng.activeModel) {
            const hits = raycaster.intersectObjects([eng.activeModel, mainIsland], true);
            if (hits.length > 0) onModelTapRef.current();
          }
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove);
      window.addEventListener('pointerup', onPointerUp);

      // ResizeObserver
      const ro = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const w = Math.max(Math.floor(entry.contentRect.width), 280);
          const h = Math.max(Math.floor(entry.contentRect.height), 220);
          updateCameraForAspect(w, h);
          renderer.setSize(w, h);
        }
      });
      ro.observe(container);

      // Animation loop with software WebGL afterDraw pacing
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
          const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (status === gl.UNSIGNALED) {
            pacingTimer = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            pacingTimer = window.setTimeout(cb, 80);
          }
        };
        pacingTimer = window.setTimeout(poll, 5);
      };

      const tick = () => {
        if (disposed) return;
        const dt = Math.min(clock.getDelta(), 0.05);
        const t = clock.elapsedTime;
        const eng = engineRef.current;

        if (eng) {
          if (!isDragging && eng.activeModel && modeRef.current !== 'quiz') {
            eng.activeModel.rotation.y += dt * 0.52;
            const prop = eng.activeModel.getObjectByName('propeller');
            if (prop) prop.rotation.x += dt * 18;
          }

          // Orbit miniature junior pilot plane
          orbitPlanePivot.rotation.y += dt * 0.55;
          eng.orbitPlane.position.y = 0.35 + Math.sin(t * 2.2) * 0.16;
          eng.orbitPlane.rotation.z = Math.sin(t * 1.4) * 0.12;
          const oProp = eng.orbitPlane.getObjectByName('orbitProp');
          if (oProp) oProp.rotation.x += dt * 24;

          // Gentle floating quiz toys
          if (modeRef.current === 'quiz') {
            eng.quizGroups.forEach((slot, idx) => {
              const toy = slot.userData.toy as THREE.Object3D | undefined;
              if (toy) toy.rotation.y = Math.sin(t * 1.1 + idx) * 0.48;
            });
          }
        }

        // Drifting clouds
        clouds.forEach((c) => {
          c.position.x += (c.userData.speed as number) * dt * 0.75;
          c.position.y = (c.userData.baseY as number) + Math.sin(t * 0.8 + (c.userData.phase as number)) * 0.12;
          if (c.position.x > 8.8) c.position.x = -8.8;
        });

        renderer.render(scene, camera);

        if (softGl) {
          afterDraw(tick);
        } else {
          rafId = requestAnimationFrame(tick);
        }
      };

      rafId = requestAnimationFrame(tick);

      return () => {
        disposed = true;
        cancelAnimationFrame(rafId);
        if (pacingTimer !== null) window.clearTimeout(pacingTimer);
        ro.disconnect();

        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);

        gsap.killTweensOf(bgColor);
        const topMesh = mainIsland.getObjectByName('islandTop') as THREE.Mesh | undefined;
        if (topMesh && topMesh.material instanceof THREE.MeshStandardMaterial) {
          gsap.killTweensOf(topMesh.material.color);
        }
        clearQuiz();
        if (engineRef.current?.activeModel) {
          gsap.killTweensOf(engineRef.current.activeModel.scale);
          gsap.killTweensOf(engineRef.current.activeModel.position);
          gsap.killTweensOf(engineRef.current.activeModel.rotation);
        }

        starGeo.dispose();
        envTarget.dispose();
        disposeObject3D(scene);
        renderer.dispose();
        engineRef.current = null;
      };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // React to topic color changes
    useEffect(() => {
      engineRef.current?.setTopicTheme(topic.skyTopHex, topic.islandColorHex);
    }, [topic.skyTopHex, topic.islandColorHex]);

    // React to Junior Pilot plane color changes
    useEffect(() => {
      engineRef.current?.setPlaneColor(getJuniorPlaneColorHex(planeColor));
    }, [planeColor]);

    // React to mode / active word / quiz choices
    useEffect(() => {
      const eng = engineRef.current;
      if (!eng) return;
      if (mode === 'quiz') {
        if (quizChoices.length > 0) {
          eng.showQuiz(quizChoices);
        }
      } else {
        eng.showWord(activeWordId);
      }
    }, [mode, activeWordId, quizChoices]);

    return (
      <div className="relative w-full h-full overflow-hidden rounded-2xl bg-sky-400">
        <div
          ref={containerRef}
          className="w-full h-full"
          aria-label="Không gian đảo đồ chơi 3D cho Phi Công Nhí"
        />
        {contextLost && (
          <div className="absolute inset-0 flex items-center justify-center bg-sky-600/90 text-white text-sm font-bold p-4 text-center">
            Đang khôi phục sân khấu 3D cho bé...
          </div>
        )}
      </div>
    );
  }
);

JuniorPilotWorld3D.displayName = 'JuniorPilotWorld3D';
