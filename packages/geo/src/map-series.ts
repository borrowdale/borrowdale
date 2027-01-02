// Reading the series of a map: what every one has, which can share a map, and the rest by the reader of its type. A region
// stands in one series of regions at most.
import {
  aSeries, checkStyle, color, enumerated, fail, fields, list, MAX_NAME, oneOf, shortText, show, text, unique, type Check, type Fields,
} from '@borrowdale/charts/internal';
import type { SketchStyle } from '@borrowdale/core';
import { COUNT_KINDS, type CountRows } from './counted-series.js';
import { LINE_KINDS, type LineRows } from './line-series.js';
import { PLACE_KINDS, placeReader, type PlaceRows } from './place-series.js';
import { REGION_KINDS, type RegionRows } from './region-series.js';
import type { ColoredPart, Find, Kind, When } from './series-kind.js';
import type { Region } from './shapes.js';
import { UNMATCHED, type MapSeriesType } from './types.js';
import { noWayOn } from './ways.js';

const MAX_SERIES = 100;
// The most rows the series of a map may have in all, those left out included.
const MAX_ROWS = 100_000;
// The longest id a map can have. In a row an id is only looked up, so it is not measured, as text that is drawn is.
const MAX_ID = 1000;
// How many of a map's ids an error gives as examples.
const EXAMPLES = 3;

interface CheckedSeriesBase {
  /** Where it is in the spec, as an error names it. */
  path: string;
  name: string;
  color: string | undefined;
  style: SketchStyle;
}

type Rows = RegionRows & PlaceRows & LineRows & CountRows;
/** The types that show something of regions, those that show places, those that join them with lines, and those that count them. */
export type RegionSeriesType = keyof RegionRows;
export type PlaceSeriesType = keyof PlaceRows;
export type LineSeriesType = keyof LineRows;
/** Those that draw a mark for each row. */
export type MarkedSeriesType = PlaceSeriesType | LineSeriesType;
export type CountSeriesType = keyof CountRows;

/** A series of type `K`, or of one of them. */
export type SeriesOf<K extends MapSeriesType> = { [T in K]: CheckedSeriesBase & { type: T } & Rows[T] }[K];
export type CheckedMapSeries = SeriesOf<MapSeriesType>;

/** The series of `series` that are of `type`. */
export function seriesOf<K extends MapSeriesType>(series: readonly CheckedMapSeries[], type: K): SeriesOf<K>[] {
  return series.filter((entry): entry is Extract<CheckedMapSeries, SeriesOf<K>> => entry.type === type);
}

/** Every type. A `Record`, so one added without its entry fails to compile. */
const KINDS: { [K in MapSeriesType]: Kind<Rows[K]> } = { ...REGION_KINDS, ...PLACE_KINDS, ...LINE_KINDS, ...COUNT_KINDS };
const TYPES = Object.keys(KINDS) as MapSeriesType[];

const isOfRegions = (type: MapSeriesType): boolean => Object.hasOwn(REGION_KINDS, type);
/** Gives the series of a map that are of `kinds`, in their order. */
const among = <K extends MapSeriesType>(kinds: { [T in K]: unknown }) => (series: readonly CheckedMapSeries[]): SeriesOf<K>[] =>
  series.filter((entry): entry is Extract<CheckedMapSeries, SeriesOf<K>> => Object.hasOwn(kinds, entry.type));
/** Those that show places, those that show lines, and both: they draw a mark for each row. */
export const placeSeries = among<PlaceSeriesType>(PLACE_KINDS);
export const lineSeries = among<LineSeriesType>(LINE_KINDS);
export const markedSeries = among<MarkedSeriesType>({ ...PLACE_KINDS, ...LINE_KINDS });
/** The one that counts places, if there is one: two cannot share a map. */
export const countSeries = (series: readonly CheckedMapSeries[]): SeriesOf<CountSeriesType> | undefined => among<CountSeriesType>(COUNT_KINDS)(series)[0];
/** Whether one of `series` paints regions. */
export const paintsRegions = (series: readonly CheckedMapSeries[]): boolean => series.some(({ type }) => isOfRegions(type));

const canShare = (a: MapSeriesType, b: MapSeriesType): boolean => KINDS[a].beside.includes(b) || KINDS[b].beside.includes(a);

/** The first of `series` that shows values, if one does: on its map, a region without a value is drawn as such. */
export const valuedSeries = (series: readonly CheckedMapSeries[]): CheckedMapSeries | undefined => series.find(({ type }) => KINDS[type].valued);

/** The types that show values, as an error names them. */
export const VALUED_TYPES = enumerated(TYPES.filter((type) => KINDS[type].valued), 'or');

/** What a series puts on the colour axis, and what of it is coloured there: nothing for one off it. */
export function encodingOf(series: CheckedMapSeries): { values: number[]; paints: ColoredPart } | undefined {
  // One cast, as for the reader of a type.
  const colors = KINDS[series.type].colors as Kind<CheckedMapSeries>['colors'];
  return colors && series.values && { values: [...series.values.values()], paints: colors.part(series) };
}

/** The types on an axis, by `when` they are, as an error names them: those that always are, then the others with what that takes. */
function typesOn(when: (kind: { colors: { when: When } | undefined; sizes: When | undefined }) => When | undefined): string[] {
  const typesBy = (condition: string): MapSeriesType[] => TYPES.filter((type) => when(KINDS[type]) === condition);
  const conditions = new Set(TYPES.flatMap((type) => when(KINDS[type]) ?? []));
  conditions.delete('always');
  return [...typesBy('always'), ...[...conditions].map((condition) => `or ${enumerated(typesBy(condition), 'or')} ${condition}`)];
}
export const COLORED_TYPES = typesOn(({ colors }) => colors?.when);
export const SIZED_TYPES = typesOn(({ sizes }) => sizes);

