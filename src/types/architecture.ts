export type UnitSystem = 'imperial' | 'metric';

export type WallSide = 'north' | 'south' | 'east' | 'west';

export type RoomType =
  | 'living'
  | 'bedroom'
  | 'kitchen'
  | 'bathroom'
  | 'dining'
  | 'balcony'
  | 'porch'
  | 'stairwell'
  | 'garage'
  | 'pooja'
  | 'study'
  | 'custom';

export type FloorMaterial =
  | 'tile'
  | 'wood'
  | 'marble'
  | 'concrete'
  | 'granite'
  | 'grass';

export type DoorStyle = 'main-double' | 'flush' | 'sliding-glass' | 'archway';
export type WindowStyle = 'casement' | 'picture' | 'french' | 'ventilator';
export type OpeningKind = 'door' | 'window';

export type StairType = 'straight' | 'l-shaped' | 'u-shaped' | 'spiral';
export type StairMaterial = 'concrete' | 'wood' | 'marble' | 'steel';

export type RoofType = 'flat-parapet' | 'gable' | 'hip' | 'pergola';
export type CladdingStyle = 'none' | 'wood-slats' | 'stone-band' | 'grooves';
export type RailingStyle = 'glass' | 'metal' | 'concrete';
export type PillarShape = 'square' | 'round';

export type CutawayMode = 'all' | 'up-to-active' | 'active-only' | 'dollhouse';
export type CameraPreset =
  | 'orbit'
  | 'interior'
  | 'front'
  | 'back'
  | 'left'
  | 'right'
  | 'top'
  | 'walkthrough';

export type ViewMode = 'split' | '2d' | '3d';

export interface Room {
  id: string;
  name: string;
  type: RoomType;
  /** X position in feet from plot west edge */
  x: number;
  /** Z position in feet from plot north edge */
  z: number;
  /** Width along X axis (East-West) in feet */
  width: number;
  /** Depth along Z axis (North-South) in feet */
  depth: number;
  wallColor: string;
  floorMaterial: FloorMaterial;
  floorColor: string;
  isOpenSpace: boolean;
  openSides: WallSide[];
  hasPillars: boolean;
}

export interface Opening {
  id: string;
  roomId: string;
  wall: WallSide;
  kind: OpeningKind;
  style: DoorStyle | WindowStyle;
  /** Normalized center position along wall (0.12 to 0.88) */
  offsetRatio: number;
  /** Width in feet */
  width: number;
  /** Height in feet */
  height: number;
  /** Distance from floor finish level in feet (0 for doors) */
  sillHeight: number;
  frameColor: string;
  hasSunshade: boolean;
}

export interface Staircase {
  id: string;
  name: string;
  type: StairType;
  /** Top-left X in feet */
  x: number;
  /** Top-left Z in feet */
  z: number;
  /** Footprint width in feet */
  width: number;
  /** Footprint length in feet */
  length: number;
  rotation: 0 | 90 | 180 | 270;
  direction: 'left' | 'right';
  material: StairMaterial;
  hasRailing: boolean;
  cutSlabAbove: boolean;
}

export interface Pillar {
  id: string;
  x: number;
  z: number;
  /** Diameter or side width in feet */
  size: number;
  shape: PillarShape;
  color: string;
}

export interface FloorPlan {
  id: string;
  index: number;
  name: string;
  /** Clear floor-to-floor height in feet */
  floorHeight: number;
  rooms: Room[];
  openings: Opening[];
  stairs: Staircase[];
  pillars: Pillar[];
}

export interface StructureSettings {
  plotWidth: number;
  plotDepth: number;
  /** Raised foundation / plinth height above ground level (ft) */
  plinthHeight: number;
  /** Horizontal projection of plinth band beyond ground walls (ft) */
  plinthProjection: number;
  defaultFloorHeight: number;
  slabThickness: number;
  exteriorWallThickness: number;
  interiorWallThickness: number;
  showPlinthSteps: boolean;
  showBoundaryWall: boolean;
  boundaryWallHeight: number;
  showGroundPlot: boolean;
}

export interface ElevationSettings {
  roofType: RoofType;
  parapetHeight: number;
  roofPitch: number;
  roofOverhang: number;
  showMumty: boolean;
  exteriorWallColor: string;
  accentWallColor: string;
  plinthColor: string;
  roofColor: string;
  trimColor: string;
  claddingStyle: CladdingStyle;
  railingStyle: RailingStyle;
  pillarShape: PillarShape;
  showChajjas: boolean;
}

export interface EnvironmentSettings {
  /** Time of day from 6 (6 AM) to 22 (10 PM) */
  sunHour: number;
  showShadows: boolean;
  showGrid: boolean;
  cutawayMode: CutawayMode;
}

export interface EstimationSettings {
  currency: 'INR' | 'USD';
  ratePerSqFt: number;
}

export interface HouseProject {
  id: string;
  name: string;
  updatedAt: number;
  unitSystem: UnitSystem;
  structure: StructureSettings;
  elevation: ElevationSettings;
  environment: EnvironmentSettings;
  estimation: EstimationSettings;
  floors: FloorPlan[];
}

