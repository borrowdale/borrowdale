import { describe, expect, it } from 'vitest';
import type { LegendPosition } from '@borrowdale/charts';
import { excalifont } from '@borrowdale/text';
import type { ColorScale } from '../src/color-scale.js';
import { Drawing } from '../src/drawing.js';
import type { Rect } from '../src/frame.js';
import { colorItem, entryItem, noValueItem, placeLegend, swatchBox, type LegendEntry } from '../src/legend.js';
import { PLAIN_FORMAT } from '../src/scale.js';

// Legends of items alone, with no chart they belong to. Text is so small here that a row is as high as a swatch, 10 units.
const newDrawing = (fontSize = 6) => new Drawing({ seed: '1', font: excalifont, fontSize, style: {} });
const newRect = (bottom = 100): Rect => ({ left: 0, top: 0, right: 200, bottom });

/**
 * Where items of these widths are drawn, by their left ends and middles, and what is left of a room `room` units high.
 * They are as high as `heights` says, and as a swatch where it says nothing. `given` says whether the spec gives the
 * position, or leaves it to the default.
 */
function placed(widths: readonly number[], position: LegendPosition, { given = true, across = 200, room = 100, heights = [] as number[] } = {}) {
  const rect = { ...newRect(room), right: across };
  const places: [left: number, middle: number][] = [];
  const items = widths.map((width, i) => ({
    what: `item ${i}`, width, height: heights[i] ?? 10, draw: (left: number, middle: number) => void places.push([left, middle]),
  }));
  const { rest, draw } = placeLegend(newDrawing(), rect, given ? position : undefined, position, () => items);
  draw();
  return { places, rect: rest };
}

/** The height left under a legend of one item, above, with text of this size. */
function roomBelow(fontSize: number): number {
  const { rest } = placeLegend(newDrawing(fontSize), newRect(), 'top', 'top', () => [{ what: 'an item', width: 30, height: 10, draw: () => {} }]);
  return rest.bottom - rest.top;
}

/** How wide a legend at `position` says that a row can be, of 200 units. */
function rowAt(position: LegendPosition): number | undefined {
  let offered: number | undefined;
  placeLegend(newDrawing(), newRect(), position, 'none', (row) => { offered = row; return []; });
  return offered;
}

describe('a legend of items', () => {
  it('stands above, centred, and leaves the room below it', () => {
    expect(placed([30, 40], 'top')).toEqual({ places: [[58, 5], [102, 5]], rect: { left: 0, top: 16, right: 200, bottom: 100 } });
  });

  it('stands below, and leaves the room above it', () => {
    expect(placed([30, 40], 'bottom')).toEqual({ places: [[58, 95], [102, 95]], rect: { left: 0, top: 0, right: 200, bottom: 84 } });
  });

  it('stands below in rows, the last at the end of the room', () => {
    expect(placed([100, 88], 'bottom')).toEqual({ places: [[50, 81], [56, 95]], rect: { left: 0, top: 0, right: 200, bottom: 70 } });
  });

  it('stands on the right in one column as wide as its widest item', () => {
    expect(placed([30, 40], 'right')).toEqual({ places: [[160, 5], [160, 19]], rect: { left: 0, top: 0, right: 154, bottom: 100 } });
  });

  it('keeps items on one row that just fit it', () => {
    expect(placed([100, 86], 'top').places).toEqual([[0, 5], [114, 5]]);
  });

  it('takes an item as wide as the row, and a column as high as the room', () => {
    expect(placed([200], 'top').places).toEqual([[0, 5]]);
    expect(placed([40, 100], 'right', { room: 24 }).places).toEqual([[100, 5], [100, 19]]);
  });

  it('wraps an item that does not fit the row, and centres each row', () => {
    expect(placed([100, 88], 'top')).toEqual({ places: [[50, 5], [56, 19]], rect: { left: 0, top: 30, right: 200, bottom: 100 } });
  });

  it('has each row as high as its highest item', () => {
    expect(placed([30, 40], 'top', { heights: [10, 30] })).toEqual({ places: [[58, 15], [102, 15]], rect: { left: 0, top: 36, right: 200, bottom: 100 } });
    expect(placed([30, 40, 20], 'right', { heights: [30, 10, 12] }).places).toEqual([[160, 15], [160, 39], [160, 54]]);
    expect(placed([200, 200], 'bottom', { heights: [10, 30] })).toEqual({ places: [[0, 61], [0, 85]], rect: { left: 0, top: 0, right: 200, bottom: 50 } });
  });

  it('has rows as high as its text where that is higher than a swatch', () => {
    expect(roomBelow(12)).toBeCloseTo(100 - 15.12 - 6, 10);
  });

  it('takes any number of items', () => {
    expect(placed(Array<number>(200_000).fill(200), 'top').places).toHaveLength(200_000);
  });

  it('is not drawn where it is none, asked for or by default', () => {
    expect(placed([30, 40], 'none')).toEqual({ places: [], rect: newRect() });
    expect(placed([30, 40], 'none', { given: false })).toEqual({ places: [], rect: newRect() });
  });

  it('takes no room without items', () => {
    expect(placed([], 'top')).toEqual({ places: [], rect: newRect() });
  });

  it.each([['top', 200], ['bottom', 200], ['right', 100]] as const)('has rows at the %s of at most %d of 200 units', (position, room) => {
    expect(rowAt(position)).toBe(room);
  });
});

