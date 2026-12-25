// Reading a map's spec: every field checked once, with its defaults, into what the layout draws from.
import {
  BASE_KEYS, boolean, color, fail, fields, number, oneOf, readChartBase, sharedColors, shortText, show,
  type Check, type CheckedChartBase, type Fields,
} from '@borrowdale/charts/internal';
import type { Font } from '@borrowdale/text';
import type { Added } from './added.js';
import { checkMapSeries, seriesOf, VALUED_TYPES, valuedSeries, type CheckedMapSeries } from './map-series.js';
import { readMap } from './map-source.js';
import { PROJECTION_TYPES } from './projections.js';
import type { Fit, View } from './projection.js';
import type { Region } from './shapes.js';
import { wound } from './winding.js';
import { BORDERS, LABELS, type MapBorders, type MapLabels, type MapSpec } from './types.js';

// The colour of land in no series.
const LAND = '#dfe8dc';
// The longest name of a property or an object.
const MAX_KEY = 100;
// Albers' cone needs its two parallels apart from the poles, and from each other's mirror image.
const MAX_PARALLEL = 89;
const MIN_CONE = 1;

export interface CheckedMap extends CheckedChartBase {
  regions: readonly Region[];
  view: View;
  fit: Fit;
  borders: MapBorders;
  sphere: boolean;
  /** The steps of the graticule in degrees, or `undefined` for none. */
  graticule: readonly [longitude: number, latitude: number] | undefined;
  land: string;
  series: readonly CheckedMapSeries[];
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
  ...BASE_KEYS, 'map', 'object', 'key', 'nameKey', 'projection', 'fit', 'borders', 'sphere', 'graticule', 'color', 'series', 'colorAxis', 'labels',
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

/**
 * The spec, read once, through its own properties only. Throws an error naming the place of anything that cannot
 * be drawn. `added` counts the places added along edges.
 */
export function checkMap(spec: MapSpec, font: Font, added: Added): CheckedMap {
  const r = fields('', spec);
  r.allow(KEYS);
  const base = readChartBase(r, font);
  const name = shortText(MAX_KEY);
  const names = { id: r.optional('key', name), name: r.optional('nameKey', name) };
  const object = r.optional('object', name);
  const view = r.optional('projection', checkView) ?? checkView('projection', { type: 'equalEarth' });
  const regions = r.required('map', (path, raw) => readMap(path, raw, { object, names }).map((region) => turned(region, added)));
  const wholeMap = (): Fit => ({ kind: 'areas', areas: regions.flatMap(({ areas }) => areas) });
  const fit = r.optional('fit', (path, raw): Fit => {
    if (raw === 'sphere') return { kind: 'sphere' };
    if (raw === 'map') return wholeMap();
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) fail(path, `must be sphere, map or a box, got ${show(raw)}`);
    return checkBox(path, raw);
  }) ?? (view.type === 'conicEqualArea' ? wholeMap() : { kind: 'sphere' });
  const borders = r.optional('borders', oneOf(BORDERS)) ?? 'all';
  const sphere = r.optional('sphere', boolean) ?? true;
  const lines = r.has('graticule') ? r.optional('graticule', checkGraticule) : checkGraticule('graticule', true);
  const land = r.optional('color', color);
  const series = checkMapSeries(r, regions);
  if (base.legend !== undefined && base.legend !== 'none' && series.length === 0) fail('legend', 'needs series: a map without any has nothing for it to show');
  const colors = colorsOf(r, base, land, series);
  const labels = r.optional('labels', oneOf(LABELS)) ?? 'none';
  if (labels === 'value' && !valuedSeries(series)) fail('labels', `is value, which needs a ${VALUED_TYPES}: without one, no region has a value`);
  return {
    ...base,
    color: colors,
    regions,
    view,
    fit,
    borders,
    sphere,
    graticule: lines,
    land: land ?? LAND,
    series,
    labels,
  };
}

/** The colours of a map's values, or `undefined` for a map with none. */
function colorsOf(r: Fields, base: CheckedChartBase, land: string | undefined, series: readonly CheckedMapSeries[]): CheckedChartBase['color'] {
  const encoded = seriesOf(series, 'choropleth').map(({ path, style, color: own, values }) => {
    const given = [...values.values()].filter((value) => value !== null);
    return { path, style, color: own, values: given, defaults: { scale: 'sequential' as const }, paints: 'fill' as const };
  });
  const valued = valuedSeries(series);
  if (land !== undefined && valued) fail('color', `is not allowed: ${valued.path} colours the regions by value, and one with no value is grey`);
  // One without a colour axis, whose colours the same paint would hide.
  for (const { path, style, color: own } of seriesOf(series, 'bivariate')) {
    if (base.style.fill !== undefined) fail('style.fill', `is not allowed: ${path} is coloured by its two values`);
    if (style.fill !== undefined) fail(`${path}.style.fill`, 'is not allowed: its two values colour it');
    if (own !== undefined) fail(`${path}.color`, 'is not allowed: its two values colour it');
  }
  return sharedColors(r, base.style, encoded, ['choropleth']);
}
