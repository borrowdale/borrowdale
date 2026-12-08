// d3's seeded linear congruential generator, the same in d3-hierarchy 3.1.3's src/lcg.js and in
// d3-force 3.0.1 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md). Circle packing and
// the force layout each start a fresh one, so a layout draws the same numbers whatever was laid out
// before it.

/** Numbers in [0, 1) from seed 1: exact in doubles, as a × s + c stays below 2^53. */
export function lcg(): () => number {
  let s = 1;
  return () => (s = (1664525 * s + 1013904223) % 4294967296) / 4294967296;
}
