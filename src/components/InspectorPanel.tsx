import React, { useMemo } from 'react';
import {
  Building2,
  Calculator,
  Copy,
  DoorOpen,
  Layers,
  Paintbrush,
  Plus,
  RotateCw,
  Square,
  Trash2,
} from 'lucide-react';
import {
  ROOM_TYPE_CATALOG,
  type CladdingStyle,
  type DoorStyle,
  type ElevationSettings,
  type FloorMaterial,
  type FloorPlan,
  type HouseProject,
  type Opening,
  type Pillar,
  type RailingStyle,
  type RoofType,
  type Room,
  type RoomType,
  type SelectionTarget,
  type StairMaterial,
  type StairType,
  type Staircase,
  type StructureSettings,
  type WallSide,
  type WindowStyle,
} from '../types/architecture';
import { FACADE_PALETTES } from '../data/presets';
import { calculateBOQ, formatCurrency } from '../utils/boq';
import {
  formatArea,
  formatLength,
  fromDisplayUnit,
  toDisplayUnit,
  unitSuffix,
} from '../utils/units';

export type InspectorTab = 'design' | 'structure' | 'elevation' | 'boq';

interface InspectorPanelProps {
  project: HouseProject;
  activeFloorIndex: number;
  activeTab: InspectorTab;
  selection: SelectionTarget;
  onChangeTab: (tab: InspectorTab) => void;
  onSelectFloor: (idx: number) => void;
  onSelect: (target: SelectionTarget) => void;
  onUpdateStructure: (patch: Partial<StructureSettings>) => void;
  onUpdateElevation: (patch: Partial<ElevationSettings>) => void;
  onUpdateEstimation: (patch: Partial<HouseProject['estimation']>) => void;
  onUpdateFloorHeight: (floorIndex: number, height: number, applyAll?: boolean) => void;
  onAddFloor: (duplicateFromActive: boolean) => void;
  onDeleteTopFloor: () => void;
  onAddRoomOfType: (type: RoomType) => void;
  onUpdateRoom: (roomId: string, patch: Partial<Room>, commit?: boolean) => void;
  onDuplicateRoom: (roomId: string) => void;
  onDeleteRoom: (roomId: string) => void;
  onAddOpeningToRoom: (roomId: string, kind: 'door' | 'window', wall?: WallSide) => void;
  onUpdateOpening: (openingId: string, patch: Partial<Opening>, commit?: boolean) => void;
  onDeleteOpening: (openingId: string) => void;
  onAddStairOfType: (type: StairType) => void;
  onUpdateStair: (stairId: string, patch: Partial<Staircase>, commit?: boolean) => void;
  onDeleteStair: (stairId: string) => void;
  onAddPillar: () => void;
  onUpdatePillar: (pillarId: string, patch: Partial<Pillar>, commit?: boolean) => void;
  onDeletePillar: (pillarId: string) => void;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  project,
  activeFloorIndex,
  activeTab,
  selection,
  onChangeTab,
  onSelectFloor,
  onSelect,
  onUpdateStructure,
  onUpdateElevation,
  onUpdateEstimation,
  onUpdateFloorHeight,
  onAddFloor,
  onDeleteTopFloor,
  onAddRoomOfType,
  onUpdateRoom,
  onDuplicateRoom,
  onDeleteRoom,
  onAddOpeningToRoom,
  onUpdateOpening,
  onDeleteOpening,
  onAddStairOfType,
  onUpdateStair,
  onDeleteStair,
  onAddPillar,
  onUpdatePillar,
  onDeletePillar,
}) => {
  const unit = project.unitSystem;
  const suffix = unitSuffix(unit);
  const floor: FloorPlan = project.floors[activeFloorIndex] ?? project.floors[0];

  const selectedRoom =
    selection?.kind === 'room' ? floor.rooms.find((r) => r.id === selection.id) ?? null : null;
  const selectedOpening =
    selection?.kind === 'opening'
      ? floor.openings.find((o) => o.id === selection.id) ?? null
      : null;
  const selectedStair =
    selection?.kind === 'stair' ? floor.stairs.find((s) => s.id === selection.id) ?? null : null;
  const selectedPillar =
    selection?.kind === 'pillar'
      ? floor.pillars.find((p) => p.id === selection.id) ?? null
      : null;

  const boq = useMemo(() => calculateBOQ(project), [project]);

  const toggleOpenSide = (room: Room, side: WallSide) => {
    const exists = room.openSides.includes(side);
    const next = exists
      ? room.openSides.filter((s) => s !== side)
      : [...room.openSides, side];
    onUpdateRoom(room.id, { openSides: next, isOpenSpace: next.length > 0 }, true);
  };

  return (
    <aside className="inspector-panel" aria-label="Architectural properties inspector">
      <div className="inspector-tabs" role="tablist">
        {(
          [
            ['design', 'Design', Layers],
            ['structure', 'Structure', Building2],
            ['elevation', 'Elevation', Paintbrush],
            ['boq', 'Area & Cost', Calculator],
          ] as [InspectorTab, string, React.FC<{ size?: number }>][]
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={activeTab === id}
            className={`insp-tab ${activeTab === id ? 'active' : ''}`}
            onClick={() => onChangeTab(id)}
          >
            <Icon size={15} />
            <span>{label}</span>
          </button>
        ))}
      </div>

      <div className="inspector-scroll">
        {/* ================= DESIGN TAB ================= */}
        {activeTab === 'design' && (
          <div className="insp-section-stack">
            {selectedRoom && (
              <div className="insp-card">
                <div className="insp-card-header">
                  <div>
                    <span className="eyebrow">Selected Room</span>
                    <h3>{selectedRoom.name}</h3>
                  </div>
                  <div className="header-actions">
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => onDuplicateRoom(selectedRoom.id)}
                      title="Duplicate room"
                    >
                      <Copy size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      onClick={() => onDeleteRoom(selectedRoom.id)}
                      title="Delete room"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Room Name</span>
                    <input
                      type="text"
                      value={selectedRoom.name}
                      onChange={(e) => onUpdateRoom(selectedRoom.id, { name: e.target.value }, true)}
                    />
                  </label>
                  <label className="field">
                    <span>Room Type</span>
                    <select
                      value={selectedRoom.type}
                      onChange={(e) =>
                        onUpdateRoom(selectedRoom.id, { type: e.target.value as RoomType }, true)
                      }
                    >
                      {ROOM_TYPE_CATALOG.map((c) => (
                        <option key={c.type} value={c.type}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Width ({suffix})</span>
                    <input
                      type="number"
                      step={unit === 'metric' ? 0.1 : 0.5}
                      min={unit === 'metric' ? 1 : 3}
                      value={toDisplayUnit(selectedRoom.width, unit)}
                      onChange={(e) =>
                        onUpdateRoom(
                          selectedRoom.id,
                          { width: Math.max(3, fromDisplayUnit(Number(e.target.value) || 3, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Depth ({suffix})</span>
                    <input
                      type="number"
                      step={unit === 'metric' ? 0.1 : 0.5}
                      min={unit === 'metric' ? 1 : 3}
                      value={toDisplayUnit(selectedRoom.depth, unit)}
                      onChange={(e) =>
                        onUpdateRoom(
                          selectedRoom.id,
                          { depth: Math.max(3, fromDisplayUnit(Number(e.target.value) || 3, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                </div>

                <div className="stat-inline">
                  <span>Area:</span>
                  <strong>{formatArea(selectedRoom.width * selectedRoom.depth, unit)}</strong>
                  <span>Position:</span>
                  <strong>
                    X {formatLength(selectedRoom.x, unit)}, Z {formatLength(selectedRoom.z, unit)}
                  </strong>
                </div>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Floor Finish</span>
                    <select
                      value={selectedRoom.floorMaterial}
                      onChange={(e) =>
                        onUpdateRoom(
                          selectedRoom.id,
                          { floorMaterial: e.target.value as FloorMaterial },
                          true
                        )
                      }
                    >
                      <option value="marble">Polished Marble</option>
                      <option value="wood">Hardwood Plank</option>
                      <option value="tile">Ceramic Tile</option>
                      <option value="granite">Granite Stone</option>
                      <option value="concrete">Paved Concrete</option>
                      <option value="grass">Lawn / Turf</option>
                    </select>
                  </label>
                  <div className="color-pair">
                    <label className="field">
                      <span>Floor</span>
                      <input
                        type="color"
                        value={selectedRoom.floorColor}
                        onChange={(e) =>
                          onUpdateRoom(selectedRoom.id, { floorColor: e.target.value }, true)
                        }
                      />
                    </label>
                    <label className="field">
                      <span>Wall</span>
                      <input
                        type="color"
                        value={selectedRoom.wallColor}
                        onChange={(e) =>
                          onUpdateRoom(selectedRoom.id, { wallColor: e.target.value }, true)
                        }
                      />
                    </label>
                  </div>
                </div>

                <div className="sub-divider" />
                <div className="toggle-row">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={selectedRoom.isOpenSpace}
                      onChange={(e) =>
                        onUpdateRoom(
                          selectedRoom.id,
                          {
                            isOpenSpace: e.target.checked,
                            openSides:
                              e.target.checked && selectedRoom.openSides.length === 0
                                ? ['south']
                                : selectedRoom.openSides,
                          },
                          true
                        )
                      }
                    />
                    <span>Open Balcony / Porch</span>
                  </label>
                  {selectedRoom.isOpenSpace && (
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={selectedRoom.hasPillars}
                        onChange={(e) =>
                          onUpdateRoom(selectedRoom.id, { hasPillars: e.target.checked }, true)
                        }
                      />
                      <span>Corner Pillars</span>
                    </label>
                  )}
                </div>

                {selectedRoom.isOpenSpace && (
                  <div className="chip-row">
                    <span className="mini-label">Open Railing Sides:</span>
                    {(['north', 'south', 'east', 'west'] as WallSide[]).map((side) => (
                      <button
                        key={side}
                        type="button"
                        className={`toggle-chip ${selectedRoom.openSides.includes(side) ? 'active' : ''}`}
                        onClick={() => toggleOpenSide(selectedRoom, side)}
                      >
                        {side.toUpperCase()}
                      </button>
                    ))}
                  </div>
                )}

                <div className="sub-divider" />
                <span className="mini-label">Add Opening to This Room:</span>
                <div className="action-btn-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onAddOpeningToRoom(selectedRoom.id, 'door', 'south')}
                  >
                    <DoorOpen size={14} /> + Door
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => onAddOpeningToRoom(selectedRoom.id, 'window', 'east')}
                  >
                    <Square size={14} /> + Window
                  </button>
                </div>
              </div>
            )}

            {selectedOpening && (
              <div className="insp-card">
                <div className="insp-card-header">
                  <div>
                    <span className="eyebrow">Selected {selectedOpening.kind}</span>
                    <h3>
                      {selectedOpening.kind === 'door' ? 'Door Assembly' : 'Window Assembly'}
                    </h3>
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onDeleteOpening(selectedOpening.id)}
                    title="Delete opening"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Style</span>
                    <select
                      value={selectedOpening.style}
                      onChange={(e) =>
                        onUpdateOpening(
                          selectedOpening.id,
                          { style: e.target.value as DoorStyle | WindowStyle },
                          true
                        )
                      }
                    >
                      {selectedOpening.kind === 'door' ? (
                        <>
                          <option value="main-double">Main Double Door</option>
                          <option value="flush">Standard Flush Door</option>
                          <option value="sliding-glass">Sliding Glass Door</option>
                          <option value="archway">Open Archway</option>
                        </>
                      ) : (
                        <>
                          <option value="casement">Casement Window</option>
                          <option value="picture">Picture Glass Window</option>
                          <option value="french">Tall French Window</option>
                          <option value="ventilator">Bath Ventilator</option>
                        </>
                      )}
                    </select>
                  </label>
                  <label className="field">
                    <span>Wall Side</span>
                    <select
                      value={selectedOpening.wall}
                      onChange={(e) =>
                        onUpdateOpening(
                          selectedOpening.id,
                          { wall: e.target.value as WallSide },
                          true
                        )
                      }
                    >
                      <option value="south">South (Front)</option>
                      <option value="north">North (Back)</option>
                      <option value="east">East (Right)</option>
                      <option value="west">West (Left)</option>
                    </select>
                  </label>
                </div>

                <label className="slider-field">
                  <div className="slider-top">
                    <span>Position Along Wall</span>
                    <strong>{Math.round(selectedOpening.offsetRatio * 100)}%</strong>
                  </div>
                  <input
                    type="range"
                    min={0.14}
                    max={0.86}
                    step={0.02}
                    value={selectedOpening.offsetRatio}
                    onChange={(e) =>
                      onUpdateOpening(
                        selectedOpening.id,
                        { offsetRatio: Number(e.target.value) },
                        true
                      )
                    }
                  />
                </label>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Width ({suffix})</span>
                    <input
                      type="number"
                      step={0.25}
                      min={1.5}
                      value={toDisplayUnit(selectedOpening.width, unit)}
                      onChange={(e) =>
                        onUpdateOpening(
                          selectedOpening.id,
                          { width: Math.max(1.5, fromDisplayUnit(Number(e.target.value) || 3, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Height ({suffix})</span>
                    <input
                      type="number"
                      step={0.25}
                      min={1.5}
                      value={toDisplayUnit(selectedOpening.height, unit)}
                      onChange={(e) =>
                        onUpdateOpening(
                          selectedOpening.id,
                          { height: Math.max(1.5, fromDisplayUnit(Number(e.target.value) || 4, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                </div>

                <div className="field-grid two-col">
                  {selectedOpening.kind === 'window' && (
                    <label className="field">
                      <span>Sill Height ({suffix})</span>
                      <input
                        type="number"
                        step={0.25}
                        min={0.5}
                        value={toDisplayUnit(selectedOpening.sillHeight, unit)}
                        onChange={(e) =>
                          onUpdateOpening(
                            selectedOpening.id,
                            { sillHeight: Math.max(0.5, fromDisplayUnit(Number(e.target.value) || 3, unit)) },
                            true
                          )
                        }
                      />
                    </label>
                  )}
                  <label className="field">
                    <span>Frame Color</span>
                    <input
                      type="color"
                      value={selectedOpening.frameColor}
                      onChange={(e) =>
                        onUpdateOpening(selectedOpening.id, { frameColor: e.target.value }, true)
                      }
                    />
                  </label>
                </div>

                {selectedOpening.kind === 'window' && (
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={selectedOpening.hasSunshade}
                      onChange={(e) =>
                        onUpdateOpening(
                          selectedOpening.id,
                          { hasSunshade: e.target.checked },
                          true
                        )
                      }
                    />
                    <span>Exterior Window Sunshade (Chajja)</span>
                  </label>
                )}
              </div>
            )}

            {selectedStair && (
              <div className="insp-card">
                <div className="insp-card-header">
                  <div>
                    <span className="eyebrow">Selected Staircase</span>
                    <h3>{selectedStair.name}</h3>
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onDeleteStair(selectedStair.id)}
                    title="Delete staircase"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Stair Type</span>
                    <select
                      value={selectedStair.type}
                      onChange={(e) =>
                        onUpdateStair(selectedStair.id, { type: e.target.value as StairType }, true)
                      }
                    >
                      <option value="straight">Straight Flight</option>
                      <option value="u-shaped">U-Shaped (Dog-Leg)</option>
                      <option value="l-shaped">L-Shaped Turn</option>
                      <option value="spiral">Spiral Stair</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Material</span>
                    <select
                      value={selectedStair.material}
                      onChange={(e) =>
                        onUpdateStair(
                          selectedStair.id,
                          { material: e.target.value as StairMaterial },
                          true
                        )
                      }
                    >
                      <option value="marble">Marble</option>
                      <option value="wood">Timber Wood</option>
                      <option value="concrete">RCC Concrete</option>
                      <option value="steel">Modern Steel</option>
                    </select>
                  </label>
                </div>

                <div className="field-grid two-col">
                  <label className="field">
                    <span>Width ({suffix})</span>
                    <input
                      type="number"
                      step={0.5}
                      min={2.5}
                      value={toDisplayUnit(selectedStair.width, unit)}
                      onChange={(e) =>
                        onUpdateStair(
                          selectedStair.id,
                          { width: Math.max(2.5, fromDisplayUnit(Number(e.target.value) || 4, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Length ({suffix})</span>
                    <input
                      type="number"
                      step={0.5}
                      min={4}
                      value={toDisplayUnit(selectedStair.length, unit)}
                      onChange={(e) =>
                        onUpdateStair(
                          selectedStair.id,
                          { length: Math.max(4, fromDisplayUnit(Number(e.target.value) || 8, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                </div>

                <div className="action-btn-row">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      onUpdateStair(
                        selectedStair.id,
                        { rotation: (((selectedStair.rotation + 90) % 360) as 0 | 90 | 180 | 270) },
                        true
                      )
                    }
                  >
                    <RotateCw size={14} /> Rotate ({selectedStair.rotation}°)
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() =>
                      onUpdateStair(
                        selectedStair.id,
                        { direction: selectedStair.direction === 'right' ? 'left' : 'right' },
                        true
                      )
                    }
                  >
                    Turn: {selectedStair.direction.toUpperCase()}
                  </button>
                </div>

                <div className="stat-inline">
                  <span>Auto Steps:</span>
                  <strong>
                    {Math.max(8, Math.min(24, Math.round((floor.floorHeight + project.structure.slabThickness) / 0.58)))} risers
                  </strong>
                  <span>Rise:</span>
                  <strong>{formatLength(floor.floorHeight + project.structure.slabThickness, unit)}</strong>
                </div>

                <div className="toggle-row">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={selectedStair.hasRailing}
                      onChange={(e) =>
                        onUpdateStair(selectedStair.id, { hasRailing: e.target.checked }, true)
                      }
                    />
                    <span>Handrails</span>
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={selectedStair.cutSlabAbove}
                      onChange={(e) =>
                        onUpdateStair(selectedStair.id, { cutSlabAbove: e.target.checked }, true)
                      }
                    />
                    <span>Cut Slab Above</span>
                  </label>
                </div>
              </div>
            )}

            {selectedPillar && (
              <div className="insp-card">
                <div className="insp-card-header">
                  <div>
                    <span className="eyebrow">Selected Column</span>
                    <h3>Structural Pillar</h3>
                  </div>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => onDeletePillar(selectedPillar.id)}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                <div className="field-grid two-col">
                  <label className="field">
                    <span>Shape</span>
                    <select
                      value={selectedPillar.shape}
                      onChange={(e) =>
                        onUpdatePillar(
                          selectedPillar.id,
                          { shape: e.target.value as 'square' | 'round' },
                          true
                        )
                      }
                    >
                      <option value="square">Square RCC</option>
                      <option value="round">Round Roman</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>Size ({suffix})</span>
                    <input
                      type="number"
                      step={0.1}
                      min={0.5}
                      value={toDisplayUnit(selectedPillar.size, unit)}
                      onChange={(e) =>
                        onUpdatePillar(
                          selectedPillar.id,
                          { size: Math.max(0.5, fromDisplayUnit(Number(e.target.value) || 1, unit)) },
                          true
                        )
                      }
                    />
                  </label>
                </div>
                <label className="field">
                  <span>Pillar Finish Color</span>
                  <input
                    type="color"
                    value={selectedPillar.color}
                    onChange={(e) =>
                      onUpdatePillar(selectedPillar.id, { color: e.target.value }, true)
                    }
                  />
                </label>
              </div>
            )}

            {/* Quick Add Catalog */}
            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Add to {floor.name}</span>
                  <h3>Rooms &amp; Elements</h3>
                </div>
              </div>

              <div className="catalog-grid">
                {ROOM_TYPE_CATALOG.slice(0, 10).map((item) => (
                  <button
                    key={item.type}
                    type="button"
                    className="catalog-chip"
                    onClick={() => onAddRoomOfType(item.type)}
                  >
                    <span
                      className="swatch-dot"
                      style={{ backgroundColor: item.blueprintFill, borderColor: '#8B959E' }}
                    />
                    <span>{item.shortLabel}</span>
                  </button>
                ))}
              </div>

              <div className="sub-divider" />
              <span className="mini-label">Add Staircase / Pillar:</span>
              <div className="catalog-grid two-col">
                <button
                  type="button"
                  className="catalog-chip"
                  onClick={() => onAddStairOfType('straight')}
                >
                  + Straight Stair
                </button>
                <button
                  type="button"
                  className="catalog-chip"
                  onClick={() => onAddStairOfType('u-shaped')}
                >
                  + U-Shape Stair
                </button>
                <button
                  type="button"
                  className="catalog-chip"
                  onClick={() => onAddStairOfType('l-shaped')}
                >
                  + L-Shape Stair
                </button>
                <button
                  type="button"
                  className="catalog-chip"
                  onClick={() => onAddStairOfType('spiral')}
                >
                  + Spiral Stair
                </button>
              </div>
              <button type="button" className="btn-secondary full-w" onClick={onAddPillar}>
                <Plus size={14} /> Add Free-Standing Elevation Pillar
              </button>
            </div>

            {/* Floor Elements List */}
            <div className="insp-card">
              <span className="eyebrow">On {floor.name} ({floor.rooms.length} rooms)</span>
              <div className="element-list">
                {floor.rooms.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`element-row ${
                      selection?.kind === 'room' && selection.id === r.id ? 'active' : ''
                    }`}
                    onClick={() => onSelect({ kind: 'room', id: r.id })}
                  >
                    <span>{r.name}</span>
                    <span className="mono-dim">{formatArea(r.width * r.depth, unit)}</span>
                  </button>
                ))}
                {floor.stairs.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    className={`element-row ${
                      selection?.kind === 'stair' && selection.id === st.id ? 'active' : ''
                    }`}
                    onClick={() => onSelect({ kind: 'stair', id: st.id })}
                  >
                    <span>Stair · {st.name}</span>
                    <span className="mono-dim">{st.type}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= STRUCTURE TAB ================= */}
        {activeTab === 'structure' && (
          <div className="insp-section-stack">
            {/* Plinth & Floor Heights */}
            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Vertical Levels</span>
                  <h3>Plinth &amp; Floor Heights</h3>
                </div>
              </div>

              <label className="slider-field">
                <div className="slider-top">
                  <span>Plinth Height (Foundation)</span>
                  <strong>{formatLength(project.structure.plinthHeight, unit)}</strong>
                </div>
                <input
                  type="range"
                  min={0.5}
                  max={8}
                  step={0.25}
                  value={project.structure.plinthHeight}
                  onChange={(e) =>
                    onUpdateStructure({ plinthHeight: Number(e.target.value) })
                  }
                />
              </label>

              <label className="slider-field">
                <div className="slider-top">
                  <span>{floor.name} Height</span>
                  <strong>{formatLength(floor.floorHeight, unit)}</strong>
                </div>
                <input
                  type="range"
                  min={8}
                  max={16}
                  step={0.5}
                  value={floor.floorHeight}
                  onChange={(e) =>
                    onUpdateFloorHeight(activeFloorIndex, Number(e.target.value), false)
                  }
                />
              </label>

              <button
                type="button"
                className="btn-ghost-sm"
                onClick={() => onUpdateFloorHeight(activeFloorIndex, floor.floorHeight, true)}
              >
                Apply {formatLength(floor.floorHeight, unit)} height to all {project.floors.length} floors
              </button>

              <div className="field-grid two-col">
                <label className="field">
                  <span>Slab Thickness ({suffix})</span>
                  <input
                    type="number"
                    step={0.08}
                    min={0.33}
                    max={1.5}
                    value={toDisplayUnit(project.structure.slabThickness, unit)}
                    onChange={(e) =>
                      onUpdateStructure({
                        slabThickness: Math.max(
                          0.33,
                          fromDisplayUnit(Number(e.target.value) || 0.5, unit)
                        ),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Plinth Band ({suffix})</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0}
                    max={2}
                    value={toDisplayUnit(project.structure.plinthProjection, unit)}
                    onChange={(e) =>
                      onUpdateStructure({
                        plinthProjection: Math.max(
                          0,
                          fromDisplayUnit(Number(e.target.value) || 0.5, unit)
                        ),
                      })
                    }
                  />
                </label>
              </div>

              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={project.structure.showPlinthSteps}
                  onChange={(e) =>
                    onUpdateStructure({ showPlinthSteps: e.target.checked })
                  }
                />
                <span>Auto-generate Front Plinth Entrance Steps</span>
              </label>
            </div>

            {/* Number of Floors Manager */}
            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Multi-Story Control</span>
                  <h3>Floors (G + {Math.max(0, project.floors.length - 1)})</h3>
                </div>
              </div>

              <div className="floor-list">
                {project.floors.map((fl, idx) => (
                  <button
                    key={fl.id}
                    type="button"
                    className={`floor-list-item ${idx === activeFloorIndex ? 'active' : ''}`}
                    onClick={() => onSelectFloor(idx)}
                  >
                    <span>{fl.name}</span>
                    <span className="mono-dim">
                      {formatLength(fl.floorHeight, unit)} · {fl.rooms.length} rms
                    </span>
                  </button>
                ))}
              </div>

              <div className="action-btn-row">
                <button
                  type="button"
                  className="btn-primary-sm"
                  onClick={() => onAddFloor(true)}
                  disabled={project.floors.length >= 6}
                >
                  <Copy size={13} /> Duplicate Up
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => onAddFloor(false)}
                  disabled={project.floors.length >= 6}
                >
                  <Plus size={13} /> Blank Floor
                </button>
              </div>

              {project.floors.length > 1 && (
                <button
                  type="button"
                  className="btn-danger-ghost full-w"
                  onClick={onDeleteTopFloor}
                >
                  <Trash2 size={13} /> Remove Top Floor ({project.floors[project.floors.length - 1].name})
                </button>
              )}
            </div>

            {/* Plot & Wall Dimensions */}
            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Site &amp; Masonry</span>
                  <h3>Plot &amp; Wall Thickness</h3>
                </div>
              </div>

              <div className="field-grid two-col">
                <label className="field">
                  <span>Plot Width ({suffix})</span>
                  <input
                    type="number"
                    min={15}
                    max={150}
                    value={toDisplayUnit(project.structure.plotWidth, unit)}
                    onChange={(e) =>
                      onUpdateStructure({
                        plotWidth: Math.max(15, fromDisplayUnit(Number(e.target.value) || 30, unit)),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Plot Depth ({suffix})</span>
                  <input
                    type="number"
                    min={15}
                    max={150}
                    value={toDisplayUnit(project.structure.plotDepth, unit)}
                    onChange={(e) =>
                      onUpdateStructure({
                        plotDepth: Math.max(15, fromDisplayUnit(Number(e.target.value) || 40, unit)),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Outer Wall ({suffix})</span>
                  <input
                    type="number"
                    step={0.08}
                    min={0.35}
                    max={1.5}
                    value={toDisplayUnit(project.structure.exteriorWallThickness, unit)}
                    onChange={(e) =>
                      onUpdateStructure({
                        exteriorWallThickness: Math.max(
                          0.35,
                          fromDisplayUnit(Number(e.target.value) || 0.75, unit)
                        ),
                      })
                    }
                  />
                </label>
                <label className="field">
                  <span>Inner Wall ({suffix})</span>
                  <input
                    type="number"
                    step={0.08}
                    min={0.25}
                    max={1.0}
                    value={toDisplayUnit(project.structure.interiorWallThickness, unit)}
                    onChange={(e) =>
                      onUpdateStructure({
                        interiorWallThickness: Math.max(
                          0.25,
                          fromDisplayUnit(Number(e.target.value) || 0.42, unit)
                        ),
                      })
                    }
                  />
                </label>
              </div>

              <div className="toggle-row">
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={project.structure.showBoundaryWall}
                    onChange={(e) =>
                      onUpdateStructure({ showBoundaryWall: e.target.checked })
                    }
                  />
                  <span>Boundary Compound Wall</span>
                </label>
                <label className="checkbox-label">
                  <input
                    type="checkbox"
                    checked={project.structure.showGroundPlot}
                    onChange={(e) =>
                      onUpdateStructure({ showGroundPlot: e.target.checked })
                    }
                  />
                  <span>Road &amp; Lawn Context</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ================= ELEVATION TAB ================= */}
        {activeTab === 'elevation' && (
          <div className="insp-section-stack">
            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Roof &amp; Terrace</span>
                  <h3>Roofing &amp; Parapet</h3>
                </div>
              </div>

              <div className="chip-grid two-col">
                {(
                  [
                    ['flat-parapet', 'Flat + Parapet'],
                    ['pergola', 'Modern Pergola'],
                    ['gable', 'Gable Pitched'],
                    ['hip', 'Hip Sloped'],
                  ] as [RoofType, string][]
                ).map(([type, label]) => (
                  <button
                    key={type}
                    type="button"
                    className={`toggle-chip ${project.elevation.roofType === type ? 'active' : ''}`}
                    onClick={() => onUpdateElevation({ roofType: type })}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {(project.elevation.roofType === 'flat-parapet' ||
                project.elevation.roofType === 'pergola') && (
                <>
                  <label className="slider-field">
                    <div className="slider-top">
                      <span>Parapet Wall Height</span>
                      <strong>{formatLength(project.elevation.parapetHeight, unit)}</strong>
                    </div>
                    <input
                      type="range"
                      min={1.5}
                      max={6}
                      step={0.25}
                      value={project.elevation.parapetHeight}
                      onChange={(e) =>
                        onUpdateElevation({ parapetHeight: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={project.elevation.showMumty}
                      onChange={(e) =>
                        onUpdateElevation({ showMumty: e.target.checked })
                      }
                    />
                    <span>Show Terrace Staircase Mumty Cabin</span>
                  </label>
                </>
              )}

              {(project.elevation.roofType === 'gable' ||
                project.elevation.roofType === 'hip') && (
                <>
                  <label className="slider-field">
                    <div className="slider-top">
                      <span>Roof Slope Pitch</span>
                      <strong>{project.elevation.roofPitch}°</strong>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={40}
                      step={2}
                      value={project.elevation.roofPitch}
                      onChange={(e) =>
                        onUpdateElevation({ roofPitch: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label className="slider-field">
                    <div className="slider-top">
                      <span>Eave Overhang</span>
                      <strong>{formatLength(project.elevation.roofOverhang, unit)}</strong>
                    </div>
                    <input
                      type="range"
                      min={0.5}
                      max={3.5}
                      step={0.25}
                      value={project.elevation.roofOverhang}
                      onChange={(e) =>
                        onUpdateElevation({ roofOverhang: Number(e.target.value) })
                      }
                    />
                  </label>
                </>
              )}
            </div>

            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Facade Details</span>
                  <h3>Cladding, Railings &amp; Pillars</h3>
                </div>
              </div>

              <div className="field-grid two-col">
                <label className="field">
                  <span>Front Cladding</span>
                  <select
                    value={project.elevation.claddingStyle}
                    onChange={(e) =>
                      onUpdateElevation({ claddingStyle: e.target.value as CladdingStyle })
                    }
                  >
                    <option value="wood-slats">Wood Slats</option>
                    <option value="stone-band">Stone Band</option>
                    <option value="grooves">Plaster Grooves</option>
                    <option value="none">Smooth Plaster</option>
                  </select>
                </label>
                <label className="field">
                  <span>Balcony Railing</span>
                  <select
                    value={project.elevation.railingStyle}
                    onChange={(e) =>
                      onUpdateElevation({ railingStyle: e.target.value as RailingStyle })
                    }
                  >
                    <option value="glass">Glass Railing</option>
                    <option value="metal">Metal Bars</option>
                    <option value="concrete">Concrete Wall</option>
                  </select>
                </label>
              </div>

              <div className="field-grid two-col">
                <label className="field">
                  <span>Porch Pillars</span>
                  <select
                    value={project.elevation.pillarShape}
                    onChange={(e) =>
                      onUpdateElevation({ pillarShape: e.target.value as 'square' | 'round' })
                    }
                  >
                    <option value="square">Square Modern</option>
                    <option value="round">Round Classic</option>
                  </select>
                </label>
                <div className="field center-check">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={project.elevation.showChajjas}
                      onChange={(e) =>
                        onUpdateElevation({ showChajjas: e.target.checked })
                      }
                    />
                    <span>Window Chajjas</span>
                  </label>
                </div>
              </div>
            </div>

            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Exterior Finishes</span>
                  <h3>Color Palettes</h3>
                </div>
              </div>

              <div className="palette-list">
                {FACADE_PALETTES.map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    className="palette-row"
                    onClick={() =>
                      onUpdateElevation({
                        exteriorWallColor: pal.exteriorWallColor,
                        accentWallColor: pal.accentWallColor,
                        plinthColor: pal.plinthColor,
                        roofColor: pal.roofColor,
                        trimColor: pal.trimColor,
                      })
                    }
                  >
                    <div className="palette-swatches">
                      <span style={{ background: pal.exteriorWallColor }} />
                      <span style={{ background: pal.accentWallColor }} />
                      <span style={{ background: pal.plinthColor }} />
                      <span style={{ background: pal.trimColor }} />
                    </div>
                    <span>{pal.name}</span>
                  </button>
                ))}
              </div>

              <div className="color-grid-five">
                <label className="color-mini">
                  <input
                    type="color"
                    value={project.elevation.exteriorWallColor}
                    onChange={(e) => onUpdateElevation({ exteriorWallColor: e.target.value })}
                  />
                  <span>Wall</span>
                </label>
                <label className="color-mini">
                  <input
                    type="color"
                    value={project.elevation.accentWallColor}
                    onChange={(e) => onUpdateElevation({ accentWallColor: e.target.value })}
                  />
                  <span>Accent</span>
                </label>
                <label className="color-mini">
                  <input
                    type="color"
                    value={project.elevation.plinthColor}
                    onChange={(e) => onUpdateElevation({ plinthColor: e.target.value })}
                  />
                  <span>Plinth</span>
                </label>
                <label className="color-mini">
                  <input
                    type="color"
                    value={project.elevation.trimColor}
                    onChange={(e) => onUpdateElevation({ trimColor: e.target.value })}
                  />
                  <span>Trim</span>
                </label>
                <label className="color-mini">
                  <input
                    type="color"
                    value={project.elevation.roofColor}
                    onChange={(e) => onUpdateElevation({ roofColor: e.target.value })}
                  />
                  <span>Roof</span>
                </label>
              </div>
            </div>
          </div>
        )}

        {/* ================= BOQ & AREA TAB ================= */}
        {activeTab === 'boq' && (
          <div className="insp-section-stack">
            <div className="metric-grid">
              <div className="metric-tile">
                <span>Built-Up Area</span>
                <strong>{formatArea(boq.totalBuiltUpSqFt, unit)}</strong>
              </div>
              <div className="metric-tile">
                <span>Plot Coverage</span>
                <strong>{boq.groundCoveragePct.toFixed(0)}%</strong>
              </div>
              <div className="metric-tile">
                <span>FSI / FAR</span>
                <strong>{boq.fsiRatio.toFixed(2)}</strong>
              </div>
              <div className="metric-tile">
                <span>Total Height</span>
                <strong>{formatLength(boq.totalHeightFt, unit)}</strong>
              </div>
            </div>

            <div className="insp-card">
              <div className="insp-card-header">
                <div>
                  <span className="eyebrow">Construction Budget</span>
                  <h3>{formatCurrency(boq.cost.totalEstimatedCost, boq.cost.currency)}</h3>
                </div>
              </div>

              <div className="field-grid two-col">
                <label className="field">
                  <span>Currency</span>
                  <select
                    value={project.estimation.currency}
                    onChange={(e) => {
                      const nextCur = e.target.value as 'INR' | 'USD';
                      onUpdateEstimation({
                        currency: nextCur,
                        ratePerSqFt: nextCur === 'INR' ? 1850 : 165,
                      });
                    }}
                  >
                    <option value="INR">₹ INR (India)</option>
                    <option value="USD">$ USD</option>
                  </select>
                </label>
                <label className="field">
                  <span>Rate / sq.ft</span>
                  <input
                    type="number"
                    step={50}
                    min={10}
                    value={project.estimation.ratePerSqFt}
                    onChange={(e) =>
                      onUpdateEstimation({ ratePerSqFt: Math.max(10, Number(e.target.value) || 100) })
                    }
                  />
                </label>
              </div>

              <div className="boq-rows">
                <div className="boq-row">
                  <span>RCC Structure &amp; Masonry</span>
                  <strong>{formatCurrency(boq.cost.structureCost, boq.cost.currency)}</strong>
                </div>
                <div className="boq-row">
                  <span>Finishing, Flooring &amp; Paint</span>
                  <strong>{formatCurrency(boq.cost.finishingCost, boq.cost.currency)}</strong>
                </div>
                <div className="boq-row">
                  <span>Elevated Plinth Extra ({formatLength(project.structure.plinthHeight, unit)})</span>
                  <strong>{formatCurrency(boq.cost.plinthCost, boq.cost.currency)}</strong>
                </div>
              </div>
            </div>

            <div className="insp-card">
              <span className="eyebrow">Floor Breakdown</span>
              <div className="boq-rows">
                {boq.floorSummaries.map((fs) => (
                  <div key={fs.floorId} className="boq-row">
                    <span>
                      {fs.floorName} ({fs.roomCount} rms · {formatLength(fs.floorHeight, unit)})
                    </span>
                    <strong>{formatArea(fs.builtUpSqFt, unit)}</strong>
                  </div>
                ))}
              </div>
            </div>

            <div className="insp-card">
              <span className="eyebrow">Estimated Material Quantities</span>
              <div className="boq-rows">
                <div className="boq-row">
                  <span>Cement (50kg Bags)</span>
                  <strong>{boq.materials.cementBags.toLocaleString()} bags</strong>
                </div>
                <div className="boq-row">
                  <span>TMT Steel Reinforcement</span>
                  <strong>{boq.materials.steelKg.toLocaleString()} kg</strong>
                </div>
                <div className="boq-row">
                  <span>Bricks / Blocks</span>
                  <strong>{boq.materials.bricksCount.toLocaleString()} nos</strong>
                </div>
                <div className="boq-row">
                  <span>Flooring Tiles</span>
                  <strong>{formatArea(boq.materials.flooringTilesSqFt, unit)}</strong>
                </div>
                <div className="boq-row">
                  <span>Interior &amp; Exterior Paint</span>
                  <strong>{boq.materials.paintLiters.toLocaleString()} L</strong>
                </div>
                <div className="boq-row">
                  <span>Doors / Windows / Stairs</span>
                  <strong>
                    {boq.totalDoors}D · {boq.totalWindows}W · {boq.totalStairs}S
                  </strong>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
