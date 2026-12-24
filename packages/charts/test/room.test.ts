import { describe, expect, it, vi } from 'vitest';
import { InvalidChartError, layoutChart, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import { evenly, fitReaches, NO_PLOT, type Reach, type Rect } from '../src/frame.js';
import { labelsOutside, laying, pointsOutside, texts, titles } from './support/layout.js';

// The largest bubble at the top right corner of the data, and the smallest at the bottom left.
const cornerBubbles: ChartSpec = {
  width: 300,
  height: 300,
  axes: { x: { type: 'linear' }, y: { type: 'linear' } },
  series: [{ type: 'bubble', name: 'B', data: [[0, 0, 1], [10, 10, 60]] }],
};
// The same, with both ends of x fixed at the data and no y labels to keep the plot off the edge.
const fixedBubbles: ChartSpec = {
  ...cornerBubbles,
  axes: { x: { type: 'linear', min: 0, max: 10 }, y: { type: 'linear', hidden: true } },
};
const cornerPoints: ChartSpec = { ...cornerBubbles, series: [{ type: 'scatter', name: 'S', data: [[0, 0], [10, 10]] }] };
// Text too long for a 200 × 200 chart, and band labels that reach past the ends of their axis.
const longText = 'Revenue from every region and channel';
const oneBar = { axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'linear' } }, series: [{ type: 'bar', name: 'S', data: [1] }] } as const;
const longTitle: ChartSpec = { width: 200, height: 200, title: longText, ...oneBar };
const longLegend: ChartSpec = { ...longTitle, title: undefined, series: [{ type: 'bar', name: longText, data: [1] }, { type: 'bar', name: 'B', data: [2] }] };
const longAxisTitles: ChartSpec = { ...longTitle, title: undefined, axes: { x: { type: 'band', categories: ['a'], title: longText }, y: { type: 'linear', title: longText } } };
const wideFirstLabel: ChartSpec = {
  width: 300,
  height: 200,
  axes: { x: { type: 'band', categories: ['A rather long first category', 'b', 'c'] }, y: { type: 'linear' } },
  series: [{ type: 'bar', name: 'S', data: [1, 2, 3] }],
};
const forty = Array.from({ length: 40 }, (_, i) => `c${i}`);
const denseSide: ChartSpec = {
  width: 300,
  height: 120,
  axes: { x: { type: 'linear' }, y: { type: 'band', categories: forty } },
  series: [{ type: 'bar', name: 'S', data: forty.map(() => 1) }],
};
const loneWideLabel: ChartSpec = { ...wideFirstLabel, width: 100, axes: { x: { type: 'band', categories: ['A category far too wide for this'] }, y: { type: 'linear' } }, series: [{ type: 'bar', name: 'S', data: [1] }] };

// A last label wide enough to reach past the right edge of the chart.
const wideLastLabel: ChartSpec = {
  width: 400,
  height: 136,
  axes: {
    x: { type: 'band', categories: ['bb ccc', 'ccc', 'lorem alpha ipsum dddd', 'category alpha region', 'ccc ccc bb ipsum a'] },
    y: { type: 'linear' },
  },
  series: [{ type: 'bar', name: 'S', data: [1, 2, 3, 4, 5] }],
};
// Every label but the first thinned out, and the first wider than any plot this chart can give it.
const neverFits: ChartSpec = {
  ...wideLastLabel,
  width: 157,
  height: 253,
  axes: {
    x: { type: 'band', categories: ['a category bb category0', 'ccc alpha ipsum1', 'region alpha alpha alpha2', 'ipsum alpha3'] },
    y: { type: 'linear' },
  },
  series: [{ type: 'bar', name: 'S', data: [1, 1, 1, 1] }],
};
const rightLegend: ChartSpec = { ...longLegend, width: 300, legend: 'right' };
const rightColorAxis: ChartSpec = {
  width: 400,
  height: 200,
  legend: 'right',
  colorAxis: { type: 'linear', title: longText },
  axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'band', categories: ['b'] } },
  series: [{ type: 'heatmap', name: 'S', data: [['a', 'b', 1]] }],
};
const narrowLegend = (width: number): ChartSpec => ({ ...longLegend, width });
// Points at both ends of x, fixed at one end only.
const minFixed: ChartSpec = {
  width: 300,
  height: 200,
  axes: { x: { type: 'linear', min: 0 }, y: { type: 'linear', hidden: true } },
  series: [{ type: 'scatter', name: 'S', data: [[0, 0], [10, 10]] }],
};
const maxFixed: ChartSpec = { ...minFixed, axes: { x: { type: 'linear', max: 10 }, y: { type: 'linear', hidden: true } } };
// The same along y.
const minFixedY: ChartSpec = { ...minFixed, width: 200, height: 300, axes: { x: { type: 'linear', hidden: true }, y: { type: 'linear', min: 0 } } };
// Bubbles, whose reach is more than the room the y labels already take above the plot.
const maxFixedY: ChartSpec = {
  ...minFixedY,
  axes: { x: { type: 'linear', hidden: true }, y: { type: 'linear', max: 10 } },
  series: [{ type: 'bubble', name: 'B', data: [[0, 0, 1], [10, 10, 60]] }],
};

