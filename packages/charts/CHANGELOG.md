# @borrowdale/charts

## 0.23.0

### Minor Changes

- c58ce38: Add surfaces. A `surface` series draws a field as a landscape in a box on three axes, from the data of a contour or a raster: a grid `{ x, y, values }` of at most 100 columns and 100 rows, with `null` for a gap, or 3 to 2,000 `[x, y, value]` samples. What is in front hides what is behind. Each cell, or each triangle between samples, has the colour of the mean of its values through `colorAxis`; with a `color` of its own the surface is white, with its lines in that colour. `meshLines` sets the most lines drawn across a grid each way, and at 0 a surface has none; samples have every side of their triangles drawn, or none. `floor: 'contours'` draws the field's contours under the surface. The chart's new `view` turns the box by its `azimuth`, looks down on it from an `elevation` of 10 to 80 degrees and sets its `boxHeight`. `axes` takes `x`, `y` and an optional `z`. Left out, `z` is linear, with the title and the number format of the colour axis. The new errors, each an `InvalidChartError` that names its place, include a second surface, or another series beside one; a `view` on any other chart; `meshLines: 0` on a surface with a `color`; and `share` asking for an axis of a surface. The error for a `colorAxis` with nothing to colour lists the new series. `SurfaceSeries`, `SpaceAxes`, `SpaceFloorAxis`, `SpaceView` and `FieldSamples` are exported.

### Patch Changes

- 5138ebd: Restore the canvas's state when drawing on it throws. After an error in `drawChart`, such as a font that has not loaded, a figure of several panels left its panel's offset on the canvas, and anything cut to a box left the cut, so the next drawing came out in the wrong place or with parts missing. `drawText` left its font, colour and rotation when the canvas itself threw. What was already drawn stays.
- 4178eea: Draw canvas text as wide as it was measured at the font sizes that browsers change. Firefox rounds a canvas font size to 7 significant bits and draws none larger than 2,000. Text at most fractional sizes, as in word clouds, and at many whole sizes above 128 came out too wide or too narrow there, by up to 1 part in 128, and text above 2,000 far too narrow. `drawText` now sets the nearest size that every browser keeps and scales the canvas to make up the difference. In Chromium and WebKit the edges of letters at such sizes can change shade slightly. Chromium cut some of these sizes to hundredths, so letters there can also move slightly, to where they were measured. Whole sizes up to 128 are drawn as before, and SVG output does not change.
- 5dd5d98: Lay out a chart with many series of labelled contour lines in about as much memory as the same chart without labels. With `dataLabels`, the grid of each such series stayed in memory until the last contour had been drawn, or the next raster or filled contour was reached. A service that draws charts from specs it does not control should upgrade, as such a chart could use up its memory. Where another series that writes text stands between a labelled contour and a later contour, with or without labels, `layout.labels` and `layout.missing` can list the same entries in another order than before.
- 0a8bbf8: Draw and measure many labels faster. In Chromium, `drawText`, which draws the labels of `drawChart` too, took most of its time asking the browser whether the font had loaded. It now asks only when a face of the font has not. In one measurement, short labels were drawn about 20 times faster. Measuring text no longer checks the default font again for every label; a font of your own is still checked each time, as it may have changed. In a font split into many files it finds each character without reading every range, as long as a file's ranges ascend and do not overlap. `fontFaceCss` no longer compares every range with every character of the document.
- Updated dependencies [5138ebd]
- Updated dependencies [4178eea]
- Updated dependencies [0a8bbf8]
  - @borrowdale/text@0.23.0
  - @borrowdale/core@0.23.0

## 0.22.0

### Patch Changes

- @borrowdale/core@0.22.0
  - @borrowdale/text@0.22.0

## 0.21.0

### Minor Changes

- 0509e60: Put a chart on another, and a map beside one. `layoutPanels` draws `insets` on the plot of a panel, such as a close-up in an empty corner: `left`, `right`, `top` and `bottom` say how much of the plot stays free. An inset that would hide marks or labels is an error that counts them, unless it has `covered: 'hide'`. A panel or an inset can also hold a finished drawing, such as a map of `@borrowdale/geo`: the spec names it with `drawing`, and the new option `drawings` has a function that lays it out in the size that a plot has there. `InsetSpec`, `DrawingPanelSpec`, `LayoutPanelsOptions`, `PanelDrawing` and `DrawingBox` are exported. In TypeScript, the `panels` of a `PanelsSpec` can now hold a chart or a finished drawing. Code that reads the `series` of a panel, or passes one on as a `PanelSpec`, has to ask first, with `if (panel.series)`: it is `undefined` for a drawing.

