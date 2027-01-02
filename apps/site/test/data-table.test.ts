import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec } from '@borrowdale/charts';
import { dataRows, dataTable, tableHtml } from '../src/data-table';

const chart = (series: object[]) => ({ width: 300, height: 200, series }) as ChartSpec;
/** The rows of a field, drawn by one type of series. */
const fieldRowsOf = (type: string, data: unknown) => dataRows(chart([{ type, name: 'Depth', data }]));
/** The names of a chart's data rows. */
const rowNames = (spec: ChartSpec) => dataRows(spec).map((row) => row[1]);
/** The paths the chart's marks name in their tooltips, without the values after them. */
const tooltipPaths = (spec: ChartSpec) =>
  layoutChart(spec).nodes.flatMap((node) => (node.kind === 'mark' ? [node.title.slice(0, node.title.lastIndexOf(': '))] : []));
/** A treemap of `data`, in the order given, so its leaves' rows and marks come in one order. */
const inOrder = (data: object) => chart([{ type: 'hierarchy', name: 'Energy', display: 'treemap', sort: false, data }]);
// Three levels below the root; and a branch whose name is empty, which a path still names.
const THREE_LEVELS = inOrder({
  name: 'All',
  children: [{ name: 'Fossil', children: [{ name: 'Coal', children: [{ name: 'Hard', value: 2 }, { name: 'Brown', value: 1 }] }] }, { name: 'Wind', value: 3 }],
});
const EMPTY_BRANCH = inOrder({ name: 'All', children: [{ name: '', children: [{ name: 'X', value: 1 }] }, { name: 'Y', value: 2 }] });
/** A word cloud of a word in a group, one in none and one of 0. */
const WORDS = chart([{ type: 'wordCloud', name: 'Commute', data: [{ name: 'bus', value: 62, group: 'public' }, { name: 'car', value: 40 }, { name: 'van', value: 0 }] }]);
/** An edge bundling whose leaves and edge all give values, so every tooltip ends in one. */
const BUNDLE = chart([{
  type: 'hierarchy',
  name: 'Imports',
  display: 'edgeBundling',
  data: { name: 'App', children: [{ name: 'core', children: [{ name: 'math', value: 1 }] }, { name: 'text', children: [{ name: 'fit', value: 2 }] }] },
  edges: [{ source: ['text', 'fit'], target: ['core', 'math'], value: 1234 }],
}]);

const sales: ChartSpec = {
  width: 400,
  height: 300,
  axes: { x: { type: 'band', categories: ['2024'] }, y: { type: 'linear' } },
  series: [{ type: 'bar', name: 'Sales', data: [1] }],
};

/** `own`, with `inherited` behind it as its prototype: fields it inherits rather than holds. */
function inheriting(own: object, inherited: object): object {
  return Object.assign(Object.create(inherited) as object, own);
}

// Three bump series over two years, B missing in the second.
const BUMPS = {
  width: 300,
  height: 200,
  axes: { x: { type: 'band', categories: ['2010', '2020'] }, y: { type: 'rank' } },
  series: [{ type: 'bump', name: 'A', data: [1200, 300] }, { type: 'bump', name: 'B', data: [800, null] }, { type: 'bump', name: 'C', data: [900, 400] }],
} as ChartSpec;

// Two bump series of one value, tied.
const TIED = {
  width: 300,
  height: 200,
  axes: { x: { type: 'band', categories: ['2010'] }, y: { type: 'rank' } },
  series: [{ type: 'bump', name: 'A', data: [5] }, { type: 'bump', name: 'B', data: [5] }],
} as ChartSpec;

// Two rows of parallel coordinates, one named and one with a gap, on a band and a linear dimension.
const LINES = {
  width: 300,
  height: 200,
  axes: { dimensions: [{ name: 'Island', type: 'band', categories: ['Biscoe', 'Dream'] }, { name: 'Mass (g)', type: 'linear' }] },
  series: [{ type: 'parallelCoordinates', name: 'Gentoo', data: [{ name: 'Bird 1', values: ['Biscoe', 5000] }, { values: ['Dream', null] }] }],
} as ChartSpec;

// Two rows of parallel sets, one counted and one counting 1 by default.
const SETS = {
  width: 300,
  height: 200,
  axes: { dimensions: [{ name: 'Class', type: 'band', categories: ['First', 'Crew'] }, { name: 'Outcome', type: 'band', categories: ['Saved', 'Lost'] }] },
  series: [{ type: 'parallelSets', name: 'People', data: [{ values: ['First', 'Saved'], count: 1250 }, { values: ['Crew', 'Lost'] }] }],
} as ChartSpec;

