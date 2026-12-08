// Lays out a word cloud. Each word above 0 is sized by its value, between the series' two font sizes,
// and turned by its angle; then, the largest first, it is placed at the first point along a spiral
// out from the middle of the plot where its rectangle, grown a little on every side, crosses no word
// already placed and lies inside the plot's outline. The spiral is sampled at a fixed number of points,
// spread evenly over the outline whatever its size, so a word's search is bounded. If a word finds no
// point, every size shrinks and the words are placed again, a fixed number of times or until no size
// can shrink further; a word that still finds none fails the chart. Each word is written in a style's
// fill, else its own colour, its group's or the series', and named in its tooltip with its group and
// value; a word of 0 is named only.
import type { Point } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import { CENTRED, type Drawing, type Extent } from './drawing.js';
import { assertRoom, type Rect } from './frame.js';
import { RADIANS } from './geometry.js';
import { valueLabel } from './named-values.js';
import type { Paint } from './palette.js';
import { fail, show } from './read.js';
import type { CheckedWord, CheckedWordCloudChart, WordCloudShape } from './word-cloud-series.js';

type WordCloud = CheckedWordCloudChart['series'][number];

/** What every size is multiplied by when a word finds no place, before the words are placed again. */
const SHRINK = 0.9;
/** The most times the sizes shrink before the chart fails. */
const MAX_SHRINKS = 10;
/** The least size, in units, shrinking takes a word to: a word given a smaller size keeps it. */
const MIN_WORD_SIZE = 6;
/**
 * How far each word's rectangle grows on every side, as a share of its font size: two words keep the
 * sum apart, about a space between two words of one size, so neighbours read as two words.
 */
const GAP_SHARE = 1 / 8;
/**
 * How many points along the spiral a word may try, the middle the first and the outline the last:
 * about 6 units apart at 800 × 600. With 3,000, 16 units apart there, small words packed loosely:
 * 300 words named word0 to word299 at 12 to 48 units needed 9 shrinks, against 8 with 20,000.
 */
const SPIRAL_POINTS = 20_000;
/**
 * The least side of a cell of the grid that finds the words near a new one, in units. A cell is twice
 * the largest font size where that is more, so a large word's box spans fewer cells. Measured in one
 * Node process, placed alike either way: 300 words of 50 characters at 150 to 200 units on a 10,000 ×
 * 10,000 chart took 186 ms with cells of 400 and 572 ms with cells of 32.
 */
const MIN_CELL = 32;
/**
 * More than twice as many rows as the cells of the largest chart span, those past its top edge
 * included, so a cell's column and row, either below 0, make one number.
 */
const CELL_STRIDE = 1 << 16;
/**
 * The most steps placing a word cloud's words may take, over every round of shrinking: each point of
 * the spiral a word tries, each cell and word a check looks at (every placed word, for a check that
 * falls back to testing them all), and each cell and point a placed word is filed in. Placing runs
 * before the drawing budget counts a stroke, so it has a budget of its own, past which the chart fails
 * as the drawing budget fails it. The slowest word clouds documented took 159 and 179 million steps, at
 * most 1.3 and 1.2 seconds in Node, Chromium and WebKit and 2.0 and 1.7 in Firefox, a step about 5 to
 * 13 ns. Other mixes of words, sizes and angles cost up to about twice that a step, though none of them
 * reached the budget; the slowest word cloud found that the budget stopped took about 1.5 times as long
 * as the first of those two, at most 3.2 seconds in Firefox. A much lower budget would stop the second
 * of them with its two angles the other way round, at 183 million steps.
 */
const MAX_PLACING_STEPS = 200_000_000;

/** The steps placing has taken, over every round. */
class PlacingSteps {
  #taken = 0;

  /** Counts `steps` more, and fails the chart past MAX_PLACING_STEPS. */
  take(steps: number): void {
    this.#taken += steps;
    if (this.#taken > MAX_PLACING_STEPS) {
      throw new Error(`Drawing too complex (more than ${MAX_PLACING_STEPS} steps placing words)`);
    }
  }
}