### Patch Changes

- c156120: Name the clip paths of an SVG by their place and size. Until now they were numbered, so of two SVG strings on one page without an `idPrefix` of their own, the second was cut by the clip path of the first in some browsers, and could stay empty. Pictorial bars and stacked pictorials have clip paths, and so do insets. Only these ids differ: every chart looks as before. An `idPrefix` for each SVG string is still the safe choice, and needed for gradients and images.
- @borrowdale/core@0.21.0
  - @borrowdale/text@0.21.0

## 0.20.0

### Patch Changes

- 7c4673f: Read the two flags of an arc in path data that are written without a space, as in `a1 1 0 011 1`. Programs that make SVG files smaller write them so, and such a path failed with an error or, with several arcs in a row, could come out wrong. A flag is now one digit, `0` or `1`, as in SVG. One written with more, as `1.0`, `01` or `1e0`, was taken for the flag before. What follows its first digit is now read as the next number, so such a path usually ends in an error: write the flag as one digit.
- Updated dependencies [7c4673f]
  - @borrowdale/core@0.20.0
  - @borrowdale/text@0.20.0

## 0.19.0

### Minor Changes

- 49823b0: Add `layoutPanels`, which lays out a figure of up to 100 charts in a grid, for the same three renderers as `layoutChart`: its spec is a `PanelsSpec`, and each chart in it a `PanelSpec`. The plots of a column and those of a row line up, whatever room their labels need, and a panel can span several columns and rows. With `share`, panels show one scale for `x`, for `y` or for their colours: equal values then stand at the same place in plots of the same length, or have the same colour, and the labels of an axis are written once for each column or row. A name has one colour in every panel and stands in the legend once. All panels together have the limits of one chart, for data points and drawing work, and networks of at most 7,500 nodes. Errors name the panel, and both places where two panels do not agree. The `nodes` of a layout can now hold a `group`, which moves the nodes in it: code of your own that walks them has to step into it, as into `mark` and `clip`.

### Patch Changes

- 03f6fd5: A legend entry with an empty name leaves no empty text in the drawing any more.
- @borrowdale/core@0.19.0
  - @borrowdale/text@0.19.0

## 0.18.0

### Minor Changes

- 247f529: Add volume bars, horizontal histograms and a size for points. A `market` series with `display: 'volume'` draws a hatched bar from 0 for what was traded in each session, given as one number a session, 0 or more. A `histogram` with `orientation: 'horizontal'` puts its bins along y, with bars from 0 to the right; a chart whose histograms run different ways is an error. `symbolSize`, on `scatter` and `polarScatter` series, sets how far across each point's symbol or image is, 2 to 60 units, 6 by default; the labels around a polar chart move out to make room for larger points, and points of more than 6 units in a series with `dataLabels` are hatched, so that their values can be read. A `symbolSize` that leaves no room for the plot is an `InvalidChartError`, which names the option where it can tell that it is the cause.

### Patch Changes

- @borrowdale/core@0.18.0
  - @borrowdale/text@0.18.0

## 0.17.0

### Patch Changes

- 5e337db: `@borrowdale/charts/internal` holds what `@borrowdale/geo` draws its maps with. It is not public API and can change in any
  release.
- @borrowdale/core@0.17.0
  - @borrowdale/text@0.17.0

## 0.16.0

### Minor Changes

