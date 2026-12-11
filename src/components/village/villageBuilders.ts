import * as THREE from 'three';
import type { VillageBuildingSpec } from '../../data/villageMenuCatalog';
import type { VillageTexturePack } from './villageTextures';

export interface BuiltVillageBuilding {
  spec: VillageBuildingSpec;
  group: THREE.Group;
  hitProxy: THREE.Mesh;
  chimneyWorldOffsets: THREE.Vector3[];
  windowMeshes: THREE.Mesh[];
  windmillBlades?: THREE.Group;
  fountainSpray?: THREE.Group;
  bellPivot?: THREE.Group;
  baseY: number;
}

export interface BuiltBiplane {
  group: THREE.Group;
  propeller: THREE.Group;
}

export type VillageAnimalKind = 'dog' | 'cat' | 'pig' | 'chicken';

export interface BuiltVillageAnimal {
  kind: VillageAnimalKind;
  group: THREE.Group;
  bodyPivot: THREE.Group;
  headPivot: THREE.Group;
  tailPivot?: THREE.Group;
  legs: THREE.Group[];
  wings?: THREE.Group[];
  speed: number;
  strideFreq: number;
}

function makePitchedRoof(
  width: number,
  height: number,
  depth: number,
  material: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(-width / 2, 0);
  shape.lineTo(0, height);
  shape.lineTo(width / 2, 0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.06,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  geom.computeVertexNormals();

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function addWarmWindow(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  rotY: number,
  windowMat: THREE.MeshStandardMaterial,
  frameMat: THREE.MeshStandardMaterial,
  windowMeshes: THREE.Mesh[],
  withFlowerBox = false
): void {
  const winGroup = new THREE.Group();
  winGroup.position.set(x, y, z);
  winGroup.rotation.y = rotY;

  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), windowMat);
  winGroup.add(pane);
  windowMeshes.push(pane);

  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.16, 0.1, 0.2), frameMat);
  sill.position.set(0, -h / 2 - 0.04, 0.06);
  winGroup.add(sill);

  if (withFlowerBox) {
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x7c5030, roughness: 0.85 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w + 0.1, 0.18, 0.22), boxMat);
    box.position.set(0, -h / 2 - 0.14, 0.14);
    winGroup.add(box);

    const leafMat = new THREE.MeshStandardMaterial({ color: 0x4d8b3b, roughness: 0.85 });
    const bloomMat = new THREE.MeshStandardMaterial({ color: 0xe76f51, roughness: 0.75 });
    for (let i = -1; i <= 1; i++) {
      const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), leafMat);
      bush.position.set(i * (w * 0.28), -h / 2 - 0.02, 0.15);
      winGroup.add(bush);
      const petal = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 6), bloomMat);
      petal.position.set(i * (w * 0.28), -h / 2 + 0.06, 0.19);
      winGroup.add(petal);
    }
  }

  parent.add(winGroup);
}

function addWoodenDoor(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  rotY = 0,
  doorColor = 0x6f4326
): void {
  const doorGroup = new THREE.Group();
  doorGroup.position.set(x, y, z);
  doorGroup.rotation.y = rotY;

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x4b2e19, roughness: 0.85 });
  const doorMat = new THREE.MeshStandardMaterial({ color: doorColor, roughness: 0.78 });
  const knobMat = new THREE.MeshStandardMaterial({
    color: 0xf4c44e,
    metalness: 0.85,
    roughness: 0.22,
  });

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.38, 0.14), frameMat);
  frame.position.y = 0.69;
  doorGroup.add(frame);

  const panel = new THREE.Mesh(new THREE.BoxGeometry(0.76, 1.28, 0.16), doorMat);
  panel.position.y = 0.66;
  doorGroup.add(panel);

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), knobMat);
  knob.position.set(0.24, 0.62, 0.1);
  doorGroup.add(knob);

  const step = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.14, 0.45),
    new THREE.MeshStandardMaterial({ color: 0xbcae96, roughness: 0.92 })
  );
  step.position.set(0, 0.07, 0.2);
  doorGroup.add(step);

  parent.add(doorGroup);
}

function addStoneChimney(
  parent: THREE.Group,
  x: number,
  baseY: number,
  z: number,
  height: number,
  stoneMat: THREE.Material,
  chimneyWorldOffsets: THREE.Vector3[]
): void {
  const stack = new THREE.Mesh(new THREE.BoxGeometry(0.62, height, 0.62), stoneMat);
  stack.position.set(x, baseY + height / 2, z);
  stack.castShadow = true;
  stack.receiveShadow = true;
  parent.add(stack);

  const capMat = new THREE.MeshStandardMaterial({ color: 0x705642, roughness: 0.88 });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.16, 0.78), capMat);
  cap.position.set(x, baseY + height + 0.08, z);
  cap.castShadow = true;
  parent.add(cap);

  chimneyWorldOffsets.push(new THREE.Vector3(x, baseY + height + 0.3, z));
}

function addStripedAwning(
  parent: THREE.Group,
  x: number,
  y: number,
  z: number,
  width: number,
  colorA: number,
  colorB = 0xfff8ec
): void {
  const awning = new THREE.Group();
  awning.position.set(x, y, z);
  const stripes = 7;
  const sw = width / stripes;
  const matA = new THREE.MeshStandardMaterial({ color: colorA, roughness: 0.75 });
  const matB = new THREE.MeshStandardMaterial({ color: colorB, roughness: 0.8 });

  for (let i = 0; i < stripes; i++) {
    const seg = new THREE.Mesh(
      new THREE.BoxGeometry(sw, 0.08, 0.82),
      i % 2 === 0 ? matA : matB
    );
    seg.position.set(-width / 2 + sw / 2 + i * sw, 0, 0.34);
    seg.rotation.x = 0.34;
    seg.castShadow = true;
    awning.add(seg);
  }
  parent.add(awning);
}

export function buildVillageFountain(): { group: THREE.Group; spray: THREE.Group } {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xd4c8b4, roughness: 0.86 });
  const waterMat = new THREE.MeshPhysicalMaterial({
    color: 0x62c5df,
    roughness: 0.12,
    metalness: 0.05,
    clearcoat: 0.9,
    transparent: true,
    opacity: 0.86,
  });

  const basin = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.18, 0.42, 12), stoneMat);
  basin.position.y = 0.21;
  basin.castShadow = true;
  basin.receiveShadow = true;
  group.add(basin);

  const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.1, 12), waterMat);
  pool.position.y = 0.38;
  group.add(pool);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 0.92, 10), stoneMat);
  pillar.position.y = 0.65;
  pillar.castShadow = true;
  group.add(pillar);

  const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.22, 0.22, 10), stoneMat);
  upperBowl.position.y = 1.05;
  group.add(upperBowl);

  const spray = new THREE.Group();
  spray.position.y = 1.18;
  const dropMat = new THREE.MeshStandardMaterial({
    color: 0xcffafe,
    emissive: 0x7dd3fc,
    emissiveIntensity: 0.35,
    roughness: 0.15,
  });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const drop = new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 6), dropMat);
    drop.position.set(Math.cos(a) * 0.28, 0.18 + (i % 2) * 0.14, Math.sin(a) * 0.28);
    spray.add(drop);
  }
  const topJet = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 8), dropMat);
  topJet.position.y = 0.22;
  spray.add(topJet);
  group.add(spray);

  return { group, spray };
}