/** An id as text: a file that numbers its regions gives `1`, and a table of values may give `'1'`. */
const id: Check<string> = (path, raw) => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return String(raw);
  if (typeof raw !== 'string') fail(path, `must be a string or a number, got ${show(raw)}`);
  return shortText(MAX_ID)(path, raw);
};

/** Reads `series`, whose ids are those of `regions`, on the `globe` or on a plan. */
export function checkMapSeries(r: Fields, regions: readonly Region[], globe: boolean): CheckedMapSeries[] {
  const known = new Map(regions.flatMap((region, i) => (region.id === undefined ? [] : [[region.id, i]])));
  // Where each region is given, to name it when it is given again.
  const taken = new Map<number, string>();
  let rows = 0;
  const reserve = (count: number): void => {
    rows += count;
    if (rows > MAX_ROWS) fail('series', `hold at least ${rows} rows in all, more than ${MAX_ROWS}`);
  };
  const needIds = (): void => {
    if (known.size === 0) fail('map', `has no region with an id for its series to name: ${globe ? 'say in key which property holds it' : 'give its regions an id'}`);
  };
  const placesBy = placeReader(regions, globe);
  const noWay = noWayOn(regions, globe);
  const above: { path: string; type: MapSeriesType }[] = [];
  const series = r.optional('series', list(1, MAX_SERIES, (path, raw): CheckedMapSeries => {
    const s = fields(path, raw);
    const type = s.required('type', oneOf(TYPES));
    // Told before anything else about it: no other correction would let it stand there.
    const other = above.find((entry) => !canShare(type, entry.type));
    if (other) fail(path, `is ${aSeries(type)}, which cannot share a map with ${other.path}, ${aSeries(other.type)}`);
    above.push({ path, type });
    s.allow(['type', 'name', 'data', 'unmatched', 'color', 'style', ...KINDS[type].keys]);
    const leaveOut = s.optional('unmatched', oneOf(UNMATCHED)) === 'leave-out';
    const match: Find = (at, given) => {
      const name = id(at, given);
      needIds();
      return known.get(name) ?? (leaveOut ? undefined : failUnmatched(at, name, regions));
    };
    const find: Find = (at, given) => {
      const region = match(at, given);
      if (region === undefined) return undefined;
      const before = taken.get(region);
      if (before !== undefined) fail(at, `is ${show(regions[region]!.id)}, as ${before} is: a region takes one row`);
      taken.set(region, at);
      return region;
    };
    const base = {
      path,
      name: s.required('name', text(MAX_NAME)),
      color: s.optional('color', color),
      style: s.optional('style', checkStyle) ?? {},
    };
    if (isOfRegions(type)) {
      if (base.style.stroke !== undefined) fail(`${path}.style.stroke`, 'is not allowed: outlines are drawn in the style of the map');
      needIds();
    }
    const reader = { find, place: placesBy(match), rows: <T>(row: Check<T>) => s.required('data', list(0, MAX_ROWS, row, reserve)), reserve, noWay, axis: r.has('colorAxis') };
    // One cast: the reader of `type` gives the rows of that type, which TypeScript cannot follow through a lookup by a union key.
    return { type, ...base, ...KINDS[type].read(s, reader) } as CheckedMapSeries;
  })) ?? [];
  unique(series.map(({ name }) => name), (i) => `series[${i}].name`);
  return withoutSpare(series);
}

/**
 * `series` as they are, but for those of places or lines without any, whose data may be yet to come. A colour axis says that these will
 * have values, but not where it serves another type, nor of one with a colour of its own.
 */
function withoutSpare(series: readonly CheckedMapSeries[]): CheckedMapSeries[] {
  const colored = series.filter((entry) => encodingOf(entry) !== undefined);
  const first = colored.find((entry) => !isEmpty(entry)) ?? colored.find((entry) => !hasColor(entry)) ?? colored[0];
  const isSpare = (entry: CheckedMapSeries): boolean => first !== undefined && entry !== first && (entry.type !== first.type || hasColor(entry));
  return series.map((entry) => (isEmpty(entry) && isSpare(entry) ? { ...entry, values: undefined } : entry));
}

/** Whether a series has a colour of its own for what the colour axis would colour. */
const hasColor = (entry: CheckedMapSeries): boolean =>
  entry.color !== undefined || entry.style.fill !== undefined || (encodingOf(entry)?.paints === 'stroke' && entry.style.stroke !== undefined);

const isEmpty = (entry: CheckedMapSeries): entry is SeriesOf<MarkedSeriesType> => markedSeries([entry]).some(({ marks }) => marks.length === 0);

function failUnmatched(path: string, given: string, regions: readonly Region[]): never {
  const named = regions.find((region) => region.name === given && region.id !== undefined);
  if (named !== undefined) fail(path, `is ${show(given)}, the name of a region: give its id, ${show(named.id)}`);
  const examples = regions.flatMap((region) => (region.id === undefined ? [] : [show(region.id)])).slice(0, EXAMPLES);
  return fail(path, `is ${show(given)}, which no region has as its id: the map's are such as ${enumerated(examples, 'and')}`);
}
