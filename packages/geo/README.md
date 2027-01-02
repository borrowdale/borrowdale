# @borrowdale/geo

Hand-drawn maps for SVG and canvas: the regions of GeoJSON and TopoJSON files, laid flat in seven projections, a globe
among them, and plans drawn from SVG paths, such as the seats of a theatre. Colour their regions by one value or two, or
in groups, or draw each as large as a value. Put places on the map as dots, bubbles, spikes or small pies, join them with
routes or with flows as wide as a value, and show how many places lie where as hexagons or as density. The same map draws
the same strokes: every reference map is byte for byte alike in Node, Chromium, Firefox and WebKit.

```sh
npm install @borrowdale/geo @borrowdale/text
```

```js
import { writeFileSync } from 'node:fs';
import { layoutMap, toSvgChart } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

const layout = layoutMap({
  width: 440,
  height: 480,
  title: 'A globe, turned to Europe',
  map: countries,
  projection: { type: 'orthographic', rotate: [-19, -47] },
});
writeFileSync('globe.svg', toSvgChart(layout, { fontFiles: excalifontFiles }));
```

Save it as an ES module (`globe.mjs`) in the project the packages are installed in, and run it with Node.js 22 or
later. It writes `globe.svg`, a globe with 19° E, 47° N in the middle.

`layoutMap(spec, options?)` returns the same `ChartLayout` as `layoutChart` in
[`@borrowdale/charts`](../charts/README.md), and the same renderers draw it: `toSvgChart` for a string,
`appendChart` for the DOM and `drawChart` for a canvas. This package exports them too. `options.font` is the
font every text of the map is measured and drawn in, Excalifont by default.

## The spec