/** A word to place: its index in `data`, its font size in units and its angle in degrees. */
interface Sized {
  word: CheckedWord;
  index: number;
  size: number;
  angle: number;
}

/**
 * A word's rectangle turned by its angle: its corners, and the upright box that holds them, as offsets
 * from where the word is written, or, moved there, on the chart.
 */
interface Outline {
  corners: Point[];
  box: Rect;
}

/** A word placed, and where it is written on the chart. */
interface Place {
  sized: Sized;
  at: Point;
}

/**
 * The points along the spiral, on the chart, which of them each cell of the grid holds, and the
 * grid's cells.
 */
interface Spots {
  xs: Float64Array;
  ys: Float64Array;
  cells: Map<number, number[]>;
  cellOf: (coordinate: number) => number;
}

/** `paintOf` gives each legend entry's paint: the series' and each group's. */
export function layoutWordCloud(drawing: Drawing, chart: CheckedWordCloudChart, rect: Rect, paintOf: ReadonlyMap<string, Paint>): void {
  assertRoom(rect, chart.width, chart.height);
  const series = chart.series[0]!;
  const sizeOf = sizes(series);
  const shown = series.data
    .map((word, index) => ({ word, index, size: sizeOf(word.value), angle: series.angles[index % series.angles.length]! }))
    .filter(({ word }) => word.value > 0)
    // The largest first, words of one value in their order.
    .sort((a, b) => b.word.value - a.word.value || a.index - b.index);
  const largest = Math.max(...shown.map(({ size }) => size));
  const spots = spiral(rect, series.shape, cellsOf(Math.max(MIN_CELL, 2 * largest)));
  const steps = new PlacingSteps();
  let [scale, shrinks, sized] = [1, 0, shown];
  let placed = placeAll(drawing, sized, spots, rect, series.shape, steps);
  while ('failed' in placed && shrinks < MAX_SHRINKS) {
    scale *= SHRINK;
    const smaller = shown.map((word) => ({ ...word, size: Math.max(Math.min(MIN_WORD_SIZE, word.size), word.size * scale) }));
    // Every word at the least size it may take: shrinking again would place them as before.
    if (smaller.every((word, i) => word.size === sized[i]!.size)) break;
    [sized, shrinks] = [smaller, shrinks + 1];
    placed = placeAll(drawing, sized, spots, rect, series.shape, steps);
  }
  if ('failed' in placed) {
    const { word, index, size } = placed.failed;
    const after = [
      ...(shrinks > 0 ? [`after ${shrinks} ${shrinks === 1 ? 'shrink' : 'shrinks'}`] : []),
      ...(shrinks < MAX_SHRINKS ? ['as small as the words may shrink'] : []),
    ];
    const where = `at ${Math.round(size * 100) / 100} units, ${after.join(', ')}`;
    fail(
      `${series.path}.data[${index}]`,
      `is ${show(word.name)}, which finds no room in the plot ${where}: give the chart more room, or fewer or smaller words`,
    );
  }
  const at = new Map(placed.places.map((place) => [place.sized.index, place]));
  series.data.forEach((word, index) => {
    // A word in a group is named with it, as its colour may not tell it.
    const title = valueLabel({ name: word.group === undefined ? word.name : `${word.name} (${word.group})`, value: word.value });
    const place = at.get(index);
    if (place === undefined) {
      drawing.mark(title, []);
      return;
    }
    // A word is written in the colour its legend swatch shows: a style's fill, the series' over the
    // chart's; where that fill is none, the swatch shows its outline, in the style's stroke or the
    // word's own colour.
    const own = word.color ?? paintOf.get(word.group ?? series.name)!.color;
    const fill = series.style.fill ?? chart.style.fill;
    const color = fill === undefined ? own : visible(fill) ?? visible(series.style.stroke ?? chart.style.stroke) ?? own;
    const { size, angle } = place.sized;
    const [x, y] = place.at;
    const text = drawing.text(word.name, { ...CENTRED, x, y, fontSize: size, rotate: angle });
    drawing.mark(title, [{ ...text, fill: color }]);
  });
}

