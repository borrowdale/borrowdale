import { beforeAll, describe, expect, it } from 'vitest';
import type { LayoutTextOptions } from '@borrowdale/text';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
import { ENGINES, evaluateIn } from '../../core/test/support/browsers.js';

type Text = typeof import('@borrowdale/text');

// What fails while a label is drawn: a setter before the first letter, the measuring that follows the
// first letter, or the filling of it.
const failures = [
  { failing: 'letterSpacing', drawn: false },
  { failing: 'measureText', drawn: true },
  { failing: 'fillText', drawn: false },
] as const;

type Failing = (typeof failures)[number]['failing'];
type Outcome = { ownError: boolean; before: string; after: string; outerBefore: string; outerAfter: string; drawn: boolean };

/** Draws a turned label on a real canvas once for each failure, and reads the canvas before and after. */
async function drawFailing({ files, names }: { files: typeof excalifontFiles; names: Failing[] }) {
  const { drawText, layoutText, loadFont } = (globalThis as unknown as { borrowdaleText: Text }).borrowdaleText;
  await loadFont(document.fonts, files);
  const state = (context: CanvasRenderingContext2D) =>
    JSON.stringify([
      context.font, context.fillStyle, context.direction, context.textAlign, context.textBaseline,
      context.textRendering, context.letterSpacing, context.wordSpacing, String(context.getTransform()),
    ]);
  const outcomeOf = (failing: Failing): Outcome => {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d')!;
    context.fillStyle = 'green';
    const outerBefore = state(context);
    context.save();
    context.font = '20px serif';
    context.fillStyle = 'blue';
    context.direction = 'rtl';
    context.textAlign = 'right';
    context.textBaseline = 'top';
    context.textRendering = 'optimizeSpeed';
    context.letterSpacing = '3px';
    context.wordSpacing = '5px';
    context.translate(5, 7);
    const before = state(context);
    const failure = new Error(`${failing} failed`);
    const fail = () => {
      throw failure;
    };
    Object.defineProperty(context, failing, { configurable: true, get: () => fail, set: fail });
    let thrown: unknown;
    try {
      drawText(context, layoutText('AB', { x: 20, y: 40, rotate: 30 }));
    } catch (error) {
      thrown = error;
    }
    Reflect.deleteProperty(context, failing);
    const after = state(context);
    context.restore();
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    return { ownError: thrown === failure, before, after, outerBefore, outerAfter: state(context), drawn: data.some((value) => value > 0) };
  };
  return Object.fromEntries(names.map((name) => [name, outcomeOf(name)])) as Record<Failing, Outcome>;
}

describe('a canvas on which drawing a label fails', () => {
  let outcomes: Record<Failing, Outcome>;

  beforeAll(async () => {
    outcomes = await evaluateIn('chromium', new URL('../src/index.ts', import.meta.url), 'borrowdaleText', '', drawFailing, {
      files: excalifontFiles,
      names: failures.map(({ failing }) => failing),
    });
  }, 120_000);

  it.each(failures)('gives the caller the error of $failing itself', ({ failing }) => {
    expect(outcomes[failing].ownError).toBe(true);
  });

  it.each(failures)('has the settings and position it had before, when $failing fails', ({ failing }) => {
    expect(outcomes[failing].after).toBe(outcomes[failing].before);
  });

  it.each(failures)('goes back to the state the caller saved, when $failing fails', ({ failing }) => {
    expect(outcomes[failing].outerAfter).toBe(outcomes[failing].outerBefore);
  });

  it.each(failures)('shows a letter exactly when one was filled before $failing failed', ({ failing, drawn }) => {
    expect(outcomes[failing].drawn).toBe(drawn);
  });
});

// Sizes a canvas in Firefox rounds, as it does most fractions, such as a word cloud's sizes, and many
// whole sizes above 128. It draws none larger than 2,000.
const sizes: { name: string; options: LayoutTextOptions }[] = [
  { name: '0.1 units', options: { x: 20, y: 40, fontSize: 0.1 } },
  { name: '12.3 units', options: { x: 20, y: 40, fontSize: 12.3 } },
  { name: '35.27 units', options: { x: 20, y: 40, fontSize: 35.27 } },
  { name: '35.27 units, turned', options: { x: 20, y: 40, fontSize: 35.27, rotate: 30 } },
  { name: '56.69 units', options: { x: 20, y: 40, fontSize: 56.69 } },
  { name: '129 units', options: { x: 20, y: 40, fontSize: 129 } },
  { name: '300.3 units', options: { x: 20, y: 40, fontSize: 300.3 } },
  { name: '2,500 units', options: { x: 20, y: 40, fontSize: 2500 } },
];

type Line = { layoutWidth: number; width: number; start: [x: number, y: number] };

/** Where a label starts on a canvas for each of `options`, and how long its line is. */
async function drawSized({ files, options }: { files: typeof excalifontFiles; options: LayoutTextOptions[] }): Promise<Line[]> {
  const { drawText, layoutText, loadFont } = (globalThis as unknown as { borrowdaleText: Text }).borrowdaleText;
  await loadFont(document.fonts, files);
  return options.map((option) => {
    const context = document.createElement('canvas').getContext('2d')!;
    const points: DOMPoint[] = [];
    // Measured as each unit is filled, so with exactly the settings it is drawn with.
    context.fillText = (unit: string, x: number, y: number) => {
      const transform = context.getTransform();
      points.push(transform.transformPoint({ x, y }), transform.transformPoint({ x: x + context.measureText(unit).width, y }));
    };
    const layout = layoutText('JavaScript', option);
    drawText(context, layout);
    const [start, end] = [points[0]!, points.at(-1)!];
    return { layoutWidth: layout.width, width: Math.hypot(end.x - start.x, end.y - start.y), start: [start.x, start.y] };
  });
}

describe.each(ENGINES)('a label on a canvas in %s, at a size Firefox rounds', (engine) => {
  let lines: Record<string, Line>;

  beforeAll(async () => {
    const drawn = await evaluateIn(engine, new URL('../src/index.ts', import.meta.url), 'borrowdaleText', '', drawSized, {
      files: excalifontFiles,
      options: sizes.map(({ options }) => options),
    });
    lines = Object.fromEntries(sizes.map(({ name }, index) => [name, drawn[index]!]));
  }, 120_000);

  it.each(sizes)('is as wide as it was measured, at $name', ({ name }) => {
    expect(lines[name]?.width).toBeCloseTo(Number(lines[name]?.layoutWidth), 1);
  });

  it.each(sizes)('starts where it was laid out, at $name', ({ name }) => {
    expect(lines[name]?.start[0]).toBeCloseTo(20, 3);
    expect(lines[name]?.start[1]).toBeCloseTo(40, 3);
  });
});
