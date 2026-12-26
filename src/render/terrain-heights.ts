import { TileType } from '../data/world';
import type { World } from '../sim/world';
import { hash3Float } from '../sim/rng';

/**
 * Ufer: Anteil Wasser rund um einen Punkt (0 = Land, 0,5 = gerade Uferkante, 1 = offenes Wasser),
 * weich über einen Kreis von einem Feld gemittelt. Dadurch werden die Treppenstufen der Felder zu
 * runden Buchten. Felder ohne Wasser in der Nachbarschaft haben überall genau 0.
 */
export function waterShare(world: World, x: number, z: number): number {
  const { size, tiles } = world;
  const tx = Math.floor(x);
  const tz = Math.floor(z);
  let sum = 0;
  for (let j = tz - 1; j <= tz + 1; j++) {
    if (j < 0 || j >= size) continue;
    const wz = tent(j + 1 - z) - tent(j - z);
    if (wz <= 0) continue;
    for (let i = tx - 1; i <= tx + 1; i++) {
      if (i < 0 || i >= size || tiles[j * size + i] !== TileType.Water) continue;
      sum += wz * (tent(i + 1 - x) - tent(i - x));
    }
  }
  return sum;
}

/** Aufsummierte Zeltfunktion mit Radius 1. */
function tent(v: number): number {
  if (v <= -1) return 0;
  if (v >= 1) return 1;
  return v < 0 ? ((1 + v) * (1 + v)) / 2 : 1 - ((1 - v) * (1 - v)) / 2;
}

/** Höhe am Ufer: `base` = Land ohne Wasser, `share` = Wasseranteil. Die Wasserlinie liegt bei gut 0,4. */
export function shoreHeight(base: number, share: number): number {
  const t = Math.min(1, Math.max(0, (share - 0.1) / 0.8));
  const s = t * t * (3 - 2 * t);
  return base + (WATER_BED - base) * s;
}

/** Grund offener Gewässer. */
const WATER_BED = -0.8;

/**
 * Rein optische Höhen an den Ecken der Felder ((size+1)² Werte).
 * Baubare Felder bleiben fast flach, Felsen wölben sich auf, Wasser senkt sich ab.
 */
export function computeCornerHeights(world: World): GroundHeights {
  const { size, tiles, relief, seed } = world;
  const side = size + 1;
  const corners = new Float32Array(side * side);
  const land = new Float32Array(side * side);

  for (let cy = 0; cy <= size; cy++) {
    for (let cx = 0; cx <= size; cx++) {
      let groundSum = 0;
      let groundN = 0;
      let rockSum = 0;
      let rockN = 0;
      let water = false;
      for (let k = 0; k < 4; k++) {
        const tx = cx - 1 + (k & 1);
        const ty = cy - 1 + (k >> 1);
        if (tx < 0 || ty < 0 || tx >= size || ty >= size) continue;
        const i = ty * size + tx;
        const t = tiles[i];
        if (t === TileType.Water) {
          water = true;
        } else if (t === TileType.Rock) {
          rockSum += 0.3 + (relief[i] / 255) * 2.8;
          rockN++;
        } else {
          groundSum += t === TileType.Deposit ? 0.05 : 0.02;
          groundN++;
        }
      }
      const jitter = hash3Float(cx, cy, seed) - 0.5;
      let height: number;
      let dry: number;
      if (cx === 0 || cy === 0 || cx === size || cy === size) {
        height = dry = -1.0; // Kartenrand fällt sanft ins Meer ab
      } else if (water) {
        // Ecken am Wasser: Landhöhe, dann nach dem Wasseranteil abgesenkt
        dry = groundN > 0 ? groundSum / groundN : rockN > 0 ? rockSum / rockN : 0;
        height = shoreHeight(dry, waterShare(world, cx, cy));
      } else if (groundN > 0) {
        height = dry = groundSum / groundN + jitter * 0.07;
      } else {
        height = dry = rockSum / rockN + jitter * 0.5;
      }
      corners[cy * side + cx] = height;
      land[cy * side + cx] = dry;
    }
  }
  return { corners, land };
}

/** Höhen an den Feldecken: sichtbar (`corners`) und ohne Absenkung am Wasser (`land`). */
export interface GroundHeights {
  corners: Float32Array;
  land: Float32Array;
}

/** Liegt das Feld am oder im Wasser (irgendeine Ecke ist abgesenkt)? */
export function isShore(h: GroundHeights, size: number, x: number, y: number): boolean {
  const side = size + 1;
  const i = y * side + x;
  for (const k of [i, i + 1, i + side, i + side + 1]) if (h.corners[k] !== h.land[k]) return true;
  return false;
}

/** Höhe des Ufers an einem beliebigen Punkt im Feld (x, y); `share` = Wasseranteil dort. */
export function shoreAt(
  h: GroundHeights,
  size: number,
  x: number,
  y: number,
  px: number,
  pz: number,
  share: number,
): number {
  const side = size + 1;
  const i = y * side + x;
  const u = px - x;
  const v = pz - y;
  const l = h.land;
  const top = l[i] + (l[i + 1] - l[i]) * u;
  const bottom = l[i + side] + (l[i + side + 1] - l[i + side]) * u;
  return shoreHeight(top + (bottom - top) * v, share);
}

/** Mittlere Höhe eines Feldes aus seinen vier Ecken. */
export function tileHeight(heights: Float32Array, size: number, x: number, y: number): number {
  const side = size + 1;
  const i = y * side + x;
  return (heights[i] + heights[i + 1] + heights[i + side] + heights[i + side + 1]) * 0.25;
}
