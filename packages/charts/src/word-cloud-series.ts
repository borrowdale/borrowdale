// A word cloud: words placed round the middle of the plot, each written whole at a size in proportion
// to its value, without crossing another, in its own colour, its group's or the series'.
import type { CheckedChartBase } from './chart-base.js';
import { MAX_FONT_SIZE, MAX_NAME } from './check-axis.js';
import { readNamedValues, type NamedValue } from './named-values.js';
import { TEXT_PAIRS } from './palette.js';
import { fail, list, number, oneOf, show, text, type Fields } from './read.js';
import type { SeriesBase } from './types.js';
import type { SeriesOf } from './validate.js';

/**
 * The most words a word cloud places, set by time: laid out and written, 300 words took at most 317 ms
 * on an 800 × 600 chart in Node, Chromium, Firefox and WebKit. However long their names, placing them
 * is bounded besides by MAX_PLACING_STEPS (word-cloud.ts).
 */
const MAX_WORDS = 300;
/**
 * The most angles `angles` lists: a bound on the spec, chosen, not measured, as the time to place the
 * words does not grow with it.
 */
const MAX_ANGLES = 12;
/** The font sizes when the spec gives none, in units. */
const DEFAULT_FONT_SIZES: readonly [number, number] = [12, 48];

/** The outline a word cloud fills: the plot's `rectangle`, or the `ellipse` inside it. */
const SHAPES = ['rectangle', 'ellipse'] as const;
export type WordCloudShape = (typeof SHAPES)[number];

/** A word of a word cloud. */
export interface WordCloudWord {
  /** The word, written whole, never split: at most 100 characters, unique among the words. */
  name: string;
  /** 0 to 1e15, at least one word's above 0. A word of 0 is not written, but named in its tooltip. */
  value: number;
  /** The word's colour, written as given. */
  color?: string | undefined;
  /**
   * At most 100 characters. Words of one group share a colour and one entry in the legend, unless
   * they have their own `color`. A group may not take the series' name.
   */
  group?: string | undefined;
}

/**
 * Words written round the middle of the plot, each at a font size in proportion to its value and
 * placed where it crosses no other: the largest first, from the middle outwards along a spiral. If a
 * word finds no place, every size shrinks and the words are placed again; a word that still finds none
 * fails the chart. One word cloud to a chart, with no axes. A word takes a `style` fill, else its own
 * `color`, else its group's, else the series'. The palette's colours are darkened to be read as text,
 * and seven of them are told apart, though some come close for readers with colour blindness, so a
 * word's tooltip names its group. The legend lists the series, for the words in no group, then the
 * groups.
 */
export interface WordCloudSeries extends SeriesBase {
  type: 'wordCloud';
  /** 1 to 300 words. Placing them has a budget of steps, past which the chart fails: see the README's limits. */
  data: readonly WordCloudWord[];
  /**
   * The font sizes of the least and the greatest value, in units, each from 1 to 200, the first no
   * larger than the second. Defaults to `[12, 48]`.
   */
  fontSizes?: readonly [smallest: number, largest: number] | undefined;
  /**
   * 1 to 12 angles in degrees, each from -90 to 90, clockwise, taken in turn by the words in their
   * order. Defaults to `[0]`.
   */
  angles?: readonly number[] | undefined;
  /**
   * The outline the words fill: `rectangle` (the default), the plot; or `ellipse`, the ellipse inside
   * it.
   */
  shape?: WordCloudShape | undefined;
}

/** A word as read, with its group. */
export type CheckedWord = NamedValue & { group: string | undefined };

export interface CheckedWordCloudChart extends CheckedChartBase {
  system: 'wordCloud';
  series: SeriesOf<'wordCloud'>[];
}

export function readWordCloud(r: Fields, path: string, reserve: (count: number) => void) {
  const data: CheckedWord[] = readNamedValues(r, path, reserve, ['group'], (item) => ({ group: item.optional('group', text(MAX_NAME)) }), MAX_WORDS);
  const sizes = r.optional('fontSizes', list(2, 2, number(1, MAX_FONT_SIZE)));
  if (sizes !== undefined && sizes[0]! > sizes[1]!) {
    fail(`${path}.fontSizes`, `is [${sizes[0]}, ${sizes[1]}]: the smallest size comes first`);
  }
  return {
    data,
    fontSizes: (sizes ?? DEFAULT_FONT_SIZES) as readonly [number, number],
    angles: r.optional('angles', list(1, MAX_ANGLES, number(-90, 90))) ?? [0],
    shape: r.optional('shape', oneOf(SHAPES)) ?? 'rectangle',
  };
}

/**
 * What a word cloud lists in the legend: the series, where a word has no colour and no group, then
 * each group, where a word of it has no colour, in the order the words first name them.
 */
export function wordCloudLegendItems(series: { name: string; color: string | undefined; path: string; data: readonly CheckedWord[] }) {
  const own = series.data.some((word) => word.color === undefined && word.group === undefined)
    ? [{ name: series.name, color: series.color, path: series.path }]
    : [];
  const seen = new Set<string>();
  const groups = series.data.flatMap((word, i) => {
    if (word.group === undefined || word.color !== undefined || seen.has(word.group)) return [];
    seen.add(word.group);
    return [{ name: word.group, color: undefined, path: `${series.path}.data[${i}]` }];
  });
  return [...own, ...groups];
}

export function checkWordCloudChart(r: Fields, base: CheckedChartBase, series: SeriesOf<'wordCloud'>[]): CheckedWordCloudChart {
  if (r.has('axes')) fail('axes', 'must be left out: a word cloud has no axes');
  if (series.length > 1) fail('series', `of a word cloud must be one wordCloud series, got ${series.length}`);
  const entry = series[0]!;
  entry.data.forEach((word, i) => {
    if (word.group === entry.name) {
      fail(
        `${entry.path}.data[${i}].group`,
        `is ${show(word.group)}, the series' name: the series' entry in the legend stands for the words in no group`,
      );
    }
  });
  // Words show their colour alone, so only the palette's colours tell their entries apart.
  const painted = wordCloudLegendItems(entry).filter((item) => item.color === undefined);
  const over = painted[TEXT_PAIRS];
  if (over !== undefined) {
    fail(
      `${over.path}.color`,
      `is needed: ${show(over.name)} would be the ${TEXT_PAIRS + 1}th colour, and a word cloud's words tell only the palette's ${TEXT_PAIRS} apart`,
    );
  }
  return { ...base, system: 'wordCloud', series };
}
