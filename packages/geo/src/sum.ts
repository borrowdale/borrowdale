// Ported from d3-array 3.2.4's Adder (Copyright 2010-2023 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md),
// which follows Python's math.fsum. It keeps its partial sums in a list that grows as needed, where d3
// has room for 32.

/**
 * A sum of many numbers rounded once, at the end. The area of a ring is the difference of large terms of
 * both signs, and its sign says which side of the ring is inside.
 */
export class Sum {
  // What has been added so far, exactly, as numbers that do not overlap, the smallest first.
  readonly #partials: number[] = [];

  add(value: number): void {
    const partials = this.#partials;
    let x = value;
    let kept = 0;
    for (const y of partials) {
      const high = x + y;
      const low = Math.abs(x) < Math.abs(y) ? x - (high - y) : y - (high - x);
      if (low !== 0) partials[kept++] = low;
      x = high;
    }
    partials[kept] = x;
    partials.length = kept + 1;
  }

  /** The sum, 0 when nothing was added. */
  value(): number {
    const partials = this.#partials;
    let n = partials.length;
    let high = 0;
    let low = 0;
    while (n > 0 && low === 0) {
      const x = high;
      const y = partials[--n]!;
      high = x + y;
      low = y - (high - x);
    }
    // Halfway between two numbers, the partials below decide which way to round.
    if (n > 0 && low * partials[n - 1]! > 0) {
      const doubled = low * 2;
      const rounded = high + doubled;
      if (doubled === rounded - high) return rounded;
    }
    return high;
  }
}