export function buildVillageBuilding(
  spec: VillageBuildingSpec,
  textures: VillageTexturePack,
  isSoftwareGl: boolean
): BuiltVillageBuilding {
  const group = new THREE.Group();
  const chimneyWorldOffsets: THREE.Vector3[] = [];
  const windowMeshes: THREE.Mesh[] = [];
  let windmillBlades: THREE.Group | undefined;
  let fountainSpray: THREE.Group | undefined;
  let bellPivot: THREE.Group | undefined;

  const isSlate =
    spec.style === 'ai_cottage' ||
    spec.style === 'workshop' ||
    spec.style === 'academy_toeic' ||
    spec.style === 'academy_ielts' ||
    spec.style === 'reading_cafe' ||
    spec.style === 'post_office' ||
    spec.style === 'bookshop' ||
    spec.style === 'train_station';

  const wallMat = new THREE.MeshStandardMaterial({
    color: spec.wallColor,
    map: textures.stoneWall,
    roughness: 0.88,
    metalness: 0.02,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: spec.roofColor,
    map: isSlate ? textures.slateRoof : textures.terracottaRoof,
    roughness: 0.72,
    metalness: 0.06,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    color: 0x6f4a2d,
    map: textures.woodPlank,
    roughness: 0.82,
  });
  const stoneTrimMat = new THREE.MeshStandardMaterial({
    color: 0xc2b299,
    roughness: 0.92,
  });
  const windowMat = new THREE.MeshStandardMaterial({
    map: textures.warmWindow,
    emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 0.35,
    roughness: 0.25,
    metalness: 0.1,
  });

  // Ground contact shadow pad
  const shadowPad = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 6.2),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.62,
    })
  );
  shadowPad.rotation.x = -Math.PI / 2;
  shadowPad.position.y = 0.03;
  group.add(shadowPad);

  // Subtle raised stone plinth so buildings on gentle slopes never float at corners
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.9, 3.9), stoneTrimMat);
  plinth.position.y = -0.35;
  plinth.receiveShadow = true;
  group.add(plinth);

  switch (spec.style) {
    case 'hangar': {
      // Curved barrel-roof aviation hangar with open bay doors & pilot goggles crest
      const baseWalls = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 4.4), wallMat);
      baseWalls.position.y = 1.1;
      baseWalls.castShadow = true;
      baseWalls.receiveShadow = true;
      group.add(baseWalls);

      const archGeom = new THREE.CylinderGeometry(2.65, 2.65, 4.58, 18, 1, false, 0, Math.PI);
      archGeom.rotateZ(Math.PI / 2);
      archGeom.rotateY(Math.PI / 2);
      const archRoof = new THREE.Mesh(archGeom, roofMat);
      archRoof.position.y = 2.05;
      archRoof.scale.set(1, 0.72, 1);
      archRoof.castShadow = true;
      archRoof.receiveShadow = true;
      group.add(archRoof);

      // Dark hangar interior bay opening
      const bayMat = new THREE.MeshStandardMaterial({ color: 0x26211e, roughness: 0.95 });
      const bay = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.05, 0.25), bayMat);
      bay.position.set(0, 1.03, 2.15);
      group.add(bay);

      // Sliding barn/hangar doors pushed open
      const doorMat = new THREE.MeshStandardMaterial({ color: 0x8b6240, roughness: 0.8 });
      [-1.88, 1.88].forEach((dx) => {
        const slideDoor = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.14), doorMat);
        slideDoor.position.set(dx, 1.03, 2.24);
        group.add(slideDoor);
      });

      // Aviator goggles emblem above door
      const goggleRimMat = new THREE.MeshStandardMaterial({
        color: 0xeab308,
        metalness: 0.85,
        roughness: 0.22,
      });
      const lensMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        metalness: 0.3,
        roughness: 0.15,
      });
      [-0.36, 0.36].forEach((gx) => {
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.055, 8, 16), goggleRimMat);
        rim.position.set(gx, 2.65, 2.28);
        group.add(rim);
        const lens = new THREE.Mesh(new THREE.CircleGeometry(0.2, 12), lensMat);
        lens.position.set(gx, 2.65, 2.27);
        group.add(lens);
      });

      // Wooden supply crates outside
      const crateMat = new THREE.MeshStandardMaterial({
        color: 0xb07d48,
        map: textures.woodPlank,
        roughness: 0.85,
      });
      const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.68), crateMat);
      crate1.position.set(-2.6, 0.31, 2.45);
      crate1.rotation.y = 0.25;
      crate1.castShadow = true;
      group.add(crate1);
      const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.55), crateMat);
      crate2.position.set(2.55, 0.25, 2.35);
      crate2.rotation.y = -0.3;
      crate2.castShadow = true;
      group.add(crate2);
      break;
    }

    case 'clock_tower': {
      // Tall Clock Tower with spire, golden star, clock face & terracotta side wing
      const tower = new THREE.Mesh(new THREE.BoxGeometry(2.35, 5.2, 2.35), wallMat);
      tower.position.set(-0.65, 2.6, 0);
      tower.castShadow = true;
      tower.receiveShadow = true;
      group.add(tower);

      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.85, 2.3, 4), roofMat);
      spire.position.set(-0.65, 6.25, 0);
      spire.rotation.y = Math.PI / 4;
      spire.castShadow = true;
      group.add(spire);

      // Golden finial cross/needle
      const goldMat = new THREE.MeshStandardMaterial({
        color: 0xf5c542,
        metalness: 0.88,
        roughness: 0.18,
      });
      const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.07, 0.85, 8), goldMat);
      finial.position.set(-0.65, 7.65, 0);
      group.add(finial);

      // Clock face
      const dial = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.68, 0.12, 20),
        new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.3 })
      );
      dial.rotation.x = Math.PI / 2;
      dial.position.set(-0.65, 4.15, 1.18);
      group.add(dial);

      const clockRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.07, 8, 20), goldMat);
      clockRim.position.set(-0.65, 4.15, 1.24);
      group.add(clockRim);

      const handMat = new THREE.MeshStandardMaterial({ color: 0x2b241d, roughness: 0.4 });
      const hourHand = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.04), handMat);
      hourHand.position.set(-0.56, 4.25, 1.26);
      hourHand.rotation.z = -0.6;
      group.add(hourHand);
      const minHand = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.48, 0.04), handMat);
      minHand.position.set(-0.65, 4.32, 1.27);
      group.add(minHand);

      // Golden star crest below clock
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), goldMat);
      star.scale.set(1, 1, 0.35);
      star.position.set(-0.65, 2.7, 1.22);
      group.add(star);

      addWoodenDoor(group, -0.65, 0, 1.18, 0, 0x5c371d);

      // Side annex hall
      const annex = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.25, 2.45), wallMat);
      annex.position.set(1.45, 1.12, 0.1);
      annex.castShadow = true;
      annex.receiveShadow = true;
      group.add(annex);

      const annexRoof = makePitchedRoof(2.7, 1.35, 2.8, roofMat);
      annexRoof.position.set(1.45, 2.22, 0.1);
      group.add(annexRoof);
      addWarmWindow(group, 1.1, 1.2, 1.34, 0.56, 0.72, 0, windowMat, timberMat, windowMeshes);
      addWarmWindow(group, 1.9, 1.2, 1.34, 0.56, 0.72, 0, windowMat, timberMat, windowMeshes);
      break;
    }

    case 'gazebo_podium': {
      // Octagonal Leaderboard Pavilion with golden trophy & 1-2-3 podium inside
      const baseSteps = new THREE.Mesh(
        new THREE.CylinderGeometry(2.65, 2.88, 0.42, 8),
        stoneTrimMat
      );
      baseSteps.position.y = 0.21;
      baseSteps.receiveShadow = true;
      baseSteps.castShadow = true;
      group.add(baseSteps);

      const deck = new THREE.Mesh(
        new THREE.CylinderGeometry(2.35, 2.45, 0.18, 8),
        new THREE.MeshStandardMaterial({ color: 0xf4e8d1, roughness: 0.85 })
      );
      deck.position.y = 0.48;
      deck.receiveShadow = true;
      group.add(deck);

      // 8 slender columns + low railing
      const colMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.7 });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.35, 8), colMat);
        col.position.set(Math.cos(a) * 2.1, 1.65, Math.sin(a) * 2.1);
        col.castShadow = true;
        group.add(col);
      }

      // Octagonal pagoda/gazebo roof
      const gazeboRoof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.65, 8), roofMat);
      gazeboRoof.position.y = 3.55;
      gazeboRoof.rotation.y = Math.PI / 8;
      gazeboRoof.castShadow = true;
      group.add(gazeboRoof);

      // 1-2-3 Podium + Gleaming Golden Trophy inside
      const podiumMat = new THREE.MeshStandardMaterial({ color: 0xebd7b2, roughness: 0.65 });
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.66, 0.62), podiumMat);
      p1.position.set(0, 0.88, 0);
      group.add(p1);
      const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.44, 0.56), podiumMat);
      p2.position.set(-0.62, 0.77, 0);
      group.add(p2);
      const p3 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.34, 0.56), podiumMat);
      p3.position.set(0.62, 0.72, 0);
      group.add(p3);

      const trophyMat = new THREE.MeshStandardMaterial({
        color: 0xfbbf24,
        metalness: 0.92,
        roughness: 0.16,
        emissive: 0xb45309,
        emissiveIntensity: 0.15,
      });
      const cupStem = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.18, 0.38, 10), trophyMat);
      cupStem.position.set(0, 1.38, 0);
      group.add(cupStem);
      const cupBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.16, 0.48, 12), trophyMat);
      cupBowl.position.set(0, 1.76, 0);
      group.add(cupBowl);
      break;
    }

    case 'farm_windmill': {
      // Farmhouse barn + spinning wooden windmill tower + vegetable garden rows
      const barn = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.3, 3.0), wallMat);
      barn.position.set(0.85, 1.15, 0);
      barn.castShadow = true;
      barn.receiveShadow = true;
      group.add(barn);

      const barnRoof = makePitchedRoof(4.3, 1.65, 3.45, roofMat);
      barnRoof.position.set(0.85, 2.28, 0);
      group.add(barnRoof);

      addWoodenDoor(group, 0.85, 0, 1.52, 0, 0x7c4a26);
      addWarmWindow(group, -0.35, 1.25, 1.52, 0.58, 0.62, 0, windowMat, timberMat, windowMeshes);
      addWarmWindow(group, 2.05, 1.25, 1.52, 0.58, 0.62, 0, windowMat, timberMat, windowMeshes);

      // Tapered stone Windmill tower on left side
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 1.08, 4.1, 10), wallMat);
      tower.position.set(-1.95, 2.05, -0.35);
      tower.castShadow = true;
      tower.receiveShadow = true;
      group.add(tower);

      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.95, 10), roofMat);
      cap.position.set(-1.95, 4.48, -0.35);
      cap.castShadow = true;
      group.add(cap);

      // Rotating 4-sail windmill rotor
      const rotor = new THREE.Group();
      rotor.position.set(-1.95, 3.82, 0.35);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.32, 10), timberMat);
      hub.rotation.x = Math.PI / 2;
      rotor.add(hub);

      const sailMat = new THREE.MeshStandardMaterial({
        color: 0xf7ebd2,
        roughness: 0.85,
        side: THREE.DoubleSide,
      });
      for (let i = 0; i < 4; i++) {
        const armGroup = new THREE.Group();
        armGroup.rotation.z = (i * Math.PI) / 2;
        const spar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.0, 0.08), timberMat);
        spar.position.y = 1.05;
        armGroup.add(spar);
        const sail = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.52, 0.03), sailMat);
        sail.position.set(0.28, 1.25, 0.02);
        sail.castShadow = true;
        armGroup.add(sail);
        rotor.add(armGroup);
      }
      group.add(rotor);
      windmillBlades = rotor;

      // Garden vegetable beds + sunflowers in front right
      const soilMat = new THREE.MeshStandardMaterial({ color: 0x6f4f32, roughness: 0.96 });
      const vegMat = new THREE.MeshStandardMaterial({ color: 0x5d9c3b, roughness: 0.88 });
      const sunPetalMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.65 });
      for (let row = 0; row < 2; row++) {
        const bed = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.16, 0.65), soilMat);
        bed.position.set(1.1, 0.08, 2.35 + row * 0.92);
        bed.receiveShadow = true;
        group.add(bed);
        for (let c = -2; c <= 2; c++) {
          const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), vegMat);
          plant.position.set(1.1 + c * 0.5, 0.24, 2.35 + row * 0.92);
          group.add(plant);
          if (row === 0 && c % 2 === 0) {
            const bloom = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 8), sunPetalMat);
            bloom.rotation.x = Math.PI / 2;
            bloom.position.set(1.1 + c * 0.5, 0.55, 2.35);
            group.add(bloom);
          }
        }
      }
      break;
    }

    case 'eden_greenhouse': {
      // Elegant manor with twin glass conservatories & bubbling garden fountain
      const manor = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.0, 2.9), wallMat);
      manor.position.set(0, 1.5, -0.35);
      manor.castShadow = true;
      manor.receiveShadow = true;
      group.add(manor);

      const manorRoof = makePitchedRoof(4.3, 1.65, 3.35, roofMat);
      manorRoof.position.set(0, 2.98, -0.35);
      group.add(manorRoof);

      const glassMat = new THREE.MeshPhysicalMaterial({
        color: 0xa7f3d0,
        roughness: 0.1,
        metalness: 0.08,
        clearcoat: 1.0,
        transmission: isSoftwareGl ? 0 : 0.62,
        transparent: true,
        opacity: isSoftwareGl ? 0.52 : 0.78,
      });
      const ribMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

      // Left conservatory glass house
      const leftGlass = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 1.65), glassMat);
      leftGlass.position.set(-1.35, 0.72, 1.65);
      group.add(leftGlass);
      const leftRoof = makePitchedRoof(1.88, 0.68, 1.75, glassMat);
      leftRoof.position.set(-1.35, 1.44, 1.65);
      group.add(leftRoof);
      const leftFrame = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.08, 1.72), ribMat);
      leftFrame.position.set(-1.35, 1.45, 1.65);
      group.add(leftFrame);

      // Right domed glass conservatory
      const rightGlassBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 1.25, 12), glassMat);
      rightGlassBase.position.set(2.35, 0.62, 0.55);
      group.add(rightGlassBase);
      const rightDome = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
        glassMat
      );
      rightDome.position.set(2.35, 1.24, 0.55);
      group.add(rightDome);

      addWarmWindow(group, -1.05, 2.15, 1.12, 0.62, 0.78, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 0, 2.15, 1.12, 0.62, 0.78, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 1.05, 2.15, 1.12, 0.62, 0.78, 0, windowMat, timberMat, windowMeshes, true);

      // Courtyard fountain out front
      const { group: fountainGroup, spray } = buildVillageFountain();
      fountainGroup.scale.setScalar(0.85);
      fountainGroup.position.set(1.25, 0, 2.85);
      group.add(fountainGroup);
      fountainSpray = spray;

      // Rose bushes & stone wall
      const roseBushMat = new THREE.MeshStandardMaterial({ color: 0x4b8a42, roughness: 0.85 });
      const roseBloomMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.65 });
      [-2.3, -1.6, 2.5].forEach((rx) => {
        const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.36, 0), roseBushMat);
        bush.position.set(rx, 0.34, 2.8);
        group.add(bush);
        const rose = new THREE.Mesh(new THREE.SphereGeometry(0.11, 6, 6), roseBloomMat);
        rose.position.set(rx + 0.08, 0.55, 2.95);
        group.add(rose);
      });

      addStoneChimney(group, 1.35, 2.9, -0.75, 1.65, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'train_station': {
      // Vintage village train station with canopy, station clock, bench & iron railway track
      const stationBody = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.2, 2.3), wallMat);
      stationBody.position.set(0, 1.1, -0.45);
      stationBody.castShadow = true;
      stationBody.receiveShadow = true;
      group.add(stationBody);

      const stationRoof = makePitchedRoof(4.65, 1.45, 3.65, roofMat);
      stationRoof.position.set(0, 2.18, 0.08);
      group.add(stationRoof);

      // Canopy wooden support posts
      [-1.75, 1.75].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.2, 0.14), timberMat);
        post.position.set(px, 1.1, 1.55);
        post.castShadow = true;
        group.add(post);
      });

      // Platform deck
      const platform = new THREE.Mesh(new THREE.BoxGeometry(4.7, 0.24, 1.35), stoneTrimMat);
      platform.position.set(0, 0.12, 1.15);
      platform.receiveShadow = true;
      group.add(platform);

      // Hanging station clock
      const stClock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: 0xfffaf0, roughness: 0.3 })
      );
      stClock.rotation.x = Math.PI / 2;
      stClock.position.set(0, 1.82, 0.8);
      group.add(stClock);

      // Waiting bench
      const bench = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.32, 0.4), timberMat);
      bench.position.set(0.9, 0.38, 1.1);
      group.add(bench);

      // Iron railway rails & wooden sleepers in front of platform
      const railMat = new THREE.MeshStandardMaterial({
        color: 0x5c6670,
        metalness: 0.78,
        roughness: 0.32,
      });
      [2.2, 2.75].forEach((rz) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.08, 0.09), railMat);
        rail.position.set(0, 0.08, rz);
        group.add(rail);
      });
      for (let s = -6; s <= 6; s++) {
        const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.06, 0.95), timberMat);
        sleeper.position.set(s * 0.52, 0.04, 2.48);
        group.add(sleeper);
      }

      addWarmWindow(group, -1.0, 1.25, 0.72, 0.65, 0.75, 0, windowMat, timberMat, windowMeshes);
      addWarmWindow(group, 1.0, 1.25, 0.72, 0.65, 0.75, 0, windowMat, timberMat, windowMeshes);
      break;
    }

    case 'alpine_chalet': {
      // Swiss mountain chalet on stone terrace with balcony, stairs & mini spring fountain
      const baseTerrace = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.4, 4.2), stoneTrimMat);
      baseTerrace.position.y = 0.25;
      baseTerrace.castShadow = true;
      baseTerrace.receiveShadow = true;
      group.add(baseTerrace);

      const lowerWalls = new THREE.Mesh(new THREE.BoxGeometry(4.3, 1.85, 3.2), wallMat);
      lowerWalls.position.y = 1.65;
      lowerWalls.castShadow = true;
      lowerWalls.receiveShadow = true;
      group.add(lowerWalls);

      const upperTimber = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.25, 3.4), timberMat);
      upperTimber.position.y = 3.1;
      upperTimber.castShadow = true;
      group.add(upperTimber);

      const chaletRoof = makePitchedRoof(5.45, 1.9, 4.0, roofMat);
      chaletRoof.position.y = 3.68;
      group.add(chaletRoof);

      // Front balcony deck + railing
      const balcony = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.14, 0.85), timberMat);
      balcony.position.set(0, 2.55, 1.95);
      group.add(balcony);
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.08), timberMat);
      railBar.position.set(0, 2.82, 2.34);
      group.add(railBar);

      addWoodenDoor(group, 0, 0.95, 1.62, 0, 0x5b371e);
      addWarmWindow(group, -1.25, 1.75, 1.62, 0.62, 0.72, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 1.25, 1.75, 1.62, 0.62, 0.72, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 0, 3.2, 1.72, 0.9, 0.72, 0, windowMat, timberMat, windowMeshes);

      const { group: alpineFountain, spray } = buildVillageFountain();
      alpineFountain.scale.setScalar(0.68);
      alpineFountain.position.set(2.5, 0.6, 2.0);
      group.add(alpineFountain);
      fountainSpray = spray;

      addStoneChimney(group, 1.35, 3.85, -0.5, 1.55, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'academy_toeic':
    case 'academy_ielts': {
      // Grand European 2-story stone academy hall with twin dormer accents & bunting flags
      const hall = new THREE.Mesh(new THREE.BoxGeometry(4.6, 3.3, 3.2), wallMat);
      hall.position.y = 1.65;
      hall.castShadow = true;
      hall.receiveShadow = true;
      group.add(hall);

      const hallRoof = makePitchedRoof(5.1, 1.85, 3.65, roofMat);
      hallRoof.position.y = 3.28;
      group.add(hallRoof);

      // Front center pediment gable
      const pediment = makePitchedRoof(2.2, 1.25, 0.65, roofMat);
      pediment.position.set(0, 3.28, 1.55);
      group.add(pediment);

      addWoodenDoor(group, 0, 0, 1.62, 0, 0x4b2e19);
      [-1.4, 1.4].forEach((wx) => {
        addWarmWindow(group, wx, 1.05, 1.62, 0.64, 0.85, 0, windowMat, timberMat, windowMeshes);
        addWarmWindow(group, wx, 2.4, 1.62, 0.64, 0.82, 0, windowMat, timberMat, windowMeshes);
      });
      addWarmWindow(group, 0, 2.4, 1.62, 0.68, 0.82, 0, windowMat, timberMat, windowMeshes);

      // Festive colorful bunting pennants across facade
      const pennantColors = [0xe63946, 0xf4a261, 0x2a9d8f, 0x457b9d, 0xfbbf24];
      for (let i = 0; i < 7; i++) {
        const t = i / 6;
        const px = -1.9 + t * 3.8;
        const sag = Math.sin(t * Math.PI) * 0.28;
        const flag = new THREE.Mesh(
          new THREE.ConeGeometry(0.16, 0.34, 3),
          new THREE.MeshStandardMaterial({
            color: pennantColors[i % pennantColors.length],
            roughness: 0.7,
          })
        );
        flag.rotation.x = Math.PI;
        flag.position.set(px, 1.85 - sag, 1.72);
        group.add(flag);
      }

      addStoneChimney(
        group,
        spec.style === 'academy_toeic' ? -1.7 : 1.7,
        3.4,
        -0.6,
        1.8,
        wallMat,
        chimneyWorldOffsets
      );
      break;
    }

    case 'training_bell': {
      // Timber training hall with a real swinging bronze school bell under the front gable
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.45, 3.1), wallMat);
      body.position.y = 1.22;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = makePitchedRoof(4.8, 1.85, 3.55, roofMat);
      roof.position.y = 2.42;
      group.add(roof);

      const porchGable = makePitchedRoof(1.9, 1.2, 1.2, roofMat);
      porchGable.position.set(0, 2.35, 1.55);
      group.add(porchGable);

      // Hanging bronze bell under gable
      const bellGroup = new THREE.Group();
      bellGroup.position.set(0, 2.95, 2.02);
      const bellMat = new THREE.MeshStandardMaterial({
        color: 0xd99b26,
        metalness: 0.88,
        roughness: 0.24,
      });
      const bellBody = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.44, 12), bellMat);
      bellBody.position.y = -0.24;
      bellGroup.add(bellBody);
      group.add(bellGroup);
      bellPivot = bellGroup;

      addWoodenDoor(group, 0, 0, 1.56, 0, 0x6f4326);
      addWarmWindow(group, -1.25, 1.32, 1.56, 0.65, 0.72, 0, windowMat, timberMat, windowMeshes);
      addWarmWindow(group, 1.25, 1.32, 1.56, 0.65, 0.72, 0, windowMat, timberMat, windowMeshes);
      addStoneChimney(group, -1.4, 2.75, -0.65, 1.55, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'reading_cafe': {
      // Parisian Reading Café with red-and-white striped awning & outdoor bistro tables
      const cafe = new THREE.Mesh(new THREE.BoxGeometry(3.8, 3.05, 2.9), wallMat);
      cafe.position.y = 1.52;
      cafe.castShadow = true;
      cafe.receiveShadow = true;
      group.add(cafe);

      const roof = makePitchedRoof(4.25, 1.55, 3.35, roofMat);
      roof.position.y = 3.02;
      group.add(roof);

      addStripedAwning(group, 0, 1.65, 1.48, 3.55, 0xc84b31, 0xfff8ec);
      addWoodenDoor(group, 0, 0, 1.46, 0, 0x5c371d);
      addWarmWindow(group, -1.15, 2.35, 1.46, 0.62, 0.72, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 1.15, 2.35, 1.46, 0.62, 0.72, 0, windowMat, timberMat, windowMeshes, true);

      // Outdoor bistro tables
      const tableMat = new THREE.MeshStandardMaterial({ color: 0xf7efe0, roughness: 0.6 });
      const legMat = new THREE.MeshStandardMaterial({ color: 0x3b332b, metalness: 0.5, roughness: 0.5 });
      [-1.05, 1.05].forEach((tx) => {
        const top = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.06, 12), tableMat);
        top.position.set(tx, 0.62, 2.25);
        top.castShadow = true;
        group.add(top);
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 0.62, 8), legMat);
        leg.position.set(tx, 0.31, 2.25);
        group.add(leg);
      });

      addStoneChimney(group, 1.25, 3.1, -0.5, 1.65, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'post_office': {
      // Cozy village Post Office with iconic red British pillar postbox outside
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.45, 2.8), wallMat);
      body.position.y = 1.22;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = makePitchedRoof(3.85, 1.5, 3.25, roofMat);
      roof.position.y = 2.42;
      group.add(roof);

      addWoodenDoor(group, -0.45, 0, 1.42, 0, 0x3b6e8c);
      addWarmWindow(group, 0.85, 1.35, 1.42, 0.72, 0.78, 0, windowMat, timberMat, windowMeshes, true);

      // Iconic Red Pillar Postbox
      const redMat = new THREE.MeshStandardMaterial({ color: 0xd62828, roughness: 0.35, metalness: 0.25 });
      const postBox = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.88, 12), redMat);
      postBox.position.set(1.2, 0.44, 1.92);
      postBox.castShadow = true;
      group.add(postBox);
      const postCap = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
      postCap.position.set(1.2, 0.88, 1.92);
      group.add(postCap);

      addStoneChimney(group, -1.1, 2.6, -0.5, 1.45, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'game_shop': {
      // Colorful storybook toy & game shop with scalloped awning & pennant banner
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.7, 2.55, 2.95), wallMat);
      body.position.y = 1.28;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = makePitchedRoof(4.2, 1.7, 3.4, roofMat);
      roof.position.y = 2.52;
      group.add(roof);

      addStripedAwning(group, 0, 1.55, 1.5, 3.45, 0x38b2ac, 0xfef08a);
      addWoodenDoor(group, 0, 0, 1.48, 0, 0xd946ef);
      addWarmWindow(group, -1.15, 1.12, 1.48, 0.65, 0.75, 0, windowMat, timberMat, windowMeshes);
      addWarmWindow(group, 1.15, 1.12, 1.48, 0.65, 0.75, 0, windowMat, timberMat, windowMeshes);

      // Cheerful rooftop flagpole
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 1.25, 6), timberMat);
      pole.position.set(0, 4.45, 0.4);
      group.add(pole);
      const pennant = new THREE.Mesh(
        new THREE.BoxGeometry(0.65, 0.34, 0.04),
        new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.65 })
      );
      pennant.position.set(0.32, 4.82, 0.4);
      group.add(pennant);

      addStoneChimney(group, 1.25, 2.75, -0.55, 1.55, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'story_cottage': {
      // Whimsical mossy-roofed storybook cottage draped in lush green ivy beside the stream
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.5, 2.3, 2.85), wallMat);
      body.position.y = 1.15;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const mossRoofMat = new THREE.MeshStandardMaterial({
        color: 0x6a8c42,
        map: textures.terracottaRoof,
        roughness: 0.9,
      });
      const roof = makePitchedRoof(4.15, 1.75, 3.35, mossRoofMat);
      roof.position.y = 2.26;
      group.add(roof);

      addWoodenDoor(group, 0, 0, 1.44, 0, 0x5c3c20);
      addWarmWindow(group, -1.08, 1.22, 1.44, 0.58, 0.65, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 1.08, 1.22, 1.44, 0.58, 0.65, 0, windowMat, timberMat, windowMeshes, true);

      // Climbing ivy bushes hugging the gable
      const ivyMat = new THREE.MeshStandardMaterial({ color: 0x4d7c2c, roughness: 0.9 });
      [
        [-1.65, 1.8, 1.4],
        [-1.3, 2.25, 1.45],
        [1.55, 1.5, 1.4],
        [0.45, 2.6, 1.5],
      ].forEach(([ix, iy, iz]) => {
        const tuft = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 0), ivyMat);
        tuft.position.set(ix, iy, iz);
        group.add(tuft);
      });

      addStoneChimney(group, -1.15, 2.55, -0.5, 1.45, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'bookshop': {
      // Village Bookshop with striped awning & outdoor colorful book stalls
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.75, 2.85), wallMat);
      body.position.y = 1.38;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = makePitchedRoof(4.05, 1.55, 3.3, roofMat);
      roof.position.y = 2.72;
      group.add(roof);

      addStripedAwning(group, 0, 1.55, 1.46, 3.3, 0xb84a39, 0xfef3c7);
      addWoodenDoor(group, 0.95, 0, 1.44, 0, 0x6b3f23);
      addWarmWindow(group, -0.65, 1.02, 1.44, 1.15, 0.85, 0, windowMat, timberMat, windowMeshes);
      addWarmWindow(group, -0.8, 2.2, 1.44, 0.62, 0.65, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 0.8, 2.2, 1.44, 0.62, 0.65, 0, windowMat, timberMat, windowMeshes, true);

      // Outdoor wooden bookstall filled with colorful books
      const stall = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.56, 0.45), timberMat);
      stall.position.set(-0.65, 0.28, 1.9);
      group.add(stall);
      const bookCols = [0xd62828, 0x2a9d8f, 0xe9c46a, 0x457b9d, 0xf4a261];
      for (let b = 0; b < 5; b++) {
        const book = new THREE.Mesh(
          new THREE.BoxGeometry(0.18, 0.28, 0.24),
          new THREE.MeshStandardMaterial({ color: bookCols[b], roughness: 0.7 })
        );
        book.position.set(-1.15 + b * 0.25, 0.68, 1.9);
        group.add(book);
      }

      addStoneChimney(group, 1.2, 2.85, -0.5, 1.55, wallMat, chimneyWorldOffsets);
      break;
    }

    case 'welcome_hall': {
      // Account Welcome Hall cottage with front portico, aviator wing crest & cozy porch
      const body = new THREE.Mesh(new THREE.BoxGeometry(4.0, 2.45, 3.0), wallMat);
      body.position.y = 1.22;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = makePitchedRoof(4.5, 1.7, 3.45, roofMat);
      roof.position.y = 2.42;
      group.add(roof);

      const porticoRoof = makePitchedRoof(2.05, 1.05, 1.2, roofMat);
      porticoRoof.position.set(0, 2.15, 1.75);
      group.add(porticoRoof);

      [-0.78, 0.78].forEach((px) => {
        const col = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 2.1, 8), stoneTrimMat);
        col.position.set(px, 1.05, 2.2);
        group.add(col);
      });

      // Aviator crest badge on gable
      const crest = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.32, 0.1, 14),
        new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.2 })
      );
      crest.rotation.x = Math.PI / 2;
      crest.position.set(0, 2.65, 2.36);
      group.add(crest);

      addWoodenDoor(group, 0, 0, 1.52, 0, 0x724322);
      addWarmWindow(group, -1.32, 1.28, 1.52, 0.62, 0.72, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, 1.32, 1.28, 1.52, 0.62, 0.72, 0, windowMat, timberMat, windowMeshes, true);
      addStoneChimney(group, 1.35, 2.65, -0.55, 1.55, wallMat, chimneyWorldOffsets);
      break;
    }

    default: {
      // Bespoke European stone & half-timbered cottages (ai_cottage, clubhouse, workshop, guild_manor,
      // roadmap_lodge, ipa_shop, patterns_cottage, saved_cottage) with style-specific details
      const isTall =
        spec.style === 'clubhouse' ||
        spec.style === 'workshop' ||
        spec.style === 'ipa_shop' ||
        spec.style === 'guild_manor';
      const w = spec.style === 'clubhouse' || spec.style === 'guild_manor' ? 4.0 : 3.55;
      const h = isTall ? 2.85 : 2.35;
      const d = 2.9;

      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat);
      body.position.y = h / 2;
      body.castShadow = true;
      body.receiveShadow = true;
      group.add(body);

      const roof = makePitchedRoof(w + 0.55, 1.6, d + 0.5, roofMat);
      roof.position.y = h - 0.02;
      group.add(roof);

      // Decorative timber corner beams
      [-w / 2 + 0.08, w / 2 - 0.08].forEach((bx) => {
        const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.16), timberMat);
        beam.position.set(bx, h / 2, d / 2 - 0.04);
        group.add(beam);
      });

      addWoodenDoor(group, 0, 0, d / 2 + 0.02, 0, 0x6b3f23);
      addWarmWindow(group, -w * 0.29, 1.2, d / 2 + 0.02, 0.58, 0.68, 0, windowMat, timberMat, windowMeshes, true);
      addWarmWindow(group, w * 0.29, 1.2, d / 2 + 0.02, 0.58, 0.68, 0, windowMat, timberMat, windowMeshes, true);
      if (isTall) {
        addWarmWindow(group, -w * 0.26, 2.25, d / 2 + 0.02, 0.56, 0.6, 0, windowMat, timberMat, windowMeshes);
        addWarmWindow(group, w * 0.26, 2.25, d / 2 + 0.02, 0.56, 0.6, 0, windowMat, timberMat, windowMeshes);
      }

      if (spec.style === 'clubhouse') {
        // Outdoor wooden terrace deck with wooden railing
        const deck = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.24, 1.4), timberMat);
        deck.position.set(0, 0.12, d / 2 + 0.72);
        deck.receiveShadow = true;
        group.add(deck);
      } else if (spec.style === 'roadmap_lodge') {
        // Wooden trail map signpost board outside
        const mapBoard = new THREE.Mesh(
          new THREE.BoxGeometry(1.15, 0.78, 0.1),
          new THREE.MeshStandardMaterial({ color: 0xf7e8c8, roughness: 0.75 })
        );
        mapBoard.position.set(-2.2, 1.05, 1.85);
        mapBoard.rotation.y = 0.45;
        group.add(mapBoard);
        [-0.45, 0.45].forEach((lx) => {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.35, 6), timberMat);
          post.position.set(-2.2 + lx * 0.85, 0.68, 1.85 - lx * 0.4);
          group.add(post);
        });
      } else if (spec.style === 'guild_manor') {
        // Golden shield emblem on facade for Private Clubs
        const shield = new THREE.Mesh(
          new THREE.CylinderGeometry(0.34, 0.12, 0.12, 6),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.86, roughness: 0.2 })
        );
        shield.rotation.x = Math.PI / 2;
        shield.position.set(0, 2.25, d / 2 + 0.08);
        group.add(shield);
      } else if (spec.style === 'ipa_shop') {
        // Classic signboard banner under awning
        addStripedAwning(group, 0, 1.75, d / 2 + 0.02, 3.1, 0x5c7c8a, 0xfef3c7);
      }

      if (spec.hasChimney) {
        addStoneChimney(group, w * 0.32, h + 0.05, -0.45, 1.55, wallMat, chimneyWorldOffsets);
      }
      break;
    }
  }

  // Invisible simplified raycast hit proxy (high-performance raycasting!)
  const hitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, spec.labelHeight + 0.6, 4.6),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitProxy.position.y = (spec.labelHeight + 0.6) / 2;
  hitProxy.userData = { buildingId: spec.id, route: spec.route };
  group.add(hitProxy);

  if (spec.scale && spec.scale !== 1) {
    group.scale.setScalar(spec.scale);
  }
  group.rotation.y = spec.rotY;

  return {
    spec,
    group,
    hitProxy,
    chimneyWorldOffsets,
    windowMeshes,
    windmillBlades,
    fountainSpray,
    bellPivot,
    baseY: 0,
  };
}

