import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { launch } from '../../../packages/core/test/support/browsers.js';
import { familyPanel, familyPickerShell } from '../src/family-picker';
import { categoryInfo, examples, galleryState, type Category } from '../src/gallery';
import { loadCountries } from '../src/map-examples';
import { loadDashboards, pageHtml } from '../src/pages';
import { stories, storyPath } from '../src/stories';

// The site's stylesheet, read from disk: the tests do not process CSS imports, so an `?inline`
// import would be empty here.
const style = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');

// What `measure` finds in a page that holds `markup`, `width` pixels wide, in a headless `engine`: Chromium, unless
// a case is about what another engine does.
async function measuredIn<T>(markup: string, width: number, measure: () => T, engine: 'chromium' | 'webkit' = 'chromium'): Promise<T> {
  const browser = await launch(engine);
  try {
    const page = await browser.newPage({ viewport: { width, height: 812 } });
    await page.setContent(`<!doctype html><style>${style}</style><div id="app">${markup}</div>`);
    return (await page.evaluate(measure)) as T;
  } finally {
    await browser.close();
  }
}
// What `measure` finds on the page at `path`.
const measured = <T>(path: string, width: number, measure: () => T, engine?: 'chromium' | 'webkit'): Promise<T> => measuredIn(pageHtml(path), width, measure, engine);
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

// The dialog of a category's families, as the page fills it when it opens.
const familyPicker = (category: Category) =>
  familyPickerShell(
    familyPanel(
      examples.filter((example) => example.category === category),
      'all',
      categoryInfo[category].series,
    ),
  );
// How the opened panel of families lies on the screen: how far the page reaches past its right edge, how far a
// tile reaches past the dialog's (the dialog cuts off what does), how far its list scrolls sideways, the room
// beside the dialog, how many tiles the first group has in its first row, and whether the page behind can scroll.
const familyLayout = () => {
  const picker = document.querySelector('dialog')!;
  picker.showModal();
  const list = picker.querySelector('.family-groups')!;
  const tiles = Array.from(picker.querySelectorAll('.family-group')[1]!.querySelectorAll('.family-tile'), (tile) => tile.getBoundingClientRect());
  const furthest = Math.max(...Array.from(picker.querySelectorAll('.family-tile'), (tile) => tile.getBoundingClientRect().right));
  const root = document.documentElement;
  return {
    overflow: root.scrollWidth - root.clientWidth,
    cutOff: Math.max(0, Math.round(furthest - picker.getBoundingClientRect().right)),
    sideways: list.scrollWidth - list.clientWidth,
    beside: Math.round(window.innerWidth - picker.getBoundingClientRect().width),
    firstRow: tiles.filter((tile) => Math.round(tile.top) === Math.round(tiles[0]!.top)).length,
    pageScroll: getComputedStyle(root).overflowY,
    ownScroll: picker.scrollHeight - picker.clientHeight,
  };
};
// How far the dialog's lower edge is from the screen's.
const aboveBottom = () => {
  const picker = document.querySelector('dialog')!;
  picker.showModal();
  return Math.round(window.innerHeight - picker.getBoundingClientRect().bottom);
};
// What is drawn of a panel once the search has hidden every tile but one, and every group but that tile's: how
// many tiles and how many headings take room on the screen.
const drawnWhenHidden = () => {
  const picker = document.querySelector('dialog')!;
  picker.showModal();
  picker.querySelectorAll<HTMLElement>('.family-tile:not([data-family="market"])').forEach((tile) => {
    tile.hidden = true;
  });
  picker.querySelectorAll<HTMLElement>('.family-group').forEach((group) => {
    group.hidden = !group.querySelector('.family-tile:not([hidden])');
  });
  return {
    tiles: Array.from(picker.querySelectorAll('.family-tile')).filter((tile) => tile.getClientRects().length > 0).length,
    headings: Array.from(picker.querySelectorAll('h3')).filter((heading) => heading.getClientRects().length > 0).length,
  };
};
// How many boxes the closed dialog of the collection's page takes on the screen.
const closedDialog = () => document.querySelector('dialog')!.getClientRects().length;
// How far the first row of tiles lies below the row of all families.
const belowAllFamilies = () => {
  const picker = document.querySelector('dialog')!;
  picker.showModal();
  const [all, first] = Array.from(picker.querySelectorAll('.family-group'), (group) => group.querySelector('.family-tile')!.getBoundingClientRect());
  return Math.round(first!.top - all!.bottom);
};
// How far below the heading of its group a tile lies once the list has scrolled up just far enough to show it, as
// it does when the keyboard moves to the tile from further down. The heading stays at the top of the list.
const belowItsHeading = () => {
  const picker = document.querySelector('dialog')!;
  picker.showModal();
  const list = picker.querySelector('.family-groups')!;
  list.scrollTop = list.scrollHeight;
  const group = picker.querySelectorAll('.family-group')[2]!;
  const tile = group.querySelector('.family-tile')!;
  tile.scrollIntoView({ block: 'nearest' });
  return Math.round(tile.getBoundingClientRect().top - group.querySelector('h3')!.getBoundingClientRect().bottom);
};
// A panel that fits: `beside` pixels of the screen are left beside its dialog, and its first group has `firstRow`
// tiles in a row.
const fitted = (beside: number, firstRow: number) => ({ overflow: 0, cutOff: 0, sideways: 0, beside, firstRow, pageScroll: 'hidden', ownScroll: 0 });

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

