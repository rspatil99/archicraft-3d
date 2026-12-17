import * as THREE from 'three';
import type {
  FloorPlan,
  HouseProject,
  Opening,
  Room,
  SelectionTarget,
  Staircase,
  WallSide,
} from '../types/architecture';
import {
  getFloorBumpTexture,
  getFloorTexture,
  getGrassTexture,
  getPlasterTexture,
  getStoneTexture,
} from './textures';
import { buildRoomFurniture } from './furniture';

/**
 * Helper to determine whether a given room wall faces the exterior of the building.
 */
function isExteriorWall(room: Room, side: WallSide, allRooms: Room[]): boolean {
  const eps = 0.6;
  const rx1 = room.x;
  const rx2 = room.x + room.width;
  const rz1 = room.z;
  const rz2 = room.z + room.depth;

  for (const other of allRooms) {
    if (other.id === room.id || other.isOpenSpace) continue;
    const ox1 = other.x;
    const ox2 = other.x + other.width;
    const oz1 = other.z;
    const oz2 = other.z + other.depth;

    if (side === 'north') {
      const touches = Math.abs(oz2 - rz1) < eps;
      const overlap = Math.min(rx2, ox2) - Math.max(rx1, ox1);
      if (touches && overlap > room.width * 0.45) return false;
    } else if (side === 'south') {
      const touches = Math.abs(oz1 - rz2) < eps;
      const overlap = Math.min(rx2, ox2) - Math.max(rx1, ox1);
      if (touches && overlap > room.width * 0.45) return false;
    } else if (side === 'west') {
      const touches = Math.abs(ox2 - rx1) < eps;
      const overlap = Math.min(rz2, oz2) - Math.max(rz1, oz1);
      if (touches && overlap > room.depth * 0.45) return false;
    } else if (side === 'east') {
      const touches = Math.abs(ox1 - rx2) < eps;
      const overlap = Math.min(rz2, oz2) - Math.max(rz1, oz1);
      if (touches && overlap > room.depth * 0.45) return false;
    }
  }
  return true;
}

/**
 * Builds an extruded 3D wall with exact rectangular cutouts for doors & windows.
 */
function buildWallWithOpenings(
  length: number,
  height: number,
  thickness: number,
  openings: Opening[],
  material: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(length, 0);
  shape.lineTo(length, height);
  shape.lineTo(0, height);
  shape.closePath();

  for (const op of openings) {
    const center = op.offsetRatio * length;
    const halfW = Math.min(op.width / 2, length / 2 - 0.2);
    const x1 = Math.max(0.15, center - halfW);
    const x2 = Math.min(length - 0.15, center + halfW);
    const y1 = op.kind === 'door' ? 0.02 : Math.max(0.2, op.sillHeight);
    const y2 = Math.min(height - 0.25, y1 + op.height);

    if (x2 - x1 > 0.3 && y2 - y1 > 0.3) {
      const hole = new THREE.Path();
      hole.moveTo(x1, y1);
      hole.lineTo(x2, y1);
      hole.lineTo(x2, y2);
      hole.lineTo(x1, y2);
      hole.closePath();
      shape.holes.push(hole);
    }
  }

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 1,
  });
  // Center extrusion around Z=0
  geom.translate(0, 0, -thickness / 2);

  const mesh = new THREE.Mesh(geom, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Builds detailed 3D door or window assembly positioned in wall-local coords (x along wall, y up, z normal).
 */
function buildOpeningAssembly(
  op: Opening,
  wallLen: number,
  wallHeight: number,
  wallThickness: number,
  isExterior: boolean,
  showGlobalChajjas: boolean,
  trimColor: string
): THREE.Group {
  const group = new THREE.Group();
  const center = op.offsetRatio * wallLen;
  const clampedW = Math.min(op.width, wallLen - 0.4);
  const y1 = op.kind === 'door' ? 0 : Math.max(0.2, op.sillHeight);
  const clampedH = Math.min(op.height, wallHeight - y1 - 0.2);

  const frameMat = new THREE.MeshStandardMaterial({
    color: op.frameColor,
    roughness: 0.45,
    metalness: 0.15,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#A9D6E5',
    roughness: 0.1,
    metalness: 0.15,
    transparent: true,
    opacity: 0.48,
    reflectivity: 0.85,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#D4AF37',
    roughness: 0.25,
    metalness: 0.85,
  });

  const frameDepth = wallThickness + 0.12;
  const jamb = 0.22;

  // Left & Right Jambs + Top Header
  const leftJamb = new THREE.Mesh(new THREE.BoxGeometry(jamb, clampedH, frameDepth), frameMat);
  leftJamb.position.set(center - clampedW / 2 + jamb / 2, y1 + clampedH / 2, 0);
  group.add(leftJamb);

  const rightJamb = new THREE.Mesh(new THREE.BoxGeometry(jamb, clampedH, frameDepth), frameMat);
  rightJamb.position.set(center + clampedW / 2 - jamb / 2, y1 + clampedH / 2, 0);
  group.add(rightJamb);

  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(clampedW, jamb, frameDepth), frameMat);
  topHeader.position.set(center, y1 + clampedH - jamb / 2, 0);
  group.add(topHeader);

  if (op.kind === 'door') {
    const innerW = Math.max(0.5, clampedW - jamb * 2);
    const innerH = Math.max(1, clampedH - jamb);

    if (op.style === 'sliding-glass') {
      const paneW = innerW * 0.52;
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(paneW, innerH - 0.15, 0.08), glassMat);
      p1.position.set(center - innerW * 0.24, innerH / 2, -0.08);
      group.add(p1);

      const p2 = new THREE.Mesh(new THREE.BoxGeometry(paneW, innerH - 0.15, 0.08), glassMat);
      p2.position.set(center + innerW * 0.24, innerH / 2, 0.08);
      group.add(p2);

      // Center vertical stile
      const stile = new THREE.Mesh(new THREE.BoxGeometry(0.14, innerH, 0.22), frameMat);
      stile.position.set(center, innerH / 2, 0);
      group.add(stile);
    } else if (op.style === 'archway') {
      // Open walkthrough archway with subtle overhead accent molding
      const crown = new THREE.Mesh(
        new THREE.BoxGeometry(clampedW + 0.24, 0.28, frameDepth + 0.12),
        frameMat
      );
      crown.position.set(center, clampedH, 0);
      group.add(crown);
    } else if (op.style === 'main-double') {
      const leafMat = new THREE.MeshStandardMaterial({
        color: op.frameColor,
        roughness: 0.55,
      });
      const leafW = innerW / 2 - 0.04;
      for (const side of [-1, 1]) {
        const leaf = new THREE.Mesh(new THREE.BoxGeometry(leafW, innerH - 0.05, 0.18), leafMat);
        leaf.position.set(center + side * (leafW / 2 + 0.02), innerH / 2, 0);
        leaf.castShadow = true;
        group.add(leaf);

        // Decorative groove inset
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.9, 10), brassMat);
        handle.position.set(center + side * 0.28, 3.4, frameDepth * 0.35);
        group.add(handle);
        const handleBack = handle.clone();
        handleBack.position.z = -frameDepth * 0.35;
        group.add(handleBack);
      }
    } else {
      // Standard Flush Door
      const leafMat = new THREE.MeshStandardMaterial({
        color: op.frameColor,
        roughness: 0.6,
      });
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH - 0.04, 0.16), leafMat);
      leaf.position.set(center, innerH / 2, 0);
      leaf.castShadow = true;
      group.add(leaf);

      const knob = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 10), brassMat);
      knob.position.set(center + innerW * 0.36, 3.3, 0.16);
      group.add(knob);
      const knobBack = knob.clone();
      knobBack.position.z = -0.16;
      group.add(knobBack);
    }
  } else {
    // Window bottom sill + glass + mullions
    const sill = new THREE.Mesh(
      new THREE.BoxGeometry(clampedW + 0.35, 0.22, frameDepth + 0.25),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.65 })
    );
    sill.position.set(center, y1, 0);
    sill.castShadow = true;
    group.add(sill);

    const innerW = Math.max(0.4, clampedW - jamb * 2);
    const innerH = Math.max(0.4, clampedH - jamb * 2);
    const glass = new THREE.Mesh(new THREE.BoxGeometry(innerW, innerH, 0.08), glassMat);
    glass.position.set(center, y1 + clampedH / 2, 0);
    group.add(glass);

    // Mullions based on window style
    if (op.style === 'casement' || op.style === 'french') {
      const cols = clampedW >= 5 ? 3 : 2;
      for (let i = 1; i < cols; i++) {
        const mx = center - innerW / 2 + (innerW * i) / cols;
        const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.11, innerH, 0.16), frameMat);
        mullion.position.set(mx, y1 + clampedH / 2, 0);
        group.add(mullion);
      }
      if (op.style === 'french') {
        const horiz = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.1, 0.16), frameMat);
        horiz.position.set(center, y1 + clampedH * 0.65, 0);
        group.add(horiz);
      }
    } else if (op.style === 'ventilator') {
      for (let i = 1; i <= 3; i++) {
        const louver = new THREE.Mesh(new THREE.BoxGeometry(innerW, 0.08, 0.2), frameMat);
        louver.position.set(center, y1 + (clampedH * i) / 4, 0);
        louver.rotation.x = 0.45;
        group.add(louver);
      }
    }

    // Exterior window sunshade / Chajja lintel canopy
    if (isExterior && showGlobalChajjas && op.hasSunshade) {
      const chajjaDepth = 1.35;
      const chajjaMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.7 });
      const chajja = new THREE.Mesh(
        new THREE.BoxGeometry(clampedW + 0.8, 0.24, chajjaDepth),
        chajjaMat
      );
      chajja.position.set(center, y1 + clampedH + 0.12, chajjaDepth / 2);
      chajja.castShadow = true;
      chajja.receiveShadow = true;
      group.add(chajja);
    }
  }

  return group;
}