- 88128a8: Add vectors, spikes, wind barbs and free polygons. A `vector` series draws a length and a direction at each place on two continuous axes, given as `[x, y, u, v]` or, with `given: 'to'` or `'from'`, as `[x, y, length, degrees]`: as arrows, the default; with `display: 'spike'`, as narrow triangles; or with `display: 'barb'`, as wind barbs, read in `m/s`, `km/h`, `mph` or `knots`, for either `hemisphere`. Arrows are drawn in proportion to the chart's longest arrow, and spikes to its longest spike; `maxLength` sets how long that one is drawn. A `polygon` series draws shapes with any `holes`, hatched in the series' colour. Contour lines with a `color` of their own take a `format` for their levels. A listed contour level of more than 20 decimals, until now written rounded, is an error. Each new error is an `InvalidChartError` naming its place, among them: an option of another display; arrow series, or spike series, whose `maxLength` options differ; a `maxLength` that leaves no room for the plot; a wind of more than 300 knots; a polygon or hole of fewer than 3 corners; and a contour level that its format's `decimals` would round. `VectorSeries`, `VectorDisplay`, `SpeedUnit`, `PolygonSeries` and `ChartPolygon` are exported.

### Patch Changes

- @borrowdale/core@0.16.0
  - @borrowdale/text@0.16.0

## 0.15.0

### Minor Changes

- 6e34b32: Add contours, rasters and density contours. A `contour` series draws a field, a value at every place on two continuous axes, as bands between levels or, with `display: 'lines'`, as a line at each level; a `raster` series fills a cell around each value with its colour. Both take a grid `{ x, y, values }`, with `null` for a gap, or 2 to 2,000 `[x, y, value]` samples, from which a grid of `columns` columns is filled in: with `interpolate: 'linear'` (the default), straight across the triangles that join the samples, or with `'nearest'`, with the value of the nearest sample at each place. Both are coloured through `colorAxis`, whose `step`, `ticks` or class boundaries are also the contour levels, about ten round ones by default. Contour lines with a `color` of their own are off the colour axis and take their own `levels`, a `{ step }` or a list, so they can be drawn over another field. `dataLabels` writes each level on its longest line, clear of other levels. A `relationship` series with `display: 'density2d'` draws lines where the density of its observations reaches each of `shares` of its peak, with an optional `bandwidth` for each axis. A chart whose contours need too much tracing throws a plain `Error`, `Drawing too complex (more than 100000000 cells traced for contours)`. Each other new error is an `InvalidChartError` naming its place, among them: a grid whose rows do not match its columns, or whose places do not keep increasing or keep decreasing; samples drawn at the same spot, or for `'linear'` all on one line, or with triangles that cover no cell; more than 100 levels; `levels` without a `color`; a style `stroke` over lines coloured by value; and a raster whose outer cells reach past what an axis can show. The error for a `color` or a style `fill` on a heatmap, polar heatmap, horizon or calendar now ends "colours it by value", and the one for a `colorAxis` with nothing to colour lists the new series. `ContourSeries`, `RasterSeries`, `ValueGrid`, `ContourDisplay` and `Interpolation` are exported.

### Patch Changes

- @borrowdale/core@0.15.0
  - @borrowdale/text@0.15.0

## 0.14.0

### Minor Changes

- f033994: Add parallel coordinates and parallel sets, two kinds of chart whose `axes` are `{ dimensions }`: 2 to 12 dimensions, each `linear`, `log` or `band` and titled with its `name`, drawn as vertical axes evenly spaced from left to right. A `parallelCoordinates` series draws each row `{ name?, values }`, one value per dimension, as a line in its series' colour; `null` breaks it, and any number of these series share a chart. A `parallelSets` series, the only series of its chart and on band dimensions only, counts its rows `{ values, count? }` into bars as tall as their counts, and joins adjacent dimensions with ribbons coloured by their category of the first dimension, laid out and drawn as a sankey's edges are. The labels of the axes after the first are drawn on white plates. Each new error is an `InvalidChartError` naming its place: a row of the wrong length; a value that is not a category of its band dimension, or not a number its axis can show; a dimension given a `title`; parallel sets on a dimension that is not a band, beside another series, given a `color`, with no rows, with counts adding up to 0, to less than 1e-300 or to more than 1e15, or with more than 28 categories of the first dimension whose rows add up to more than 0. `ParallelAxes`, `ParallelDimension`, `ParallelLinearDimension`, `ParallelLogDimension`, `ParallelBandDimension`, `ParallelCoordinatesSeries`, `ParallelCoordinatesRow`, `ParallelSetsSeries` and `ParallelSetsRow` are exported.

### Patch Changes

- @borrowdale/core@0.14.0
  - @borrowdale/text@0.14.0

