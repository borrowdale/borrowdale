// Reading a map's spec: every field checked once, with its defaults, into what the layout draws from.
import {
  aSeries, BASE_KEYS, boolean, color, COLOR_AXIS_KEYS, colorScaleOf, enumerated, fail, fields, number, oneOf, readChartBase, SCHEMES, sharedAxis, shortText,
  show, type Check, type CheckedChartBase, type CheckedColorAxis, type Fields,
} from '@borrowdale/charts/internal';
import type { Font } from '@borrowdale/text';
import type { Added } from './added.js';
import {
  checkMapSeries, COLORED_TYPES, countSeries, encodingOf, seriesOf, VALUED_TYPES, valuedSeries, type CheckedMapSeries, type SeriesOf,
} from './map-series.js';
import { formatOf, readMap } from './map-source.js';
import { PROJECTION_TYPES, PROJECTIONS } from './projections.js';
import type { Fit, View } from './projection.js';
import type { Region } from './shapes.js';
import { checkSizeAxis, type CheckedSizeAxis } from './size-axis.js';
import { wound } from './winding.js';
import { BORDERS, LABELS, type MapBorders, type MapLabels, type MapSpec } from './types.js';

// The colour of land in no series.
const LAND = '#dfe8dc';
// The longest name of a property or an object.
const MAX_KEY = 100;
// Albers' cone needs its two parallels apart from the poles, and from each other's mirror image.
const MAX_PARALLEL = 89;
const MIN_CONE = 1;

/** What a map of the globe shows of it, and how. */
export interface Globe {
  view: View;
  fit: Fit;
  sphere: boolean;
  /** The steps of the graticule in degrees, or `undefined` for none. */
  graticule: readonly [longitude: number, latitude: number] | undefined;
}

export interface CheckedMap extends CheckedChartBase {
  regions: readonly Region[];
  /** `undefined` for a plan, which is flat as it is. */
  globe: Globe | undefined;
  borders: MapBorders;
  land: string;
  series: readonly CheckedMapSeries[];
  /** The series of hexagons, if there is one. Their colours are known once they are counted: its axis makes them, in place of `color`. */
  hexagons: { series: SeriesOf<'hexbin'>; axis: CheckedColorAxis } | undefined;
  /** The scale of the sizes of places and lines, `undefined` for a map without. */
  sizes: CheckedSizeAxis | undefined;
  labels: MapLabels;
}

/** A pair or more of numbers, each read by its own check, the ones past `least` optional: left out or undefined. */
function numbers(checks: readonly Check<number>[], least: number, names: string): Check<(number | undefined)[]> {
  return (path, value) => {
    if (!Array.isArray(value) || value.length < least || value.length > checks.length) fail(path, `must be a ${names} array, got ${show(value)}`);
    return checks.map((check, i) => (i >= least && value[i] === undefined ? undefined : check(`${path}[${i}]`, value[i] as unknown)));
  };
}

const turn = number(-180, 180);
const parallel = number(-MAX_PARALLEL, MAX_PARALLEL);
const step = number(1, 90);

const checkView: Check<View> = (path, raw) => {
  const r = fields(path, raw);
  r.allow(['type', 'rotate', 'parallels']);
  const type = r.required('type', oneOf(PROJECTION_TYPES));
  const [longitude = 0, latitude = 0, roll = 0] = r.optional('rotate', numbers([turn, turn, turn], 2, '[longitude, latitude] or [longitude, latitude, roll]')) ?? [];
  if (r.has('parallels') && type !== 'conicEqualArea') fail(`${path}.parallels`, `is only for a conicEqualArea projection, not ${type}`);
  const [south = 29.5, north = 45.5] = r.optional('parallels', numbers([parallel, parallel], 2, '[latitude, latitude]')) ?? [];
  if (Math.abs(south + north) < MIN_CONE) {
    fail(`${path}.parallels`, `must add up to at least ${MIN_CONE} degree north or south, got [${south}, ${north}], which makes no cone: use equalEarth there`);
  }
  return { type, rotate: [longitude, latitude, roll], parallels: [south, north] };
};

