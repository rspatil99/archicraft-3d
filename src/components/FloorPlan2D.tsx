import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  DoorOpen,
  Grid3X3,
  Maximize2,
  Plus,
  Redo2,
  Square,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getRoomMeta,
  type FloorPlan,
  type HouseProject,
  type Opening,
  type Pillar,
  type Room,
  type SelectionTarget,
  type Staircase,
  type WallSide,
} from '../types/architecture';
import { formatArea, formatCompactLength, snapToGrid } from '../utils/units';

export interface FloorPlan2DHandle {
  exportPNG: () => void;
  fitView: () => void;
}

interface FloorPlan2DProps {
  project: HouseProject;
  activeFloorIndex: number;
  selection: SelectionTarget;
  onSelect: (target: SelectionTarget) => void;
  onUpdateRoom: (roomId: string, patch: Partial<Room>, commit?: boolean) => void;
  onUpdateOpening: (openingId: string, patch: Partial<Opening>, commit?: boolean) => void;
  onUpdateStair: (stairId: string, patch: Partial<Staircase>, commit?: boolean) => void;
  onUpdatePillar: (pillarId: string, patch: Partial<Pillar>, commit?: boolean) => void;
  onQuickAddRoom: () => void;
  onQuickAddOpening: (kind: 'door' | 'window') => void;
  onQuickAddStair: () => void;
  onQuickAddPillar: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
}

type ResizeHandle = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

type DragState =
  | {
      mode: 'pan';
      startClientX: number;
      startClientY: number;
      startPanX: number;
      startPanY: number;
    }
  | {
      mode: 'move-room';
      roomId: string;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
    }
  | {
      mode: 'resize-room';
      roomId: string;
      handle: ResizeHandle;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
      origW: number;
      origD: number;
    }
  | {
      mode: 'move-stair';
      stairId: string;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
    }
  | {
      mode: 'move-pillar';
      pillarId: string;
      startWorldX: number;
      startWorldZ: number;
      origX: number;
      origZ: number;
    }
  | {
      mode: 'slide-opening';
      openingId: string;
      room: Room;
      wall: WallSide;
    };

function getOpeningCenter(room: Room, opening: Opening): { x: number; z: number } {
  switch (opening.wall) {
    case 'north':
      return { x: room.x + room.width * opening.offsetRatio, z: room.z };
    case 'south':
      return { x: room.x + room.width * opening.offsetRatio, z: room.z + room.depth };
    case 'west':
      return { x: room.x, z: room.z + room.depth * opening.offsetRatio };
    case 'east':
      return { x: room.x + room.width, z: room.z + room.depth * opening.offsetRatio };
  }
}

