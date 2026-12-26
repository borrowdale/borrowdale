import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { reseed } from '../src/drawing';
import { familyLabel, familyPanel, findsFamily, usesPicker } from '../src/family-picker';
import { arrival, examples, gallery, galleryState, showFamily, shownFamilyPanel, type Example } from '../src/gallery';
import { loadCountries } from '../src/map-examples';

// Most maps draw the country map, which has to be loaded first.
beforeAll(loadCountries);
// Tests change the shared gallery state; each starts from the state the site loads with.
const initialGallery = { ...galleryState };
afterEach(() => {
  Object.assign(galleryState, initialGallery);
});

const charts = examples.filter((example) => example.category === 'charts');
const maps = examples.filter((example) => example.category === 'maps');
const chartFamilies = new Set(charts.flatMap((example) => example.families!));
const withFamily = (among: Example[], family: string) => among.filter((example) => example.families!.includes(family)).length;
const chartPanel = familyPanel(charts, 'all', true);

// An example written out by hand, whose drawing says which example it is and what it was drawn with.
const example = (name: string, tag: string, families: string[]): Example => ({
  name,
  category: 'charts',
  tag,
  families,
  render: (renderer) => `<svg data-of="${name}" data-as="${renderer}"></svg>`,
  code: () => '',
});
// Six examples by hand, so that what a panel counts, lists and draws is compared with what no code
// worked out: three with bars (one mixed with a line, which comes first), two of prices, one of no chart.
const few = [
  example('bars and a line', 'bar + line', ['bar', 'line']),
  example('bars', 'bar', ['bar']),
  example('pictures', 'pictorial bar', ['bar']),
  example('candles', 'candlestick', ['market']),
  example('bricks', 'renko', ['market']),
  example('a projection', 'equalEarth', ['equalEarth']),
];
const fewPanel = familyPanel(few, 'all', true);
// Five kinds of one family, and its first three.
const fiveKinds = ['treemap', 'sunburst', 'icicle', 'tree', 'word tree'].map((kind) => example(kind, kind, ['hierarchy']));
const threeKinds = fiveKinds.slice(0, 3);
// A family whose examples are tagged with its plain name, and one kind beside it.
const clouds = [example('cloud', 'word cloud', ['wordCloud']), example('shaped cloud', 'shaped word cloud', ['wordCloud'])];
// A family whose examples are tagged with the name a spec gives it, which is not its plain one, and one kind beside it.
const ranges = [example('ranges', 'xRange', ['xRange']), example('plan', 'gantt', ['xRange'])];
// The longest family a link may ask for, and one letter more.
const longest = 'x'.repeat(32);
// An example that cannot be drawn.
const broken: Example = {
  ...example('broken', 'bar', ['bar']),
  render: () => {
    throw new Error('cannot be drawn');
  },
};
// An example that counts how often it is drawn.
const drawn = vi.fn(() => '<svg></svg>');
const counted: Example = { ...example('counted', 'bar', ['bar']), render: drawn };
// One family's tile in a panel, from its opening tag to its closing one. A panel without that tile
// is an error here, not an empty tile that every "does not contain" would pass.
function tileOf(panel: string, family: string): string {
  const at = panel.indexOf(` data-family="${family}"`);
  if (at < 0) throw new Error(`The panel has no tile for ${family}.`);
  return panel.slice(panel.lastIndexOf('<button', at), panel.indexOf('</button>', at) + '</button>'.length);
}
// The headings of a panel's groups, in the order they are shown.
const headingsOf = (panel: string) => Array.from(panel.matchAll(/<h3>([^<]+)<\/h3>/g), (found) => found[1]);
const emptyDrawing = '<span class="family-drawing" inert aria-hidden="true"></span>';
const nineFamilies = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
const tenFamilies = [...nineFamilies, 'j'];

