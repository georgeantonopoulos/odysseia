// worldmath.js — pure terrain & wave math, shared by game.js and node-side tests.
// No three.js dependency. Keep waveY in sync with the water shader in game.js.

export const ISLANDS = [
  { x: 0,   z: 0,    r: 62, h: 9.0, seed: 1 },  // Ιθάκη — main hub (farm, dock, sheep)
  { x: 150, z: -40,  r: 34, h: 8.0, seed: 2 },  // Νησί του Κύκλωπα (grotto north, beach south)
  { x: -40, z: -150, r: 16, h: 6.0, seed: 3 },  // Βράχοι των Σειρήνων
  { x: 56,  z: 116,  r: 12, h: 7.0, seed: 4 },  // Σκύλλα — βράχος Α (στενό πέρασμα)
  { x: 86,  z: 138,  r: 12, h: 7.0, seed: 5 },  // Σκύλλα — βράχος Β
];

// flattened plateaus: farm/dock on Ithaca, landing beach + grotto floor on Cyclops island
export const FLATS = [
  { x: 0,   z: 36,  r: 16, h: 2.1 },  // φάρμα / προβλήτα
  { x: 150, z: -14, r: 10, h: 1.3 },  // παραλία απόβασης Κυκλωπείου
  { x: 150, z: -60, r: 13, h: 1.6 },  // δάπεδο σπηλιάς (γκρότο)
];

export function noise2(x, z) {
  return Math.sin(x * 0.11 + Math.sin(z * 0.13) * 2.1) * 0.5
       + Math.sin(z * 0.09 + Math.sin(x * 0.07) * 1.7) * 0.5;
}

function smooth(k) { return k * k * (3 - 2 * k); }

export function islandH(i, x, z) {
  const I = ISLANDS[i];
  const d = Math.hypot(x - I.x, z - I.z) / I.r;
  if (d >= 1) return 0;
  const base = Math.pow(Math.cos(d * Math.PI / 2), 1.6);       // 1 at center -> 0 at rim
  const n = 0.72 + 0.28 * noise2(x * 0.6 + I.seed * 17.3, z * 0.6 + I.seed * 31.7);
  return I.h * base * n;
}

// terrain height; negative = under water. Shoreline where it crosses 0.
export function heightAt(x, z) {
  let h = 0;
  for (let i = 0; i < ISLANDS.length; i++) h = Math.max(h, islandH(i, x, z));
  h -= 1.2;
  for (const F of FLATS) {
    const d = Math.hypot(x - F.x, z - F.z) / F.r;
    if (d < 1) {
      const k = smooth(Math.min(1, Math.max(0, (d - 0.35) / 0.65)));
      h = F.h * (1 - k) + h * k;
    }
  }
  return h;
}

// which island a point stands on (-1 = open sea). Beach ring included via heightAt
// (uses flattened plateaus too), so landing shores count as the island.
export function islandAt(x, z) {
  let best = -1, bestH = -0.4;
  for (let i = 0; i < ISLANDS.length; i++) {
    const I = ISLANDS[i];
    if (Math.hypot(x - I.x, z - I.z) < I.r) {
      const h = heightAt(x, z);
      if (h > bestH) { best = i; bestH = h; }
    }
  }
  return best;
}

// MUST match the water vertex shader in game.js
export function waveY(x, z, t) {
  return Math.sin(x * 0.08 + t * 1.1) * 0.28
       + Math.sin(z * 0.06 - t * 0.9 + 1.3) * 0.22
       + Math.sin((x + z) * 0.045 + t * 0.7) * 0.18;
}
