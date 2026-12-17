import * as THREE from 'three';
import type { FloorMaterial } from '../types/architecture';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const fullKey = `${key}_${repeatX}_${repeatY}_${isColor ? 'c' : 'b'}`;
  const cached = textureCache.get(fullKey);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  textureCache.set(fullKey, tex);
  return tex;
}

export function getFloorTexture(material: FloorMaterial, baseColor: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    `hd_floor_${material}_${baseColor}`,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);

      if (material === 'tile') {
        const step = 128;
        // Subtle tile sheen variation
        for (let x = 0; x < w; x += step) {
          for (let y = 0; y < h; y += step) {
            const shade = ((x + y) / step) % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.03)';
            ctx.fillStyle = shade;
            ctx.fillRect(x + 2, y + 2, step - 4, step - 4);
          }
        }
        // Grout lines
        ctx.strokeStyle = 'rgba(40,42,46,0.22)';
        ctx.lineWidth = 3;
        for (let i = 0; i <= w; i += step) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
      } else if (material === 'wood') {
        const planks = 8;
        const ph = h / planks;
        for (let i = 0; i < planks; i++) {
          const y0 = i * ph;
          ctx.fillStyle =
            i % 3 === 0
              ? 'rgba(0,0,0,0.055)'
              : i % 2 === 0
                ? 'rgba(255,255,255,0.045)'
                : 'rgba(110,60,20,0.04)';
          ctx.fillRect(0, y0, w, ph);

          // Realistic longitudinal wood grain fibers
          for (let g = 0; g < 9; g++) {
            ctx.strokeStyle = g % 2 === 0 ? 'rgba(65,36,14,0.11)' : 'rgba(255,235,205,0.07)';
            ctx.lineWidth = 1.2;
            const gy = y0 + (g + 0.5) * (ph / 9);
            ctx.beginPath();
            ctx.moveTo(0, gy);
            ctx.bezierCurveTo(w * 0.3, gy + ((i + g) % 3) * 3 - 3, w * 0.7, gy - ((i + g) % 3) * 2, w, gy);
            ctx.stroke();
          }

          // Plank bevel seams & staggered end-joints
          ctx.strokeStyle = 'rgba(42,24,10,0.34)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, y0);
          ctx.lineTo(w, y0);
          ctx.stroke();

          const jointX = ((i * 173 + 90) % (w - 80)) + 40;
          ctx.beginPath();
          ctx.moveTo(jointX, y0);
          ctx.lineTo(jointX, y0 + ph);
          ctx.stroke();
        }
      } else if (material === 'marble') {
        // Large-format Italian marble veining + subtle slab seams
        for (let v = 0; v < 12; v++) {
          ctx.strokeStyle = v % 3 === 0 ? 'rgba(95,92,86,0.16)' : 'rgba(135,130,122,0.09)';
          ctx.lineWidth = v % 3 === 0 ? 2.2 : 1.1;
          ctx.beginPath();
          const startY = (v * 47) % h;
          ctx.moveTo(0, startY);
          ctx.bezierCurveTo(
            w * 0.28,
            (startY + 60 + v * 17) % h,
            w * 0.68,
            (startY - 45 + v * 29 + h) % h,
            w,
            (startY + 25) % h
          );
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.09)';
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, w - 2, h - 2);
        ctx.beginPath();
        ctx.moveTo(w / 2, 0);
        ctx.lineTo(w / 2, h);
        ctx.moveTo(0, h / 2);
        ctx.lineTo(w, h / 2);
        ctx.stroke();
      } else if (material === 'granite' || material === 'concrete') {
        for (let i = 0; i < 2400; i++) {
          const x = (i * 97) % w;
          const y = (i * 193) % h;
          ctx.fillStyle =
            i % 3 === 0
              ? 'rgba(0,0,0,0.09)'
              : i % 2 === 0
                ? 'rgba(255,255,255,0.09)'
                : 'rgba(80,75,70,0.06)';
          ctx.fillRect(x, y, 3, 3);
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.11)';
        ctx.lineWidth = 2;
        ctx.strokeRect(0, 0, w / 2, h / 2);
        ctx.strokeRect(w / 2, h / 2, w / 2, h / 2);
      } else if (material === 'grass') {
        for (let i = 0; i < 3200; i++) {
          const x = (i * 59) % w;
          const y = (i * 131) % h;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(28,72,28,0.14)' : 'rgba(195,220,130,0.12)';
          ctx.fillRect(x, y, 2, 6);
        }
      }
    },
    1,
    1,
    true
  );
}

export function getFloorBumpTexture(material: FloorMaterial): THREE.CanvasTexture {
  return makeCanvasTexture(
    `hd_bump_${material}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      if (material === 'tile' || material === 'marble') {
        const step = material === 'tile' ? 64 : 128;
        ctx.strokeStyle = '#303030';
        ctx.lineWidth = 3;
        for (let i = 0; i <= w; i += step) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(0, i);
          ctx.lineTo(w, i);
          ctx.stroke();
        }
      } else if (material === 'wood') {
        const ph = h / 8;
        ctx.strokeStyle = '#383838';
        ctx.lineWidth = 2;
        for (let i = 0; i < 8; i++) {
          ctx.beginPath();
          ctx.moveTo(0, i * ph);
          ctx.lineTo(w, i * ph);
          ctx.stroke();
        }
      } else {
        for (let i = 0; i < 900; i++) {
          const x = (i * 61) % w;
          const y = (i * 113) % h;
          ctx.fillStyle = i % 2 === 0 ? '#686868' : '#969696';
          ctx.fillRect(x, y, 2, 2);
        }
      }
    },
    1,
    1,
    false
  );
}

export function getPlasterTexture(baseColor: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    `hd_plaster_${baseColor}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1600; i++) {
        const x = (i * 71) % w;
        const y = (i * 139) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.028)' : 'rgba(255,255,255,0.035)';
        ctx.fillRect(x, y, 3, 2);
      }
    },
    2,
    2,
    true
  );
}

export function getStoneTexture(baseColor: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    `hd_stone_${baseColor}`,
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      const rows = 8;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 64;
        for (let c = -1; c < 5; c++) {
          const x = c * 128 + offset;
          const y = r * rh;
          ctx.fillStyle =
            (r + c) % 3 === 0
              ? 'rgba(0,0,0,0.10)'
              : (r + c) % 2 === 0
                ? 'rgba(255,255,255,0.07)'
                : 'rgba(0,0,0,0.04)';
          ctx.fillRect(x + 3, y + 3, 122, rh - 6);
        }
      }
      for (let i = 0; i < 1500; i++) {
        const x = (i * 83) % w;
        const y = (i * 167) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, 2, 2);
      }
    },
    2,
    2,
    true
  );
}

export function getGrassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'hd_site_grass',
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = '#89A170';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4800; i++) {
        const x = (i * 73) % w;
        const y = (i * 149) % h;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(38,68,30,0.14)' : 'rgba(205,222,155,0.11)';
        ctx.fillRect(x, y, 2, 6);
      }
    },
    18,
    18,
    true
  );
}