| Field | Type | Default | Meaning |
|---|---|---|---|
| `width`, `height` | 1 to 10,000 | required | The size of the drawing |
| `map` | GeoJSON, TopoJSON or a plan | required | The regions; see [maps](#maps) and [plans](#plans) |
| `object` | string, at most 100 characters | the only one | Which of a TopoJSON map's `objects` to draw |
| `key` | string, at most 100 characters | the feature's `id` | The property that holds a region's id |
| `nameKey` | string, at most 100 characters | `name`, then `NAME` | The property that holds a region's name |
| `projection` | `{ type, rotate?, parallels? }` | `equalEarth` | See [projections](#projections) |
| `fit` | `'sphere'`, `'map'` or a box | see below | What fills the drawing |
| `borders` | `'all'`, `'coast'`, `'none'` | `'all'` | Which outlines are drawn |
| `sphere` | boolean | `true` | Whether the edge of the globe is drawn, and the drawing's own edge where it cuts the globe |
| `graticule` | boolean or `{ step: [longitude, latitude] }` | `true` | Lines of longitude and latitude, every 10 degrees or every `step`, each 1 to 90 |
| `color` | colour | a pale green | The colour of land in no series. An error on a map whose regions show values |
| `series` | 1 to 100 series | none | What the map shows; see [regions by value and in groups](#regions-by-value-and-in-groups), [places](#places), [pies](#pies), [routes and flows](#routes-and-flows) and [hexagons and density](#hexagons-and-density) |
| `colorAxis` | as for a chart | from the values | How values become colours. Needs a `choropleth`, or a `cartogram` or a series of places or lines whose rows have a value, or a `hexbin` or a `density` |
| `sizeAxis` | `{ title?, format?, largest? }` | from the sizes | How sizes become bubbles, spikes, pies or flows; see [places](#places). Needs a `bubble`, a `spike` or a `flow` series, or a `pie` whose `area` is `'total'` |
| `legend` | `'top'`, `'bottom'`, `'right'`, `'none'` | see below | Where the legend stands. All but `'none'` need `series` |
| `labels` | `'none'`, `'name'`, `'value'` | `'none'`; on a plan `'name'` | What is written on the regions, where it fits. `'value'` needs a `choropleth`, a `bivariate` or a `cartogram` |
| `title`, `seed`, `fontSize`, `style` | as for a chart | as for a chart | See the [charts reference](../charts/README.md) |

`fit: 'sphere'` shows the whole globe, `'map'` the regions given, and `{ west, south, east, north }` a box in
degrees: `west` and `east` from -180 to 180 and not equal, `south` and `north` from -90 to 90, `north` above
`south`. A box whose `west` is above its `east` crosses the antimeridian. The default is `'map'` for a
`conicEqualArea` projection and `'sphere'` for the others. What lies outside the drawing is cut away.

A border two regions share is drawn once. `borders: 'coast'` draws only the outlines where a region meets no
other, which turns a map of countries into a map of coastlines.

`style` applies to everything the map draws. Its `fill` replaces `color`, the colours of groups, of places, of flows and
of the parts of pies, and that of a `cartogram` of sizes alone. Routes, and the outlines of bubbles, of flows at least 4
units wide, of dots wider than 8 and of the slices of pies, keep their colours: a `stroke` changes them. A `fillStyle`
other than `solid` hatches the regions. With coastlines only, hatching shows where the borders left out run.

A region's tooltip is its name, or its id when it has no name, then what it shows: its value, as in
`Hungary: 76.7 years`, its two values by their titles, "no value", or the name of its group. A region with neither a
name nor an id has no tooltip. Both are text on one line of at most 1,000 characters, or a number, and no two regions
may have the same id. A `key` or a `nameKey` that no region has is an error.

A graticule also has the equator and the meridians at 0°, 90° E, 90° W and 180°, whatever its step. Those meridians
run to the poles, and the others stop at 80° north and south. With `sphere: false`, a map of the world shows the
meridian at 180° on one side only.

A region's fill is seeded from the chart's `seed` and the region's id, and a border or a line of the graticule from where
it starts and how many positions it has. So a fill keeps its strokes when other regions change, and a border does while
it stays the same line: a coast is one line round all of its land, and changes with any of it. A region without an id is
seeded from its place in the list instead. A route or a flow is seeded from the name of its series and the places on its
way.

## Regions by value and in groups

```js
const layout = layoutMap({
  width: 480,
  height: 520,
  title: 'Life expectancy, 2024',
  map: countries,
  projection: { type: 'conicEqualArea', rotate: [-17, 0], parallels: [56, 68] },
  fit: { west: 4, south: 54, east: 32, north: 71.5 },
  borders: 'coast',
  labels: 'name',
  colorAxis: { type: 'linear', title: 'Years' },
  series: [{
    type: 'choropleth',
    name: 'Life expectancy',
    data: [['NOR', 83.2], ['SWE', 84.1], ['FIN', 82.3], ['DNK', 82.3], ['EST', 79.3], ['LVA', 76.4], ['LTU', 77.2]],
  }],
});
```

It takes the place of `layout` in the example at the top. The values are the World Bank's, in years
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

Releases add series types, so code that switches over them needs a default branch:

| `type` | `data` | Draws |
|---|---|---|
| `choropleth` | `[id, value]` rows; `null` for no value | Each region in the colour of its value, on the colour axis |
| `regions` | ids | A group of regions in one colour, hatched over a pale tint of it, with its name in the legend |
| `bivariate` | `[id, x, y]` rows; `null` for no value | Each region in the colour of two values; see [two values on a region](#two-values-on-a-region) |
| `cartogram` | `[id, size]` or `[id, size, value]` rows; `null` for none | Each region as large as its size; see [regions as large as a value](#regions-as-large-as-a-value) |
| `points` | rows of a place | A dot on each place; see [places](#places) |
| `bubble`, `spike` | rows of a place and its `size` | A circle on each place whose area follows its size, or a spike whose height does; see [places](#places) |
| `pie` | rows of a place and its `values` | A small pie on each place; see [pies](#pies) |
| `route`, `flow` | rows of a line, from one place to another | A line between two places, or a band as wide as its size; see [routes and flows](#routes-and-flows) |
| `hexbin`, `density` | rows of a place | How many places lie where; see [hexagons and density](#hexagons-and-density) |

Every series has a `name` of at most 100 characters, unique in the map, and may have a `style`, over the map's. On a
series of regions it takes no `stroke`: outlines are drawn in the style of the map. The name of a `choropleth` is not
shown: say what the values are in `colorAxis.title`. Nor is that of a `bivariate` series, whose values have a title
each, or of a `cartogram` or a series of places or lines whose rows have a value, or of a `hexbin` or a `density`, or of
a `pie`, whose parts are named instead. That of a `cartogram` of sizes alone is in the legend, where you ask for one.
The series of a map have at most 100,000 rows in all.

A `regions` series may have a `color`. Without one it takes the next of the palette's 28 pairs of colour and hatching,
and a 29th such group is an error. Series of [places](#places), the parts of [pies](#pies), and [routes and
flows](#routes-and-flows) take from the same 28, after the groups. A `fillStyle` of `solid` fills a group flat. The tint
is left out where the colour is not a hex code.

- **A row finds its region by the region's id,** as text: `1` and `'1'` are the same. An id that no region has is an
  error that names the row: that is `unmatched: 'refuse'`, the default. For a table that covers more than the map does,
  `unmatched: 'leave-out'` leaves such rows out.
- **A region stands in one series of regions at most,** and once in it.
- **No value is drawn as such.** On a map with a `choropleth` or a `bivariate` series, a region with `null`, or in no
  series of regions, is hatched in grey, and the legend shows it where such a region is in view. A `cartogram` leaves a
  region without a size blank. On these three the land's `color` is an error. Zero is a value. On any other map, such as
  one of groups, of places, of lines or of hexagons, a region in no group keeps the land's `color`.
- **The colour axis** is that of charts, with its scales, classes, schemes and formats: see
  [colour by value](../charts/README.md#colour-by-value). Every `choropleth` of a map shares it.
- **Where values colour regions, places, lines, hexagons or a density,** a `fill` in the map's `style` or in that of the
  series would hide the colours, and is an error. So is a `color` on the series. A `spike` or a `route` coloured by
  value and a `density` in lines show the colour in their lines: there a `stroke` in either `style` is an error too.
- **The legend** stands on the `right` by default with a `bivariate`, a `bubble`, a `spike` or a `flow` series or pies
  by their total, unless a colour axis beside these, with its title, is wider than half the drawing, which is all it has
  there. Otherwise it stands at the `top` where there is a colour axis, or two or more names to show: of groups, of
  series of places or lines, or of the parts of pies. Without these it is left out. The map takes the room it leaves. To
  put the SVG strings of several maps into one document, give each its own `idPrefix` in `toSvgChart`, or their colour
  ramps all show the colours of the first.
- **`labels`** writes on each region its name, or its id where it has no name; or its value, or both of its values
  without their titles, in the format of the tooltips. A label stands in the middle of the region's largest area, or at
  the nearest of some 500 places tried across it, clear of the region's borders and of the holes in it. It is left out
  where none of them has room: on a world map 800 units wide, most countries are too small. It is white on a dark
  colour, and stands on a white plate over hatching and over a colour that is not a hex code. Labels are never cut
  short.
- **Regions should not overlap.** On any map but a `cartogram`, a label looks at its own region alone, so a region drawn
  over it can cover it. Cut a country that lies inside another out of the one around it, as a hole.

Not every reader can tell the colours apart: give the values in a table beside the map too.

### Two values on a region

```js
const layout = layoutMap({
  width: 520,
  height: 520,
  title: 'South America, 2024',
  map: countries,
  projection: { type: 'azimuthalEqualArea', rotate: [60, 20] },
  fit: { west: -82, south: -56, east: -34, north: 13 },
  borders: 'coast',
  graticule: false,
  series: [{
    type: 'bivariate',
    name: 'Life expectancy and GDP',
    x: { title: 'Life expectancy', format: { suffix: ' years' } },
    y: { title: 'GDP per person', format: { prefix: '$' } },
    data: [
      ['ARG', 77.5, 13981], ['BOL', 68.7, 4421], ['BRA', 76, 10311], ['CHL', 81.4, 16659],
      ['COL', 77.9, 7951], ['ECU', 77.6, 6827], ['GUY', 70.3, 29675], ['PER', 77.9, 8526],
      ['PRY', 74, 6457], ['SUR', 73.8, 6705], ['URY', 78.3, 24308], ['VEN', 72.7, 4244],
    ],
  }],
});
```

It too takes the place of `layout` in the example at the top. The values are the World Bank's
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)): Brazil's tooltip says
`Brazil: Life expectancy 76 years, GDP per person $10,311`.

`x` and `y` each fall into three classes, which makes nine colours. The legend shows them as a square: `x` grows to the
right, and `y` upwards.

| Field of `x` and `y` | Type | Default | Meaning |
|---|---|---|---|
| `title` | string, at most 100 characters | required | What the value is, in the legend and in tooltips |
| `breaks` | 2 rising numbers | thirds | What divides the three classes. A value equal to a break is in the class above it |
| `format` | as for an axis | plain numbers | How the value is written in tooltips, labels and the legend |

- **Without `breaks`** each class holds about a third of the regions that have both values. Fewer than three different
  values are an error, and so are equal ones that leave a class empty: give `breaks`. The legend writes these breaks
  rounded, so a value close to one can seem to be in the wrong class. Two that it would write alike are an error too:
  give more `decimals` in the `format`. Where no region has both values, every region is drawn as one with no value, and
  the square stands without breaks.
- **`colors`** replaces the nine colours: three for the lowest class of `y`, from low to high in `x`, then three for the
  middle class, then three for the highest. The default ones stay apart in the common forms of colour blindness, and
  grow darker as both values grow.
- **A region without one of the two values** is drawn as one with no value.
- **One such series a map,** with groups beside it if you like, but no `choropleth`: the colours of two scales on one
  map could not be told apart.

### Regions as large as a value

```js
const layout = layoutMap({
  width: 480,
  height: 560,
  title: 'South America by people',
  map: countries,
  projection: { type: 'azimuthalEqualArea', rotate: [60, 20] },
  fit: { west: -82, south: -56, east: -34, north: 13 },
  borders: 'coast',
  graticule: false,
  colorAxis: { type: 'linear', title: 'Life expectancy', format: { suffix: ' years' } },
  series: [{
    type: 'cartogram',
    name: 'People',
    size: { title: 'People' },
    data: [
      ['ARG', 45851378, 77.5], ['BOL', 12581843, 68.7], ['BRA', 212812405, 76], ['CHL', 19859921, 81.4],
      ['COL', 53425635, 77.9], ['ECU', 18289896, 77.6], ['GUY', 835986, 70.3], ['PER', 34576665, 77.9],
      ['PRY', 7013078, 74], ['SUR', 639850, 73.8], ['URY', 3384688, 78.3], ['VEN', 28516896, 72.7],
    ],
  }],
});
```

It takes the place of `layout` in the example at the top. The values are the World Bank's, people in 2025 and life
expectancy in 2024 ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

A large country with few people fills a map coloured by value. A `cartogram` shrinks each region where it lies, until
its area stands in proportion to its size: twice the people, twice the area. The region with the most to show for its
area, here Ecuador, keeps its full area, and the others shrink from theirs. The land under them stays blank, with its
borders pale.

- **Colours:** with `[id, size]` rows the regions have one colour, the palette's first or the series' `color`. With
  `[id, size, value]` rows the value colours them through the [colour axis](../charts/README.md#colour-by-value). Then
  `size.title` is required, as tooltips name both: `Brazil: People 212,812,405, Life expectancy 76 years`.
- **`size.format`** says how sizes are written, as the `format` of an axis does.
- **No size, or one of 0,** leaves a region blank. Its tooltip says so. One with a size but no value is hatched in grey.
- **`borders`** says which borders of the land are drawn. Each region as large as its size has an outline of its own.
- **A series of its own:** no other can stand on the map beside it.
- **Areas have to be in proportion,** so the projection is `equalEarth`, `azimuthalEqualArea` or `conicEqualArea`, or
  the map a [plan](#plans).
- **A continent works better than the world.** On a world map 800 units wide that sizes 170 countries by their people,
  100 are less than 3 units across, and one is too small to draw. On a map of Europe, one country is less than 3 units
  across, and none is too small to draw. The land under a region keeps its tooltip. One small region with a very large
  size makes all the others small: leave it out, or draw it on a map of its own. One of less than a quarter of a square
  unit on the drawing does not: it keeps its full area, and the others are not measured against it.
- **Regions can still overlap.** Each outline shrinks about the point inside it that keeps the most of it on itself. One
  that wraps round a much denser neighbour can cover much of it. On maps of countries by their people, Israel covers up
  to a quarter of Palestine, Senegal half of The Gambia, and South Africa nine tenths of Lesotho, which lies inside it.
  One partly in view can cover a neighbour altogether, as China does Mongolia. The region with the smaller size lies on
  top, so it can be seen. A label keeps clear of what lies on its region, and is left out where that leaves it no
  room.
- **A region partly in view** shrinks inside the part in view, by all of its area, and what finds no room there is cut
  away. On maps of a continent by its people, a third of the countries with a quarter to a half of their land in view
  lost more than a tenth of their area, and on maps of a smaller part of the world half or more. Choose a `fit` that
  holds the regions to be compared.
- **Each part of a region shrinks by itself,** by the same amount: islands stay where they are. A country that its file
  cuts in two, as at 180° of longitude, comes apart there. Outlines of one region should not cross: its area is then
  measured wrong.

## Places

```js
const layout = layoutMap({
  width: 560,
  height: 480,
  title: 'Capitals of central Europe',
  map: countries,
  projection: { type: 'azimuthalEqualArea', rotate: [-16, -49] },
  fit: { west: 8, south: 45, east: 24, north: 54 },
  borders: 'coast',
  graticule: false,
  sizeAxis: { title: 'People' },
  series: [{
    type: 'bubble',
    name: 'Capitals',
    labels: 'name',
    data: [
      { longitude: 13.41, latitude: 52.52, name: 'Berlin', size: 3426354 },
      { longitude: 21.01, latitude: 52.23, name: 'Warsaw', size: 1702139 },
      { longitude: 14.42, latitude: 50.09, name: 'Prague', size: 1165581 },
      { longitude: 16.37, latitude: 48.21, name: 'Vienna', size: 1691468 },
      { longitude: 19.04, latitude: 47.5, name: 'Budapest', size: 1741041 },
    ],
  }],
});
```

It takes the place of `layout` in the example at the top. The numbers of people are those of
[GeoNames](https://www.geonames.org/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

Three types of series show places: `points` as dots of one size, `bubble` as circles whose areas follow a `size`, and
`spike` as spikes whose heights do. Each row is an object:

| Field | Values | Meaning |
|---|---|---|
| `longitude`, `latitude` | -180 to 180, -90 to 90 | Where the place is, in degrees |
| `x`, `y` | numbers | On a [plan](#plans), in its units, in place of degrees |
| `id` | as in the map | A region: its mark stands in the middle of it, or at the place the row gives |
| `name` | string on one line, at most 1,000 characters, also as drawn: a few rare ones become three | For the tooltip and the label. Without one, or with an empty one, the region's name or its id |
| `size` | 0 or more, or `null` | Required for a `bubble` and a `spike`, and only for them. One of 0 or `null` is not drawn |
| `value` | number, or `null` | Colours the mark through the colour axis: in every row of the series or in none. `null` is drawn in grey |

- **In the middle of a region** means the centre of mass of its largest area, or a place well inside that area where the
  centre lies outside it or in a hole. For land round a pole it is the pole. It does not depend on what is in view. A region
  whose rings enclose nothing, such as an island that a coarse map has reduced to a line, has no middle, and its row is left
  out.
- **An id that the map does not have** is an error, as in any series. With `unmatched: 'leave-out'` such a row is left
  out, unless it gives a place of its own: then it is drawn, and called by its `id` where it has no `name`.
- **What is out of view is left out,** without an error. A country's mark is left out where its middle is out of view,
  though a part of the country is seen, as Russia on a map of Europe. Give such a row a place of its own:
  `{ id: 'RUS', longitude: 37.6, latitude: 55.8, size: … }`.
- **`sizeAxis`** is the scale of the sizes, one for the whole map, so that equal sizes are drawn equal in every series.
  `title` says what they are, and `format` how they are written, as the `format` of an axis does. The largest size in
  the data, whether it is in view or not, is drawn `largest` units wide or high, from 4 to 400. The default is an eighth
  of the drawing's shorter side and at most 40 for a bubble or a pie, a quarter of it and at most 80 for a spike, and a
  25th of it and at most 16 for a [flow](#routes-and-flows). Leave out rows that are out of view where they make the
  others small. Bubbles and spikes do not share a map.
- **The legend** shows three round sizes, without those that the `decimals` of the `format` would write as another
  number. It names a series with sizes only beside others: groups of regions, other series of places or lines, or a
  `bivariate`. For a series alone, or beside a `choropleth`, say in `sizeAxis.title` what the marks are. On the right it
  is one column: where a low drawing has no room for many names there, `legend: 'top'` puts them in rows.
- **A mark that reaches over the edge of the map** gets room beside it, clear of the title and the legend: the map is
  drawn smaller, with all that it shows, or moved where it has room on the other side. It gets no smaller than a third: a
  mark that would reach over even then is cut off.
- **`symbolSize`** says how wide the dots of a `points` series are, from 2 to 60 units, and 5 by default. Up to 8 they are
  filled, and hatched above that.
- **Larger bubbles lie under smaller ones.** Spikes further down the map lie over those further up, and dots lie on top
  of all other marks.
- **`labels`** writes beside each mark its `name`, or with `'value'` its size, its `value`, or both where a row has both.
  On dots without a `value` that is an error. Each stands on the first side with room, clear of the other marks, and the
  largest mark comes first. Beside [routes and flows](#routes-and-flows) a side that is clear of their ends comes before
  the others. One without room is left out. The default is `none`. Names of regions keep clear of bubbles, spikes and
  pies, but not of dots.
- **Colours:** each series takes the next of the palette's colours, or its `color`. With a `value` in its rows the
  [colour axis](../charts/README.md#colour-by-value) colours it. That axis serves series of one type at a time: values of
  places beside a `choropleth` are an error. A series of places without rows is not: beside values of another type it
  takes a colour of its own. With a size and a value, `sizeAxis.title` is required, as tooltips name both.
- **What they stand on:** regions by value, by two values or in groups, but not a `cartogram`.
- **Tooltips** give the name, then the size and the value: `Vienna: 1,691,468`. A bubble and a spike need a name, or an
  `id`. A dot without either is given by its place: `47.5° N, 19.04° E`.
- **How many fit:** on a world map 760 units wide about 15,000 dots, 2,000 bubbles or 40,000 spikes, before the limit on
  drawing work. The SVG of 10,000 dots is nearly 4 MB.

Give the values in a table beside the map too: a mark hidden by others has no tooltip to point at.

### Pies

```js
const layout = layoutMap({
  width: 560,
  height: 460,
  title: 'People by age, 2025',
  map: countries,
  projection: { type: 'azimuthalEqualArea', rotate: [-108, -20] },
  fit: { west: 66, south: -10, east: 148, north: 50 },
  borders: 'coast',
  graticule: false,
  series: [{
    type: 'pie',
    name: 'Ages',
    parts: [{ name: 'Under 15' }, { name: '15 to 64' }, { name: '65 and over' }],
    symbolSize: 44,
    labels: 'name',
    data: [
      { id: 'CHN', values: [15.4, 69.7, 14.9] },
      { id: 'IDN', values: [24.2, 68.3, 7.5] },
      { id: 'IND', values: [24.2, 68.4, 7.4] },
      { id: 'JPN', values: [11.2, 58.8, 30] },
      { id: 'MNG', values: [31.6, 63, 5.4] },
      { id: 'PHL', values: [27.1, 67.2, 5.7] },
      { id: 'THA', values: [14.4, 69.6, 16] },
    ],
  }],
});
```

It takes the place of `layout` in the example at the top. The values are the World Bank's, in percent of the people of 2025
([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

A `pie` series draws a small pie on each place. `parts` names what they are divided into: 2 to 12, each with a `color` if
wanted, and each in the legend. A row is a [place](#places) with a `name` or an `id`, and `values`: one for each part, in
their order, 0 or more, or `null`. A pie is not drawn where all its values are 0, or where one of them or `values` itself is
`null`, as the shares of its parts are then not known.

- **Slices** run from the top clockwise. Each has a tooltip with its share: `India, Under 15: 24.2%`.
- **`area`** is `'same'` for pies of one size, `symbolSize` units wide: from 10 to 200, and 30 by default. With
  `'total'` their areas follow the totals of their values, on the size axis. `sizeAxis.largest` then says how wide the
  largest is, and a `symbolSize` is an error. The legend shows their sizes, and tooltips give the total:
  `India, Under 15: 24.2% of 1,463,865,525`. `labels: 'value'` writes the total beside each pie, and needs this `area`.
- **Pies and bubbles are drawn from the largest to the smallest,** so that a small one lies on a large one. Pies by their
  total do not share a map with bubbles or spikes, as one size axis would serve both.
- **One such series a map,** as the legend could not tell the parts of two apart. Its `name` is not shown: the legend names
  the parts.
- **Use few parts.** More than three are hard to compare in a small pie. About 500 pies of three parts fit on a world map
  760 units wide, before the limit on drawing work.

## Routes and flows

```js
const budapest = { longitude: 19.04, latitude: 47.5, name: 'Budapest' };
const singapore = { longitude: 103.85, latitude: 1.29, name: 'Singapore' };
const sydney = { longitude: 151.21, latitude: -33.87, name: 'Sydney' };
const newYork = { longitude: -74.01, latitude: 40.71, name: 'New York' };
const layout = layoutMap({
  width: 800,
  height: 440,
  title: 'Two routes from Budapest',
  map: countries,
  borders: 'coast',
  legend: 'none',
  series: [
    {
      type: 'route',
      name: 'Ways',
      links: 'arrow',
      data: [
        { from: budapest, to: newYork },
        { from: budapest, via: [singapore], to: sydney },
      ],
    },
    { type: 'points', name: 'Cities', labels: 'name', data: [budapest, singapore, sydney, newYork] },
  ],
});
```

It takes the place of `layout` in the example at the top. The coordinates are those of
[GeoNames](https://www.geonames.org/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

Two types of series join places with lines: `route` as thin lines, and `flow` as bands whose widths follow a `size`. They
do not mark the places or write their names: a series of [places](#places) beside them does, as the `points` above. Each
row is an object:

| Field | Values | Meaning |
|---|---|---|
| `from`, `to` | a place, as a row of [`points`](#places) gives one, without a `value` | Where the line starts and where it ends: at its own place, or in the middle of a region |
| `via` | at most 1,000 such places | The stops on its way, in order. Each counts as one of the 100,000 rows that a map may have |
| `name` | string on one line, as of a place | For the tooltip and the label. Without one, or with an empty one, both ends: `Budapest to Sydney` |
| `size` | 0 or more, or `null` | Required for a `flow`, and only for it. One of 0 or `null` is not drawn |
| `value` | number, or `null` | Colours the line through the colour axis: in every row of the series or in none. `null` is drawn in grey |

| Option | Values | Default | Meaning |
|---|---|---|---|
| `links` | `'line'`, `'arrow'` | `'line'` for a `route`, `'arrow'` for a `flow` | Whether a line ends in an arrowhead |
| `bend` | -0.5 to 0.5 | 0 for a `route`, 0.15 for a `flow` | How far the middle of a line is pushed to its right, as a share of its length; below 0 to its left |
| `labels` | `'none'`, `'name'`, `'value'` | `'none'` | What is written in the middle of each line: its `name`, or its size, its `value` or both. On a `route` without a `value`, `'value'` is an error |
| `color` | colour | the palette's next | Not for a series whose rows have a value |

- **The shortest way over the globe** is what a line takes, as an aircraft does: on most projections it is curved. At the
  edge of a world map it leaves on one side and comes back in on the other: that is at 180°, unless `rotate` turns the
  globe. On a globe it goes behind the horizon. On a flat map that is not tilted a pole is as wide as the map: a line to
  one runs along the edge. On a [plan](#plans) the way between two places is straight, and a `bend` pushes it aside there
  too.
- **There and back** would lie on one another. With a `bend` each is pushed to its own right, and they part. A line with
  stops is bent from each place to the next, so that it still goes from stop to stop. A wide and short line would fold
  over itself, so its `bend` counts for no more than its length divided by eight times its width: a flow 16 units wide
  keeps the default of 0.15 where it is longer than some 20 units, a little more or less where the projection stretches
  the map. A route counts as 1.8 units wide here, whatever its `strokeWidth`.
- **A flow can pass by a stop that is very near** to another stop, or to where the flow starts or ends: nearer than about
  half its width, or than 3.5 units where it is narrow. Its band has no room to turn there, and goes on to the next place.
  Its row and its tooltip stay as they are. A route is a thin line, and goes through each of its stops.
- **A line needs two places.** Each place on its way has to be some 6 metres or more from the one before it on the globe,
  or a millionth of the longer side of a plan: a row from a place to itself is an error. So is one between two places
  opposite each other on the globe, to within a hundredth of a degree, as every way is as short: give a stop in `via`.
  With a stop, a line can also end where it starts.
- **A region without a middle,** or with `unmatched: 'leave-out'` an `id` that the map does not have, leaves its row
  out, unless the row gives a place of its own there.
- **What is out of view** is cut away, without an error. An arrowhead is drawn only where the end of its line is in view,
  and that of a flow also where its band still reaches into view. A line less than a thousandth of a unit long on the
  drawing is left out too: on a world map 760 wide, one of less than some 40 metres. On a `conicEqualArea` map of all the
  globe, flows reach over the edge of the globe by up to half their width, and their arrowheads by up to 5 units more.
- **Widths:** a `route` is 1.8 units wide, or as wide as the `strokeWidth` of a `style` says. The width of a `flow` is in
  proportion to its size, on the [size axis](#places), which says how wide the largest is. None is drawn narrower than 1
  unit, so very small ones look larger than they are. Flows at least 4 units wide are hatched, and narrower ones filled.
  Flows do not share a map with bubbles, spikes or pies by their total, as one size axis would serve both.
- **Wider flows lie under narrower ones,** routes over flows, and the marks of places over both: a mark wider than some 18
  units hides the arrowhead of a route that ends at its middle. A flow that turns by more than 120° at a stop is folded
  there, one band over the other. Where the way of one flow makes a loop, its crossing stays unfilled.
- **On a plan with a mark that reaches over its walls,** lines can have the plan drawn smaller than without them, as they
  can run anywhere in the drawing.
- **Names:** those of places stand on the first side that is clear of the ends of lines, or else on the first with room.
  Those of regions, and the `labels` of lines, keep clear of these ends, and are left out where they find no room. The
  label of a line stands in the middle of its longest stretch in view. One made of both ends is left out where it comes
  to more than 1,000 characters: the tooltip has it whole. On a map with lines, all names stand on white plates.
- **Colours and tooltips** are as for [places](#places): `Budapest to Sydney: 1,200`. The ends need no name, those of a
  `flow` neither: one without a `name` or an `id` is given by its place, as in `47.5° N, 19.04° E to Sydney: 1,200`.
- **What they stand on:** anything but a `cartogram`. With a `value` in their rows they cannot share a map with another type
  on the colour axis.
- **How many fit:** on a world map of 760 × 420 units, between places taken at random, 9,000 routes, or 480 flows from 8
  to 16 units wide, before the limit of 400,000 units of drawing work. 10,000 routes, or 550 such flows, go past it. The
  SVG of 5,000 routes is 13 MB. On a map of a small area the limit of 1,000,000 places added along edges comes first: on
  one of 1° across, at some 7,000 lines between places anywhere on the globe.

## Hexagons and density

```js
// Rounded, as engines can differ in the last digits of a sine.
const sightings = Array.from({ length: 600 }, (_, i) => ({
  longitude: Number((-19 + (i / 80) * Math.cos(2.4 * i)).toFixed(2)),
  latitude: Number((65 + (i / 190) * Math.sin(2.4 * i)).toFixed(2)),
}));
const layout = layoutMap({
  width: 560,
  height: 480,
  title: 'Invented sightings of puffins round Iceland',
  map: countries,
  projection: { type: 'azimuthalEqualArea', rotate: [19, -65] },
  fit: { west: -29, south: 61.5, east: -9, north: 68.5 },
  borders: 'coast',
  graticule: false,
  colorAxis: { type: 'linear', title: 'Sightings' },
  series: [{ type: 'hexbin', name: 'Sightings', binWidth: 30, data: sightings }],
});
```

It takes the place of `layout` in the example at the top. Where thousands of places hide one another, these two series show
how many lie where:

- **`hexbin`** counts the places in hexagons on the drawing, each coloured through the
  [colour axis](../charts/README.md#colour-by-value). Hexagons without a place are left out. Tooltips say `93 places`, or
  `93 places, mean magnitude 4.9`, with the title of the colour axis.
- **`density`** shows how close together places lie, as bands or lines at shares of the highest density in view.

Their rows are those of [places](#places), without a `size`. Names are not shown. Each place counts once: only a `hexbin`
with `reduce: 'sum'` or `'mean'` uses a `value`, and a `density` never does.

| Option | Values | Default | Meaning |
|---|---|---|---|
| `binWidth` of a `hexbin` | 4 to 1,000 | 16 | How wide a hexagon is from corner to corner, in units of the drawing |
| `reduce` of a `hexbin` | `'count'`, `'sum'`, `'mean'` | `'count'` | What colours a hexagon: how many places it holds, or the sum or the mean of their `value`. A `null` is passed over, and a hexagon with nothing else is hatched in grey |
| `display` of a `density` | `'filled'`, `'lines'` | `'filled'` | Bands, solid and even whatever the `style`, or a line at each share |
| `shares` of a `density` | 2 to 12 numbers from 0.001 to 0.999, read to six decimals, each above the one before | `[0.05, 0.1, 0.2, 0.4, 0.6, 0.8]` | The shares of the highest density in view where bands begin or lines run |
| `bandwidth` of a `density` | 2 to 1,000 | a 32nd of the drawing's shorter side | How far around itself a place counts, as the standard deviation of a bell curve, in units of the drawing. A larger one is smoother |

- **A few hexagons often hold most of the places.** Classes show the others apart:
  `colorAxis: { type: 'linear', scale: 'threshold', breaks: [2, 5, 10, 20] }`.
- **The colour axis of a density** takes, beside its `type`, a `title`, and a `scheme` or `stops`. Any other option is an
  error, as the classes are the shares. Without a `title` the legend says `Share of the peak`, where that fits.
- **A sum** has as many decimals as the value with the most. Below -1e15 or above 1e15 it is an error.
- **A mean** is coloured as it is. It is written with two decimals more than its values have, or with three digits where
  that says more: 1 in 300 is `0.00333`. With `decimals` in the `format` of the colour axis it is written with these.
- **Both need areas in proportion,** as a cell that covers more ground holds more places: `equalEarth`,
  `azimuthalEqualArea`, `conicEqualArea`, or a [plan](#plans).
- **They lie over the regions and under their borders,** and names of regions stand on plates over them. Groups of
  regions can stand on the map too, and series of places or lines without a `value`. A `choropleth`, a `bivariate`, a
  `cartogram`, places or lines coloured by value, and a second `hexbin` or `density` are an error.
- **Colours** run from pale for few to dark for many by default. A `scheme` or `stops` replaces them.
- **At the edge:** hexagons and density end at the edge of the globe or of the drawing, not at the coast or at the walls
  of a plan. On a `conicEqualArea` map that shows a pole, all of the globe, or both sides of the cut on its far side, they
  end at the edge of the drawing alone. Places out of view do not count, so near the edge of a map that shows a part of the world
  a density is lower than it would be with its surroundings.
- **Limits:** a density is worked out at points a third of its `bandwidth` apart. A `bandwidth` that needs more than
  400,000 of them is an error, and so are more than 25,000 hexagons. 100,000 rows take less than a second. About 20,000
  hexagons fit on a world map 760 units wide, before the limit on drawing work, and about 8,000 without a value, which
  are hatched.

## Projections

| `type` | Shows | Areas in proportion |
|---|---|---|
| `equalEarth` | the world, with curved sides | yes |
| `naturalEarth` | the world, with rounder corners | no |
| `equirectangular` | the world, longitude and latitude as a square grid | no |
| `mercator` | the world to 85° north and south, with true angles | no |
| `orthographic` | a globe seen from far away: one half of the world | no |
| `azimuthalEqualArea` | a continent or a pole; its outer parts are stretched | yes |
| `conicEqualArea` | a country or a continent wider than it is tall | yes |

`rotate: [longitude, latitude, roll]` turns the globe before it is laid flat, each from -180 to 180 degrees:
`[-19, -47]` brings 19° E, 47° N to the middle. `parallels` are the two latitudes a `conicEqualArea` map keeps
true, from -89 to 89, by default `[29.5, 45.5]`. Added up, north above 0 and south below it, they must come to at
least 1 degree either way, as a cone needs one side of the equator: `[-20, 50]` does, `[-30, 30]` does not.

Use a projection that keeps areas in proportion wherever sizes are compared. A `cartogram`, a `hexbin` and a `density`
need one.

## Maps

- **GeoJSON:** a `FeatureCollection`, a `Feature`, or a bare geometry. Positions are `[longitude, latitude]` in
  degrees, longitude from -180 to 180 and latitude from -90 to 90; a third number is ignored.
- **TopoJSON:** a `Topology`, with or without a `transform`.
- **Rounding is allowed for.** A position within a billionth of a degree of ±180° or ±90°, on either side, is read as
  there: adding up a grid's steps can miss by that much.
- **Areas only:** `Polygon`, `MultiPolygon` and `GeometryCollection`. Points and lines are an error.
- **Rings may run either way.** Each is read as holding the smaller side of the globe, so an area of more than
  half the globe is an error. Draw the sea with `sphere`, not as a region. An outer ring and a hole that both run
  round the globe hold the band between them.
- **A Polygon holds one area.** Holes that together enclose more than the outer ring does are an error, as several
  areas written into one Polygon can be. Write those as a MultiPolygon: where they pass, the map can come out wrong.
- **A ring that encloses nothing is left out.** Simplifying a map shrinks its smallest islands and lakes to a
  point or a line, of two places or more.
- **Edges are straight in longitude and latitude,** as the GeoJSON standard says, so the 49th parallel stays a
  parallel. One exception: an edge that spans more than 180 degrees of longitude goes the short way, across the
  antimeridian, as some files write a coast there. To draw a box wider than that, give its long sides a position
  on the way: from 100° W to 100° E, one at 0°. Only an edge from -180° to 180° goes all the way round, as in a
  band along the equator.
- **Regions that cross the antimeridian** may also be cut there in two, as the standard asks. The cut is not
  drawn. A border between two regions that meet there is, where their positions there are equal.
- **Neighbours share a border where their positions are exactly equal.** Where they differ, each draws its own.

### The country map

`countries`, from `@borrowdale/geo/countries-110m`, holds 177 countries and territories at a scale of 1:110
million: enough for a world or a continent, too coarse for one small country, and without the smallest states.
It is 124 KB, 35 KB compressed, and is loaded only by code that imports it. It is frozen, as every map that imports it
shares it.

It is made with [Natural Earth](https://www.naturalearthdata.com/) 5.1.2, which is in the public domain. **Its
borders follow who controls a place,** which is Natural Earth's rule and not a statement by this project, **with
one change: Crimea belongs to Ukraine.** Use `borders: 'coast'` for a map without borders, or a map of your own
for others.

A country's id is its ISO 3166-1 alpha-3 code. Kosovo (`KOS`), Northern Cyprus (`CYN`) and Somaliland (`SOL`) have
none, and take Natural Earth's own.

## Plans

```js
const layout = layoutMap({
  width: 480,
  height: 360,
  title: 'Who sits where',
  map: {
    type: 'Plan',
    regions: [
      { id: 'stage', name: 'Stage', path: 'M40 0H240V40Q140 70 40 40Z' },
      { id: 'left', name: 'Left', path: 'M0 70Q70 105 140 105V175Q40 175 0 130Z' },
      { id: 'right', name: 'Right', path: 'M280 70Q210 105 140 105V175Q240 175 280 130Z' },
      { id: 'balcony', name: 'Balcony', path: 'M0 150Q40 195 140 195T280 150V190Q240 235 140 235T0 190Z' },
    ],
  },
  colorAxis: { type: 'linear', title: 'Price', format: { prefix: '€' } },
  series: [
    { type: 'choropleth', name: 'Price', data: [['left', 60], ['right', 60], ['balcony', 35]] },
    { type: 'regions', name: 'Not for sale', data: ['stage'] },
  ],
});
```

It takes the place of `layout` in the example at the top. The theatre is invented.

A plan is a map that is no globe: a floor, a theatre, a garden. Each region has a `path`, the `d` of an SVG path, and
may have an `id`, which a row of a series names it by, and a `name`. Every series, the legend and the borders work as on
a map of the globe, and names are written on the regions by default.

- **Its places are its own.** They are in any unit, x to the right and y down, each from -1,000,000 to 1,000,000. The
  plan fills the drawing, in proportion.
- **One region is one path.** An outline inside another is a hole, and two side by side are one region in two parts. An
  outline left open is closed with a straight line, and one that encloses nothing is left out.
- **Neighbours share a wall where both draw the same line,** in either direction, curves included: it is drawn once. An
  arc (`A`) of more than a third of a turn is not shared where the two draw it from opposite ends: write it as shorter
  arcs, or as curves (`C` or `Q`). A wall that one region draws in one piece and the other in two is not shared either.
- **What belongs to a globe is refused:** `projection`, `sphere`, `graticule`, and a `fit` other than `'map'`. So are
  `object`, `key` and `nameKey`: a region says its own id and name.
- **From an SVG file,** take the `d` of its paths. A `transform` on a path or round it is not read: have the drawing
  program apply it first.

## A map in a figure

[`layoutPanels`](../charts/README.md#several-charts-in-one-figure) of `@borrowdale/charts` draws several charts as one
figure, and a map can be one of them. The spec names the map, and a function lays it out in the size that the figure has
for it. Install `@borrowdale/charts` too, in the same version as this package:

```sh
npm install @borrowdale/charts @borrowdale/geo @borrowdale/text
```

```js
import { writeFileSync } from 'node:fs';
import { layoutPanels, toSvgChart } from '@borrowdale/charts';
import { layoutMap } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

// Life expectancy at birth in years, 2024: World Bank, World Development Indicators (CC BY 4.0).
const years = [['EST', 'Estonia', 79.3], ['LTU', 'Lithuania', 77.2], ['LVA', 'Latvia', 76.4]];
const baltic = {
  map: countries,
  borders: 'coast',
  fit: { west: 20, south: 53.5, east: 29, north: 60 },
  projection: { type: 'conicEqualArea', rotate: [-24, 0], parallels: [55, 59] },
  colorAxis: { type: 'linear', title: 'Years' },
  series: [{ type: 'choropleth', name: 'Life expectancy', data: years.map(([id, , value]) => [id, value]) }],
};

const figure = layoutPanels(
  {
    width: 760,
    height: 420,
    title: 'Life expectancy at birth, 2024',
    legend: 'none',
    panels: [
      { drawing: 'baltic' },
      {
        column: 1,
        axes: {
          x: { type: 'linear', title: 'Years' },
          y: { type: 'band', categories: years.map(([, name]) => name) },
        },
        series: [{ type: 'bar', name: 'Years', data: years.map(([, , value]) => value), dataLabels: true }],
      },
    ],
  },
  { drawings: new Map([['baltic', (box) => layoutMap({ ...baltic, ...box })]]) },
);
writeFileSync('baltic.svg', toSvgChart(figure, { fontFiles: excalifontFiles }));
```

Save it as an ES module (`baltic.mjs`) and run it like the first example. It writes `baltic.svg`, a map beside three
bars. The box that the function gets holds `width`, `height`, `fontSize` and `seed`. The map keeps its proportions, in the
middle of its room. Where the room cuts the globe off, as here, it lines up with the chart beside it, but a title or a
legend of its own takes room from it: this one starts lower than the bars, under its legend. It keeps its own colours,
legend and `style` too; [finished drawings in a figure](../charts/README.md#finished-drawings-in-a-figure) has the rules.

A map can also stand on a chart, as a globe that shows where its numbers are from: name it in one of the panel's
[insets](../charts/README.md#insets). And a chart can stand on a map: give the panel that holds the map an inset.

## Errors and limits

Every problem in a spec throws `InvalidChartError`, the error charts throw, with the place in the spec as its
`path`: `map.features[3].geometry.coordinates[0][12][1]`. A drawing that goes past the limit on drawing work, on places
along edges, on outlines inside one another or on room for labels throws a plain `Error`.

- **Size of a map:** at most 100,000 positions and 5,000 regions. Those of a plan are counted once its curves are lines,
  which stay within a tenth of a unit of them on the drawing. A long arc (`A`) can be up to two units off on a drawing
  1,000 units wide.
- **Work of reading a plan:** at most 1,000,000 units, one for each command, number and gap of its paths and each step
  of its curves. 100,000 places written as lines take about half of it.
- **Drawing work:** at most 400,000 units, as for a chart. A world map of the country map, 800 × 440, takes about 13%
  of it, coloured by value or not, and about 1.3 MB of SVG; 22% with no value for any country, which hatches them all.
  Hatching can take a map of many regions past the limit: 3,000 regions of 16 positions, with their borders, fit on a
  1000 × 500 drawing where each has a value, but not where only 300 have one. A `regions` series with a `fillStyle` of
  `solid` for those without a value makes them fit.
- **Outlines inside one another** on a `cartogram`: at most 30,000,000 edges tried to tell which are holes, half a
  second of work. 2,000 squares in one region, each inside the one before, stay below it, and 8,000 do not. Outlines
  beside one another count too where they lie one above the other: 20,000 squares in rows of 100 stay below it, and
  8,000 in one column do not. The limit on drawing work often comes first: of such rows it lets 5,000 squares be drawn,
  and 8,000 not.
- **Room for labels** on a `cartogram`: at most 20,000,000 edges of the regions that lie on others tried, a second or
  two of work. 5,000 squares stacked on one another take some 70% of it. Past it goes a region of 1,000 places that lies
  on 900 others and leaves their names no room: draw such a map with `labels: 'none'`.
- **Room for labels among marks** of [places](#places) and of [lines](#routes-and-flows): at most 200,000,000 boxes of
  marks looked at, a second or so of work. Finding those near a label counts as five more for each 64 units or so of it.
  40,000 spikes on a world map, each with a name, take a fifth of the limit at 960 × 500, and nearly half at 640 × 340.
- **Texts:** at most 10,000 labels drawn, and 8,000,000 characters in labels and tooltips together. 10,001 dots whose
  names all find room are past the first.
- **Places along edges:** at most 1,000,000 added in all, to keep edges straight, to let them curve with the projection,
  and along routes and flows: about half a second of work. That world map takes about 2,000 of them. A small box on a
  detailed map adds the most: 0.01° of the country map on a 1000 × 1000 drawing adds several hundred thousand in most
  projections, and in `azimuthalEqualArea` can go past the limit.
- **Detail:** points less than half a unit apart on the drawing are left out, and less than 6 units apart along the
  edge of the globe, the graticule, routes and flows, which are smooth.

A canvas has no tooltips. Give the names that matter in the text beside the map.

## License

MIT. The projections, the clipping and the graticule are ported from ISC-licensed d3-geo, whose licence includes that
of MIT-licensed GeographicLib, and the running sum from ISC-licensed d3-array; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The country map is made with Natural Earth, which is in the public
domain.
