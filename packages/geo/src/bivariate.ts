// Regions coloured by two values at once: each value falls into one of three classes, the two classes together give one of
// nine colours, and the legend shows all nine as a square.
import { InvalidChartError } from '@borrowdale/charts';
import {
  CENTRED, checkColorAxis, classOf, colorScaleOf, fail, fields, INK, list, MAX_NAME, MAX_VALUE, number, openHead, rising, show, START, text,
  type Check, type CheckedColorAxis, type ColorScale, type Drawing, type LegendItem, type SketchNode,
} from '@borrowdale/charts/internal';
import type { Point, Shape } from '@borrowdale/core';

const CLASSES = 3;
/** How many colours two values need: one for each pair of classes. */
export const PAIRS = CLASSES * CLASSES;
/**
 * A colour for each pair of classes: from low to high in the first value, and row by row from low to high in the second.
 * Blue grows with the first and red with the second. Even the two most alike can be told apart with the common
 * forms of colour blindness, and the palest is not the ground of a region with no value.
 */
export const PAIR_COLORS = ['#f5f0e1', '#9ea9e3', '#4761e4', '#ea9787', '#976a88', '#443d89', '#de3e2d', '#8f2b2d', '#41192d'];

// The least side of a cell of the legend's square: that of a swatch.
const MIN_CELL = 10;
// The room between a text of the square and what it stands beside.
const CLEAR = 4;
// How long the arrow after a title is.
const ARROW = 14;

/** One of the two values, resolved: what it is called, how it is written, and what divides its classes. */
export interface ValueScale {
  /** Where it is in the spec. */
  path: string;
  title: string;
  /** The two values that divide its three classes, or none where no region has a value to divide. One equal to a break is in the class above it. */
  breaks: readonly number[];
  /** The breaks as the legend writes them. */
  labels: readonly string[];
  format: (value: number) => string;
}

const titled = text(MAX_NAME);
const twoBreaks = rising('break', CLASSES - 1, CLASSES - 1, number(-MAX_VALUE, MAX_VALUE));
const asGiven: Check<unknown> = (_, raw) => raw;

/** Reads one of the two values, as a function that gives its scale over the values of the regions with both. */
export const checkValueScale: Check<(values: readonly number[]) => ValueScale> = (path, raw) => {
  const r = fields(path, raw);
  r.allow(['title', 'breaks', 'format']);
  const title = r.required('title', titled);
  const breaks = r.optional('breaks', twoBreaks);
  // Divided and written as the classes of a colour axis are.
  const axis = checkColorAxis(path, { type: 'linear', format: r.optional('format', asGiven), ...(breaks ? { scale: 'threshold', breaks } : { scale: 'quantile' }) });
  return (values) => {
    // Without a value there are no thirds, and the square is drawn without breaks: the data may be yet to come.
    if (values.length === 0 && breaks === undefined) {
      const { format } = colorScaleOf({ ...axis, scale: 'sequential' }, values, { scale: 'sequential' });
      return { path, title, breaks: [], labels: [], format };
    }
    const { bands, format } = breaks === undefined ? thirdsOf(axis, values) : colorScaleOf(axis, values, { scale: 'threshold' });
    const { levels, labels } = bands();
    return { path, title, breaks: levels, labels, format };
  };
};

/** `values` divided into thirds. Where too few of them differ, or do as they are written, the error says what to do instead. */
function thirdsOf(axis: CheckedColorAxis, values: readonly number[]): ColorScale {
  const scale = quantilesOf(axis, values);
  const { levels: [low, high], labels: [first, second] } = scale.bands();
  if (first === second) fail(axis.path, `has classes that start at ${low} and ${high}, which its format writes alike, as ${show(first)}: give more decimals, or breaks`);
  return scale;
}

function quantilesOf(axis: CheckedColorAxis, values: readonly number[]): ColorScale {
  try {
    return colorScaleOf(axis, values, { scale: 'quantile', classes: CLASSES });
  } catch (error) {
    if (error instanceof InvalidChartError) fail(error.path, `${error.problem}: give breaks`);
    throw error;
  }
}

/** The colour of a pair of values, among those of its series. */
export function pairColor(colors: readonly string[], x: ValueScale, y: ValueScale, [across, up]: readonly [number, number]): string {
  return colors[classOf(x.breaks, across) + CLASSES * classOf(y.breaks, up)]!;
}

/**
 * The nine colours as a square: the first value grows to the right and the second up, with the breaks between their
 * classes beside it. The title of the second stands above and that of the first below, each cut short to fit a row of
 * `row` units, and followed by an arrow the way it grows. `cell` draws a colour in its place.
 */
export function squareItem(
  drawing: Drawing, name: string, { x, y }: { x: ValueScale; y: ValueScale }, row: number, cell: (shape: Shape, pair: number) => SketchNode[],
): LegendItem {
  const line = drawing.lineHeight();
  const widest = (labels: readonly string[]): number => labels.reduce((most, label) => Math.max(most, drawing.width(label)), 0);
  // High enough for the breaks beside the square to stand one above the other, and wide enough for those below it to
  // stand side by side under all of it.
  const side = Math.max(MIN_CELL, line, (2 * (widest(x.labels) + CLEAR)) / CLASSES);
  const aside = widest(y.labels) + CLEAR;
  const [above, below] = [y, x].map(({ title, path }) => drawing.fit(title, row - CLEAR - ARROW, `${path}.title`)) as [string, string];
  const square = CLASSES * side;
  return {
    what: 'the square of two values',
    width: Math.max(aside + square, widest([above, below]) + CLEAR + ARROW),
    height: square + 3 * line,
    draw: (left, middle) => {
      const [start, top] = [left + aside, middle - square / 2 - line / 2];
      const bottom = top + square;
      for (let pair = 0; pair < PAIRS; pair++) {
        const [across, up] = [pair % CLASSES, Math.floor(pair / CLASSES)];
        drawing.push(...cell({ kind: 'rectangle', x: start + across * side, y: bottom - (up + 1) * side, width: side, height: side }, pair));
      }
      const heading = (title: string, at: number, way: 'up' | 'right'): void => {
        drawing.push(drawing.text(title, { ...START, x: left, y: at }));
        const from = left + drawing.width(title) + CLEAR;
        // The one that points up is no higher than its line of text, right under which the square starts.
        const half = Math.min(ARROW, line) / 2;
        const [tail, tip]: [Point, Point] = way === 'right' ? [[from, at], [from + ARROW, at]] : [[from + ARROW / 2, at + half], [from + ARROW / 2, at - half]];
        for (const [part, points] of Object.entries({ shaft: [tail, tip], head: openHead(tail, tip) })) {
          drawing.push(drawing.outline({ kind: 'linearPath', points }, { stroke: INK }, ['legend', name, way, part]));
        }
      };
      heading(above, top - line / 2, 'up');
      y.labels.forEach((label, i) => drawing.push(drawing.text(label, { anchor: 'end', baseline: 'middle', x: start - CLEAR, y: bottom - (i + 1) * side })));
      // Each under its own line where both have room there, else as near to it as leaves them apart.
      const centre = start + square / 2;
      x.labels.forEach((label, i) => {
        const half = drawing.width(label) / 2;
        const at = i === 0 ? Math.min(start + side, centre - CLEAR - half) : Math.max(start + 2 * side, centre + CLEAR + half);
        drawing.push(drawing.text(label, { ...CENTRED, x: at, y: bottom + line / 2 }));
      });
      heading(below, bottom + 1.5 * line, 'right');
    },
  };
}