## 0.13.0

### Minor Changes

- 1e102c9: Add stream graphs and bump charts. A linear value axis takes `baseline`: `zero` (the default), `silhouette`, which centres each category's areas on 0, or `wiggle`, a stream graph whose baseline moves to keep the layers' slopes level, both ported from d3-shape's stack offsets and laying the areas in series order; only area series may be drawn on such an axis, with values of 0 or more, and not with `percent`. A new `bump` series is ranked in each category against the other bump series, the largest value first and equal values in series order, and drawn at its rank on a new `y` axis of `type: 'rank'`, rank 1 at the top, as a line (`display: 'line'`, the default) or as a band as thick as its value (`display: 'area'`); `null` leaves a category unranked and breaks the line. A new `bump` curve, d3-shape's `curveBumpX` ported (`curveBumpY` with `y` as the band axis), is the bump series' default and is also open to `line`, `area` and `rangeArea` series. `bumpRanks` gives the ranks as the chart gives them, and refuses, with an `InvalidChartError`, more than 100 series, a series of more than 1,000 values, series of different lengths, and values that are not numbers within ±1e15 or `null`. `BumpSeries`, `BumpDisplay`, `RankAxis` and `StackBaseline` are exported. A range area whose low and high are equal at a lone category is now drawn as a dot, where it was a line of no length.

### Patch Changes

- @borrowdale/core@0.13.0
  - @borrowdale/text@0.13.0

## 0.12.0

### Minor Changes

- 3cd6ac4: Add edge bundling to the `hierarchy` series and a new `wordCloud` series. `display: 'edgeBundling'` places a tree's leaves round a circle and draws each of its `edges`, 1 to 450 as the drawing budget allows, each end a leaf named by its path of names, as d3-shape's bundle curve along the tree through the ends' nearest common ancestor, ported; an edge and one the other way between the same leaves draw one curve, named by both. Each edge takes its source leaf's colour and, with values, a width; each leaf is a dot with its name along the radius where its neighbours leave a line of room. A `wordCloud` series writes 1 to 300 words, each at a font size in proportion to its value between `fontSizes` (12 to 48 units by default), turned by the `angles` in turn, and places them largest first along a spiral from the middle of the plot, or of the ellipse inside it with `shape: 'ellipse'`, none crossing another; where a word finds no room, every size shrinks and the words are placed again, up to 10 times, before the chart fails naming the word; placing that takes more than 200 million steps fails as too complex. A word takes a style's fill, its own colour, its group's or the series', the palette's colours darkened for text, so a word cloud tells seven palette colours apart, though some come close for readers with colour blindness, and a word's tooltip names its group. `BundleEdge`, `WordCloudSeries`, `WordCloudWord` and `WordCloudShape` are exported.

### Patch Changes

- 133e571: A legend with no entries, as in a word cloud whose every word has its own colour or a graph whose every node is in a group and has its own colour, now draws nothing and takes no room. With `legend: 'right'` such a chart failed with a plain error about a number that was not finite, rather than being drawn; above or below the plot, it moved the plot by 2 units.
- @borrowdale/core@0.12.0
  - @borrowdale/text@0.12.0

## 0.11.0

### Minor Changes

- 9546367: Add networks and tangled trees to the `graph` series. `display: 'network'` places the nodes with d3-force's layout, ported (link, many-body, x and y, and collide forces, 300 ticks), fits it to the plot by one scale, and draws each edge as a line or, with `links: 'arrow'`, an arrow to its target, the two edges joining two nodes both ways bowing apart; disjoint parts stay together, and a tree's edges draw a force-directed tree. Every node of a network is drawn, one that no edge joins too, each name is kept clear of the other dots, and an arrowhead shortens where two dots are close. `display: 'tangledTree'` puts the nodes in levels by their longest path from a root, along a `direction`, orders each level to keep few crossings, and draws each edge as a curve from parent to child, a node of several parents once; an edge that skips a level bends aside where it would pass over a node. Both take values on every edge or none, drawn as edge widths; an edge of 0 draws nothing and takes no part in the layout, and a node's value is its edges' values in and out. A tangled tree's edges, like a sankey's, must not run in a circle. Each draws at most 300 nodes and 600 edges. `NetworkLinks` is exported.
- daa8897: Draw a stem-and-leaf display as a table, with a key. Its rows now run down from the top of the plot, a line apart, where they were spread over the plot's height by the y axis, which left two stems at the top and the bottom of the plot with nothing between them. A blank line below them, a key reads a value back, such as `1 | 2 = 12`, so a reader can tell what a stem and a leaf stand for. Lines that do not fit the plot's height are an error, as a row wider than the plot already was: make the chart taller, or show fewer stems. For the axes' ranges each line counts as x = 0, and as y = 0 for the first and one less for each next, the blank line and the key included.