/** A style's colour, unless it is none. */
function visible(color: string | undefined): string | undefined {
  return color === 'none' ? undefined : color;
}

/**
 * Each word's size from its value: in proportion between the least and the greatest value above 0,
 * the least at the smaller of `fontSizes` and the greatest at the larger; every word at the larger
 * where the values above 0 are all one.
 */
function sizes(series: WordCloud): (value: number) => number {
  const values = series.data.map((word) => word.value).filter((value) => value > 0);
  const [least, greatest] = [Math.min(...values), Math.max(...values)];
  const [smallest, largest] = series.fontSizes;
  // Rounding may take the greatest value a hair past the larger size: it is held there.
  return (value) => (greatest === least ? largest : Math.min(largest, smallest + ((largest - smallest) * (value - least)) / (greatest - least)));
}

/**
 * The points a word tries, in order, as offsets from the middle of the plot: along an Archimedean
 * spiral, each the same distance along it from the last, so the points cover the outline evenly, the
 * spiral stretched to the plot's shape. A rectangle's spiral reaches its corners, an ellipse's its rim.
 */
function spiral(rect: Rect, shape: WordCloudShape, cellOf: (coordinate: number) => number): Spots {
  const reach = shape === 'rectangle' ? Math.SQRT2 : 1;
  const [across, down] = [((rect.right - rect.left) / 2) * reach, ((rect.bottom - rect.top) / 2) * reach];
  const [mx, my] = [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2];
  const [xs, ys] = [new Float64Array(SPIRAL_POINTS), new Float64Array(SPIRAL_POINTS)];
  const cells = new Map<number, number[]>();
  for (let k = 0; k < SPIRAL_POINTS; k++) {
    // The k-th point a fixed distance apart along r = a × θ lies at θ = √(4πk), and
    // r = √(k / (SPIRAL_POINTS − 1)) of the way out, the last point all the way.
    const turn = Math.sqrt(4 * Math.PI * k);
    const out = Math.sqrt(k / (SPIRAL_POINTS - 1));
    xs[k] = mx + out * across * cos(turn);
    ys[k] = my + out * down * sin(turn);
    const key = cellOf(xs[k]!) * CELL_STRIDE + cellOf(ys[k]!);
    const cell = cells.get(key);
    if (cell) cell.push(k);
    else cells.set(key, [k]);
  }
  return { xs, ys, cells, cellOf };
}

/**
 * Places each word in turn at the first point of `spots` it fits at, or says which word found none. A
 * point inside a word placed, gap and all, can take no other word, whose own rectangle holds the point
 * it is written at; so each word placed marks the points it covers, and the search passes them by.
 */
function placeAll(
  drawing: Drawing,
  words: readonly Sized[],
  spots: Spots,
  rect: Rect,
  shape: WordCloudShape,
  steps: PlacingSteps,
): { places: Place[] } | { failed: Sized } {
  const room = new WordRoom(spots, steps);
  const { covered } = room;
  // Every point before `first` is covered.
  let first = 0;
  const places: Place[] = [];
  for (const sized of words) {
    const extent = drawing.extent(sized.word.name, { ...CENTRED, fontSize: sized.size });
    const plain = outline(extent, 0, sized.angle);
    const grown = outline(extent, sized.size * GAP_SHARE, sized.angle);
    let found = -1;
    let k = first;
    for (; k < SPIRAL_POINTS && found < 0; k++) {
      if (covered[k] === 0 && inside(plain, spots.xs[k]!, spots.ys[k]!, rect, shape) && room.clear(grown, spots.xs[k]!, spots.ys[k]!)) found = k;
    }
    steps.take(k - first);
    if (found < 0) return { failed: sized };
    const at: Point = [spots.xs[found]!, spots.ys[found]!];
    room.add(grown, at[0], at[1]);
    while (first < SPIRAL_POINTS && covered[first] === 1) first++;
    places.push({ sized, at });
  }
  return { places };
}

/**
 * Whether the turned rectangle `corners` holds `[x, y]`, on its edges included: the point is on the
 * inner side of each side.
 */
