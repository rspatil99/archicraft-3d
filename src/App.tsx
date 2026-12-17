import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Columns2,
  FolderOpen,
  Home,
  LayoutGrid,
  Plus,
  Save,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  getRoomMeta,
  type CutawayMode,
  type ElevationSettings,
  type FloorPlan,
  type HouseProject,
  type Opening,
  type Pillar,
  type Room,
  type RoomType,
  type SelectionTarget,
  type StairType,
  type Staircase,
  type StructureSettings,
  type ViewMode,
  type WallSide,
} from './types/architecture';
import { createDuplex30x40 } from './data/presets';
import {
  deleteProjectFromStorage,
  loadActiveProjectId,
  loadSavedProjects,
  saveProjectToStorage,
} from './utils/storage';
import { createId, formatArea, formatLength } from './utils/units';
import { calculateBOQ } from './utils/boq';
import { FloorPlan2D, type FloorPlan2DHandle } from './components/FloorPlan2D';
import { Viewport3D, type Viewport3DHandle } from './components/Viewport3D';
import { InspectorPanel, type InspectorTab } from './components/InspectorPanel';
import { ProjectsModal } from './components/ProjectsModal';

function floorNameForIndex(idx: number): string {
  if (idx === 0) return 'Ground Floor';
  if (idx === 1) return 'First Floor';
  if (idx === 2) return 'Second Floor';
  if (idx === 3) return 'Third Floor';
  return `Floor ${idx}`;
}