// A row of parallel coordinates on a year dimension written without a thousands separator.
const YEARS = {
  width: 300,
  height: 200,
  axes: { dimensions: [{ name: 'Year', type: 'linear', format: { thousandsSeparator: '' } }, { name: 'Bill (mm)', type: 'linear' }] },
  series: [{ type: 'parallelCoordinates', name: 'Gentoo', data: [{ values: [2007, 46.5] }] }],
} as ChartSpec;

describe('data rows of parallel charts', () => {
  // A row named as its tooltip names it, its name or its place, then each dimension's value; a missing
  // one reads "No data", as in every table.
  it('give a row of parallel coordinates its name and each dimension\'s value', () => {
    expect(dataRows(LINES)).toEqual([['Gentoo', 'Bird 1', 'Island Biscoe, Mass (g) 5,000'], ['Gentoo', 'Row 2', 'Island Dream, Mass (g) No data']]);
  });

  // As on a chart with x and y axes, one dimension that drops the separator drops it from the whole table.
  it('write numbers without a thousands separator when any dimension drops it', () => {
    expect(dataRows(YEARS)).toEqual([['Gentoo', 'Row 1', 'Year 2007, Bill (mm) 46.5']]);
  });

  it('give a row of parallel sets its categories and its count', () => {
    expect(dataRows(SETS)).toEqual([['People', 'Class First, Outcome Saved', '1,250'], ['People', 'Class Crew, Outcome Lost', '1']]);
  });
});

describe('data rows of a bump chart', () => {
  // The rank is what the chart shows; the value is what it was ranked by.
  it('give each value the rank it has among the bump series, and a missing value no data', () => {
    expect(dataRows(BUMPS)).toEqual([
      ['A', '2010', '1,200 (rank 1)'], ['A', '2020', '300 (rank 2)'],
      ['B', '2010', '800 (rank 3)'], ['B', '2020', 'No data'],
      ['C', '2010', '900 (rank 2)'], ['C', '2020', '400 (rank 1)'],
    ]);
  });

  // Equal values rank in series order: the first series given takes rank 1.
  it('rank tied values in the order the series are given', () => {
    expect(dataRows(TIED)).toEqual([['A', '2010', '5 (rank 1)'], ['B', '2010', '5 (rank 2)']]);
  });
});

