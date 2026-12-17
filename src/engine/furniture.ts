import * as THREE from 'three';
import type { Room } from '../types/architecture';

function mat(color: string, roughness = 0.65, metalness = 0.05): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function box(
  w: number,
  h: number,
  d: number,
  material: THREE.Material,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * Generates scaled procedural 3D interior furniture positioned in room-local coordinates
 * (centered at 0,0 with floor at y=0, width along X, depth along Z).
 */
export function buildRoomFurniture(room: Room): THREE.Group {
  const g = new THREE.Group();
  const w = room.width;
  const d = room.depth;

  if (w < 4.5 || d < 4.5) return g;

  const woodMat = mat('#8B5E3C', 0.55);
  const darkWoodMat = mat('#5A3A24', 0.5);
  const fabricMat = mat('#5C7480', 0.85);
  const cushionMat = mat('#E3DCD0', 0.88);
  const rugMat = mat('#D6CBB8', 0.95);
  const whiteMat = mat('#F4F4F2', 0.35);
  const chromeMat = mat('#B8BFC6', 0.25, 0.8);
  const screenMat = mat('#1B2026', 0.15, 0.2);
  const graniteMat = mat('#36393F', 0.25, 0.15);

  if (room.type === 'living') {
    // Area rug
    g.add(box(Math.min(w * 0.62, 8.5), 0.06, Math.min(d * 0.52, 6.2), rugMat, 0, 0.03, 0.2));

    // Main 3-seater Sofa along north/back wall
    const sofaW = Math.min(w - 2.6, 7.2);
    const sofaZ = -d / 2 + 2.2;
    g.add(box(sofaW, 1.35, 2.7, fabricMat, 0, 0.68, sofaZ));
    g.add(box(sofaW, 1.4, 0.65, fabricMat, 0, 1.85, sofaZ - 1.0));
    g.add(box(0.55, 1.9, 2.7, fabricMat, -sofaW / 2 + 0.28, 0.95, sofaZ));
    g.add(box(0.55, 1.9, 2.7, fabricMat, sofaW / 2 - 0.28, 0.95, sofaZ));
    // Throw cushions
    g.add(box(1.1, 0.9, 0.35, cushionMat, -sofaW * 0.28, 1.7, sofaZ - 0.52));
    g.add(box(1.1, 0.9, 0.35, cushionMat, sofaW * 0.28, 1.7, sofaZ - 0.52));

    // Coffee Table in center
    g.add(box(3.4, 0.22, 2.0, darkWoodMat, 0, 1.35, 0.2));
    for (const sx of [-1.4, 1.4]) {
      for (const sz of [-0.75, 0.75]) {
        g.add(box(0.16, 1.25, 0.16, darkWoodMat, sx, 0.63, 0.2 + sz));
      }
    }

    // TV Console & Flat Screen along opposite wall (if room deep enough)
    if (d >= 9) {
      const tvZ = d / 2 - 1.4;
      g.add(box(Math.min(w - 3, 6.2), 1.6, 1.35, woodMat, 0, 0.8, tvZ));
      g.add(box(4.6, 2.6, 0.16, screenMat, 0, 3.3, tvZ + 0.35));
    }
  } else if (room.type === 'bedroom') {
    // Rug under bed
    g.add(box(Math.min(w * 0.72, 8.2), 0.05, Math.min(d * 0.62, 7.2), rugMat, 0, 0.03, 0.2));

    // Queen/King Bed
    const bedW = Math.min(w - 2.8, 6.0);
    const bedL = Math.min(d - 2.8, 6.8);
    const bedZ = -d / 2 + bedL / 2 + 1.0;

    // Frame & Headboard
    g.add(box(bedW + 0.35, 1.1, bedL + 0.3, darkWoodMat, 0, 0.55, bedZ));
    g.add(box(bedW + 0.45, 3.6, 0.35, darkWoodMat, 0, 1.8, bedZ - bedL / 2 - 0.15));
    // Mattress & Duvet
    g.add(box(bedW, 0.85, bedL, whiteMat, 0, 1.45, bedZ));
    g.add(box(bedW + 0.06, 0.52, bedL * 0.66, mat('#C47A59', 0.88), 0, 1.65, bedZ + bedL * 0.16));
    // Pillows
    g.add(box(bedW * 0.4, 0.42, 1.1, cushionMat, -bedW * 0.24, 2.02, bedZ - bedL / 2 + 0.85));
    g.add(box(bedW * 0.4, 0.42, 1.1, cushionMat, bedW * 0.24, 2.02, bedZ - bedL / 2 + 0.85));

    // Nightstands
    if (w >= bedW + 3.2) {
      for (const side of [-1, 1]) {
        const nx = side * (bedW / 2 + 1.15);
        g.add(box(1.5, 1.6, 1.4, woodMat, nx, 0.8, bedZ - bedL / 2 + 0.8));
      }
    }

    // Wardrobe along west wall
    if (w >= 9 && d >= 8) {
      g.add(box(1.8, 6.8, Math.min(5.2, d - 3.5), woodMat, -w / 2 + 1.25, 3.4, 0.6));
    }
  } else if (room.type === 'kitchen') {
    // L-shaped kitchen counter along north & west walls
    const counterH = 2.85;
    const counterD = 2.0;
    const northLen = Math.max(4, w - 1.4);
    g.add(box(northLen, counterH, counterD, whiteMat, 0, counterH / 2, -d / 2 + counterD / 2 + 0.45));
    g.add(box(northLen + 0.1, 0.16, counterD + 0.12, graniteMat, 0, counterH + 0.08, -d / 2 + counterD / 2 + 0.45));

    // Cooktop burner plate
    g.add(box(2.4, 0.08, 1.5, screenMat, -northLen * 0.18, counterH + 0.18, -d / 2 + counterD / 2 + 0.45));
    // Sink basin
    g.add(box(2.0, 0.08, 1.4, chromeMat, northLen * 0.22, counterH + 0.18, -d / 2 + counterD / 2 + 0.45));

    // Overhead wall cabinets
    g.add(box(northLen * 0.72, 2.2, 1.1, woodMat, -northLen * 0.08, 6.0, -d / 2 + 1.0));

    // Refrigerator in south-west corner
    g.add(box(2.3, 5.8, 2.3, chromeMat, -w / 2 + 1.65, 2.9, d / 2 - 1.75));
  } else if (room.type === 'dining') {
    // Dining table
    const tW = Math.min(w - 3.2, 5.8);
    const tD = Math.min(d - 3.2, 3.4);
    g.add(box(tW, 0.22, tD, darkWoodMat, 0, 2.5, 0));
    for (const sx of [-tW / 2 + 0.35, tW / 2 - 0.35]) {
      for (const sz of [-tD / 2 + 0.35, tD / 2 - 0.35]) {
        g.add(box(0.2, 2.45, 0.2, darkWoodMat, sx, 1.23, sz));
      }
    }
    // 4 Chairs
    const chairOffsets = [
      [-tW * 0.26, -tD / 2 - 0.85, 1],
      [tW * 0.26, -tD / 2 - 0.85, 1],
      [-tW * 0.26, tD / 2 + 0.85, -1],
      [tW * 0.26, tD / 2 + 0.85, -1],
    ];
    for (const [cx, cz, dir] of chairOffsets) {
      g.add(box(1.4, 1.45, 1.35, fabricMat, cx, 0.73, cz));
      g.add(box(1.4, 1.5, 0.22, woodMat, cx, 2.1, cz - dir * 0.6));
    }
  } else if (room.type === 'bathroom') {
    // Vanity + Mirror
    g.add(box(2.6, 2.6, 1.6, whiteMat, -w / 2 + 1.8, 1.3, -d / 2 + 1.25));
    g.add(box(2.2, 2.2, 0.1, chromeMat, -w / 2 + 1.8, 4.4, -d / 2 + 0.55));
    // WC Toilet
    g.add(box(1.4, 1.4, 1.8, whiteMat, w / 2 - 1.3, 0.7, -d / 2 + 1.4));
    g.add(box(1.35, 1.4, 0.6, whiteMat, w / 2 - 1.3, 1.9, -d / 2 + 0.85));
  } else if (room.type === 'study') {
    // Desk + Monitor + Chair
    g.add(box(4.8, 0.2, 2.2, woodMat, 0, 2.45, -d / 2 + 1.8));
    g.add(box(0.22, 2.4, 2.0, darkWoodMat, -2.1, 1.2, -d / 2 + 1.8));
    g.add(box(0.22, 2.4, 2.0, darkWoodMat, 2.1, 1.2, -d / 2 + 1.8));
    g.add(box(1.8, 1.15, 0.12, screenMat, 0, 3.25, -d / 2 + 1.45));
    g.add(box(1.6, 1.5, 1.6, fabricMat, 0, 0.75, -d / 2 + 3.6));
  } else if (room.type === 'pooja') {
    // Wooden Mandir altar
    g.add(box(2.8, 2.4, 1.6, darkWoodMat, 0, 1.2, -d / 2 + 1.3));
    g.add(box(2.6, 2.6, 1.2, mat('#D9A45B', 0.45), 0, 3.6, -d / 2 + 1.15));
  } else if (room.type === 'balcony' || room.type === 'porch') {
    // Outdoor chairs & small table
    if (w >= 8 && d >= 4.5) {
      g.add(box(1.8, 1.45, 1.8, mat('#6B705C', 0.8), -2.2, 0.73, 0));
      g.add(box(1.8, 1.45, 1.8, mat('#6B705C', 0.8), 2.2, 0.73, 0));
      g.add(box(1.6, 1.25, 1.6, woodMat, 0, 0.63, 0));
    }
  }

  g.position.set(room.x + w / 2, 0.16, room.z + d / 2);
  return g;
}