/**
 * Builds a complete procedural 3D staircase (Straight, L-Shaped, U-Shaped, Spiral)
 * reaching exact floor-to-floor vertical rise.
 */
function buildStaircase3D(
  stair: Staircase,
  totalRise: number,
  isSelected: boolean
): THREE.Group {
  const group = new THREE.Group();
  const colorMap: Record<Staircase['material'], string> = {
    concrete: '#B5B2AB',
    wood: '#A6754B',
    marble: '#E9E4DB',
    steel: '#495057',
  };
  const stepMat = new THREE.MeshStandardMaterial({
    color: colorMap[stair.material],
    roughness: stair.material === 'marble' ? 0.28 : stair.material === 'steel' ? 0.35 : 0.62,
    metalness: stair.material === 'steel' ? 0.65 : 0.06,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: '#2F343A',
    roughness: 0.35,
    metalness: 0.7,
  });

  const numSteps = Math.max(8, Math.min(24, Math.round(totalRise / 0.58)));
  const riser = totalRise / numSteps;

  const inner = new THREE.Group();

  if (stair.type === 'spiral') {
    const radius = Math.min(stair.width, stair.length) / 2;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.36, totalRise + 2.8, 16),
      railMat
    );
    pole.position.set(0, (totalRise + 2.8) / 2, 0);
    pole.castShadow = true;
    inner.add(pole);

    const dirSign = stair.direction === 'right' ? 1 : -1;
    for (let i = 0; i < numSteps; i++) {
      const angle = dirSign * (i / numSteps) * Math.PI * 2;
      const treadW = Math.max(0.8, (2 * Math.PI * radius) / numSteps);
      const stepMesh = new THREE.Mesh(
        new THREE.BoxGeometry(radius - 0.15, 0.22, treadW * 0.72),
        stepMat
      );
      stepMesh.position.set(
        Math.cos(angle) * (radius / 2),
        (i + 0.5) * riser,
        Math.sin(angle) * (radius / 2)
      );
      stepMesh.rotation.y = -angle;
      stepMesh.castShadow = true;
      stepMesh.receiveShadow = true;
      inner.add(stepMesh);

      if (stair.hasRailing) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3, 6), railMat);
        post.position.set(
          Math.cos(angle) * (radius - 0.15),
          (i + 0.5) * riser + 1.5,
          Math.sin(angle) * (radius - 0.15)
        );
        inner.add(post);
      }
    }
  } else if (stair.type === 'straight') {
    const tread = stair.length / numSteps;
    for (let i = 0; i < numSteps; i++) {
      const h = (i + 1) * riser;
      const step = new THREE.Mesh(new THREE.BoxGeometry(stair.width, riser, tread + 0.04), stepMat);
      step.position.set(0, h - riser / 2, stair.length / 2 - (i + 0.5) * tread);
      step.castShadow = true;
      step.receiveShadow = true;
      inner.add(step);

      // Sloped soffit support block under step
      if (i > 0) {
        const support = new THREE.Mesh(
          new THREE.BoxGeometry(stair.width - 0.08, riser * 1.15, tread),
          stepMat
        );
        support.position.set(0, h - riser * 1.2, stair.length / 2 - (i + 0.5) * tread);
        inner.add(support);
      }
    }
    if (stair.hasRailing) {
      const railLen = Math.hypot(stair.length, totalRise);
      const pitch = Math.atan2(totalRise, stair.length);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, railLen), railMat);
        rail.position.set(side * (stair.width / 2 - 0.12), totalRise / 2 + 2.8, 0);
        rail.rotation.x = pitch;
        inner.add(rail);
        for (let b = 0; b <= 5; b++) {
          const t = b / 5;
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.8, 0.09), railMat);
          post.position.set(
            side * (stair.width / 2 - 0.12),
            t * totalRise + 1.4,
            stair.length / 2 - t * stair.length
          );
          inner.add(post);
        }
      }
    }
  } else if (stair.type === 'u-shaped') {
    const landingDepth = Math.min(stair.length * 0.32, Math.max(2.6, stair.width * 0.42));
    const runLen = Math.max(2, stair.length - landingDepth);
    const halfSteps = Math.floor(numSteps / 2);
    const tread = runLen / halfSteps;
    const flightW = stair.width / 2 - 0.2;
    const dir = stair.direction === 'right' ? 1 : -1;

    // Flight 1 (going north toward landing)
    for (let i = 0; i < halfSteps; i++) {
      const y = (i + 0.5) * riser;
      const step = new THREE.Mesh(new THREE.BoxGeometry(flightW, riser * 1.2, tread + 0.04), stepMat);
      step.position.set(-dir * (flightW / 2 + 0.18), y, stair.length / 2 - (i + 0.5) * tread);
      step.castShadow = true;
      step.receiveShadow = true;
      inner.add(step);
    }

    // Mid-Landing slab
    const midY = halfSteps * riser;
    const landing = new THREE.Mesh(new THREE.BoxGeometry(stair.width, 0.45, landingDepth), stepMat);
    landing.position.set(0, midY - 0.2, -stair.length / 2 + landingDepth / 2);
    landing.castShadow = true;
    landing.receiveShadow = true;
    inner.add(landing);

    // Flight 2 (returning south to upper level)
    const remSteps = numSteps - halfSteps;
    const tread2 = runLen / remSteps;
    for (let i = 0; i < remSteps; i++) {
      const y = midY + (i + 0.5) * riser;
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(flightW, riser * 1.2, tread2 + 0.04),
        stepMat
      );
      step.position.set(
        dir * (flightW / 2 + 0.18),
        y,
        -stair.length / 2 + landingDepth + (i + 0.5) * tread2
      );
      step.castShadow = true;
      step.receiveShadow = true;
      inner.add(step);
    }

    if (stair.hasRailing) {
      const rail1Len = Math.hypot(runLen, midY);
      const pitch1 = Math.atan2(midY, runLen);
      const rail1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, rail1Len), railMat);
      rail1.position.set(-dir * 0.12, midY / 2 + 2.6, landingDepth / 2);
      rail1.rotation.x = pitch1;
      inner.add(rail1);

      const rail2Len = Math.hypot(runLen, totalRise - midY);
      const pitch2 = Math.atan2(totalRise - midY, runLen);
      const rail2 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, rail2Len), railMat);
      rail2.position.set(dir * 0.12, midY + (totalRise - midY) / 2 + 2.6, landingDepth / 2);
      rail2.rotation.x = -pitch2;
      inner.add(rail2);
    }
  } else {
    // L-Shaped Staircase
    const flightW = Math.min(stair.width, stair.length) * 0.42;
    const dir = stair.direction === 'right' ? 1 : -1;
    const halfSteps = Math.floor(numSteps / 2);
    const run1 = Math.max(2, stair.length - flightW);
    const run2 = Math.max(2, stair.width - flightW);
    const tread1 = run1 / halfSteps;

    for (let i = 0; i < halfSteps; i++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(flightW, riser * 1.2, tread1 + 0.04), stepMat);
      step.position.set(
        -dir * (stair.width / 2 - flightW / 2),
        (i + 0.5) * riser,
        stair.length / 2 - (i + 0.5) * tread1
      );
      step.castShadow = true;
      step.receiveShadow = true;
      inner.add(step);
    }

    const midY = halfSteps * riser;
    const landing = new THREE.Mesh(new THREE.BoxGeometry(flightW, 0.45, flightW), stepMat);
    landing.position.set(
      -dir * (stair.width / 2 - flightW / 2),
      midY - 0.2,
      -stair.length / 2 + flightW / 2
    );
    landing.castShadow = true;
    inner.add(landing);

    const remSteps = numSteps - halfSteps;
    const tread2 = run2 / remSteps;
    for (let i = 0; i < remSteps; i++) {
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(tread2 + 0.04, riser * 1.2, flightW),
        stepMat
      );
      step.position.set(
        -dir * (stair.width / 2 - flightW) + dir * ((i + 0.5) * tread2),
        midY + (i + 0.5) * riser,
        -stair.length / 2 + flightW / 2
      );
      step.castShadow = true;
      step.receiveShadow = true;
      inner.add(step);
    }
  }

  inner.rotation.y = -(stair.rotation * Math.PI) / 180;
  group.add(inner);

  if (isSelected) {
    const selBox = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(stair.width + 0.3, totalRise, stair.length + 0.3)),
      new THREE.LineBasicMaterial({ color: '#C85A32' })
    );
    selBox.position.y = totalRise / 2;
    group.add(selBox);
  }

  group.position.set(stair.x + stair.width / 2, 0, stair.z + stair.length / 2);
  return group;
}

