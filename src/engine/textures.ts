import * as THREE from 'three';
import type { FloorMaterial } from '../types/architecture';

const textureCache = new Map<string, THREE.CanvasTexture>();

function makeCanvasTexture(
  key: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const fullKey = `${key}_${repeatX}_${repeatY}`;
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
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  textureCache.set(fullKey, tex);
  return tex;
}

export function getFloorTexture(material: FloorMaterial, baseColor: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    `floor_${material}_${baseColor}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);

      if (material === 'tile') {
        ctx.strokeStyle = 'rgba(0,0,0,0.14)';
        ctx.lineWidth = 2;
        const step = 64;
        for (let i = 0; i <= w; i += step) {
          ctx.beginPath();
          ctx.moveTo(i, 0);
          ctx.lineTo(i, h);
          ctx.stroke();
        }
        for (let j = 0; j <= h; j += step) {
          ctx.beginPath();
          ctx.moveTo(0, j);
          ctx.lineTo(w, j);
          ctx.stroke();
        }
      } else if (material === 'wood') {
        const planks = 6;
        const ph = h / planks;
        for (let i = 0; i < planks; i++) {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.04)';
          ctx.fillRect(0, i * ph, w, ph);
          ctx.strokeStyle = 'rgba(60,35,15,0.22)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(0, i * ph);
          ctx.lineTo(w, i * ph);
          ctx.stroke();
          // Subtle wood grain
          ctx.strokeStyle = 'rgba(80,45,18,0.08)';
          for (let g = 0; g < 3; g++) {
            ctx.beginPath();
            ctx.moveTo(0, i * ph + (g + 1) * (ph / 4));
            ctx.bezierCurveTo(w * 0.3, i * ph + g * 8, w * 0.7, i * ph + ph - g * 6, w, i * ph + (g + 1) * (ph / 4));
            ctx.stroke();
          }
        }
      } else if (material === 'marble') {
        ctx.strokeStyle = 'rgba(120,115,108,0.14)';
        ctx.lineWidth = 1.6;
        for (let v = 0; v < 5; v++) {
          ctx.beginPath();
          ctx.moveTo(0, (v * 53) % h);
          ctx.bezierCurveTo(w * 0.35, ((v * 83 + 40) % h), w * 0.7, ((v * 31 + 90) % h), w, ((v * 67 + 20) % h));
          ctx.stroke();
        }
        ctx.strokeStyle = 'rgba(0,0,0,0.07)';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(1, 1, w - 2, h - 2);
      } else if (material === 'granite' || material === 'concrete') {
        for (let i = 0; i < 650; i++) {
          const x = (i * 73) % w;
          const y = (i * 137) % h;
          ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.08)';
          ctx.fillRect(x, y, 2, 2);
        }
      } else if (material === 'grass') {
        for (let i = 0; i < 900; i++) {
          const x = (i * 47) % w;
          const y = (i * 89) % h;
          ctx.fillStyle = i % 3 === 0 ? 'rgba(30,75,30,0.12)' : 'rgba(180,210,120,0.10)';
          ctx.fillRect(x, y, 2, 4);
        }
      }
    },
    1,
    1
  );
}

export function getPlasterTexture(baseColor: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    `plaster_${baseColor}`,
    128,
    128,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 420; i++) {
        const x = (i * 53) % w;
        const y = (i * 97) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.03)';
        ctx.fillRect(x, y, 2, 2);
      }
    },
    2,
    2
  );
}

export function getStoneTexture(baseColor: string): THREE.CanvasTexture {
  return makeCanvasTexture(
    `stone_${baseColor}`,
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = baseColor;
      ctx.fillRect(0, 0, w, h);
      const rows = 6;
      const rh = h / rows;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * 42;
        for (let c = -1; c < 4; c++) {
          const x = c * 85 + offset;
          const y = r * rh;
          ctx.fillStyle =
            (r + c) % 3 === 0
              ? 'rgba(0,0,0,0.08)'
              : (r + c) % 2 === 0
                ? 'rgba(255,255,255,0.06)'
                : 'rgba(0,0,0,0.03)';
          ctx.fillRect(x + 2, y + 2, 81, rh - 4);
        }
      }
    },
    2,
    2
  );
}

export function getGrassTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(
    'site_grass',
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = '#8FA677';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1200; i++) {
        const x = (i * 67) % w;
        const y = (i * 113) % h;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(45,75,35,0.12)' : 'rgba(205,220,160,0.10)';
        ctx.fillRect(x, y, 2, 5);
      }
    },
    18,
    18
  );
}
