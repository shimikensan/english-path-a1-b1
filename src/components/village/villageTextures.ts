import * as THREE from 'three';

export interface VillageTexturePack {
  stoneWall: THREE.CanvasTexture;
  terracottaRoof: THREE.CanvasTexture;
  slateRoof: THREE.CanvasTexture;
  woodPlank: THREE.CanvasTexture;
  cobblestone: THREE.CanvasTexture;
  meadowGrass: THREE.CanvasTexture;
  waterRipple: THREE.CanvasTexture;
  warmWindow: THREE.CanvasTexture;
  smokePuff: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeColorTex(
  canvas: HTMLCanvasElement,
  maxAniso: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

export function createVillageTextures(renderer: THREE.WebGLRenderer): VillageTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Warm European Storybook Stone Wall
  const [stoneCanvas, sCtx] = makeCanvas(256, 256);
  sCtx.fillStyle = '#ddd0b3';
  sCtx.fillRect(0, 0, 256, 256);
  const stonePalette = ['#e7dac0', '#d6c4a0', '#cbb68f', '#ece0c7', '#c5af89'];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let row = 0; row < 12; row++) {
    const y = row * 21.33;
    const offset = (row % 2) * 18;
    for (let col = -1; col < 8; col++) {
      const w = 28 + rand() * 14;
      const x = col * 36 + offset;
      sCtx.fillStyle = stonePalette[Math.floor(rand() * stonePalette.length)];
      sCtx.beginPath();
      sCtx.roundRect(x + 2, y + 2, w - 3, 17, 4);
      sCtx.fill();
      sCtx.strokeStyle = 'rgba(112, 92, 66, 0.28)';
      sCtx.lineWidth = 1.2;
      sCtx.stroke();
    }
  }
  const stoneWall = finalizeColorTex(stoneCanvas, maxAniso, 2, 2);

  // 2. Terracotta Clay Shingle Roof
  const [terraCanvas, tCtx] = makeCanvas(256, 256);
  tCtx.fillStyle = '#b45c3c';
  tCtx.fillRect(0, 0, 256, 256);
  const terraPalette = ['#c56a47', '#ab5436', '#d07a52', '#9d4a2e', '#be6341'];
  for (let row = 0; row < 14; row++) {
    const y = row * 18.3;
    const offset = (row % 2) * 12;
    for (let col = -1; col < 12; col++) {
      const x = col * 24 + offset;
      tCtx.fillStyle = terraPalette[Math.floor(rand() * terraPalette.length)];
      tCtx.beginPath();
      tCtx.roundRect(x + 1, y + 1, 22, 17, [2, 2, 7, 7]);
      tCtx.fill();
      tCtx.strokeStyle = 'rgba(62, 24, 14, 0.32)';
      tCtx.lineWidth = 1;
      tCtx.stroke();
    }
  }
  const terracottaRoof = finalizeColorTex(terraCanvas, maxAniso, 2, 2);

  // 3. Slate-Blue Shingle Roof
  const [slateCanvas, slCtx] = makeCanvas(256, 256);
  slCtx.fillStyle = '#536472';
  slCtx.fillRect(0, 0, 256, 256);
  const slatePalette = ['#617382', '#4c5c69', '#6e8190', '#455460', '#5a6c7a'];
  for (let row = 0; row < 14; row++) {
    const y = row * 18.3;
    const offset = (row % 2) * 12;
    for (let col = -1; col < 12; col++) {
      const x = col * 24 + offset;
      slCtx.fillStyle = slatePalette[Math.floor(rand() * slatePalette.length)];
      slCtx.beginPath();
      slCtx.roundRect(x + 1, y + 1, 22, 16, 3);
      slCtx.fill();
      slCtx.strokeStyle = 'rgba(26, 34, 42, 0.35)';
      slCtx.lineWidth = 1;
      slCtx.stroke();
    }
  }
  const slateRoof = finalizeColorTex(slateCanvas, maxAniso, 2, 2);

