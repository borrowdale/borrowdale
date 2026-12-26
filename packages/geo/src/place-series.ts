// The series that show places: each row says where one stands, what it is called, how large it is and what colours it.
import {
  color, fail, fields, list, MAX_NAME, MAX_VALUE, nullable, number, oneOf, shortText, text, unique, type Check, type Fields,
} from '@borrowdale/charts/internal';
import { notXml } from '@borrowdale/core/internal';
import { regionCentre } from './region-centre.js';
import { checkSize, checkValue, fills, lines, WITH_VALUE, type Find, type Kind, type Reader } from './series-kind.js';
import type { LonLat, Region } from './shapes.js';
import { totalOf } from './totals.js';
import { LABELS, PIE_AREAS, type MapLabels } from './types.js';

// The longest name, as that of a region.
const MAX_NAME_LENGTH = 1000;
/** The least and the most `symbolSize`, as in charts. */
const SYMBOL_SIZES = [2, 60] as const;
const PIE_SIZES = [10, 200] as const;
const PARTS = [2, 12] as const;
const PLACE_KEYS = ['longitude', 'latitude', 'x', 'y', 'id', 'name'];

/** A place as read. */
export interface Place {
  /** Where it stands: in degrees, or in the units of its plan. */
  at: LonLat;
  name: string | undefined;
  /** `undefined` for one without. That of a pie is the total of its parts. */
  size: number | undefined;
  value: number | undefined;
  /** The values of the parts of a pie, none for another place. */
  parts: readonly number[];
}

interface Places {
  /** The values on the colour axis, `undefined` for a series off it. */
  values: readonly number[] | undefined;
  places: readonly Place[];
  labels: MapLabels;
  /** How wide each of its marks is, `undefined` for a series on the size axis. */
  symbolSize: number | undefined;
}

/** What a series of each type says. */
export type PlaceRows = {
  points: Places & { symbolSize: number };
  bubble: Places & { symbolSize: undefined };
  spike: Places & { symbolSize: undefined };
  pie: Places & { parts: readonly { name: string; color: string | undefined; path: string }[] };
};

/** Reads where a row stands and what it is called: nothing for one to leave out. */
export type ReadPlace = (path: string, row: Fields) => Pick<Place, 'at' | 'name'> | undefined;

// What @borrowdale/text takes for one. Laid out as well, as texts are elsewhere, as many names as a map may have would take
// seconds to check.
const LINE_BREAK = /[\n\r\u0085\u2028\u2029]/;
/** What a place is called, for its tooltip and beside it. A table has an empty string where a name is missing. */
const name: Check<string> = (path, raw) => {
  const given = shortText(MAX_NAME_LENGTH)(path, raw);
  const stray = notXml(given);
  if (stray !== undefined) fail(path, `is not valid: Text contains ${stray}, which SVG cannot hold`);
  if (LINE_BREAK.test(given)) fail(path, 'is not valid: Text must be a single line');
  // Drawn, one character can become three. Only then is it laid out, to be refused with the reason.
  return given.length > MAX_NAME_LENGTH / 3 && given.normalize('NFC').length > MAX_NAME_LENGTH ? text(MAX_NAME_LENGTH)(path, given) : given;
};
const degreesUpTo = (most: number): Check<number> => number(-most, most);

/** Reads the places of a map of `regions`, on the `globe` or on a plan, by what finds a region by its id. */
export function placeReader(regions: readonly Region[], globe: boolean): (find: Find) => ReadPlace {
  const [across, down] = globe ? ['longitude', 'latitude'] as const : ['x', 'y'] as const;
  const [readAcross, readDown] = globe ? [degreesUpTo(180), degreesUpTo(90)] : [degreesUpTo(MAX_VALUE), degreesUpTo(MAX_VALUE)];
  // Each region is measured once, however many rows name it.
  const centres = new Map<number, LonLat | undefined>();
  const centreOf = (region: number): LonLat | undefined => {
    if (!centres.has(region)) centres.set(region, regionCentre(regions[region]!, globe));
    return centres.get(region);
  };
  return (find) => (path, row) => {
    const stray = (globe ? ['x', 'y'] : ['longitude', 'latitude']).find((key) => row.has(key));
    if (stray !== undefined) fail(`${path}.${stray}`, `is not for this map: a place on ${globe ? 'a globe has a longitude and a latitude' : 'a plan has an x and a y, in its units'}`);
    const own = row.has(across) || row.has(down) ? [row.required(across, readAcross), row.required(down, readDown)] as const : undefined;
    const named = row.optional('id', (at, raw) => ({ region: find(at, raw), called: () => name(at, String(raw)) }));
    if (own === undefined && named === undefined) fail(path, `needs ${globe ? 'a longitude and a latitude' : 'an x and a y'}, or the id of a region`);
    const region = named?.region;
    const at = own ?? (region === undefined ? undefined : centreOf(region));
    if (at === undefined) return undefined;
    return { at, name: row.optional('name', name) || (region === undefined ? undefined : regions[region]!.name) || named?.called() || undefined };
  };
}

/** What a type of series has in its rows besides where a place is and what it is called. */
interface Own {
  keys: readonly string[];
  /** Whether a row can have a value to be coloured by. */
  colored: boolean;
  /** Whether each place has to be called something. */
  named: boolean;
  /** Reads those keys: nothing for a row to leave out. */
  read: (row: Fields) => Partial<Pick<Place, 'size' | 'parts'>> | undefined;
}

