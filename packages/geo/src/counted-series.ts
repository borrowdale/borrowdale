// The series that show how many places lie where: as hexagons, or as the density of places. Both count places on the
// drawing, so they are only for maps that keep areas in proportion.
import { fail, formatShare, number, oneOf, rising } from '@borrowdale/charts/internal';
import { PLAIN, readPlaces, type Place } from './place-series.js';
import { fills, type Kind } from './series-kind.js';
import { DENSITY_DISPLAYS, REDUCERS, type DensityDisplay, type HexbinReducer } from './types.js';

const BIN_WIDTHS = [4, 1000] as const;
const BANDWIDTHS = [2, 1000] as const;
// As many as a colour axis can have classes, and two, for there to be a band between them.
const SHARES = [2, 12] as const;
const DEFAULT_SHARES = [0.05, 0.1, 0.2, 0.4, 0.6, 0.8];

interface Counted {
  /** What it puts on the colour axis: the shares of a density, in percent, and nothing yet for hexagons, which are counted on the placed map. */
  values: readonly number[];
  places: readonly Place[];
}

/** What a series of each type says. */
export type CountRows = {
  hexbin: Counted & { binWidth: number; binWidthGiven: boolean; reduce: HexbinReducer };
  density: Counted & { display: DensityDisplay; bandwidth: number | undefined; shares: readonly number[] };
};

const share = number(0.001, 0.999);
/** Shares of the peak, each above the one before, as precise as they are written: to a ten-thousandth of a percent. */
const checkShares = rising('share', ...SHARES, (path, raw) => Number(share(path, raw).toFixed(6)));

// They lie over the regions and take the colour axis, so that regions by value cannot stand beside them. Nor can places
// with a value in their rows, which is told where the colours are read.
const BESIDE = ['regions', 'points', 'bubble', 'spike', 'pie'] as const;

/** Every type of them. */
export const COUNT_KINDS: { [K in keyof CountRows]: Kind<CountRows[K]> } = {
  hexbin: {
    keys: ['binWidth', 'reduce'],
    beside: BESIDE,
    valued: false,
    colors: { when: 'always', part: fills },
    sizes: undefined,
    read: (r, reader) => {
      const reduce = r.optional('reduce', oneOf(REDUCERS)) ?? 'count';
      const { marks: places, values } = readPlaces(r, reader, PLAIN);
      // Without rows, whose data may be yet to come, no value is lacking.
      if (reduce !== 'count' && places.length > 0 && !values) r.optional('reduce', (path) => fail(path, `is ${reduce}, which needs a value in the rows`));
      return { places, values: [], reduce, binWidth: r.optional('binWidth', number(...BIN_WIDTHS)) ?? 16, binWidthGiven: r.has('binWidth') };
    },
  },
  density: {
    keys: ['display', 'bandwidth', 'shares'],
    beside: BESIDE,
    valued: false,
    colors: { when: 'always', part: ({ display }) => (display === 'lines' ? 'stroke' : 'fill') },
    sizes: undefined,
    read: (r, reader) => {
      const { marks: places } = readPlaces(r, reader, PLAIN);
      const shares = r.optional('shares', checkShares) ?? DEFAULT_SHARES;
      return {
        places, shares, values: shares.map((share) => Number(formatShare(share))),
        display: r.optional('display', oneOf(DENSITY_DISPLAYS)) ?? 'filled',
        bandwidth: r.optional('bandwidth', number(...BANDWIDTHS)),
      };
    },
  },
};
