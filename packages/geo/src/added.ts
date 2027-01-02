import { Steps } from '@borrowdale/charts/internal';

/** The most places that may be added along the edges of one map: about half a second of work. */
export const MAX_ADDED = 1_000_000;

/**
 * The places added along edges, over all of a map: those that keep an edge straight in longitude and latitude, those that
 * let it curve as the projection bends it, and those of the ways between places. Neither the limit on a file's positions
 * nor the budget of strokes bounds them.
 */
export class Added extends Steps {
  constructor() {
    super(MAX_ADDED, 'places along its edges');
  }
}