export type SelectionTarget =
  | { kind: 'room'; id: string }
  | { kind: 'opening'; id: string }
  | { kind: 'stair'; id: string }
  | { kind: 'pillar'; id: string }
  | null;

export interface RoomTypeMeta {
  type: RoomType;
  label: string;
  shortLabel: string;
  blueprintFill: string;
  defaultWallColor: string;
  defaultFloorMaterial: FloorMaterial;
  defaultFloorColor: string;
  defaultWidth: number;
  defaultDepth: number;
  isOpenSpace?: boolean;
}

export const ROOM_TYPE_CATALOG: RoomTypeMeta[] = [
  {
    type: 'living',
    label: 'Living Hall',
    shortLabel: 'Living',
    blueprintFill: '#EBF4F6',
    defaultWallColor: '#F5F2EB',
    defaultFloorMaterial: 'marble',
    defaultFloorColor: '#ECE7DF',
    defaultWidth: 14,
    defaultDepth: 14,
  },
  {
    type: 'bedroom',
    label: 'Bedroom',
    shortLabel: 'Bedroom',
    blueprintFill: '#F4EFE8',
    defaultWallColor: '#F6F1EA',
    defaultFloorMaterial: 'wood',
    defaultFloorColor: '#C9A882',
    defaultWidth: 12,
    defaultDepth: 12,
  },
  {
    type: 'kitchen',
    label: 'Kitchen',
    shortLabel: 'Kitchen',
    blueprintFill: '#F8F0E5',
    defaultWallColor: '#FAF7F2',
    defaultFloorMaterial: 'tile',
    defaultFloorColor: '#DDD6CA',
    defaultWidth: 10,
    defaultDepth: 10,
  },
  {
    type: 'dining',
    label: 'Dining Area',
    shortLabel: 'Dining',
    blueprintFill: '#EFF3EA',
    defaultWallColor: '#F4F3EE',
    defaultFloorMaterial: 'marble',
    defaultFloorColor: '#E7E2D8',
    defaultWidth: 10,
    defaultDepth: 10,
  },
  {
    type: 'bathroom',
    label: 'Bathroom / WC',
    shortLabel: 'Bath',
    blueprintFill: '#E6F0F4',
    defaultWallColor: '#EEF2F3',
    defaultFloorMaterial: 'tile',
    defaultFloorColor: '#C5D0D3',
    defaultWidth: 6,
    defaultDepth: 8,
  },
  {
    type: 'balcony',
    label: 'Balcony',
    shortLabel: 'Balcony',
    blueprintFill: '#E8F3EC',
    defaultWallColor: '#EFECE6',
    defaultFloorMaterial: 'granite',
    defaultFloorColor: '#B8B5AE',
    defaultWidth: 12,
    defaultDepth: 5,
    isOpenSpace: true,
  },
  {
    type: 'porch',
    label: 'Porch / Veranda',
    shortLabel: 'Porch',
    blueprintFill: '#EDF2E7',
    defaultWallColor: '#EFECE6',
    defaultFloorMaterial: 'granite',
    defaultFloorColor: '#ABA69E',
    defaultWidth: 12,
    defaultDepth: 6,
    isOpenSpace: true,
  },
  {
    type: 'stairwell',
    label: 'Stair Lobby',
    shortLabel: 'Stairs',
    blueprintFill: '#F0ECE7',
    defaultWallColor: '#F3F0EA',
    defaultFloorMaterial: 'marble',
    defaultFloorColor: '#E2DDD4',
    defaultWidth: 8,
    defaultDepth: 12,
  },
  {
    type: 'garage',
    label: 'Car Parking',
    shortLabel: 'Parking',
    blueprintFill: '#ECECEC',
    defaultWallColor: '#E9E6E0',
    defaultFloorMaterial: 'concrete',
    defaultFloorColor: '#9E9B95',
    defaultWidth: 11,
    defaultDepth: 16,
    isOpenSpace: true,
  },
  {
    type: 'pooja',
    label: 'Pooja Room',
    shortLabel: 'Pooja',
    blueprintFill: '#FAF2E1',
    defaultWallColor: '#FBF5E8',
    defaultFloorMaterial: 'marble',
    defaultFloorColor: '#EFEAE0',
    defaultWidth: 6,
    defaultDepth: 6,
  },
  {
    type: 'study',
    label: 'Study / Office',
    shortLabel: 'Study',
    blueprintFill: '#EAEFF5',
    defaultWallColor: '#F2F4F6',
    defaultFloorMaterial: 'wood',
    defaultFloorColor: '#C3A27C',
    defaultWidth: 10,
    defaultDepth: 10,
  },
  {
    type: 'custom',
    label: 'Custom Room',
    shortLabel: 'Room',
    blueprintFill: '#F2F1ED',
    defaultWallColor: '#F4F2ED',
    defaultFloorMaterial: 'tile',
    defaultFloorColor: '#DEDAD2',
    defaultWidth: 10,
    defaultDepth: 10,
  },
];

export function getRoomMeta(type: RoomType): RoomTypeMeta {
  return ROOM_TYPE_CATALOG.find((r) => r.type === type) ?? ROOM_TYPE_CATALOG[ROOM_TYPE_CATALOG.length - 1];
}
