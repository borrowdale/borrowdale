# @borrowdale/geo

Hand-drawn maps for SVG and canvas: the outlines of GeoJSON and TopoJSON regions, laid flat in seven
projections, a globe among them. The same map draws the same strokes: every reference map is byte for byte alike
in Node, Chromium, Firefox and WebKit.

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
font the title is measured and drawn in, Excalifont by default.

## The spec

| Field | Type | Default | Meaning |
|---|---|---|---|
| `width`, `height` | 1 to 10,000 | required | The size of the drawing |
| `map` | GeoJSON or TopoJSON | required | The regions; see [maps](#maps) |
| `object` | string, at most 100 characters | the only one | Which of a TopoJSON map's `objects` to draw |
| `key` | string, at most 100 characters | the feature's `id` | The property that holds a region's id |
| `nameKey` | string, at most 100 characters | `name`, then `NAME` | The property that holds a region's name |
| `projection` | `{ type, rotate?, parallels? }` | `equalEarth` | See [projections](#projections) |
| `fit` | `'sphere'`, `'map'` or a box | see below | What fills the drawing |
| `borders` | `'all'`, `'coast'`, `'none'` | `'all'` | Which outlines are drawn |
| `sphere` | boolean | `true` | Whether the edge of the globe is drawn, and the drawing's own edge where it cuts the globe |
| `graticule` | boolean or `{ step: [longitude, latitude] }` | `true` | Lines of longitude and latitude, every 10 degrees or every `step`, each 1 to 90 |
| `color` | colour | a pale green | The land's colour |
| `title`, `seed`, `fontSize`, `style` | as for a chart | as for a chart | See the [charts reference](../charts/README.md) |

`fit: 'sphere'` shows the whole globe, `'map'` the regions given, and `{ west, south, east, north }` a box in
degrees: `west` and `east` from -180 to 180 and not equal, `south` and `north` from -90 to 90, `north` above
`south`. A box whose `west` is above its `east` crosses the antimeridian. The default is `'map'` for a
`conicEqualArea` projection and `'sphere'` for the others. What lies outside the drawing is cut away.

A border two regions share is drawn once. `borders: 'coast'` draws only the outlines where a region meets no
other, which turns a map of countries into a map of coastlines.

`style` applies to everything the map draws. Its `fill` replaces `color`, and a `fillStyle` other than `solid`
hatches the land. With coastlines only, hatching shows where the borders left out run.

A region's tooltip is its name, or its id when it has no name. A region with neither has none. Each is text on one
line of at most 1,000 characters, or a number, and no two regions may have the same id. A `key` or a `nameKey` that
no region has is an error.

A graticule also has the equator and the meridians at 0°, 90° E, 90° W and 180°, whatever its step. Those meridians
run to the poles, and the others stop at 80° north and south. With `sphere: false`, a map of the world shows the
meridian at 180° on one side only.

A region's fill is seeded from the chart's `seed` and the region's id, and a line from where it starts and how many
positions it has. So a fill keeps its strokes when other regions change, and a line does while it stays the same line:
a coast is one line round all of its land, and changes with any of it. A region without an id is seeded from its place
in the list instead.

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

Use a projection that keeps areas in proportion wherever sizes are compared.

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

## Errors and limits

Every problem in a spec throws `InvalidChartError`, the error charts throw, with the place in the spec as its
`path`: `map.features[3].geometry.coordinates[0][12][1]`. A drawing that goes past the limit on drawing work or on
places along edges throws a plain `Error`.

- **Size of a map:** at most 100,000 positions and 5,000 regions.
- **Drawing work:** at most 400,000 units, as for a chart. A world map of the country map, 800 × 440, takes about 13%
  of it, and about 1.3 MB of SVG.
- **Places along edges:** at most 1,000,000 added in all, to keep edges straight and to let them curve with the
  projection: about half a second of work. That world map adds about 5,000. A small box on a detailed map adds the
  most: 0.01° of the country map on a 1000 × 1000 drawing adds several hundred thousand in most projections, and in
  `azimuthalEqualArea` can go past the limit.
- **Detail:** points less than half a unit apart on the drawing are left out, and less than 6 units apart along the
  edge of the globe and the graticule, which are smooth.

A canvas has no tooltips. Give the names that matter in the text beside the map.

## License

MIT. The projections, the clipping and the graticule are ported from ISC-licensed d3-geo, whose licence includes that
of MIT-licensed GeographicLib, and the running sum from ISC-licensed d3-array; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The country map is made with Natural Earth, which is in the public
domain.