### Patch Changes

- @borrowdale/core@0.11.0
  - @borrowdale/text@0.11.0

## 0.10.0

### Minor Changes

- f7036d8: Add graphs: sankeys, chord diagrams and arc diagrams. A `graph` series draws named nodes joined by edges, its `data` the edges, `{ source, target, value? }`, and `nodes` the nodes, `{ name, color?, group? }`, which can be left out to take the nodes from the edges. `display: 'sankey'` draws columns of nodes joined by bands as wide as their values, flowing `right`, `down`, `left` or `up` (`direction`), with d3-sankey's four alignments (`align`); its layout is ported from d3-sankey, and edges that run in a circle are an error naming the edge that closes it. `display: 'chord'` draws the nodes as arcs of a ring joined by ribbons (`links: 'ribbon'`), by ribbons narrowing to an arrowhead for each edge (`'arrow'`), or by lines (`'line'`); its layout is ported from d3-chord. `display: 'arc'` draws the nodes along a horizontal or vertical line (`orientation`), joined by arcs as wide as their values, where the edges give them. Nodes in a `group` share a colour and a legend entry, and each edge takes its source's colour. A graph draws at most 100 nodes and 100 edges as a sankey, 100 and 150 as a chord diagram, and 500 and 400 as an arc diagram, and its values add up to at least 1e-300, as a hierarchy's do. `GraphSeries`, `GraphNode`, `GraphEdge`, `GraphDisplay` and `ChordLinks` are exported.

### Patch Changes

- @borrowdale/core@0.10.0
  - @borrowdale/text@0.10.0

## 0.9.0

### Minor Changes

- a31065a: Add Voronoi diagrams. A `voronoi` series draws up to 1,000 `[x, y]` points on two continuous axes with each point's cell, the part of the plot nearer to it than to any other point (`display: 'cells'`, the default), the edges between the cells (`'mesh'`), their Delaunay triangulation (`'delaunay'`) or their convex hull (`'hull'`). The diagram is worked out from the points where they are drawn, so it follows log and time axes, and each series has its own. Each cell is the plot cut by the bisector with every other point, so the cells cover the plot without gaps or overlaps beyond rounding however close together or nearly in line the points are. Two points drawn at the same spot are an error, and points only a few rounding errors apart are drawn but can be left without a cell. The triangulation is ported from delaunator with robust-predicates' exact orientation test, and its edges and hull from d3-delaunay. `VoronoiSeries` and `VoronoiDisplay` are exported.
- 1d6e19f: Add the Voronoi treemap. A `hierarchy` series with `display: 'voronoi'` divides the plot among its branches, and each parent's cell among its children, in convex cells whose areas d3-voronoi-map's rounds bring near their values' shares: at most 50 rounds, stopping early once the cells are off by less than 1% of the parent's area, added up, which few maps of many or very unequal children reach: the package README gives the errors measured. A value under 1% of its largest sibling's is drawn at 1% of it. It takes `padding`, `sort` and `dataLabels`, and a parent has at most 100 children above 0. Its cells depend on the names, values and sibling order alone: the chart's `seed` changes the strokes, never the cells, and a change inside one branch that keeps its total exactly leaves the other branches' cells in place.

### Patch Changes

- @borrowdale/core@0.9.0
  - @borrowdale/text@0.9.0

## 0.8.0

### Minor Changes