/**
 * Builds a balcony/porch railing segment along X of length `len`.
 */
function buildRailingSegment(
  len: number,
  style: HouseProject['elevation']['railingStyle'],
  wallColor: string,
  trimColor: string
): THREE.Group {
  const group = new THREE.Group();
  const railH = 3.2;

  if (style === 'concrete') {
    const wall = new THREE.Mesh(
      new THREE.BoxGeometry(len, railH, 0.42),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.8 })
    );
    wall.position.set(len / 2, railH / 2, 0);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const coping = new THREE.Mesh(
      new THREE.BoxGeometry(len + 0.08, 0.2, 0.54),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.5 })
    );
    coping.position.set(len / 2, railH + 0.08, 0);
    group.add(coping);
    return group;
  }

  const metalMat = new THREE.MeshStandardMaterial({
    color: trimColor,
    roughness: 0.3,
    metalness: 0.72,
  });

  // Top handrail & bottom kerb
  const topRail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.14, 0.18), metalMat);
  topRail.position.set(len / 2, railH, 0);
  group.add(topRail);

  const kerb = new THREE.Mesh(
    new THREE.BoxGeometry(len, 0.28, 0.32),
    new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.65 })
  );
  kerb.position.set(len / 2, 0.14, 0);
  group.add(kerb);

  const posts = Math.max(2, Math.ceil(len / 5) + 1);
  for (let i = 0; i < posts; i++) {
    const px = (len * i) / (posts - 1);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.12, railH, 0.12), metalMat);
    post.position.set(px, railH / 2, 0);
    post.castShadow = true;
    group.add(post);
  }

  if (style === 'glass') {
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(len - 0.16, railH - 0.45, 0.07),
      new THREE.MeshPhysicalMaterial({
        color: '#9FD3E0',
        roughness: 0.08,
        metalness: 0.1,
        transparent: true,
        opacity: 0.42,
      })
    );
    glass.position.set(len / 2, railH / 2 + 0.05, 0);
    group.add(glass);
  } else {
    // Metal balusters
    const count = Math.max(3, Math.floor(len * 2));
    for (let i = 1; i < count; i++) {
      const picket = new THREE.Mesh(new THREE.BoxGeometry(0.06, railH - 0.3, 0.06), metalMat);
      picket.position.set((len * i) / count, railH / 2 + 0.08, 0);
      group.add(picket);
    }
  }

  return group;
}