function holds(corners: readonly Point[], x: number, y: number): boolean {
  for (let i = 0; i < 4; i++) {
    const from = corners[i]!;
    const to = corners[(i + 1) % 4]!;
    if (!((to[0] - from[0]) * (y - from[1]) - (to[1] - from[1]) * (x - from[0]) >= 0)) return false;
  }
  return true;
}

/**
 * A word's rectangle, grown by `gap` on every side, turned by `angle` degrees about the point it is
 * written at: its corners and the upright box that holds them, as offsets from that point.
 */
function outline({ left, right, up, down }: Extent, gap: number, angle: number): Outline {
  const [c, s] = [cos(angle * RADIANS), sin(angle * RADIANS)];
  const corners = ([[-left - gap, -up - gap], [right + gap, -up - gap], [right + gap, down + gap], [-left - gap, down + gap]] as const)
    .map(([x, y]): Point => [x * c - y * s, x * s + y * c]);
  const xs = corners.map(([x]) => x);
  const ys = corners.map(([, y]) => y);
  return { corners, box: { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) } };
}

/** An outline moved by `[x, y]`: from about where a word is written onto the chart. */
function moved({ corners, box }: Outline, x: number, y: number): Outline {
  return {
    corners: corners.map(([cx, cy]): Point => [cx + x, cy + y]),
    box: { left: box.left + x, right: box.right + x, top: box.top + y, bottom: box.bottom + y },
  };
}

/**
 * Whether every corner of a word's rectangle, at `[x, y]`, lies inside the plot, or the ellipse inside
 * it.
 */
function inside({ corners, box }: Outline, x: number, y: number, rect: Rect, shape: WordCloudShape): boolean {
  if (box.left + x < rect.left || box.right + x > rect.right || box.top + y < rect.top || box.bottom + y > rect.bottom) return false;
  if (shape === 'rectangle') return true;
  const a = (rect.right - rect.left) / 2;
  const b = (rect.bottom - rect.top) / 2;
  const cx = rect.left + a;
  const cy = rect.top + b;
  for (let k = 0; k < 4; k++) {
    const corner = corners[k]!;
    const u = (x + corner[0] - cx) / a;
    const v = (y + corner[1] - cy) / b;
    if (!(u * u + v * v <= 1)) return false;
  }
  return true;
}

/** A word's outline on the chart, filed in the grid's cells, and which call of `clear` last tested it. */
interface Filed extends Outline {
  seen: number;
}

/**
 * The words placed so far, in the spiral's grid of cells, so a new one is checked only against those
 * near it; and the spiral's points each covers. A test runs up to 20,000 times a word, so it copies
 * nothing.
 */
class WordRoom {
  readonly #cells = new Map<number, Filed[]>();
  /** Every word placed, for a check that would look at more entries in the cells than this holds. */
  readonly #placed: Filed[] = [];
  readonly #spots: Spots;
  readonly #steps: PlacingSteps;
  /** How many times `clear` has been called: a word filed in many cells is tested once a call. */
  #calls = 0;
  /**
   * Each point of the spiral inside a word placed, gap and all, edges included: no word can be
   * written there.
   */
  readonly covered = new Uint8Array(SPIRAL_POINTS);

  constructor(spots: Spots, steps: PlacingSteps) {
    this.#spots = spots;
    this.#steps = steps;
  }

  /**
   * Whether `outline`, at `[x, y]`, crosses no word placed so far. A check looks at no more cells and
   * entries in them than there are words placed: a long turned word's box spans hundreds of cells, and
   * parallel ones share them, so past that many it tests each placed word once instead.
   */
  clear(outline: Outline, x: number, y: number): boolean {
    const call = ++this.#calls;
    const most = this.#placed.length;
    const { cellOf } = this.#spots;
    const { box } = outline;
    const first = cellOf(box.left + x);
    const last = cellOf(box.right + x);
    const bottom = cellOf(box.bottom + y);
    let looked = 0;
    for (let row = cellOf(box.top + y); row <= bottom; row++) {
      for (let column = first; column <= last; column++) {
        if (++looked > most) return this.#took(this.#clearOfAll(outline, x, y, call), looked + most);
        const cell = this.#cells.get(column * CELL_STRIDE + row);
        if (cell === undefined) continue;
        for (let i = 0; i < cell.length; i++) {
          if (++looked > most) return this.#took(this.#clearOfAll(outline, x, y, call), looked + most);
          const other = cell[i]!;
          if (other.seen === call) continue;
          other.seen = call;
          if (crosses(outline, x, y, other)) return this.#took(false, looked);
        }
      }
    }
    return this.#took(true, looked);
  }

