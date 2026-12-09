/**
 * The altimeter tab's sentences, in the units chosen in Settings (pressure
 * and elevation). Pure, checked by `npm test`, so no line on that tab can
 * name meters or hPa when feet or inHg are chosen.
 */
import { climbPerStep } from './atmosphere.ts';
import { formatChange, formatElevation, HPA_PER, type ElevationUnit, type PressureUnit } from './units.ts';

export function unitWords(u: ElevationUnit): string {
  return u === 'ft' ? 'feet' : 'meters';
}

/** Under the elevation when it comes from pressure alone. */
export function estimateLine(u: ElevationUnit): string {
  return `Estimated from pressure alone. The weather moves it by tens of ${unitWords(u)}; use your location for a better start.`;
}

/** The note at the bottom of the tab: how much climb a change in the weather reads as. */
export function weatherNote(p: PressureUnit, u: ElevationUnit, locale = 'en-US'): string {
  const { stepHpa, meters } = climbPerStep(HPA_PER[p], p);
  return `Works without signal: the climb comes from the pressure sensor. Weather moves pressure too, and ${formatChange(stepHpa, p, locale)} ${p} reads as about ${formatElevation(meters, u, locale)} ${u}, so reset just before a climb.`;
}
