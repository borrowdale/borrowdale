# Changelog

Each package's release notes are generated from its changesets into its own changelog:
[`@borrowdale/core`](packages/core/CHANGELOG.md), [`@borrowdale/fills`](packages/fills/CHANGELOG.md),
[`@borrowdale/text`](packages/text/CHANGELOG.md),
[`@borrowdale/charts`](packages/charts/CHANGELOG.md) and
[`@borrowdale/geo`](packages/geo/CHANGELOG.md).
The five packages share one version and are released together. Each release also has its notes on
[GitHub](https://github.com/borrowdale/borrowdale/releases), and the
[commit history](https://github.com/borrowdale/borrowdale/commits/main/) records every source change.

## 0.22.0

Published on 26 December 2026:

- **`@borrowdale/geo`:** places on a map. `points` draws dots, `bubble` circles whose areas follow a size, and
  `spike` spikes whose heights do. A row gives a longitude and a latitude, or the id of a region to stand in
  the middle of it, or on a plan an `x` and a `y`. One `sizeAxis` serves the whole map, and the legend shows it
  with round sizes. `pie` draws a small pie on each place, of one size or as large as its total. Where
  thousands of places hide one another, `hexbin` counts them in hexagons, or adds up or averages a value, and
  `density` shows how close together they lie, in bands or lines. A map that is placed again for its legend is
  measured once, so a detailed one with regions without a value takes less time.
- **`@borrowdale/charts`, `@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version
  changes, but for what charts keep for the other packages.

Every chart and map 0.21.0 drew is drawn as before. The website's playground has ten new maps, among them
people by country as bubbles, a month of earthquakes as dots, in hexagons and as density, and people by age as
pies.

## 0.21.0

Published on 26 December 2026:

- **`@borrowdale/charts`:** a chart on another, and a map beside one. A panel of `layoutPanels` takes `insets`,
  such as a close-up in an empty corner. An inset that would hide marks or labels is an error that counts them,
  unless it has `covered: 'hide'`. A panel or an inset can also hold a drawing that a function of yours lays
  out, such as a map of `@borrowdale/geo`: the spec names it with `drawing`, and the new option `drawings` has
  the function. In TypeScript the `series` of a panel can now be `undefined`, so ask with `if (panel.series)`
  before you read it. The clip paths of an SVG are named by their place, so that two SVG strings on one page
  no longer cut each other.
- **`@borrowdale/geo`:** the place of a name or a value on a region of many positions is found faster. A
  region drawn with 100,000 positions took up to 3 seconds more with a name than without, and now takes about
  half a second more at most.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes, but for a
  function in core that only the other packages use.

Every chart and map 0.20.0 drew is drawn as before. The website's playground has three new examples: a
close-up of the rise in global temperature, a map of life expectancy beside bars, and the life expectancy of
Brazil with a globe that shows where it is.

## 0.20.0

Published on 25 December 2026:

- **`@borrowdale/geo`:** three new kinds of map. A `bivariate` series colours each region by two values at
  once, in nine colours that the legend shows as a square. A plan, `map: { type: 'Plan', regions }`, draws a
  floor, a theatre or anything else that is no globe from SVG paths: a wall that two regions draw alike is
  drawn once, and names are written on the regions by default. A `cartogram` series draws each region as
  large as a value: it shrinks where it lies, until its area stands in proportion to its size, and can be
  coloured by a second value.
- **`@borrowdale/core` and `@borrowdale/charts`:** paths whose arcs write their two flags without a space, as
  in `a1 1 0 011 1`, are read right. Programs that make SVG files smaller write them so. A flag is now one
  digit, `0` or `1`, as in SVG: a path that writes one as `1.0`, `01` or `1e0`, which was drawn before,
  usually ends in an error.
- **`@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

But for those paths, every chart and map 0.19.0 drew is drawn as before. The website's playground has six new
examples: a world map of life expectancy and GDP per person, Europe with each country as large as its people,
a theatre, a museum, and the invented island by two values and by size.

## 0.19.0

Published on 24 December 2026:

- **`@borrowdale/charts`:** figures of several charts. `layoutPanels` lays out up to 100 charts in a grid,
  with the plots of each column and each row lined up, whatever room their labels need. With `share`, panels
  show one scale for `x`, for `y` or for their colours, so that their values can be compared, and the labels
  of a shared axis are written once for each column or row. A name has one colour in every panel, and one
  legend shows them all. An error names the panel it is in. Code that walks the `nodes` of such a layout has
  to step into a new kind of node, `group`. An empty name in a legend no longer leaves an empty text in the
  drawing.
- **`@borrowdale/geo`:** maps coloured by value. `series` takes a `choropleth`, which colours regions
  through the same colour axis as charts, and `regions`, which gives a group of them one colour. A map can
  have a `legend`, and `labels` writes names or values on the regions where they fit. A region without a
  value is hatched in grey. A row whose id no region has is an error, unless `unmatched: 'leave-out'` leaves
  it out.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Every chart 0.18.0 drew is drawn as before, but for that empty text. Maps look as before too: the lines that
close the gaps between regions without a border now lie under the regions. The website's playground has
eight new examples: prices over volume and an oscillator, a scatter with histograms along its edges, a
scatterplot matrix, cities on one scale, an overview that marks its detail, a world map of life expectancy,
and an invented island by rainfall and by who runs its ferries.

## 0.18.0

Published on 23 December 2026:

- **`@borrowdale/charts`:** volume bars, horizontal histograms and a size for points. A `market` series with
  `display: 'volume'` draws what was traded in each session as a hatched bar from 0. A `histogram` with
  `orientation: 'horizontal'` puts its bins along y, with bars from 0 to the right. `symbolSize`, on `scatter`
  and `polarScatter` series, sets how far across the points or images are, 2 to 60 units. The axes keep room
  for larger points, and the labels around a polar chart move out to clear them. Points of more than 6 units
  that carry values are hatched, so that the values can be read.
- **`@borrowdale/core`, `@borrowdale/fills`, `@borrowdale/text` and `@borrowdale/geo`:** only the version
  changes.

Everything 0.17.0 drew is drawn as before. The website's playground has four new examples: the bills of two
penguin species under each species' mean, shares traded, trip durations as a horizontal histogram, and wind
speeds as labelled points on a polar chart.

## 0.17.0

Published on 22 December 2026:

- **`@borrowdale/geo`:** a new package for hand-drawn maps. `layoutMap` reads GeoJSON or TopoJSON and lays
  the globe flat in one of seven projections, a globe seen from far away among them, turned any way. The
  renderers that draw a chart draw the map. A border two regions share is drawn once, `borders: 'coast'`
  draws the coastlines alone, and a region's tooltip is its name. `@borrowdale/geo/countries-110m` holds a
  map of 177 countries and territories, made with Natural Earth. Its borders follow who controls a place,
  which is Natural Earth's rule, with one change: Crimea belongs to Ukraine.
- **`@borrowdale/charts`:** a second entry point, `@borrowdale/charts/internal`, for the new package. It is
  not public API.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything 0.16.0 drew is drawn as before. The website has a reference page for maps, and its playground a
group of twelve, among them the world's coastlines, a globe, Antarctica and the districts of an invented
island. A drawing on a canvas in the playground now keeps its shape, where it was stretched to fill its box.

## 0.16.0

Published on 22 December 2026:

- **`@borrowdale/charts`:** vectors, spikes, wind barbs and free polygons. A new `vector` series draws a
  length and a direction at each place on two continuous axes, given by its components or, with `given`,
  by the direction it points to or comes from. It draws arrows, with `display: 'spike'` narrow triangles,
  or with `display: 'barb'` wind barbs, in metres a second, kilometres or miles an hour, or knots. Every
  arrow of a chart shares one scale and every spike another, and `maxLength` sets how long the longest is
  drawn. A new `polygon` series draws shapes of your own, with any holes, hatched in the series' colour.
  Contour lines with a `color` of their own take a `format` for their levels.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything 0.15.0 drew is drawn as before, but for a listed contour level of more than 20 decimals, which
was written rounded and is now an error. The website's playground has four new examples: how a pendulum's
angle and speed change, the heights of the fells around Borrowdale as spikes, the wind and pressure as a low
passes Boston, and a garden plan. The accessibility guide no longer speaks of data tables beside charts,
which the packages do not make.

## 0.15.0

Published on 22 December 2026:

- **`@borrowdale/charts`:** contours, rasters and density contours. A new `contour` series draws a field,
  a value at every place on two continuous axes, as bands between levels or, with `display: 'lines'`, as
  a line at each level, and `dataLabels` writes each level on its longest line. A new `raster` series
  fills a cell around each value with its colour. Both take a grid of values, with `null` for a gap, or 2
  to 2,000 samples at places of their own, from which a grid is filled in: straight across the triangles
  that join the samples, or with the value of the nearest one. The chart's colour axis colours both, and
  its `step`, `ticks` or class boundaries are the contours' levels. Lines with a `color` and `levels` of
  their own can be drawn over another field. A `relationship` series with `display: 'density2d'` draws
  lines where the density of its observations reaches each of `shares` of its peak.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything 0.14.0 drew is drawn as before; two error messages, about a colour on a series coloured by value
and about a colour axis with nothing to colour, are reworded. The website's playground has five new
examples: a contour map of the fells around Borrowdale, isobars over a temperature raster, contour lines
and a raster of the nearest value from the same samples, and the density of the Palmer penguins by species.
The website also has a new data story, a Christmas tree grown from Boxing Day football scores, and three of
its stories are drawn with a sunburst, a stream graph and parallel sets.

## 0.14.0

Published on 9 December 2026:

- **`@borrowdale/charts`:** parallel coordinates and parallel sets. A chart takes `axes: { dimensions }`:
  2 to 12 dimensions, each `linear`, `log` or `band`, drawn as vertical axes evenly spaced from left to
  right and titled by their names. A new `parallelCoordinates` series draws each row, one value per
  dimension, as a line in its series' colour, a `null` breaking it. A new `parallelSets` series, alone on
  band dimensions, counts its rows into bars as tall as their counts and joins adjacent dimensions with
  ribbons, split and coloured by their category of the first dimension and laid out by the sankey layout
  with no rounds of moving nodes. The labels of the axes after the first sit on white plates, and names
  are cut short to the room their axes leave.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.13.0 offered works as before. The website's playground has two new examples: the Palmer
penguins as parallel coordinates, and the Titanic's passengers and crew as parallel sets.

## 0.13.0

Published on 9 December 2026:

- **`@borrowdale/charts`:** stream graphs and bump charts. A linear value axis takes `baseline`: `zero`
  (the default), `silhouette`, which centres each category's areas on 0, or `wiggle`, a stream graph
  whose baseline moves to keep the layers' slopes level, both ported from d3-shape; the areas stack on it
  in series order, and a stream whose layers reach past ±10¹⁵ on its baseline is an error. A new `bump`
  series is ranked in each category against the other bump series, the largest value first and equal
  values in series order, and drawn at its rank on a new `y` axis of `type: 'rank'`, rank 1 at the top:
  as a line or, with `display: 'area'`, as a band as thick as its value. A new `bump` curve, d3-shape's
  `curveBumpX`, is the bump series' default and is open to line, area and range-area series too, and
  `bumpRanks` gives the ranks as a chart gives them.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.12.0 offered works as before, but for one change to look for: a range area whose low and
high are equal at a lone category is now drawn as a dot, where it was a line of no length. The website's
playground has four new examples, drawn from World Bank data: two stream graphs, on a wiggle and on a
silhouette, and a bump chart drawn as lines and as bands.

## 0.12.0

Published on 9 December 2026:

- **`@borrowdale/charts`:** edge bundling and word clouds. `display: 'edgeBundling'` on the `hierarchy`
  series places a tree's leaves round a circle and draws each of its `edges` along the tree through the
  nearest node above both ends, with a bundle curve ported from d3-shape; an edge and one the other way
  between the same leaves draw one curve, each edge takes its source leaf's colour and, with values, a
  width, and a bundling reads at most 450 edges. A new `wordCloud` series writes up to 300 words at font
  sizes in proportion to their values, turned by up to 12 angles, and places them largest first along a
  spiral in the plot or the ellipse inside it, none crossing another, shrinking every size where a word
  finds no room; placing has a budget of 200 million steps. Words take the palette's colours darkened
  for text, and a word's tooltip names its group. A legend with no entries now draws nothing and takes
  no room: with `legend: 'right'`, such a chart failed before.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.11.0 offered works as before, but for one change to look for: a chart whose legend has
no entries, placed above or below the plot, now gives the plot the 2 units the empty legend took. The
website's playground has five new examples: an edge bundling, packed bubbles (a circle packing of leaves
alone), and three word clouds, upright, angled and in an ellipse.

## 0.11.0

Published on 8 December 2026:

- **`@borrowdale/charts`:** networks and tangled trees, two more displays of the `graph` series.
  `display: 'network'` places the nodes with a force layout ported from d3-force, fits it to the plot,
  and joins them by lines or, with `links: 'arrow'`, by arrows, the two edges between two nodes both ways
  bowing apart; every node is drawn, one that no edge joins too, and names are kept clear of the other
  dots. `display: 'tangledTree'` puts the nodes in levels by their longest path from a root, along a
  `direction`, orders each level to keep few crossings, and joins parents to children by curves, an edge
  that skips a level bending aside where it would pass over a node. Both take values on every edge or
  none, drawn as edge widths, and draw at most 300 nodes and 600 edges. A stem-and-leaf display is now a
  table: its rows run down from the top of the plot, a line apart, and a key below them reads a value
  back, such as `1 | 2 = 12`.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.10.0 offered works as before, but for one change to look for: a stem-and-leaf display
whose rows, blank line and key do not fit the plot's height is now an error, so a short chart that drew
before may need more height. The website's playground has six new examples: a network, one in two
parts, one of arrows with its values written, a force-directed tree, and a tangled tree flowing right
and one flowing down.

## 0.10.0

Published on 8 December 2026:

- **`@borrowdale/charts`:** graphs: sankeys, chord diagrams and arc diagrams. A `graph` series draws
  named nodes joined by edges: its `data` lists the edges, `{ source, target, value? }`, and `nodes`
  the nodes, each with an optional `color` and `group`, or leave `nodes` out to take them from the
  edges. `display: 'sankey'` draws columns of nodes joined by bands as wide as their values, flowing
  right, down, left or up, with d3-sankey's four alignments; edges that run in a circle are an error.
  `display: 'chord'` draws the nodes as arcs of a ring, joined by ribbons, by ribbons narrowing to an
  arrowhead for each edge, or by lines. `display: 'arc'` lays the nodes along a line and joins them by
  arcs, as wide as their values where the edges give them. The sankey and chord layouts are ported from
  d3-sankey and d3-chord, and place the same nodes in every JavaScript engine. Nodes in a group share a
  colour and a legend entry, and each edge takes its source's colour. A graph draws at most 100 nodes
  and 100 edges as a sankey, 100 and 150 as a chord diagram, and 500 and 400 as an arc diagram, and its
  values add up to at least 1e-300.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.9.0 offered works as before. The website's playground has nine new examples: sankeys
flowing right, down, up and from right to left, a chord diagram of ribbons, of arrows and of lines, and
a horizontal and a vertical arc diagram.

## 0.9.0

Published on 6 December 2026:

- **`@borrowdale/charts`:** Voronoi diagrams. A `voronoi` series draws up to 1,000 `[x, y]` points on
  two continuous axes with each point's cell, the part of the plot nearer to it than to any other point
  (`display: 'cells'`, the default), the edges between the cells (`'mesh'`), their Delaunay
  triangulation (`'delaunay'`) or their convex hull (`'hull'`). The diagram is worked out where the
  points are drawn, so it follows log and time axes, and the cells cover the plot without gaps or
  overlaps beyond rounding, however close together or nearly in line the points are. Two points drawn
  at the same spot are an error.
- **`@borrowdale/charts`:** the Voronoi treemap. A `hierarchy` series with `display: 'voronoi'` divides
  the plot among its branches, and each parent's cell among its children, in convex cells whose areas
  come near their values' shares; a parent divides among at most 100 children above 0. Its cells
  depend on the names, values and sibling order alone: the chart's `seed` changes the strokes, never
  the cells.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes for
  their public API. `@borrowdale/core` also shares a seeded generator with the other packages through
  its internal subpath, which is not public API.

Everything else 0.8.0 offered works as before. The website's playground has six new examples: Voronoi
cells, their mesh, a Delaunay triangulation, a convex hull, and a nested and a flat Voronoi treemap.

## 0.8.0

Published on 17 November 2026:

- **`@borrowdale/charts`:** trees. A `hierarchy` series now also draws its tree as nodes joined by
  links, with four more `display`s: a `tree`, running right, left, down or up, tidy or as a
  dendrogram (`layout: 'cluster'`), its links `curved`, `elbow` or `straight`, and each node a dot or,
  with `shape: 'box'`, its name in a box, as an organisation chart draws it; a `radialTree` around a
  whole or part circle; an `indentedTree`, which lists the tree; and a `wordTree`, each word larger
  for a larger value. With `distance: 'length'`, a tree or a radial tree places each node its
  `length` from its parent, as a phylogenetic tree does. These displays draw the root, and a leaf may
  leave out its value. The limits are the same: at most 2,000 nodes and 10 levels below the root.
  `hierarchyPath(names)` writes a node's path as its tooltip names it, for a table or a caption to
  match.
- **Two fixes in `@borrowdale/charts`:** the error for a layout node of an unknown kind, which only a
  layout built by hand can hold, writes that kind quoted and escaped; and a tooltip whose path starts
  with an empty name keeps that name's place, as in ` › Rent: 1,150`.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.7.0 offered works as before. The website's playground has 10 tree examples, and
the earthquake dashboard nests its magnitude classes by depth in a treemap.

## 0.7.0

Published on 13 November 2026:

- **`@borrowdale/charts`:** hierarchies. A `hierarchy` series draws a tree of named values as a
  treemap, a sunburst, an icicle or packed circles, chosen by its `display`. A treemap is tiled
  `squarify`, `binary`, `dice`, `slice` or `sliceDice`, and its `parents` are `hidden`, `nested` or
  `cascaded`. A sunburst can be whole, a semicircle or rounded. An icicle runs in any of four
  `direction`s, and `up` makes a flame graph. Each branch below the root takes the next palette
  colour, names are written inside their marks where they fit, and every mark's tooltip gives its
  path and value. A tree has at most 2,000 nodes and 10 levels below its root. Each node's values
  add up to 0 or to at least 1e-300, and a packed tree's largest value is at least 1e-12.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.6.0 offered works as before. The website's playground has 13 hierarchy examples.

## 0.6.0

Published on 13 November 2026:

- **`@borrowdale/charts`:** Venn and Euler diagrams. A `venn` series draws 2 or 3 sets as circles
  whose areas, and the areas of their overlaps, are in proportion to the sizes given. A set inside
  another is drawn inside it, and sets that share nothing are drawn apart. Every overlap must be
  given, with a `value` of 0 where sets do not overlap. Three sets that circles cannot draw within 5%
  of the whole diagram's area, or that would leave a region out, are an error, and so are four or
  more.
- **`@borrowdale/core`:** `@borrowdale/core/math` also exports `acos` and `atan2`, the same in every
  JavaScript engine.
- **`@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.5.0 offered works as before. The website's playground has 4 Venn and Euler
examples.

## 0.5.0

Published on 13 November 2026:

- **`@borrowdale/charts`:** charts of parts and units. A `units` series draws each category as a count
  of equal units: a waffle, the seats of a parliament, rows of pictograms or a segmented doughnut. A
  `funnel` series draws stages in turn: a funnel, two back to back, a pyramid, a funnel area, or the
  bands of a silhouette given as SVG path data. A `liquid` series shows a level as liquid in a circle
  or a rectangle. A pie's `breakout` draws one slice's parts as a second pie, a band axis'
  `weights: "stacks"` sizes a Marimekko chart's columns by their stacks, and a bar's
  `shape: "pictorial"` repeats a symbol along it. The errors for a missing or unusable image now
  write its name quoted and escaped, as in `Missing chart image: "photo"`.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.4.0 offered works as before. The website's playground has 17 parts-and-units
examples.

## 0.4.0

Published on 12 November 2026:

- **`@borrowdale/charts`:** classed colour legends state their classes truthfully. A quantile scale
  rejects classes that tied or nearly equal values would leave empty, a threshold break and a
  histogram edge must be written exactly by their axis' format, and the outer labels of a quantize or
  quantile legend round outward so that they hold every value. Errors name the option the spec
  gives, never one it leaves out, and say when a value is a default; an error that echoes a format's
  text writes its invisible and bidirectional characters as escapes.
- **Why a minor release:** about 13 errors now report a different `path`, and specs whose legend
  misstated its classes are rejected. The [`@borrowdale/charts` changelog](packages/charts/CHANGELOG.md)
  lists each moved path.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.3.0 offered works as before.

## 0.3.0

Published on 11 November 2026:

- **`@borrowdale/charts`:** colour by value. A chart's `colorAxis` colours cells through a
  sequential, diverging, quantize, quantile or threshold scale, with a ramp or class legend. It draws
  heatmaps on band or continuous axes, punch cards, hexagon heatmaps and correlation matrices, polar
  and radar heatmaps, calendar heatmaps over any date range, and horizon charts. A count cell of a
  `histogram2d` or `hexbin` series now keeps its hachure density when a `style` sets `fillStyle` or
  `hachureGap`.
- **`@borrowdale/core`, `@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything else 0.2.0 offered works as before. The website's playground has 15 colour-by-value
examples.

## 0.2.0

Published on 10 November 2026:

- **`@borrowdale/charts`:** histograms, and statistical and financial series on linear axes. These
  are distributions of a sample, relationships between paired observations, and prices with their
  indicators.
- **`@borrowdale/core/math`:** the portable exponential `exp`, with its argument limit `MAX_EXPONENT`.
- **`@borrowdale/fills` and `@borrowdale/text`:** only the version changes.

Everything 0.1.0 offered works as before. The website's playground has 40 statistical and financial
examples.

## 0.1.0

The first public release, published on 9 November 2026. Used in Node.js, the packages need version 22
or later.

The website, [borrowdalejs.com](https://borrowdalejs.com/), has an editable playground, three
open-data examples, the shared documentation and project information pages.