describe('the control a family is chosen with', () => {
  // Charts and maps have ten families or more: the page holds the button and the panel's empty shell.
  it.each(['charts', 'maps'] as const)('gives the many families of %s a button and an empty panel', (category) => {
    galleryState.category = category;

    const page = gallery();

    expect(page).toContain(
      '<label>Family <button type="button" id="family-button" class="family-button" aria-haspopup="dialog"><b>All families</b> <span aria-hidden="true">▾</span></button></label><dialog id="family-picker" class="family-picker" aria-label="Choose a family"></dialog>',
    );
    expect(page).not.toContain('<select id="gallery-family">');
  });

  // Several panels is among them by the number of its families, eight: with ten it gets the button.
  it.each(['panels', 'shapes', 'text', 'patterns', 'components'] as const)('keeps the dropdown for the few families of %s', (category) => {
    galleryState.category = category;

    const page = gallery();

    expect(page).toContain('<select id="gallery-family">');
    expect(page).not.toContain('family-button');
  });

  // A tile shows a chart's or a map's drawing. A shape's needs fitting, a recipe's is markup with
  // controls, and a text's is lettering: those keep the dropdown however many kinds they have.
  it.each([
    [nineFamilies, true, false],
    [tenFamilies, true, true],
    [tenFamilies, false, false],
  ])('opens a panel from ten families on, where they are drawn as charts: %j, %j', (families, drawnAsCharts, expected) => {
    expect(usesPicker(families, drawnAsCharts)).toBe(expected);
  });

  it('names the chosen family on the button in plain words', () => {
    galleryState.tag = 'xRange';

    expect(gallery()).toContain('<b>Gantt and x-range</b>');
  });

  // Several panels has chart series types as families, and a dropdown while it has fewer than ten.
  it('names a chart family in plain words in a dropdown too, under the name a spec gives it', () => {
    galleryState.category = 'panels';

    expect(gallery()).toContain('<option value="xyLine">XY line</option>');
  });

  // A link can ask for a family that no example has, such as one that was renamed since.
  it('names a family nobody has, and shows the page of no examples', () => {
    galleryState.tag = 'nothing';

    const page = gallery();

    expect(page).toContain('<b>nothing</b>');
    expect(page).toContain('No examples found.');
  });

  it('adds an option to the dropdown for a family nobody has', () => {
    galleryState.category = 'shapes';
    galleryState.tag = 'nothing';

    expect(gallery()).toContain('<option value="nothing" selected>nothing</option>');
  });

  // Shapes have no choice of renderer, so every selected option on the page is a family's.
  it('selects a family that the dropdown has, and adds no second option for it', () => {
    galleryState.category = 'shapes';
    galleryState.tag = 'line';

    const page = gallery();

    expect(page).toContain('<option value="line" selected>line</option>');
    expect(page.match(/<option [^>]*selected>/g)).toHaveLength(1);
  });

  it.each([
    ['charts', '<b>&lt;i&gt;x</b>'],
    ['shapes', '<option value="&lt;i&gt;x" selected>&lt;i&gt;x</option>'],
  ] as const)('writes a family from a link as text, not as markup, under %s', (category, expected) => {
    galleryState.category = category;
    galleryState.tag = '<i>x';

    const page = gallery();

    expect(page).toContain(expected);
    expect(page).not.toContain('<i>x');
  });
});

describe('the examples a family leaves', () => {
  it.each([
    ['charts', 'market', withFamily(charts, 'market')],
    ['charts', 'hierarchy', withFamily(charts, 'hierarchy')],
    ['maps', 'choropleth', withFamily(maps, 'choropleth')],
  ] as const)('shows the examples of %s that have the family %s', (category, family, expected) => {
    galleryState.category = category;
    galleryState.tag = family;

    expect(gallery()).toContain(`<span>${expected} examples · Page 1 of `);
  });

  // The button calls `market` "Prices and indicators"; the search beside it finds it by that name.
  it('finds a family by the plain name the filter shows', () => {
    galleryState.search = 'Prices and indicators';

    expect(gallery()).toContain(`<span>${withFamily(charts, 'market')} examples · Page 1 of `);
  });

  it('shows a chosen family from its first page', () => {
    galleryState.page = 3;

    showFamily('market');

    expect(galleryState).toMatchObject({ tag: 'market', page: 0 });
  });
});