/**
 * Builds a stylized architectural tree for exterior scale & depth.
 */
function buildTree(x: number, z: number, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28 * scale, 0.42 * scale, 4.2 * scale, 8),
    new THREE.MeshStandardMaterial({ color: '#6E533B', roughness: 0.9 })
  );
  trunk.position.y = 2.1 * scale;
  trunk.castShadow = true;
  g.add(trunk);

  const foliageMat = new THREE.MeshStandardMaterial({ color: '#587849', roughness: 0.85 });
  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6 * scale, 1), foliageMat);
  c1.position.set(0, 5.4 * scale, 0);
  c1.castShadow = true;
  g.add(c1);

  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.9 * scale, 1), foliageMat);
  c2.position.set(1.3 * scale, 4.7 * scale, 0.8 * scale);
  c2.castShadow = true;
  g.add(c2);

  g.position.set(x, 0, z);
  return g;
}

function getFloorBounds(floor: FloorPlan): {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
} | null {
  if (floor.rooms.length === 0) return null;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const r of floor.rooms) {
    minX = Math.min(minX, r.x);
    maxX = Math.max(maxX, r.x + r.width);
    minZ = Math.min(minZ, r.z);
    maxZ = Math.max(maxZ, r.z + r.depth);
  }
  return { minX, maxX, minZ, maxZ };
}

/**
 * Main Procedural 3D House & Site Builder.
 */