export function buildVillageBiplane(
  bodyColor = 0xf4ead3,
  accentColor = 0xc84b31
): BuiltBiplane {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    color: bodyColor,
    roughness: 0.42,
    metalness: 0.15,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    roughness: 0.35,
    metalness: 0.2,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x525b66,
    metalness: 0.85,
    roughness: 0.25,
  });
  const strutMat = new THREE.MeshStandardMaterial({ color: 0x5e3c22, roughness: 0.78 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.12,
    metalness: 0.2,
    transparent: true,
    opacity: 0.78,
  });

  // Fuselage pointing along +Z
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.14, 2.55, 12), bodyMat);
  fuselage.rotation.x = Math.PI / 2;
  fuselage.castShadow = true;
  group.add(fuselage);

  // Accent stripe band
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.295, 0.25, 0.62, 12), accentMat);
  stripe.rotation.x = Math.PI / 2;
  stripe.position.z = 0.62;
  group.add(stripe);

  // Radial engine cowling
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.29, 0.34, 12), accentMat);
  nose.rotation.x = Math.PI / 2;
  nose.position.z = 1.38;
  group.add(nose);

  // Cockpit windscreen
  const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), glassMat);
  cockpit.position.set(0, 0.24, -0.05);
  group.add(cockpit);

  // Upper & lower wings
  const upperWing = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.08, 0.72), bodyMat);
  upperWing.position.set(0, 0.54, 0.38);
  upperWing.castShadow = true;
  group.add(upperWing);

  const lowerWing = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 0.64), bodyMat);
  lowerWing.position.set(0, -0.14, 0.32);
  lowerWing.castShadow = true;
  group.add(lowerWing);

  // Wingtip accent bands
  [-1.48, 1.48].forEach((wx) => {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.09, 0.73), accentMat);
    tip.position.set(wx, 0.54, 0.38);
    group.add(tip);
  });

  // Wing struts
  [-1.08, -0.45, 0.45, 1.08].forEach((sx) => {
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 6), strutMat);
    strut.position.set(sx, 0.2, 0.36);
    group.add(strut);
  });

  // Tailplane & vertical rudder
  const hTail = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.06, 0.42), accentMat);
  hTail.position.set(0, 0.08, -1.16);
  group.add(hTail);
  const vTail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.62, 0.48), accentMat);
  vTail.position.set(0, 0.36, -1.18);
  group.add(vTail);

  // Landing gear wheels
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.9 });
  [-0.45, 0.45].forEach((wx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), metalMat);
    leg.position.set(wx * 0.7, -0.34, 0.58);
    leg.rotation.z = wx > 0 ? -0.32 : 0.32;
    group.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.09, 12), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, -0.52, 0.58);
    group.add(wheel);
  });

  // Spinning propeller assembly
  const propeller = new THREE.Group();
  propeller.position.set(0, 0, 1.6);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 10), metalMat);
  spinner.rotation.x = Math.PI / 2;
  propeller.add(spinner);

  const bladeMat = new THREE.MeshStandardMaterial({ color: 0x452b18, roughness: 0.45, metalness: 0.25 });
  const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.1, 0.03), bladeMat);
  propeller.add(blade1);
  const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.95, 0.03), bladeMat);
  propeller.add(blade2);
  group.add(propeller);

  return { group, propeller };
}