/** What rows have that are a place and no more. */
export const PLAIN: Own = { keys: [], colored: true, named: false, read: () => ({}) };
const SIZED: Own = { keys: ['size'], colored: true, named: true, read: (row) => ({ size: row.required('size', checkSize) ?? undefined }) };

/** Reads the rows of a series of places, and what is written beside them. */
export function readPlaces(r: Fields, { place, rows, axis }: Reader, { keys, colored, named, read }: Own): Omit<Places, 'symbolSize'> {
  const labels = r.optional('labels', oneOf(LABELS)) ?? 'none';
  const allowed = [...PLACE_KEYS, ...keys, ...(colored ? ['value'] : [])];
  // The first row says whether they have a value to be coloured by.
  let valued: boolean | undefined;
  const places = rows((path, raw): Place | undefined => {
    const row = fields(path, raw);
    row.allow(allowed);
    valued ??= row.has('value');
    if (!valued && row.has('value')) fail(`${path}.value`, 'is not allowed: the first row has none, and either every row has one or none does');
    const found = place(path, row);
    const own = read(row);
    const given = { size: undefined, parts: [], ...own, value: valued ? row.required('value', checkValue) ?? undefined : undefined };
    if (found === undefined) return undefined;
    if (named && found.name === undefined) fail(path, 'needs a name, or the id of a region, for its tooltip to say what it is');
    return own && { ...found, ...given };
  }).filter((found) => found !== undefined);
  // Without rows, whose data may be yet to come, a colour axis says that they will have a value.
  const byValue = colored && (valued ?? axis);
  return { values: byValue ? places.flatMap((found) => (found.value === undefined ? [] : [found.value])) : undefined, places, labels };
}

const readSized = (r: Fields, reader: Reader): PlaceRows['bubble'] => ({ ...readPlaces(r, reader, SIZED), symbolSize: undefined });

/** Reads the parts of the pies of a series, each called something else. */
const checkParts: Check<PlaceRows['pie']['parts']> = (path, raw) => {
  const parts = list(...PARTS, (at, part) => {
    const p = fields(at, part);
    p.allow(['name', 'color']);
    return { path: at, name: p.required('name', text(MAX_NAME)), color: p.optional('color', color) };
  })(path, raw);
  unique(parts.map((part) => part.name), (i) => `${path}[${i}].name`);
  return parts;
};

function readPies(r: Fields, reader: Reader): PlaceRows['pie'] {
  const parts = r.required('parts', checkParts);
  const area = r.optional('area', oneOf(PIE_AREAS)) ?? 'same';
  r.optional('color', (path) => fail(path, 'is not allowed: each of the parts has a colour'));
  const amounts = nullable(list(parts.length, parts.length, checkSize));
  const places = readPlaces(r, reader, {
    keys: ['values'], colored: false, named: true,
    read: (row) => {
      const given = row.required('values', amounts);
      // Without one of them the shares of the others are not known, and a pie of nothing has none.
      if (!given?.every((amount) => amount !== null)) return undefined;
      const total = totalOf(given);
      return total === 0 ? undefined : { parts: given, size: total };
    },
  });
  if (area === 'same' && places.labels === 'value') r.optional('labels', (path) => fail(path, 'is value, which needs pies whose area is total'));
  if (area === 'total' && r.has('symbolSize')) r.optional('symbolSize', (path) => fail(path, 'is not allowed: with an area of total, sizeAxis.largest says how large pies are'));
  return { ...places, parts, symbolSize: area === 'total' ? undefined : r.optional('symbolSize', number(...PIE_SIZES)) ?? 30 };
}

// What a series of places can share a map with: anything but regions as large as their size, which lie elsewhere.
const ON_REGIONS = ['choropleth', 'regions', 'bivariate'] as const;

/** Every type of them. Bubbles and spikes do not share a map: their one size axis would stand for areas and for heights. */
export const PLACE_KINDS: { [K in keyof PlaceRows]: Kind<PlaceRows[K]> } = {
  points: {
    keys: ['labels', 'symbolSize'],
    beside: [...ON_REGIONS, 'points', 'bubble', 'spike', 'pie'],
    valued: false,
    colors: { when: WITH_VALUE, part: fills },
    sizes: undefined,
    read: (r, reader) => {
      const places = readPlaces(r, reader, PLAIN);
      if (places.labels === 'value' && places.places.length > 0 && !places.values) r.optional('labels', (path) => fail(path, 'is value, which needs a value in the rows'));
      return { ...places, symbolSize: r.optional('symbolSize', number(...SYMBOL_SIZES)) ?? 5 };
    },
  },
  bubble: {
    keys: ['labels'],
    beside: [...ON_REGIONS, 'bubble', 'pie'],
    valued: false,
    colors: { when: WITH_VALUE, part: fills },
    sizes: 'always',
    read: readSized,
  },
  spike: {
    keys: ['labels'],
    beside: [...ON_REGIONS, 'spike', 'pie'],
    valued: false,
    // Inside its lines there is next to no room.
    colors: { when: WITH_VALUE, part: lines },
    sizes: 'always',
    read: readSized,
  },
  pie: {
    keys: ['labels', 'parts', 'area', 'symbolSize'],
    // Two of them would have parts of two kinds, which a legend could not tell apart.
    beside: ON_REGIONS,
    valued: false,
    colors: undefined,
    sizes: 'with an area of total',
    read: readPies,
  },
};
