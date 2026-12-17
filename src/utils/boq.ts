import type { HouseProject, WallSide } from '../types/architecture';

export interface FloorSummary {
  floorId: string;
  floorName: string;
  floorHeight: number;
  builtUpSqFt: number;
  enclosedSqFt: number;
  openSqFt: number;
  roomCount: number;
  doorCount: number;
  windowCount: number;
  stairCount: number;
}

export interface BOQReport {
  plotAreaSqFt: number;
  groundFootprintSqFt: number;
  groundCoveragePct: number;
  totalBuiltUpSqFt: number;
  fsiRatio: number;
  totalHeightFt: number;
  totalRooms: number;
  totalDoors: number;
  totalWindows: number;
  totalStairs: number;
  netWallAreaSqFt: number;
  floorSummaries: FloorSummary[];
  materials: {
    cementBags: number;
    steelKg: number;
    bricksCount: number;
    paintLiters: number;
    flooringTilesSqFt: number;
    concreteCubicFt: number;
  };
  cost: {
    currency: 'INR' | 'USD';
    ratePerSqFt: number;
    structureCost: number;
    finishingCost: number;
    plinthCost: number;
    totalEstimatedCost: number;
  };
}

export function calculateBOQ(project: HouseProject): BOQReport {
  const { structure, floors, estimation } = project;
  const plotAreaSqFt = Math.max(1, structure.plotWidth * structure.plotDepth);

  let totalBuiltUpSqFt = 0;
  let totalRooms = 0;
  let totalDoors = 0;
  let totalWindows = 0;
  let totalStairs = 0;
  let netWallAreaSqFt = 0;
  let totalHeightFt = structure.plinthHeight;

  const floorSummaries: FloorSummary[] = floors.map((floor) => {
    let enclosedSqFt = 0;
    let openSqFt = 0;

    for (const room of floor.rooms) {
      const area = room.width * room.depth;
      if (room.isOpenSpace) {
        openSqFt += area;
      } else {
        enclosedSqFt += area;
      }

      const sides: WallSide[] = ['north', 'south', 'east', 'west'];
      for (const side of sides) {
        if (room.isOpenSpace && room.openSides.includes(side)) continue;
        const wallLen = side === 'north' || side === 'south' ? room.width : room.depth;
        netWallAreaSqFt += wallLen * floor.floorHeight * 0.72; // factor for shared partitions
      }
    }

    for (const opening of floor.openings) {
      netWallAreaSqFt = Math.max(0, netWallAreaSqFt - opening.width * opening.height);
    }

    const doorCount = floor.openings.filter((o) => o.kind === 'door').length;
    const windowCount = floor.openings.filter((o) => o.kind === 'window').length;
    const stairCount = floor.stairs.length;
    const builtUpSqFt = enclosedSqFt + openSqFt * 0.65;

    totalBuiltUpSqFt += builtUpSqFt;
    totalRooms += floor.rooms.length;
    totalDoors += doorCount;
    totalWindows += windowCount;
    totalStairs += stairCount;
    totalHeightFt += floor.floorHeight + structure.slabThickness;

    return {
      floorId: floor.id,
      floorName: floor.name,
      floorHeight: floor.floorHeight,
      builtUpSqFt,
      enclosedSqFt,
      openSqFt,
      roomCount: floor.rooms.length,
      doorCount,
      windowCount,
      stairCount,
    };
  });

  if (project.elevation.roofType === 'flat-parapet' || project.elevation.roofType === 'pergola') {
    totalHeightFt += project.elevation.parapetHeight;
  }

  const groundFootprintSqFt = floorSummaries[0]
    ? floorSummaries[0].enclosedSqFt + floorSummaries[0].openSqFt
    : 0;
  const groundCoveragePct = Math.min(100, (groundFootprintSqFt / plotAreaSqFt) * 100);
  const fsiRatio = totalBuiltUpSqFt / plotAreaSqFt;

  // Civil engineering thumb rules (standard residential RCC construction)
  const cementBags = Math.round(totalBuiltUpSqFt * 0.42 + groundFootprintSqFt * structure.plinthHeight * 0.08);
  const steelKg = Math.round(totalBuiltUpSqFt * 3.8);
  const bricksCount = Math.round(netWallAreaSqFt * 8.5);
  const paintLiters = Math.round((netWallAreaSqFt * 1.8) / 85);
  const flooringTilesSqFt = Math.round(totalBuiltUpSqFt * 0.92);
  const concreteCubicFt = Math.round(
    totalBuiltUpSqFt * structure.slabThickness * 1.45 + groundFootprintSqFt * structure.plinthHeight * 0.25
  );

  const baseCost = totalBuiltUpSqFt * estimation.ratePerSqFt;
  const plinthFactor = Math.max(0, (structure.plinthHeight - 1.5) * 0.025);
  const plinthCost = Math.round(baseCost * plinthFactor);
  const structureCost = Math.round(baseCost * 0.56);
  const finishingCost = Math.round(baseCost * 0.44);
  const totalEstimatedCost = structureCost + finishingCost + plinthCost;

  return {
    plotAreaSqFt,
    groundFootprintSqFt,
    groundCoveragePct,
    totalBuiltUpSqFt,
    fsiRatio,
    totalHeightFt,
    totalRooms,
    totalDoors,
    totalWindows,
    totalStairs,
    netWallAreaSqFt: Math.round(netWallAreaSqFt),
    floorSummaries,
    materials: {
      cementBags,
      steelKg,
      bricksCount,
      paintLiters,
      flooringTilesSqFt,
      concreteCubicFt,
    },
    cost: {
      currency: estimation.currency,
      ratePerSqFt: estimation.ratePerSqFt,
      structureCost,
      finishingCost,
      plinthCost,
      totalEstimatedCost,
    },
  };
}

export function formatCurrency(amount: number, currency: 'INR' | 'USD'): string {
  if (currency === 'INR') {
    if (amount >= 10000000) {
      return `₹${(amount / 10000000).toFixed(2)} Cr`;
    }
    if (amount >= 100000) {
      return `₹${(amount / 100000).toFixed(2)} L`;
    }
    return `₹${Math.round(amount).toLocaleString('en-IN')}`;
  }
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}
