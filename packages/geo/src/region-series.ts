// The series that show something of regions, which they name by their ids.
import { color, fail, fields, formatValue, list, MAX_NAME, readNumberFormat, show, text, type Check } from '@borrowdale/charts/internal';
import { checkValueScale, PAIR_COLORS, PAIRS, type ValueScale } from './bivariate.js';
import { checkSize, checkValue, fills, WITH_VALUE, type Find, type Kind, type Sizes } from './series-kind.js';

/** What a series says of regions, by their index in the map. One it has nothing to say of is not there. */
type ByRegion<T> = ReadonlyMap<number, T>;

/** What a series of each type says. Its `values` are those it puts on the colour axis, `undefined` for one off the axis. */
export type RegionRows = {
  choropleth: { values: ByRegion<number> };
  regions: { values: undefined; members: ReadonlySet<number> };
  bivariate: { values: undefined; pairs: ByRegion<readonly [x: number, y: number]>; x: ValueScale; y: ValueScale; colors: readonly string[] };
  cartogram: { values: ByRegion<number> | undefined; sizes: ByRegion<number> } & Sizes;
};

/** Every type of them. */
export const REGION_KINDS: { [K in keyof RegionRows]: Kind<RegionRows[K]> } = {
  choropleth: {
    keys: [],
    beside: ['choropleth', 'regions'],
    valued: true,
    colors: { when: 'always', part: fills },
    sizes: undefined,
    read: (_, { find, rows }) => ({ values: columnOf(rows(valuesOf({ value: checkValue }, find)), 0) }),
  },
  regions: {
    keys: [],
    beside: ['regions'],
    valued: false,
    colors: undefined,
    sizes: undefined,
    read: (_, { find, rows }) => ({ values: undefined, members: new Set(rows(find).filter((region) => region !== undefined)) }),
  },
  bivariate: {
    keys: ['x', 'y', 'colors'],
    beside: ['regions'],
    valued: true,
    // Its two values have a square of colours of their own.
    colors: undefined,
    sizes: undefined,
    read: (r, { find, rows }) => {
      const [x, y] = [r.required('x', checkValueScale), r.required('y', checkValueScale)];
      const colors = r.optional('colors', list(PAIRS, PAIRS, color)) ?? PAIR_COLORS;
      const given = rows(valuesOf({ x: checkValue, y: checkValue }, find));
      const second = columnOf(given, 1);
      const pairs = new Map([...columnOf(given, 0)].flatMap(([region, across]) => {
        const up = second.get(region);
        return up === undefined ? [] : [[region, [across, up] as const] as const];
      }));
      const both = [...pairs.values()];
      return { values: undefined, pairs, x: x(both.map(([across]) => across)), y: y(both.map(([, up]) => up)), colors };
    },
  },
  cartogram: {
    keys: ['size'],
    // Another series would have the regions at another size.
    beside: [],
    valued: true,
    colors: { when: WITH_VALUE, part: fills },
    // Its sizes have a scale of their own.
    sizes: undefined,
    read: (r, { find, rows, axis }) => {
      const said = r.optional('size', fields);
      said?.allow(['title', 'format']);
      const title = said?.optional('title', text(MAX_NAME));
      const format = readNumberFormat(said ?? fields('', {}));
      // The first row says whether they have a value to be coloured by.
      let row: ReturnType<typeof valuesOf> | undefined;
      const given = rows((path, raw) => {
        row ??= valuesOf(Array.isArray(raw) && raw.length > 2 ? { size: checkSize, value: checkValue } : { size: checkSize }, find);
        return row(path, raw);
      });
      // Without rows, whose data may be yet to come, a colour axis says that they will have one.
      const colored = given[0] ? given[0][1].length > 1 : axis;
      // With a value beside it, a tooltip has to say which of the two is the size.
      if (given[0] && colored && title === undefined) r.required('size', fields).required('title', text(MAX_NAME));
      return { values: colored ? columnOf(given, 1) : undefined, sizes: columnOf(given, 0), title, format: (size) => formatValue(size, format) };
    },
  },
};

/** A row as read: its region, or undefined for one to leave out, and its values, `null` for none. */
type Row = readonly [region: number | undefined, values: readonly (number | null)[]];

/** The values in one column of `rows`, by their regions. */
const columnOf = (rows: readonly Row[], column: number): ByRegion<number> => new Map(rows.flatMap(([region, values]) => {
  const given = values[column] ?? undefined;
  return region === undefined || given === undefined ? [] : [[region, given]];
}));

/** Reads a row of an id and a value for each of `columns`, by a check of its own. */
function valuesOf(columns: Readonly<Record<string, Check<number | null>>>, find: Find): Check<Row> {
  const [names, checks] = [Object.keys(columns), Object.values(columns)];
  return (path, raw) => {
    if (!Array.isArray(raw) || raw.length !== 1 + names.length) fail(path, `must be an [id, ${names.join(', ')}] array, got ${show(raw)}`);
    return [find(`${path}[0]`, raw[0]), checks.map((check, i) => check(`${path}[${i + 1}]`, raw[i + 1]))];
  };
}
