/** The most places that may be added along the edges of one map: about half a second of work. */
export const MAX_ADDED = 1_000_000;

/**
 * Counts the places added along edges, over all of a map: those that keep an edge straight in longitude and
 * latitude, and those that let it curve as the projection bends it. The limit on a file's positions does not
 * bound them, nor does the budget of strokes, which is spent after them and only on what can be seen.
 */
export class Added {
  #count = 0;

  /** Throws a plain error, as the budget of strokes does, before the places are made. */
  add(count: number): void {
    this.#count += count;
    if (this.#count > MAX_ADDED) throw new Error(`Drawing too complex (more than ${MAX_ADDED} places along its edges)`);
  }
}