export function buildVillageAnimal(
  kind: VillageAnimalKind,
  variant = 0
): BuiltVillageAnimal {
  const group = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const headPivot = new THREE.Group();
  const legs: THREE.Group[] = [];
  let tailPivot: THREE.Group | undefined;
  let wings: THREE.Group[] | undefined;

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.2 });

  if (kind === 'dog') {
    const coats = [0xd49449, 0x8d5b34, 0xefe3ce];
    const furMat = new THREE.MeshStandardMaterial({ color: coats[variant % coats.length], roughness: 0.85 });
    const earMat = new THREE.MeshStandardMaterial({ color: variant % 3 === 2 ? 0x6b4423 : 0x6e4726, roughness: 0.88 });
    const collarMat = new THREE.MeshStandardMaterial({ color: variant % 2 === 0 ? 0xe63946 : 0x2563eb, roughness: 0.5 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.34, 0.78), furMat);
    torso.position.y = 0.42;
    torso.castShadow = true;
    bodyPivot.add(torso);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 6, 10), collarMat);
    collar.position.set(0, 0.5, 0.34);
    bodyPivot.add(collar);

    headPivot.position.set(0, 0.58, 0.42);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.32), furMat);
    head.castShadow = true;
    headPivot.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.22), furMat);
    snout.position.set(0, -0.04, 0.2);
    headPivot.add(snout);
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
    nose.position.set(0, 0, 0.32);
    headPivot.add(nose);
    [-0.16, 0.16].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.2, 0.14), earMat);
      ear.position.set(ex, 0.02, -0.02);
      ear.rotation.z = ex > 0 ? -0.22 : 0.22;
      headPivot.add(ear);
    });
    bodyPivot.add(headPivot);

    // Wagging tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.52, -0.38);
    const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.34, 6), furMat);
    tail.position.set(0, 0.12, -0.1);
    tail.rotation.x = -0.65;
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    const legCoords: [number, number][] = [
      [-0.14, 0.26],
      [0.14, 0.26],
      [-0.14, -0.26],
      [0.14, -0.26],
    ];
    legCoords.forEach(([lx, lz]) => {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.3, lz);
      const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.3, 0.1), furMat);
      legMesh.position.y = -0.15;
      lp.add(legMesh);
      bodyPivot.add(lp);
      legs.push(lp);
    });

    group.add(bodyPivot);
    return { kind, group, bodyPivot, headPivot, tailPivot, legs, speed: 2.35, strideFreq: 10.5 };
  }

  if (kind === 'cat') {
    const coats = [0xe89342, 0x2c2f36, 0xf2ece1];
    const furMat = new THREE.MeshStandardMaterial({ color: coats[variant % coats.length], roughness: 0.8 });
    const innerEarMat = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, roughness: 0.7 });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.25, 0.62), furMat);
    torso.position.y = 0.32;
    torso.castShadow = true;
    bodyPivot.add(torso);

    headPivot.position.set(0, 0.44, 0.34);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), furMat);
    headPivot.add(head);
    [-0.1, 0.1].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 4), furMat);
      ear.position.set(ex, 0.14, 0);
      headPivot.add(ear);
      const inner = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 4), innerEarMat);
      inner.position.set(ex, 0.13, 0.03);
      headPivot.add(inner);
    });
    bodyPivot.add(headPivot);

    // Tall swishing cat tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.4, -0.3);
    const tail1 = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.035, 0.42, 6), furMat);
    tail1.position.set(0, 0.18, -0.06);
    tail1.rotation.x = -0.25;
    tailPivot.add(tail1);
    bodyPivot.add(tailPivot);

    const legCoords: [number, number][] = [
      [-0.1, 0.2],
      [0.1, 0.2],
      [-0.1, -0.2],
      [0.1, -0.2],
    ];
    legCoords.forEach(([lx, lz]) => {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.24, lz);
      const legMesh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.24, 0.07), furMat);
      legMesh.position.y = -0.12;
      lp.add(legMesh);
      bodyPivot.add(lp);
      legs.push(lp);
    });

    group.add(bodyPivot);
    return { kind, group, bodyPivot, headPivot, tailPivot, legs, speed: 1.95, strideFreq: 9.5 };
  }

  if (kind === 'pig') {
    const skinColors = [0xf7b2b7, 0xf2a1a8, 0xfac8c3];
    const skinMat = new THREE.MeshStandardMaterial({ color: skinColors[variant % skinColors.length], roughness: 0.72 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xe88d96, roughness: 0.65 });
    const hoofMat = new THREE.MeshStandardMaterial({ color: 0x4b3832, roughness: 0.85 });

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 10), skinMat);
    torso.scale.set(0.95, 0.86, 1.32);
    torso.position.y = 0.4;
    torso.castShadow = true;
    bodyPivot.add(torso);

    headPivot.position.set(0, 0.44, 0.44);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), skinMat);
    headPivot.add(head);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.14, 10), snoutMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, -0.03, 0.21);
    headPivot.add(snout);
    [-0.14, 0.14].forEach((ex) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.08), skinMat);
      ear.position.set(ex, 0.14, 0.02);
      ear.rotation.z = ex > 0 ? -0.4 : 0.4;
      headPivot.add(ear);
    });
    bodyPivot.add(headPivot);

    // Curly little tail
    tailPivot = new THREE.Group();
    tailPivot.position.set(0, 0.44, -0.45);
    const tail = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.02, 6, 8), snoutMat);
    tailPivot.add(tail);
    bodyPivot.add(tailPivot);

    const legCoords: [number, number][] = [
      [-0.16, 0.22],
      [0.16, 0.22],
      [-0.16, -0.22],
      [0.16, -0.22],
    ];
    legCoords.forEach(([lx, lz]) => {
      const lp = new THREE.Group();
      lp.position.set(lx, 0.22, lz);
      const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.22, 6), skinMat);
      legMesh.position.y = -0.11;
      lp.add(legMesh);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), hoofMat);
      hoof.position.y = -0.2;
      lp.add(hoof);
      bodyPivot.add(lp);
      legs.push(lp);
    });

    group.add(bodyPivot);
    return { kind, group, bodyPivot, headPivot, tailPivot, legs, speed: 1.55, strideFreq: 8.8 };
  }

  // Chicken / Rooster
  const isRooster = variant % 3 === 0;
  const featherColors = [0xfefce8, 0xd4a373, 0xffffff];
  const featherMat = new THREE.MeshStandardMaterial({
    color: featherColors[variant % featherColors.length],
    roughness: 0.85,
  });
  const combMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), featherMat);
  body.scale.set(0.85, 0.9, 1.25);
  body.position.y = 0.3;
  body.castShadow = true;
  bodyPivot.add(body);

  // Tail feathers
  const tailFan = new THREE.Mesh(
    new THREE.BoxGeometry(0.12, 0.24, 0.16),
    isRooster ? new THREE.MeshStandardMaterial({ color: 0x2d4f38, roughness: 0.7 }) : featherMat
  );
  tailFan.position.set(0, 0.4, -0.24);
  tailFan.rotation.x = -0.5;
  bodyPivot.add(tailFan);

  headPivot.position.set(0, 0.48, 0.18);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), featherMat);
  headPivot.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.12, 6), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, -0.01, 0.13);
  headPivot.add(beak);
  const comb = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, isRooster ? 0.12 : 0.07, 0.12),
    combMat
  );
  comb.position.set(0, 0.11, 0.01);
  headPivot.add(comb);
  bodyPivot.add(headPivot);

  wings = [];
  [-0.18, 0.18].forEach((wx) => {
    const wp = new THREE.Group();
    wp.position.set(wx, 0.32, 0);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.26), featherMat);
    wing.position.y = -0.04;
    wp.add(wing);
    bodyPivot.add(wp);
    wings!.push(wp);
  });

  [-0.07, 0.07].forEach((lx) => {
    const lp = new THREE.Group();
    lp.position.set(lx, 0.18, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.18, 5), beakMat);
    leg.position.y = -0.09;
    lp.add(leg);
    bodyPivot.add(lp);
    legs.push(lp);
  });

  group.add(bodyPivot);
  return { kind, group, bodyPivot, headPivot, legs, wings, speed: 1.45, strideFreq: 13.0 };
}