describe('the panel of drawings', () => {
  it.each([
    ['all', '<span class="family-count">6<span class="visually-hidden"> examples</span></span>'],
    ['bar', '<span class="family-count">3<span class="visually-hidden"> examples</span></span>'],
    ['market', '<span class="family-count">2<span class="visually-hidden"> examples</span></span>'],
    ['line', '<span class="family-count">1<span class="visually-hidden"> example</span></span>'],
  ])('counts the examples of %s', (family, expected) => {
    expect(tileOf(fewPanel, family)).toContain(expected);
  });

  it('names a chart family in plain words', () => {
    expect(tileOf(fewPanel, 'market')).toContain('<span class="family-name">Prices and indicators</span>');
  });

  // A family is drawn by its first example that has no other family, or else by its first example.
  // Always as an SVG: a canvas is filled only when the page is redrawn, so a tile made later would stay empty.
  it.each([
    ['bar', '<svg data-of="bars" data-as="svg"></svg>'],
    ['line', '<svg data-of="bars and a line" data-as="svg"></svg>'],
    ['market', '<svg data-of="candles" data-as="svg"></svg>'],
  ])('draws %s by the example that shows it best, as an SVG', (family, expected) => {
    expect(tileOf(fewPanel, family)).toContain(`<span class="family-drawing" inert aria-hidden="true">${expected}</span>`);
  });

  it('draws a tile as an SVG while the page draws on canvas', () => {
    galleryState.renderer = 'canvas';

    expect(tileOf(familyPanel([example('new', 'bar', ['bar'])], 'all', true), 'bar')).toContain('<svg data-of="new" data-as="svg"></svg>');
  });

  // The kinds are what the examples' tags name: not the family's own name, and not a mix of series.
  it.each([
    ['bar', '<span class="family-kinds">pictorial bar</span>'],
    ['market', '<span class="family-kinds">candlestick, renko</span>'],
  ])('lists the kinds of chart in %s', (family, expected) => {
    expect(tileOf(fewPanel, family)).toContain(expected);
  });

  it.each([
    [threeKinds, '<span class="family-kinds">treemap, sunburst, icicle</span>'],
    [fiveKinds, '<span class="family-kinds">treemap, sunburst, icicle +2</span>'],
  ])('lists up to three kinds by name, and counts the rest', (kinds, expected) => {
    expect(tileOf(familyPanel(kinds, 'all', true), 'hierarchy')).toContain(expected);
  });

  // "word cloud" is the family Word cloud itself, as its examples are tagged, and `xRange` is "Gantt
  // and x-range" itself; "shaped word cloud" and "gantt" are kinds of them.
  it.each([
    [clouds, 'wordCloud', '<span class="family-kinds">shaped word cloud</span>'],
    [ranges, 'xRange', '<span class="family-kinds">gantt</span>'],
  ])('does not list a family under its own plain name or its name in a spec as a kind of itself', (examples, family, expected) => {
    expect(tileOf(familyPanel(examples, 'all', true), family)).toContain(expected);
  });

  // The search of the panel reads `data-find`: the plain name, the name in a spec, and every kind.
  it.each([
    ['market', 'data-find="prices and indicators market candlestick renko"'],
    ['line', 'data-find="line line"'],
    ['equalEarth', 'data-find="equalearth equalearth"'],
  ])('finds %s by its names and its kinds', (family, expected) => {
    expect(tileOf(fewPanel, family)).toContain(expected);
  });

  // All families are no family: their tile shows only while nothing is typed.
  it('finds the tile of all families by no text', () => {
    expect(tileOf(fewPanel, 'all')).toContain('data-find=""');
  });

  it('shows chart families in their groups, in order, and the rest under Other', () => {
    expect(headingsOf(fewPanel)).toEqual(['Compare amounts', 'Change over time', 'Other']);
  });

  // A shape is a `line` too: only where families are series types are there names, groups and kinds.
  it('shows families that are no series types under their own names, in one list', () => {
    const panel = familyPanel(few, 'all', false);

    expect(headingsOf(panel)).toEqual([]);
    expect(tileOf(panel, 'market')).toContain('<span class="family-name">market</span>');
    expect(panel).not.toContain('family-kinds');
  });

  it('presses the chosen family and no other', () => {
    const panel = familyPanel(few, 'market', true);

    expect(tileOf(panel, 'market')).toContain('aria-pressed="true"');
    expect(panel.match(/aria-pressed="true"/g)).toHaveLength(1);
  });

  // On a touch screen the panel opens with focus on its heading, which a browser gives only to an
  // element that can take it.
  it('has a heading that can take focus', () => {
    expect(fewPanel).toContain('<h2 tabindex="-1">Choose a family</h2>');
  });

  // In Chromium a field of the type `search` empties itself on Escape, and the panel stays open.
  it('searches in a text field, so that Escape closes the panel also after typing', () => {
    expect(fewPanel).toContain('<input id="family-search" type="text" role="searchbox"');
  });

  // While the panel is open nothing outside it is read out, so its status line is inside it.
  it('holds the status line of its search', () => {
    expect(fewPanel).toContain('<p class="family-found visually-hidden" role="status"></p></div></div>');
  });

  // The example's own card says what is wrong with it; its family can still be chosen.
  it('keeps the tile of a family whose example cannot be drawn, without a drawing', () => {
    const tile = tileOf(familyPanel([broken], 'all', true), 'bar');

    expect(tile).toContain(emptyDrawing);
    expect(tile).toContain('<span class="family-name">Bar</span>');
  });

  it('may break a name written as in a spec where its words meet', () => {
    expect(tileOf(familyPanel(maps, 'all', false), 'equalEarth')).toContain('<span class="family-name">equal<wbr>Earth</span>');
  });
});