describe('a legend without the room it needs', () => {
  it.each([
    ['an item wider than the row', [201], 'top', true, 'Invalid chart: legend needs 201 units of width for item 0, but 200 are left'],
    ['an item wider than the row, where no legend was asked for', [201], 'top', false, 'Invalid chart: the legend, at the top by default, needs 201 units of width for item 0, but 200 are left'],
    ['an item wider than half the width, on the right', [30, 101], 'right', true, 'Invalid chart: legend needs 101 units of width for item 1, but 100 are left'],
    ['a column higher than the room', [9, 9, 9, 9, 9, 9, 9, 9], 'right', true, 'Invalid chart: legend "right" needs 108 units of height for 8 entries, but 100 are left'],
    ['a column higher than the room, where no legend was asked for', [9, 9, 9, 9, 9, 9, 9, 9], 'right', false, 'Invalid chart: the legend, at the right by default, needs 108 units of height for 8 entries, but 100 are left'],
  ] as const)('refuses %s', (_, widths, position, given, message) => {
    expect(() => placed(widths, position, { given })).toThrow(message);
  });

  it('says how much room is left in whole units', () => {
    expect(() => placed([101], 'right', { across: 201 })).toThrow('Invalid chart: legend needs 101 units of width for item 0, but 100 are left');
    expect(() => placed([9, 9], 'right', { room: 23.5 })).toThrow('Invalid chart: legend "right" needs 24 units of height for 2 entries, but 23 are left');
  });

  it('refuses a column that one high item makes too high', () => {
    expect(() => placed([9, 9], 'right', { heights: [90] })).toThrow('Invalid chart: legend "right" needs 104 units of height for 2 entries, but 100 are left');
  });
});

const ENTRY: LegendEntry = { name: 'Members', path: 'groups[0].name', paint: { color: '#0072b2', hachureAngle: 45 }, line: false, dash: undefined, style: {} };
const SCALE: ColorScale = {
  domain: [0, 10],
  color: () => '#000000',
  format: String,
  numberFormat: PLAIN_FORMAT,
  legend: { kind: 'ramp', stops: [{ offset: 0, color: '#ffffff' }, { offset: 1, color: '#000000' }], labels: ['0', '10'] },
  bands: () => ({ levels: [], labels: [], format: String, colors: [] }),
  title: 'Votes',
};

/** An entry, a colour axis and the "no value" swatch, for rows of `row` units. */
const itemsOfAll = (drawing: Drawing, row: number) => [entryItem(drawing, ENTRY, row), colorItem(drawing, SCALE, row), noValueItem(drawing)];