describe('the panel of families', () => {
  beforeAll(loadCountries);

  // Up to 720 px it is a sheet across the whole screen with three tiles to a row. Above, it is a panel
  // that leaves 24 px on each side until it reaches its full 880 px.
  it.each([
    ['charts', 320, fitted(0, 3)],
    ['charts', 375, fitted(0, 3)],
    ['charts', 720, fitted(0, 3)],
    ['charts', 721, fitted(48, 4)],
    ['charts', 768, fitted(48, 5)],
    ['charts', 1280, fitted(400, 6)],
    ['maps', 320, fitted(0, 3)],
    ['maps', 1280, fitted(400, 6)],
  ] as const)(
    'fits the families of %s on a %i px screen',
    async (category, width, expected) => {
      expect(await measuredIn(familyPicker(category), width, familyLayout)).toEqual(expected);
    },
    30_000,
  );

  // Maps have no groups, and so no heading between the row of all families and the tiles.
  it('keeps the tiles as far below the row of all families as they are from one another', async () => {
    expect(await measuredIn(familyPicker('maps'), 1280, belowAllFamilies)).toBe(8);
  }, 30_000);

  // The heading of a group stays at the top of the list while its tiles scroll.
  it('shows a tile that the keyboard moves up to right below the heading of its group', async () => {
    expect(await measuredIn(familyPicker('charts'), 1280, belowItsHeading)).toBe(0);
  }, 30_000);

  // Up to 720 px the panel is a sheet at the bottom of the screen; above, a panel that leaves room below.
  it.each([
    [320, 0],
    [720, 0],
    [721, 115],
  ])(
    'ends %i px wide screens %i px above their lower edge',
    async (width, expected) => {
      expect(await measuredIn(familyPicker('charts'), width, aboveBottom)).toBe(expected);
    },
    30_000,
  );

  // A tile is laid out as a flex box, which would show it in spite of `hidden` but for the page's own rule.
  it('draws only the tile that the search has left, and only the heading of its group', async () => {
    expect(await measuredIn(familyPicker('charts'), 1280, drawnWhenHidden)).toEqual({ tiles: 1, headings: 1 });
  }, 30_000);
});

describe('the button of the family filter', () => {
  afterEach(() => {
    galleryState.category = 'charts';
    galleryState.tag = 'all';
  });

  it.each([320, 375])(
    'fits the collection on a %i px screen',
    async (width) => {
      expect(await measured('/playground/', width, overflow)).toBe(0);
    },
    30_000,
  );

  // The panel's empty shell is in the page from the start; only an open dialog may take room.
  it('shows nothing of the panel while it is closed', async () => {
    expect(await measured('/playground/', 375, closedDialog)).toBe(0);
  }, 30_000);

  // Shapes keep the dropdown, which shows a family from a link as an option: 32 letters at most, here the widest.
  // Chromium widens the page unless the dropdown may get narrower; WebKit counts a name that runs past the
  // dropdown into the page's width unless the dropdown contains its own painting. Hiding the dropdown's overflow
  // is enough for WebKit on macOS and not on Linux.
  it.each(['chromium', 'webkit'] as const)(
    'keeps the page as wide with the longest family a link may ask for in a dropdown, in %s',
    async (engine) => {
      galleryState.category = 'shapes';
      galleryState.tag = 'W'.repeat(32);

      expect(await measured('/playground/', 320, overflow, engine)).toBe(0);
    },
    30_000,
  );

  // A link can ask for a family by any name, and the button shows it.
  it('breaks a long name from a link instead of widening the page', async () => {
    galleryState.tag = 'abcdefghij'.repeat(6);

    expect(await measured('/playground/', 320, overflow)).toBe(0);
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