describe('the panels of the collection', () => {
  it('has a tile for all charts and one for every family of theirs', () => {
    expect(chartPanel.match(/<button type="button" class="family-tile/g)).toHaveLength(chartFamilies.size + 1);
  });

  it('shows the chart families in their nine groups, in order, and none under Other', () => {
    expect(headingsOf(chartPanel)).toEqual([
      'Compare amounts',
      'Change over time',
      'Parts of a whole',
      'Distribution',
      'Relationship',
      'Polar',
      'Networks and flows',
      'Fields and surfaces',
      'Words',
    ]);
  });

  it.each([
    ['charts', charts, true],
    ['maps', maps, false],
  ] as const)('draws every family of the %s', (_category, all, series) => {
    const panel = familyPanel(all, 'all', series);

    expect(panel).toContain('<span class="family-drawing" inert aria-hidden="true"><svg ');
    expect(panel).not.toContain(emptyDrawing);
  });

  // Maps: no groups, a tile that only maps have, and the family the page shows pressed.
  it('is made for the category and the family that the page shows', () => {
    galleryState.category = 'maps';
    galleryState.tag = 'choropleth';

    const panel = shownFamilyPanel();

    expect(headingsOf(panel)).toEqual([]);
    expect(tileOf(panel, 'equalEarth')).toContain('aria-pressed="false"');
    expect(tileOf(panel, 'choropleth')).toContain('aria-pressed="true"');
  });
});

describe('what a family is called', () => {
  // Only a chart's series type has a plain name: a projection, a map's series type and a name that
  // every object has are called as they are.
  it.each(['choropleth', 'equalEarth', 'constructor', 'nothing'])('calls %s, which is no chart family, by its own name', (family) => {
    expect(familyLabel(family, true)).toBe(family);
  });

  // A shape is a `line` or a `polygon` too: only where families are series types are those charts.
  it.each([
    ['line', true, 'Line'],
    ['line', false, 'line'],
    ['polygon', false, 'polygon'],
  ])('calls %s by its plain name only where families are series types: %j', (family, series, expected) => {
    expect(familyLabel(family, series)).toBe(expected);
  });
});

describe('the search of the panel', () => {
  it.each([
    ['bar bar pictorial bar', '  BAR ', true],
    ['prices and indicators market candlestick', 'candle', true],
    ['bar bar pictorial bar', 'candle', false],
    ['bar bar pictorial bar', '', true],
    ['', '', true],
    ['', 'all', false],
  ])('says whether "%s" is found by "%s"', (find, typed, expected) => {
    expect(findsFamily(find, typed)).toBe(expected);
  });
});

describe('a link to the collection', () => {
  // A category starts from all its families unless the link names one; a family alone keeps the
  // category; a family of nothing but spaces, or of more than 32 letters, is none.
  it.each([
    ['?category=maps&family=choropleth', { category: 'maps', tag: 'choropleth', page: 0 }],
    ['?category=maps', { category: 'maps', tag: 'all', page: 0 }],
    ['?family=market', { tag: 'market', page: 0 }],
    [`?family=${longest}`, { tag: longest, page: 0 }],
    [`?family=${longest}x`, {}],
    [`?category=maps&family=${longest}x`, { category: 'maps', tag: 'all', page: 0 }],
    ['?family=%20', {}],
    ['?category=nothing&family=', {}],
    ['', {}],
  ])('reads %j as the change it asks for', (search, expected) => {
    expect(arrival(search)).toEqual(expected);
  });

  // What the link asks for must not depend on what is shown when it is followed.
  it('shows all families of the category it names, whatever family was chosen before', () => {
    galleryState.tag = 'market';
    galleryState.page = 2;

    Object.assign(galleryState, arrival('?category=maps'));

    expect(galleryState).toMatchObject({ category: 'maps', tag: 'all', page: 0 });
  });
});

// Last in the file: a re-sketch changes the seed for every case after it, and nothing puts it back.
describe('the drawings of the tiles', () => {
  it('are kept until the page is re-sketched, then made again', () => {
    familyPanel([counted], 'all', true);
    familyPanel([counted], 'all', true);

    expect(drawn).toHaveBeenCalledTimes(1);
    reseed();
    familyPanel([counted], 'all', true);

    expect(drawn).toHaveBeenCalledTimes(2);
  });
});
