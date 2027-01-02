// The series that show lines from place to place: each row says where one starts and ends, what it passes on the way, how
// much it carries and what colours it.
import { fail, fields, list, number, oneOf, type Check, type Fields } from '@borrowdale/charts/internal';
import { checkName, PLACE_KEYS } from './place-series.js';
import { checkSize, fills, lines, rowValues, WITH_VALUE, type Kind, type Marked, type Reader } from './series-kind.js';
import type { LonLat } from './shapes.js';
import { LABELS, LINKS, type LineLinks } from './types.js';

// The most places a line can pass on its way.
const MAX_VIA = 1000;
// The most a leg can be pushed aside, as a share of its length.
const MAX_BEND = 0.5;
// How wide a route is, in units of the drawing.
const ROUTE_WIDTH = 1.8;

/** An end of a line: where it is, and what it is called. */
interface End {
  at: LonLat;
  name: string | undefined;
}

/** A line as read. */
export interface Journey {
  /** The places it runs through in order, its ends included. */
  places: readonly LonLat[];
  from: End;
  to: End;
  name: string | undefined;
  size: number | undefined;
  value: number | undefined;
}

interface Journeys extends Marked<Journey> {
  links: LineLinks;
  bend: number;
}

/** What a series of each type says. */
export type LineRows = {
  route: Journeys & { extent: number };
  flow: Journeys & { extent: undefined };
};

const KEYS = ['from', 'to', 'via', 'name', 'value'];

/** Reads the lines of a series, as wide as a size where they are `sized`, and how they are drawn where the spec does not say. */
function readJourneys(
  r: Fields, { place, rows, axis, reserve, noWay }: Reader, { sized, links, bend }: { sized: boolean; links: LineLinks; bend: number },
): Omit<Journeys, 'extent'> {
  const labels = r.optional('labels', oneOf(LABELS)) ?? 'none';
  const allowed = sized ? [...KEYS, 'size'] : KEYS;
  const end: Check<(End & { path: string }) | undefined> = (path, raw) => {
    const stop = fields(path, raw);
    stop.allow(PLACE_KEYS);
    const found = place(path, stop);
    return found && { ...found, path };
  };
  const given = rowValues();
  const marks = rows((path, raw): Journey | undefined => {
    const row = fields(path, raw);
    row.allow(allowed);
    given.expect(path, row);
    const from = row.required('from', end);
    const via = row.optional('via', list(0, MAX_VIA, end, reserve)) ?? [];
    const to = row.required('to', end);
    const own = {
      name: row.optional('name', checkName) || undefined,
      size: sized ? row.required('size', checkSize) ?? undefined : undefined,
      value: given.read(row),
    };
    const stops = [from, ...via, to].filter((stop) => stop !== undefined);
    // One whose place is not known leaves no line to draw.
    if (from === undefined || to === undefined || stops.length < via.length + 2) return undefined;
    stops.slice(1).forEach((stop, i) => {
      const before = stops[i]!;
      const problem = noWay(before.at, stop.at);
      if (problem === 'same') fail(stop.path, `is the same place as ${before.path}: a line needs to get from one place to another`);
      if (problem === 'opposite') {
        fail(stop.path, `is opposite ${before.path} on the globe, where every way is as short: give a stop in ${path}.via`);
      }
    });
    return { places: stops.map(({ at }) => at), from, to, ...own };
  }).filter((journey) => journey !== undefined);
  const values = given.of(marks, axis);
  if (labels === 'value' && !sized && !values && marks.length > 0) r.optional('labels', (path) => fail(path, 'is value, which needs a value in the rows'));
  return {
    values,
    marks,
    labels,
    links: r.optional('links', oneOf(LINKS)) ?? links,
    bend: r.optional('bend', number(-MAX_BEND, MAX_BEND)) ?? bend,
  };
}

const OWN_KEYS = ['labels', 'links', 'bend'] as const;
// Anything but regions as large as their size, which do not lie where they are on the map.
const BESIDE = ['choropleth', 'regions', 'bivariate', 'points', 'bubble', 'spike', 'pie', 'hexbin', 'density', 'route', 'flow'] as const;

/** Every type of them. Flows do not share a map with bubbles, spikes or pies by their total, as one size axis would serve both. */
export const LINE_KINDS: { [K in keyof LineRows]: Kind<LineRows[K]> } = {
  route: {
    keys: OWN_KEYS,
    beside: BESIDE,
    valued: false,
    colors: { when: WITH_VALUE, part: lines },
    sizes: undefined,
    read: (r, reader) => ({ ...readJourneys(r, reader, { sized: false, links: 'line', bend: 0 }), extent: ROUTE_WIDTH }),
  },
  flow: {
    keys: OWN_KEYS,
    beside: BESIDE,
    valued: false,
    colors: { when: WITH_VALUE, part: fills },
    sizes: 'always',
    // Bent, as there and back would hide one another.
    read: (r, reader) => ({ ...readJourneys(r, reader, { sized: true, links: 'arrow', bend: 0.15 }), extent: undefined }),
  },
};