describe('data rows of the proportion charts', () => {
  it('list each category of a unit chart and each stage of a funnel', () => {
    expect(dataRows(chart([{ type: 'units', name: 'Seats', display: 'waffle', data: [{ name: 'Left', value: 37 }, { name: 'Right', value: 63 }] }])))
      .toEqual([['Seats', 'Left', '37'], ['Seats', 'Right', '63']]);
    expect(dataRows(chart([{ type: 'funnel', name: 'Sales', display: 'funnel', data: [{ name: 'Visits', value: 1000 }, { name: 'Sales', value: 120 }] }])))
      .toEqual([['Sales', 'Visits', '1,000'], ['Sales', 'Sales', '120']]);
  });

  // A word's group is written out, as its colour may not tell it.
  it('list each word of a word cloud with its group and value, a word of 0 included', () => {
    const data = [{ name: 'bus', value: 62, group: 'public' }, { name: 'tram', value: 1234.5 }, { name: 'van', value: 0 }];
    expect(dataRows(chart([{ type: 'wordCloud', name: 'Commute', data }]))).toEqual([['Commute', 'bus (public)', '62'], ['Commute', 'tram', '1,234.5'], ['Commute', 'van', '0']]);
  });

  it('list the parts a pie breaks out after its slices', () => {
    const pie = { type: 'pie', name: 'Sales', data: [{ name: 'Europe', value: 3 }, { name: 'Asia', value: 1 }], breakout: { slice: 'Europe', data: [{ name: 'France', value: 2 }, { name: 'Other', value: 1 }] } };

    expect(dataRows(chart([pie]))).toEqual([['Sales', 'Europe', '3'], ['Sales', 'Asia', '1'], ['Sales', 'France', '2'], ['Sales', 'Other', '1']]);
  });

  it('give a liquid fill its level as a percentage', () => {
    expect(dataRows(chart([{ type: 'liquid', name: 'Tank', value: 0.456 }]))).toEqual([['Tank', '', '45.6%']]);
  });

  it('give a Venn diagram a row per set and per overlap, naming its sets', () => {
    const venn = { type: 'venn', name: 'Readers', data: [{ sets: ['Post'], value: 1200 }, { sets: ['Star'], value: 800 }, { sets: ['Post', 'Star'], value: 300 }] };
    expect(dataRows(chart([venn]))).toEqual([['Readers', 'Post', '1,200'], ['Readers', 'Star', '800'], ['Readers', 'Post ∩ Star', '300']]);
  });

  it('give a hierarchy a row per leaf, named by its path below the root', () => {
    const tree = { name: 'All', children: [{ name: 'Fossil', children: [{ name: 'Coal', value: 1300 }] }, { name: 'Nuclear', value: 40 }] };
    expect(dataRows(chart([{ type: 'hierarchy', name: 'Energy', display: 'treemap', data: tree }]))).toEqual([['Energy', 'Fossil › Coal', '1,300'], ['Energy', 'Nuclear', '40']]);
  });

  it.each([
    ['three levels deep', THREE_LEVELS],
    ['under a branch with an empty name', EMPTY_BRANCH],
    ['in a word cloud', WORDS],
  ])("name each row by the path or word the chart's tooltip names it by, %s", (_, spec) => {
    expect(rowNames(spec)).toEqual(tooltipPaths(spec));
  });

  // The chart draws an edge bundling's edges before its leaves, and the table lists them after.
  it("name each row of an edge bundling as the chart's tooltips name its leaves and its one edge", () => {
    expect(rowNames(BUNDLE).sort()).toEqual(tooltipPaths(BUNDLE).sort());
  });

  it("give an edge bundling's edge its value", () => {
    expect(dataRows(BUNDLE)).toEqual([['Imports', 'core › math', '1'], ['Imports', 'text › fit', '2'], ['Imports', 'text › fit → core › math', '1,234']]);
  });

  it('give a leaf written with children: undefined its row, as the chart draws it', () => {
    const tree = { name: 'All', children: [{ name: 'Coal', value: 3, children: undefined }, { name: 'Wind', value: 2 }] };
    expect(dataRows(chart([{ type: 'hierarchy', name: 'Energy', display: 'treemap', data: tree }]))).toEqual([['Energy', 'Coal', '3'], ['Energy', 'Wind', '2']]);
  });

  it('give a leaf a value it inherits no row value, as the chart reads only its own', () => {
    const tree = { name: 'All', children: [{ name: 'Team', children: [inheriting({ name: 'Ada' }, { value: 9 })] }, { name: 'Lin', value: 2 }] };
    expect(dataRows(chart([{ type: 'hierarchy', name: 'Staff', display: 'tree', data: tree }]))).toEqual([['Staff', 'Team › Ada', 'No data'], ['Staff', 'Lin', '2']]);
  });

  it('give a leaf its row though it inherits children, as the chart reads only its own', () => {
    const tree = { name: 'All', children: [{ name: 'Team', children: [inheriting({ name: 'Ada', value: 2 }, { children: [{ name: 'ghost', value: 1 }] })] }] };
    expect(dataRows(chart([{ type: 'hierarchy', name: 'Staff', display: 'tree', data: tree }]))).toEqual([['Staff', 'Team › Ada', '2']]);
  });

  // An edge bundling's edges are named in tooltips only, so the table lists them after its leaves.
  it('give an edge bundling a row per leaf, then a row per edge named as its tooltip names it', () => {
    const tree = { name: 'App', children: [{ name: 'core', children: [{ name: 'math' }] }, { name: 'text', children: [{ name: 'fit', value: 2 }] }] };
    const edges = [{ source: ['text', 'fit'], target: ['core', 'math'] }];
    expect(dataRows(chart([{ type: 'hierarchy', name: 'Imports', display: 'edgeBundling', data: tree, edges }]))).toEqual([
      ['Imports', 'core › math', 'No data'], ['Imports', 'text › fit', '2'], ['Imports', 'text › fit → core › math', ''],
    ]);
  });

  it('give a leaf of a tree with no value a row of no data', () => {
    const staff = { name: 'All', children: [{ name: 'Team', children: [{ name: 'Ada' }] }, { name: 'Lin', value: 2 }] };
    expect(dataRows(chart([{ type: 'hierarchy', name: 'Staff', display: 'tree', data: staff }]))).toEqual([['Staff', 'Team › Ada', 'No data'], ['Staff', 'Lin', '2']]);
  });
});

