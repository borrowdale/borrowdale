import { beforeAll, describe, expect, it } from 'vitest';
import { fontFaceCss, layoutText, type TextLayout } from '@borrowdale/text';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
import { ENGINES, evaluateIn, type Engine } from '../../core/test/support/browsers.js';

type Text = typeof import('@borrowdale/text');
type Drawn = { error: string; width: number };
type Page = { ruleBefore: string; loadError: string; statuses: string[]; latin: Drawn; greek: Drawn };

const latin = layoutText('Zürich', { x: 0, y: 20 });
const greek = layoutText('Ελλάδα', { x: 0, y: 20 });
// A page that forbids fetching fonts, and the fontFaceCss rule for the Latin file. The rule's data: URL
// counts as fetched. The page gets the rule from the script: Firefox reports the blocked face soon after
// it meets the rule, and Playwright takes such a report while it adds a script for a blocked script.
const html = `<meta http-equiv="Content-Security-Policy" content="font-src 'none'">`;
const rule = fontFaceCss(excalifontFiles, [latin.text]);

// What drawText does with text in the blocked rule's range, once loadFont has added faces that could
// draw it. Measured in Chromium 149, Firefox 151 and WebKit 26.5: the first two count the face that
// failed, and WebKit draws with one of loadFont's.
const BLOCKED_RANGE: Record<Engine, Drawn> = {
  chromium: { error: 'Error: Font not loaded: Excalifont. Load it with loadFont() before drawing on a canvas.', width: 0 },
  firefox: { error: 'Error: Font not loaded: Excalifont. Load it with loadFont() before drawing on a canvas.', width: 0 },
  webkit: { error: '', width: latin.width },
};

type Given = { rule: string; files: typeof excalifontFiles; layouts: { latin: TextLayout; greek: TextLayout } };

/** Adds the rule to the page, loads the font, and draws both labels, each on a canvas of its own. */
async function loadAndDraw({ rule, files, layouts }: Given): Promise<Page> {
  const { drawText, loadFont } = (globalThis as unknown as { borrowdaleText: Text }).borrowdaleText;
  document.head.appendChild(document.createElement('style')).textContent = rule;
  const statuses = () => [...document.fonts].map(({ status }) => status).sort();
  const ruleBefore = statuses().join();
  const loadError = await loadFont(document.fonts, files).then(() => '', String);
  const draw = (layout: TextLayout): Drawn => {
    const context = document.createElement('canvas').getContext('2d')!;
    let end = layout.x;
    context.fillText = (unit: string, x: number) => {
      end = x + context.measureText(unit).width;
    };
    try {
      drawText(context, layout);
    } catch (error) {
      return { error: String(error), width: end - layout.x };
    }
    return { error: '', width: end - layout.x };
  };
  return { ruleBefore, loadError, statuses: statuses(), latin: draw(layouts.latin), greek: draw(layouts.greek) };
}

describe.each(ENGINES)('%s, on a page whose policy blocks the face of a fontFaceCss rule', (engine) => {
  let page: Page;

  beforeAll(async () => {
    page = await evaluateIn(engine, new URL('../src/index.ts', import.meta.url), 'borrowdaleText', html, loadAndDraw, {
      rule,
      files: excalifontFiles,
      layouts: { latin, greek },
    });
  }, 120_000);

  it('has the face of the rule, which fails once loadFont loads it, beside the seven of loadFont', () => {
    expect(page.ruleBefore).toBe('unloaded');
    expect(page.statuses).toEqual(['error', 'loaded', 'loaded', 'loaded', 'loaded', 'loaded', 'loaded', 'loaded']);
  });

  it('does not fail loadFont', () => {
    expect(page.loadError).toBe('');
  });

  it("does with text in that face's range what this engine is known to do", () => {
    expect(page.latin.error).toBe(BLOCKED_RANGE[engine].error);
    expect(page.latin.width).toBeCloseTo(BLOCKED_RANGE[engine].width, 1);
  });

  it("draws text in another file's range as wide as it was measured", () => {
    expect(page.greek.error).toBe('');
    expect(page.greek.width).toBeCloseTo(greek.width, 1);
  });
});
