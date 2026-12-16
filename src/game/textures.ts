import * as THREE from 'three';

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor: boolean,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export interface RoadTextureSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates a high-resolution wet-look asphalt road tile with center double-yellow lines,
 * dashed white lane markings, edge lines, and realistic glossy puddle variation in roughnessMap.
 */
export function createAsphaltTextures(anisotropy: number): RoadTextureSet {
  const size = 1024;
  const [albedoCanvas, actx] = createCanvas(size, size);
  const [roughCanvas, rctx] = createCanvas(size, size);

  // Base dark asphalt
  actx.fillStyle = '#1b1f27';
  actx.fillRect(0, 0, size, size);

  // Base medium-high roughness (dry tarmac ~ 0.80 = 204)
  rctx.fillStyle = 'rgb(206, 206, 206)';
  rctx.fillRect(0, 0, size, size);

  // Asphalt aggregate speckle
  for (let i = 0; i < 18000; i++) {
    const x = Math.random() * size;
    const y = Math.random() * size;
    const v = 22 + Math.floor(Math.random() * 26);
    actx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    actx.fillRect(x, y, 2, 2);

    const rv = 175 + Math.floor(Math.random() * 60);
    rctx.fillStyle = `rgb(${rv}, ${rv}, ${rv})`;
    rctx.fillRect(x, y, 2, 2);
  }

  // Subtle tire wear tracks in the 4 lanes
  const laneCenters = [size * 0.16, size * 0.36, size * 0.64, size * 0.84];
  for (const lx of laneCenters) {
    const grad = actx.createLinearGradient(lx - 42, 0, lx + 42, 0);
    grad.addColorStop(0, 'rgba(10,12,16,0)');
    grad.addColorStop(0.3, 'rgba(10,12,16,0.22)');
    grad.addColorStop(0.7, 'rgba(10,12,16,0.22)');
    grad.addColorStop(1, 'rgba(10,12,16,0)');
    actx.fillStyle = grad;
    actx.fillRect(lx - 42, 0, 84, size);

    // Slightly smoother tire tracks for subtle specular sheen
    const rgrad = rctx.createLinearGradient(lx - 42, 0, lx + 42, 0);
    rgrad.addColorStop(0, 'rgba(120,120,120,0)');
    rgrad.addColorStop(0.5, 'rgba(95,95,95,0.45)');
    rgrad.addColorStop(1, 'rgba(120,120,120,0)');
    rctx.fillStyle = rgrad;
    rctx.fillRect(lx - 42, 0, 84, size);
  }

  // Glossy wet asphalt puddles (signature GTA sunset/neon reflection look)
  for (let p = 0; p < 14; p++) {
    const px = 80 + Math.random() * (size - 160);
    const py = Math.random() * size;
    const rx = 50 + Math.random() * 110;
    const ry = 70 + Math.random() * 150;

    // Darken wet spots in albedo
    const pGrad = actx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    pGrad.addColorStop(0, 'rgba(7, 9, 14, 0.55)');
    pGrad.addColorStop(0.65, 'rgba(9, 11, 16, 0.3)');
    pGrad.addColorStop(1, 'rgba(9, 11, 16, 0)');
    actx.fillStyle = pGrad;
    actx.beginPath();
    actx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    actx.fill();

    // Very low roughness (mirror-like ~ 0.12 = 30) in puddles
    const rGrad = rctx.createRadialGradient(px, py, 4, px, py, Math.max(rx, ry));
    rGrad.addColorStop(0, 'rgba(26, 26, 26, 0.92)');
    rGrad.addColorStop(0.7, 'rgba(55, 55, 55, 0.65)');
    rGrad.addColorStop(1, 'rgba(160, 160, 160, 0)');
    rctx.fillStyle = rGrad;
    rctx.beginPath();
    rctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
    rctx.fill();
  }

  // Crisp double yellow center lines
  actx.fillStyle = '#eab308';
  actx.fillRect(size / 2 - 14, 0, 9, size);
  actx.fillRect(size / 2 + 5, 0, 9, size);

  // Dashed white lane dividers
  actx.fillStyle = 'rgba(241, 245, 249, 0.88)';
  const dashCount = 8;
  const step = size / dashCount;
  for (let i = 0; i < dashCount; i++) {
    const y = i * step + 18;
    actx.fillRect(size * 0.26 - 4, y, 8, step * 0.52);
    actx.fillRect(size * 0.74 - 4, y, 8, step * 0.52);
  }

  // White edge shoulder lines
  actx.fillStyle = 'rgba(226, 232, 240, 0.75)';
  actx.fillRect(16, 0, 8, size);
  actx.fillRect(size - 24, 0, 8, size);

  return {
    map: finalizeTexture(albedoCanvas, anisotropy, true, 1, 1),
    roughnessMap: finalizeTexture(roughCanvas, anisotropy, false, 1, 1),
  };
}