/** Where the label `text` is centred down the chart. */
function labelY(layout: ChartLayout, text: string): number | undefined {
  const found = layout.nodes.find((node) => node.kind === 'text' && node.text.text === text);
  return found?.kind === 'text' ? found.text.pivot[1] : undefined;
}

/** Where the label `text` is centred across the chart. */
function labelX(layout: ChartLayout, text: string): number | undefined {
  const found = layout.nodes.find((node) => node.kind === 'text' && node.text.text === text);
  return found?.kind === 'text' ? found.text.pivot[0] : undefined;
}

/** Sixteen bands of very different widths in 70 units, in letters of 43. */
const crowdedSide: ChartSpec = {
  width: 200, height: 70, fontSize: 43, axes: { x: { type: 'linear', hidden: true }, y: { type: 'band', categories: Array.from({ length: 16 }, (_, i) => `c${i}`),
    weights: [0.0235, 0.287, 0.021, 0.347, 0.00126, 0.158, 0.0269, 127.24, 0.00224, 173.99, 0.979, 11.32, 14.05, 0.0206, 27.69, 0.019] } },
  series: [{ type: 'bar', name: 'S', data: Array(16).fill(1) }],
};

describe('room on the chart', () => {
  it('keeps bubbles at the ends of the data inside the chart', () => {
    expect(pointsOutside(layoutChart(cornerBubbles))).toBe(0);
  });

  it('keeps bubbles at fixed ends of an axis inside the chart', () => {
    expect(pointsOutside(layoutChart(fixedBubbles))).toBe(0);
  });

  it('widens an axis for its points without adding ticks', () => {
    expect(texts(layoutChart(cornerPoints))).toEqual(['0', '2', '4', '6', '8', '10', '0', '2', '4', '6', '8', '10']);
  });

  it('keeps the first label of a band axis on the chart', () => {
    expect(labelsOutside(layoutChart(wideFirstLabel))).toBe(0);
  });

  it('keeps the end labels of a dense band axis at the side on the chart', () => {
    expect(labelsOutside(layoutChart(denseSide))).toBe(0);
  });

  it('rejects a lone band label wider than the chart', () => {
    expect(() => layoutChart(loneWideLabel)).toThrow('Invalid chart: a 100 × 200 chart leaves no room for the plot');
  });

  it('cuts a title too wide for the chart short, and keeps it whole in the SVG title', () => {
    const layout = layoutChart(longTitle);

    expect(texts(layout)[0]).toBe('Revenue from every r…');
    expect(layout.title).toBe(longText);
    expect(labelsOutside(layout)).toBe(0);
  });

  it('cuts a legend name too wide for the chart short, and keeps it whole in the tooltips', () => {
    const layout = layoutChart(longLegend);

    expect(texts(layout)[0]).toBe('Revenue from every region…');
    expect(titles(layout)[0]).toBe(`${longText}, a: 1`);
    expect(labelsOutside(layout)).toBe(0);
  });

  it('cuts axis titles longer than the plot short', () => {
    const layout = layoutChart(longAxisTitles);

    expect(texts(layout)).toEqual(expect.arrayContaining(['Revenue from every r…', 'Revenue from every…']));
    expect(labelsOutside(layout)).toBe(0);
  });

  it('rejects a title of a chart too narrow for even the ellipsis', () => {
    expect(() => layoutChart({ ...longTitle, width: 20 })).toThrow(
      'Invalid chart: title does not fit even cut short: there are 4 units for it',
    );
  });

  it('keeps the last label of a band axis on the chart', () => {
    expect(labelsOutside(layoutChart(wideLastLabel))).toBe(0);
  });

  it('cuts a name in a legend on the right to half the width of the chart', () => {
    expect(texts(layoutChart(rightLegend))[0]).toBe('Revenue from every…');
  });

  it('cuts the title of a colour axis in a legend on the right to what its scale leaves of half the width', () => {
    expect(texts(layoutChart(rightColorAxis))[0]).toBe('Revenue f…');
  });

  it.each([20, 32])('rejects a legend name a %s-wide chart has no room for, at its place in the spec', (width) => {
    expect(() => layoutChart(narrowLegend(width))).toThrow(
      expect.objectContaining({ name: 'InvalidChartError', path: 'series[0].name' }),
    );
  });

  it('keeps the room for points outside the plot at a fixed min, and inside it at a free max', () => {
    expect([labelX(layoutChart(minFixed), '0'), labelX(layoutChart(minFixed), '10')]).toEqual([11.99, 282.46]);
  });

  it('keeps the room for points inside the plot at a free min, and outside it at a fixed max', () => {
    expect([labelX(layoutChart(maxFixed), '0'), labelX(layoutChart(maxFixed), '10')]).toEqual([14.99, 285.46]);
  });

  it('rejects band end labels the plot can never be narrowed to fit, with no spec path', () => {
    expect(() => layoutChart(neverFits)).toThrow(
      new InvalidChartError('', 'a 157 × 253 chart leaves no room for the end labels of axes.x'),
    );
  });

  it('rejects the end labels of a band axis at the side that never fit either', () => {
    expect(() => layoutChart(crowdedSide)).toThrow(new InvalidChartError('', 'a 200 × 70 chart leaves no room for the end labels of axes.y'));
  });

  it('keeps the room for points outside the plot at a fixed y min, and inside it at a free y max', () => {
    expect([labelY(layoutChart(minFixedY), '0'), labelY(layoutChart(minFixedY), '10')]).toEqual([284.44, 18.56]);
  });

  it('keeps the room for points inside the plot at a free y min, and outside it at a fixed y max', () => {
    expect([labelY(layoutChart(maxFixedY), '0'), labelY(layoutChart(maxFixedY), '10')]).toEqual([266.04, 26.4]);
  });

  it('gives no spec path for a chart too small for its plot', () => {
    expect(() => layoutChart({ ...wideFirstLabel, width: 20, height: 20 })).toThrow(
      new InvalidChartError('', 'a 20 × 20 chart leaves no room for the plot after its title, legend and labels'),
    );
  });
});