  // 4. Warm Timber Wood Plank
  const [woodCanvas, wCtx] = makeCanvas(256, 256);
  wCtx.fillStyle = '#9c6f46';
  wCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 8; i++) {
    const y = i * 32;
    wCtx.fillStyle = i % 2 === 0 ? '#a8794d' : '#946740';
    wCtx.fillRect(0, y, 256, 31);
    wCtx.fillStyle = 'rgba(65, 38, 18, 0.32)';
    wCtx.fillRect(0, y + 30, 256, 2);
    for (let g = 0; g < 6; g++) {
      wCtx.strokeStyle = 'rgba(72, 44, 22, 0.14)';
      wCtx.beginPath();
      wCtx.moveTo(0, y + 5 + g * 4);
      wCtx.bezierCurveTo(85, y + 3 + g * 4, 170, y + 8 + g * 4, 256, y + 5 + g * 4);
      wCtx.stroke();
    }
  }
  const woodPlank = finalizeColorTex(woodCanvas, maxAniso, 2, 2);

  // 5. Storybook Cobblestone Path
  const [cobbleCanvas, cCtx] = makeCanvas(256, 256);
  cCtx.fillStyle = '#c8b48e';
  cCtx.fillRect(0, 0, 256, 256);
  const cobbleColors = ['#e0d1b0', '#d4c09a', '#cbb58c', '#e6d8ba', '#bfa87f'];
  for (let row = 0; row < 10; row++) {
    const y = row * 25.6;
    const offset = (row % 2) * 14;
    for (let col = -1; col < 10; col++) {
      const x = col * 28 + offset;
      cCtx.fillStyle = cobbleColors[Math.floor(rand() * cobbleColors.length)];
      cCtx.beginPath();
      cCtx.roundRect(x + 2, y + 2, 23, 20, 6);
      cCtx.fill();
      cCtx.strokeStyle = 'rgba(120, 98, 68, 0.3)';
      cCtx.lineWidth = 1.4;
      cCtx.stroke();
    }
  }
  const cobblestone = finalizeColorTex(cobbleCanvas, maxAniso, 6, 6);

  // 6. Sunlit Pastoral Meadow Grass
  const [grassCanvas, gCtx] = makeCanvas(512, 512);
  gCtx.fillStyle = '#8eb365';
  gCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 6 + rand() * 24;
    gCtx.fillStyle =
      rand() > 0.5 ? 'rgba(164, 198, 102, 0.22)' : 'rgba(98, 138, 62, 0.18)';
    gCtx.beginPath();
    gCtx.arc(x, y, r, 0, Math.PI * 2);
    gCtx.fill();
  }
  // Tiny subtle wildflower speckles
  const flowerDots = ['#fef08a', '#ffffff', '#fbcfe8', '#fde68a'];
  for (let i = 0; i < 140; i++) {
    gCtx.fillStyle = flowerDots[Math.floor(rand() * flowerDots.length)];
    gCtx.beginPath();
    gCtx.arc(rand() * 512, rand() * 512, 1.3 + rand() * 1.4, 0, Math.PI * 2);
    gCtx.fill();
  }
  const meadowGrass = finalizeColorTex(grassCanvas, maxAniso, 14, 14);

  // 7. Flowing Storybook Stream Water Ripple Texture
  const [waterCanvas, waCtx] = makeCanvas(256, 256);
  const wGrad = waCtx.createLinearGradient(0, 0, 256, 0);
  wGrad.addColorStop(0, '#58a8c4');
  wGrad.addColorStop(0.25, '#72bfd6');
  wGrad.addColorStop(0.5, '#86d1e3');
  wGrad.addColorStop(0.75, '#72bfd6');
  wGrad.addColorStop(1, '#58a8c4');
  waCtx.fillStyle = wGrad;
  waCtx.fillRect(0, 0, 256, 256);

  // Flowing white/aqua current streaks along V (vertical axis)
  for (let i = 0; i < 42; i++) {
    const x = 18 + rand() * 220;
    const y = rand() * 256;
    const len = 28 + rand() * 54;
    waCtx.strokeStyle =
      rand() > 0.35 ? 'rgba(255, 255, 255, 0.52)' : 'rgba(205, 244, 255, 0.44)';
    waCtx.lineWidth = 1.6 + rand() * 2.4;
    waCtx.lineCap = 'round';
    waCtx.beginPath();
    waCtx.moveTo(x, y);
    waCtx.quadraticCurveTo(x + (rand() - 0.5) * 14, y + len * 0.5, x, y + len);
    waCtx.stroke();
    // Wrap vertically so seamless scrolling along V never shows a seam
    if (y + len > 256) {
      waCtx.beginPath();
      waCtx.moveTo(x, y - 256);
      waCtx.quadraticCurveTo(x + (rand() - 0.5) * 14, y - 256 + len * 0.5, x, y - 256 + len);
      waCtx.stroke();
    }
  }
  // Soft foam edges along left and right banks
  waCtx.fillStyle = 'rgba(240, 252, 255, 0.42)';
  waCtx.fillRect(0, 0, 12, 256);
  waCtx.fillRect(244, 0, 12, 256);
  const waterRipple = finalizeColorTex(waterCanvas, maxAniso, 1, 10);

  // 8. Warm Glowing Cottage Window
  const [winCanvas, winCtx] = makeCanvas(128, 128);
  const winGrad = winCtx.createLinearGradient(0, 0, 0, 128);
  winGrad.addColorStop(0, '#fff4c2');
  winGrad.addColorStop(0.6, '#ffcf6b');
  winGrad.addColorStop(1, '#f3a43b');
  winCtx.fillStyle = winGrad;
  winCtx.fillRect(0, 0, 128, 128);
  // Wooden window frame + muntins
  winCtx.strokeStyle = '#5c3c24';
  winCtx.lineWidth = 12;
  winCtx.strokeRect(6, 6, 116, 116);
  winCtx.lineWidth = 7;
  winCtx.beginPath();
  winCtx.moveTo(64, 6);
  winCtx.lineTo(64, 122);
  winCtx.moveTo(6, 64);
  winCtx.lineTo(122, 64);
  winCtx.stroke();
  const warmWindow = finalizeColorTex(winCanvas, maxAniso, 1, 1);

  // 9. Soft Billowy Chimney Smoke Puff
  const [smokeCanvas, smCtx] = makeCanvas(128, 128);
  const smGrad = smCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  smGrad.addColorStop(0, 'rgba(255, 252, 245, 0.92)');
  smGrad.addColorStop(0.55, 'rgba(244, 240, 232, 0.56)');
  smGrad.addColorStop(1, 'rgba(244, 240, 232, 0.0)');
  smCtx.fillStyle = smGrad;
  smCtx.fillRect(0, 0, 128, 128);
  const smokePuff = new THREE.CanvasTexture(smokeCanvas);
  smokePuff.colorSpace = THREE.SRGBColorSpace;
  smokePuff.needsUpdate = true;

  // 10. Soft Radial Contact Shadow
  const [shadowCanvas, shCtx] = makeCanvas(128, 128);
  const shGrad = shCtx.createRadialGradient(64, 64, 10, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(32, 42, 24, 0.44)');
  shGrad.addColorStop(0.65, 'rgba(32, 42, 24, 0.18)');
  shGrad.addColorStop(1, 'rgba(32, 42, 24, 0.0)');
  shCtx.fillStyle = shGrad;
  shCtx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.needsUpdate = true;

  return {
    stoneWall,
    terracottaRoof,
    slateRoof,
    woodPlank,
    cobblestone,
    meadowGrass,
    waterRipple,
    warmWindow,
    smokePuff,
    contactShadow,
    dispose: () => {
      stoneWall.dispose();
      terracottaRoof.dispose();
      slateRoof.dispose();
      woodPlank.dispose();
      cobblestone.dispose();
      meadowGrass.dispose();
      waterRipple.dispose();
      warmWindow.dispose();
      smokePuff.dispose();
      contactShadow.dispose();
    },
  };
}