- 2f10ceb: Add trees. A `hierarchy` series now also draws its tree as nodes joined by links: a `tree` running right, left, down or up, tidy or as a dendrogram (`layout: 'cluster'`), its links `curved`, at right angles (`elbow`) or `straight`, each node a dot or, with `shape: 'box'`, its name in a box, as an organisation chart draws it; a `radialTree` around a whole or part circle; an `indentedTree`, which lists it; and a `wordTree`, each word larger for a larger value. With `distance: 'length'`, every node below the root gives its `length` from its parent, so a phylogenetic tree draws its branch lengths. These four displays draw the root, and a leaf may leave out its value, its parents' tooltips then naming them without one. Names are written beside their nodes, cut short to the room they have and left out where they would cross another name or leave the plot. The layouts are d3-hierarchy's tidy tree and cluster, placed with the same arithmetic in every engine. Adding these `display` values widens `HierarchySeries`, and `TreeNode` is the type of their data. `hierarchyPath(names)` writes a node's path as its tooltip names it, `Home › Rent`, for a table or a caption to match.

### Patch Changes

- 7988912: In a treemap, sunburst, icicle or circle packing, a tooltip whose path below the root starts with an empty name now keeps that name's place, as an empty name further down already did: ` › Rent: 1,150` rather than `Rent: 1,150`.
- 4fe7379: The error for a layout node of an unknown kind, which only a layout built by hand can hold, now writes that kind quoted and escaped, as every other rejected value is written, rather than as raw text.
- @borrowdale/core@0.8.0
  - @borrowdale/text@0.8.0

## 0.7.0

### Minor Changes

- 73c213c: Add hierarchies. A `hierarchy` series draws a tree of named values, its `data` the root, as a treemap (tiled `squarify`, `binary`, `dice`, `slice` or `sliceDice`, its `parents` `hidden`, `nested` with each named, or `cascaded`), a sunburst (whole, a semicircle, or with rounded segments), an icicle running in any of four `direction`s (`up` makes a flame graph), or packed circles (`pack`). A leaf's area, or its length across its band, is in proportion to its value, and a parent's value is the sum of its children's. Each branch below the root takes the next palette colour, which every node below it shares unless it gives its own; the legend lists the branches. Names are written inside their marks, cut short with an ellipsis where they do not fit and left out where not one character does, and every mark's tooltip gives its path and value. A tree has at most 2,000 nodes and 10 levels below its root.

### Patch Changes

- @borrowdale/core@0.7.0
  - @borrowdale/text@0.7.0

## 0.6.0

### Minor Changes

- 493f918: Add Venn and Euler diagrams. A `venn` series draws 2 or 3 sets as circles whose areas, and the areas of their overlaps, are in proportion to the sizes given, with a set inside another drawn inside it and sets that share nothing drawn apart. Every overlap must be given, 0 where sets do not overlap; 3 sets that circles cannot draw within 5% of the whole diagram's area, or that would leave a region out, are an error, as are 4 or more. `@borrowdale/core/math` now also exports `acos` and `atan2`, the same in every JavaScript engine.

### Patch Changes

- Updated dependencies [493f918]
  - @borrowdale/core@0.6.0
  - @borrowdale/text@0.6.0

## 0.5.0

### Minor Changes

- 956bbe9: Add charts of parts and units. A `units` series draws each category as a count of equal units: a waffle, the seats of a parliament, rows of pictograms, or a segmented doughnut. A `funnel` series draws stages in turn: a funnel, back to back with another, a pyramid, a funnel area, or the bands of a silhouette given as SVG path data. A `liquid` series shows a level as liquid in a circle or a rectangle. A pie's `breakout` draws one slice's parts as a second pie, a band axis' `weights: "stacks"` sizes a Marimekko chart's columns by their stacks, and a bar's `shape: "pictorial"` repeats a symbol along it.

### Patch Changes

- 8623af9: Errors for a missing image, an image without raster bytes, or one without a Canvas source write the image's name quoted and escaped: a character in the name that could break or disguise a line, such as a bidirectional override, is written as its `\u` escape. The messages show the name in quotes, as in `Missing chart image: "photo"`. A name longer than 100 characters, which only a layout built by hand can hold, is described by its length instead.
- @borrowdale/core@0.5.0
  - @borrowdale/text@0.5.0

## 0.4.0

### Minor Changes

- cf0f2b4: Name the calendar option to change when a date or range is out of bounds, and say when an end is a default. Code that matches on an error's `path` sees these changes:
  
  - a date before a given `from` or after a given `to` is named at its place in `data`, where an omitted `to` was named before;
  - a range of more than 100,000 days names `data` when the data alone span that many days, and otherwise the series, with both ends and which of them is a default, where it always named `to`.
