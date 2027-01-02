// What each region of a map is painted in, and says of itself in its tooltip, by the series it stands in; and what the
// legend shows of those series.
import {
  colorAxisOf, hatched, INK, interpolate, isHex, namedItem, NO_VALUE, noValueItem, ownPaint, paints, swatchBox, swatchHatching,
  type ColorScale, type Drawing, type LegendItem, type Paint, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import type { Shape, SketchStyle } from '@borrowdale/core';
import { pairColor, squareItem } from './bivariate.js';
import { markedSeries, seriesOf, valuedSeries, type CheckedMapSeries, type RegionSeriesType, type SeriesOf } from './map-series.js';
import type { CheckedMap } from './map-spec.js';
import type { Sizes } from './series-kind.js';

// The paint of what has no value on a map coloured by value: grey, to stand apart from the colours of the schemes.
// Regions and hexagons are hatched in it too, to stand apart from the solid fill that a value has by default.
export const NO_VALUE_PAINT = ownPaint('#b8b8b8');
// Under hatching lies a pale ground: without it, a region too narrow for more than a stroke or two would pass for sea.
const NO_VALUE_GROUND = '#ececec';
/** A colour in hex as the ground under its own hatching: a fifth of it, the rest white. */
export const tinted = (color: string): string => interpolate(['#ffffff', color], 0.2);

/** How a shape is painted. */
export interface Look {
  /** Its style, over that of the map. */
  style: SketchStyle;
  /** The flat colour under its hatching, or `undefined` for none. */
  ground: string | undefined;
}

export interface RegionPaint extends Look {
  /** The colour it is filled in all over, or `undefined` for a hatched one. */
  flat: string | undefined;
  /** What its tooltip says after its name, or `undefined` for its name alone. */
  says: string | undefined;
  /** Its value as it is written, or `undefined` for a region with none. */
  value: string | undefined;
  /** Whether it is painted as one with no value, which the legend shows. */
  missing: boolean;
}

/** A region or a hexagon with no value on a map coloured by value, whatever the style of the map: hatched wide and thin, behind the values. */
export const MISSING: RegionPaint = {
  style: { ...hatched(NO_VALUE_PAINT), hachureGap: 5, fillWeight: 0.6, stroke: 'none' },
  ground: NO_VALUE_GROUND,
  flat: undefined,
  says: NO_VALUE,
  value: undefined,
  missing: true,
};

export type ItemOf = (drawing: Drawing, row: number) => LegendItem;

/** Gives the paint of a series, or of a part of its pies, by its path. */
export type PaintOf = (path: string) => Paint;

/** The paint of all that has one of its own on a map, and is not on the colour axis: groups of regions first, then places and lines. */
function paintsOf({ series }: CheckedMap): PaintOf {
  const marked = markedSeries(series).flatMap((entry) => (entry.type === 'pie' ? entry.parts : entry.values ? [] : [entry]));
  const plain = [...seriesOf(series, 'regions'), ...seriesOf(series, 'cartogram'), ...marked];
  const all = new Map(paints(plain).map((paint, i) => [plain[i]!.path, paint]));
  return (path) => all.get(path)!;
}

/**
 * What a tooltip says of a size, a value or both, by the size axis and the colour axis it is on, and what a label does. A
 * label leaves out a value that is not there.
 */
export function saidOf(
  sizes: Sizes | undefined, size: number | undefined, axis: ColorScale | undefined, value: number | undefined,
): { says: string | undefined; value: string | undefined } {
  const sized = sizes && (size === undefined ? NO_VALUE : sizes.format(size));
  if (!axis) return { says: sized, value: sized };
  const shown = value === undefined ? NO_VALUE : axis.format(value);
  if (!sizes) return { says: shown, value: value === undefined ? undefined : shown };
  return { says: `${sizes.title} ${sized}, ${axis.title === undefined ? '' : `${axis.title} `}${shown}`, value: value === undefined ? sized : `${sized}, ${shown}` };
}

/** A tooltip: what something is called, and what it says of itself besides. */
export const titled = (title: string, says: string | undefined): string => (says === undefined ? title : `${title}: ${says}`);

/** What the series of one type do to a map: the paint of their regions, by index, and what the legend shows of them. */
interface Painted {
  regions: (readonly [region: number, paint: RegionPaint])[];
  legend: ItemOf[];
}

/** How the series of regions of each type paint a map. A `Record`, so a type added without its painter fails to compile. */
const PAINTERS: { [K in RegionSeriesType]: (map: CheckedMap, series: readonly SeriesOf<K>[], paintOf: PaintOf) => Painted } = {
  // The legend shows their colour axis, which types can share.
  choropleth: (map, series) => ({
    regions: series.flatMap(({ path, values, style }) => [...values].map(([region, value]) => {
      const color = colorAxisOf(map.color, path);
      const written = color.format(value);
      return [region, { ...colored(map, color.color(value), style), says: written, value: written }] as const;
    })),
    legend: [],
  }),
  regions: (map, groups, paintOf) => {
    const painted = groups.map((group) => {
      const paint = paintOf(group.path);
      const { style, flat } = filled(map, hatched(paint), group.style);
      const ground = flat === undefined && isHex(style.fill) ? tinted(style.fill) : undefined;
      // Outlined in the colour it is filled in, which a style can give.
      const swatch = { ...swatchHatching(paint), stroke: style.fill, ...map.style, ...group.style };
      return { group, ground, swatch, region: { style, flat, ground, says: group.name, value: undefined, missing: false } };
    });
    return {
      regions: painted.flatMap(({ group, region }) => [...group.members].map((member) => [member, region] as const)),
      legend: painted.map(({ group, ground, swatch }) => entryOf(group, { style: swatch, ground })),
    };
  },
  bivariate: (map, series) => ({
    regions: series.flatMap(({ pairs, x, y, colors, style }) => [...pairs].map(([region, pair]) => {
      const [across, up] = [x.format(pair[0]), y.format(pair[1])];
      const says = `${x.title} ${across}, ${y.title} ${up}`;
      return [region, { ...colored(map, pairColor(colors, x, y, pair), style), says, value: `${across}, ${up}` }] as const;
    })),
    legend: series.map(({ name, x, y, colors, style }): ItemOf => (drawing, row) =>
      squareItem(drawing, name, { x, y }, row, (shape, pair) => paintedShape(drawing, shape, colored(map, colors[pair]!, style), ['legend', name, pair]))),
  }),
  cartogram: (map, sized, paintOf) => {
    const painted = sized.map((series) => {
      const { path, sizes, values, style } = series;
      const paint = paintOf(path);
      const axis = values && colorAxisOf(map.color, path);
      const flat = colored(map, paint.color, style);
      const regions = [...new Set([...sizes.keys(), ...(values?.keys() ?? [])])].map((region): readonly [number, RegionPaint] => {
        const [size, value] = [sizes.get(region), values?.get(region)];
        const look = !axis ? flat : value === undefined ? MISSING : colored(map, axis.color(value), style);
        return [region, { ...look, ...saidOf(series, size, axis, value) }];
      });
      // Outlined as the regions are, and flat unless a style hatches it: then as closely as every swatch.
      const swatch = { ...swatchHatching(paint), fillStyle: 'solid', stroke: INK, ...map.style, ...style } as const;
      // Values have the colour axis to show them.
      return { regions, legend: values ? [] : [entryOf(series, { style: swatch, ground: undefined })] };
    });
    return { regions: painted.flatMap(({ regions }) => regions), legend: painted.flatMap(({ legend }) => legend) };
  },
};

/** What the legend shows of a series that it names: a swatch, as `look` says. */
const entryOf = ({ name, path }: Pick<CheckedMapSeries, 'name' | 'path'>, look: Look): ItemOf => (drawing, row) =>
  namedItem(drawing, { name, path: `${path}.name` }, row, swatchOf(drawing, look, name));

/** The paint of each region of a map, in order, and what its legend shows besides the colour axis. */
export function paintedMap(map: CheckedMap): { regions: RegionPaint[]; legend: ItemOf[]; paintOf: PaintOf } {
  const paintOf = paintsOf(map);
  const paint = <K extends RegionSeriesType>(type: K): Painted => PAINTERS[type](map, seriesOf(map.series, type), paintOf);
  const painted = (Object.keys(PAINTERS) as RegionSeriesType[]).map((type) => paint(type));
  const own = new Map(painted.flatMap(({ regions }) => regions));
  const rest = valuedSeries(map.series) ? MISSING : { ...colored(map, map.land, {}), says: undefined, value: undefined };
  return { regions: map.regions.map((_, region) => own.get(region) ?? rest), legend: painted.flatMap(({ legend }) => legend), paintOf };
}

/** A region filled in one colour, flat unless a style hatches it. */
const colored = (map: CheckedMap, fill: string, own: SketchStyle): Pick<RegionPaint, 'style' | 'flat' | 'ground' | 'missing'> =>
  ({ ...filled(map, { fill, fillStyle: 'solid' }, own), ground: undefined, missing: false });

/** The style of a region's fill, which has no outline, and its colour where it is flat. */
function filled(map: CheckedMap, defaults: SketchStyle, own: SketchStyle): Pick<RegionPaint, 'style' | 'flat'> {
  const style: SketchStyle = { ...defaults, ...map.style, ...own, stroke: 'none' };
  // Hatching shows the wobble of the style; a flat fill has none, so that it ends where its border runs.
  return style.fillStyle === 'solid' ? { style: { ...style, roughness: 0 }, flat: style.fill } : { style, flat: undefined };
}

/** A shape as it looks: over its ground, where it has one. */
export function paintedShape(drawing: Drawing, shape: Shape, { style, ground }: Look, key: SeedKey): SketchNode[] {
  const fill = drawing.shape(shape, {}, key, style);
  if (ground === undefined) return [fill];
  return [groundOf(drawing, shape, ground, key), fill];
}

/** The ground of what is drawn with `key`: flat and even, whatever the style. */
export const groundOf = (drawing: Drawing, shape: Shape, fill: string, key: SeedKey): SketchNode =>
  drawing.shape(shape, {}, [...key, 'ground'], { fill, fillStyle: 'solid', stroke: 'none', roughness: 0 });

const swatchOf = (drawing: Drawing, look: Look, name: string) => (left: number, middle: number): SketchNode[] =>
  paintedShape(drawing, swatchBox(left, middle), look, ['legend', name]);

// No style of the map changes its lines but for their wobble, as with the regions it stands for. Hatched as closely as
// every swatch is.
const MISSING_SWATCH: Look = {
  style: { ...swatchHatching(NO_VALUE_PAINT), strokeWidth: 1, fillWeight: 0.5, strokeLineDash: undefined }, ground: NO_VALUE_GROUND,
};

/** What the legend shows of regions, places, lines and hexagons with no value. */
export const missingItem = (drawing: Drawing): LegendItem =>
  noValueItem(drawing, swatchOf(drawing, MISSING_SWATCH, NO_VALUE));