/**
 * Generates an intersection asphalt tile with crisp crosswalk stripes on all 4 edges.
 */
export function createIntersectionTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  ctx.fillStyle = '#1c2029';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 6000; i++) {
    const v = 22 + Math.floor(Math.random() * 24);
    ctx.fillStyle = `rgb(${v}, ${v + 2}, ${v + 5})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  // Crosswalk zebra stripes on all 4 sides
  ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
  const stripeW = 16;
  const stripeLen = 44;
  for (let x = 44; x < size - 44; x += 34) {
    ctx.fillRect(x, 12, stripeW, stripeLen);
    ctx.fillRect(x, size - 12 - stripeLen, stripeW, stripeLen);
  }
  for (let y = 44; y < size - 44; y += 34) {
    ctx.fillRect(12, y, stripeLen, stripeW);
    ctx.fillRect(size - 12 - stripeLen, y, stripeLen, stripeW);
  }

  return finalizeTexture(canvas, anisotropy, true, 1, 1);
}

/**
 * Concrete architectural sidewalk slab texture.
 */
export function createSidewalkTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 512;
  const [canvas, ctx] = createCanvas(size, size);
  ctx.fillStyle = '#8b909a';
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 7000; i++) {
    const v = 125 + Math.floor(Math.random() * 34);
    ctx.fillStyle = `rgb(${v}, ${v + 1}, ${v + 4})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }

  // Paving grid joints
  ctx.strokeStyle = 'rgba(40, 45, 55, 0.45)';
  ctx.lineWidth = 3;
  const cells = 4;
  const step = size / cells;
  for (let i = 0; i <= cells; i++) {
    ctx.beginPath();
    ctx.moveTo(i * step, 0);
    ctx.lineTo(i * step, size);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(0, i * step);
    ctx.lineTo(size, i * step);
    ctx.stroke();
  }

  return finalizeTexture(canvas, anisotropy, true, 8, 8);
}

export interface BuildingTextureSet {
  map: THREE.CanvasTexture;
  emissiveMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
}

/**
 * Generates modern skyscraper glass curtain-wall albedo, emissive lit windows, and roughness maps.
 */
export function createSkyscraperTextures(
  anisotropy: number,
  tint: 'blue' | 'amber' | 'slate' | 'emerald'
): BuildingTextureSet {
  const w = 512;
  const h = 1024;
  const [albedo, actx] = createCanvas(w, h);
  const [emissive, ectx] = createCanvas(w, h);
  const [rough, rctx] = createCanvas(w, h);

  const palettes = {
    blue: { frame: '#1b2434', glass: '#263a54', glowWarm: '#ffd28a', glowCool: '#7dd3fc' },
    amber: { frame: '#292226', glass: '#3c3138', glowWarm: '#fde68a', glowCool: '#fdba74' },
    slate: { frame: '#181d26', glass: '#293342', glowWarm: '#fef08a', glowCool: '#bae6fd' },
    emerald: { frame: '#172628', glass: '#213f42', glowWarm: '#fde68a', glowCool: '#6ee7b7' },
  }[tint];

  actx.fillStyle = palettes.frame;
  actx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  // Structural spandrel roughness = 0.65 (165)
  rctx.fillStyle = 'rgb(165, 165, 165)';
  rctx.fillRect(0, 0, w, h);

  const cols = 8;
  const rows = 24;
  const cellW = w / cols;
  const cellH = h / rows;

  for (let r = 0; r < rows; r++) {
    // Occasional dark mechanical floor
    const isMech = r === 0 || r === 12;
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + 5;
      const y = r * cellH + 6;
      const gw = cellW - 10;
      const gh = cellH - 12;

      if (isMech) {
        actx.fillStyle = '#12161f';
        actx.fillRect(x, y, gw, gh);
        continue;
      }

      // Reflective glass pane
      actx.fillStyle = palettes.glass;
      actx.fillRect(x, y, gw, gh);

      // Glossy glass roughness (~ 0.12 = 30)
      rctx.fillStyle = 'rgb(30, 30, 30)';
      rctx.fillRect(x, y, gw, gh);

      // Interior lit rooms (~42% lit)
      const litRoll = Math.random();
      if (litRoll < 0.44) {
        const isWarm = Math.random() < 0.65;
        const glowColor = isWarm ? palettes.glowWarm : palettes.glowCool;
        const alpha = 0.45 + Math.random() * 0.55;

        const g = ectx.createLinearGradient(x, y, x, y + gh);
        g.addColorStop(0, glowColor);
        g.addColorStop(1, 'rgba(255,255,255,0.18)');
        ectx.globalAlpha = alpha;
        ectx.fillStyle = g;
        ectx.fillRect(x + 2, y + 2, gw - 4, gh - 4);
        ectx.globalAlpha = 1;

        // Subtle interior ceiling tint on albedo
        actx.fillStyle = isWarm ? 'rgba(255, 210, 140, 0.28)' : 'rgba(140, 215, 255, 0.25)';
        actx.fillRect(x, y, gw, gh);
      }
    }
  }

  return {
    map: finalizeTexture(albedo, anisotropy, true, 1, 1),
    emissiveMap: finalizeTexture(emissive, anisotropy, true, 1, 1),
    roughnessMap: finalizeTexture(rough, anisotropy, false, 1, 1),
  };
}