describe('data rows of graphs', () => {
  it('give a graph a row per edge, named as its tooltip names it, an edge of 0 included', () => {
    const flows = [{ source: 'Pay', target: 'Rent', value: 1300 }, { source: 'Pay', target: 'Gifts', value: 0 }];
    expect(dataRows(chart([{ type: 'graph', name: 'Money', display: 'sankey', data: flows }]))).toEqual([['Money', 'Pay → Rent', '1,300'], ['Money', 'Pay → Gifts', '0']]);
  });

  it('leave the value of an arc diagram\'s edge empty where the edges give none', () => {
    expect(dataRows(chart([{ type: 'graph', name: 'Scenes', display: 'arc', data: [{ source: 'Ann', target: 'Bob' }] }]))).toEqual([['Scenes', 'Ann → Bob', '']]);
  });

  // The chart names such a node only in its tooltip, so the table is the one place it is written out.
  it('give a graph a row for each node no edge names, after the edges, with the value its tooltip shows', () => {
    const nodes = [{ name: 'Pay' }, { name: 'Rent' }, { name: 'Loan' }];
    expect(dataRows(chart([{ type: 'graph', name: 'Money', display: 'sankey', nodes, data: [{ source: 'Pay', target: 'Rent', value: 1300 }] }])))
      .toEqual([['Money', 'Pay → Rent', '1,300'], ['Money', 'Loan', '0']]);
    expect(dataRows(chart([{ type: 'graph', name: 'Scenes', display: 'arc', nodes: [{ name: 'Ann' }, { name: 'Bob' }, { name: 'Cy' }], data: [{ source: 'Ann', target: 'Bob' }] }])))
      .toEqual([['Scenes', 'Ann → Bob', ''], ['Scenes', 'Cy', '']]);
  });
});

