import { beforeAll, describe, expect, it } from 'vitest';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
import { evaluateIn } from '../../core/test/support/browsers.js';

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