- ed4c47d: Keep a classed colour legend true to the classes it shows. A quantile scale now rejects classes that tied or nearly equal values would leave without a value, also between two different breaks, as documented, and a threshold scale rejects a break its legend cannot write exactly: with a fixed `format.decimals`, one such as 0.5 written as 1, and otherwise one with more than 20 decimals. Both drew a legend that misstated the classes. The two outer labels of a quantize or quantile legend are rounded outward, so they hold every value: a lowest value of `-0.04` written to one decimal is now labelled `-0.1`, not `0.0`.
  
  Colour axis errors name the option to change, and say when a value is a default. Code that matches on an error's `path` sees these changes:
  
  - a colour scale too wide for its legend row, with a title: `legend`, or `''` when the legend is placed by default, not `colorAxis.title`; without a title and placed by default: `''`, not `legend`;
  - a quantile scale with the default 5 classes: `colorAxis`, not `colorAxis.classes`;
  - horizon rows whose `layers` are the default: the series, not its `layers`;
  - a horizon colour axis with only `max`: `colorAxis.max`, not `colorAxis.min`;
  - a diverging scale with no value between its ends for the default midpoint: `colorAxis`, not `colorAxis.midpoint`.
  
  A diverging scale's midpoint error now writes the domain's ends exactly.
- b726aaa: Errors name the option the spec gives, never one it leaves out, and say when a value is a default. Code that matches on an error's `path` sees these changes:
  
  - a sweep of more than a turn with only `startAngle` given, on a pie, a polar angle axis or a gauge dial: `startAngle`, not `endAngle`;
  - nested rings whose angles differ where a ring has the default: that ring, not its `startAngle` or `endAngle`;
  - stacked areas whose curves differ where an area has the default: that series, not its `curve`;
  - a serpentine timeline whose default rows do not fit: `axes.time.path`, not `axes.time.path.rows`;
  - a given density `bandwidth` too small for the samples: `bandwidth`, not the series;
  - a given polynomial `degree` with too few distinct x values: `degree`, not the series.
  
  The messages also say when a value is a default: a ring inside its default hole, a polar chart without a radius axis, and a density whose default bandwidth is too small for its samples.
- cd5b9c8: Reject a histogram edge that the x axis' format cannot write exactly: with a fixed `format.decimals`, one such as 0.5 written as 1, and otherwise one with more than 20 decimals. Each bin's tooltip states its edges, and a rounded edge misstated the bin, or wrote an empty one such as `[1, 1)`.

### Patch Changes

- @borrowdale/core@0.4.0
  - @borrowdale/text@0.4.0

## 0.3.0

### Minor Changes

- 21c6513: Colour cells by value through a chart's new `colorAxis`, with sequential, diverging, quantize, quantile and threshold scales and a ramp or class legend. Draw heatmaps on band or continuous axes, punch cards, hexagon heatmaps and correlation matrices, polar and radar heatmaps, calendar heatmaps over any date range, and horizon charts.
  
  A count cell of a `histogram2d` or `hexbin` series now keeps its hachure density when the chart's or the series' `style` sets `fillStyle` or `hachureGap`.

### Patch Changes

- @borrowdale/core@0.3.0
  - @borrowdale/text@0.3.0

## 0.2.0

### Minor Changes

- 04c51b8: Add histograms for raw numeric samples with explicit bin edges, stacked series, relative frequencies and cumulative counts.
- db29b69: Draw distributions, binned observations, fitted trends, price charts and indicators from raw observations on linear axes.
  
  Expose the portable exponential `exp`, and its argument limit `MAX_EXPONENT`, through `@borrowdale/core/math`.

### Patch Changes

- Updated dependencies [db29b69]
  - @borrowdale/core@0.2.0
  - @borrowdale/text@0.2.0

## 0.1.0

### Minor Changes

- 31fd9ea: First public release. The four packages share one version and are released together. Used in
  Node.js, they need version 22 or later.

### Patch Changes

- Updated dependencies [31fd9ea]
  - @borrowdale/core@0.1.0
  - @borrowdale/text@0.1.0
