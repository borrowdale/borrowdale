// What each region of a map is painted in, and says of itself in its tooltip, by the series it stands in; and what the
// legend shows of those series.
import {
  colorAxisOf, hatched, INK, interpolate, isHex, namedItem, NO_VALUE, noValueItem, paints, swatchBox, swatchHatching,
  type Drawing, type LegendItem, type Paint, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import type { Shape, SketchStyle } from '@borrowdale/core';
import { pairColor, squareItem } from './bivariate.js';
import { seriesOf, valuedSeries, type CheckedMapSeries, type SeriesOf } from './map-series.js';
import type { CheckedMap } from './map-spec.js';
import type { MapSeriesType } from './types.js';

// The paint of a region with no value on a map coloured by value: grey and hatched, to stand apart from the colours of
// the schemes and from the solid fill that a value has by default.
const NO_VALUE_PAINT: Paint = { color: '#b8b8b8', hachureAngle: -41 };
// Under hatching lies a pale ground: without it, a region too narrow for more than a stroke or two would pass for sea.
const NO_VALUE_GROUND = '#ececec';
// How much of its colour the ground of a group has, the rest white.
const TINT = 0.2;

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

/** A region with no value on a map coloured by value, whatever the style of the map: hatched wide and thin, behind the values. */
const MISSING: RegionPaint = {
  style: { ...hatched(NO_VALUE_PAINT), hachureGap: 5, fillWeight: 0.6, stroke: 'none' },
  ground: NO_VALUE_GROUND,
  flat: undefined,
  says: NO_VALUE,
  value: undefined,
  missing: true,
};

type ItemOf = (drawing: Drawing, row: number) => LegendItem;

/** What the series of one type do to a map: the paint of their regions, by index, and what the legend shows of them. */
interface Painted {
  regions: (readonly [region: number, paint: RegionPaint])[];
  legend: ItemOf[];
}

/** How the series of each type paint a map. A `Record`, so a type added without its painter fails to compile. */
const PAINTERS: { [K in MapSeriesType]: (map: CheckedMap, series: readonly SeriesOf<K>[]) => Painted } = {
  // The legend shows their colour axis, which types can share.
  choropleth: (map, series) => ({
    regions: series.flatMap(({ path, values, style }) => [...values].map(([region, value]) => {
      const color = colorAxisOf(map.color, path);
      const written = color.format(value);
      return [region, { ...colored(map, color.color(value), style), says: written, value: written }] as const;
    })),
    legend: [],
  }),
  regions: (map, groups) => {
    const painted = paints(groups).map((paint, i) => {
      const group = groups[i]!;
      const { style, flat } = filled(map, hatched(paint), group.style);
      const ground = flat === undefined && isHex(style.fill) ? interpolate(['#ffffff', style.fill], TINT) : undefined;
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
  cartogram: (map, sized) => {
    const painted = paints(sized).map((paint, i) => {
      const { path, sizes, values, title, format, style } = sized[i]!;
      const flat = colored(map, paint.color, style);
      const regions = [...new Set([...sizes.keys(), ...(values?.keys() ?? [])])].map((region): readonly [number, RegionPaint] => {
        const [size, value] = [sizes.get(region), values?.get(region)];
        const written = size === undefined ? NO_VALUE : format(size);
        if (values === undefined) return [region, { ...flat, says: written, value: written }];
        const axis = colorAxisOf(map.color, path);
        const shown = value === undefined ? NO_VALUE : axis.format(value);
        const says = `${title} ${written}, ${axis.title === undefined ? '' : `${axis.title} `}${shown}`;
        if (value === undefined) return [region, { ...MISSING, says, value: written }];
        return [region, { ...colored(map, axis.color(value), style), says, value: `${written}, ${shown}` }];
      });
      // Outlined as the regions are, and flat unless a style hatches it: then as closely as every swatch.
      const swatch = { ...swatchHatching(paint), fillStyle: 'solid', stroke: INK, ...map.style, ...style } as const;
      // Values have the colour axis to show them.
      return { regions, legend: values ? [] : [entryOf(sized[i]!, { style: swatch, ground: undefined })] };
    });
    return { regions: painted.flatMap(({ regions }) => regions), legend: painted.flatMap(({ legend }) => legend) };
  },
};

/** What the legend shows of a series that it names: a swatch, as `look` says. */
const entryOf = ({ name, path }: Pick<CheckedMapSeries, 'name' | 'path'>, look: Look): ItemOf => (drawing, row) =>
  namedItem(drawing, { name, path: `${path}.name` }, row, swatchOf(drawing, look, name));

/** The paint of each region of a map, in order, and what its legend shows besides the colour axis. */
export function paintedMap(map: CheckedMap): { regions: RegionPaint[]; legend: ItemOf[] } {
  const paint = <K extends MapSeriesType>(type: K): Painted => PAINTERS[type](map, seriesOf(map.series, type));
  const painted = (Object.keys(PAINTERS) as MapSeriesType[]).map((type) => paint(type));
  const own = new Map(painted.flatMap(({ regions }) => regions));
  const rest = valuedSeries(map.series) ? MISSING : { ...colored(map, map.land, {}), says: undefined, value: undefined };
  return { regions: map.regions.map((_, region) => own.get(region) ?? rest), legend: painted.flatMap(({ legend }) => legend) };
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
  return [drawing.shape(shape, {}, [...key, 'ground'], { fill: ground, fillStyle: 'solid', stroke: 'none', roughness: 0 }), fill];
}

const swatchOf = (drawing: Drawing, look: Look, name: string) => (left: number, middle: number): SketchNode[] =>
  paintedShape(drawing, swatchBox(left, middle), look, ['legend', name]);

// No style of the map changes its lines but for their wobble, as with the regions it stands for. Hatched as closely as
// every swatch is.
const MISSING_SWATCH: Look = {
  style: { ...swatchHatching(NO_VALUE_PAINT), strokeWidth: 1, fillWeight: 0.5, strokeLineDash: undefined }, ground: NO_VALUE_GROUND,
};

/** What the legend shows of regions with no value. */
export const missingItem = (drawing: Drawing): LegendItem =>
  noValueItem(drawing, swatchOf(drawing, MISSING_SWATCH, NO_VALUE));