/** A swatch filled in one colour. */
const blueSwatch = (drawing: Drawing) => (left: number, middle: number) =>
  [drawing.shape(swatchBox(left, middle), { fill: '#123456', fillStyle: 'solid' }, ['s'])];

/** The words of a legend of all three, in the order they are drawn. */
function wordsOfAll(): string[] {
  const drawing = newDrawing();
  placeLegend(drawing, { ...newRect(), right: 400 }, 'top', 'top', (row) => itemsOfAll(drawing, row)).draw();
  return drawing.labels;
}

/** The colours a legend's entry is drawn with, each once. */
function strokesOf(entry: LegendEntry): string[] {
  const drawing = newDrawing();
  entryItem(drawing, entry, 200).draw(0, 0);
  return [...new Set(drawing.nodes.flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths.map((path) => path.stroke) : [])))];
}

describe('the items of a legend', () => {
  it.each([
    ['box', {}],
    ['line', { line: true }],
    ['symbol', { symbol: 'star' }],
  ] as const)('take the style of their series, as a %s', (_, shown) => {
    expect(strokesOf({ ...ENTRY, ...shown, style: { stroke: '#123456', fill: '#123456' } })).toEqual(['#123456']);
  });

  it('write nothing beside the swatch of an entry with an empty name', () => {
    const drawing = newDrawing();
    entryItem(drawing, { ...ENTRY, name: '' }, 100).draw(0, 0);

    expect(drawing.nodes).toHaveLength(1);
    expect(drawing.labels).toEqual([]);
  });

  it('draw the "no value" swatch as they are told to', () => {
    const drawing = newDrawing();
    noValueItem(drawing, blueSwatch(drawing)).draw(0, 0);

    expect(drawing.nodes[0]).toMatchObject({ sketch: { paths: [{ fill: '#123456' }, {}] } });
    expect(drawing.labels).toEqual(['no value']);
  });

  it('are drawn without a chart', () => {
    expect(wordsOfAll()).toEqual(['Members', 'Votes', '0', '10', 'no value']);
  });

  it('are as high as a swatch, and say what they are', () => {
    expect(itemsOfAll(newDrawing(), 400)).toMatchObject([
      { what: 'groups[0].name', height: 10 },
      { what: 'the colour axis', height: 10 },
      { what: 'the "no value" swatch', height: 10 },
    ]);
  });

  it('refuse a title beside a scale that fills its row', () => {
    const { width } = colorItem(newDrawing(), { ...SCALE, title: undefined }, 200);
    expect(() => colorItem(newDrawing(), SCALE, width)).toThrow('Invalid chart: colorAxis.title does not fit even cut short: there are 0 units for it');
  });

  it('call a scale without a title what the caller does, where that fits whole', () => {
    const scale = { ...SCALE, title: undefined };
    const untitled = colorItem(newDrawing(), scale, 200);

    expect(colorItem(newDrawing(), scale, untitled.width, 'Votes').width).toBe(untitled.width);
    expect(colorItem(newDrawing(), scale, 200, 'Votes').width).toBe(colorItem(newDrawing(), SCALE, 200).width);
    expect(colorItem(newDrawing(), scale, colorItem(newDrawing(), SCALE, 200).width, 'Votes').width).toBe(colorItem(newDrawing(), SCALE, 200).width);
    expect(colorItem(newDrawing(), scale, colorItem(newDrawing(), SCALE, 200).width - 1, 'Votes').width).toBe(untitled.width);
    expect(colorItem(newDrawing(), SCALE, 200, 'Something else').width).toBe(colorItem(newDrawing(), SCALE, 200).width);
  });

  it('name the place of a name that does not fit the row even cut short', () => {
    expect(() => entryItem(newDrawing(), ENTRY, 15)).toThrow('Invalid chart: groups[0].name does not fit even cut short: there are 1 units for it');
  });
});
