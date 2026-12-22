import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { launch } from '../../../packages/core/test/support/browsers.js';
import { galleryState } from '../src/gallery';
import { loadDashboards, pageHtml } from '../src/pages';
import { stories, storyPath } from '../src/stories';

// The site's stylesheet, read from disk: the tests do not process CSS imports, so an `?inline`
// import would be empty here.
const style = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

// What `measure` finds on the page at `path`, `width` pixels wide, in headless Chromium.
async function measured<T>(path: string, width: number, measure: () => T): Promise<T> {
  const browser = await launch('chromium');
  try {
    const page = await browser.newPage({ viewport: { width, height: 812 } });
    await page.setContent(`<!doctype html><style>${style}</style><div id="app">${pageHtml(path)}</div>`);
    return (await page.evaluate(measure)) as T;
  } finally {
    await browser.close();
  }
}
// How far the page at `path` reaches past the right edge of a `width`-pixel viewport, with every collapsible section
// open: the larger of the document's own overflow and that of the chart panel that reaches furthest right. Measuring
// the panels too catches overflow that is clipped instead of fixed, which keeps the document narrow but cuts the
// panels off. A page that fits gives 0.
const overflow = () => {
  document.querySelectorAll('details').forEach((details) => {
    details.open = true;
  });
  const root = document.documentElement;
  const panels = Array.from(document.querySelectorAll('.chart-panel'), (panel) => panel.getBoundingClientRect().right);
  return Math.max(root.scrollWidth, ...panels) - root.clientWidth;
};
// How many different heights the links of the home page's package strip have: one when no name is broken in two.
const linkHeights = () => new Set(Array.from(document.querySelectorAll('.package-strip a'), (link) => Math.round(link.getBoundingClientRect().height))).size;
const canvasFits = () => [...new Set(Array.from(document.querySelectorAll('.example-preview > canvas'), (canvas) => getComputedStyle(canvas).objectFit))];

const phonePaths = ['/examples/world/', '/examples/climate/', '/examples/earthquakes/', ...stories.map(storyPath)];
const phoneCases: [string, number][] = phonePaths.flatMap((path) => [
  [path, 320],
  [path, 375],
]);

describe('drawings and names keep their shape', () => {
  afterEach(() => {
    galleryState.renderer = 'svg';
  });

  it.each([721, 768, 800, 801, 1280])(
    'breaks no package name in two on a %i px screen',
    async (width) => {
      expect(await measured('/', width, linkHeights)).toBe(1);
    },
    30_000,
  );

  // An SVG fits itself into the preview's box, and a canvas is stretched to it: a globe would be an ellipse.
  it('fits a canvas into its preview without stretching it', async () => {
    galleryState.renderer = 'canvas';

    expect(await measured('/playground/', 1280, canvasFits)).toEqual(['contain']);
  }, 30_000);
});

describe('phone layout', () => {
  beforeAll(loadDashboards);

  // On a phone neither the page nor a chart panel may run past the right edge of the screen.
  it.each(phoneCases)(
    'fits %s on a %i px screen',
    async (path, width) => {
      expect(await measured(path, width, overflow)).toBe(0);
    },
    30_000,
  );
});