const checkBox: Check<Fit> = (path, raw) => {
  const r = fields(path, raw);
  r.allow(['west', 'south', 'east', 'north']);
  const [west, east] = [r.required('west', turn), r.required('east', turn)];
  const [south, north] = [r.required('south', number(-90, 90)), r.required('north', number(-90, 90))];
  if (west === east) fail(path, `has no width: west and east are both ${west}`);
  if (!(north > south)) fail(`${path}.north`, `must be greater than south (${south}), got ${north}`);
  return { kind: 'box', west, south, east, north };
};

const checkGraticule: Check<readonly [number, number] | undefined> = (path, raw) => {
  if (typeof raw === 'boolean') return raw ? [10, 10] : undefined;
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail(path, `must be true, false or an object with a step, got ${show(raw)}`);
  const r = fields(path, raw);
  r.allow(['step']);
  const [longitude, latitude] = r.required('step', numbers([step, step], 2, '[longitude, latitude]'));
  return [longitude!, latitude!];
};

const KEYS = [
  ...BASE_KEYS, 'map', 'object', 'key', 'nameKey', 'projection', 'fit', 'borders', 'sphere', 'graticule', 'color', 'series', 'colorAxis',
  'sizeAxis', 'labels',
];

/** The region with its rings turned the way the projections read them: files wind them either way. */
function turned(region: Region, added: Added): Region {
  return {
    ...region,
    areas: region.areas.map((area) => {
      const found = wound(area, added);
      return typeof found === 'string' ? fail(region.path, found) : found;
    }),
  };
}

/** What of a spec is of no use to a plan, and why. */
const NOT_ON_PLANS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(['projection', 'sphere', 'graticule'].map((key) => [key, 'which is flat as it is'])),
  ...Object.fromEntries(['object', 'key', 'nameKey'].map((key) => [key, 'whose regions say their own id and name'])),
};

/** The regions of the map at `path`, and for a map of the globe what is shown of it. */
function readRegions(path: string, raw: unknown, r: Fields, { width, height }: CheckedChartBase, added: Added): Pick<CheckedMap, 'regions' | 'globe'> {
  const format = formatOf(path, raw);
  if (format === 'plan') {
    for (const [key, why] of Object.entries(NOT_ON_PLANS)) if (r.has(key)) fail(key, `must be left out: ${path} is a plan, ${why}`);
    r.optional('fit', (at, given) => (given === 'map' ? given : fail(at, `must be map or left out, as ${path} is a plan, which fills the drawing, got ${show(given)}`)));
  }
  const name = shortText(MAX_KEY);
  const names = { id: r.optional('key', name), name: r.optional('nameKey', name) };
  const options = { object: r.optional('object', name), names, width, height };
  if (format === 'plan') return { regions: readMap(path, raw, format, options), globe: undefined };
  const view = r.optional('projection', checkView) ?? checkView('projection', { type: 'equalEarth' });
  const regions = readMap(path, raw, format, options).map((region) => turned(region, added));
  const wholeMap = (): Fit => ({ kind: 'areas', areas: regions.flatMap(({ areas }) => areas) });
  const fit = r.optional('fit', (at, given): Fit => {
    if (given === 'sphere') return { kind: 'sphere' };
    if (given === 'map') return wholeMap();
    if (typeof given !== 'object' || given === null || Array.isArray(given)) fail(at, `must be sphere, map or a box, got ${show(given)}`);
    return checkBox(at, given);
  }) ?? (view.type === 'conicEqualArea' ? wholeMap() : { kind: 'sphere' });
  const sphere = r.optional('sphere', boolean) ?? true;
  const graticule = r.has('graticule') ? r.optional('graticule', checkGraticule) : checkGraticule('graticule', true);
  return { regions, globe: { view, fit, sphere, graticule } };
}

/**
 * The spec, read once, through its own properties only. Throws an error naming the place of anything that cannot
 * be drawn. `added` counts the places added along edges.
 */
