import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import {
  Compass,
  Eye,
  Footprints,
  Layers,
  Sun,
} from 'lucide-react';
import type {
  CameraPreset,
  CutawayMode,
  HouseProject,
  SelectionTarget,
} from '../types/architecture';
import { buildHouseSceneGroup } from '../engine/houseBuilder';
import { downloadBlob } from '../utils/storage';

export interface Viewport3DHandle {
  exportGLB: () => void;
  exportOBJ: () => void;
  capturePNG: () => void;
  setPreset: (preset: CameraPreset) => void;
}

interface Viewport3DProps {
  project: HouseProject;
  activeFloorIndex: number;
  selection: SelectionTarget;
  onChangeCutaway: (mode: CutawayMode) => void;
  onChangeSunHour: (hour: number) => void;
}

export const Viewport3D = forwardRef<Viewport3DHandle, Viewport3DProps>(function Viewport3D(
  { project, activeFloorIndex, selection, onChangeCutaway, onChangeSunHour },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const perspCamRef = useRef<THREE.PerspectiveCamera | null>(null);
  const orthoCamRef = useRef<THREE.OrthographicCamera | null>(null);
  const activeCamRef = useRef<THREE.Camera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const houseGroupRef = useRef<THREE.Group | null>(null);
  const sunLightRef = useRef<THREE.DirectionalLight | null>(null);
  const hemiLightRef = useRef<THREE.HemisphereLight | null>(null);
  const ambientLightRef = useRef<THREE.AmbientLight | null>(null);

  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('orbit');
  const [useOrtho, setUseOrtho] = useState(false);

  // First-person walkthrough state
  const walkStateRef = useRef({
    active: false,
    yaw: 0,
    pitch: 0,
    keys: new Set<string>(),
    joyX: 0,
    joyY: 0,
    lookPointerId: -1,
    lastLookX: 0,
    lastLookY: 0,
  });

  const applyCameraPreset = useCallback(
    (preset: CameraPreset, forceOrtho?: boolean) => {
      const persp = perspCamRef.current;
      const ortho = orthoCamRef.current;
      const controls = controlsRef.current;
      if (!persp || !ortho || !controls) return;

      const maxDim = Math.max(project.structure.plotWidth, project.structure.plotDepth, 32);
      const totalH =
        project.structure.plinthHeight +
        project.floors.reduce((acc, f) => acc + f.floorHeight + project.structure.slabThickness, 0);
      const targetY = Math.max(6, totalH * 0.42);
      const dist = maxDim * 1.55;

      const wantOrtho =
        forceOrtho !== undefined
          ? forceOrtho
          : preset === 'front' || preset === 'back' || preset === 'left' || preset === 'right' || preset === 'top';

      setCameraPreset(preset);
      setUseOrtho(wantOrtho);

      if (preset === 'walkthrough') {
        walkStateRef.current.active = true;
        walkStateRef.current.yaw = 0;
        walkStateRef.current.pitch = 0;
        controls.enabled = false;
        activeCamRef.current = persp;

        const floorY =
          project.structure.plinthHeight +
          project.floors
            .slice(0, activeFloorIndex)
            .reduce((acc, f) => acc + f.floorHeight + project.structure.slabThickness, 0);

        const activeFl = project.floors[activeFloorIndex] ?? project.floors[0];
        const spawnRoom =
          activeFl?.rooms.find((r) => r.type === 'living') ??
          activeFl?.rooms.find((r) => !r.isOpenSpace) ??
          activeFl?.rooms[0];

        if (spawnRoom) {
          const rx = spawnRoom.x + spawnRoom.width / 2 - project.structure.plotWidth / 2;
          const rz = spawnRoom.z + spawnRoom.depth - 2.2 - project.structure.plotDepth / 2;
          persp.position.set(rx, floorY + 5.6, rz);
        } else {
          persp.position.set(0, floorY + 5.6, 0);
        }
        persp.rotation.order = 'YXZ';
        persp.rotation.set(0, 0, 0);
        return;
      }

      if (preset === 'interior') {
        onChangeCutaway('active-only');
      }

      walkStateRef.current.active = false;
      controls.enabled = true;

      const activeFloorY =
        project.structure.plinthHeight +
        project.floors
          .slice(0, activeFloorIndex)
          .reduce((acc, f) => acc + f.floorHeight + project.structure.slabThickness, 0);

      let pos = new THREE.Vector3(dist * 0.72, totalH * 0.95 + 14, dist * 0.85);
      if (preset === 'interior') pos = new THREE.Vector3(maxDim * 0.62, activeFloorY + maxDim * 0.82, maxDim * 0.72);
      else if (preset === 'front') pos = new THREE.Vector3(0, targetY, dist);
      else if (preset === 'back') pos = new THREE.Vector3(0, targetY, -dist);
      else if (preset === 'left') pos = new THREE.Vector3(-dist, targetY, 0);
      else if (preset === 'right') pos = new THREE.Vector3(dist, targetY, 0);
      else if (preset === 'top') pos = new THREE.Vector3(0, dist * 1.35, 0.01);

      persp.position.copy(pos);
      ortho.position.copy(pos);
      const fitHeight = totalH + 16;
      const fitWidth = maxDim + 16;
      const aspect = mountRef.current
        ? Math.max(0.5, mountRef.current.clientWidth / Math.max(1, mountRef.current.clientHeight))
        : 1;
      const zoomByH = 36 / Math.max(24, fitHeight);
      const zoomByW = (36 * aspect) / Math.max(24, fitWidth);
      ortho.zoom = Math.max(0.45, Math.min(1.05, Math.min(zoomByH, zoomByW)));
      ortho.updateProjectionMatrix();

      const cam = wantOrtho ? ortho : persp;
      activeCamRef.current = cam;
      controls.object = cam;
      controls.target.set(
        0,
        preset === 'interior' ? activeFloorY + 3.5 : Math.max(8, totalH * 0.48),
        0
      );
      controls.update();
    },
    [activeFloorIndex, onChangeCutaway, project.floors, project.structure.plinthHeight, project.structure.plotDepth, project.structure.plotWidth, project.structure.slabThickness]
  );

  useImperativeHandle(
    ref,
    () => ({
      setPreset: (preset: CameraPreset) => applyCameraPreset(preset),
      exportGLB: () => {
        if (!houseGroupRef.current) return;
        const exporter = new GLTFExporter();
        exporter.parse(
          houseGroupRef.current,
          (result) => {
            if (result instanceof ArrayBuffer) {
              const blob = new Blob([result], { type: 'model/gltf-binary' });
              downloadBlob(blob, `${project.name.replace(/\s+/g, '_')}.glb`);
            }
          },
          () => {},
          { binary: true }
        );
      },
      exportOBJ: () => {
        if (!houseGroupRef.current) return;
        const exporter = new OBJExporter();
        const text = exporter.parse(houseGroupRef.current);
        const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
        downloadBlob(blob, `${project.name.replace(/\s+/g, '_')}.obj`);
      },
      capturePNG: () => {
        const renderer = rendererRef.current;
        const scene = sceneRef.current;
        const cam = activeCamRef.current;
        if (!renderer || !scene || !cam) return;
        renderer.render(scene, cam);
        const link = document.createElement('a');
        link.download = `${project.name.replace(/\s+/g, '_')}_3D.png`;
        link.href = renderer.domElement.toDataURL('image/png');
        link.click();
      },
    }),
    [applyCameraPreset, project.name]
  );

  // Initialize Three.js WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#DCE7EE');
    scene.fog = new THREE.Fog('#DCE7EE', 130, 320);
    sceneRef.current = scene;

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    const aspect = w / h;

    const persp = new THREE.PerspectiveCamera(45, aspect, 0.25, 600);
    persp.position.set(44, 34, 52);
    perspCamRef.current = persp;

    const frustum = 36;
    const ortho = new THREE.OrthographicCamera(
      (-frustum * aspect) / 2,
      (frustum * aspect) / 2,
      frustum / 2,
      -frustum / 2,
      0.1,
      600
    );
    ortho.position.copy(persp.position);
    orthoCamRef.current = ortho;
    activeCamRef.current = persp;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(w, h);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    rendererRef.current = renderer;

    // Image-Based Lighting (IBL) for realistic glass, marble, and chrome reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    scene.environmentIntensity = 0.45;
    pmrem.dispose();

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(persp, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.maxPolarAngle = Math.PI / 2 - 0.02;
    controls.minDistance = 8;
    controls.maxDistance = 180;
    controls.target.set(0, 9, 0);
    controls.update();
    controlsRef.current = controls;

    // Advanced 3-Point Architectural Lighting (Hemisphere + Sun Key + Cool Sky Fill)
    const hemi = new THREE.HemisphereLight('#F2F8FF', '#8D8475', 0.88);
    scene.add(hemi);
    hemiLightRef.current = hemi;

    const ambient = new THREE.AmbientLight('#FFFFFF', 0.22);
    scene.add(ambient);
    ambientLightRef.current = ambient;

    const fillLight = new THREE.DirectionalLight('#CBE0F5', 0.52);
    fillLight.position.set(-40, 32, -35);
    scene.add(fillLight);

    const sun = new THREE.DirectionalLight('#FFF6E5', 2.25);
    sun.position.set(45, 55, 40);
    sun.castShadow = true;
    sun.shadow.mapSize.width = 2048;
    sun.shadow.mapSize.height = 2048;
    sun.shadow.camera.near = 10;
    sun.shadow.camera.far = 200;
    const sc = 48;
    sun.shadow.camera.left = -sc;
    sun.shadow.camera.right = sc;
    sun.shadow.camera.top = sc;
    sun.shadow.camera.bottom = -sc;
    sun.shadow.bias = -0.0005;
    scene.add(sun);
    sunLightRef.current = sun;

    // Resize observer
    const ro = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const cw = Math.max(1, Math.floor(entry.contentRect.width));
        const ch = Math.max(1, Math.floor(entry.contentRect.height));
        const asp = cw / ch;
        persp.aspect = asp;
        persp.updateProjectionMatrix();
        ortho.left = (-frustum * asp) / 2;
        ortho.right = (frustum * asp) / 2;
        ortho.top = frustum / 2;
        ortho.bottom = -frustum / 2;
        ortho.updateProjectionMatrix();
        renderer.setSize(cw, ch);
      }
    });
    ro.observe(container);

    // Keyboard listeners for walkthrough
    const onKeyDown = (e: KeyboardEvent) => {
      if (walkStateRef.current.active) {
        walkStateRef.current.keys.add(e.key.toLowerCase());
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      walkStateRef.current.keys.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    let rafId = 0;
    const clock = new THREE.Clock();
    const forwardVec = new THREE.Vector3();
    const rightVec = new THREE.Vector3();

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min(0.05, clock.getDelta());

      if (walkStateRef.current.active && perspCamRef.current) {
        const ws = walkStateRef.current;
        const speed = 15 * dt;
        const cam = perspCamRef.current;
        cam.rotation.order = 'YXZ';
        cam.rotation.y = ws.yaw;
        cam.rotation.x = ws.pitch;

        let moveF = -ws.joyY;
        let moveR = ws.joyX;
        if (ws.keys.has('w') || ws.keys.has('arrowup')) moveF += 1;
        if (ws.keys.has('s') || ws.keys.has('arrowdown')) moveF -= 1;
        if (ws.keys.has('d') || ws.keys.has('arrowright')) moveR += 1;
        if (ws.keys.has('a') || ws.keys.has('arrowleft')) moveR -= 1;

        if (moveF !== 0 || moveR !== 0) {
          forwardVec.set(-Math.sin(ws.yaw), 0, -Math.cos(ws.yaw));
          rightVec.set(Math.cos(ws.yaw), 0, -Math.sin(ws.yaw));
          cam.position.addScaledVector(forwardVec, moveF * speed);
          cam.position.addScaledVector(rightVec, moveR * speed);
        }
      } else {
        controls.update();
      }

      if (activeCamRef.current) {
        renderer.render(scene, activeCamRef.current);
      }
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  // Update Sun & Sky based on sunHour
  useEffect(() => {
    const scene = sceneRef.current;
    const sun = sunLightRef.current;
    const hemi = hemiLightRef.current;
    const ambient = ambientLightRef.current;
    if (!scene || !sun || !hemi || !ambient) return;

    const hour = project.environment.sunHour;
    const isNight = hour >= 18.5 || hour <= 6.5;
    const isGolden = (hour > 6.5 && hour < 8.5) || (hour > 16.5 && hour < 18.5);

    const t = (hour - 6) / 12; // 0 sunrise, 0.5 noon, 1 sunset
    const angle = Math.max(0.08, Math.min(Math.PI - 0.08, t * Math.PI));
    const radius = 85;
    sun.position.set(
      Math.cos(angle) * radius,
      Math.max(12, Math.sin(angle) * radius),
      42
    );
    sun.castShadow = project.environment.showShadows && !isNight;

    if (isNight) {
      scene.background = new THREE.Color('#192230');
      scene.fog = new THREE.Fog('#192230', 110, 290);
      sun.color.set('#7A99C2');
      sun.intensity = 0.45;
      hemi.intensity = 0.32;
      ambient.intensity = 0.2;
    } else if (isGolden) {
      scene.background = new THREE.Color('#E8CFC0');
      scene.fog = new THREE.Fog('#E8CFC0', 130, 320);
      sun.color.set('#FFB77C');
      sun.intensity = 1.95;
      hemi.intensity = 0.72;
      ambient.intensity = 0.25;
    } else {
      scene.background = new THREE.Color('#DCE8F0');
      scene.fog = new THREE.Fog('#DCE8F0', 140, 340);
      sun.color.set('#FFF8EB');
      sun.intensity = 2.15;
      hemi.intensity = 0.88;
      ambient.intensity = 0.28;
    }
  }, [project.environment.showShadows, project.environment.sunHour]);

  // Rebuild 3D House Geometry when project, floor, or selection changes
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (houseGroupRef.current) {
      scene.remove(houseGroupRef.current);
      houseGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
        }
      });
    }

    const houseGroup = buildHouseSceneGroup(project, activeFloorIndex, selection);
    scene.add(houseGroup);
    houseGroupRef.current = houseGroup;
  }, [project, activeFloorIndex, selection]);

  // Touch drag-to-look handler during walkthrough
  const handleWalkLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!walkStateRef.current.active) return;
    walkStateRef.current.lookPointerId = e.pointerId;
    walkStateRef.current.lastLookX = e.clientX;
    walkStateRef.current.lastLookY = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleWalkLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ws = walkStateRef.current;
    if (!ws.active || ws.lookPointerId !== e.pointerId) return;
    const dx = e.clientX - ws.lastLookX;
    const dy = e.clientY - ws.lastLookY;
    ws.lastLookX = e.clientX;
    ws.lastLookY = e.clientY;
    ws.yaw -= dx * 0.005;
    ws.pitch = Math.max(-0.85, Math.min(0.85, ws.pitch - dy * 0.004));
  };

  const handleWalkLookUp = () => {
    walkStateRef.current.lookPointerId = -1;
  };

  // Virtual touch joystick for mobile Android walkthrough
  const [joyOffset, setJoyOffset] = useState({ x: 0, y: 0 });
  const joyOriginRef = useRef<{ x: number; y: number } | null>(null);

  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyOriginRef.current) return;
    e.stopPropagation();
    const maxR = 32;
    const dx = e.clientX - joyOriginRef.current.x;
    const dy = e.clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const scale = dist > maxR ? maxR / dist : 1;
    const nx = dx * scale;
    const ny = dy * scale;
    setJoyOffset({ x: nx, y: ny });
    walkStateRef.current.joyX = nx / maxR;
    walkStateRef.current.joyY = ny / maxR;
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    joyOriginRef.current = null;
    setJoyOffset({ x: 0, y: 0 });
    walkStateRef.current.joyX = 0;
    walkStateRef.current.joyY = 0;
  };

  const formatSunLabel = (h: number) => {
    const whole = Math.floor(h);
    const mins = Math.round((h - whole) * 60);
    const suffix = whole >= 12 ? 'PM' : 'AM';
    const hr12 = whole % 12 === 0 ? 12 : whole % 12;
    return `${hr12}:${mins.toString().padStart(2, '0')} ${suffix}`;
  };

  return (
    <div className="canvas-pane viewport-3d-pane">
      {/* Top 3D camera & elevation bar */}
      <div className="pane-badge-bar viewport-top-bar">
        <div className="camera-pills" role="group" aria-label="3D and elevation camera presets">
          {(
            [
              ['orbit', '3D'],
              ['interior', 'Interior'],
              ['front', 'Front'],
              ['back', 'Back'],
              ['left', 'Left'],
              ['right', 'Right'],
              ['top', 'Top'],
              ['walkthrough', 'Walk'],
            ] as [CameraPreset, string][]
          ).map(([preset, label]) => (
            <button
              key={preset}
              type="button"
              className={`cam-pill ${cameraPreset === preset ? 'active' : ''}`}
              onClick={() => applyCameraPreset(preset)}
            >
              {preset === 'walkthrough' && <Footprints size={12} />}
              {label}
            </button>
          ))}
        </div>

        <div className="pane-mini-actions">
          {cameraPreset !== 'walkthrough' && (
            <button
              type="button"
              className={`mini-icon-btn text-btn ${useOrtho ? 'active' : ''}`}
              onClick={() => applyCameraPreset(cameraPreset, !useOrtho)}
              title="Toggle Orthographic Elevation vs Perspective"
            >
              <Compass size={13} />
              <span>{useOrtho ? 'Ortho' : 'Persp'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Three.js Canvas Mount */}
      <div
        ref={mountRef}
        className="three-mount"
        onPointerDown={handleWalkLookDown}
        onPointerMove={handleWalkLookMove}
        onPointerUp={handleWalkLookUp}
        onPointerCancel={handleWalkLookUp}
      />

      {/* Walkthrough Touch Controls & Room-Jump Overlay */}
      {cameraPreset === 'walkthrough' && (
        <div className="walkthrough-overlay">
          <div className="walk-room-bar">
            {(project.floors[activeFloorIndex] ?? project.floors[0])?.rooms.map((rm) => (
              <button
                key={rm.id}
                type="button"
                className="walk-room-chip"
                onClick={() => {
                  const persp = perspCamRef.current;
                  if (!persp) return;
                  const floorY =
                    project.structure.plinthHeight +
                    project.floors
                      .slice(0, activeFloorIndex)
                      .reduce((acc, f) => acc + f.floorHeight + project.structure.slabThickness, 0);
                  const rx = rm.x + rm.width / 2 - project.structure.plotWidth / 2;
                  const rz = rm.z + rm.depth - Math.min(2.2, rm.depth * 0.25) - project.structure.plotDepth / 2;
                  persp.position.set(rx, floorY + 5.6, rz);
                  walkStateRef.current.yaw = 0;
                  walkStateRef.current.pitch = 0;
                }}
              >
                {rm.name}
              </button>
            ))}
          </div>
          <div className="walk-hint">
            <Eye size={13} />
            <span>Standing view · Drag to look · Joystick or WASD to walk</span>
          </div>
          <div
            className="touch-joystick"
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
          >
            <div
              className="touch-joystick-knob"
              style={{ transform: `translate(${joyOffset.x}px, ${joyOffset.y}px)` }}
            />
          </div>
        </div>
      )}

      {/* Bottom Cutaway & Sun Control Bar */}
      <div className="viewport-bottom-bar">
        <div className="cutaway-pills">
          <Layers size={13} className="muted-icon" />
          {(
            [
              ['all', 'Full'],
              ['up-to-active', 'Cut Roof'],
              ['active-only', 'Active Flr'],
              ['dollhouse', 'Dollhouse'],
            ] as [CutawayMode, string][]
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              className={`cut-pill ${project.environment.cutawayMode === mode ? 'active' : ''}`}
              onClick={() => onChangeCutaway(mode)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="sun-slider-pill">
          <Sun size={13} />
          <input
            type="range"
            min={6}
            max={21.5}
            step={0.5}
            value={project.environment.sunHour}
            onChange={(e) => onChangeSunHour(Number(e.target.value))}
            aria-label="Sun time of day"
          />
          <span className="mono-chip">{formatSunLabel(project.environment.sunHour)}</span>
        </div>
      </div>
    </div>
  );
});
