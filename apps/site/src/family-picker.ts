import type { ChartSpec } from '@borrowdale/charts';
import { escape, seed } from './drawing';
import type { Example } from './gallery';

type SeriesType = ChartSpec['series'][number]['type'];
// The groups a chart family is shown in, by what the chart is for, in the order they are shown.
const groups = {
  compare: 'Compare amounts',
  time: 'Change over time',
  whole: 'Parts of a whole',
  distribution: 'Distribution',
  relationship: 'Relationship',
  polar: 'Polar',
  network: 'Networks and flows',
  field: 'Fields and surfaces',
  words: 'Words',
} as const;
type Group = keyof typeof groups;
// What a chart family is called on its tile, in the reference's words where it has them, and its
// group. A new series type fails to compile until it is here.
const chartFamilies: Record<SeriesType, { label: string; group: Group }> = {
  bar: { label: 'Bar', group: 'compare' },
  interval: { label: 'Interval', group: 'compare' },
  radialBar: { label: 'Radial bar', group: 'compare' },
  units: { label: 'Unit chart', group: 'compare' },
  funnel: { label: 'Funnel', group: 'compare' },
  gauge: { label: 'Gauge', group: 'compare' },
  liquid: { label: 'Liquid fill', group: 'compare' },
  bump: { label: 'Bump chart', group: 'compare' },
  line: { label: 'Line', group: 'time' },
  area: { label: 'Area', group: 'time' },
  rangeArea: { label: 'Range area', group: 'time' },
  horizon: { label: 'Horizon', group: 'time' },
  calendar: { label: 'Calendar', group: 'time' },
  timeline: { label: 'Timeline', group: 'time' },
  xRange: { label: 'Gantt and x-range', group: 'time' },
  market: { label: 'Prices and indicators', group: 'time' },
  pie: { label: 'Pie and donut', group: 'whole' },
  rose: { label: 'Rose', group: 'whole' },
  hierarchy: { label: 'Hierarchy', group: 'whole' },
  venn: { label: 'Venn diagram', group: 'whole' },
  parallelSets: { label: 'Parallel sets', group: 'whole' },
  histogram: { label: 'Histogram', group: 'distribution' },
  distribution: { label: 'Distribution', group: 'distribution' },
  heatmap: { label: 'Heatmap', group: 'distribution' },
  polarHeatmap: { label: 'Polar heatmap', group: 'distribution' },
  scatter: { label: 'Scatter', group: 'relationship' },
  bubble: { label: 'Bubble', group: 'relationship' },
  xyLine: { label: 'XY line', group: 'relationship' },
  xyArea: { label: 'XY area', group: 'relationship' },
  relationship: { label: 'Relationship', group: 'relationship' },
  parallelCoordinates: { label: 'Parallel coordinates', group: 'relationship' },
  polygon: { label: 'Polygon', group: 'relationship' },
  radar: { label: 'Radar', group: 'polar' },
  polarArea: { label: 'Polar area', group: 'polar' },
  polarLine: { label: 'Polar line', group: 'polar' },
  polarScatter: { label: 'Polar scatter', group: 'polar' },
  graph: { label: 'Graph', group: 'network' },
  contour: { label: 'Contour', group: 'field' },
  raster: { label: 'Raster', group: 'field' },
  surface: { label: 'Surface', group: 'field' },
  vector: { label: 'Vector', group: 'field' },
  voronoi: { label: 'Voronoi diagram', group: 'field' },
  wordCloud: { label: 'Word cloud', group: 'words' },
};
// A family is any string: a map's projection, a shape's kind, or whatever a link asked for. Only where
// families are chart series types (`series`) does one have an entry: a shape is a `line` or a `polygon`
// too.
const entries = new Map<string, { label: string; group: Group }>(Object.entries(chartFamilies));
const entryOf = (family: string, series: boolean) => (series ? entries.get(family) : undefined);

/** The families an example is found by in the collection's filter: its own, or else its tag. */
export const familiesOf = (example: Pick<Example, 'families' | 'tag'>): string[] => example.families ?? [example.tag];
/**
 * What a family is called. Where the families of a category are chart series types (`series`), a
 * chart's family has a plain name; any other is called as a spec calls it.
 */
export const familyLabel = (family: string, series: boolean): string => entryOf(family, series)?.label ?? family;
/**
 * Whether a category gets the panel of drawings: it has too many families for a dropdown, and its
 * examples are `drawn` as charts are, which is what a tile can show.
 */