export function checkMap(spec: MapSpec, font: Font, added: Added): CheckedMap {
  const r = fields('', spec);
  r.allow(KEYS);
  const base = readChartBase(r, font);
  const { regions, globe } = r.required('map', (path, raw) => readRegions(path, raw, r, base, added));
  const borders = r.optional('borders', oneOf(BORDERS)) ?? 'all';
  const land = r.optional('color', color);
  const series = checkMapSeries(r, regions, globe !== undefined);
  const [compared = countSeries(series)] = seriesOf(series, 'cartogram');
  if (compared && globe && !PROJECTIONS[globe.view.type].equalArea) {
    const equal = PROJECTION_TYPES.filter((type) => PROJECTIONS[type].equalArea);
    fail('projection', `must keep areas in proportion for ${compared.path}, ${aSeries(compared.type)}: ${enumerated(equal, 'or')}, got ${globe.view.type}`);
  }
  if (base.legend !== undefined && base.legend !== 'none' && series.length === 0) fail('legend', 'needs series: a map without any has nothing for it to show');
  const colors = colorsOf(r, base, land, series);
  // The places of a plan are known by their names, and few enough to have room for them.
  const labels = r.optional('labels', oneOf(LABELS)) ?? (globe ? 'none' : 'name');
  if (labels === 'value' && !valuedSeries(series)) fail('labels', `is value, which needs a ${VALUED_TYPES}: without one, no region has a value`);
  return {
    ...base,
    ...colors,
    regions,
    globe,
    borders,
    land: land ?? LAND,
    series,
    sizes: checkSizeAxis(r, series, Math.min(base.width, base.height)),
    labels,
  };
}

// Where places are counted, few are pale and many dark, the way round that reads as dense on a pale map.
const DENSER_IS_DARKER = [...SCHEMES.viridis].reverse();
/** The scale of values where the spec does not say. */
export const SEQUENTIAL = { scale: 'sequential' } as const;

const DENSITY_AXIS_KEYS = ['type', 'title', 'scheme', 'stops'];
/** Refuses what a colour axis says of its scale and its classes: those of a density are its shares, in percent. */
function refuseClasses(r: Fields, path: string): void {
  const axis = r.optional('colorAxis', fields);
  const key = COLOR_AXIS_KEYS.find((one) => !DENSITY_AXIS_KEYS.includes(one) && axis?.has(one));
  if (key !== undefined) fail(`colorAxis.${key}`, `must be left out: ${path} is a density series, whose classes are its shares`);
}

/** The colours of a map's values, or for hexagons the axis that gives them; nothing for a map with none on a colour axis. */
function colorsOf(
  r: Fields, base: CheckedChartBase, land: string | undefined, series: readonly CheckedMapSeries[],
): Pick<CheckedMap, 'color' | 'hexagons'> {
  const encoded = series.flatMap((entry) => {
    const { path, type, style, color: own } = entry;
    const encoding = encodingOf(entry);
    return encoding ? [{ path, type, style, color: own, ...encoding }] : [];
  });
  // Values of two types are of two kinds, which one scale would show as one: of countries and of the cities in them.
  const [first] = encoded;
  const other = first && encoded.find(({ type }) => type !== first.type);
  if (first && other) {
    fail(other.path, `is ${aSeries(other.type)}, which cannot be on the colour axis beside ${first.path}, ${aSeries(first.type)}: the axis serves one type of series at a time`);
  }
  const valued = valuedSeries(series);
  if (land !== undefined && valued) {
    fail('color', `is not allowed: ${valued.path} ${valued.type === 'cartogram' ? 'leaves the land blank' : 'colours the regions by value, and one with no value is grey'}`);
  }
  // One without a colour axis, whose colours the same paint would hide.
  for (const { path, style, color: own } of seriesOf(series, 'bivariate')) {
    if (base.style.fill !== undefined) fail('style.fill', `is not allowed: ${path} is coloured by its two values`);
    if (style.fill !== undefined) fail(`${path}.style.fill`, 'is not allowed: its two values colour it');
    if (own !== undefined) fail(`${path}.color`, 'is not allowed: its two values colour it');
  }
  const counted = countSeries(series);
  if (counted?.type === 'density') refuseClasses(r, counted.path);
  const given = sharedAxis(r, base.style, encoded, COLORED_TYPES);
  if (!given) return { color: undefined, hexagons: undefined };
  const values = encoded.flatMap((entry) => entry.values);
  if (!counted) return { color: colorScaleOf(given, values, SEQUENTIAL), hexagons: undefined };
  const axis = { ...given, stops: given.stops ?? (given.scheme === undefined && given.scale !== 'diverging' ? DENSER_IS_DARKER : undefined) };
  if (counted.type === 'hexbin') return { color: undefined, hexagons: { series: counted, axis } };
  return { color: colorScaleOf({ ...axis, scale: 'threshold', breaks: values.slice(1), format: { ...axis.format, suffix: '%' } }, values, SEQUENTIAL), hexagons: undefined };
}