/** Reaches of `sizes` units to every side, each set by an option of its own that can go down to 1. */
const asked = (...sizes: number[]): Reach[] =>
  sizes.map((units, i) => ({ ...evenly(units), set: { by: { path: `series[${i}].size`, units }, least: () => evenly(1) } }));
/** One that reaches 8 units to `side` and none to the others. */
const aside = (side: keyof Rect, path: string): Reach => ({ ...evenly(0), [side]: 8, set: { by: { path, units: 8 }, least: () => evenly(1) } });
/** The same a quarter turn round: what reaches left reaches up. */
const turned = ({ left, top, right, bottom, set }: Reach): Reach => ({ left: bottom, top: left, right: top, bottom: right, set });
const roomForTwelveAcross = ({ left, right }: Readonly<Rect>) => (left + right > 12 ? NO_PLOT : { left });
const roomForTwelveUp = ({ top, bottom }: Readonly<Rect>) => (top + bottom > 12 ? NO_PLOT : { left: top });
/** Room for marks that reach at most 10 units. */
const roomForTen = ({ left }: Readonly<Rect>) => (left > 10 ? NO_PLOT : { left });
/** What the error of a fit names, if it fails. */
const outcomeOf = (reaches: Reach[], fit: typeof roomForTen): string | undefined => {
  try {
    fitReaches(reaches, fit, 300, 200);
    return undefined;
  } catch (error) {
    return (error as Error).message.replace('Invalid chart: ', '').split(', ')[0];
  }
};
/** Two options, each shared by fifty series. */
const [early, late] = [{ path: 'series[0].size', units: 20 }, { path: 'series[50].size', units: 20 }];
const shared: Reach[] = Array.from({ length: 100 }, (_, i) => ({ ...evenly(20), set: { by: i < 50 ? early : late, least: () => evenly(1) } }));
const shortened: ChartSpec = {
  width: 54, height: 240, legend: 'none', axes: { x: { type: 'linear' }, y: { type: 'linear', min: 0, max: 2 } },
  series: [
    { type: 'vector', name: 'Arrows', maxLength: 40, data: [[0, 0, -5, 0], [1, 2, -5, 0]] },
    { type: 'vector', name: 'Spikes', display: 'spike', maxLength: 150, data: [[0, 0, 0, 5], [1, 2, 0, 5]] },
  ],
};
const RISING = Array.from({ length: 100 }, (_, i) => i / 5 + 1);