export const usesPicker = (families: readonly string[], drawn: boolean): boolean => drawn && families.length >= 10;
/** Whether a tile is shown for what was typed into the panel's search: `find` is its `data-find`. */
export const findsFamily = (find: string, typed: string): boolean => find.includes(typed.trim().toLowerCase());

// A family as its tile shows it. `kinds` are the kinds of chart in a chart family; `shown` is the example drawn.
type Family = { id: string; label: string; group: Group | undefined; count: number; kinds: string[]; shown: Example };
// Whether an example's tag names a kind of chart within a family: not the family itself, under the
// name a spec gives it or its plain one ("word cloud" in Word cloud), and not a mix of several series.
const isKind = (tag: string, id: string, label: string): boolean => tag !== id && tag.toLowerCase() !== label.toLowerCase() && !tag.includes(' + ');
// The families of a category's examples, in the order they first appear. Each is drawn by its first
// example that has no other family, or else by its first example. A chart family's kinds are what
// its examples' tags name.
function familiesIn(examples: readonly Example[], series: boolean): Family[] {
  const found = new Map<string, Family>();
  for (const example of examples) {
    const own = familiesOf(example);
    for (const id of own) {
      const entry = entryOf(id, series);
      const family = found.get(id) ?? { id, label: entry?.label ?? id, group: entry?.group, count: 0, kinds: [], shown: example };
      family.count += 1;
      if (entry && isKind(example.tag, id, entry.label) && !family.kinds.includes(example.tag)) family.kinds.push(example.tag);
      if (own.length === 1 && familiesOf(family.shown).length > 1) family.shown = example;
      found.set(id, family);
    }
  }
  return [...found.values()];
}
// A tile's drawing is kept until the seed changes: only the first opening of a panel draws its tiles.
const drawings = new WeakMap<Example, { at: number; svg: string }>();
// Always drawn as an SVG, whatever the page draws with: a canvas is only filled when the page is redrawn.
function drawing(example: Example): string {
  const known = drawings.get(example);
  if (known?.at === seed) return known.svg;
  try {
    const svg = example.render('svg');
    drawings.set(example, { at: seed, svg });
    return svg;
  } catch {
    // The example's own card reports what is wrong with it; its family can still be chosen.
    return '';
  }
}
// A tile's name and the count of its examples. A name written as in a spec, such as
// `azimuthalEqualArea`, may break where its words meet.
const title = (label: string, count: number): string =>
  `<span class="family-title"><span class="family-name">${escape(label).replace(/([a-z])([A-Z])/g, '$1<wbr>$2')}</span><span class="family-count">${count}<span class="visually-hidden">${count === 1 ? ' example' : ' examples'}</span></span></span>`;
function tile({ id, label, count, kinds, shown }: Family, chosen: string): string {
  const listed = kinds.length > 3 ? `${kinds.slice(0, 3).join(', ')} +${kinds.length - 3}` : kinds.join(', ');
  return `<button type="button" class="family-tile" data-family="${escape(id)}" data-find="${escape([label, id, ...kinds].join(' ').toLowerCase())}" aria-pressed="${id === chosen}"><span class="family-drawing" inert aria-hidden="true">${drawing(shown)}</span>${title(label, count)}${listed ? `<span class="family-kinds">${escape(listed)}</span>` : ''}</button>`;
}
const section = (heading: string, tiles: string): string =>
  tiles ? `<section class="family-group">${heading ? `<h3>${heading}</h3>` : ''}<div class="family-tiles">${tiles}</div></section>` : '';

/**
 * What the panel of the family filter holds, for the examples of one category: a search field, and a
 * tile for every family with its drawing, name and count, the chosen one pressed. Where the families
 * are chart series types (`series`), chart families come in their groups; families of no group follow
 * in one list. The tile of all families is found by no text: it shows while the search is empty. The
 * search field is a text field in the role of one: a `search` field takes the first Escape to empty
 * itself in some browsers, and Escape is to close the panel. What the search finds is said in the
 * panel's own status line: while the panel is open, nothing outside it is read out.
 */
