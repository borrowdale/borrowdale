// The fields every drawing of this family has, whatever it shows: its size, title, seed, font size, legend
// and style. A map is read with them too, all but the legend.
import { sketch, type Seed, type SketchStyle } from '@borrowdale/core';
import { ownDash } from '@borrowdale/core/internal';
import type { Font } from '@borrowdale/text';
import { MAX_FONT_SIZE } from './check-axis.js';
import type { ColorScale } from './color-scale.js';
import { color, fail, fields, number, oneOf, probe, show, text, type Fields } from './read.js';
import { LEGEND_POSITIONS, type LegendPosition } from './types.js';

// Bounds on what a chart may ask for. The drawing work of everything within them is bounded again
// by one Budget for the whole chart (see drawing.ts).
const MAX_SIZE = 10_000;
// Every mark's seed starts with the chart seed, and hashing it is work the budget does not see.
const MAX_SEED = 100;
// A browser's work to paint a stroke grows with its width, and the budget does not see it.
const MAX_STROKE_WIDTH = 100;

export interface CheckedChartBase {
  width: number;
  height: number;
  title: string | undefined;
  seed: string;
  font: Font;
  fontSize: number;
  legend: LegendPosition | undefined;
  style: SketchStyle;
  /** The colour axis of a chart with series coloured by value. */
  color: ColorScale | undefined;
}

/** The keys `readChartBase` reads. */
export const BASE_KEYS = ['width', 'height', 'title', 'seed', 'fontSize', 'legend', 'style'] as const;

/** Reads the common fields of a spec, whose unknown keys the caller has refused. The font is the caller's, not the spec's. */
export function readChartBase(r: Fields, font: Font): CheckedChartBase {
  const width = r.required('width', number(1, MAX_SIZE));
  const height = r.required('height', number(1, MAX_SIZE));
  const fontSize = r.optional('fontSize', number(1, MAX_FONT_SIZE)) ?? 12;
  return {
    width,
    height,
    title: r.optional('title', text()),
    seed: String(r.optional('seed', checkSeed) ?? 1),
    font,
    fontSize,
    legend: r.optional('legend', oneOf(LEGEND_POSITIONS)),
    style: r.optional('style', checkStyle) ?? {},
    color: undefined,
  };
}

// Checked by core itself, so charts accepts what `sketch` accepts, with colours and widths capped.
export function checkStyle(path: string, raw: unknown): SketchStyle {
  fields(path, raw);
  // One copy, read once, is what is checked and what is drawn. An undefined entry is dropped rather
  // than copied: merged over the defaults, it would replace them.
  // The dash is copied too, by index, as core reads it.
  const style = Object.fromEntries(Object.entries(raw as object)
    .filter(([, entry]) => entry !== undefined)
    .map(([key, entry]): [string, unknown] => [key, key === 'strokeLineDash' ? ownDash(entry) : entry]));
  const r = fields(path, style);
  if (r.has('seed')) {
    fail(`${path}.seed`, 'is not allowed: each mark gets its own seed from the chart seed');
  }
  r.optional('stroke', color);
  r.optional('fill', color);
  r.optional('strokeWidth', number(0, MAX_STROKE_WIDTH));
  r.optional('fillWeight', number(0, MAX_STROKE_WIDTH));
  probe(path, () => sketch({ kind: 'line', x1: 0, y1: 0, x2: 1, y2: 1 }, style));
  return style;
}

function checkSeed(path: string, raw: unknown): Seed {
  const ok = typeof raw === 'string' ? raw.length <= MAX_SEED : typeof raw === 'number' && Number.isFinite(raw);
  if (!ok) {
    fail(path, `must be a finite number or a string of at most ${MAX_SEED} characters, got ${show(raw)}`);
  }
  return raw as Seed;
}