  /** `clear`, once the steps it took are counted. */
  #took(clear: boolean, steps: number): boolean {
    this.#steps.take(steps);
    return clear;
  }

  /** Whether `outline`, at `[x, y]`, crosses none of the placed words that check `call` has not tested yet. */
  #clearOfAll(outline: Outline, x: number, y: number, call: number): boolean {
    for (let i = 0; i < this.#placed.length; i++) {
      const other = this.#placed[i]!;
      if (other.seen !== call && crosses(outline, x, y, other)) return false;
    }
    return true;
  }

  /**
   * Places `outline` at `[x, y]`, filing it in each cell it reaches and covering the points it holds
   * there.
   */
  add(outline: Outline, x: number, y: number): void {
    const placed: Filed = { ...moved(outline, x, y), seen: 0 };
    this.#placed.push(placed);
    const { cellOf, cells, xs, ys } = this.#spots;
    let taken = 0;
    for (let row = cellOf(placed.box.top); row <= cellOf(placed.box.bottom); row++) {
      for (let column = cellOf(placed.box.left); column <= cellOf(placed.box.right); column++) {
        const key = column * CELL_STRIDE + row;
        const cell = this.#cells.get(key);
        if (cell) cell.push(placed);
        else this.#cells.set(key, [placed]);
        const points = cells.get(key) ?? [];
        taken += 1 + points.length;
        for (const k of points) {
          if (holds(placed.corners, xs[k]!, ys[k]!)) this.covered[k] = 1;
        }
      }
    }
    this.#steps.take(taken);
  }
}

/** Which cell, of cells `side` units across, a coordinate falls in. */
function cellsOf(side: number): (coordinate: number) => number {
  return (coordinate) => Math.floor(coordinate / side);
}

/**
 * Whether `a`, at `[x, y]`, and the placed `b` overlap: their upright boxes do, and so do their shadows
 * on each of the four directions square to their sides. Rectangles that only touch do not. `a` is
 * moved as each sum is made, the same sums as moving it first.
 */
function crosses(a: Outline, x: number, y: number, b: Outline): boolean {
  if (a.box.right + x <= b.box.left || b.box.right <= a.box.left + x || a.box.bottom + y <= b.box.top || b.box.bottom <= a.box.top + y) {
    return false;
  }
  for (let i = 0; i < 2; i++) {
    const from = a.corners[i]!;
    const to = a.corners[i + 1]!;
    if (!overlapOn(from[1] + y - (to[1] + y), to[0] + x - (from[0] + x), a, x, y, b)) return false;
  }
  for (let i = 0; i < 2; i++) {
    const from = b.corners[i]!;
    const to = b.corners[i + 1]!;
    if (!overlapOn(from[1] - to[1], to[0] - from[0], a, x, y, b)) return false;
  }
  return true;
}

/** Whether `a`, at `[x, y]`, and the placed `b` overlap in their shadows on the direction `[nx, ny]`. */
function overlapOn(nx: number, ny: number, a: Outline, x: number, y: number, b: Outline): boolean {
  let aLow = Infinity;
  let aHigh = -Infinity;
  let bLow = Infinity;
  let bHigh = -Infinity;
  for (let k = 0; k < 4; k++) {
    const p = a.corners[k]!;
    const q = b.corners[k]!;
    const along = (p[0] + x) * nx + (p[1] + y) * ny;
    const other = q[0] * nx + q[1] * ny;
    aLow = Math.min(aLow, along);
    aHigh = Math.max(aHigh, along);
    bLow = Math.min(bLow, other);
    bHigh = Math.max(bHigh, other);
  }
  return aLow < bHigh && bLow < aHigh;
}