// Fitting a plot reads all its ticks, so an error must not cost a fit for every series: one as the spec gives it, one
// with every option at its least, and two for each option tried, of which there are five at most.
it.each([
  ['the first', asked(...[...RISING].reverse()), 'series[0].size is 20.8', 4],
  ['the last', asked(...RISING), 'series[99].size is 20.8', 6],
  ['the first of two that fifty series share each', shared, 'series[0].size is 20', 4],
  ['none', asked(...RISING.map(() => 10)), undefined, 1],
])('fits a plot of a hundred series few times, naming %s', (_which, reaches, named, times) => {
  const fit = vi.fn(roomForTen);
  expect(outcomeOf(reaches, fit)).toBe(named);
  expect(fit).toHaveBeenCalledTimes(times);
});

// Neither the arrows to the left nor those to the right leave no room by themselves: together they do, and either at
// its least makes room. The small points listed before them have no part in it.
it('names one that makes room at its least where only several together leave none', () => {
  const reaches = [...asked(2), aside('left', 'series[1].size'), aside('right', 'series[2].size')];
  expect(outcomeOf(reaches, roomForTwelveAcross)).toBe('series[1].size is 8');
  expect(outcomeOf(reaches.map(turned), roomForTwelveUp)).toBe('series[1].size is 8');
});

// With two on each side no single one makes room at its least, and each by itself leaves some: no fit shows a cause.
it('names none where no fit shows one to be a cause', () => {
  const reaches = [aside('left', 'a'), aside('left', 'b'), aside('right', 'c'), aside('right', 'd')];
  expect(outcomeOf(reaches, roomForTwelveAcross)).toBe('a 300 × 200 chart leaves no room for the plot after its title');
});

// The spikes shorten the plot, whose fewer ticks have narrower labels: with every length at its least there is less
// room across than with the arrows alone at theirs.
it('names a length that makes room at its least where every length at its least makes none', () => {
  expect(() => layoutChart(shortened)).toThrow('Invalid chart: series[0].maxLength is 40, which leaves no room for the plot in a 54 × 240 chart');
});

const HIDDEN: ChartSpec['axes'] = { x: { type: 'linear', hidden: true }, y: { type: 'linear', hidden: true } };
/** Arrows longer than the chart, between two series of points small enough for it. */
const tooLong = (right: number, up: number): ChartSpec => ({
  width: 100, height: 100, legend: 'none', axes: HIDDEN,
  series: [
    { type: 'scatter', name: 'S', symbolSize: 4, data: [[0, 0], [1, 1]] },
    { type: 'vector', name: 'V', anchor: 'start', maxLength: 120, data: [[0, 0, right, up], [1, 1, right, up]] },
    { type: 'scatter', name: 'T', symbolSize: 20, data: [[0, 0], [1, 1]] },
  ],
});

it.each([['left', -1, 0], ['right', 1, 0], ['up', 0, 1], ['down', 0, -1]])('names arrows too long for the chart that point %s, and not the points beside them', (_way, right, up) => {
  expect(laying(tooLong(right, up))).toThrow('Invalid chart: series[1].maxLength is 120, which leaves no room for the plot in a 100 × 100 chart');
});

it.each([
  ['a scatter', { type: 'scatter', data: [[0, 0], [1, 1]] }],
  ['bubbles', { type: 'bubble', data: [[0, 0, 1], [1, 1, 1]] }],
])('names the labels of %s where the plot is too low for them', (_case, points) => {
  expect(laying({ width: 206, height: 28, legend: 'none', axes: HIDDEN, series: [{ ...points, name: 'S', dataLabels: true }] }))
    .toThrow('Invalid chart: series[0].dataLabels has no vertical room for its label');
});

const arrows = (right: number): ChartSpec => ({
  width: 300, height: 200, legend: 'none', axes: HIDDEN,
  series: [{ type: 'vector', name: 'V', anchor: 'start', maxLength: 80, data: [[0, 0, right, 0], [10, 10, right, 0]] }],
});

it.each([['left', -1], ['right', 1]])('keeps arrows on the chart that point %s from the edge of the data', (_way, right) => {
  expect(pointsOutside(layoutChart(arrows(right)))).toBe(0);
});
