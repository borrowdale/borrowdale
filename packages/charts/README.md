# @borrowdale/charts

Hand-drawn charts for SVG and canvas. A chart is plain data, so it can come straight from JSON;
`layoutChart` measures every label, picks scales and ticks and draws every stroke with no DOM, and
the result is the same on the server and in the browser, down to the byte.
[`layoutPanels`](#several-charts-in-one-figure) draws several charts as one figure, with their plots lined up.

```sh
npm install @borrowdale/charts @borrowdale/text
```

```js
import { layoutChart, toSvgChart } from '@borrowdale/charts';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

const chart = layoutChart({
  width: 640,
  height: 400,
  title: 'Revenue by month',
  axes: {
    x: { type: 'band', categories: ['Jan', 'Feb', 'Mar'] },
    y: { type: 'linear', title: 'Revenue', format: { prefix: '€' } },
    y2: { type: 'linear', title: 'Target' },
  },
  series: [
    { type: 'bar', name: 'Pencils', data: [12, 15, 9] },
    { type: 'bar', name: 'Paper', data: [7, 8, 11] },
    { type: 'line', name: 'Target', axis: 'y2', curve: 'monotone', dash: [6, 4], data: [25, 25, 30] },
  ],
});

const svg = toSvgChart(chart, { fontFiles: excalifontFiles });
```

## Charts

Each series has a `type`, a `name` of at most 100 characters that is unique in the chart, and
optionally its own `color` (a hex code, a colour name, `rgb()`, `rgba()`, `hsl()` or `hsla()`, but
not `inherit`, `initial`, `unset` or `revert`) and
`style` (any `@borrowdale/core` style option but `seed`, within the limits under Chart options).
The series' types decide what the chart is, and which axes it takes; series of different rows
cannot share a chart, except where a row says so. Releases add series types, `display` values,
regression methods, colour scales and colour schemes, so code that switches over them needs a
default branch:

| Series types | Axes |
|---|---|
| `bar`, `line`, `area`, `rangeArea`, `interval`, `xRange`, in any mix | `x` and `y`, one of them `band` |
| `scatter`, `bubble`, `voronoi`, `contour`, `raster`, `vector`, `polygon`, `xyLine`, `xyArea`, in any mix | `x` and `y`, both continuous: `linear`, `time`, `log` or `sqrt` |
| `histogram`, `distribution`, `relationship`, `market`, in any mix, and with the series of the row above | `x` and `y`, both `linear` |
| `bump`, any number, and `bar`, `line`, `area`, `rangeArea` and `interval` series on `y2` | `x` (`band`) and `y` (`rank`) |
| `radar`, `rose`, `polarLine`, `polarArea`, in any mix | `angle` (`band`), and optionally `radius` (`linear`) |
| `radialBar` | `angle` (`linear`) and `radius` (`band`) |
| `polarScatter` | `angle` and `radius`, both `linear` |
| `pie`, up to 10 as nested rings | none |
| `gauge`, any number sharing the dial | optionally `angle` (`linear`) |
| `timeline`, any number sharing the track | optionally `time` (`time` or `linear`), with its `path` |
| `heatmap`, any number, alone or with the series of the first three rows | `x` and `y` of any kinds, both `band` included |
| `horizon`, one per row | `x` continuous: `linear` or `time`; `y` `band` |
| `polarHeatmap` | `angle` and `radius`, both `band` |
| `calendar`, one | none |
| `units`, one | none |
| `funnel`, one, or two funnels back to back | none |
| `liquid`, one | none |
| `venn`, one | none |
| `hierarchy`, one | none |
| `graph`, one | none |
| `wordCloud`, one | none |
| `parallelCoordinates`, any number | `dimensions`: 2 to 12, each `linear`, `log` or `band` |
| `parallelSets`, one | `dimensions`: 2 to 12, all `band` |
| `surface`, one | `x` and `y`: `linear`, `time`, `log` or `sqrt`; optionally `z`: `linear`, `log` or `sqrt` |

| `type` | `data` | Options |
|---|---|---|
| `histogram` | numeric samples | `edges`, `frequency`, `cumulative`, `stack`, `orientation`. See Histograms below. |
| `bar` | a value or `null` per category | `stack`: bars with the same stack name stack (positive values up, negative down); others stand side by side. `shape`, `symbol`; see [widths and colours](#widths-crossings-and-colours). `axis: 'y2'` |
| `line` | a value or `null` (a gap) per category | `curve`, `dash` (dash and gap lengths, for the line and its legend swatch: `style.strokeLineDash` for short), `axis: 'y2'` |
| `area` | a value or `null` per category | `stack`, `curve`, `axis: 'y2'`. Stacked values, and values on a `baseline` other than `zero`, must not be negative. Areas of one stack share a `curve`. On a value axis whose `baseline` is not `zero`, a stream graph; see [stream graphs](#stream-graphs) |
| `bump` | a value or `null` per category | ranked in each category against the other bump series, and drawn at its rank: `display` (`line`, the default, or `area`), `curve` (`bump`, the default, or `linear`), `symbol`, `dash`; see [bump charts](#bump-charts) |
| `rangeArea` | a `[low, high]` pair or `null` per category, high not below low | `curve`, `axis: 'y2'` |
| `interval` | a `[from, to]` pair or `null` per category | `display`, `slotWidth`, `overlay`, endpoint symbols, `shape`, `dataLabels`, `axis: 'y2'`; see [additional marks](#additional-cartesian-marks) |
| `xRange` | `{ row, from, to?, label?, progress? }` items, any number per category | a Gantt or x-range chart; see [time](#time-log-and-square-root-axes) |
| `xyLine` | `[x, y]` pairs, each read by its axis (a time on a time axis), or `null` between runs | `symbol`, `dash`, `dataLabels`, `segments`, `widths`, `gradient`; see [widths and colours](#widths-crossings-and-colours) |
| `xyArea` | `[x, low, high]` intervals or `null` between runs, x increasing within each run | `difference` permits crossing boundaries; see [widths and colours](#widths-crossings-and-colours) |
| `scatter` | `[x, y]` points | `symbol`, `symbolSize`, `dataLabels`; see [symbols and labels](#symbols-and-labels) |
| `bubble` | `[x, y, size]` points: the size sets the area, and is not negative | |
| `voronoi` | `[x, y]` points, at most 1,000, no two drawn at the same spot | `display`: `cells` (default), `mesh`, `delaunay` or `hull`; `symbol`; see [Voronoi diagrams](#voronoi-diagrams) |
| `contour` | a grid `{ x, y, values }`, or at most 2,000 `[x, y, value]` samples | `display`: `filled` (default) or `lines`; `levels`, `format`, `interpolate`, `columns`, `dataLabels`; see [contours and rasters](#contours-and-rasters) |
| `raster` | as a `contour`'s | `interpolate`, `columns`; see [contours and rasters](#contours-and-rasters) |
| `vector` | `[x, y, u, v]`, or `[x, y, length, degrees]` with `given` | `display`: `arrow` (default), `spike` or `barb`; `given`, `anchor`, `maxLength`, `unit`, `hemisphere`, `format`; see [vectors](#vectors) |
| `polygon` | `{ name?, points, holes? }` shapes | see [polygons](#polygons) |
| `pie` | `{ name, value, color?, offset?, radius? }` slices | `innerRadius` (0 to 0.95: 0.5 is a donut) and `outerRadius` (0.05 to 1), `startAngle` and `endAngle`, `padAngle` (0 to 10 degrees between slices), `cornerRadius` (0 to 1,000 units), `breakout` (a pie of pie). Values must not be negative, and one must be above 0 |
| `radar` | a value per spoke, none negative; or a `[low, high]` pair per spoke, for a range radar | |
| `rose` | a value or `null` per category of the angle axis, none negative | `stack`: wedges with the same stack name stack outwards (a wind rose); others share each category's wedge side by side |
| `radialBar` | a value or `null` per ring of the radius axis | `stack`: bars with the same stack name stack clockwise; others share each ring side by side |
| `polarLine` | a value or `null` (a gap) per category of the angle axis | `dash`. Values below 0 need the radius axis' `min` |
| `polarArea` | a value or `null` per category of the angle axis | `stack`. Stacked values must not be negative |
| `polarScatter` | `[angle, radius]` points | `symbol`, `symbolSize`, `dataLabels`; see [symbols and labels](#symbols-and-labels) |
| `gauge` | `value`, a number on the dial | `display`: `needle` (default) or `bar`; `needleLength`: a needle's length as a share of the radius, 0.1 to 1 (default 0.8) |
| `timeline` | `{ from, to?, label? }` moments and periods | `dataLabels`; see [timelines](#timelines) |
| `units` | `{ name, value, color?, symbol? }` categories | `display`: `waffle`, `parliament`, `rows` or `ring`; see [unit charts](#unit-charts) |
| `funnel` | `{ name, value, color? }` stages, in order | `display`: `funnel`, `pyramid`, `funnelArea` or `pictorialStacked`; see [funnels](#funnels) |
| `liquid` | `value`, a level from 0 to 1 | `shape`: `circle` (default) or `rectangle`; `waves`; see [liquid fills](#liquid-fills) |
| `venn` | `{ sets, value, color? }`: each set, and each overlap of sets | `dataLabels`; see [Venn diagrams](#venn-diagrams) |
| `hierarchy` | `{ name, value?, color?, children?, length? }`, the root of a tree | `display`: `treemap`, `sunburst`, `icicle`, `pack`, `voronoi`, `tree`, `radialTree`, `indentedTree`, `wordTree` or `edgeBundling`; `edges`; `dataLabels`; see [hierarchies](#hierarchies) |
| `graph` | `{ source, target, value? }` edges between named nodes | `display`: `sankey`, `chord`, `arc`, `network` or `tangledTree`; `nodes`; `dataLabels`; see [graphs](#graphs) |
| `wordCloud` | `{ name, value, color?, group? }` words | `fontSizes`, `angles`, `shape`; see [word clouds](#word-clouds) |
| `parallelCoordinates` | `{ name?, values }` rows: a number, a category's name or `null` per dimension | see [parallel coordinates](#parallel-coordinates) |
| `parallelSets` | `{ values, count? }` rows: a category per dimension, and how many the row stands for | see [parallel sets](#parallel-sets) |
| `surface` | a grid `{ x, y, values }` of at most 100 by 100, or 3 to 2,000 `[x, y, value]` samples | `floor`, `meshLines`, with the chart's `view`; see [surfaces](#surfaces) |

A slice's `offset` (0 to 0.5 of the radius) pulls it out from the centre. Give every slice of a pie
a `radius`, or none: each slice then reaches out in proportion to it, the largest to the full
radius. Nested rings split the radius equally, outermost first, unless they set `innerRadius` and
`outerRadius`; they share `startAngle` and `endAngle`, and a slice name in two rings is one legend
entry, with one colour. A slice narrower than `padAngle`, or that reaches no further than the hole,
is not drawn, and keeps its legend entry. With per-slice radii, at least one slice needs both a value
and a radius above 0.

`innerRadius` and `outerRadius` are shares of the outermost ring's radius, and the outermost ring
fills the chart: a lone pie's `outerRadius` changes nothing. `startAngle` (default 0) and `endAngle`
(default 360) are degrees clockwise from the top, the end greater than the start and at most 360
past it; −90 and 90 make a half donut. A slice's `offset` is a share of the outermost ring's radius,
and the pie shrinks to leave room for the largest offset on every side, whichever way the slices are
pulled; a slice that is the whole of its pie is not pulled out.
With several pies, each slice's tooltip starts with its ring's name.

`breakout: { slice, data }` breaks one slice out into a second pie of its parts, half as wide, to
its right: a pie of pie. The parts must add up to the slice's value and be named apart from the
slices; each is a legend entry, and its tooltip gives its share of the slice. The pie turns so that
the slice faces the second pie, joined to its top and foot by two lines, so it takes no `startAngle`
or `endAngle`, and it must be the chart's only ring. The slice must be drawn for the lines to join
it: one whose value or radius is 0, that `padAngle` takes up, or that is too small a share or too
short to show is an error. A slice that is the whole pie is joined at its top and foot.

The polar types share the rules of their cartesian twins: a `rose` is a `bar` wrapped around a band
angle axis, a `radialBar` a bar bent along a ring, and `polarLine`, `polarArea` and `polarScatter`
a `line`, `area` and `scatter`. They take no `curve` and no `axis`. On a whole turn a polar line or
area through every category closes, as a radar does; with gaps, the run that ends the data goes on
into the run that starts it.

A pyramid pie is a pie with a rotated `startAngle`. A radial histogram is a `rose` over categories
binned beforehand. A polar clock is a `radialBar` of shares, and a clock a `gauge` dial of a whole
turn with two needles of different lengths.

`curve` is `linear` (the default), `monotone` (smooth, and never beyond the data between points),
`step`, `step-before` or `step-after` (the value changes halfway, at the point, or at the next
point), or `bump` (leaving each point level and reaching the next level, turning halfway between
them, as d3-shape's `curveBumpX` draws; with `y` as the band axis it leaves and reaches each point
upright, as `curveBumpY` draws). In a stack of `monotone` areas with missing values, each
layer is smoothed only between the categories where a layer's run begins or ends, or where its gap
begins or ends with layers drawn both below and above it, so the layers still meet exactly; a layer
can show a corner there.

With `y` as the band axis, bars and lines run horizontally. A sparkline is a small chart with
`hidden: true` on both axes.

## Stream graphs and bump charts

### Stream graphs

`baseline` on a linear value axis sets what its areas stand on: `zero` (the default), `silhouette`
(each category's areas centred on 0) or `wiggle` (a stream graph: the baseline moves to keep the
layers' slopes as level as it can). The offsets are ported from d3-shape's `stackOffsetSilhouette`
and `stackOffsetWiggle`, and lay the areas one on another in series order, the first at the bottom,
or at the left with `y` as the band axis. A layer's lower edge is outlined, as a range area's is,
where it stands on the baseline: where no layer before it has a value. A baseline applies to every
area on the axis, each `stack` a stream of its own and an area with no `stack` a stream alone, so
only `area` series may be drawn on it, the chart needs a band axis, and values must not be negative;
`null` counts as 0 and leaves a gap. A `percent` axis already stands every stack on 0, so it takes
no baseline other than `zero`; `log`, `sqrt` and `time` axes take none.

```js
const spec = {
  width: 640,
  height: 400,
  axes: { x: { type: 'band', categories: ['2022', '2023', '2024'] }, y: { type: 'linear', baseline: 'wiggle' } },
  series: [
    { type: 'area', name: 'Wind', stack: 'power', data: [12, 15, 19] },
    { type: 'area', name: 'Solar', stack: 'power', data: [6, 9, 14] },
    { type: 'area', name: 'Hydro', stack: 'power', data: [10, 9, 10] },
  ],
};
```

The axis shows the values where they are drawn: a silhouette's ticks are symmetric about 0, and a
wiggle's place no layer at its value, so read a stream by the thickness of its layers.

### Bump charts

A `bump` series ranks: in each category of the band `x` axis, the bump series with a value there are
ranked, the largest value first and equal values in series order, and each is drawn at its rank on a
`y` axis of `type: 'rank'`. A `null` has no rank and breaks the line; a lone rank on a line is a
dot, and on a band the line across its thickness. With `display: 'area'` each series is a band
centred on its rank, as thick as its value against the largest value of any bump series in the
chart, a line's included, which reaches 0.4 of a rank either side, so bands never meet; those values
must not be negative. `symbol` marks each rank, and `dash` dashes a line as a line series' does;
bands take no dash. A bump series takes no `stack`, `axis` or `dataLabels`. Lines carry no hatching,
so they tell apart the palette's seven colours only: an eighth line repeats the first's colour, so
give the lines past the seventh their own `color`, or a `symbol` that tells them apart. Bands are
hatched as areas are.

```js
const spec = {
  width: 640,
  height: 400,
  axes: { x: { type: 'band', categories: ['Week 1', 'Week 2', 'Week 3'] }, y: { type: 'rank', title: 'Position' } },
  series: [
    { type: 'bump', name: 'Ash', data: [3, 6, 9] },
    { type: 'bump', name: 'Birch', data: [1, 4, 9] },
    { type: 'bump', name: 'Cedar', data: [3, 4, 4] },
  ],
};
```

Two series tie in each week, and the one listed first takes the higher rank: Ash over Cedar in
week 1, Birch over Cedar in week 2, and Ash over Birch in week 3.

A rank axis runs from rank 1 at the top down to the most ranks in any category, or to an annotation
placed past them, with a tick at each rank and half a rank of room past each end. It takes `title`,
`grid`, `hidden` and `labelAngle`, and no ends, `step`, `ticks` or `format`. Only `y` can be one,
with a band `x` axis, and only bump series are drawn on it: the other series of the chart go on
`y2`. An annotation on it is placed by rank, from 0.5 to 100.5. `bumpRanks(series)` gives the ranks
as the chart gives them, a rank or `null` per category for each series, in the order given. It reads
their values as a chart does, and throws an `InvalidChartError` naming the place for more than 100
series, a series of more than 1,000 values, series of different lengths, or a value that is not a
number within ±10¹⁵ or `null`; it does not read `display`, so it ranks a band's negative value,
which a chart refuses.

## Parallel coordinates and parallel sets

Parallel coordinates and parallel sets, the parallel charts, take `axes: { dimensions }`: 2 to 12
dimensions, drawn as vertical axes evenly spaced from left to right in their order, each titled with
its `name` above it. A name is unique and at most 100 characters; one wider than the room between axes
is cut short, and one where not even "…" fits is an error at its place. A dimension is `linear`, with
`min`, `max`, `step`, `ticks` and `format` as a linear axis takes them; `log`, with `min`, `max`,
`ticks` and `format`; or `band`, with `categories`, from the top of the axis down. It takes no `title`,
`grid`, `labelAngle`, `percent` or `baseline`. Without `min` and `max`, a linear dimension reaches the
values of every series on it, rounded out to ticks, and reaches 0 only where they do, or where they are
all one value, which is shown against 0; a dimension with no values runs from 0 to 1, or from 1 to 10
on a log one. Each axis is labelled on its left, and half a line is kept past both ends of every axis,
as a label can be centred at either end. The first axis has room of its own; the others' labels, where
lines and ribbons run, are cut short to the room before their axis and drawn on a white plate, which
hides what runs beneath it, tooltips included: every chart's ink is dark grey, for a light page. An
empty label, as a listed tick's `label: ''`, draws nothing, and has no plate. A label that does not fit
even cut short is an error at its place, as on other axes, so a chart needs room for every axis'
labels: on band dimensions whose categories are "Alpha" and "Bravo", 400 units high and with no legend,
at least 95 units of width for 2 dimensions and 352 for 12, and parallel sets, whose bars take room of
their own, at least 103 and 430 units. Give such a chart fewer dimensions, shorter categories or more
width. A dimension cannot be turned upside down.

### Parallel coordinates

A `parallelCoordinates` series is a group of rows, such as one species, each `{ name?, values }` with
one value per dimension in their order: a number on a linear or log dimension, a category's name on a
band one, or `null` for none. Each row is a line across the axes, 1 unit wide, in its series' colour; a
`null` breaks it, and a value alone between breaks is a dot. Any number of series share a chart. Lines
are opaque, and draw series by series and each series' rows in order, so later rows lie over earlier
ones. A row's tooltip names its series, then its `name`, or `Row` and its place in the series' data
from 1, then every dimension's value, "no value" for a `null`; rows may share a name. The legend shows
each series by a line. Lines carry no hatching, so they tell apart the palette's seven colours only:
give each series past the seventh its own `color`, or dash its rows with its `style.strokeLineDash`,
which dashes its legend line too.

```js
const spec = {
  width: 640,
  height: 400,
  axes: {
    dimensions: [
      { name: 'Island', type: 'band', categories: ['Biscoe', 'Dream', 'Torgersen'] },
      { name: 'Bill length (mm)', type: 'linear' },
      { name: 'Flipper length (mm)', type: 'linear' },
      { name: 'Body mass (g)', type: 'linear' },
    ],
  },
  series: [
    { type: 'parallelCoordinates', name: 'Adélie', data: [
      { values: ['Torgersen', 39.1, 181, 3750] },
      { values: ['Dream', 39.5, 178, 3250] },
    ] },
    { type: 'parallelCoordinates', name: 'Gentoo', data: [
      { values: ['Biscoe', 46.1, 211, 4500] },
      { values: ['Biscoe', null, null, null] },
    ] },
  ],
};
```

The second Gentoo was not measured, so it is a dot on the island axis alone.

### Parallel sets

A `parallelSets` series is the only series of its chart, on band dimensions only. Its rows,
`{ values, count? }`, give a category per dimension and how many the row stands for: `count` is 0 to
10¹⁵, fractions allowed, and 1 by default, so rows may be single observations or a table of counts.
The counts must add up to more than 0, at least 1e-300, and to at most 10¹⁵. In each dimension a
category's rows make a bar as tall as their count, in the dimension's category order; a category whose
rows add up to 0 has no bar. The room between a dimension's bars is a sankey's, 8 units, less where it
would take more than half the axis; one height per count holds for every dimension, so the dimension
with the most bars fills the axis, and the others' room to spare is spread evenly before, between and
after their bars.

Between each pair of adjacent dimensions, the rows that share a category of the first dimension and one
of each of the pair make one ribbon, as wide as their count, drawn as a sankey's band. The ribbons
leaving a bar stack from its top in the next dimension's category order, and those reaching a bar in
the previous dimension's, each then in the first dimension's order. Ribbons are hatched in the colour
of their category of the first dimension, whose bars are hatched in the same colours, so they key the
ribbons; the other bars are filled pale and outlined. A ribbon too thin to hatch is outlined in its
colour, so it shows at least a stroke's width, about 1 unit, and its colour alone tells it apart. A
ribbon of count 0 is its tooltip alone. The legend lists the first dimension's categories whose rows
add up to more than 0, at most 28, the palette's colour and hatching pairs; the series takes no
`color`. Tooltips give each bar's and each ribbon's count, with up to 20 decimals, as every tooltip
writes a value.

```js
const spec = {
  width: 640,
  height: 400,
  axes: {
    dimensions: [
      { name: 'Class', type: 'band', categories: ['First', 'Second', 'Third', 'Crew'] },
      { name: 'Outcome', type: 'band', categories: ['Saved', 'Lost'] },
    ],
  },
  series: [
    { type: 'parallelSets', name: 'People on board', data: [
      { values: ['First', 'Saved'], count: 203 },
      { values: ['First', 'Lost'], count: 122 },
      { values: ['Second', 'Saved'], count: 118 },
      { values: ['Second', 'Lost'], count: 167 },
      { values: ['Third', 'Saved'], count: 178 },
      { values: ['Third', 'Lost'], count: 528 },
      { values: ['Crew', 'Saved'], count: 212 },
      { values: ['Crew', 'Lost'], count: 673 },
    ] },
  ],
};
```

These are the Titanic's 2,201 people by class and whether they were saved, as the British inquiry
counted them in 1912.

## Histograms

On linear x and y axes, supply raw samples and 2 to 1,001 strictly increasing bin edges.

```js
{ type: 'histogram', name: 'Trip duration', edges: [0, 10, 20, 30], data: [5, 7, 10, 12, 18, 30] }
```

This gives three adjacent bars with heights 2, 3 and 1. Each bin includes its left edge, and
the final bin also includes its right edge. Samples outside the edges raise an error. The x axis
shows each bin at its numeric width. Heights show counts by default, even for unequal widths.
Each bin's tooltip states its edges in the format of their axis, so an edge must be one that format
writes exactly: with a fixed `format.decimals`, a value those decimals write without rounding, and
otherwise one with at most 20 decimals.

Use `frequency: 'relative'` to divide each count by the series' sample count, or
`cumulative: true` to sum through each successive bin. Together they show the fraction of
samples accumulated through each bin. Empty input gives zero in every bin. Series with the same
`stack` name stack in declaration order and must share edges, frequency and cumulative settings.

`orientation: 'horizontal'` puts the bins along y, with bars from 0 to the right, so the y axis shows the
bins and the x axis their heights. The default is `vertical`. Every histogram of a chart runs the same way,
as an axis could not show the bins of one and the heights of another; a chart that mixes them is an error.

## Statistical and financial charts

Use two linear axes and a named series with a `type`, a `display` and 1 to 1,000 observations.
The axes, annotations, legend, SVG, DOM and canvas renderers work as for other Cartesian series.
For example, this plot shows quartiles, whiskers and all six observations.

```js
const spec = {
  width: 480, height: 300,
  axes: { x: { type: 'linear', ticks: [{ value: 0, label: 'East' }] },
          y: { type: 'linear', title: 'Minutes' } },
  series: [{ type: 'distribution', display: 'box', name: 'East',
             data: [12, 14, 15, 16, 19, 29], points: true }]
};
```

### Distribution of a numeric sample

| `display` | Input and interpretation |
|---|---|
| `ecdf`, `normalQQ` | Exact empirical steps at distinct observations, or sorted observations against the standard normal quantiles at their mid-ranks. |
| `box` | Linearly interpolated quartiles and median. Tukey whiskers reach the outermost samples within 1.5 IQR of the box, and never end inside it. Use `whiskers: 'min-max'` for the full range, or `points: true` to show every sample. Without `points`, samples beyond the whiskers are drawn as dots. |
| `violin`, `raincloud` | Gaussian kernel density envelope. A raincloud adds a narrow box and jittered samples. A violin accepts `points`. A raincloud accepts `whiskers`, as a box does. |
| `density`, `ridge`, `normal` | Gaussian KDE, a ridge normalised to unit peak at its group position, or a normal curve fitted with the sample mean and sample standard deviation. KDE accepts a positive `bandwidth`. Density series with a shared `stack` name accumulate in order. |
| `swarm` | Places observation markers side by side where they would overlap. Markers are 7 units across; `sizes` gives one diameter per observation, 1 to 40 units, and `symbol` a geometric marker, a circle by default. Its group axis keeps half a unit each side of the position for the markers, and a `min` or `max` fixed on that axis must leave that room in. A swarm too crowded for it spreads further, up to the edge of the plot, over any neighbour, and one that does not fit there is an error. Use `mirrored: false` for a one-sided swarm, which grows as a one-sided dot plot stacks, with the room on that side. |
| `dotPlot`, `isotype` | Stack dots or symbols by value. Each group starts at the smallest remaining observation and spans `binWidth` (default 1). Stacks alternate about their position; `mirrored: false` stacks them to one side: rightward, or upward when horizontal. An isotype accepts a marker `symbol`, defaulting to a star. Dots in a stack sit one unit of the group axis apart, at the value that starts their group, so leave more room between positions than the widest stack. |
| `stemLeaf` | Nonnegative integer samples. Each row gives the tens stem and ordered units digits, up to 450 leaves per stem. Every stem from the lowest to the highest has a row, empty ones included, up to 100 stems. The rows are a table of text: each starts at the plot's left edge, the first half a line below its top and each next one a line below, whatever the axes span, so the display is usually drawn with both axes hidden. A blank line below the last row, a key reads a value back, such as `1 | 2 = 12`: the smallest of 10 or more, else the smallest. It has no words, so it reads the same in any language. A line wider than the plot, or more lines than its height holds, is an error. For the axes' ranges each line counts as x = 0, and as y = 0 for the first and one less for each next, the blank line and the key included, so a fixed range must include those values. |

Use a different numeric `position` (default 0) for each grouped box, violin, raincloud, ridge, swarm,
dot plot or isotype.
Label the positions with explicit ticks. Use `horizontal: true` on boxes, violins, rainclouds,
swarms, dot plots and isotypes to exchange the axes. KDE draws 65 points across the samples and three
bandwidths past each end. A narrow bandwidth adds points at most a quarter bandwidth apart near
every sample, so no peak is missed. A curve needs at most 2,000 points: a bandwidth too
narrow for that is an error. Its default bandwidth is 1.06 times the sample standard deviation times
the sample count to the power −0.2. A constant sample uses the larger of one unit or
one percent of its absolute value. A fitted normal needs positive sample variance.

### Relationships between observations

A `relationship` series takes numeric pairs.

| `display` | Input and interpretation |
|---|---|
| `histogram2d`, `hexbin` | Count observations in rectangles or flat-top hexagons. Cells with more observations have denser hachure, in the series colour. The density shows the count, so it is drawn over a `fillStyle` or `hachureGap` in the chart's or the series' `style`. `binWidth` (default 1) and `binHeight` (default `binWidth`) give each cell's extent in data units: a rectangle's width and height, or a hexagon's width from vertex to vertex and height from flat side to flat side. A regular hexagon is about 0.866 times as high as it is wide. |
| `density2d` | Lines where the density of the observations reaches each of `shares` of its peak: 1 to 20 increasing shares from 0.02 to 0.98, by default 0.1 to 0.9 by tenths. The density is an exact Gaussian kernel estimate with a positive `bandwidth: [x, y]` in data units, each defaulting to the bandwidth a kernel density would take on that axis (see above). The peak is the highest value on the lattice the density is traced through, at most 2.7% under the true one. A line's tooltip names its share: `20% of the peak density`. The axes make room for the lines, which reach at most four bandwidths past the observations. A bandwidth under about a seventieth of the observations' range is an error. |
| `stanford` | Nonnegative position error and protection level. Cells are hatched by count, as for `histogram2d`. The diagonal and the required positive `alertLimit` delimit integrity regions. The boundaries are dashed reference lines in the axis colour. |
| `regression` | Select `method` from `linear` (the default), `polynomial` (`degree` 1–5, default 2), `exponential`, `logarithmic` and `loess` (`span` 0.05–1, default 0.5). Exponential fits regress log response and logarithmic fits regress on log input, so they need positive responses and positive inputs respectively. The curve runs from the lowest to the highest observed x. LOESS uses local linear fits with tricube weights. A curve that reaches the highest or lowest observation is kept at it, so axis limits at the data extent hold; one that passes beyond the observations, as a parabola can between them, is drawn as calculated and needs the axis to leave room for it. Add a scatter series to show the observations. |
| `qq` | Sort both columns independently and pair their ranks to compare two equal-sized samples. |
| `forest` | Each pair is an ordered confidence interval. Supply one point estimate per interval in `estimates`, each within its interval. Row i is drawn at y = i: label the rows with y-axis ticks. |

### Prices and indicators

A `market` series uses zero-based session indices on x, except for Renko bricks and point-and-figure columns. Candlestick, OHLC, HLC and Heikin-Ashi
take ordered `[open, high, low, close]` bars. Indicators and price-box charts can also read
closing prices directly. Volume takes one number a session.

| `display` | Calculation and options |
|---|---|
| `candlestick`, `heikinAshi`, `ohlc`, `hlc` | Candle bodies span open to close and wicks reach high and low. OHLC uses side ticks and HLC omits the opening tick. Heikin-Ashi derives each open from the previous transformed bar. Bars and candles take the series colour: rising candles are outlined and falling candles filled, or with `hollow: false` rising candles are hatched. `flags`, up to 100, label sessions by `index` and a `label` of at most 100 characters. A flag is centred on the high of its session's bar and, like a data label, kept inside the plot, cut short if it is wider. |
| `renko`, `pointFigure` | Close-based price boxes start at the first close. Supply positive `boxSize`. Renko reverses after two boxes. Point-and-figure starts a new column after `reversal` boxes, 1 to 100 (default 3). Up to 4,000 boxes per series. |
| `sma`, `ema`, `bollinger` | Use a trailing `period` of 1 to 1,000 sessions (default 20). EMA starts at the first full-window mean. Bollinger bands show two population standard deviations around the rolling mean. |
| `macd`, `rsi` | MACD uses 12- and 26-session EMAs with a dashed 9-session signal line and difference histogram. Wilder RSI uses `period` changes (default 14) and reports 50 when the smoothed gain and loss are both zero. |
| `volume` | A hatched bar from 0 for what was traded in each session, 0 or more. A session without trades is a line on 0, which the x axis covers where it crosses there. Volumes and prices share no scale, so draw them on charts of their own, which [one figure](#several-charts-in-one-figure) can line up over the same sessions. |
| `control` | An individuals control chart shows measurements, with their mean and limits as dashed lines in the axis colour. The limits lie three times the mean moving range divided by 1.128 above and below the mean. It needs at least two measurements. |

Every point a statistical series draws counts toward the chart-wide point budget, as its observations do.
A kernel density's grid also counts once before its densities are computed, as do the crossings of the
lattice that density contours are traced through, about three to a bandwidth each way and at most 240 by
240, and so do a histogram's samples and its edges, one more than its bins. Bin widths and box sizes must
produce distinct coordinates at the input magnitude. Computed geometry must stay within ±1e15, the
drawable range: a series whose bins, boxes or fits would reach past it is rejected.

A fixed `min` or `max` must leave room for everything a series draws, not only its observations: a
density reaches three bandwidths past the samples, a fitted normal three standard deviations past
the mean, a box, violin or raincloud up to half a unit either side of its position, and a ridge one
unit above it.

Indicators need enough observations for their first complete window: MACD needs 34 sessions, 26
for its first value and 8 more for the signal line. The earliest visible
x position is the corresponding input session.

## Axes

| Axis option | |
|---|---|
| `type: 'band'`, `categories` | one band per category, each name at most 100 characters and at most once |
| `type: 'linear'` | rounded out from the data to ticks of 1, 2 or 5 × 10ⁿ, about one per 50 units |
| `y2` | a second value axis on the right, `linear`, `log` or `sqrt`, for series with `axis: 'y2'`. Only when `x` is the band axis |
| `min`, `max` | fix an end of a linear axis; `max` must be above `min`, and data outside them is an error |
| `step` | a tick at every multiple of it, counted from zero, with free ends rounded out to one, but no further than ±1e15: a number above 0, at most 1e15, with at most 20 decimals, giving at most 1,000 ticks |
| `ticks` | ticks exactly at these values, increasing and within any fixed end: a number, written in the axis format, or `{ value, label }` with a label of at most 100 characters. Free ends reach the outermost tick or value. 1 to 1,000; not with `step` |
| `percent` | stacks on the axis show each value as its share of the stack's total. Only bar and area series may use it, on a chart with a band axis |
| `baseline` | `zero` (the default), `silhouette` or `wiggle`: what the areas on the axis stand on; see [stream graphs](#stream-graphs) |
| `grid` | gridlines at the ticks; on by default, except on `y2` |
| `title`, `hidden` | |
| `format` | `decimals` (0 to 20; by default tick labels get the fewest that tell the ticks apart, and tooltips every decimal a value has), `thousandsSeparator` (default `,`), `decimalSeparator` (default `.`), `prefix`, `suffix` (default `%` on a percent axis), each text at most 10 characters |

Where tick labels would overlap, an axis labels fewer of its ticks and keeps every tick and
gridline. Evenly spaced ticks are labelled on multiples of a nice number of steps counted from zero,
so a crowded axis with a step of 2 shows 0, 10, 20; listed ticks keep each label that clears the last
one kept, and on an axis with an end the last tick, leaving out the labels before it that would crowd
it; where even the first would, they label whichever of the two is nearer its own end.

Numbers are never formatted with the locale data of the JavaScript engine, which differs between
engines; set `thousandsSeparator` and `decimalSeparator` to write them for another language. Bars
and histograms always stand on zero, and areas do unless the axis has a `baseline` other than
`zero`; range areas, lines, points and the other statistical series do not have to.

Points and bubbles are centred on their values, as are the dots, markers and point-and-figure X
and O of statistical series, so a chart with them widens each end of `x` and `y` by half the size of
its largest mark, keeping the same ticks, and a mark at the end of the data stays on the plot at its
value. Stem-and-leaf rows widen each end by half a line, and vectors by only as far as they reach that
way. An end fixed with `min` or `max` is not widened: the plot keeps that room outside it instead, so a
mark on the fixed end may cross the axis line but stays on the chart.

A band axis' labels are centred on their bands. Where the first or last one shown would reach past
the edge of the chart, the plot is narrowed until it does not; a lone label wider than the chart
throws an error.

`labelAngle` (−90 to 90 degrees, clockwise) slants the tick labels of an `x`, `y` or `y2` axis; the
axis makes room for the slanted labels, and keeps more of them than it could flat. At −45 the x
labels read up to the right and end at their ticks. The axis reserves room past each of its ends for
the furthest any label reaches, so a chart too small for its slanted labels throws an error rather
than drawing them off the chart.

On a polar chart, `angle` goes clockwise from the top, and `radius` out from the centre, linear by
default:

| Polar axis option | |
|---|---|
| `angle`: `type: 'band'`, `categories` | spokes or wedges. On a whole turn the first is at `startAngle`; on part of one each takes an equal share, centred in it |
| `angle`: `type: 'linear'` | values from `startAngle` to `endAngle`; on a whole turn the end is labelled once, as the start |
| `angle`: `startAngle`, `endAngle` | default 0 and 360 degrees; the end greater than the start and at most 360 past it |
| `radius`: `type: 'linear'` | from 0 unless `min` is set |
| `radius`: `type: 'band'`, `categories` | rings, the first outermost, labelled beside the start of the angle axis |
| `radius`: `innerRadius` | a hole in the middle, 0 to 0.95 of the radius |
| `radius`: `shape` | `polygon` gridlines through the spokes (the default when every series is a radar; needs a band angle axis of at least 3 categories), or `circle` |
| `min`, `max`, `step`, `ticks`, `grid`, `hidden`, `format` | as on a cartesian axis |

Polar axes take no `title`, `percent` or `labelAngle`. The radius axis' labels run along the start of
the sweep, wherever it points, and the circle shrinks to keep them on the chart; a chart too small for
them throws an error naming `axes.radius`.

A gauge's dial is its `angle` axis: by default 0 to 100 over −120 to 120 degrees. It takes `min`,
`max`, `step`, `ticks`, `hidden`, `format`, `startAngle`, `endAngle`, and `bands`: up to 100 `{ from, to, color }`
stretches, in order and not overlapping. Without `min` and `max` it reaches from 0 to the values
and bands; it shows 0 unless `min` or `max` leaves it out. Ticks and labels are inside the rim; bars
take rings inside the track, or the track itself when there are no bands, and a dial holds as many
rings as fit outside its hub; a lone gauge writes its value under the centre. On a whole turn the
last tick would fall on the first, so it is left out: a clock dial is `min: 0, max: 12` over a whole
turn with `ticks` at 0 to 11, the one at 0 labelled 12; a compass is `min: 0, max: 360` with `ticks`
labelled N, E, S and W.

## Time, log and square-root axes

A cartesian `x` or `y` axis may be `time`, `log` or `sqrt` as well as `band` or `linear`, and `y2`
`log` or `sqrt`. Each takes `title`, `min`, `max`, `ticks`, `grid`, `hidden` and `labelAngle` as a
linear axis does. `log` and `sqrt` take the number `format` and `sqrt` also `step`; a time axis takes
its own `step` and `format`, below. `percent` is for linear axes only. A `y` axis may also be
`rank`, for bump series; see [bump charts](#bump-charts).

| `type` | Values | Ticks |
|---|---|---|
| `time` | ISO 8601 strings (`"2026-11-01"`, `"2026-11"`, `"2026-11-01T09:30Z"`, `"2026-11-01T09:30:15.250+01:00"`) or whole milliseconds since 1970-01-01T00:00Z, from year 0000 to 9999 | calendar boundaries in UTC, from milliseconds to millennia, about one per 50 units; `step: { unit, every }` picks them, `unit` one of `millisecond`, `second`, `minute`, `hour`, `day`, `week`, `month`, `year` and `every` a whole number from 1 to 1,000 (default 1), giving at most 1,000 ticks |
| `log` | numbers from 1e-20 to 1e15 | powers of ten, with 1, 2 and 5 times them, or every one to nine times, where there is room; where none of those fits and fewer than two powers of ten lie between its ends, a linear axis' ticks; free ends round out to powers of ten within those bounds, so a value alone at 1e15 shows the power below it; no `step` |
| `sqrt` | numbers, negative ones mirroring positive ones | a linear axis' ticks, placed by their square roots |

Times are read without the JavaScript engine's date parser, which differs between engines and
accepts dates that do not exist: an impossible day such as `2027-02-30` is an error. A date and time
must end in `Z` or an offset from UTC such as `+01:00`, since one without would be read as local time,
which differs between viewers. A date alone is midnight UTC. Ticks and labels are in UTC, and weeks
start on Monday. Labels are written without locale data, each at the coarsest level it falls on:
`2026` on a year, `Nov` on a month, `3 Nov` on a day, `09:30` on a minute; `format: { months }` gives
the 12 month names, each at most 20 characters, in another language. Tooltips write a time as
`2026-11-03 09:30`.

A step counts every `every` of its unit from the epoch for units of fixed length (from midnight
for hours that divide a day, from a Monday for weeks), from January of year 0 for months, and from
year 0 for years, so `{ unit: 'month', every: 3 }` falls on quarters, and a number of months that
does not divide 12 runs on across the years. Where labels would overlap, a time axis
labels every tick of its step when they fit, and otherwise only the ticks on the boundaries of a
coarser interval, such as whole months or years.

On a time axis only `interval` and `xRange` series take values on the value axis of a band chart:
range bars and Gantt rows. Values a log axis cannot show are errors, and so are `bar` and `area`
series on one, since they stand on 0.

An `xRange` series lays items along the rows of the band axis: each `{ row, from, to, label,
progress }`, `row` a category, `to` after `from`, `progress` 0 to 1 drawn solid along its start.
Without `to` an item is a milestone, a diamond at `from`. `dataLabels` writes each label on its item,
or past its end where it does not fit, where in a crowded row it can overlap the next; `slotWidth` (0.05 to 1 of the row's slot, default 0.6), `shape`
(`rectangle` or `rounded`) and `overlay` work as on an interval. Arrows between items are `arrow`
annotations, such as `{ type: 'arrow', from: ['2026-02-06', 'Design'], to: ['2026-02-09', 'Build'] }`;
they point at the middle of a row, so between the slots where several series share it.

Annotations take times on a time axis: `{ type: 'line', axis: 'x', value: '2026-06-15', label: 'A' }`.

## Timelines

A `timeline` series places moments, `{ from, label }`, and periods, `{ from, to, label }`, along one
axis, `axes.time`: a `time` axis by default, or `linear`, taking `min`, `max`, `step`, `ticks`,
`hidden` and `format`. Its `path` lays the axis out as a track, earliest first:

| `path` | Track |
|---|---|
| `{ type: 'line' }` | straight across the chart (the default) |
| `{ type: 'serpentine', rows }` | `rows` (1 to 20, default 3) left to right and back, joined by half turns; a chart too short for them, or too narrow for their turns, is an error |
| `{ type: 'spiral', turns, innerRadius }` | `turns` (1 to 20, default 3) out from `innerRadius` (0 to 0.9 of the radius, default 0.2), clockwise from the top |
| `{ type: 'polyline', points }` | through 2 to 100 `[x, y]` points, each 0 to 1 across and down the area inside the track's labels, joined by straight segments |

Values are placed by their distance along the track, and ticks fall about every 50 units of it,
labelled on its left where they clear the labels before them. Moments are dots and periods thick
stretches of the track; with `dataLabels`, labels go on its right, moving out up to two lines to clear
the labels placed before them, and then to its left, beyond the tick labels. On a crowded track,
such as a tightly wound spiral, some labels can still overlap.

## Colour by value

Heatmap, horizon, polar heatmap, calendar, raster, contour and surface series are coloured by value, through
the chart's colour axis, `colorAxis`. The legend shows that axis in place of an entry for each of these
series. Contour lines and a surface given a `color` of their own are the exceptions: they are off the colour axis.
The values in the examples below are illustrative.

### Colour axes

`colorAxis` is a linear axis of the values: it takes `type: 'linear'`, `title`, `min`, `max`, `step`,
`ticks` and `format` as a linear axis does, and its free ends round out to ticks in the same way. A
value beyond a fixed end is an error, as on any axis: `colorAxis.max is 10, but the data reach 11`.
Values are never clamped to the ends. A chart with a series coloured by value gets a default colour
axis without one, and `colorAxis` on a chart without such a series is an error.

| `scale` | Colours | Options |
|---|---|---|
| `sequential` (the default) | from the first colour at the lower end to the last at the upper end | |
| `diverging` | from the first colour to the middle one at `midpoint`, and on to the last | `midpoint`, inside the domain: by default 0 where the domain spans it, else its middle |
| `quantize` | `classes` equal parts of the domain, one colour each | `classes`, 2 to 12, default 5 |
| `quantile` | `classes` parts holding as many values each | `classes`, 2 to 12, default 5; more classes than distinct values, or tied or nearly equal values that would leave a class empty, is an error |
| `threshold` | a class below the first of `breaks`, one from each break to the next, and one from the last up | `breaks`, 1 to 11 increasing values, required, each written exactly (below) |

The colours come from `scheme` or `stops`, not both. `scheme` is `viridis`, dark purple to yellow (the
default, and CC0), `red-blue`, dark red through white to dark blue (the default for `diverging`,
from ColorBrewer's RdBu), or `blue-red`, the same reversed, for values where high reads as warm. All
three stay readable with the common forms of colour blindness. `stops` gives 2 to 32 colours of your
own, each a 3, 4, 6 or 8-digit hex code. Colours between stops are mixed in sRGB bytes and rounded,
so every engine picks the same colour for a value. A classed scale samples its colours evenly from
first to last, and a value on a class boundary is in the class above it.

The legend draws a continuous scale as a ramp between its end values, and a classed one as a swatch
per class between labels at its boundaries. A quantize or quantile scale writes them with the
axis' fixed `format.decimals`, or else with the fewest decimals that write every boundary exactly,
but no more than two significant digits of a class's width. Its two outer labels are rounded
outward, the lower one down and the upper one up, so that they hold every value: a lowest value of
−0.04 written to one decimal is labelled −0.1. A threshold scale writes its breaks in the axis'
format, which must write each exactly: with a fixed `format.decimals`, a break those decimals write
without rounding, and otherwise one with at most 20 decimals. Its outer classes have no end label.
The axis' `title` is written before the ramp or swatches. Where a cell of a heatmap, polar heatmap or
calendar has no value, the legend adds a "no value" swatch: such a cell is drawn as an outline only,
never in the colour of the lowest value. A gap in a contour, a raster or a surface is left empty, with no swatch.

A style `fill`, on the chart or on a series coloured by value, would hide its colours, so it is an
error, and so is a `color` on such a series, or a style `stroke` over contour lines coloured by value,
those on the floor of a surface included.
Other style options apply as usual, except to the cells of a raster or a surface, which are always drawn plain,
and to a filled contour's bands, which are always solid.

### Heatmaps and cells

A `heatmap` series draws one cell per `[x, y, value]`: a place on each axis and a value, or `null` for
a cell with no value. On a `band` axis a place is a category; on a `linear`, `time`, `log` or `sqrt`
axis it is a `[from, to]` stretch, `to` after `from`. So a heatmap can stand on two band axes, the
one case where a chart may have both, on one band axis across a time axis, or on two continuous
axes. Two values for the same category or the same stretch, and a category not on its axis, are
errors naming the cell; stretches that only overlap are drawn as given, the later over the earlier.

```js
{
  width: 560, height: 340,
  colorAxis: { type: 'linear', title: 'Requests' },
  axes: {
    x: { type: 'band', categories: ['6am', '9am', '12pm'] },
    y: { type: 'band', categories: ['Mon', 'Tue'] },
  },
  series: [{ type: 'heatmap', name: 'Requests', data: [['6am', 'Mon', 3], ['9am', 'Mon', 8], ['12pm', 'Tue', null]] }],
}
```

| `display` | Cell |
|---|---|
| `rect` (the default) | fills its place: a heatmap or matrix on band axes, warming stripes or a heat lane along a time axis with a single hidden category on `y`, a lasagna chart with a row per category |
| `circle` | a circle in its place, its area growing with the value's size against the largest: a punch card |
| `hex` | a flat-topped hexagon, on two `linear` axes, for a hexagon heatmap or tile map: x and y are its column and row, whole numbers from −100,000 to 100,000, columns 0.75 apart and each half a row above the one before it, one unit across. The hexagons are regular where one y unit is drawn √3/2 as long as one x unit |

`correlation: true` reads the values as correlation coefficients, from −1 to 1, an error beyond them,
with any display: the colour axis is `diverging` and fixed at −1 and 1 unless set. A correlation
heatmap cannot share the colour axis with one that is not, since their values need different scales.

`dataLabels` writes each value on its cell, on a `rect` or `hex` cell in white where the
colour is dark. A circle may be smaller than its label, so its label stays in the usual ink, and a
circle for a value of 0 has no area and is not drawn. Tooltips name the series, both
places and the value: `Requests, 6am, Mon: 3`.

A `horizon` series folds a row of values into layers, so a tall range fits a short row. It stands in
the category `row` of a band `y` axis, with points `[x, value]` along a `linear` or `time` `x` axis, x
increasing across gaps too, and `null` for a gap; a row holds one horizon. Each of its `layers` (2 to 6, default 3) holds the next
stretch of values, up from the baseline and darker than the one below. Negative values fold the
same way in the colours below 0, mirrored up from the baseline (`mode: 'mirror'`, the default) or
hanging from the top of the row (`mode: 'offset'`). Its colour axis is a `quantize` scale with twice
`layers` classes, 4 to 12, `red-blue` by default, symmetric about 0, so every row of a chart shares `layers`,
and a `colorAxis` that sets another scale, other classes or ends that are not opposite is an error.

A `polarHeatmap` series draws a cell per `[angle, radius, value]` on band `angle` and `radius` axes:
annular sectors, or with `display: 'polygon'` rings through the spokes, a radar heatmap, which needs at
least 3 angle categories. The radius axis' category labels lie along the start of the sweep, over the
cells there: start the sweep past 0 to leave them a gap, or hide them and name the rings in the
title.

### Calendars

A `calendar` series is the one series of a chart with no axes: a cell per day from `from` to `to`, in
weeks, coloured by its `[date, value]`. Dates are read as on a time axis, and must have no time of
day; a date outside the range, and two values for one day, are errors. `from` and `to` default to
the first of January of the earliest date's year and the last of December of the latest's. A day
with no value is drawn as an outline.

| Option | Default | |
|---|---|---|
| `weekStart` | `monday` | `monday` or `sunday` |
| `orientation` | `horizontal` | `horizontal`: weeks left to right and the days down, years stacked; `vertical`: weeks down and the days across, years side by side |
| `format` | English | `months`, the 12 names of the months, January first; `weekdays`, the 7 names of the days, Monday first; each at most 20 characters |

Each month is outlined, and named at its first full week; a month with too little room in the range
for even "…" is left unnamed. Weekday names are written beside or above every row or column, or
every second or more, as room allows.

## Units, funnels, liquid fills and Venn diagrams

These charts have no axes. Each holds one series, except two funnels back to back, and their legends
list categories, stages or sets, not series.

### Unit charts

A `units` series draws each category's value as a count of equal units. `display` picks the layout:

- `waffle`: a grid filled row by row, `columns` units to a row (1 to 200, default 10).
- `parliament`: seats on rows of arcs from `startAngle` to `endAngle` (degrees clockwise from the top,
  default −90 to 90) around a hole of `innerRadius` (0 to 0.95, default 0.4), filled by angle so that
  each category takes a wedge. `rows` (1 to 50) sets how many rows, the seats shrinking to fit them;
  by default, the fewest rows whose seats, as deep as a row, hold every unit; where 50 such rows do
  not, give `rows`.
- `rows`: one row of pictograms per category, its name beside it, wrapping after `columns` units (by
  default, the most units of any category).
- `ring`: a segmented doughnut, one segment per unit from `startAngle` (default 0) to `endAngle`
  (default 360), with a hole of `innerRadius` (default 0.7) and `padAngle` degrees between segments
  (0 to 10, default 2).

Each value is a whole number of units, or with `units` (1 to 2,000) a share of that many units,
given out by largest remainder, a tie to the earlier category. A category above 0 too small a share
for one unit is an error, not left out, and so is a `padAngle` that leaves a ring's segments no room.
A chart draws at most 2,000 units. A category's `symbol`, a symbol name or `{ image }`, draws its
units, by default a square in a waffle and a circle otherwise; a ring takes none. Its legend entry
shows the symbol its units are drawn as. Units are drawn solid by default: a hachure fill on large
units uses much more of the drawing budget. A chart too small to draw each unit at least 1 unit wide
is an error, as one too small for its parts is.

### Funnels

A `funnel` series draws its stages in order, from the top (`orientation: 'vertical'`, the default),
or from the left with `'horizontal'`.
`display` picks the drawing:

- `funnel`: stages of equal depth, each as wide as its share of the largest stage. `shape` slopes each
  stage to the next one's width (`trapezoid`, the default; the last keeps its width), keeps it
  straight (`bar`), or curves between them (`smooth`).
- `pyramid`: from an apex, each stage's area in proportion to its value.
- `funnelArea`: the same in a trapezoid a third as wide at its foot, as Plotly's `funnelarea` is.
- `pictorialStacked`: a `silhouette`, SVG path data of at most 10,000 characters, scaled to fit
  and keeping its proportions, cut into bands each as deep as its value.

Two `funnel` displays with the same stages, in the same order and running the same way, stand back to
back, each named over its half, their widths on one scale. `dataLabels` writes each stage's name and
value on it, and each stage's tooltip gives its share of the total.

### Liquid fills

A `liquid` series shows one `value`, from 0 (empty) to 1 (full), as liquid in a `shape`: a `circle`
(the default), or a `rectangle` filling the chart. Its surface is a wave of `waves` crests, 1 to 5
(default 2), and an empty or full container's is flat. The level is written in the middle as a whole
percentage, kept inside the chart as a data label is: a chart too small for it is an error.

### Venn diagrams

A `venn` series draws 2 or 3 sets as circles, each circle's area in proportion to its set's size and
each overlap's area in proportion to the overlap's. Its `data` gives each set, `{ sets: ['A'], value }`,
then the overlap of each pair of sets and, for 3 sets, of all three, `{ sets: ['A', 'B'], value }`, in
any order. A `value` counts all of its sets' overlap, what is also in a third set included, as
venn.js does:

```js
const spec = {
  width: 420,
  height: 280,
  series: [{
    type: 'venn',
    name: 'Readers',
    dataLabels: true,
    data: [
      { sets: ['Morning Post'], value: 1200 },
      { sets: ['Evening Star'], value: 800 },
      { sets: ['Morning Post', 'Evening Star'], value: 300 },
    ],
  }],
};
```

Every overlap must be given, with a `value` of 0 where the sets do not overlap: one left out is an
error, not taken as 0. Sets that do not overlap are drawn apart, and a set inside another (an overlap
as large as the set) inside it, as an Euler diagram draws them. Each set takes the next palette colour
and hatching, or its own `color`, so that the overlaps show both; only a set's entry takes a `color`.
Each circle's tooltip gives its set's size, and `dataLabels` writes in each region the size of what is
inside exactly its sets: 900, 300 and 500 above. Labels can overlap in thin regions, and a region too
thin for the search that places them is left unlabelled.

Circles can match the sizes of 2 sets exactly. For 3 sets they generally cannot, so each region's area
may differ from its size by up to 5% of the whole diagram's area. A spec that circles cannot draw that
closely, such as three sets whose pairs all overlap but none is in all three, is an error naming a
region that would be too far off, and so is one that would leave a region out, drawing a region with a
size at under a thousandth of that size, even within 5%. Four or more sets are an error: circles cannot
show all of their overlaps. The sizes must also fit together: an overlap no larger than any set or
overlap it is part of, each set at least as large as its overlaps with the others together, and each
set above 0 and more than a billionth of the largest.

## Hierarchies

A `hierarchy` series draws a tree of named values. Its `data` is the tree's root: each node has a
`name`, unique among its siblings, and either `children` or, as a leaf, a `value`. A parent takes no
`value`: it is the sum of its children's. The root takes no `color`. Each branch below it takes the
next palette colour and hatching, and every node below the branch takes the same, unless a node
gives its own `color`, which its descendants then take. The legend lists the branches, a branch of 0
included, and the hatching turns 45 degrees on every other level, so a parent and its child never
hatch alike, and no node hatches like another branch's legend entry unless its own `color` repeats a
palette colour. A tree draws its dots solid and its boxes as outlines in the same colours, and a
word tree writes its words in ink, its links in their branches' colours. Dots, links and an edge
bundling's edges carry a branch's colour without its hatching, so past seven branches they repeat
colours, which only the legend's hatching tells apart. `display` picks the drawing:

```js
const spec = {
  width: 480,
  height: 320,
  series: [{
    type: 'hierarchy',
    name: 'Budget',
    display: 'treemap',
    data: {
      name: 'Month',
      children: [
        { name: 'Home', children: [{ name: 'Rent', value: 1150 }, { name: 'Energy', value: 160 }] },
        { name: 'Food', children: [{ name: 'Groceries', value: 420 }, { name: 'Eating out', value: 140 }] },
        { name: 'Savings', value: 400 },
      ],
    },
  }],
};
```

| `display` | Draws | Options |
|---|---|---|
| `treemap` | each leaf as a rectangle whose area is in proportion to its value | `tile`: `squarify` (default, near square), `binary` (halved by value), `dice` (side by side), `slice` (stacked) or `sliceDice` (alternating by level); `parents`: `hidden` (default, leaves only), `nested` (each parent drawn too, its name in a strip along its top) or `cascaded` (each parent drawn with its children set in from its top and left, as stacked cards); `padding` |
| `sunburst` | each node as a ring segment, a level to a ring, its angle in proportion to its value | `startAngle` and `endAngle` (`-90` and `90` make a semicircle), `innerRadius`, `cornerRadius` for rounded segments |
| `icicle` | each node as a rectangle, a level to a band, its length in proportion to its value | `direction`: `down` (default), `up` (a flame graph), `right` or `left`; `padding` |
| `pack` | each leaf as a circle whose area is in proportion to its value, inside its parent's circle | `padding` |
| `voronoi` | each leaf as a Voronoi cell whose area is near its value's share, inside its parent's cell (see below) | `padding` |
| `tree` | each node as a dot joined to its parent by a link, a level to a line | `direction`: `right` (default), `left`, `down` or `up`; `layout`: `tidy` (default, each level on a line) or `cluster` (a dendrogram, every leaf on the last line); `links`: `curved` (default), `elbow` (at right angles) or `straight`; `shape`: `dot` (default) or `box` (each name in a box, as an organisation chart draws them); `distance`: `depth` (default, the levels evenly spaced) or `length` (a phylogenetic tree, see below) |
| `radialTree` | the same around a circle, the root at its centre and a level to a ring | `startAngle` and `endAngle`; `layout`, `links` and `distance`, as for `tree` |
| `indentedTree` | each node in a row of its own, below its parent and set in by its depth, as a file browser lists a folder | |
| `wordTree` | each node as its word, from the chart's font size for a value of 0 or none to twice it for the largest value, a level to a column | |
| `edgeBundling` | each leaf as a dot round a circle, and each of its `edges` as a curve bundled along the tree (see below) | `edges`; `startAngle` and `endAngle` |

The first five displays fill the plot by value; the root is not drawn, every leaf needs a value, 0
or more, and they must add up to more than 0. A `pack` of leaves alone, every child of the root a
leaf, draws packed bubbles: a circle for each value. The next four draw the tree as nodes and links:
the root is drawn too, in ink, and a leaf may leave out its `value`, as an organisation chart's do. A
parent's value is then missing too, and its tooltip names it without one; a node of 0 or of no value
is drawn like any other. An edge bundling takes its leaves' values as the trees do, and draws neither
its root nor its other inner nodes. A tree's levels are spaced evenly by default; with
`distance: 'length'`, every node below the root gives its `length` from its parent, 0 to 10¹⁵, and
lies that far beyond it, so a phylogenetic tree draws its branch lengths. A `length` is refused on
the root, and on a series that does not space its levels by it, where it would draw nothing; a tree
of boxes, spaced a level apart, takes none.

```js
const apes = {
  type: 'hierarchy',
  name: 'Apes',
  display: 'tree',
  layout: 'cluster',
  links: 'elbow',
  distance: 'length',
  data: {
    name: 'Hominoidea',
    children: [
      { name: 'Gibbons', length: 18 },
      { name: 'Great apes', length: 3, children: [{ name: 'Orangutans', length: 15 }, { name: 'Gorillas', length: 15 }] },
    ],
  },
};
```

Every display takes `sort`: siblings are drawn largest first, a tie in the given order and a missing
value after every value, unless `sort` is false, which keeps the given order. `padding`, which a
treemap, an icicle, circle packing and a Voronoi treemap take, is the room between nodes, 0 to 50 units, 2 by default.
Every node drawn has a tooltip naming its path below the root and its value, as `Home › Rent:
1,150`, and a tree's root its own name and value; an empty name keeps its place in a path, as in
` › Rent`. `hierarchyPath(['Home', 'Rent'])` writes such a path, for a table or a caption to match,
as text to show rather than a key, since a name may itself hold the separator. It is plain text,
not HTML: escape it before putting it into a page. A treemap whose `parents` are `hidden` draws its
leaves only. A node that
padding leaves no width or height is drawn as a line inside the plot, and one too small for any size
keeps its tooltip. A name is written inside each leaf, each sunburst and icicle segment and each
nested treemap parent where it fits, cut short with an ellipsis if need be, and left out where not
even one character fits; a packed or Voronoi parent's name would lie over its children, so it has none.
`dataLabels` writes the value after the name. A node of 0 is not drawn by the displays that fill the
plot.

A Voronoi treemap divides the plot among the branches below the root, and each parent's cell among
its children, as d3-voronoi-map does: each child is a site whose cell holds the points nearer to it,
by weighted distance, than to any other, and over at most 50 rounds each site moves towards its
cell's centre and its weight grows or shrinks until its cell's area matches its share. The rounds
stop early once the cells' areas are off their targets, each value counted as at least 1% of its
largest sibling's as below, by less than 1% of the parent's area, added up over every child, which
few maps reach. Measured over 100 seeds on 20 values from 1 to 1/400 in a 400 × 300 rectangle, the
total came under 1% in 7 maps, and was 3% at the median and 9.75% at most; on 98 values from 1 to
1/9,604 in the same rectangle, seeded as a treemap's 20 branches are, it came under 1% in none, at a
median of 12.9%. A small cell can be further off its target than a large one: on the 20 values, the
cell furthest off was 0.74% of the rectangle's area from its target at the median, and 2.1% at most.
A value under 1% of its largest sibling's counts as 1% of it, so that every cell keeps
room to show and to point at: such a node is drawn larger than its share, and its tooltip gives its
value. Every cell is convex. A parent is outlined, and `padding` sets each cell in from its edges and
each parent's children in from its cell, so siblings, and a parent's edge, are `padding` apart; a
cell that padding leaves no room keeps its tooltip. A leaf's name is written level across its cell's
centre where a line of it fits, and a cell too thin to show hachure lines is outlined: twice its area
over its perimeter, which is a strip's width and half a square's, is under the 4 units between them.
Each parent's sites start from a generator seeded by the names on the path to it, so a tree's cells
depend on its names, values and sibling order alone: the chart's `seed` changes the strokes and never
moves a cell, and a change inside one branch that keeps its total exactly leaves every other branch's
cells where they were. As the rounds stop at a threshold, a tiny change to a value can still move
every cell a little.

A tree writes each leaf's name beyond it, away from the root, and each parent's just off the line
through it, on the root's side and away from the link that arrives from its own parent, so clear of
its links: before it, above or below the line, on a tree that runs across, and to the right or left
of it on one that runs up or down, in the room on that side; where its name has no room there, or
would cross another or leave the plot, and the link arrives along the line, as an elbow does, or the
node is the root or level with its parent, on the other side. A radial tree writes a parent's name
inside its ring, where the link to it arrives, and its root's name below the centre, else beside,
above or off a corner of it. A tree keeps room at the ends for the leaves' and the root's names, at
most a quarter of the plot, or of a radial tree's radius. A name is cut short with an ellipsis to
the room it has, and left out where it would cross a name already written, or leave the plot, and
its node keeps its tooltip. Each link takes its child's colour. An elbow turns at the parent, so a
dendrogram's and a phylogenetic tree's branches run along the levels from it; between boxes, it
turns halfway between the levels, as an organisation chart's lines do. The boxes of a level are one
size: across the levels, as large as the gaps between neighbours there allow, and narrow enough at
the end of a row to keep inside the plot, but no smaller than a dot, so a row too crowded for dots
overlaps; and no larger than the level's longest name and a line need. An indented tree writes no
names where its rows are shorter than a line of text. The layouts are d3-hierarchy's, computed with
the same arithmetic in every JavaScript engine.

An edge bundling places its leaves round a circle as a radial dendrogram does, and joins them by its
`edges`, 1 to 450 of them, though fewer may fit the drawing budget (see [errors and
limits](#errors-and-limits)). Each edge runs from its `source` to its `target`, each a leaf named by
the path of 1 to 10 names, each at most 100 characters, from a child of the root down to it, as an
array, so a name may hold any character:

```js
const imports = {
  type: 'hierarchy',
  name: 'Imports',
  display: 'edgeBundling',
  data: {
    name: 'app',
    children: [
      { name: 'core', children: [{ name: 'math' }, { name: 'shapes' }] },
      { name: 'text', children: [{ name: 'measure' }, { name: 'layout' }] },
    ],
  },
  edges: [
    { source: ['text', 'measure'], target: ['core', 'math'] },
    { source: ['text', 'layout'], target: ['text', 'measure'] },
    { source: ['core', 'shapes'], target: ['core', 'math'] },
  ],
};
```

An end that names no node, or a node with children, is refused at its path, as is an edge from a leaf
to itself or a second edge from the same source to the same target. Each edge is drawn along the tree,
from its source up to the nearest node above both its ends and down to its target, as d3-shape's
`curveBundle` draws such a path at its default straightness of 0.85: the curve is d3-shape's, ported,
computed with the same arithmetic in every JavaScript engine. An edge and one the other way between the
same two leaves draw the same curve, so they are drawn as one, its tooltip naming both, as a chord
diagram's ribbon does: `core › math → text › measure, text › measure → core › math`. An edge takes its
source leaf's colour, its branch's unless the leaf or a node above it gives a `color`,
and a pair the colour of the edge given first: the chart draws no other sign of an
edge's direction. Edges give a `value` on every edge or on none, as a network's edges
do. With values, not every one may be 0, and they must add up to at least 1e-300, as
a graph's must; each edge, or pair, is then as wide as its value, or the larger of its
two, is of the largest, the largest 8 units, and an edge of 0 draws nothing but keeps its
tooltip.
Without values, each edge is a line of the default width.

Each leaf is a dot in its colour, its circle no wider than the arc to its nearer neighbour,
with its path and value as its tooltip. Its name is written beyond it along the radius, turned to read
left to right on both halves of the circle, where the next leaves on either side are at least a line of
text apart where the names start; otherwise the name is left to its tooltip. Names take at most a
quarter of the radius, a longer one cut short with an ellipsis. How many names fit depends on how the
leaves are grouped, as a step between two branches is twice that between siblings,
both divided by the leaf's depth, as in a radial dendrogram, and on how long the
names are. Measured on a full circle of an 800 × 600 chart with no legend, with names of 12 to 40
characters, every name was written up to 62 leaves in branches of two, 84 in branches of ten and 93 in
one branch; with names of 3 characters, up to about 75, 100 and 110, by their letters. `dataLabels`
writes a leaf's value after its name.

## Contours and rasters

A `contour` or `raster` series draws a field, a value at every place on two continuous axes, such as
the height of the land or the temperature of the air. Both are coloured through the chart's
[colour axis](#colour-axes). A chart has one, so lines coloured by value over a raster of the same field
would take the colours of the cells beneath them: give lines over a raster a `color` and `levels` of
their own.

```js
const spec = {
  width: 480,
  height: 360,
  colorAxis: { type: 'linear', title: 'Metres', step: 100 },
  axes: { x: { type: 'linear' }, y: { type: 'linear' } },
  series: [{
    type: 'contour',
    name: 'Height',
    data: { x: [0, 1, 2, 3], y: [0, 1, 2], values: [[80, 120, 160, 90], [140, 310, 420, 180], [110, 240, 280, 130]] },
  }],
};
```

`data` is one of two things:

- **A grid**, `{ x, y, values }`: the places of its columns and of its rows, at least 2 of each, and one
  row of values per place on `y`, with `null` for a gap. The places need not be evenly spaced, but must
  keep increasing or keep decreasing.
- **Samples**, 2 to 2,000 `[x, y, value]` at places of their own, no two drawn at the same spot, and not
  all at one x or all at one y. The field is filled in over the box round them, in `columns` columns (2 to
  300, default 60) and as many rows as make its cells nearly square, but at most 300.
  `interpolate: 'linear'` (the default) runs straight across each triangle of the samples' Delaunay
  triangulation, and leaves out what lies outside them all, to the nearest whole cell, so the outermost
  samples can lie just outside what is drawn; more `columns` bring its edge closer to them. It needs 3
  samples that are not on one line, and triangles that cover at least one cell, which those of readings
  along a path can be too thin to do. `interpolate: 'nearest'` gives each cell the value of the nearest
  sample: of two as near the first, and of more of them one. Both measure on the plot, as a Voronoi
  series does, and a filled-in value is stated in tooltips to a thousandth of the samples' range, or
  finer.

### Contours

| `display` | Draws |
|---|---|
| `filled` (the default) | a band between each two levels, in the colour of its middle value, always solid; its tooltip gives the range of values in it |
| `lines` | a line at each level, in the level's colour, or in the series' `color` |

The levels are the colour axis' own: the multiples of its `step`, its listed `ticks`, or the boundaries
of a classed scale, and where it sets none of these about ten round values, from 5 to 23 as the step is
rounded. A `step`'s multiple or a tick at either end of the axis is not a level, as nothing lies beyond
it. Lines with a `color` are not on the colour axis, so they give their own `levels`: `{ step }` for its
multiples, or a list of 1 to 100 increasing values, each with at most 20 decimals. That draws one field over
another, such as isobars over a temperature raster.

Lines coloured by value lie on the page itself, where the palest colours can hardly be seen: the last of
`viridis`, and the middle of `red-blue` and `blue-red`. Draw such a field `filled`, put a raster under
lines of one colour, or give `stops` that are all dark enough. The legend stands on the page too, so
lines in white or another pale colour over a dark raster can hardly be seen there.

Between two neighbouring values, a level lies in proportion to them along the straight line that joins
them on the plot, whatever the kind of axis. Bands and lines end at the outermost values. Beside a gap, a
cell of the grid that has three of its four values is drawn as the triangle between them, and one with
fewer is left out. Each band is drawn over the lower ones, and raster cells reach half a unit over their
neighbours, so give both opaque `stops`: see-through ones add up where they overlap.

`dataLabels: true` writes each level once, on its longest line, over a white plate and clear of the levels
of every other contour series. A level whose line is under three times as long as its label, or that has
no free place for one, is left unwritten. Levels are written over the lines of later contour series, up to
the next raster or filled contour, which covers them as it covers their lines; a later series of points,
lines, vectors or polygons can cross one. Labels and tooltips write a level as its axis does: a listed
tick by its own `label`, and a class boundary as the legend writes it, with the ends of the outer bands
written as finely. The levels of lines with a `color` are written in the series' own `format`, which takes
what an axis' does, and without one plainly, with a comma between thousands and a point before decimals,
whatever the `format` of the axes. Fixed `decimals` must write each listed level, or the `step`, without
rounding.

### Rasters

A raster fills the cell around each value with its colour. On a grid a cell reaches halfway to the places
beside it on the plot, whatever the kind of axis, and as far past the outermost, and a cell that would
reach past what its axis can show is an error. A free axis runs on to the next tick past the outer cells.
To make a raster fill its plot, fix the axes at the edges of those cells, half a cell past the outer places;
a fixed `min` or `max` at the outer places themselves is an error, as it would cut the cells:

```js
const spec = {
  width: 480,
  height: 360,
  axes: {
    x: { type: 'linear', min: -2.5, max: 17.5 },
    y: { type: 'linear', min: -2.5, max: 12.5 },
  },
  series: [{
    type: 'raster',
    name: 'Height',
    data: { x: [0, 5, 10, 15], y: [0, 5, 10], values: [[80, 120, 160, 90], [140, 310, 420, 180], [110, 240, 280, 130]] },
  }],
};
```

Neighbours of one colour along a row are one mark, whose tooltip gives the range of their values, so a
classed scale draws far fewer. Cells are always solid, even and without an outline, whatever the `style`.

## Surfaces

A `surface` series draws a field as a landscape in a box: the value at each place is the height there. It takes the
`data` of a [contour or a raster](#contours-and-rasters) as they are, but none of their own options, such as `display`,
`levels` or `columns`. So a contour series that sets none of those, and has a grid of at most 100 by 100, becomes a
surface when its `type` is changed.

```js
const spec = {
  width: 480,
  height: 400,
  colorAxis: { type: 'linear', title: 'Metres' },
  axes: { x: { type: 'linear', title: 'East' }, y: { type: 'linear', title: 'North' } },
  view: { azimuth: 30, elevation: 30 },
  series: [{
    type: 'surface',
    name: 'Height',
    data: { x: [0, 1, 2, 3], y: [0, 1, 2], values: [[80, 120, 160, 90], [140, 310, 420, 180], [110, 240, 280, 130]] },
    floor: 'contours',
  }],
};
```

**A surface shows the shape of a field, not all of it.** What is in front hides what is behind, from every side. A
`contour` or a `raster` of the same data shows every value, so use one of them where values are to be read, or beside
the surface. Give a table of the values too, as for any chart.

| Option | Values |
|---|---|
| `data` | a grid of 2 to 100 columns and 2 to 100 rows, with `null` for a gap, or 3 to 2,000 `[x, y, value]` samples that are not all on one line |
| `floor` | `contours` draws the field's contours on the floor of the box, as lines |
| `meshLines` | the most lines drawn across the surface of a grid each way, between its edges: 0 to 100, 20 by default. The edges are drawn too. At 0 there are no lines at all, which is an error with a `color`. Samples have every side of their triangles drawn, or none at 0 |
| `color` | draws the surface white, with its lines in this colour, off the colour axis. It needs `meshLines` above 0, as a white surface without lines could not be seen |

The chart's `view` says from where the box is looked at, and only a chart with a surface takes one:

| `view` | Values |
|---|---|
| `azimuth` | how far the box is turned, in degrees from -360 to 360, 30 by default. At 0, x runs to the right and y away from the viewer; at 90, x runs away and y to the left |
| `elevation` | how far above the floor the viewer is, in degrees from 10 to 80, 30 by default |
| `boxHeight` | the height of the box, in sides of its floor: 0.1 to 2, 0.5 by default |

The floor is always square, whatever its axes span, so equal lengths on x and y need not be equal distances. The
projection is parallel: equal heights are drawn equal, in front and behind. `axes` takes `x`, `y` and `z`, without
`labelAngle`, `percent` or `baseline`. A `z` that is left out is linear, with the title and the number format of the
colour axis, or with no title and plain numbers for a surface with a `color`. Fixed `decimals` are part of that format:
where they are 0, ticks at 5, 5.5 and 6 read 5, 6 and 6. Give `z` a `format` of its own then.

A grid's values are joined in cells. A cell with one value missing is the triangle of the other three, and one with
more is left out. Samples are joined in the triangles of their Delaunay triangulation on the floor. Each cell or
triangle has the colour of the mean of its values, and its tooltip gives their range and its place on x and y, written
in the formats of the axes: give x and y enough `decimals` to tell two cells apart. Cells are always solid and even. The
`style` of the series is that of its lines, and a `fill` in it does nothing on a surface with a `color`. Give the colour
axis opaque `stops`: through others, what is behind shows.

The contours on the floor are at the levels of the colour axis. For a grid they are those that a contour chart of the
same data draws. Samples are joined on the floor, which is square, and filled in to 60 columns; a contour chart of
another shape can join them otherwise, and then its lines differ. As these lines are coloured by value, a style `stroke`
beside them is an error. On the white page the palest disappear: give the colour axis `stops` that are all dark enough.
Under a surface with a `color` the contours are at the ticks of z, in that colour: more than 100 ticks between the least
value and the greatest are an error, as more than 100 levels of a colour axis are. On a chart of more than about
3,500 × 3,500 units with a tall box z can have as many by itself: list its `ticks` then.

Labels stand clear of the box and of each other at every angle: where two axes meet and a label of one would lie on a
label of the other, one of the two is left out, as is a label that would lie on the title of another axis. On a chart
whose shorter side is up to about 400 units in type of 12 units, or as much more in larger type, an axis can be left
without any, mostly where the box is seen from low down, and with `ticks` of its own on a larger chart too. A title
runs along its axis, or where it is too long for that stands level beside the labels, and takes at most a quarter of
the width.

Room is kept for the label of every tick, whether it is written or not. So one long label makes the box small, and where
it leaves no room for the box, that is an error: on a chart of 320 by 260 from every side with a label of 300 units on z,
and from some with one of 200 where the axes have titles. Give such a tick a shorter `label`, or the chart more width.

A chart holds one surface and nothing else, as two could cut through each other. In a
[figure of several charts](#several-charts-in-one-figure) a surface can share its colours, but no axis.

## Vectors

A `vector` series draws a length and a direction at each point, on two continuous axes: the flow of a
current, the pull of a force, or the wind.

```js
const spec = {
  width: 480,
  height: 360,
  axes: { x: { type: 'time' }, y: { type: 'linear', title: 'hPa' } },
  series: [{
    type: 'vector',
    name: 'Wind',
    display: 'barb',
    given: 'from',
    data: [['2026-12-16T18:00Z', 992, 4, 170], ['2026-12-16T21:00Z', 994, 15, 250], ['2026-12-17T00:00Z', 1001, 16, 260]],
  }],
};
```

| `display` | Draws | Options |
|---|---|---|
| `arrow` (the default) | an arrow with an open head, its length in proportion to its vector's; a dot for a length of 0 | `anchor`: which part stands on the vector's place, the `middle` (the default), the `start` or the `end`, its tip; `maxLength` |
| `spike` | a hatched triangle, its foot 7 units wide and centred on the vector's place, its tip the way the vector points; nothing for a length of 0 | `maxLength` |
| `barb` | a wind barb, below | `unit`; `hemisphere`: `northern` (the default) or `southern` |

An entry of `data` is `[x, y, u, v]`, with `u` to the right and `v` up. With `given: 'to'` or `'from'` it is
`[x, y, length, degrees]`: a length of 0 or more, and where the vector points to or comes from, in degrees
clockwise from straight up, 0 to 360, as winds are reported by where they come from. Directions are those on
the page, whatever the scales of the axes: equal `u` and `v` above 0 point at 45°. For a spike that stands for a
value, such as a count or a change at each place, give `[x, y, 0, value]`: it stands up, or down for a value below 0.

`maxLength` is how long the longest arrow or spike is drawn, 1 to 1,000 units, and the others are drawn in
proportion. By default the longest arrow is as long as the shorter side of the plot over the square root of the
number of arrows, about the space between them, but 10 to 40 units; the tallest spike is a quarter of the shorter
side, at most 80 units. Every arrow series of a chart shares one scale, so that equal lengths draw equal, and
every spike series another: series of one scale that set `maxLength` must set the same. The axes make room for what
reaches past a vector's place, on each side as far as it reaches there, or a little further where the length is the
default; a `maxLength` that leaves no room for the plot is an error.

A wind barb gives a speed by strokes along a line, as on a weather map. The line, its shaft, runs from the vector's
place to where the wind comes from. At its far end, a short stroke, a half barb, stands for 5 knots, a long one, a full
barb, for 10, and a solid triangle, a pennant, for 50. They add up to the speed to the nearest 5 knots: 65 knots is a
pennant, a full barb and a half barb. A wind below 2.5 knots is a bare shaft, and a speed of 0 a circle. Facing
downwind, the strokes are on the left of the shaft, as is usual north of the equator, or with
`hemisphere: 'southern'` on its right. `unit` is the unit of the lengths: `m/s` (the default), `km/h`, `mph` or
`knots`. More than 300 knots, about 154 m/s, is an error.

A tooltip gives the place, the length and the direction: `Wind: 2026-12-16 21:00, 994: 15 m/s from 250°`. Barbs, and
vectors given `'from'`, say where they come from; others say where they point, as `towards 37°`. A direction worked
out from `u` and `v` is in whole degrees, and a length of 0 has none. A spike given as `[x, y, 0, value]` shows its
value alone. A length worked out from `u` and `v` is written to a thousandth of the longest in its series, or finer,
so one far shorter than that reads 0, with its direction. `format` writes the lengths as an axis' does its values. A
barb's `suffix` is a space and its `unit` by default; one of your own needs its own space. The legend shows arrows and
barbs as a line, and spikes as a box.

## Polygons

A `polygon` series draws shapes of your own on two continuous axes, such as the parts of a plan, the zones of a
diagram or the area a sample covers, hatched and outlined in the series' colour:

```js
const spec = {
  width: 480,
  height: 360,
  axes: { x: { type: 'linear', title: 'Metres' }, y: { type: 'linear' } },
  series: [{
    type: 'polygon',
    name: 'Garden',
    data: [{ name: 'Lawn', points: [[0, 0], [12, 0], [12, 8], [0, 8]], holes: [[[4, 3], [7, 3], [6, 5]]] }],
  }],
};
```

Each entry has `points`, the corners of its outline in order, either way round: at least 3, not counting a last one
that repeats the first. `holes` are lists of corners like it, left open. Edges are straight on the page, whatever the
axes. A place is filled where it lies inside an odd number of outlines, holes included (the even-odd rule). So a hole
that reaches outside its polygon is filled there, and an outline that crosses itself can leave a part open. `name`, at
most 100 characters, follows the series' name in the tooltip. The legend shows the series as a box.

## Voronoi diagrams

A `voronoi` series draws `[x, y]` points, as a scatter does, with what lies between them, on two
continuous axes. `display` picks the drawing:

```js
const spec = {
  width: 640,
  height: 400,
  axes: { x: { type: 'linear', min: 0, max: 100 }, y: { type: 'linear', min: 0, max: 60 } },
  series: [{
    type: 'voronoi',
    name: 'Weather stations',
    display: 'cells',
    data: [[12, 8], [25, 41], [33, 17], [47, 52], [52, 29], [61, 9], [68, 44], [74, 24]],
  }],
};
```

| `display` | Draws |
|---|---|
| `cells` | each point's cell, the part of the plot nearer to it than to any other point of the series, hatched in the series' colour |
| `mesh` | the edges between the cells |
| `delaunay` | the Delaunay triangulation: each point joined to its neighbours, the points whose cells touch its own |
| `hull` | the convex hull, the smallest convex polygon around the points |

Each display draws the points too, with `symbol` as a scatter takes it, and a cell's tooltip is its
point's. The diagram is worked out from the points where they are drawn, after the axes have placed
them, so on a log or time axis too it is the diagram a reader sees, and each series has its own. Each
cell is the plot cut by the perpendicular bisector with every other point, so the cells cover the plot
without gaps or overlaps beyond rounding, however close together the points are or however nearly in
line. A single point's cell is the whole plot, and points on one line each take the strip between the
bisectors with their neighbours. Points on one line, or off it by at most a ten-billionth of their
distance along it, are triangulated by joining each to the next, and their hull is the line from end
to end. Two points drawn at the same spot are an error, as the second would have no cell, and points
only a few rounding errors apart are drawn but can be left without a cell too. A cell too
thin to show hachure lines is outlined rather than hatched: twice its area over its perimeter, a
strip's width and half a square's, is under the 4 units between them. The legend shows cells as a
box, and edges and hulls as a line with the symbol. The triangulation is delaunator's, with exact
orientation tests, and the cells are this package's own; both are worked out with the same
arithmetic in every JavaScript engine.

## Graphs

A `graph` series draws named nodes joined by edges. Its `data` lists the edges, each from the node
named `source` to the node named `target`, with a `value` from 0 to 1e15 where the display takes one.
`nodes` lists the nodes, each with a `name` of at most 100 characters, unique among them, and
optionally a `color` and a `group`. Without `nodes`, the nodes are the ends of the edges, in the order
the edges first name them, a source before its target, and take no colour or group of their own: each
takes a palette colour, so there can be at most 28 of them, and a 29th is an error where an edge
first names it.
`display` picks the drawing:

```js
const spec = {
  width: 640,
  height: 400,
  series: [{
    type: 'graph',
    name: 'Money',
    display: 'sankey',
    nodes: [
      { name: 'Salary', group: 'Income' },
      { name: 'Side work', group: 'Income' },
      { name: 'Budget' },
      { name: 'Rent', group: 'Spending' },
      { name: 'Food', group: 'Spending' },
      { name: 'Savings', group: 'Saving' },
    ],
    data: [
      { source: 'Salary', target: 'Budget', value: 3200 },
      { source: 'Side work', target: 'Budget', value: 600 },
      { source: 'Budget', target: 'Rent', value: 1300 },
      { source: 'Budget', target: 'Food', value: 600 },
      { source: 'Budget', target: 'Savings', value: 1900 },
    ],
  }],
};
```

| `display` | Draws | Options |
|---|---|---|
| `sankey` | columns of nodes, each as tall as the larger of what flows in and out of it, joined by bands as wide as their values | `direction`: `right` (default), `down`, `left` or `up`; `align`: `justify` (default), `start`, `center` or `end`; `padding`, the room between the nodes of a column, 0 to 50 units (default 8), at most half the tallest column in all |
| `chord` | each node as an arc of a ring, as long as its share of the flows, the nodes joined across the ring | `links`: `ribbon` (default), `arrow` or `line`; `padding`, the room between the nodes along the ring's outer edge, 0 to 50 units (default 4) |
| `arc` | the nodes as dots along a line, in order, each edge as half an ellipse between them | `orientation`: `horizontal` (default), arcs above the line, or `vertical`, arcs to its right |
| `network` | the nodes as dots placed by a force layout, each edge a line between them | `links`: `line` (default), or `arrow`, each edge ending in an arrowhead at its target |
| `tangledTree` | the nodes in levels by their longest path from a root, each a short stroke across the flow, each edge a curve from a parent to a child | `direction`: `right` (default), `down`, `left` or `up` |

Every display takes `dataLabels`, which writes each node's value after its name. A sankey's and a chord
diagram's edges each give a `value`. An arc diagram's, a network's and a tangled tree's give one on
every edge, each edge then as wide as its value is of the largest, the largest 8 units, or give none,
each edge then a line of the default width. No edge joins a node to itself, and no two edges run from
the same source to the same target; in an arc diagram and a network of lines, which draw their edges
without a direction, no two join the same two nodes either way. Values of 0 are allowed, but not every
value 0: an edge of 0 draws nothing, as a node with no edges above 0 draws nothing except in a network,
and each keeps its tooltip. The values add up to at least 1e-300, as a hierarchy's do: scale smaller
values up, as only their proportions are drawn. An edge's tooltip is its source and target, `A → B`,
and its value; a node's is its name, and its value where the edges give values. A node's value is what
its edges carry: in an arc diagram, a network or a tangled tree, its edges' values added up, those in
and those out; in a sankey, the larger of what flows in and what flows out, as d3-sankey's is; in a
chord diagram, what its arc holds.

Each node takes its own `color`, else its group's palette colour and hatching, else a palette colour
of its own, and each edge takes its source's. The legend lists each group, if one of its nodes has no
colour of its own, and each node in no group, in node order. A group cannot take the name of a node
in no group, even where the group's nodes all have colours and it has no entry of its own: a name in
the legend stands for a group or for a node, never both. Groups let a graph of more than 28 nodes, the
palette's pairs, draw without a colour for each node. Edges are drawn first, then the nodes over
them, each with its name beside it where the name fits without crossing another name or leaving the
plot; a name that does not fit is cut short or left to the tooltip.

A sankey's and a tangled tree's edges must not run in a circle: an edge that leads back to a node it
came from is an error at that edge, the first such edge a walk from each node in turn meets, taking
each node's edges in the order given. A sankey's columns run along `direction`, and `align` places each
node along the flow: `justify` moves the nodes no edge leaves to the last column, `start` places each
node by the edges before it, `end` by the edges after it, and `center` as `start`, except that a node
no edge reaches sits just before the first node it flows to. The layout is d3-sankey's, ported: nodes
24 units across the flow, and six rounds that move each node towards the nodes it joins, then apart
from its neighbours. Its places match d3-sankey's exactly, worked out with the same arithmetic in every
JavaScript engine, but for one rule: d3 shrinks the room between a column's nodes until it fills the
tallest column, leaving every node no height, where here that room takes at most half the column. Each
band's edges follow the curve of d3-sankey's link, half its width either side; d3 strokes that curve
with the band's width instead, which is the same where the band runs level and narrower where it
slopes. A sankey's names go beside its nodes, towards the middle of the chart.

A chord diagram's `links` picks how it joins two nodes. `ribbon` draws one ribbon for each pair of
nodes, its tooltip naming both edges, each end as wide as what that end's node sends the other, so a
node that only receives has an arc of no length, where its ribbons narrow to a point: for flows that
run one way, use `arrow` or `line`. `arrow` draws one ribbon for each edge, narrowing to an
arrowhead at its target, and each node's arc holds what it sends and receives. `line` draws one line
for each edge, from the middle of its end at the source to the middle of its end at the target, the
arcs as for `arrow`. The ribbons and lines curve through the centre, as d3-chord's do, and the arcs
are laid out by d3-chord's code, ported, in the order of the nodes. The room between the arcs takes
at most half the ring.

An arc diagram spaces its nodes evenly along the line, in order, and keeps up to a quarter of the
plot across the line for their names: below a horizontal line, turned to read upwards, or to the left
of a vertical one. One factor sets every arc's height from its span, so the arcs keep their order;
they are half circles where the plot has room for the longest, and flatter where it does not.

A network's layout is d3-force's, ported, with its link, many-body, x and y and collide forces and
their defaults, run for 300 ticks, the number d3's schedule takes to settle: links pull their ends
toward 30 units apart, every node repels every other, and the x and y forces pull every node toward the
middle, which keeps a network of several parts together where d3's centring force would let them drift,
and draws a layout a little rounder and tighter than that force would. The collide force keeps the
nodes' centres 10 units apart, so their dots, 6 wide, stay apart unless the fit shrinks the layout
below 0.6 of its size, as it can a dense network on a small chart. Its places are d3's, worked out with
the same arithmetic in every JavaScript engine, but for where the nodes start: on d3's spiral, drawn
with this package's portable sine and cosine, whose last bits can differ from the engine's, so the
places can differ from d3's in their last bits. As d3's do, the places follow the order of the nodes
and of the edges, and never the chart's `seed`, which varies the strokes alone. The layout is then
fitted to the plot by one scale for both axes, filling it in its tighter direction, and centred, so its
distances keep their proportions while dots, edges and names keep their sizes. Every node is laid out
and drawn, one with no edge above 0 too: the forces place it as they place the others. An edge of 0
draws nothing, so it pulls on nothing either: the links are the edges above 0. As only the many-body
and x and y forces move a lone node, lone nodes settle round the rest and widen the layout, which the
fit then draws smaller: 20 lone nodes added to the gallery's network of 10 take its scale from 4.6 to
2.1. Each node is a dot with its name to its right, or else to its left, where it fits clear of the
other names and dots. With `links: 'arrow'`, each edge ends at its target's dot in an arrowhead,
shorter where the dots are closer than its length, and the two edges that join the same nodes both ways
bow apart, each to its own side, so that neither hides the other. An arrow between dots that touch
draws nothing but keeps its tooltip.

A tangled tree puts each node in a level by its longest path from a root, a node no edge reaches, so an
edge can skip levels, and draws a node of several parents once, with an edge from each. An edge of 0
draws nothing, so it places nothing either: the levels follow the edges above 0, where a sankey's
columns count every edge, as d3-sankey's do. The levels are evenly spaced along `direction`, the last
keeping room at the end for its names. Within each level the nodes are ordered by 12 sweeps,
alternately down the levels, each node placed at the mean of its parents' places, and up them, at the
mean of its children's, keeping the order with the fewest crossings seen, the given order included: a
crossing is two edges between the same two adjacent levels whose ends lie in opposite orders, so an
edge that skips a level is not counted. Where such an edge would pass within 12 units of a node of a
level between, it bends aside, away from that node: by 36 units for each level it skips, so that a
longer edge arcs over a shorter one, and at most two thirds of the least room between the nodes of the
levels it spans, so that at its middle it passes halfway between two nodes. Where nodes lie under
16 units apart, the widest edges cannot pass between them, and a bent edge can still pass close to a
node away from its middle or cross other edges. The sweeps set the order only: each level spreads its
nodes evenly across the flow, so a child need not sit in line with its parent. Each node is a short
stroke across the flow with its name after it, level with it across a flow that runs right or left and
centred below or above it across one that runs down or up. Names are written over the edges, which can
pass under them. Where the levels lie closer than a name needs, the name is left to its tooltip: on an
800 × 600 chart flowing right, a chain writes all its names to 20 levels, 7 of 30 at 30 and only its
last from 40, and its strokes touch from about 190 levels.

## Word clouds

A `wordCloud` series writes words round the middle of the plot, each at a font size in proportion to
its value, none crossing another. Its `data` lists 1 to 300 words (placing them has a budget: see
[errors and limits](#errors-and-limits)), each with a `name`, the word, written whole and never split,
at most 100 characters and unique among the words; a `value` from 0 to 10¹⁵, at least one above 0; and
optionally a `color` and a `group` of at most 100 characters. A chart holds one word cloud and no axes.

```js
const spec = {
  width: 640,
  height: 420,
  series: [{
    type: 'wordCloud',
    name: 'Other',
    fontSizes: [14, 64],
    data: [
      { name: 'bus', value: 62, group: 'public' },
      { name: 'bike', value: 48, group: 'active' },
      { name: 'car', value: 40 },
      { name: 'tram', value: 26, group: 'public' },
      { name: 'walk', value: 44, group: 'active' },
    ],
  }],
};
```

`fontSizes` gives the sizes, in units, of the least and the greatest value above 0, each from 1 to 200,
the smaller first: 12 and 48 by default. The values between are written at sizes in proportion between
them, and where every value above 0 is the same, every word is written at the larger. A
word of 0, such as `{ name: 'van', value: 0 }`, is not written: its tooltip, `van: 0`,
is all that is left of it. `angles` lists 1 to 12 angles in degrees clockwise, each from
−90 to 90, which the words take in turn, in their order in `data`: `[0]`, every word
level, by default; `[0, 90]` turns every other word a quarter turn clockwise, to read
downwards. `shape` is the outline the words fill: `rectangle`, the plot, by default, or `ellipse`, the
ellipse that fills the plot.

The words are placed largest first, words of one value in their order, each at the first point along a
spiral out from the middle of the plot where its rectangle, turned by its angle and grown on every side
by an eighth of its font size, crosses no word already placed, and where all four corners of the
rectangle lie inside the outline; words therefore keep apart by an eighth of each one's size or more,
about a space between two words of one size.

The spiral is stretched to the plot's shape, and a word tries it at 20,000 points spread evenly along
it, whatever the plot's size. In a rectangle the spiral reaches the plot's corners, so about a third of
its points lie past the plot's edges; the rest are about 6 units apart on an 800 × 600 chart, and an
ellipse's are about 4 units apart. On a larger chart they are further apart, and the words pack more
loosely. Where a word finds no point, every size is multiplied by 0.9 and the words are placed again
from the start, up to 10 times; no word shrinks below 6 units, nor below its own size where that is
less, and the shrinking stops sooner once no size can shrink further. A word that still finds no point
fails the chart, naming it, as this one-word cloud of `fontSizes: [60, 60]` on a 100 × 60 chart does:

```
Invalid chart: series[0].data[0] is "extraordinarily", which finds no room in the plot at 20.92 units, after 10 shrinks: give the chart more room, or fewer or smaller words
```

A word's place follows from the words, their sizes and angles and the plot alone: the chart's `seed`
changes no word's place. Its tooltip names it, its group where it has one, and its value:
`bus (public): 62`, or `car: 40`.

A word takes a `style` fill, the series' or else the chart's, as its legend swatch does, written as
given, a transparent one included; under a fill of `none`, it takes the style's `stroke` instead, as
the swatch's outline does. Otherwise a word takes its own `color`, written as given; else its group's
colour; else the series' `color`, or the series' palette colour.

Words carry no hatching, so a word cloud tells apart only the palette's seven colours, each darkened
for text to a contrast of at least 4.5:1 on white: `#9e6d00`, `#3c7da2`, `#008763`, `#0072b2`,
`#c35600`, `#a46186` and `#7f7923`, in that order. Darkened, they come closer together for readers with
colour blindness: simulated at full severity (Machado, Oliveira and Fernandes, 2009), the nearest pairs
are about 4 apart in CIELAB (CIE76 ΔE), against 16 or more for the palette's colours, as `#9e6d00` and
`#c35600` are for deuteranopia. A word's group is therefore written in its tooltip as well as shown by
its colour.

The legend lists the series, for the words in no group, then each group, where its first
word without a colour of its own names it, in those colours; a word with its own colour
adds no entry. The entries without a colour of their own take the seven colours in turn,
so an eighth needs a `color` on its words, and a group may not take the series' name.

Words are measured in the chart's font. A character the font lacks is measured as one em wide for each
of its parts the font lacks after Unicode normalisation, so up to three, and listed in the layout's
`missing`, and the viewer draws it in another font, whose width may differ: such a word's rectangle is
only as true as that guess, and the word may cross its neighbours.

## Chart options

| Option | Default | |
|---|---|---|
| `width`, `height` | required | 1 to 10,000 user units |
| `title` | none | drawn at the top, and the drawing's accessible name; cut short to fit, as below |
| `legend` | `top` with two or more entries or a colour axis, else `none` | `top`, `bottom`, `right` or `none`; `right` takes one column, which must fit the height; a legend with no entries, as where every word or grouped node has its own colour, draws nothing and takes no room |
| `seed` | 1 | a number, or a string of at most 100 characters; varies every stroke |
| `fontSize` | 12 | 1 to 200 units, for every label; the title is 4 units larger |
| `style` | none | core style options for every shape, under each series' own `style`, except that lines, the edges of areas, gridlines, axis lines, ticks and a gauge's track are never filled; `stroke` and `fill` are colours, as for `color`, and `strokeWidth` and `fillWeight` from 0 to 100; no `seed`: each mark gets its own from the chart `seed` |

Styles apply in layers: the palette colour, a series' `color` and a line's `dash` first, the
chart's `style` over them, and a series' own `style` over all of these. So
`style: { stroke: 'black' }` on the chart outlines every series in black.

A chart title, an axis title or a legend name too long for its room is cut short with "…" between
whole characters (see `fitText` in `@borrowdale/text`): the chart title to the chart's width, an
axis title to the length of the plot, a label below the plot to twice the way from its tick to the
nearer side of the chart, a legend name to the width of a legend row, or half the chart's width for
a legend on the right. Tooltips and the drawing's accessible name keep the whole text. Where not even
"…" fits, it is an error naming the text's place in the spec.

The font is not part of the spec, since a spec may come from anyone: pass a `@borrowdale/text` font
as `layoutChart(spec, { font })`. It defaults to Excalifont.

Colours come from the Okabe–Ito palette, which stays distinct with the common forms of colour
blindness. Its seven colours come round four times, each time with a new hachure angle, so its 28
pairs never look alike where they fill; a line carries no hatching, so an eighth line repeats the
first's colour. They are never reused: a 29th series or slice needs its own `color`. A
series or slice with its own `color` keeps the first angle.

Each mark's strokes are seeded from the chart `seed`, its series and its category, so a bar keeps
its strokes when other data change.

What `@borrowdale/geo` draws its maps with is in `@borrowdale/charts/internal`. It is not public API and can
change in any release.

## Several charts in one figure

`layoutPanels` lays out a figure: 1 to 100 charts in a grid, each in a panel of its own. The plots of the panels in a
column, the areas inside their axes, start and end at the same x, and those in a row at the same y, whatever room their
labels take. It takes the same `{ font }` as `layoutChart`, and `{ drawings }` for
[finished drawings](#finished-drawings-in-a-figure) such as maps, and returns a layout for the same three renderers.

```js
import { layoutPanels, toSvgChart } from '@borrowdale/charts';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const figure = layoutPanels({
  width: 640,
  height: 420,
  title: 'A week in two shops',
  rows: [2, 1],
  share: { x: 'column' },
  panels: [
    {
      axes: { x: { type: 'band', categories: days }, y: { type: 'linear', title: 'Visits' } },
      series: [
        { type: 'line', name: 'North', data: [120, 132, 101, 134, 190] },
        { type: 'line', name: 'South', data: [220, 182, 191, 234, 290] },
      ],
    },
    {
      row: 1,
      axes: { x: { type: 'band', categories: days }, y: { type: 'linear', title: 'Sales', format: { suffix: 'k' } } },
      series: [
        { type: 'bar', name: 'North', data: [1.2, 1.4, 0.9, 1.5, 2.2] },
        { type: 'bar', name: 'South', data: [2.1, 1.7, 1.8, 2.4, 3.1] },
      ],
    },
  ],
});

const svg = toSvgChart(figure, { fontFiles: excalifontFiles });
```

This draws lines over bars for the same days. The days are written once, under the bars, and each shop has one colour
and one entry in the legend.

| Option | Default | |
|---|---|---|
| `width`, `height`, `title`, `legend`, `seed`, `fontSize`, `style` | as for a chart | for the whole figure: a panel takes no `width`, `height`, `seed` or `fontSize` of its own |
| `panels` | required | 1 to 100 panels, as below, with their [insets](#insets) counted |
| `columns`, `rows` | equal shares, for as many as the panels use | how the room left for the plots is divided between the columns, or the rows: 1 to 100 numbers, each 0.000001 to 1,000,000. With `rows: [3, 1]` the plots above are three times as high. A panel past the last one is an error |
| `gap` | 12 | the room between two panels, 0 to 1,000 units |
| `share` | none | `x`: `column` or `all`; `y`: `row` or `all`; `color`: `all`; see [shared scales](#shared-scales) |

A panel is a chart's `axes`, `view`, `annotations`, `colorAxis`, `series` and `style`, with these options of its own. Its
`style` lies over the figure's. Any chart can be a panel; one without a flat plot, such as a pie or a surface, fills its
cells. A panel can also hold a [finished drawing](#finished-drawings-in-a-figure), such as a map, in place of a chart.

| Option of a panel | Default | |
|---|---|---|
| `column`, `row` | 0 | where it starts, counted from 0 |
| `columnSpan`, `rowSpan` | 1 | how many columns and rows it takes |
| `title` | none | written above its plot, in the size of its labels, and cut short to the width of the plot |
| `legend` | its names are listed | only `none`: keeps its names out of the figure's legend, unless another panel lists them; its colour scale stays in it |
| `insets` | none | charts and finished drawings that stand on its plot; see [insets](#insets) |
| `drawing` | none | the name of a [finished drawing](#finished-drawings-in-a-figure), in place of a chart |

Two panels in one cell are an error, and an empty cell is not. A panel's strokes also depend on its place, so that
similar panels do not wobble alike; the panel at column 0, row 0 has the figure's `seed`.

### Shared scales

Without `share` every panel has scales and labels of its own. Panels that share an axis show one scale over the data of all
of them, so equal values stand at the same place in plots of the same length:

- `x: 'column'` for the panels that take exactly the same columns, and `y: 'row'` for those that take exactly the same rows;
- `all` for every panel with x and y axes. The ticks then suit the shortest of the plots.

A surface has its axes along a box, not on a plot, so it cannot share them. It is an error where it would share one with
another panel that has x and y axes: with `all` any of them, and otherwise one that takes exactly the same columns, for
`x`, or rows, for `y`.

A panel leaves out the labels, the tick marks and the title of a shared x axis if a panel below it shows them for the same
columns, and those of a shared y axis if a panel on its left shows them for the same rows. It keeps the line and the
gridlines. A `y2` axis is never shared: it has its own scale and labels in every panel.

`min`, `max`, `step`, `ticks`, `title`, `format` and `labelAngle` can be given in one of the panels, and then hold for all of
them. Given in several, they must be the same. `type`, `categories`, `weights`, `percent` and `baseline` must be the same in
every panel. `grid` and `hidden` are each panel's own. An error names both places:

```
Invalid chart: panels[1].axes.x.min is -5, but panels[0].axes.x.min is 0: they share one scale
```

`color: 'all'` gives all panels with series coloured by value one scale. An option of `colorAxis` can be given in one of
them, and then holds for all; given in several, it must be the same. Series whose values need different scales, such as a
horizon and a plain heatmap, cannot share one.

**Without `color: 'all'`, the same colour can stand for different values in two panels.** So where a figure with a legend has
several colour scales, each `colorAxis` needs a `title`. Bubble sizes and the lengths of arrows and spikes always follow the
values of their own panel, and cannot be compared between panels. The swatches of a colour scale are drawn in the figure's
`style`, not in that of the panel.

### Names and colours

A name, of a series or of anything else the legend lists, such as a slice, has one colour and hatching in every panel. It
stands in the legend once, drawn as in the first panel that lists it. A `color` given in one panel holds in all of them. Two
different ones are an error, as is a `style` whose `stroke` or `fill` for a name differs between panels. The palette's 28
pairs are for the whole figure. A word cloud writes a name in the text colour of the same hue, and there are seven of those:
a name of a word cloud that comes after the figure's first seven names without a `color` needs one.

### Insets

An inset stands on the plot of a panel: a close-up in an empty corner, or a small chart that adds a second view. It is
given as a panel is, without a place in the grid and without insets of its own, and says how much of the plot stays free
beside it. To put one on a single chart, make that chart the only panel of a figure:

```js
import { layoutPanels, toSvgChart } from '@borrowdale/charts';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

const visits = [40, 42, 41, 44, 43, 47, 46, 49, 52, 51, 58, 70, 91, 88, 97].map((count, day) => [day + 1, count]);
const figure = layoutPanels({
  width: 640,
  height: 400,
  title: 'Visits to a shop, day by day (illustrative)',
  legend: 'none',
  panels: [
    {
      axes: { x: { type: 'linear', title: 'Day' }, y: { type: 'linear', title: 'Visits' } },
      series: [{ type: 'xyLine', name: 'Visits', data: visits }],
      insets: [
        {
          right: 0.45,
          bottom: 0.45,
          title: 'The last five days',
          axes: { x: { type: 'linear' }, y: { type: 'linear' } },
          series: [{ type: 'xyLine', name: 'Visits', symbol: 'circle', data: visits.slice(-5) }],
        },
      ],
    },
  ],
});

const svg = toSvgChart(figure, { fontFiles: excalifontFiles });
```

| Option of an inset | Default | |
|---|---|---|
| `left`, `right`, `top`, `bottom` | 0.03 | the room kept free on that side, as a share of the plot's width or height, 0 to 1. Two of them put it in a corner: `{ right: 0.45, bottom: 0.45 }` is at the top left. Opposite sides must add up to less than 1. On a panel without a plot on x and y axes, such as a surface, they are shares of its box |
| `drawing` | none | the name of a [finished drawing](#finished-drawings-in-a-figure), in place of a chart |
| `covered` | `refuse` on a chart, `hide` on a finished drawing | what happens when it covers something of the panel: `refuse` is an error, `hide` allows it |

An inset stands on a white plate, which hides whatever is under it. It is cut off at the edge of the plate, so its strokes
hide nothing beside it, however wide they are. **An inset that covers data is an error**, which counts the marks and names
one:

```
Invalid chart: panels[0].insets[0] covers 12 marks of panels[0], such as "A: 6, 15": move it, or allow it with covered: "hide"
```

Marks count, and so do labels, arrows, regions, the links of a tree, the bands of a gauge and the lines from a slice to its
parts. The same parts of an earlier inset count too, and its title. Gridlines, the lines and ticks of axes, and `line` and
`band` annotations may be covered, as they run on beside the inset, but not their labels, such as those along the rim of
a gauge. An inset as wide or as high as the plot can hide the whole of a `line` or a `band` without an error: keep some
room free beside it, or give a `line` a `label`, which it may not cover.

A finished drawing is not checked unless you set `refuse`: every region of a map is a mark, and the figure cannot tell
which of them matter. `refuse` finds the marks and the texts of a finished drawing, and none of its arrows, regions,
links, bands or lines to parts.

The x and y scales of an inset are its own, whatever `share` says. With `share.color` it is on the colour scale of the
panels, so values of its own beyond theirs change the colours of all.

A name has one colour in the panels and the insets, and a `color` that an inset gives it holds in the panels too. An inset
changes the colour of no other name of the panels. The names that only insets have take their colours after those of all
panels, in the order of the insets. And a name of a panel that only an inset gives a `color` still counts among the 28
names of the palette, and among the seven of word clouds. The names of an inset stand in the legend, unless it has
`legend: 'none'`.

### Finished drawings in a figure

A panel or an inset can hold a drawing that a function of yours lays out, such as a map of
[`@borrowdale/geo`](../geo/README.md#a-map-in-a-figure), where a complete example is. The spec names the drawing with
`drawing: 'north'` in place of `series`, and `drawings` in the options is a `Map` that has the function by that name:
`new Map([['north', (box) => layoutMap({ ...map, ...box })]])`. Beside `drawing` go only a `title`, the options of its
place and, in a panel, `insets`.

Only the figure knows how much room a panel has, so each function is called once with a box, and returns a layout of
exactly that size:

| Field of the box | |
|---|---|
| `width`, `height` | the room that a plot has there, and 8 units more on each side: the padding that every chart and map keeps at its edges. So a drawing that fills its size inside that padding lines up with the plots beside it, above it and below it. A map keeps its proportions, in the middle of its room: it reaches the edges that cut the globe off, as most maps of a few countries do, and a map of the world leaves room free. A title or a legend of its own takes room from it: give the title to the panel |
| `fontSize` | that of the figure |
| `seed` | a number, from the figure's `seed` and the place of the drawing |

All four are fields of a chart's and of a map's spec, and the box will have no others, so that spreading it into a spec
replaces nothing else.

**A finished drawing keeps its own legend, colours and `style`.** The `style` of the figure does not reach it, and a chart's
fields, `legend` and `style` beside `drawing` are an error. The figure does not know which names a drawing shows, so the
same name can have one colour there and another in a chart: give both the same `color`, or the same `colorAxis`. Each
drawing stands in one place of a figure, so that a spec cannot multiply the work that your functions do. It has the limits
of the function that draws it, beside those of the figure.

A drawing that the options do not have, and a mistake in the spec of one, are errors at its place, such as
`panels[1].drawing`. A layout of another size, or in another font than the figure's, and anything but a layout is a plain
`Error`: that is a mistake of the code, not of the spec.

### Limits of a figure

All panels and insets of a figure together have these limits of one chart: 100,000 data points; the budgets of drawing
work, of placing words, of dividing Voronoi treemaps, of filling in fields and of tracing contours; and the most data
labels, text, and colours and dashes. About 5,000 dots of any size use up the drawing work. The axes of all panels and
insets list at most 10,000 categories and ticks together, as measuring their labels is work that no budget sees: 100
panels with 10,000 labels of 100 characters were laid out within 0.6 seconds of processor time in Node 24. The ticks that
a `step` makes count too, on the x and y axes of flat charts that show their labels.

The networks of a figure have at most 7,500 nodes together, as many as 25 of the largest: how a network is laid out is
work that no budget sees either, up to 0.7 milliseconds a node in Node 24, however the nodes are joined.

The other [limits of a chart](#errors-and-limits) hold for each panel and inset, such as 100 series, 300 words and 300 nodes of a
network. A figure can use up several limits at once, and so take longer than any one chart: the slowest found fills in,
traces and divides as much as it may in insets over slanted lines, beside a word cloud, 25 networks and 71 timelines of
1,000 ticks. It took 15 to 20 seconds of processor time in Node 24, where the slowest chart took 5 to 7.

Finding what insets cover has a limit too, which no single chart needs: 30,000,000 outlines and curves tried. Each inset
tries those of its panel and of the insets before it, and a curve that comes near it again for each part that the curve is
halved into. Past the limit a figure throws `Drawing too complex (more than 30000000 outlines and curves tried to find what insets cover)`. With 99
insets, a line of 99,000 points stays below it, unless most of it runs slantwise past the insets. In Node 24 the search
took about 0.4 seconds of processor time over 3,000 dots, 0.7 over a line of 50,000 points, 1.4 over one of 99,000, and
1.7 until the limit stopped it. `covered: 'hide'` leaves it out.

If you draw figures from people you do not trust, limit the number of panels and insets too.

## Rendering

| Function | Output | Needs |
|---|---|---|
| `toSvgChart(layout, { fontFiles? })` | complete `<svg>` string | nothing (SSR-safe) |
| `appendChart(parent, layout)` | appends an `<svg>` element and returns it | a DOM |
| `drawChart(context2d, layout)` | draws into a canvas | `Path2D`, and the font loaded |

A layout's `width`, `height`, `title`, `family`, `labels` and `missing` are as described here; its
`nodes`, what the renderers draw, can change in any release, so draw a layout with the same version
of `@borrowdale/charts` that made it. Code of your own that walks the nodes has to step into those that hold others:
`mark`, `clip` and `group`, which moves the nodes of a panel by its `x` and `y`. The renderers draw a layout as it is and
do not check it again, so draw only layouts that `layoutChart` or `layoutPanels` returned. The type declarations refer to DOM types (`Element`,
`SVGSVGElement`, `CanvasRenderingContext2D`), so TypeScript projects need `"dom"` in
`compilerOptions.lib`, even when they only render on the server.

`drawChart` restores the canvas's state even if drawing throws, as it does when the font has not
loaded. The error still reaches you, and anything already drawn stays.

The options of `layoutChart`, of `layoutPanels` and of the three renderers reject a name they do not take
(`Unknown option: "fontfiles"`), as `@borrowdale/core` and `@borrowdale/text` do; an option set to
`undefined` counts as not set.

Labels are measured in the chart's font, so the viewer must draw them in it too. Pass `fontFiles`
to `toSvgChart` to embed the font files the chart's labels need, load the font with `loadFont`
before `drawChart` (which throws otherwise), or serve it to the page yourself. The `fontFiles` must
be the files of the font the chart was laid out in; `toSvgChart` throws otherwise. `layout.labels`
lists every label, for `fontFaceCss`; `layout.missing` lists any character the font does not cover.

In SVG and the DOM, each mark carries a `<title>`, which browsers show as a tooltip: a bar's series,
category and value; a point's series and values; a slice's name, value and share; a histogram bin's
series, edges and height; for other statistical marks, the series and what the mark shows, such as a
quartile's value or a cell's count; the range of values in a contour's band or in a raster's cell or run
of cells, and the level of a contour line, without a place; the range of values in a surface's cell or triangle and its
place on x and y, and the level of a contour on its floor; a vector's series, place, length and
direction; a polygon's series and its own name, if any; and the series name of a line, an area or a
radar. The drawing has `role="img"` and the chart title as its name. A canvas has neither.

## Errors and limits

Anything that cannot be drawn throws an error naming its place in the spec:

```
Invalid chart: series[2].data[5] must be a number from -1e15 to 1e15 or null, got "5"
Invalid chart: axes must be left out: a pie chart has no axes
Invalid chart: axes.y.max is 100, but the data reach 130
```

Unknown keys are errors too, so a misspelled option never goes unnoticed. Errors that
`@borrowdale/core` or `@borrowdale/text` raise for a series' `style`, a `dash` or a label are
passed on with the same prefix.

Each of these is an `InvalidChartError`, exported by the package, with the place as `path`
(`series[2].data[5]`) and the rest of the message as `problem`. The class and `path` are stable; the
wording of `problem`, and of every other message, is for people and can change in any release, so do
not match on it in code. In a figure of several charts, the place of anything in a panel starts with
the panel (`panels[1].series[2].data[5]`), or with the inset (`panels[1].insets[0].series[2]`), and a panel or an inset
too small for its parts is itself the place (`panels[1]`). A second place in the message that names no panel, such as `axes.x.categories`, is in
that same panel. A chart too small for its parts has no single place in the spec, so its `path` is
`''`, as is a legend too wide for its row where the spec leaves `legend` out:

```
Invalid chart: a 20 × 20 chart leaves no room for the plot after its title, legend and labels
```

Where a series' `maxLength` or `symbolSize` is what leaves the plot no room, the error names it if it can tell:
`series[1].symbolSize is 60, which leaves no room for the plot in an 80 × 80 chart`. Of several it names one.
Otherwise it is the general error above, as can happen where only several together leave no room. The default length
of vectors can take the room too, and is not named: give a smaller `maxLength`.

The budgets below throw a plain `Error`.

A chart holds at most 100 series, 1,000 categories and 100,000 data points in all, and values
within ±10¹⁵. Validation reserves each series' point count before copying its data and stops as
soon as the total exceeds the limit, without reading later series. A limit error reports the
count reached so far, not a count of unread data. A pie holds at most 1,000 slices, and a chart
at most 10 nested pies. A unit chart draws at most 2,000 units, and a parliament has at most 50 rows
of seats. A funnel's silhouette is at most 10,000 characters of path data. A Venn diagram shows 2 or 3 sets,
each more than a billionth of the largest, and draws a region of 3 sets within 5% of the whole
diagram's area of its size and at no less than a thousandth of its size, or fails. A Voronoi series
has at most 1,000 points, whose cells fit the drawing budget on an 800 × 600 and a 1600 × 1200
chart. A graph draws at most 100 nodes and 100 edges as a sankey, 100 nodes and 150 edges as a chord
diagram, 500 nodes and 400 edges as an arc diagram, and 300 nodes and 600 edges as a network or a
tangled tree, each node and edge counting as a data point.
The edges, and the nodes, are counted before they are read, and a node found as an edge's end is
counted where the edge first names it. Measured with the default options on an 800 × 600 and a
1600 × 1200 chart, with seeds 1 to 10, the densest graphs of several shapes up to these limits fit the
drawing budget, with room to spare: a sankey's bands all crossing between two columns of 50 nodes
first fail at 135 edges, a chord diagram's ribbons, each node sending to its next 10, at 200, and an
arc diagram's arcs across nearly the whole line, between 300 nodes, fit at 484. A sankey's bands all
of one value, each wide enough to hatch, fit too. Hatching depends on each mark's exact shape, so a
graph below a limit can still reach the drawing budget. Laid out and written as SVG, the densest of
each of those three displays took at most 80 ms in Node 24 and 70 ms in Chromium, Firefox and WebKit,
the slowest of 5 runs at each size. A network's limit is set by time instead: its densest shape fits
the budget to 1,500 nodes, and the layout of a network of 300 nodes, its force layout's 300 ticks run
before the budget counts a stroke, took at most 273 ms in Node 24, Chromium, Firefox and WebKit. A
tangled tree's limit matches the network's: its densest shapes fit the budget to 1,000 nodes, and a
wide fan of 300 nodes, two full levels of 150 joined by 600 edges, the most pairs for its crossing
count, and 20 levels with 315 edges skipping 9 to 13 of them took at most 35 ms. A hierarchy has at
most 2,000 nodes and 10 levels below its root; the limits are checked as each list of children is read,
before its entries are. An edge bundling reads at most 450 edges, each counting as a data point,
counted before they are read. How many it draws is bounded by the drawing budget below, and depends on
which leaves the edges join, how many leaves there are and the chart's size. Measured with no
legend on two chains of a tree 10 levels deep, every edge running through the root along 21 nodes,
the leaves named 0, 1, 2 and so on: with 100 leaves to a chain and edge i joining leaf i mod 100
of one chain to leaf (7i + ⌊i/100⌋) mod 100 of the other, 609 edges fit on an 800 × 600 chart
and 507 on a 1600 × 1200 one, or 561 and 460 with `roughness: 0`. Taking instead each chain's
leaves from its ends inwards, and joining the kth leaf of each chain to the first k of the other
for k = 1, 2, 3 and so on, 522 and 422 fit, or 479 and 388; and with 990 leaves to a chain,
the most the node limit allows, 335 and 261, or 137 and 108. A larger chart fits fewer: 471 edges of
the first pairing at 2000 × 1500, 299 at 5000 × 5000 and 217 at 10,000 × 10,000. A legend,
which a tree of two or more branches shows by default, makes the plot smaller and changes
these counts: with it, 615 edges of the first pairing fit at 800 × 600. Laid out and written as SVG,
the slowest of 3 runs in Node 24, Chromium, Firefox and WebKit, 450 edges through the root, or among
1,960 leaves, took at most 121 ms with names of a few characters, and at most 309 ms with names
of 100 characters. A Voronoi treemap divides a parent among at most 100 children above 0, as each
round clips every cell by every other. Its rounds run before the drawing budget below counts a stroke:
20 branches of 98 leaves took 0.6 to 1.1 seconds in Node 24, measured at 800 × 600 and at 1600 × 1200.
The rounds have a budget of their own, 20 million pairs of cells, which is what one chart can take: only a
figure of several can pass it, and throws
`Drawing too complex (more than 20000000 pairs of cells compared for Voronoi treemaps)`.
Each node's values add up to 0 or to at least 1e-300, and a packed tree's largest value is at least
1e-12, as circles are packed to within 1e-9: scale smaller values up, as only their proportions are
drawn. The layouts work to d3-hierarchy's absolute tolerances, so values far below 1 are laid out less
exactly: packed leaves near 1e-21 can be drawn outside their parent where there is no padding, and a
squarified treemap near 1e-200 collapses into one strip at any padding. Values scaled nearer 1 are
drawn truly. The drawing budget below can be reached first where a tree has many thin marks, and how
soon depends on their shape and direction, so take these as a guide. Measured with the default options
on 20 branches of equal leaf counts, adding a leaf to each branch until the first layout that does not
fit, with every node drawn: a sunburst fits 1,061 nodes on an 800 × 600 chart and 581 on a 1600 × 1200
one, an icicle 941 and 441 running down and 561 and 261 running right, and a treemap, circle packing
and a Voronoi treemap 1,981, 98 leaves a branch, at both sizes. A tree running right fits 1,981 nodes
on the smaller chart and 1,721 on the larger, a radial tree 1,981 and 1,821, and an indented tree and a
word tree 1,981 at both sizes: a larger chart draws longer links, of more strokes. These counts are for
the default `roughness`; with `roughness: 0` a tree and a radial tree reach the budget sooner, at about
70% to 85% of them, and an indented tree and a word tree still fit 1,981. A count past the first
failure can fit again, as hatching depends on each mark's exact shape. A word cloud places at
most 300 words and takes at most 12 angles, each list counted before it is read. Its placing runs
before the drawing budget below counts a stroke, and its words draw none. Laid out and written
as SVG, the slowest of 3 runs in Node 24, Chromium, Firefox and WebKit, 300 words took at most
317 ms on an 800 × 600 chart, upright, at four angles or in an ellipse, and at most 230 ms on a
1600 × 1200 one, at sizes up to 30 to 120 units; at sizes that shrink 10 times and still fail, on
the 800 × 600 chart, they took at most 85 ms. Placing has a budget of its own, as it runs before
the drawing budget counts a stroke: it counts its steps over every round, each a point of the spiral
a word tries, a cell or word a check looks at (every placed word, for a check that falls back to
testing them all), or a cell or point a placed word is filed in, and past 200 million it throws
`Drawing too complex (more than 200000000 steps placing words)`. The slowest word clouds documented,
300 words of 100 characters, each a w, its number and an underscore, then m and w in turn, at 60 units
turned by 45, −45, 30, −30, 60 and −60 degrees in turn, in an ellipse on a 10,000 × 10,000
chart, and at 16 units turned by 45 and −45 degrees in turn in an ellipse on a 3000 × 2000 one, took
159 and 179 million steps (183 million with those two angles the other way round), and at most 1.3
and 1.2 seconds in Node 24, Chromium and WebKit and 2.0 and 1.7 in Firefox, a step about 5 to 13 ns.
Other mixes of words, sizes and angles cost up to about twice that a step, though
none of them reached the budget; the slowest word cloud found that the budget stopped
took about 1.5 times as long as the first of those two: at most 2.0 seconds in
Node 24, Chromium and WebKit, and at most 3.2 in Firefox. A Marimekko chart's narrowest
column is at least a millionth as wide as its widest. A hex heatmap's columns and rows are whole
numbers within ±100,000. A calendar counts one point per day of its range, reserved before any cell is
made, so a range of more than 100,000 days, about 273 years, is an error. The drawing budget below is
reached first. Measured from 1 January, on a 2000 × 10000 chart and on a 10000 × 10000 one, a calendar
with a value on every day draws at most 34,703 days, about 95 years, and one with a single value 46,913
days. A smaller chart runs out of room sooner: from 1 January, a 1200 × 800 chart holds 8,766 days, 24
years. A range of as many days starting on another day spans one more calendar year, and so holds
fewer. A gauge's dial holds as many bar rings as fit outside its hub. Titles and stack names hold at
most 1,000 characters, and names, categories and colours at most 100. All of a chart's strokes share
one budget of 400,000 units of drawing work, about a second at most, and a chart that needs more throws
`Drawing too complex (more than 400000 operations)`. On a 600 × 400 chart that is about 5,000 solid scatter
points of any `symbolSize`, about 1,900 circles or 1,600 squares of 60 units hatched for their
`dataLabels`, or about 550 full-height hachured bars; solid bars stay within it up to the 1,000 categories,
and all 1,000 sessions of volume with `style: { fillStyle: 'solid' }`.
Straight and stepped lines cost the same for each point however they turn: 100 lines of 1,000 points
that swing the full height at every point fit, as do 66 such `step` lines. A `monotone` line costs more
the more it turns: some 18 such lines fit, and one that swings the full height fits only about 160
points. Data labels, image markers and the text marks of statistical charts (point-and-figure X and O,
flags and stem-and-leaf rows) draw no strokes, so the budget does not count them: a chart holds at most
10,000 of them together, and more throws
`Drawing too complex (more than 10000 data labels, text marks and images)`. The text of every
label, title and tooltip is counted as it is written, escapes included (a `"` is written as
`&quot;`, six characters): a chart holds at most 8,000,000 such characters, and more throws
`Drawing too complex (more than 8000000 characters of labels and tooltips)`. The colours and dash
lists that every drawn path repeats are counted the same way, up to 8,000,000 characters, past
which a chart throws `Drawing too complex (more than 8000000 characters of colours and dashes)`:
a series of many `segments`, each with a long colour and dash, reaches it. A gradient's `url(#…)`,
written in place of a path's colour, is not counted; the stroke budget bounds those paths. These
limits bound a chart's work and output; they do not make every chart small. 100 series of 1,000
interval marks, each with a short tooltip, already come to some 4 million characters of SVG. If you
draw specs from people you do not trust, set your own limits as well: on the size of the spec you
accept, the time a drawing may take, and the size of what it returns. Hachure fills are what costs
most: about 7 KB of SVG for a 40 × 300 bar, against 0.6 KB with `style: { fillStyle: 'solid' }`.

Stream graphs and bump charts take the chart's limits, and their stacking and ranking run before the
drawing budget above counts a stroke: a wiggle in time with the layers squared times the categories,
5 to 9 ms once warm, and under 20 ms on a first call, at 100 layers over 1,000 categories in Node
24. How many of their marks draw is bounded by that budget, and a stream whose layers reach past
±10¹⁵ on its baseline is an error. Measured with the default options and no legend, with values that
change from category to category and series to series: on an 800 × 600 chart a stream of 20 layers
draws 823 categories on a silhouette and all 1,000 on a wiggle, against 608 standing on 0, and of
100 layers 242 and 244, against 201; on a 1600 × 1200 chart, 437 and 600 against 321, and 94 and 94
against 69. A `monotone` curve costs far more: 74 and 81 categories of 20 layers on the smaller
chart, and 20 of 100. The bump curve costs more again: lines of the same values draw a half to a
quarter as many categories with it as with `monotone`. With every rank changing at every category,
10 bump lines draw 270 categories and 20 draw 123, and as bands 74 and 31, or 598 and 288 with
`curve: 'linear'`. Ranks that drift as a league table's do draw more: 20 teams draw 114 weeks as
lines and 39 as bands on an 800 × 600 chart, and 88 and 26 on a 1600 × 1200 one, so bands of a
38-week season fit the smaller chart only, and either with `curve: 'linear'`. Laid out and written
as SVG, the slowest of 3 runs in Node 24, Chromium, Firefox and WebKit, 100 layers over 1,000
categories reached the drawing budget within 233 ms on a silhouette or a wiggle, against 187 ms
standing on 0, and 100 bump series within 45 ms; 100 layers over 200 categories drew within 140 ms,
and a league of 20 teams over 38 weeks within 5 ms as lines and 25 ms as bands.

Parallel charts take the chart's limits, and at most 12 dimensions. Each value of a row counts as a
data point, and a row with no values as 1, so a chart holds at most 100,000 values: 8,333 rows of 12
dimensions, or 50,000 of 2; a set's `count` is not a data point. Measured with the default options and
no legend, with values that change from row to row and dimension to dimension, rows of parallel
coordinates draw within the drawing budget up to those limits at every dimension count, on an 800 × 600
and a 1600 × 1200 chart. A value alone between `null`s is drawn as a dot: about 5,200 such dots fit,
873 rows of 12 dimensions with every other value `null` on an 800 × 600 chart and 870 on a 1600 × 1200
one, so a dot costs about as much as 38 straight segments of a row. Ribbons of parallel sets cost more,
by their length and, once wide enough to hatch, by their area. On 2 dimensions, the first of 28
categories and the second of 1,000, rows of count 1 where row i joins the first dimension's category i
mod 28 to the second's ⌊i / 28⌋, counting from 0, so that each ribbon joins a pair of its own, first
fail at 632 ribbons on an 800 × 600 chart and at 103 on a 1600 × 1200 one. Every combination of 12
dimensions of 2 categories, 4,096 rows, fits on charts up to 3000 × 2000, and of 8 dimensions on a
10,000 × 10,000 one, where 10 do not. Hatching depends on each ribbon's exact shape, so a chart below
these counts can still reach the budget. Rows whose categories are drawn uniformly at random, with a
fixed seed, every category equally likely, are the worst case, as nearly every combination then has a
ribbon: 1,000 such rows on 3 dimensions of 10 categories, 745 ribbons, reach the budget on an 800 × 600
chart, and 1,000 rows on 2 dimensions of 10, 100 ribbons, on a 1600 × 1200 one, while 500 rows on 4
dimensions of 4, 144 ribbons, draw at both sizes; the Titanic table of the gallery, 24 rows on 4
dimensions, makes 34 ribbons. Ribbons wide enough to hatch cost most: with `style: { fillStyle: 'solid'
}` both random-row charts that reach the budget draw, and fewer categories, fewer dimensions or a
smaller chart make fewer or narrower ribbons. Laid out and written as SVG, the slowest of 3 runs in
Node 24, Chromium, Firefox and WebKit, each browser case in a page of its own, at 800 × 600, 1600 ×
1200 and 10,000 × 10,000: 50,000 rows of 2 dimensions were laid out and written within 697 ms, and
8,333 rows of 12 within 422 ms. The slowest charts measured draw the most text: 50,000 rows of 2
dimensions, each row named in 100 characters, took up to 1,247 ms, and one row over 12 band dimensions
of 1,000 categories of 100 characters, in a font of size 1 on a 1000 × 10,000 chart where every label
is cut short, up to 1,493 ms. Charts that reach the drawing budget, as rows of 12 dimensions with every
other value `null`, 28,000 ribbons on 2 dimensions, or 8,333 rows of 12 dimensions as sets, or the
limit on tooltip text, as 8,333 rows of 12 whose series, rows and dimensions have names of 100
characters, stopped within 340 ms. The Titanic table of the gallery took at most 75 ms at 10,000 ×
10,000.

Contours and rasters take the chart's limits. Every crossing of a grid counts as a data point, a gap
too, and the crossings are counted before the values are read, so a grid holds at most 100,000: 316 by
316. A series' contours are drawn at no more than 100 levels. How much of a field draws is bounded by
the drawing budget. Measured with the default options, on square grids at 800 × 600 and 1600 × 1200: ten
levels of a smooth surface, MATLAB's `peaks`, fit up to the 316 by 316 grid as bands, and nine levels of
random values, the worst case, up to 46 by 46. Bands are outlined round every gap too: on an 800 × 600
chart, with gaps at random crossings, those of the smooth surface fit with about 0.5% of the 316 by 316
grid missing, or 5% of a 100 by 100 one. As lines, both fit with more. A raster of the same smooth
surface fits up to 285 by 285, or in five classes up to 316 by 316, and one of random values up to 190
by 190. Laid out and written as SVG, the slowest of 3 runs in Node 24, Chromium, Firefox and WebKit, at
800 × 600: ten bands of the 316 by 316 grid took at most 143 ms, and 91 contour lines 345 ms; the 285 by
285 raster 367 ms, and 5.5 MB; the density of 1,000 observations 35 ms with the default bandwidth, and
189 ms near the narrowest one allowed. Charts that reach the budget stopped within 1 second, the slowest
of them 100 levels of random values. Samples are filled in, and levels traced, before that budget counts
a stroke. Filling in takes a time set by how many samples there are and how many places they fill, with
either `interpolate`, hardly by how they lie. On a 1000 × 1000 chart, filled in to 300 columns and as
many rows, a raster of 2,000 samples drew within 234 ms; the most a chart can fill in, 100 contour
series of 999 samples each, drew within 7.2 seconds. That is 9 million places, which only a figure of
several charts can pass: it throws `Drawing too complex (more than 9000000 places filled in from samples)`.
Tracing has a budget of its own: for each band and
line it draws, and again for each level a filled contour writes, a series looks at every cell of its
field, and a cell on the edge of the values, beside a gap too, counts as 20 looks. Past 100 million
looks a chart throws `Drawing too complex (more than 100000000 cells traced for contours)`, reached
within 2 seconds.

Surfaces take the chart's limits, with grids of at most 100 by 100 and 2,000 samples. Every crossing of a grid
counts as a data point, a gap too. What the floor fills in and traces counts as it does for contours, at no more
than 100 levels. Measured on grids of 100 by 100 and on 2,000 samples, at 800 × 600, 1600 × 1200 and 10,000 ×
10,000: without contours on the floor every surface fits the drawing budget, with every line drawn. With them it
depends on how often a level crosses a cell. Smooth values fit. Random ones fit with every line and up to 14
levels, and with 19 levels at the default `meshLines` only. Of a chessboard of 0 and 1, 85 by 85 fit with every
line, and of a random mask of 0 and 3, 100 by 100 do not. Nor do random values with a `color` and every line on
a chart of 3,000 × 3,000, where z has more ticks. Laid out and written as SVG, the slowest of 3 runs in Node 24,
Chromium, Firefox and WebKit, at 800 × 600: 100 by 100 values of `peaks` took at most 204 ms, and 3.0 MB, or
with every line and the floor 277 ms, and 5.8 MB; random values with every line and the floor 539 ms, and 14.1
MB; 2,000 samples 99 ms, and 2.2 MB, or with the floor 144 ms, and 3.5 MB. Random values with 99 levels on the
floor reach the budget, and stopped within 700 ms. Each tooltip repeats the titles of x and y, so on a surface
of 100 by 100 two titles of 400 characters reach the limit on tooltip text.

A vector counts as one data point, and a polygon as one for each corner, those of its holes included. How many
draw is bounded by the drawing budget. Measured with the default options, on 800 × 600 and 1600 × 1200 charts:
66,600 arrows fit; 28,500 barbs of 65 knots, or 7,680 of 295; and 4,300 spikes of random heights, or 2,400 all of
the tallest. Of hexagons that fill the plot, each touching the next, 11,700 fit on the smaller chart and 5,100 on the
larger; with a hexagonal hole half as wide in each, 1,900 and 1,250, as a shape with holes costs more to draw. One
polygon can have 100,000 corners where they lie evenly round a circle. Where each lies up to a tenth nearer its centre,
at random, 36,000 fit on the smaller chart and 18,000 on the larger, or with a square hole 10,000 and 8,000. Laid out
and written as SVG at 800 × 600, the slowest of 3 runs in Node 24, Chromium, Firefox and WebKit, the most of each took
at most 1.3 seconds, and 1,000 arrows or barbs at most 62 ms. A chart that reaches the budget stopped within 1.1
seconds.

## Additional Cartesian marks

`interval` draws one `[from, to]` pair per category. Endpoints may descend; `null`
omits a category. It uses the same `axis` and horizontal/vertical orientation as a
bar. Its `display` is `bar` (default), `line`, `error` (stem and caps), or `point`.
`fromSymbol` and `toSymbol` add endpoint markers. `slotWidth` is a fraction of its slot,
0.05 to 1 (default 0.8). `overlay: true` puts it at the category centre instead of
reserving a grouped slot. Intervals do not stack automatically: supply their actual
endpoints when composing cumulative or overlapping marks.

```js
const series = [
  { type: 'interval', name: 'Change', data: [[2, 7], [8, 3]],
    display: 'line', fromSymbol: 'square', toSymbol: 'circle' },
];
```

Use `[0, value]` with `display: 'line'` and `toSymbol` for lollipops; use two markers
for dumbbells. Supply `[estimate - lowerError, estimate + upperError]` for error
bars, choosing equal errors for symmetric bars. A single endpoint marker on
`[value, value]` makes a Cleveland dot. `error` on equal endpoints makes a target
cap for a bullet chart.

`xyLine` takes `[x, y]` pairs, each read by the axis it is on, with `null` between runs. It
connects points in their given order, including descending x and loops, and needs two continuous
axes: `linear`, `time`, `log` or `sqrt`.
`symbol` adds markers, and `dash` controls the line. A lone point remains visible.
`xyArea` takes `[x, low, high]` intervals; x increases strictly within each run.
Use it for supplied confidence bands, with an `xyLine` for the estimate. Use a `relationship` series with `display: 'regression'` to fit a trend from observations.

### Symbols and labels

`symbol` on scatter, bubble, polar scatter, line, bump, `xyLine` and `voronoi` series, and on
distribution swarms and isotypes, supports `circle`, `square`, `diamond`, `triangle`, `cross`, `star`, `wye` and `tick`.
Swarms and isotypes take these geometric symbols only, not images. Point symbols fit
inside a six-unit square, and swarm and isotype markers in a seven-unit one unless `sizes` sets
them; bubble symbols keep the bubble's computed diameter.
The area of equally shaped bubbles remains proportional to their size value.
A tick is a vertical stroke. New symbol choices are also shown in point legends.

`symbolSize`, on scatter and polar scatter series, sets another square for their points, 2 to 60 units
across: small for many points, large for a few that matter or for an image. The axes keep room for the
points as for other marks (see [axes](#axes)), and the labels around a polar chart move out to clear larger
points; a `symbolSize` that leaves no room for the plot is an error. Points are solid, except that
points of more than 6 units in a series with `dataLabels` are hatched, as bubbles are, so that their values
can be read.

`dataLabels: true` adds values to bars, intervals, lines, numeric lines, scatter, bubbles, polar scatter
and heatmap cells, levels to contours, and labels to xRange items and timeline events; pies show slice
names and values. Defaults stay off. Labels use the relevant value-axis format where available, retain raw
values for percent bars, fit the plotting rectangle, and can overlap in dense charts. A contour's levels
are the exception: they are moved along their lines or left out rather than overlap (see
[contours](#contours)). Pie labels use each actual slice's offset and radius. A label that cannot fit even
with an ellipsis produces an error. This is explicit placement, not collision avoidance or an interactive
tooltip system.

Image markers use `symbol: { image: 'name' }` (or an endpoint symbol). Layout
contains only asset names and dimensions. Supply trusted assets to the renderer:

```js
const images = new Map([
  ['logo', { dataUrl: logoPngDataUrl, source: alreadyDecodedImage }],
]);
const svg = toSvgChart(layout, { images });
appendChart(parent, layout, { images });
drawChart(context, layout, { images });
```

`dataUrl` must be a base64 PNG, JPEG, GIF or WebP raster. SVG export needs only
those bytes; Canvas additionally needs the caller's preloaded `CanvasImageSource`.
The bytes and source must represent the same image. The package never fetches
URLs or decodes assets. Images fill the marker square; supply square assets to
preserve their proportions. Missing assets are rejected before rendering begins.
SVG output embeds each referenced raster once and positions it through references.

### Annotations

Cartesian `annotations` accept up to 100 entries. Coordinates are numbers on
linear, log and sqrt axes, ranks from 0.5 to 100.5 on a rank axis, times on time axes, and category
names on band axes. Numeric annotation coordinates
contribute to automatic domains, and values beyond fixed bounds are errors.
Bands on category axes extend between category centres.

```js
const annotations = [
  { type: 'line', axis: 'y', value: 20, label: 'Target' },
  { type: 'band', axis: 'x', from: 'Feb', to: 'Apr' },
  { type: 'region', from: ['Feb', 10], to: ['Apr', 15] },
  { type: 'arrow', from: ['Feb', 25], to: ['Apr', 20] },
  { type: 'label', at: ['Apr', 20], text: 'Reached' },
];
```

Line/band axes are `x`, `y` or `y2`. Region, arrow and label entries use `axis: 'y2'`
for their second coordinate when needed. `color` sets the shape paint; annotation
text keeps the chart's text ink, which is hard to read over the dark bands or
cells of a contour, raster or heatmap: give those paler `stops`. `layer` is `back` or `front`; bands and regions
start behind the grid, other annotations above the data. Labels stay inside the
plot. Polar, pie, gauge and timeline charts take no annotations.

### Widths, crossings and colours

Cartesian band axes accept `weights`, one positive relative width per category
(each from 0.000001 to 1000000). All category centres, marks, labels and annotations
use that allocation: this makes a variwide chart. `weights: 'stacks'` instead makes each category
as wide as the total of its stack, as a Marimekko or mosaic chart draws it: every series must be a
bar of one stack, shown as shares on a `percent` axis, and a category whose stack is less than a
millionth of the largest is an error. Bars and bar intervals accept
`shape: 'rounded'` or `'pyramid'`; rounded corners have a radius of at most six
units, and pyramids taper from their first endpoint to the second. A bar also accepts
`shape: 'pictorial'` with a `symbol`, a symbol name or `{ image }`: the symbol is repeated from the
bar's base, each as wide as the bar, and the last is cut at the value. Its legend entry shows the
symbol. A bar far longer than it is wide can need more symbols than the
[drawing budget](#errors-and-limits) allows, or, repeating an image, more than the 10,000 labels and
images a chart holds.

Weighted categories retain proportional bar widths with equal inner and outer gaps. Equal weights produce the same bands as omitted weights. Categorical line markers and value labels share their series tooltip group.

An `xyLine` can supply `segments`, one entry per adjacent pair of data slots.
Each entry is `null` or `{ color?, strokeWidth?, dash? }`; an edge touching a null point
is absent. Segment overrides take precedence over the series and chart style.
For threshold lines, insert the exact crossing as a point, then choose the colour
of each resulting segment. For endpoints `[x0,y0]`, `[x1,y1]`, the crossing of `t`
is `[x0 + (x1-x0)*(t-y0)/(y1-y0), t]` when `t` lies strictly between their values.

`gradient: { axis: 'x', stops: [{ offset: 0, color: '#0072b2' },
{ offset: 1, color: '#d55e00' }] }` gives a true continuous SVG/Canvas gradient.
Use `axis: 'y'` for bottom-to-top paint. There are 2–32 strictly increasing stops,
starting at 0 and ending at 1. The gradient covers the plot and replaces the
path's paints; separately added point markers retain their normal paints.
Stop colours must be 3, 4, 6 or 8-digit hex codes, so validation can reject
unsupported paints consistently before SVG or Canvas rendering.
When combining exported SVG strings in one document, pass a unique `idPrefix` to
`toSvgChart`. `appendChart` chooses an unused prefix in the destination document.

Automatic `appendChart` resource prefixes are reserved across documents within the loaded module, including detached and template-created charts. Allocation checks the destination root (including shadow roots) and owner document, and skips explicit prefixes already used by this module. Explicit prefixes remain caller-managed: use unique values when combining independently loaded library copies, exported strings, or unrelated SVG content after moving charts.

`widths`, one value from 0 to 100 per point slot, makes a tapered trail, with round
joins and caps. Increase widths along the route for a comet. Widths are in display
units, so they do not affect numeric domains. Gaps break the trail. Gradients can
colour a trail; `segments` cannot be combined with either `widths` or `gradient`.

An `xyArea` with `difference: { positive: '#009e73', negative: '#d55e00' }` permits
its two boundaries to cross. It inserts crossings and fills each side according
to whether the second boundary is above the first. A constant first boundary
makes a threshold area. Numeric paths and bands use straight segments; categorical
lines and range areas retain their existing curve options.

### Chart compositions

The repository's `apps/examples/cartesian-cases.json` contains 42 complete specs, among them a
Voronoi diagram's cells, its mesh, a Delaunay triangulation and two convex hulls, and last two
stream graphs, on a wiggle and on a silhouette, a bump chart drawn as lines and as bands, and the bills of
two penguin species as small points under each species' mean; run
`node apps/examples/cartesian.mjs` after building to render each one. Its
`apps/examples/time-cases.json` holds 12 more, rendered by `node apps/examples/time.mjs`: a time axis,
range bars, a Gantt chart, an x-range chart, an annotation chart, a cycle plot, a Marey chart, log and
square-root axes, and serpentine, spiral and polyline timelines. `apps/examples/statistical-cases.json`
holds 42 statistical and financial charts, rendered with the other chart kinds by
`npm run example:charts`. `apps/examples/grid-cases.json` holds 17 charts coloured by value, rendered
by `node apps/examples/grid.mjs`: heatmaps, a punch card, a correlation and a confusion matrix, a
hexagon heatmap, a tile map, warming stripes, a lasagna chart, a heat lane, polar and radar heatmaps,
a two-year and a date-range calendar, a short calendar across a month's end, a heatmap with long
category names, and horizon charts on a linear and a time axis.
`apps/examples/proportion-cases.json` holds 24 charts of parts, units, sets and words, rendered by
`node apps/examples/proportion.mjs`: a waffle, a parliament, pictogram rows, a segmented doughnut, a
pictorial bar, a Marimekko chart, five funnels, a pyramid, a funnel area, a pictorial stack, a pie of
pie, two liquid fills, two Venn diagrams of two and three sets, two Euler diagrams, one of
nested sets and one with a set apart, and three word clouds: one in groups, one at three angles
and one in an ellipse. `apps/examples/hierarchy-cases.json` holds 27 hierarchies, rendered by
`node apps/examples/hierarchy.mjs`: treemaps tiled each of the five ways, nested and cascaded; a
sunburst and a rounded half sunburst; an icicle down, an icicle to the right, and a flame graph;
circle packing and packed bubbles; a nested and a flat Voronoi treemap; trees running
right, down and up; a dendrogram; a radial tree and a half radial dendrogram; a phylogenetic
tree; an organisation chart; an indented tree; a word tree; and an edge bundling.
`apps/examples/graph-cases.json` holds 15 graphs, rendered by `node apps/examples/graph.mjs`: sankeys
flowing right, down, up and left, the last with its ends aligned and its values written; a chord
diagram of ribbons, one of arrows and one of lines; an arc diagram along a horizontal and a vertical
line; a network, one in two parts, one of arrows with its values written, and a force-directed tree;
and a tangled tree flowing right and one flowing down.
`apps/examples/parallel-cases.json` holds 2 charts, rendered by `node apps/examples/parallel.mjs`: the
Palmer penguins as parallel coordinates, and the Titanic's passengers and crew as parallel sets.
`apps/examples/field-cases.json` holds 14 charts, rendered by `node apps/examples/field.mjs`: a filled
contour map of the fells around Borrowdale, isobars over a temperature raster, contour lines and a raster
of the nearest value from the same 70 samples, the density of the Palmer penguins by species, arrows
showing how a pendulum's angle and speed change, the same fells as spikes, wind barbs along the pressure
as a low passes Boston, and a garden plan with a hole for its pond; and five surfaces: the fells again, soil
acidity from 70 samples, ripples in one colour, a lake's temperature through a year, and two hills in five classes.
`packages/charts/test/golden/panels.json` holds 6 figures of several charts, rendered by
`node apps/examples/panels.mjs`: prices over volume and an oscillator, a scatter with histograms along its
edges, a scatterplot matrix, cities on one scale, an overview that marks its detail, and a line with a
close-up of its last years in an inset. The same command renders the 2 figures with maps of
`packages/geo/test/golden/panels.json`: a map beside bars, and a chart with a globe that shows where.

| Chart | Preparation and composition |
|---|---|
| Slope | A categorical line over two categories, with symbols and labels |
| Waterfall | Starting at a running total, convert each signed change to `[total, total + change]`, then advance the total; a total/subtotal is `[0, total]` without advancing it |
| Stacked waterfall | Accumulate each step's components in their given order and overlay their interval series at the same category centre |
| Bullet/range bullet | Overlay qualitative interval bars at full width, the measured value/range at a narrower width, and an equal-endpoint error cap for the target |
| Pareto | Stable-sort nonnegative counts descending, then add a cumulative percentage line on `y2` with fixed 0–100 bounds and `format: { suffix: '%' }`; reject a zero total before dividing |
| Population pyramid | Horizontal signed bar stacks, negative for one population and positive for the other |
| Centred Likert | Centre the neutral interval on zero; place negative responses to its left and positive responses to its right, using overlaid interval series |
| Strip/barcode | Scatter points on a constant y, with circle or tick symbols |
| Index/change line | For a chosen nonzero base `b`, plot `100 * value / b` for an index, or `value - b` for absolute change; retain null gaps |
| Range bar | An `interval` series on a time value axis, one `[from, to]` per category |
| Annotation chart | An `xyLine` on a time `x` axis, with `line` annotations at the events and `label` annotations for their notes |
| Cycle plot | A linear `x` axis with `ticks` labelled by month at 0 to 11; each month's values over the years as one `xyLine` run around its tick, `null` between months, and each month's mean as a short dashed run |
| Marey chart | A time `x` axis and a linear `y` axis with `ticks` at each station's distance, labelled by its name; one `xyLine` per train through its times at the stations |
| Function plot | Sample the function into numeric `[x,y]` data outside the spec and draw an `xyLine` |

Apply the same category order to every composed series. Horizontal interval
charts put categories on y; vertical ones put categories on x. For a stacked
waterfall, component order is meaningful: opposite-signed components accumulate
sequentially rather than independently from zero.

## License

MIT. The tick steps are adapted from ISC-licensed code of d3-array, and the treemap, partition,
circle-packing, tidy tree and cluster layouts are ported from ISC-licensed d3-hierarchy. The
Delaunay triangulation is ported from ISC-licensed delaunator, with the exact orientation test of
robust-predicates, which is in the public domain, its edges and hull from ISC-licensed d3-delaunay,
polygon areas, centroids and containment from ISC-licensed d3-polygon, the Voronoi treemap's rounds
from BSD-3-Clause-licensed d3-voronoi-map, the sankey layout, which also lays out parallel sets,
from BSD-3-Clause-licensed d3-sankey,
the chord layout from ISC-licensed d3-chord, where a contour crosses a grid's cells from ISC-licensed
d3-contour, the network's force layout and its quadtree from
ISC-licensed d3-force and d3-quadtree, and the edge bundling's curve, the stream graphs' offsets
and the bump curve from ISC-licensed d3-shape; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
