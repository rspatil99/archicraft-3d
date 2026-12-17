import type { UnitSystem } from '../types/architecture';

export const FEET_TO_METERS = 0.3048;
export const SQFT_TO_SQM = 0.09290304;

/**
 * Formats a length stored in feet into ft/in or meters.
 */
export function formatLength(feet: number, unit: UnitSystem): string {
  if (unit === 'metric') {
    const meters = feet * FEET_TO_METERS;
    return `${meters.toFixed(2)} m`;
  }
  const sign = feet < 0 ? '-' : '';
  const absFeet = Math.abs(feet);
  const wholeFeet = Math.floor(absFeet);
  const rawInches = Math.round((absFeet - wholeFeet) * 12);
  if (rawInches === 12) {
    return `${sign}${wholeFeet + 1}' 0"`;
  }
  if (rawInches === 0) {
    return `${sign}${wholeFeet}'`;
  }
  return `${sign}${wholeFeet}' ${rawInches}"`;
}

/**
 * Short blueprint label e.g. 12'6" or 3.8m
 */
export function formatCompactLength(feet: number, unit: UnitSystem): string {
  if (unit === 'metric') {
    return `${(feet * FEET_TO_METERS).toFixed(1)}m`;
  }
  const absFeet = Math.abs(feet);
  const whole = Math.floor(absFeet);
  const inches = Math.round((absFeet - whole) * 12);
  if (inches === 12) return `${whole + 1}'`;
  if (inches === 0) return `${whole}'`;
  return `${whole}'${inches}"`;
}

export function formatArea(sqFt: number, unit: UnitSystem): string {
  if (unit === 'metric') {
    return `${(sqFt * SQFT_TO_SQM).toFixed(1)} m²`;
  }
  return `${Math.round(sqFt).toLocaleString()} sq.ft`;
}

export function toDisplayUnit(feet: number, unit: UnitSystem): number {
  if (unit === 'metric') {
    return Number((feet * FEET_TO_METERS).toFixed(2));
  }
  return Number(feet.toFixed(2));
}

export function fromDisplayUnit(value: number, unit: UnitSystem): number {
  if (unit === 'metric') {
    return Number((value / FEET_TO_METERS).toFixed(3));
  }
  return Number(value.toFixed(3));
}

export function unitSuffix(unit: UnitSystem): string {
  return unit === 'metric' ? 'm' : 'ft';
}

export function snapToGrid(value: number, step = 0.5): number {
  return Math.round(value / step) * step;
}

export function createId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}