export function familyPanel(examples: readonly Example[], chosen: string, series: boolean): string {
  const families = familiesIn(examples, series);
  const tiles = (group: Group | undefined) =>
    families
      .filter((family) => family.group === group)
      .map((family) => tile(family, chosen))
      .join('');
  const all = `<button type="button" class="family-tile family-all" data-family="all" data-find="" aria-pressed="${chosen === 'all'}">${title('All families', examples.length)}</button>`;
  const grouped = (Object.keys(groups) as Group[]).map((group) => section(groups[group], tiles(group)));
  return `<div class="family-panel"><div class="family-head"><h2 tabindex="-1">Choose a family</h2><button type="button" class="family-close" aria-label="Close">×</button><label class="search">⌕ <input id="family-search" type="text" role="searchbox" placeholder="Find a family…" aria-label="Find a family" autocomplete="off"></label></div><div class="family-groups">${section('', all)}${grouped.join('')}${section(grouped.some(Boolean) ? 'Other' : '', tiles(undefined))}<p class="family-found visually-hidden" role="status"></p></div></div>`;
}
/**
 * The dialog the panel is shown in. On the page it is empty until it opens, and again once it has
 * closed: the drawings of a panel are many times the page's own markup. A test of the layout passes
 * the `panel` in.
 */
export const familyPickerShell = (panel = ''): string => `<dialog id="family-picker" class="family-picker" aria-label="Choose a family">${panel}</dialog>`;
/** The button that opens the panel, with the `label` of the family chosen written on it, and the dialog it opens. */
export const familyPickerButton = (label: string): string =>
  `<label>Family <button type="button" id="family-button" class="family-button" aria-haspopup="dialog"><b>${escape(label)}</b> <span aria-hidden="true">▾</span></button></label>${familyPickerShell()}`;

/**
 * Makes the button of `familyPickerButton` open its panel, where the page has one, and the panel
 * work: typing shows the tiles it finds, and a click on a tile, on the close button or outside the
 * panel closes it. `fill` gives the panel's markup when it opens; `choose` is told a chosen tile's
 * family once the panel is closed.
 */
export function bindFamilyPicker(fill: () => string, choose: (family: string) => void): void {
  const button = document.getElementById('family-button');
  const picker = document.getElementById('family-picker');
  if (!button || !(picker instanceof HTMLDialogElement)) return;
  button.onclick = () => {
    // Closing the panel gives focus back to what had it before, and a click focuses no button in WebKit.
    button.focus();
    picker.innerHTML = fill();
    picker.showModal();
    // A touch keyboard would cover half the panel, so only a mouse or a trackpad starts in the search.
    picker.querySelector<HTMLElement>(matchMedia('(pointer: coarse)').matches ? 'h2' : '#family-search')!.focus();
  };
  // In place: a redraw of the page would close the panel.
  picker.oninput = () => {
    const typed = picker.querySelector<HTMLInputElement>('#family-search')!.value;
    picker.querySelectorAll<HTMLElement>('.family-tile').forEach((tile) => {
      tile.hidden = !findsFamily(tile.dataset.find!, typed);
    });
    picker.querySelectorAll<HTMLElement>('.family-group').forEach((group) => {
      group.hidden = !group.querySelector('.family-tile:not([hidden])');
    });
    const found = picker.querySelectorAll('.family-tile:not(.family-all):not([hidden])').length;
    const status = picker.querySelector<HTMLElement>('.family-found')!;
    status.textContent = found === 0 ? 'No family by that name.' : found === 1 ? '1 family' : `${found} families`;
    // Shown as well as read out when there is nothing else to see.
    status.classList.toggle('visually-hidden', found > 0);
  };
  // Outside the panel, a press and a click land on the dialog itself, which the panel fills from edge
  // to edge. So does the click of a press that began in the panel and ended outside it, as when text
  // in the search is selected past the panel's edge: that one must not close the panel.
  let pressedOutside = false;
  picker.onpointerdown = (event) => {
    pressedOutside = event.target === picker;
  };
  picker.onclick = (event) => {
    const target = event.target as Element;
    const tile = target.closest<HTMLElement>('.family-tile');
    if (!tile && !target.closest('.family-close') && !(target === picker && pressedOutside)) return;
    // Closing first gives focus back to the button; a redraw of the page then finds that button by
    // its id, where it could not find a tile that is gone.
    picker.close();
    // The family that is chosen already needs no redraw, and keeps its page.
    if (tile && tile.getAttribute('aria-pressed') !== 'true') choose(tile.dataset.family!);
  };
  // Until the next redraw of the page nothing else would empty it; a panel opened again since stays.
  picker.onclose = () => {
    if (!picker.open) picker.replaceChildren();
  };
}