export function buildArchedStoneBridge(
  textures: VillageTexturePack,
  span = 6.2,
  width = 2.8
): THREE.Group {
  const group = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0xd6c6a9,
    map: textures.stoneWall,
    roughness: 0.9,
  });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xbda989, roughness: 0.88 });

  const segments = 9;
  for (let i = 0; i < segments; i++) {
    const t = i / (segments - 1); // 0..1
    const x = (t - 0.5) * span;
    const archY = Math.sin(t * Math.PI) * 1.15;
    const slope = Math.cos(t * Math.PI) * 0.42;

    const deck = new THREE.Mesh(new THREE.BoxGeometry(span / segments + 0.18, 0.32, width), stoneMat);
    deck.position.set(x, archY, 0);
    deck.rotation.z = slope;
    deck.castShadow = true;
    deck.receiveShadow = true;
    group.add(deck);

    // Side stone parapets
    [-width / 2 + 0.12, width / 2 - 0.12].forEach((pz) => {
      const parapet = new THREE.Mesh(new THREE.BoxGeometry(span / segments + 0.12, 0.62, 0.24), capMat);
      parapet.position.set(x, archY + 0.42, pz);
      parapet.rotation.z = slope;
      parapet.castShadow = true;
      group.add(parapet);
    });
  }

  return group;
}

export function buildVillageLampPost(): THREE.Group {
  const group = new THREE.Group();
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x2f373f,
    metalness: 0.72,
    roughness: 0.38,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: 0xffefba,
    emissive: 0xffb703,
    emissiveIntensity: 0.95,
    roughness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.18, 0.45, 8), ironMat);
  base.position.y = 0.22;
  group.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 2.2, 8), ironMat);
  pole.position.y = 1.45;
  pole.castShadow = true;
  group.add(pole);
  const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.36, 6), glowMat);
  lantern.position.y = 2.68;
  group.add(lantern);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.22, 6), ironMat);
  hat.position.y = 2.95;
  group.add(hat);

  return group;
}
