import type { Limits, NameKeys } from '../../src/map-file.js';

/** Ids and names from where a file has them by default. */
export const DEFAULT_NAMES: NameKeys = { id: undefined, name: undefined };
/** Room for any number of regions and positions. */
export const unlimited: Limits = { regions: () => {}, positions: () => {} };
/** Room for no position. */
export const refuse: Limits = {
  ...unlimited,
  positions() {
    throw new Error('no room');
  },
};
/** The message of the error `read` throws, whole, or `undefined` when it throws none. */
export function messageOf(read: () => unknown): string | undefined {
  try {
    read();
    return undefined;
  } catch (error) {
    return (error as Error).message;
  }
}