// Rows that hold events, ranges, dates or categories rather than numbers write them as they are.
describe('data rows of events, ranges, cells and dates', () => {
  it('list each event of a timeline by its label, else its number, with its extent', () => {
    const plan = { type: 'timeline', name: 'Plan', data: [{ from: '2026-01-01', to: '2026-02-01', label: 'Build' }, { from: 3 }] };

    expect(dataRows(chart([plan]))).toEqual([['Plan', 'Build', '2026-01-01 – 2026-02-01'], ['Plan', '2', '3']]);
  });

  it('list each item of an x-range in its row, with its extent', () => {
    const tasks = { type: 'xRange', name: 'Tasks', data: [{ row: 'Design', from: 1, to: 2.5 }, { row: 'Launch', from: 4 }] };

    expect(dataRows(chart([tasks]))).toEqual([['Tasks', 'Design', '1 – 2.5'], ['Tasks', 'Launch', '4']]);
  });

  it('list each cell of a heatmap by its place, a stretch written as its ends', () => {
    const cells = { type: 'heatmap', name: 'Load', data: [['Mon', 'AM', 3], [[0, 10], 'PM', null]] };

    expect(dataRows(chart([cells]))).toEqual([['Load', 'Mon, AM', '3'], ['Load', '0 – 10, PM', 'No data']]);
  });

  // A gap has no x: naming it by its place in the data would put it at an x the row does not have.
  it('list each point of a horizon row by its x, as its band axis lists rows, and a gap by none', () => {
    const load = { width: 300, height: 200, axes: { x: { type: 'linear' }, y: { type: 'band', categories: ['CPU', 'Memory'] } },
      series: [{ type: 'horizon', name: 'Load', row: 'CPU', data: [[2000, 5], null, [2010, -2]] }] } as ChartSpec;

    expect(dataRows(load)).toEqual([['Load', '2,000', '5'], ['Load', '', 'No data'], ['Load', '2,010', '-2']]);
  });

  it.each([
    ['a grid row by row, its gaps included', { x: [1, 2], y: [10, 20], values: [[5, null], [7, 8]] },
      [['Depth', '1, 10', '5'], ['Depth', '2, 10', 'No data'], ['Depth', '1, 20', '7'], ['Depth', '2, 20', '8']]],
    ['samples as they are given', [[3, 4, 1.5], [1, 2, 6]], [['Depth', '3, 4', '1.5'], ['Depth', '1, 2', '6']]],
    ['places too close for two decimals', [[3.4479, 54.3854, 1.255], [3.4479, 54.3937, 6]], [['Depth', '3.4479, 54.3854', '1.26'], ['Depth', '3.4479, 54.3937', '6']]],
  ])('list the values of %s', (_, data, rows) => {
    expect([fieldRowsOf('contour', data), fieldRowsOf('raster', data), fieldRowsOf('surface', data)]).toEqual([rows, rows, rows]);
  });

  it.each([
    ['components', {}, [[1, 2, 0.5, -3]], [['Wind', '1, 2', '0.5 right, -3 up']]],
    ['components of an arrow straight up', {}, [[1, 2, 0, 5]], [['Wind', '1, 2', '0 right, 5 up']]],
    ['lengths and directions', { given: 'to' }, [[1, 2, 5, 37]], [['Wind', '1, 2', '5 towards 37°']]],
    ['barbs, with their unit', { display: 'barb', given: 'from', unit: 'knots' }, [['2026-12-16', 2, 15, 250]], [['Wind', '2026-12-16, 2', '15 knots from 250°']]],
    ['barbs of no unit, in m/s', { display: 'barb', given: 'from' }, [[1, 2, 15, 250]], [['Wind', '1, 2', '15 m/s from 250°']]],
    ['spikes that point down as values below 0', { display: 'spike', format: { prefix: '£' } }, [[1, 2, 0, -5]], [['Wind', '1, 2', '-£5']]],
    ['lengths of a format without a thousands separator', { given: 'to', format: { thousandsSeparator: '' } }, [[1, 2, 1234.5678, 0]], [['Wind', '1, 2', '1234.57 towards 0°']]],
    ['the values of spikes, with their own suffix', { display: 'spike', format: { suffix: ' m' } }, [[3.4479, 2, 0, 894]], [['Wind', '3.4479, 2', '894 m']]],
  ])('list vectors given as %s', (_, options, data, rows) => {
    expect(dataRows(chart([{ type: 'vector', name: 'Wind', data, ...options }]))).toEqual(rows);
  });

  it('list the corners of each polygon and of its holes, one without a name by its number, and a last one that repeats the first once', () => {
    const triangle = [[0, 0], [4, 0], [0, 4]];
    const data = [{ name: 'Lawn', points: [...triangle, [0, 0]], holes: [[[1, 1], [2, 1], [1, 2]]] }, { points: triangle }];

    expect(dataRows(chart([{ type: 'polygon', name: 'Garden', data }]))).toEqual([
      ['Garden', 'Lawn, corner 1', '0, 0'], ['Garden', 'Lawn, corner 2', '4, 0'], ['Garden', 'Lawn, corner 3', '0, 4'],
      ['Garden', 'Lawn, hole 1, corner 1', '1, 1'], ['Garden', 'Lawn, hole 1, corner 2', '2, 1'], ['Garden', 'Lawn, hole 1, corner 3', '1, 2'],
      ['Garden', 'Polygon 2, corner 1', '0, 0'], ['Garden', 'Polygon 2, corner 2', '4, 0'], ['Garden', 'Polygon 2, corner 3', '0, 4'],
    ]);
  });

  it('list each cell of a polar heatmap by its angle and radius', () => {
    const visits = { width: 300, height: 200, axes: { angle: { type: 'band', categories: ['Mon', 'Tue'] }, radius: { type: 'band', categories: ['9am', '10am'] } },
      series: [{ type: 'polarHeatmap', name: 'Visits', data: [['Tue', '9am', 5], ['Mon', '10am', null]] }] } as ChartSpec;

    expect(dataRows(visits)).toEqual([['Visits', 'Tue, 9am', '5'], ['Visits', 'Mon, 10am', 'No data']]);
  });

  it('write the date of a calendar day as given', () => {
    const steps = { type: 'calendar', name: 'Steps', data: [['2026-01-05', 4200]] };

    expect(dataRows(chart([steps]))).toEqual([['Steps', '1', '2026-01-05 · 4,200']]);
  });
});

describe('data table markup', () => {
  it('gives a chart’s data a hidden caption and a header for each column', () => {
    expect(dataTable('Sales', sales)).toContain(
      '<caption class="visually-hidden">Sales data</caption><thead><tr><th scope="col">Series</th><th scope="col">Point</th><th scope="col">Value</th></tr></thead>',
    );
  });

  it('escapes the caption, every header and every cell', () => {
    expect(tableHtml('A "caption" <b>', ['<i>col</i>'], [["Tom's <row>", 'a & b']])).toBe(
      '<table><caption>A &quot;caption&quot; &lt;b&gt;</caption><thead><tr><th scope="col">&lt;i&gt;col&lt;/i&gt;</th></tr></thead><tbody><tr><th scope="row">Tom&#39;s &lt;row&gt;</th><td>a &amp; b</td></tr></tbody></table>',
    );
  });
});