/**
 * Generates an Ocean Drive pastel Art Deco boutique hotel facade with neon trims.
 */
export function createArtDecoTextures(
  anisotropy: number,
  stuccoColor: string,
  neonColor: string
): BuildingTextureSet {
  const w = 512;
  const h = 512;
  const [albedo, actx] = createCanvas(w, h);
  const [emissive, ectx] = createCanvas(w, h);
  const [rough, rctx] = createCanvas(w, h);

  actx.fillStyle = stuccoColor;
  actx.fillRect(0, 0, w, h);

  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, w, h);

  rctx.fillStyle = 'rgb(215, 215, 215)';
  rctx.fillRect(0, 0, w, h);

  // Horizontal Art Deco banding & neon trim
  actx.fillStyle = '#ffffff';
  actx.fillRect(0, 18, w, 10);
  actx.fillRect(0, h - 76, w, 8);

  ectx.fillStyle = neonColor;
  ectx.fillRect(0, 16, w, 8);
  ectx.fillRect(0, h - 78, w, 6);

  // Boutique hotel windows
  const cols = 6;
  const rows = 5;
  const cellW = w / cols;
  const cellH = (h - 110) / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cellW + 14;
      const y = 50 + r * cellH + 10;
      const ww = cellW - 28;
      const wh = cellH - 24;

      actx.fillStyle = '#1e293b';
      actx.fillRect(x - 3, y - 3, ww + 6, wh + 6);
      actx.fillStyle = '#334155';
      actx.fillRect(x, y, ww, wh);

      rctx.fillStyle = 'rgb(36, 36, 36)';
      rctx.fillRect(x, y, ww, wh);

      if (Math.random() < 0.55) {
        ectx.fillStyle = Math.random() < 0.7 ? '#fde68a' : neonColor;
        ectx.globalAlpha = 0.65 + Math.random() * 0.35;
        ectx.fillRect(x + 2, y + 2, ww - 4, wh - 4);
        ectx.globalAlpha = 1;
      }
    }
  }

  return {
    map: finalizeTexture(albedo, anisotropy, true, 1, 1),
    emissiveMap: finalizeTexture(emissive, anisotropy, true, 1, 1),
    roughnessMap: finalizeTexture(rough, anisotropy, false, 1, 1),
  };
}

/**
 * Generates crisp illuminated city billboard artwork.
 */
export function createBillboardTexture(
  anisotropy: number,
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string
): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(1024, 512);

  const grad = ctx.createLinearGradient(0, 0, 1024, 512);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(1, '#090d16');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 512);

  // Diagonal graphic stripe
  ctx.fillStyle = accentHex;
  ctx.beginPath();
  ctx.moveTo(640, 0);
  ctx.lineTo(1024, 0);
  ctx.lineTo(1024, 512);
  ctx.lineTo(480, 512);
  ctx.closePath();
  ctx.globalAlpha = 0.22;
  ctx.fill();
  ctx.globalAlpha = 1;

  // Neon frame border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 988, 476);

  // Typography
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 116px "Chakra Petch", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 66, 210);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 46px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(subtitle, 70, 340);

  const tex = finalizeTexture(canvas, anisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Police car side patrol graphics texture.
 */
export function createPoliceDoorTexture(anisotropy: number): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(512, 256);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, 512, 256);

  // White center door panel
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(110, 0, 290, 256);

  // Gold & blue stripe
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 175, 512, 16);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 42px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PCPD', 256, 98);
  ctx.font = 'bold 24px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('INTERCEPTOR', 256, 138);

  const tex = finalizeTexture(canvas, anisotropy, true, 1, 1);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

/**
 * Soft radial ground contact shadow for vehicles & pedestrians.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(256, 256);
  const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 124);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.85)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.45)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft glowing particle sprite for smoke, sparks, and nitro flames.
 */
export function createParticleTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = createCanvas(128, 128);
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.35, 'rgba(255, 255, 255, 0.65)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}