export function App() {
  const [savedProjects, setSavedProjects] = useState<HouseProject[]>(() => loadSavedProjects());
  const [project, setProject] = useState<HouseProject>(() => {
    const saved = loadSavedProjects();
    const activeId = loadActiveProjectId();
    const found = saved.find((p) => p.id === activeId);
    return found ?? createDuplex30x40();
  });

  const [history, setHistory] = useState<HouseProject[]>([]);
  const [future, setFuture] = useState<HouseProject[]>([]);

  const [activeFloorIndex, setActiveFloorIndex] = useState(0);
  const [selection, setSelection] = useState<SelectionTarget>(null);
  const [viewMode, setViewMode] = useState<ViewMode>(() =>
    typeof window !== 'undefined' && window.innerWidth <= 900 ? '3d' : 'split'
  );
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('design');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [projectsOpen, setProjectsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const floorPlanRef = useRef<FloorPlan2DHandle | null>(null);
  const viewport3DRef = useRef<Viewport3DHandle | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(t);
  }, [toast]);

  const commitProject = useCallback((updater: (prev: HouseProject) => HouseProject) => {
    setProject((prev) => {
      const next = updater(prev);
      setHistory((h) => [...h.slice(-24), prev]);
      setFuture([]);
      return next;
    });
  }, []);

  const mutateProjectLive = useCallback((updater: (prev: HouseProject) => HouseProject) => {
    setProject((prev) => updater(prev));
  }, []);

  const handleUndo = useCallback(() => {
    setHistory((h) => {
      if (h.length === 0) return h;
      const previous = h[h.length - 1];
      setFuture((f) => [project, ...f.slice(0, 24)]);
      setProject(previous);
      return h.slice(0, -1);
    });
  }, [project]);

  const handleRedo = useCallback(() => {
    setFuture((f) => {
      if (f.length === 0) return f;
      const next = f[0];
      setHistory((h) => [...h.slice(-24), project]);
      setProject(next);
      return f.slice(1);
    });
  }, [project]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [handleRedo, handleUndo]);

  const safeFloorIndex = Math.min(activeFloorIndex, Math.max(0, project.floors.length - 1));
  const activeFloor = project.floors[safeFloorIndex] ?? project.floors[0];

  const updateActiveFloor = useCallback(
    (fn: (floor: FloorPlan) => FloorPlan, commit = true) => {
      const apply = (prev: HouseProject): HouseProject => ({
        ...prev,
        updatedAt: Date.now(),
        floors: prev.floors.map((fl, idx) => (idx === safeFloorIndex ? fn(fl) : fl)),
      });
      if (commit) commitProject(apply);
      else mutateProjectLive(apply);
    },
    [commitProject, mutateProjectLive, safeFloorIndex]
  );

  // Structure & Elevation handlers
  const handleUpdateStructure = (patch: Partial<StructureSettings>) => {
    commitProject((prev) => ({
      ...prev,
      structure: { ...prev.structure, ...patch },
    }));
  };

  const handleUpdateElevation = (patch: Partial<ElevationSettings>) => {
    commitProject((prev) => ({
      ...prev,
      elevation: { ...prev.elevation, ...patch },
    }));
  };

  const handleUpdateEstimation = (patch: Partial<HouseProject['estimation']>) => {
    commitProject((prev) => ({
      ...prev,
      estimation: { ...prev.estimation, ...patch },
    }));
  };

  const handleUpdateFloorHeight = (floorIdx: number, height: number, applyAll = false) => {
    commitProject((prev) => ({
      ...prev,
      structure: applyAll
        ? { ...prev.structure, defaultFloorHeight: height }
        : prev.structure,
      floors: prev.floors.map((fl, i) =>
        applyAll || i === floorIdx ? { ...fl, floorHeight: height } : fl
      ),
    }));
    if (applyAll) showToast(`All floors set to ${formatLength(height, project.unitSystem)}`);
  };

  const handleAddFloor = (duplicateFromActive: boolean) => {
    if (project.floors.length >= 6) return;
    const newIndex = project.floors.length;
    commitProject((prev) => {
      const source = prev.floors[safeFloorIndex];
      const roomIdMap = new Map<string, string>();
      const newRooms: Room[] = duplicateFromActive
        ? source.rooms.map((r) => {
            const nid = createId('rm');
            roomIdMap.set(r.id, nid);
            return { ...r, id: nid };
          })
        : [
            {
              id: createId('rm'),
              name: 'Open Hall',
              type: 'living',
              x: 4,
              z: 6,
              width: Math.min(18, prev.structure.plotWidth - 8),
              depth: Math.min(16, prev.structure.plotDepth - 12),
              wallColor: '#F5F2EB',
              floorMaterial: 'marble',
              floorColor: '#ECE7DF',
              isOpenSpace: false,
              openSides: [],
              hasPillars: false,
            },
          ];

      const newOpenings: Opening[] = duplicateFromActive
        ? source.openings
            .filter((o) => roomIdMap.has(o.roomId))
            .map((o) => ({
              ...o,
              id: createId('op'),
              roomId: roomIdMap.get(o.roomId)!,
            }))
        : [];

      const newStairs: Staircase[] = duplicateFromActive
        ? source.stairs.map((s) => ({ ...s, id: createId('st') }))
        : [];

      const newPillars: Pillar[] = duplicateFromActive
        ? source.pillars.map((p) => ({ ...p, id: createId('pl') }))
        : [];

      const newFloor: FloorPlan = {
        id: createId('flr'),
        index: newIndex,
        name: floorNameForIndex(newIndex),
        floorHeight: prev.structure.defaultFloorHeight,
        rooms: newRooms,
        openings: newOpenings,
        stairs: newStairs,
        pillars: newPillars,
      };

      return { ...prev, floors: [...prev.floors, newFloor] };
    });
    setActiveFloorIndex(newIndex);
    setSelection(null);
    showToast(`Added ${floorNameForIndex(newIndex)}`);
  };

  const handleDeleteTopFloor = () => {
    if (project.floors.length <= 1) return;
    const removedName = project.floors[project.floors.length - 1].name;
    commitProject((prev) => ({
      ...prev,
      floors: prev.floors.slice(0, -1),
    }));
    setActiveFloorIndex((i) => Math.min(i, project.floors.length - 2));
    setSelection(null);
    showToast(`Removed ${removedName}`);
  };

  // Room CRUD
  const handleAddRoomOfType = (type: RoomType) => {
    const meta = getRoomMeta(type);
    const offset = (activeFloor.rooms.length % 5) * 2;
    const newRoom: Room = {
      id: createId('rm'),
      name: meta.label,
      type,
      x: Math.min(project.structure.plotWidth - meta.defaultWidth - 1, 3 + offset),
      z: Math.min(project.structure.plotDepth - meta.defaultDepth - 1, 4 + offset),
      width: meta.defaultWidth,
      depth: meta.defaultDepth,
      wallColor: meta.defaultWallColor,
      floorMaterial: meta.defaultFloorMaterial,
      floorColor: meta.defaultFloorColor,
      isOpenSpace: Boolean(meta.isOpenSpace),
      openSides: meta.isOpenSpace ? ['south'] : [],
      hasPillars: Boolean(meta.isOpenSpace),
    };
    updateActiveFloor((fl) => ({ ...fl, rooms: [...fl.rooms, newRoom] }), true);
    setSelection({ kind: 'room', id: newRoom.id });
    setInspectorTab('design');
    showToast(`Added ${meta.label}`);
  };

  const handleUpdateRoom = (roomId: string, patch: Partial<Room>, commit = true) => {
    updateActiveFloor(
      (fl) => ({
        ...fl,
        rooms: fl.rooms.map((r) => (r.id === roomId ? { ...r, ...patch } : r)),
      }),
      commit
    );
  };

  const handleDuplicateRoom = (roomId: string) => {
    const src = activeFloor.rooms.find((r) => r.id === roomId);
    if (!src) return;
    const copy: Room = {
      ...src,
      id: createId('rm'),
      name: `${src.name} Copy`,
      x: src.x + 2,
      z: src.z + 2,
    };
    updateActiveFloor((fl) => ({ ...fl, rooms: [...fl.rooms, copy] }), true);
    setSelection({ kind: 'room', id: copy.id });
    showToast(`Duplicated ${src.name}`);
  };

  const handleDeleteRoom = (roomId: string) => {
    updateActiveFloor(
      (fl) => ({
        ...fl,
        rooms: fl.rooms.filter((r) => r.id !== roomId),
        openings: fl.openings.filter((o) => o.roomId !== roomId),
      }),
      true
    );
    setSelection(null);
  };

  // Openings (Doors & Windows) CRUD
  const handleAddOpeningToRoom = (
    roomId: string,
    kind: 'door' | 'window',
    wall: WallSide = 'south'
  ) => {
    const op: Opening = {
      id: createId('op'),
      roomId,
      wall,
      kind,
      style: kind === 'door' ? 'flush' : 'casement',
      offsetRatio: 0.5,
      width: kind === 'door' ? 3.5 : 4.5,
      height: kind === 'door' ? 7 : 4.5,
      sillHeight: kind === 'door' ? 0 : 3,
      frameColor: kind === 'door' ? '#5C3A21' : '#36393F',
      hasSunshade: kind === 'window',
    };
    updateActiveFloor((fl) => ({ ...fl, openings: [...fl.openings, op] }), true);
    setSelection({ kind: 'opening', id: op.id });
    setInspectorTab('design');
    showToast(`Added ${kind} on ${wall} wall`);
  };

  const handleQuickAddOpening = (kind: 'door' | 'window') => {
    const targetRoomId =
      selection?.kind === 'room'
        ? selection.id
        : activeFloor.rooms[0]?.id;
    if (!targetRoomId) {
      showToast('Add a room first before placing doors or windows');
      return;
    }
    handleAddOpeningToRoom(targetRoomId, kind, kind === 'door' ? 'south' : 'east');
  };

  const handleUpdateOpening = (openingId: string, patch: Partial<Opening>, commit = true) => {
    updateActiveFloor(
      (fl) => ({
        ...fl,
        openings: fl.openings.map((o) => (o.id === openingId ? { ...o, ...patch } : o)),
      }),
      commit
    );
  };

  const handleDeleteOpening = (openingId: string) => {
    updateActiveFloor(
      (fl) => ({ ...fl, openings: fl.openings.filter((o) => o.id !== openingId) }),
      true
    );
    setSelection(null);
  };

  // Stairs CRUD
  const handleAddStairOfType = (type: StairType) => {
    const stair: Staircase = {
      id: createId('st'),
      name: `${type.charAt(0).toUpperCase() + type.slice(1)} Stair`,
      type,
      x: Math.max(2, project.structure.plotWidth / 2 - 3),
      z: Math.max(2, project.structure.plotDepth / 2 - 4),
      width: type === 'straight' ? 3.8 : type === 'spiral' ? 6.5 : 7.5,
      length: type === 'spiral' ? 6.5 : type === 'straight' ? 10 : 8.5,
      rotation: 0,
      direction: 'right',
      material: 'marble',
      hasRailing: true,
      cutSlabAbove: true,
    };
    updateActiveFloor((fl) => ({ ...fl, stairs: [...fl.stairs, stair] }), true);
    setSelection({ kind: 'stair', id: stair.id });
    setInspectorTab('design');
    showToast(`Added ${type} staircase`);
  };

  const handleUpdateStair = (stairId: string, patch: Partial<Staircase>, commit = true) => {
    updateActiveFloor(
      (fl) => ({
        ...fl,
        stairs: fl.stairs.map((s) => (s.id === stairId ? { ...s, ...patch } : s)),
      }),
      commit
    );
  };

  const handleDeleteStair = (stairId: string) => {
    updateActiveFloor(
      (fl) => ({ ...fl, stairs: fl.stairs.filter((s) => s.id !== stairId) }),
      true
    );
    setSelection(null);
  };

  // Pillars CRUD
  const handleAddPillar = () => {
    const pillar: Pillar = {
      id: createId('pl'),
      x: project.structure.plotWidth / 2,
      z: project.structure.plotDepth - 5,
      size: 1.0,
      shape: project.elevation.pillarShape,
      color: project.elevation.exteriorWallColor,
    };
    updateActiveFloor((fl) => ({ ...fl, pillars: [...fl.pillars, pillar] }), true);
    setSelection({ kind: 'pillar', id: pillar.id });
    setInspectorTab('design');
    showToast('Added elevation pillar');
  };

  const handleUpdatePillar = (pillarId: string, patch: Partial<Pillar>, commit = true) => {
    updateActiveFloor(
      (fl) => ({
        ...fl,
        pillars: fl.pillars.map((p) => (p.id === pillarId ? { ...p, ...patch } : p)),
      }),
      commit
    );
  };

  const handleDeletePillar = (pillarId: string) => {
    updateActiveFloor(
      (fl) => ({ ...fl, pillars: fl.pillars.filter((p) => p.id !== pillarId) }),
      true
    );
    setSelection(null);
  };

  // Save / Load
  const handleSave = () => {
    const next = saveProjectToStorage(project);
    setSavedProjects(next);
    showToast(`Saved "${project.name}" on device`);
  };

  const handleLoadProject = (nextProj: HouseProject) => {
    setProject(nextProj);
    setHistory([]);
    setFuture([]);
    setActiveFloorIndex(0);
    setSelection(null);
    showToast(`Loaded "${nextProj.name}"`);
  };

  const handleDeleteSaved = (id: string) => {
    setSavedProjects(deleteProjectFromStorage(id));
  };

  const boqSummary = useMemo(() => calculateBOQ(project), [project]);

  return (
    <div className="studio-shell">
      {/* Top Studio Header */}
      <header className="studio-topbar">
        <div className="brand-group">
          <div className="brand-mark" aria-hidden="true">
            <Home size={18} />
          </div>
          <div className="brand-meta">
            <div className="brand-title-row">
              <h1>ArchiCraft 3D</h1>
            </div>
            <input
              type="text"
              className="project-name-input"
              value={project.name}
              onChange={(e) => setProject((p) => ({ ...p, name: e.target.value }))}
              aria-label="Project name"
            />
          </div>
        </div>

        <div className="topbar-center">
          <div className="segmented" role="group" aria-label="Workspace view mode">
            <button
              type="button"
              className={`seg-btn ${viewMode === '2d' ? 'active' : ''}`}
              onClick={() => setViewMode('2d')}
            >
              <LayoutGrid size={13} /> 2D
            </button>
            <button
              type="button"
              className={`seg-btn ${viewMode === 'split' ? 'active' : ''}`}
              onClick={() => setViewMode('split')}
            >
              <Columns2 size={13} /> Split
            </button>
            <button
              type="button"
              className={`seg-btn ${viewMode === '3d' ? 'active' : ''}`}
              onClick={() => setViewMode('3d')}
            >
              <Box size={13} /> 3D
            </button>
          </div>
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="unit-toggle"
            onClick={() =>
              commitProject((p) => ({
                ...p,
                unitSystem: p.unitSystem === 'imperial' ? 'metric' : 'imperial',
              }))
            }
            title="Switch Feet/Inches and Meters"
          >
            {project.unitSystem === 'imperial' ? 'FT / IN' : 'METERS'}
          </button>
          <button type="button" className="topbar-btn" onClick={() => setProjectsOpen(true)}>
            <FolderOpen size={15} />
            <span>Projects &amp; Export</span>
          </button>
          <button type="button" className="topbar-btn accent" onClick={handleSave}>
            <Save size={15} />
            <span>Save</span>
          </button>
        </div>
      </header>

      {/* Floor Selector & Live Architectural Metrics Strip */}
      <div className="floor-strip">
        <div className="floor-pills" role="group" aria-label="Floor levels">
          {project.floors.map((fl, idx) => (
            <button
              key={fl.id}
              type="button"
              className={`floor-pill ${idx === safeFloorIndex ? 'active' : ''}`}
              onClick={() => {
                setActiveFloorIndex(idx);
                setSelection(null);
              }}
            >
              {fl.name}
            </button>
          ))}
          {project.floors.length < 6 && (
            <button
              type="button"
              className="floor-pill add-pill"
              onClick={() => handleAddFloor(true)}
              title="Add new floor above"
            >
              <Plus size={12} /> Add Floor
            </button>
          )}
        </div>

        <div className="live-metrics-strip">
          <span>
            Plinth: <strong>{formatLength(project.structure.plinthHeight, project.unitSystem)}</strong>
          </span>
          <span>
            Floor H: <strong>{formatLength(activeFloor.floorHeight, project.unitSystem)}</strong>
          </span>
          <span>
            Built-Up: <strong>{formatArea(boqSummary.totalBuiltUpSqFt, project.unitSystem)}</strong>
          </span>
          <span>
            Height: <strong>{formatLength(boqSummary.totalHeightFt, project.unitSystem)}</strong>
          </span>
        </div>
      </div>

      {/* Main Split / 2D / 3D Workspace + Inspector */}
      <main className="studio-body">
        <div className="workspace-panes">
          {(viewMode === '2d' || viewMode === 'split') && (
            <FloorPlan2D
              ref={floorPlanRef}
              project={project}
              activeFloorIndex={safeFloorIndex}
              selection={selection}
              onSelect={(t) => {
                setSelection(t);
                if (t) setInspectorTab('design');
              }}
              onUpdateRoom={handleUpdateRoom}
              onUpdateOpening={handleUpdateOpening}
              onUpdateStair={handleUpdateStair}
              onUpdatePillar={handleUpdatePillar}
              onQuickAddRoom={() => handleAddRoomOfType('bedroom')}
              onQuickAddOpening={handleQuickAddOpening}
              onQuickAddStair={() => handleAddStairOfType('u-shaped')}
              onQuickAddPillar={handleAddPillar}
              onUndo={handleUndo}
              onRedo={handleRedo}
              canUndo={history.length > 0}
              canRedo={future.length > 0}
            />
          )}

          {(viewMode === '3d' || viewMode === 'split') && (
            <Viewport3D
              ref={viewport3DRef}
              project={project}
              activeFloorIndex={safeFloorIndex}
              selection={selection}
              onChangeCutaway={(mode: CutawayMode) =>
                setProject((p) => ({
                  ...p,
                  environment: { ...p.environment, cutawayMode: mode },
                }))
              }
              onChangeSunHour={(hour: number) =>
                setProject((p) => ({
                  ...p,
                  environment: { ...p.environment, sunHour: hour },
                }))
              }
            />
          )}
        </div>

        {/* Mobile Bottom Sheet Trigger */}
        <button
          type="button"
          className={`mobile-drawer-btn ${mobileDrawerOpen ? 'is-open' : ''}`}
          onClick={() => setMobileDrawerOpen((o) => !o)}
        >
          {mobileDrawerOpen ? <X size={16} /> : <SlidersHorizontal size={16} />}
          <span>{mobileDrawerOpen ? 'Close Studio' : 'Design & Controls'}</span>
        </button>

        {/* Right Docked Inspector (Desktop) / Bottom Sheet (Android Mobile) */}
        <div className={`inspector-wrapper ${mobileDrawerOpen ? 'mobile-open' : ''}`}>
          <InspectorPanel
            project={project}
            activeFloorIndex={safeFloorIndex}
            activeTab={inspectorTab}
            selection={selection}
            onChangeTab={setInspectorTab}
            onSelectFloor={(idx) => {
              setActiveFloorIndex(idx);
              setSelection(null);
            }}
            onSelect={setSelection}
            onUpdateStructure={handleUpdateStructure}
            onUpdateElevation={handleUpdateElevation}
            onUpdateEstimation={handleUpdateEstimation}
            onUpdateFloorHeight={handleUpdateFloorHeight}
            onAddFloor={handleAddFloor}
            onDeleteTopFloor={handleDeleteTopFloor}
            onAddRoomOfType={handleAddRoomOfType}
            onUpdateRoom={handleUpdateRoom}
            onDuplicateRoom={handleDuplicateRoom}
            onDeleteRoom={handleDeleteRoom}
            onAddOpeningToRoom={handleAddOpeningToRoom}
            onUpdateOpening={handleUpdateOpening}
            onDeleteOpening={handleDeleteOpening}
            onAddStairOfType={handleAddStairOfType}
            onUpdateStair={handleUpdateStair}
            onDeleteStair={handleDeleteStair}
            onAddPillar={handleAddPillar}
            onUpdatePillar={handleUpdatePillar}
            onDeletePillar={handleDeletePillar}
          />
        </div>
      </main>

      <ProjectsModal
        isOpen={projectsOpen}
        currentProject={project}
        savedProjects={savedProjects}
        onClose={() => setProjectsOpen(false)}
        onLoadProject={handleLoadProject}
        onDeleteSaved={handleDeleteSaved}
        onExportGLB={() => {
          viewport3DRef.current?.exportGLB();
          showToast('Exported 3D model (.GLB)');
        }}
        onExportOBJ={() => {
          viewport3DRef.current?.exportOBJ();
          showToast('Exported 3D mesh (.OBJ)');
        }}
        onExport2DPNG={() => {
          floorPlanRef.current?.exportPNG();
          showToast('Exported 2D blueprint (.PNG)');
        }}
        onExport3DPNG={() => {
          viewport3DRef.current?.capturePNG();
          showToast('Exported 3D render (.PNG)');
        }}
      />

      {toast && <div className="studio-toast">{toast}</div>}
    </div>
  );
}

export default App;