export const FloorPlan2D = forwardRef<FloorPlan2DHandle, FloorPlan2DProps>(
  function FloorPlan2D(
    {
      project,
      activeFloorIndex,
      selection,
      onSelect,
      onUpdateRoom,
      onUpdateOpening,
      onUpdateStair,
      onUpdatePillar,
      onQuickAddRoom,
      onQuickAddOpening,
      onQuickAddStair,
      onQuickAddPillar,
      onUndo,
      onRedo,
      canUndo,
      canRedo,
    },
    ref
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);

    const [zoom, setZoom] = useState(14); // pixels per foot
    const [pan, setPan] = useState({ x: 80, y: 60 });
    const [showGrid, setShowGrid] = useState(true);
    const [canvasSize, setCanvasSize] = useState({ width: 640, height: 480 });
    const dragRef = useRef<DragState | null>(null);
    const hasFittedRef = useRef(false);

    const floor: FloorPlan = project.floors[activeFloorIndex] ?? project.floors[0];
    const floorBelow: FloorPlan | null =
      activeFloorIndex > 0 ? project.floors[activeFloorIndex - 1] : null;

    const fitView = useCallback(() => {
      const { width, height } = canvasSize;
      if (width < 40 || height < 40) return;
      const padX = 76;
      const padY = 86;
      const scaleX = (width - padX * 2) / Math.max(10, project.structure.plotWidth);
      const scaleY = (height - padY * 2) / Math.max(10, project.structure.plotDepth);
      const nextZoom = Math.max(6, Math.min(28, Math.min(scaleX, scaleY)));
      const plotPxW = project.structure.plotWidth * nextZoom;
      const plotPxH = project.structure.plotDepth * nextZoom;
      setZoom(nextZoom);
      setPan({
        x: (width - plotPxW) / 2,
        y: (height - plotPxH) / 2 + 6,
      });
    }, [canvasSize, project.structure.plotDepth, project.structure.plotWidth]);

    useEffect(() => {
      const el = containerRef.current;
      if (!el) return;
      const observer = new ResizeObserver((entries) => {
        for (const entry of entries) {
          const { width, height } = entry.contentRect;
          if (width > 0 && height > 0) {
            setCanvasSize({ width: Math.floor(width), height: Math.floor(height) });
          }
        }
      });
      observer.observe(el);
      return () => observer.disconnect();
    }, []);

    useEffect(() => {
      if (!hasFittedRef.current && canvasSize.width > 100 && canvasSize.height > 100) {
        hasFittedRef.current = true;
        fitView();
      }
    }, [canvasSize, fitView]);

    useEffect(() => {
      // Re-fit when switching to a different project ID
      hasFittedRef.current = false;
    }, [project.id]);

    useImperativeHandle(
      ref,
      () => ({
        fitView,
        exportPNG: () => {
          const canvas = canvasRef.current;
          if (!canvas) return;
          const link = document.createElement('a');
          link.download = `${project.name.replace(/\s+/g, '_')}_${floor.name.replace(/\s+/g, '_')}_2D.png`;
          link.href = canvas.toDataURL('image/png');
          link.click();
        },
      }),
      [fitView, floor.name, project.name]
    );

    const worldToScreen = useCallback(
      (wx: number, wz: number) => ({
        sx: pan.x + wx * zoom,
        sy: pan.y + wz * zoom,
      }),
      [pan, zoom]
    );

    const screenToWorld = useCallback(
      (sx: number, sy: number) => ({
        wx: (sx - pan.x) / zoom,
        wz: (sy - pan.y) / zoom,
      }),
      [pan, zoom]
    );

    const getResizeHandles = useCallback(
      (room: Room): { id: ResizeHandle; sx: number; sy: number }[] => {
        const tl = worldToScreen(room.x, room.z);
        const br = worldToScreen(room.x + room.width, room.z + room.depth);
        const mx = (tl.sx + br.sx) / 2;
        const my = (tl.sy + br.sy) / 2;
        return [
          { id: 'nw', sx: tl.sx, sy: tl.sy },
          { id: 'n', sx: mx, sy: tl.sy },
          { id: 'ne', sx: br.sx, sy: tl.sy },
          { id: 'e', sx: br.sx, sy: my },
          { id: 'se', sx: br.sx, sy: br.sy },
          { id: 's', sx: mx, sy: br.sy },
          { id: 'sw', sx: tl.sx, sy: br.sy },
          { id: 'w', sx: tl.sx, sy: my },
        ];
      },
      [worldToScreen]
    );

    // Draw 2D Blueprint Canvas
    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(canvasSize.width * dpr));
      canvas.height = Math.max(1, Math.floor(canvasSize.height * dpr));
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Drafting paper background
      ctx.fillStyle = '#FBF9F4';
      ctx.fillRect(0, 0, canvasSize.width, canvasSize.height);

      const { plotWidth, plotDepth } = project.structure;
      const plotTL = worldToScreen(0, 0);
      const plotWpx = plotWidth * zoom;
      const plotHpx = plotDepth * zoom;

      // Subtle architectural grid
      if (showGrid) {
        const startX = Math.floor(-pan.x / zoom) - 2;
        const endX = Math.ceil((canvasSize.width - pan.x) / zoom) + 2;
        const startZ = Math.floor(-pan.y / zoom) - 2;
        const endZ = Math.ceil((canvasSize.height - pan.y) / zoom) + 2;

        for (let gx = startX; gx <= endX; gx++) {
          const sx = pan.x + gx * zoom;
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx, canvasSize.height);
          ctx.strokeStyle = gx % 5 === 0 ? 'rgba(30, 107, 123, 0.11)' : 'rgba(30, 107, 123, 0.045)';
          ctx.lineWidth = gx % 5 === 0 ? 1 : 0.75;
          ctx.stroke();
        }
        for (let gz = startZ; gz <= endZ; gz++) {
          const sy = pan.y + gz * zoom;
          ctx.beginPath();
          ctx.moveTo(0, sy);
          ctx.lineTo(canvasSize.width, sy);
          ctx.strokeStyle = gz % 5 === 0 ? 'rgba(30, 107, 123, 0.11)' : 'rgba(30, 107, 123, 0.045)';
          ctx.lineWidth = gz % 5 === 0 ? 1 : 0.75;
          ctx.stroke();
        }
      }

      // Plot fill & boundary
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(plotTL.sx, plotTL.sy, plotWpx, plotHpx);

      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = '#6C757D';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(plotTL.sx, plotTL.sy, plotWpx, plotHpx);
      ctx.restore();

      // Plot outer dimension callouts
      ctx.fillStyle = '#4B5563';
      ctx.font = '600 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        `PLOT WIDTH: ${formatCompactLength(plotWidth, project.unitSystem)}`,
        plotTL.sx + plotWpx / 2,
        plotTL.sy - 12
      );

      ctx.save();
      ctx.translate(plotTL.sx - 16, plotTL.sy + plotHpx / 2);
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(`PLOT DEPTH: ${formatCompactLength(plotDepth, project.unitSystem)}`, 0, 0);
      ctx.restore();

      // Road / Front Elevation side indicator (South)
      ctx.fillStyle = 'rgba(200, 90, 50, 0.12)';
      ctx.fillRect(plotTL.sx, plotTL.sy + plotHpx + 4, plotWpx, 20);
      ctx.fillStyle = '#A84824';
      ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('FRONT ELEVATION / ROAD SIDE (SOUTH)', plotTL.sx + plotWpx / 2, plotTL.sy + plotHpx + 18);

      // Onion-skin ghost of floor below for vertical alignment
      if (floorBelow) {
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(130, 138, 148, 0.45)';
        ctx.lineWidth = 1.25;
        for (const r of floorBelow.rooms) {
          const p = worldToScreen(r.x, r.z);
          ctx.strokeRect(p.sx, p.sy, r.width * zoom, r.depth * zoom);
        }
        ctx.restore();
      }

      // Draw rooms
      for (const room of floor.rooms) {
        const meta = getRoomMeta(room.type);
        const tl = worldToScreen(room.x, room.z);
        const wPx = room.width * zoom;
        const hPx = room.depth * zoom;
        const isSelected = selection?.kind === 'room' && selection.id === room.id;

        // Room fill
        ctx.fillStyle = meta.blueprintFill;
        ctx.fillRect(tl.sx, tl.sy, wPx, hPx);

        if (isSelected) {
          ctx.fillStyle = 'rgba(30, 107, 123, 0.11)';
          ctx.fillRect(tl.sx, tl.sy, wPx, hPx);
        }

        // Subtle hatch for open spaces (balcony / porch / parking)
        if (room.isOpenSpace) {
          ctx.save();
          ctx.beginPath();
          ctx.rect(tl.sx, tl.sy, wPx, hPx);
          ctx.clip();
          ctx.strokeStyle = 'rgba(30, 107, 123, 0.12)';
          ctx.lineWidth = 1;
          for (let d = -hPx; d < wPx + hPx; d += 12) {
            ctx.beginPath();
            ctx.moveTo(tl.sx + d, tl.sy);
            ctx.lineTo(tl.sx + d - hPx, tl.sy + hPx);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Draw walls per side (solid wall vs dashed open railing side)
        const wallSides: {
          side: WallSide;
          x1: number;
          y1: number;
          x2: number;
          y2: number;
        }[] = [
          { side: 'north', x1: tl.sx, y1: tl.sy, x2: tl.sx + wPx, y2: tl.sy },
          { side: 'south', x1: tl.sx, y1: tl.sy + hPx, x2: tl.sx + wPx, y2: tl.sy + hPx },
          { side: 'west', x1: tl.sx, y1: tl.sy, x2: tl.sx, y2: tl.sy + hPx },
          { side: 'east', x1: tl.sx + wPx, y1: tl.sy, x2: tl.sx + wPx, y2: tl.sy + hPx },
        ];

        for (const ws of wallSides) {
          const isOpen = room.isOpenSpace && room.openSides.includes(ws.side);
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(ws.x1, ws.y1);
          ctx.lineTo(ws.x2, ws.y2);
          if (isOpen) {
            ctx.setLineDash([5, 4]);
            ctx.strokeStyle = isSelected ? '#1E6B7B' : '#6A838A';
            ctx.lineWidth = 2;
          } else {
            ctx.strokeStyle = isSelected ? '#1E6B7B' : '#1F242B';
            ctx.lineWidth = Math.max(2.5, project.structure.exteriorWallThickness * zoom * 0.45);
            ctx.lineCap = 'square';
          }
          ctx.stroke();
          ctx.restore();
        }

        // Open space pillars preview
        if (room.isOpenSpace && room.hasPillars) {
          const pSize = Math.max(5, 0.8 * zoom);
          const corners = [
            { x: tl.sx, y: tl.sy },
            { x: tl.sx + wPx, y: tl.sy },
            { x: tl.sx, y: tl.sy + hPx },
            { x: tl.sx + wPx, y: tl.sy + hPx },
          ];
          ctx.fillStyle = '#36393F';
          for (const c of corners) {
            ctx.fillRect(c.x - pSize / 2, c.y - pSize / 2, pSize, pSize);
          }
        }

        // Room label, dimensions & area (offset slightly if staircase sits inside room)
        if (wPx > 36 && hPx > 24) {
          const hasStairInside = floor.stairs.some(
            (st) =>
              st.x < room.x + room.width &&
              st.x + st.width > room.x &&
              st.z < room.z + room.depth &&
              st.z + st.length > room.z
          );
          const cx = tl.sx + wPx / 2;
          const cy = hasStairInside ? tl.sy + 18 : tl.sy + hPx / 2;

          if (hasStairInside) {
            ctx.fillStyle = 'rgba(255,255,255,0.88)';
            ctx.fillRect(cx - Math.min(wPx - 8, 92) / 2, cy - 13, Math.min(wPx - 8, 92), 26);
          }

          ctx.textAlign = 'center';
          ctx.fillStyle = '#181C20';
          ctx.font = `700 ${Math.min(13, Math.max(9.5, zoom * 0.8))}px "Plus Jakarta Sans", sans-serif`;
          ctx.fillText(room.name, cx, cy - 4, wPx - 10);

          ctx.fillStyle = '#4B5563';
          ctx.font = `500 ${Math.min(10.5, Math.max(8.5, zoom * 0.66))}px "JetBrains Mono", monospace`;
          const dimText = `${formatCompactLength(room.width, project.unitSystem)} × ${formatCompactLength(
            room.depth,
            project.unitSystem
          )}`;
          ctx.fillText(dimText, cx, cy + 9, wPx - 8);

          if (hPx > 46 && !hasStairInside) {
            ctx.fillStyle = '#1E6B7B';
            ctx.font = `600 ${Math.min(9.5, Math.max(8, zoom * 0.6))}px "JetBrains Mono", monospace`;
            ctx.fillText(formatArea(room.width * room.depth, project.unitSystem), cx, cy + 21, wPx - 8);
          }
        }
      }

      // Draw staircases
      for (const stair of floor.stairs) {
        const tl = worldToScreen(stair.x, stair.z);
        const wPx = stair.width * zoom;
        const hPx = stair.length * zoom;
        const isSelected = selection?.kind === 'stair' && selection.id === stair.id;

        ctx.save();
        ctx.translate(tl.sx + wPx / 2, tl.sy + hPx / 2);
        ctx.rotate((stair.rotation * Math.PI) / 180);

        ctx.fillStyle = isSelected ? 'rgba(200, 90, 50, 0.22)' : 'rgba(200, 90, 50, 0.12)';
        ctx.strokeStyle = isSelected ? '#C85A32' : '#8C4426';
        ctx.lineWidth = isSelected ? 2.2 : 1.4;

        if (stair.type === 'spiral') {
          const r = Math.min(wPx, hPx) / 2;
          ctx.beginPath();
          ctx.arc(0, 0, r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Spokes
          const steps = 12;
          for (let i = 0; i < steps; i++) {
            const a = (i / steps) * Math.PI * 2;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(4, r * 0.18), 0, Math.PI * 2);
          ctx.fillStyle = '#8C4426';
          ctx.fill();
        } else {
          ctx.fillRect(-wPx / 2, -hPx / 2, wPx, hPx);
          ctx.strokeRect(-wPx / 2, -hPx / 2, wPx, hPx);

          // Step tread lines
          const stepLines = 9;
          ctx.beginPath();
          if (stair.type === 'u-shaped') {
            // Center divider + landing
            const landingH = hPx * 0.3;
            ctx.moveTo(0, -hPx / 2 + landingH);
            ctx.lineTo(0, hPx / 2);
            ctx.moveTo(-wPx / 2, -hPx / 2 + landingH);
            ctx.lineTo(wPx / 2, -hPx / 2 + landingH);
            for (let i = 1; i <= 6; i++) {
              const y = -hPx / 2 + landingH + ((hPx - landingH) * i) / 7;
              ctx.moveTo(-wPx / 2, y);
              ctx.lineTo(wPx / 2, y);
            }
          } else if (stair.type === 'l-shaped') {
            const land = Math.min(wPx, hPx) * 0.42;
            ctx.moveTo(-wPx / 2, -hPx / 2 + land);
            ctx.lineTo(wPx / 2, -hPx / 2 + land);
            ctx.moveTo(-wPx / 2 + land, -hPx / 2);
            ctx.lineTo(-wPx / 2 + land, hPx / 2);
            for (let i = 1; i <= 5; i++) {
              const y = -hPx / 2 + land + ((hPx - land) * i) / 6;
              ctx.moveTo(-wPx / 2, y);
              ctx.lineTo(-wPx / 2 + land, y);
              const x = -wPx / 2 + land + ((wPx - land) * i) / 6;
              ctx.moveTo(x, -hPx / 2);
              ctx.lineTo(x, -hPx / 2 + land);
            }
          } else {
            for (let i = 1; i < stepLines; i++) {
              const y = -hPx / 2 + (hPx * i) / stepLines;
              ctx.moveTo(-wPx / 2, y);
              ctx.lineTo(wPx / 2, y);
            }
          }
          ctx.stroke();

          // UP directional arrow
          ctx.fillStyle = '#8C4426';
          ctx.font = '700 9px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('UP ↑', 0, 3);
        }

        ctx.restore();
      }

      // Draw doors & windows on room walls
      for (const opening of floor.openings) {
        const room = floor.rooms.find((r) => r.id === opening.roomId);
        if (!room) continue;
        const center = getOpeningCenter(room, opening);
        const sc = worldToScreen(center.x, center.z);
        const lenPx = opening.width * zoom;
        const isHorizontal = opening.wall === 'north' || opening.wall === 'south';
        const isSelected = selection?.kind === 'opening' && selection.id === opening.id;

        ctx.save();
        ctx.translate(sc.sx, sc.sy);
        if (!isHorizontal) ctx.rotate(Math.PI / 2);

        // Erase wall gap cleanly
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(-lenPx / 2, -4, lenPx, 8);

        if (opening.kind === 'door') {
          ctx.strokeStyle = isSelected ? '#C85A32' : '#8A4F2B';
          ctx.lineWidth = isSelected ? 2.4 : 1.7;

          if (opening.style === 'sliding-glass') {
            ctx.strokeRect(-lenPx / 2, -3, lenPx, 6);
            ctx.beginPath();
            ctx.moveTo(-lenPx / 2, -1);
            ctx.lineTo(lenPx * 0.1, -1);
            ctx.moveTo(-lenPx * 0.1, 1);
            ctx.lineTo(lenPx / 2, 1);
            ctx.stroke();
          } else if (opening.style === 'archway') {
            ctx.setLineDash([4, 3]);
            ctx.beginPath();
            ctx.moveTo(-lenPx / 2, 0);
            ctx.lineTo(lenPx / 2, 0);
            ctx.stroke();
          } else if (opening.style === 'main-double') {
            const half = lenPx / 2;
            const dir = opening.wall === 'south' || opening.wall === 'east' ? -1 : 1;
            ctx.beginPath();
            ctx.moveTo(-half, 0);
            ctx.lineTo(-half, dir * half);
            ctx.arc(-half, 0, half, dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0, dir > 0);
            ctx.moveTo(half, 0);
            ctx.lineTo(half, dir * half);
            ctx.arc(half, 0, half, dir > 0 ? Math.PI / 2 : -Math.PI / 2, Math.PI, dir < 0);
            ctx.stroke();
          } else {
            const dir = opening.wall === 'south' || opening.wall === 'east' ? -1 : 1;
            ctx.beginPath();
            ctx.moveTo(-lenPx / 2, 0);
            ctx.lineTo(-lenPx / 2, dir * lenPx);
            ctx.arc(
              -lenPx / 2,
              0,
              lenPx,
              dir > 0 ? Math.PI / 2 : -Math.PI / 2,
              0,
              dir > 0
            );
            ctx.stroke();
          }
        } else {
          // Architectural Window glazing symbol
          ctx.fillStyle = isSelected ? '#D7EEF4' : '#E3F2F6';
          ctx.strokeStyle = isSelected ? '#C85A32' : '#1E6B7B';
          ctx.lineWidth = isSelected ? 2.2 : 1.5;
          ctx.fillRect(-lenPx / 2, -3.5, lenPx, 7);
          ctx.strokeRect(-lenPx / 2, -3.5, lenPx, 7);
          ctx.beginPath();
          ctx.moveTo(-lenPx / 2, 0);
          ctx.lineTo(lenPx / 2, 0);
          ctx.stroke();
        }

        if (isSelected) {
          ctx.fillStyle = '#C85A32';
          ctx.beginPath();
          ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
          ctx.fill();
        }

        ctx.restore();
      }

      // Draw custom free-standing pillars
      for (const pillar of floor.pillars) {
        const p = worldToScreen(pillar.x, pillar.z);
        const s = Math.max(8, pillar.size * zoom);
        const isSelected = selection?.kind === 'pillar' && selection.id === pillar.id;
        ctx.save();
        ctx.fillStyle = isSelected ? '#C85A32' : '#36393F';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        if (pillar.shape === 'round') {
          ctx.beginPath();
          ctx.arc(p.sx, p.sy, s / 2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillRect(p.sx - s / 2, p.sy - s / 2, s, s);
          ctx.strokeRect(p.sx - s / 2, p.sy - s / 2, s, s);
        }
        ctx.restore();
      }

      // Draw resize handles on selected room
      if (selection?.kind === 'room') {
        const room = floor.rooms.find((r) => r.id === selection.id);
        if (room) {
          const handles = getResizeHandles(room);
          for (const h of handles) {
            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = '#1E6B7B';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(h.sx, h.sy, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      // Architectural North Compass (positioned cleanly below top-right toolbar)
      const cx = canvasSize.width - 30;
      const cy = 68;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#D5D0C5';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#C85A32';
      ctx.beginPath();
      ctx.moveTo(0, -12);
      ctx.lineTo(4.5, 2);
      ctx.lineTo(0, -1);
      ctx.lineTo(-4.5, 2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2C3238';
      ctx.font = '700 8px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('N', 0, 13);
      ctx.restore();

      ctx.restore();
    }, [
      canvasSize,
      floor,
      floorBelow,
      getResizeHandles,
      pan,
      project.structure,
      project.unitSystem,
      selection,
      showGrid,
      worldToScreen,
      zoom,
    ]);

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const { wx, wz } = screenToWorld(sx, sy);

      e.currentTarget.setPointerCapture(e.pointerId);

      // 1. Check resize handles of currently selected room first
      if (selection?.kind === 'room') {
        const room = floor.rooms.find((r) => r.id === selection.id);
        if (room) {
          const handles = getResizeHandles(room);
          for (const h of handles) {
            if (Math.hypot(sx - h.sx, sy - h.sy) <= 12) {
              dragRef.current = {
                mode: 'resize-room',
                roomId: room.id,
                handle: h.id,
                startWorldX: wx,
                startWorldZ: wz,
                origX: room.x,
                origZ: room.z,
                origW: room.width,
                origD: room.depth,
              };
              return;
            }
          }
        }
      }

      // 2. Check openings (doors & windows)
      for (let i = floor.openings.length - 1; i >= 0; i--) {
        const op = floor.openings[i];
        const room = floor.rooms.find((r) => r.id === op.roomId);
        if (!room) continue;
        const center = getOpeningCenter(room, op);
        const sc = worldToScreen(center.x, center.z);
        const hitRadius = Math.max(14, (op.width * zoom) / 2);
        const dx = Math.abs(sx - sc.sx);
        const dy = Math.abs(sy - sc.sy);
        const isHoriz = op.wall === 'north' || op.wall === 'south';
        if ((isHoriz && dx <= hitRadius && dy <= 12) || (!isHoriz && dy <= hitRadius && dx <= 12)) {
          onSelect({ kind: 'opening', id: op.id });
          dragRef.current = {
            mode: 'slide-opening',
            openingId: op.id,
            room,
            wall: op.wall,
          };
          return;
        }
      }

      // 3. Check pillars
      for (let i = floor.pillars.length - 1; i >= 0; i--) {
        const p = floor.pillars[i];
        const sc = worldToScreen(p.x, p.z);
        if (Math.hypot(sx - sc.sx, sy - sc.sy) <= Math.max(12, p.size * zoom)) {
          onSelect({ kind: 'pillar', id: p.id });
          dragRef.current = {
            mode: 'move-pillar',
            pillarId: p.id,
            startWorldX: wx,
            startWorldZ: wz,
            origX: p.x,
            origZ: p.z,
          };
          return;
        }
      }

      // 4. Check staircases
      for (let i = floor.stairs.length - 1; i >= 0; i--) {
        const st = floor.stairs[i];
        if (wx >= st.x && wx <= st.x + st.width && wz >= st.z && wz <= st.z + st.length) {
          onSelect({ kind: 'stair', id: st.id });
          dragRef.current = {
            mode: 'move-stair',
            stairId: st.id,
            startWorldX: wx,
            startWorldZ: wz,
            origX: st.x,
            origZ: st.z,
          };
          return;
        }
      }

      // 5. Check rooms (topmost first)
      for (let i = floor.rooms.length - 1; i >= 0; i--) {
        const r = floor.rooms[i];
        if (wx >= r.x && wx <= r.x + r.width && wz >= r.z && wz <= r.z + r.depth) {
          onSelect({ kind: 'room', id: r.id });
          dragRef.current = {
            mode: 'move-room',
            roomId: r.id,
            startWorldX: wx,
            startWorldZ: wz,
            origX: r.x,
            origZ: r.z,
          };
          return;
        }
      }

      // 6. Otherwise pan canvas & clear selection
      onSelect(null);
      dragRef.current = {
        mode: 'pan',
        startClientX: e.clientX,
        startClientY: e.clientY,
        startPanX: pan.x,
        startPanY: pan.y,
      };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
      const drag = dragRef.current;
      if (!drag) return;

      const rect = e.currentTarget.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const { wx, wz } = screenToWorld(sx, sy);

      if (drag.mode === 'pan') {
        setPan({
          x: drag.startPanX + (e.clientX - drag.startClientX),
          y: drag.startPanY + (e.clientY - drag.startClientY),
        });
        return;
      }

      if (drag.mode === 'move-room') {
        const nx = snapToGrid(drag.origX + (wx - drag.startWorldX), 0.5);
        const nz = snapToGrid(drag.origZ + (wz - drag.startWorldZ), 0.5);
        onUpdateRoom(drag.roomId, { x: nx, z: nz }, false);
        return;
      }

      if (drag.mode === 'resize-room') {
        const dx = wx - drag.startWorldX;
        const dz = wz - drag.startWorldZ;
        let x = drag.origX;
        let z = drag.origZ;
        let width = drag.origW;
        let depth = drag.origD;
        const minSize = 3;

        if (drag.handle.includes('e')) {
          width = Math.max(minSize, snapToGrid(drag.origW + dx, 0.5));
        }
        if (drag.handle.includes('s')) {
          depth = Math.max(minSize, snapToGrid(drag.origD + dz, 0.5));
        }
        if (drag.handle.includes('w')) {
          const right = drag.origX + drag.origW;
          x = Math.min(right - minSize, snapToGrid(drag.origX + dx, 0.5));
          width = right - x;
        }
        if (drag.handle.includes('n')) {
          const bottom = drag.origZ + drag.origD;
          z = Math.min(bottom - minSize, snapToGrid(drag.origZ + dz, 0.5));
          depth = bottom - z;
        }
        onUpdateRoom(drag.roomId, { x, z, width, depth }, false);
        return;
      }

      if (drag.mode === 'move-stair') {
        const nx = snapToGrid(drag.origX + (wx - drag.startWorldX), 0.5);
        const nz = snapToGrid(drag.origZ + (wz - drag.startWorldZ), 0.5);
        onUpdateStair(drag.stairId, { x: nx, z: nz }, false);
        return;
      }

      if (drag.mode === 'move-pillar') {
        const nx = snapToGrid(drag.origX + (wx - drag.startWorldX), 0.5);
        const nz = snapToGrid(drag.origZ + (wz - drag.startWorldZ), 0.5);
        onUpdatePillar(drag.pillarId, { x: nx, z: nz }, false);
        return;
      }

      if (drag.mode === 'slide-opening') {
        const { room, wall } = drag;
        const raw =
          wall === 'north' || wall === 'south'
            ? (wx - room.x) / Math.max(1, room.width)
            : (wz - room.z) / Math.max(1, room.depth);
        const clamped = Math.max(0.14, Math.min(0.86, Number(raw.toFixed(2))));
        onUpdateOpening(drag.openingId, { offsetRatio: clamped }, false);
      }
    };

    const handlePointerUp = () => {
      if (dragRef.current && dragRef.current.mode !== 'pan') {
        // Trigger commit snapshot for undo history
        if (dragRef.current.mode === 'move-room' || dragRef.current.mode === 'resize-room') {
          onUpdateRoom(dragRef.current.roomId, {}, true);
        } else if (dragRef.current.mode === 'move-stair') {
          onUpdateStair(dragRef.current.stairId, {}, true);
        } else if (dragRef.current.mode === 'move-pillar') {
          onUpdatePillar(dragRef.current.pillarId, {}, true);
        } else if (dragRef.current.mode === 'slide-opening') {
          onUpdateOpening(dragRef.current.openingId, {}, true);
        }
      }
      dragRef.current = null;
    };

    const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setZoom((prev) => Math.max(5, Math.min(42, Number((prev * factor).toFixed(2)))));
    };

    return (
      <div className="canvas-pane blueprint-pane" ref={containerRef}>
        <div className="pane-badge-bar">
          <span className="pane-badge">2D Blueprint · {floor.name}</span>
          <div className="pane-mini-actions">
            <button
              type="button"
              className="mini-icon-btn"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo"
            >
              <Redo2 size={14} />
            </button>
            <button
              type="button"
              className={`mini-icon-btn ${showGrid ? 'active' : ''}`}
              onClick={() => setShowGrid((g) => !g)}
              title="Toggle Drafting Grid"
            >
              <Grid3X3 size={14} />
            </button>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => setZoom((z) => Math.min(42, z * 1.18))}
              title="Zoom In"
            >
              <ZoomIn size={14} />
            </button>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={() => setZoom((z) => Math.max(5, z * 0.84))}
              title="Zoom Out"
            >
              <ZoomOut size={14} />
            </button>
            <button
              type="button"
              className="mini-icon-btn"
              onClick={fitView}
              title="Fit Plot to View"
            >
              <Maximize2 size={14} />
            </button>
          </div>
        </div>

        <canvas
          ref={canvasRef}
          className="blueprint-canvas"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onWheel={handleWheel}
        />

        <div className="canvas-quick-dock" role="toolbar" aria-label="2D quick add tools">
          <button type="button" className="dock-btn primary" onClick={onQuickAddRoom}>
            <Plus size={14} />
            <span>Room</span>
          </button>
          <button
            type="button"
            className="dock-btn"
            onClick={() => onQuickAddOpening('door')}
          >
            <DoorOpen size={14} />
            <span>Door</span>
          </button>
          <button
            type="button"
            className="dock-btn"
            onClick={() => onQuickAddOpening('window')}
          >
            <Square size={14} />
            <span>Window</span>
          </button>
          <button type="button" className="dock-btn" onClick={onQuickAddStair}>
            <Plus size={14} />
            <span>Stairs</span>
          </button>
          <button type="button" className="dock-btn" onClick={onQuickAddPillar}>
            <Plus size={14} />
            <span>Pillar</span>
          </button>
        </div>
      </div>
    );
  }
);