export function buildHouseSceneGroup(
  project: HouseProject,
  activeFloorIndex: number,
  selection: SelectionTarget
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'ArchiCraftHouse';

  const { structure, elevation, environment, floors } = project;
  const centerX = structure.plotWidth / 2;
  const centerZ = structure.plotDepth / 2;

  // Offset so plot center sits cleanly at world origin (0, 0, 0)
  const plotGroup = new THREE.Group();
  plotGroup.position.set(-centerX, 0, -centerZ);
  root.add(plotGroup);

  const isNight = environment.sunHour >= 18.5 || environment.sunHour <= 6.5;

  // 1. Ground, Plot Bed, Road & Boundary Wall
  if (structure.showGroundPlot) {
    const lawn = new THREE.Mesh(
      new THREE.PlaneGeometry(structure.plotWidth + 130, structure.plotDepth + 130),
      new THREE.MeshStandardMaterial({
        map: getGrassTexture(),
        roughness: 0.95,
      })
    );
    lawn.rotation.x = -Math.PI / 2;
    lawn.position.set(centerX, -0.08, centerZ);
    lawn.receiveShadow = true;
    plotGroup.add(lawn);

    // Plot paver / lawn pad
    const plotPad = new THREE.Mesh(
      new THREE.BoxGeometry(structure.plotWidth, 0.16, structure.plotDepth),
      new THREE.MeshStandardMaterial({ color: '#D9D5CC', roughness: 0.88 })
    );
    plotPad.position.set(centerX, -0.02, centerZ);
    plotPad.receiveShadow = true;
    plotGroup.add(plotPad);

    // Front Road & Sidewalk (South edge)
    const sidewalk = new THREE.Mesh(
      new THREE.BoxGeometry(structure.plotWidth + 40, 0.14, 4.5),
      new THREE.MeshStandardMaterial({ color: '#C8C3B8', roughness: 0.85 })
    );
    sidewalk.position.set(centerX, -0.01, structure.plotDepth + 2.4);
    sidewalk.receiveShadow = true;
    plotGroup.add(sidewalk);

    const road = new THREE.Mesh(
      new THREE.BoxGeometry(structure.plotWidth + 90, 0.1, 18),
      new THREE.MeshStandardMaterial({ color: '#45484D', roughness: 0.9 })
    );
    road.position.set(centerX, -0.06, structure.plotDepth + 13.6);
    road.receiveShadow = true;
    plotGroup.add(road);

    // Center dashed road markings
    for (let dx = -30; dx <= structure.plotWidth + 30; dx += 12) {
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(5.5, 0.04, 0.45),
        new THREE.MeshStandardMaterial({ color: '#E6DEC8', roughness: 0.6 })
      );
      dash.position.set(dx, 0.01, structure.plotDepth + 13.6);
      plotGroup.add(dash);
    }

    // Landscaping trees outside plot corners
    plotGroup.add(buildTree(-5.5, structure.plotDepth - 4, 1.05));
    plotGroup.add(buildTree(structure.plotWidth + 5.5, structure.plotDepth - 5, 0.92));
    plotGroup.add(buildTree(-6, 6, 1.15));
    plotGroup.add(buildTree(structure.plotWidth + 6.5, 8, 1.0));
  }

  // Boundary / Compound Wall
  if (structure.showBoundaryWall) {
    const bwH = structure.boundaryWallHeight;
    const bwT = 0.6;
    const bwMat = new THREE.MeshStandardMaterial({
      map: getPlasterTexture(elevation.exteriorWallColor),
      roughness: 0.82,
    });
    const bwCapMat = new THREE.MeshStandardMaterial({
      color: elevation.trimColor,
      roughness: 0.65,
    });

    const addBoundarySeg = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, bwH, d), bwMat);
      m.position.set(x, bwH / 2, z);
      m.castShadow = true;
      m.receiveShadow = true;
      plotGroup.add(m);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.15, 0.22, d + 0.15), bwCapMat);
      cap.position.set(x, bwH + 0.08, z);
      plotGroup.add(cap);
    };

    // North, West, East full walls
    addBoundarySeg(structure.plotWidth, bwT, structure.plotWidth / 2, bwT / 2);
    addBoundarySeg(bwT, structure.plotDepth, bwT / 2, structure.plotDepth / 2);
    addBoundarySeg(bwT, structure.plotDepth, structure.plotWidth - bwT / 2, structure.plotDepth / 2);

    // South front wall with a wide 12ft entrance gate opening
    const gateW = Math.min(12, structure.plotWidth * 0.42);
    const leftLen = Math.max(2, structure.plotWidth * 0.52 - gateW / 2);
    const rightLen = Math.max(2, structure.plotWidth - leftLen - gateW);
    addBoundarySeg(leftLen, bwT, leftLen / 2, structure.plotDepth - bwT / 2);
    addBoundarySeg(rightLen, bwT, structure.plotWidth - rightLen / 2, structure.plotDepth - bwT / 2);

    // Gate pillars
    for (const gx of [leftLen, structure.plotWidth - rightLen]) {
      const gp = new THREE.Mesh(
        new THREE.BoxGeometry(1.15, bwH + 1.2, 1.15),
        new THREE.MeshStandardMaterial({ color: elevation.plinthColor, roughness: 0.7 })
      );
      gp.position.set(gx, (bwH + 1.2) / 2, structure.plotDepth - bwT / 2);
      gp.castShadow = true;
      plotGroup.add(gp);
    }
  }

  // 2. Plinth Foundation & Front Plinth Steps
  const groundFloor = floors[0];
  if (groundFloor && groundFloor.rooms.length > 0 && structure.plinthHeight > 0.05) {
    const plinthMat = new THREE.MeshStandardMaterial({
      map: getStoneTexture(elevation.plinthColor),
      roughness: 0.85,
    });
    const copingMat = new THREE.MeshStandardMaterial({
      color: elevation.trimColor,
      roughness: 0.65,
    });
    const proj = structure.plinthProjection;

    for (const room of groundFloor.rooms) {
      // Car parking sits slightly lower at ramp level if garage, else full plinth height
      const pH = room.type === 'garage' ? Math.min(0.8, structure.plinthHeight * 0.4) : structure.plinthHeight;
      const plinthBox = new THREE.Mesh(
        new THREE.BoxGeometry(room.width + proj * 2, pH, room.depth + proj * 2),
        plinthMat
      );
      plinthBox.position.set(room.x + room.width / 2, pH / 2, room.z + room.depth / 2);
      plinthBox.castShadow = true;
      plinthBox.receiveShadow = true;
      plotGroup.add(plinthBox);

      // Crisp plinth band / coping
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(room.width + proj * 2 + 0.16, 0.22, room.depth + proj * 2 + 0.16),
        copingMat
      );
      band.position.set(room.x + room.width / 2, pH - 0.06, room.z + room.depth / 2);
      plotGroup.add(band);
    }

    // Automatic Plinth Entrance Steps in front of porch or front-most non-garage room
    if (structure.showPlinthSteps && structure.plinthHeight >= 0.4) {
      const porch =
        groundFloor.rooms.find((r) => r.type === 'porch') ??
        groundFloor.rooms
          .filter((r) => r.type !== 'garage')
          .sort((a, b) => b.z + b.depth - (a.z + a.depth))[0];

      if (porch) {
        const stepCount = Math.max(2, Math.min(12, Math.round(structure.plinthHeight / 0.55)));
        const stepRise = structure.plinthHeight / stepCount;
        const stepRun = 0.95;
        const stepsWidth = Math.min(7, Math.max(4, porch.width * 0.52));
        const stepsX = porch.x + porch.width / 2;
        const stepsStartZ = porch.z + porch.depth + proj;

        const stepMat = new THREE.MeshStandardMaterial({
          color: '#CFCAC0',
          roughness: 0.72,
        });
        for (let i = 0; i < stepCount; i++) {
          const h = structure.plinthHeight - i * stepRise;
          const stepMesh = new THREE.Mesh(
            new THREE.BoxGeometry(stepsWidth, h, stepRun),
            stepMat
          );
          stepMesh.position.set(stepsX, h / 2, stepsStartZ + (i + 0.5) * stepRun);
          stepMesh.castShadow = true;
          stepMesh.receiveShadow = true;
          plotGroup.add(stepMesh);
        }
      }
    }
  }

  // 3. Determine Visible Floors based on cutawayMode
  const visibleFloorIndices: number[] = [];
  for (let i = 0; i < floors.length; i++) {
    if (environment.cutawayMode === 'active-only') {
      if (i === activeFloorIndex) visibleFloorIndices.push(i);
    } else if (environment.cutawayMode === 'up-to-active') {
      if (i <= activeFloorIndex) visibleFloorIndices.push(i);
    } else {
      visibleFloorIndices.push(i);
    }
  }

  const extWallMat = new THREE.MeshStandardMaterial({
    map: getPlasterTexture(elevation.exteriorWallColor),
    roughness: 0.78,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: elevation.accentWallColor,
    roughness: 0.65,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: elevation.trimColor,
    roughness: 0.55,
  });
  const slabMat = new THREE.MeshStandardMaterial({
    color: elevation.trimColor,
    roughness: 0.72,
  });

  let cumulativeY = structure.plinthHeight;
  const floorBaseYs: number[] = [];
  for (let i = 0; i < floors.length; i++) {
    floorBaseYs.push(cumulativeY);
    cumulativeY += floors[i].floorHeight + structure.slabThickness;
  }

  // 4. Build Each Visible Floor
  for (const fi of visibleFloorIndices) {
    const floor = floors[fi];
    const yBase = floorBaseYs[fi];
    const isDollhouse = environment.cutawayMode === 'dollhouse';
    const effectiveWallH = isDollhouse ? floor.floorHeight * 0.48 : floor.floorHeight;
    const floorBelow = fi > 0 ? floors[fi - 1] : null;
    const stairCutouts = floorBelow
      ? floorBelow.stairs.filter((s) => s.cutSlabAbove)
      : [];

    const floorGroup = new THREE.Group();
    floorGroup.position.y = yBase;
    plotGroup.add(floorGroup);

    // Rooms
    floor.rooms.forEach((room, rIdx) => {
      const isSelected = selection?.kind === 'room' && selection.id === room.id && fi === activeFloorIndex;
      const roomYOffset = fi === 0 && room.type === 'garage'
        ? Math.min(0.8, structure.plinthHeight * 0.4) - structure.plinthHeight
        : 0;

      // Room Floor Slab (with stairwell hole cutouts if stair rises from floor below!)
      const slabShape = new THREE.Shape();
      slabShape.moveTo(0, 0);
      slabShape.lineTo(room.width, 0);
      slabShape.lineTo(room.width, room.depth);
      slabShape.lineTo(0, room.depth);
      slabShape.closePath();

      for (const st of stairCutouts) {
        const ox1 = Math.max(0.2, st.x - room.x);
        const oy1 = Math.max(0.2, st.z - room.z);
        const ox2 = Math.min(room.width - 0.2, st.x + st.width - room.x);
        const oy2 = Math.min(room.depth - 0.2, st.z + st.length - room.z);
        if (ox2 - ox1 > 1.2 && oy2 - oy1 > 1.2) {
          const hole = new THREE.Path();
          hole.moveTo(ox1, oy1);
          hole.lineTo(ox2, oy1);
          hole.lineTo(ox2, oy2);
          hole.lineTo(ox1, oy2);
          hole.closePath();
          slabShape.holes.push(hole);
        }
      }

      const floorTex = getFloorTexture(room.floorMaterial, room.floorColor);
      const floorBump = getFloorBumpTexture(room.floorMaterial);
      const tileMat = new THREE.MeshStandardMaterial({
        map: floorTex,
        bumpMap: floorBump,
        bumpScale: room.floorMaterial === 'marble' ? 0.03 : 0.08,
        roughness: room.floorMaterial === 'marble' ? 0.2 : room.floorMaterial === 'wood' ? 0.48 : 0.68,
        metalness: room.floorMaterial === 'marble' ? 0.08 : 0.03,
      });

      const finishGeom = new THREE.ExtrudeGeometry(slabShape, {
        depth: 0.14,
        bevelEnabled: false,
      });
      finishGeom.rotateX(Math.PI / 2);
      const finishMesh = new THREE.Mesh(finishGeom, tileMat);
      finishMesh.position.set(room.x, roomYOffset + 0.14 + rIdx * 0.002, room.z);
      finishMesh.receiveShadow = true;
      floorGroup.add(finishMesh);

      // Structural Slab underneath upper floors (with crisp fascia edge)
      if (fi > 0) {
        const structGeom = new THREE.ExtrudeGeometry(slabShape, {
          depth: structure.slabThickness,
          bevelEnabled: false,
        });
        structGeom.rotateX(Math.PI / 2);
        const structMesh = new THREE.Mesh(structGeom, slabMat);
        structMesh.position.set(room.x, roomYOffset, room.z);
        structMesh.castShadow = true;
        structMesh.receiveShadow = true;
        floorGroup.add(structMesh);
      }

      // Interior room wall paint material
      const intWallMat = new THREE.MeshStandardMaterial({
        map: getPlasterTexture(room.wallColor),
        roughness: 0.82,
      });

      // Build 4 Walls (or Railings if open space side)
      const sides: {
        side: WallSide;
        len: number;
        px: number;
        pz: number;
        rotY: number;
      }[] = [
        { side: 'north', len: room.width, px: room.x + room.width, pz: room.z, rotY: Math.PI },
        { side: 'south', len: room.width, px: room.x, pz: room.z + room.depth, rotY: 0 },
        { side: 'west', len: room.depth, px: room.x, pz: room.z, rotY: -Math.PI / 2 },
        { side: 'east', len: room.depth, px: room.x + room.width, pz: room.z + room.depth, rotY: Math.PI / 2 },
      ];

      for (const s of sides) {
        const isOpen = room.isOpenSpace && room.openSides.includes(s.side);
        if (isOpen) {
          // Add balcony/porch railing (skip car parking entrance edge on ground floor)
          const skipRailing = fi === 0 && (room.type === 'garage' || (room.type === 'porch' && s.side === 'south'));
          if (!skipRailing) {
            const rail = buildRailingSegment(
              s.len,
              elevation.railingStyle,
              elevation.exteriorWallColor,
              elevation.trimColor
            );
            rail.position.set(s.px, roomYOffset + 0.14, s.pz);
            rail.rotation.y = s.rotY;
            floorGroup.add(rail);
          }
          continue;
        }

        const exterior = isExteriorWall(room, s.side, floor.rooms);
        const thickness = exterior
          ? structure.exteriorWallThickness
          : structure.interiorWallThickness;
        const wallOpenings = floor.openings.filter(
          (o) => o.roomId === room.id && o.wall === s.side
        );

        const wallGroup = new THREE.Group();
        wallGroup.position.set(s.px, roomYOffset, s.pz);
        wallGroup.rotation.y = s.rotY;

        // Dual-layer wall: outer half gets exterior facade paint if exterior, inner half gets interior room paint!
        const halfT = thickness / 2;
        const outerWall = buildWallWithOpenings(
          s.len,
          effectiveWallH,
          halfT,
          wallOpenings,
          exterior ? extWallMat : intWallMat
        );
        outerWall.position.z = halfT / 2;
        wallGroup.add(outerWall);

        const innerWall = buildWallWithOpenings(
          s.len,
          effectiveWallH,
          halfT,
          wallOpenings,
          intWallMat
        );
        innerWall.position.z = -halfT / 2;
        wallGroup.add(innerWall);

        // Architectural Facade Cladding accents on prominent front (south) exterior walls
        if (exterior && s.side === 'south' && !isDollhouse && elevation.claddingStyle !== 'none') {
          if (elevation.claddingStyle === 'wood-slats' && wallOpenings.length <= 1) {
            const slatCount = Math.min(10, Math.floor(s.len * 0.9));
            const panelW = Math.min(3.5, s.len * 0.28);
            for (let k = 0; k < slatCount; k++) {
              const slat = new THREE.Mesh(
                new THREE.BoxGeometry(0.18, effectiveWallH - 0.8, 0.24),
                accentMat
              );
              slat.position.set(0.7 + (panelW * k) / slatCount, effectiveWallH / 2, halfT + 0.12);
              slat.castShadow = true;
              wallGroup.add(slat);
            }
          } else if (elevation.claddingStyle === 'stone-band') {
            const band = new THREE.Mesh(
              new THREE.BoxGeometry(s.len, 1.35, 0.16),
              new THREE.MeshStandardMaterial({
                map: getStoneTexture(elevation.accentWallColor),
                roughness: 0.82,
              })
            );
            band.position.set(s.len / 2, 1.1, halfT + 0.08);
            wallGroup.add(band);
          } else if (elevation.claddingStyle === 'grooves') {
            for (let gy = 2.2; gy < effectiveWallH - 1; gy += 2.2) {
              const groove = new THREE.Mesh(
                new THREE.BoxGeometry(s.len, 0.12, 0.08),
                accentMat
              );
              groove.position.set(s.len / 2, gy, halfT + 0.04);
              wallGroup.add(groove);
            }
          }
        }

        // Doors & Windows assemblies inside cutouts
        for (const op of wallOpenings) {
          const assembly = buildOpeningAssembly(
            op,
            s.len,
            effectiveWallH,
            thickness,
            exterior,
            elevation.showChajjas,
            elevation.trimColor
          );
          wallGroup.add(assembly);
        }

        floorGroup.add(wallGroup);
      }

      // Open space corner structural pillars (porches, balconies, car parking)
      if (room.isOpenSpace && room.hasPillars) {
        const pH = effectiveWallH - roomYOffset;
        const pSize = 0.85;
        const pMat = new THREE.MeshStandardMaterial({
          color: elevation.exteriorWallColor,
          roughness: 0.72,
        });
        const cornerPoints: [number, number][] = [];
        if (room.openSides.includes('south')) {
          cornerPoints.push([room.x + pSize / 2, room.z + room.depth - pSize / 2]);
          cornerPoints.push([room.x + room.width - pSize / 2, room.z + room.depth - pSize / 2]);
          if (room.width >= 18) {
            cornerPoints.push([room.x + room.width / 2, room.z + room.depth - pSize / 2]);
          }
        } else if (room.openSides.includes('north')) {
          cornerPoints.push([room.x + pSize / 2, room.z + pSize / 2]);
          cornerPoints.push([room.x + room.width - pSize / 2, room.z + pSize / 2]);
        }

        for (const [px, pz] of cornerPoints) {
          const pGeom =
            elevation.pillarShape === 'round'
              ? new THREE.CylinderGeometry(pSize / 2, pSize / 2, pH, 16)
              : new THREE.BoxGeometry(pSize, pH, pSize);
          const pillar = new THREE.Mesh(pGeom, pMat);
          pillar.position.set(px, roomYOffset + pH / 2, pz);
          pillar.castShadow = true;
          pillar.receiveShadow = true;
          floorGroup.add(pillar);

          // Base & Capital accents
          const cap = new THREE.Mesh(
            new THREE.BoxGeometry(pSize + 0.25, 0.3, pSize + 0.25),
            trimMat
          );
          cap.position.set(px, roomYOffset + 0.15, pz);
          floorGroup.add(cap);
          const topCap = cap.clone();
          topCap.position.y = roomYOffset + pH - 0.15;
          floorGroup.add(topCap);
        }
      }

      // Procedural 3D Interior Furniture
      const furniture = buildRoomFurniture(room);
      furniture.position.y += roomYOffset;
      floorGroup.add(furniture);

      // Interior room lighting (brighter at night, soft fill during daytime for walkthrough/interior visibility)
      if (!isDollhouse && (room.type === 'living' || room.type === 'bedroom' || room.type === 'kitchen' || room.type === 'dining' || room.type === 'porch')) {
        const pt = new THREE.PointLight(
          isNight ? '#FFD39B' : '#FFF7EA',
          isNight ? 20 : 8,
          24,
          1.7
        );
        pt.position.set(room.x + room.width / 2, floor.floorHeight - 1.4, room.z + room.depth / 2);
        floorGroup.add(pt);
      }

      // Selection highlight outline
      if (isSelected) {
        const edges = new THREE.LineSegments(
          new THREE.EdgesGeometry(new THREE.BoxGeometry(room.width + 0.15, effectiveWallH + 0.1, room.depth + 0.15)),
          new THREE.LineBasicMaterial({ color: '#1E6B7B' })
        );
        edges.position.set(room.x + room.width / 2, roomYOffset + effectiveWallH / 2, room.z + room.depth / 2);
        floorGroup.add(edges);
      }
    });

    // Staircases on this floor
    for (const stair of floor.stairs) {
      const isSelected = selection?.kind === 'stair' && selection.id === stair.id && fi === activeFloorIndex;
      const stairMesh = buildStaircase3D(
        stair,
        floor.floorHeight + structure.slabThickness,
        isSelected
      );
      floorGroup.add(stairMesh);
    }

    // Custom User Pillars
    for (const p of floor.pillars) {
      const pGeom =
        p.shape === 'round'
          ? new THREE.CylinderGeometry(p.size / 2, p.size / 2, effectiveWallH, 16)
          : new THREE.BoxGeometry(p.size, effectiveWallH, p.size);
      const isSelected = selection?.kind === 'pillar' && selection.id === p.id && fi === activeFloorIndex;
      const pMesh = new THREE.Mesh(
        pGeom,
        new THREE.MeshStandardMaterial({
          color: isSelected ? '#C85A32' : p.color,
          roughness: 0.65,
        })
      );
      pMesh.position.set(p.x, effectiveWallH / 2, p.z);
      pMesh.castShadow = true;
      pMesh.receiveShadow = true;
      floorGroup.add(pMesh);
    }
  }

  // 5. Roof, Terrace Parapet & Staircase Mumty (only when showing full building)
  if (environment.cutawayMode === 'all' && floors.length > 0) {
    const topFloor = floors[floors.length - 1];
    const bounds = getFloorBounds(topFloor);
    const roofBaseY = floorBaseYs[floors.length - 1] + topFloor.floorHeight;

    if (bounds) {
      const bW = bounds.maxX - bounds.minX;
      const bD = bounds.maxZ - bounds.minZ;
      const bCx = (bounds.minX + bounds.maxX) / 2;
      const bCz = (bounds.minZ + bounds.maxZ) / 2;

      // Top roof slab covering each room (plus clean roof fascia)
      for (const room of topFloor.rooms) {
        const rSlab = new THREE.Mesh(
          new THREE.BoxGeometry(room.width + 0.6, structure.slabThickness, room.depth + 0.6),
          slabMat
        );
        rSlab.position.set(
          room.x + room.width / 2,
          roofBaseY + structure.slabThickness / 2,
          room.z + room.depth / 2
        );
        rSlab.castShadow = true;
        rSlab.receiveShadow = true;
        plotGroup.add(rSlab);
      }

      const terraceY = roofBaseY + structure.slabThickness;

      if (elevation.roofType === 'flat-parapet' || elevation.roofType === 'pergola') {
        const pH = elevation.parapetHeight;
        const pT = 0.55;
        const pMat = extWallMat;

        // 4 Perimeter Parapet Walls
        const northP = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.6, pH, pT), pMat);
        northP.position.set(bCx, terraceY + pH / 2, bounds.minZ - 0.05);
        northP.castShadow = true;
        plotGroup.add(northP);

        const southP = new THREE.Mesh(new THREE.BoxGeometry(bW + 0.6, pH, pT), pMat);
        southP.position.set(bCx, terraceY + pH / 2, bounds.maxZ + 0.05);
        southP.castShadow = true;
        plotGroup.add(southP);

        const westP = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, bD + 0.6), pMat);
        westP.position.set(bounds.minX - 0.05, terraceY + pH / 2, bCz);
        westP.castShadow = true;
        plotGroup.add(westP);

        const eastP = new THREE.Mesh(new THREE.BoxGeometry(pT, pH, bD + 0.6), pMat);
        eastP.position.set(bounds.maxX + 0.05, terraceY + pH / 2, bCz);
        eastP.castShadow = true;
        plotGroup.add(eastP);

        // Front elevation accent coping band along parapet top
        const frontCoping = new THREE.Mesh(
          new THREE.BoxGeometry(bW + 1.0, 0.32, pT + 0.35),
          accentMat
        );
        frontCoping.position.set(bCx, terraceY + pH + 0.14, bounds.maxZ + 0.05);
        plotGroup.add(frontCoping);

        // Modern Architectural Pergola beams on front terrace
        if (elevation.roofType === 'pergola') {
          const pergH = 8.5;
          const pergD = Math.min(10, bD * 0.38);
          const pergW = bW * 0.72;
          const pergZ = bounds.maxZ - pergD / 2;

          // Side portal frames
          for (const side of [-1, 1]) {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, pergH, 0.9), accentMat);
            col.position.set(bCx + side * (pergW / 2), terraceY + pergH / 2, bounds.maxZ - 0.4);
            col.castShadow = true;
            plotGroup.add(col);
          }
          const frontBeam = new THREE.Mesh(new THREE.BoxGeometry(pergW + 1.4, 0.9, 1.0), accentMat);
          frontBeam.position.set(bCx, terraceY + pergH, bounds.maxZ - 0.4);
          frontBeam.castShadow = true;
          plotGroup.add(frontBeam);

          const rafters = 9;
          for (let i = 0; i < rafters; i++) {
            const rx = bCx - pergW / 2 + (pergW * i) / (rafters - 1);
            const rafter = new THREE.Mesh(
              new THREE.BoxGeometry(0.32, 0.65, pergD + 1.4),
              trimMat
            );
            rafter.position.set(rx, terraceY + pergH + 0.15, pergZ);
            rafter.castShadow = true;
            plotGroup.add(rafter);
          }
        }

        // Optional Staircase Mumty (Terrace Headroom Tower)
        if (elevation.showMumty) {
          const refStair =
            topFloor.stairs[0] ?? (floors.length > 1 ? floors[floors.length - 2].stairs[0] : null);
          const mW = refStair ? Math.max(8, refStair.width + 1.5) : 9;
          const mD = refStair ? Math.max(9, refStair.length + 1.5) : 10;
          const mH = 8.5;
          const mX = refStair ? refStair.x + refStair.width / 2 : bCx + bW * 0.22;
          const mZ = refStair ? refStair.z + refStair.length / 2 : bCz - bD * 0.15;

          const mumty = new THREE.Mesh(new THREE.BoxGeometry(mW, mH, mD), extWallMat);
          mumty.position.set(mX, terraceY + mH / 2, mZ);
          mumty.castShadow = true;
          mumty.receiveShadow = true;
          plotGroup.add(mumty);

          // Mumty overhang roof slab
          const mumtyRoof = new THREE.Mesh(
            new THREE.BoxGeometry(mW + 2.4, 0.55, mD + 2.4),
            accentMat
          );
          mumtyRoof.position.set(mX, terraceY + mH + 0.25, mZ);
          mumtyRoof.castShadow = true;
          plotGroup.add(mumtyRoof);

          // Terrace access door on mumty front
          const mDoor = new THREE.Mesh(
            new THREE.BoxGeometry(3.2, 6.8, 0.25),
            new THREE.MeshStandardMaterial({ color: '#5C3A21', roughness: 0.6 })
          );
          mDoor.position.set(mX, terraceY + 3.4, mZ + mD / 2 + 0.05);
          plotGroup.add(mDoor);
        }
      } else if (elevation.roofType === 'gable') {
        const overhang = elevation.roofOverhang;
        const pitchRad = (elevation.roofPitch * Math.PI) / 180;
        const halfSpan = bW / 2 + overhang;
        const ridgeH = Math.tan(pitchRad) * halfSpan;
        const roofMat = new THREE.MeshStandardMaterial({
          color: elevation.roofColor,
          roughness: 0.68,
        });

        // Gable triangular prism extruded along Z
        const gableShape = new THREE.Shape();
        gableShape.moveTo(-bW / 2, 0);
        gableShape.lineTo(bW / 2, 0);
        gableShape.lineTo(0, ridgeH * 0.92);
        gableShape.closePath();
        const gableGeom = new THREE.ExtrudeGeometry(gableShape, {
          depth: bD,
          bevelEnabled: false,
        });
        const gableMesh = new THREE.Mesh(gableGeom, extWallMat);
        gableMesh.position.set(bCx, terraceY, bounds.minZ);
        gableMesh.castShadow = true;
        plotGroup.add(gableMesh);

        // Dual pitched roof planes
        const slopeLen = Math.hypot(halfSpan, ridgeH);
        const roofDepth = bD + overhang * 2;
        for (const side of [-1, 1]) {
          const plane = new THREE.Mesh(
            new THREE.BoxGeometry(slopeLen + 0.4, 0.42, roofDepth),
            roofMat
          );
          plane.position.set(
            bCx + side * (halfSpan / 2),
            terraceY + ridgeH / 2 + 0.1,
            bCz
          );
          plane.rotation.z = -side * pitchRad;
          plane.castShadow = true;
          plane.receiveShadow = true;
          plotGroup.add(plane);
        }
      } else if (elevation.roofType === 'hip') {
        const overhang = elevation.roofOverhang;
        const pitchRad = (elevation.roofPitch * Math.PI) / 180;
        const minSpan = Math.min(bW, bD) / 2 + overhang;
        const ridgeH = Math.max(2.5, Math.tan(pitchRad) * minSpan);
        const roofMat = new THREE.MeshStandardMaterial({
          color: elevation.roofColor,
          roughness: 0.66,
        });

        const radius = Math.hypot(bW / 2 + overhang, bD / 2 + overhang);
        const pyramid = new THREE.Mesh(
          new THREE.ConeGeometry(radius, ridgeH, 4),
          roofMat
        );
        pyramid.rotation.y = Math.PI / 4;
        const aspectX = (bW + overhang * 2) / (Math.SQRT2 * radius);
        const aspectZ = (bD + overhang * 2) / (Math.SQRT2 * radius);
        pyramid.scale.set(aspectX, 1, aspectZ);
        pyramid.position.set(bCx, terraceY + ridgeH / 2, bCz);
        pyramid.castShadow = true;
        pyramid.receiveShadow = true;
        plotGroup.add(pyramid);
      }
    }
  }

  return root;
}
