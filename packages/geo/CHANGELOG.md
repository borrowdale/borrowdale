# @borrowdale/geo

## 0.21.0

### Patch Changes

- eed9468: Find the place of a name or a value faster on a region of many positions. Where the middle of a region had no room, the search went over all of its borders for each of some 500 places: a region drawn with 100,000 positions took up to 3 seconds more with a name than without, and now takes about half a second more at most. One whose name had room at the next place tried can take a few tenths of a second longer than before. Every label stays where it was.
- Updated dependencies [c156120]
- Updated dependencies [0509e60]
  - @borrowdale/charts@0.21.0
  - @borrowdale/core@0.21.0
  - @borrowdale/text@0.21.0

## 0.20.0

### Minor Changes

- 36f2ad0: Draw a plan: a floor, a theatre or anything else that is no globe. `map` takes `{ type: 'Plan', regions }`, each region an SVG `path`, with an `id` and a `name` if you like. The plan fills the drawing, a wall that two regions draw alike is drawn once, and series, legend, labels and borders work as on a map of the globe. Names are written on its regions by default. `Plan` and `PlanRegion` are exported.
- 01fbcee: Draw each region of a map as large as a value. A `cartogram` series takes `[id, size]` rows, or `[id, size, value]` rows coloured through the colour axis, and shrinks each region where it lies until its area stands in proportion to its size, over the pale outlines of the map. It needs a projection that keeps areas in proportion, or a plan. `CartogramSeries` and `CartogramSize` are exported.
- e28b127: Colour the regions of a map by two values at once. A `bivariate` series takes `[id, x, y]` rows, divides each value into three classes, by thirds or by `breaks` of your own, and gives each region one of nine colours. The legend shows them as a square with both titles and the breaks. `BivariateSeries`, `BivariateValue` and `NumberFormat` are exported.

### Patch Changes

- Updated dependencies [7c4673f]
  - @borrowdale/core@0.20.0
  - @borrowdale/charts@0.20.0
  - @borrowdale/text@0.20.0

## 0.19.0

### Minor Changes

- ce9b700: Colour the regions of a map by value, or in groups. `series` takes a `choropleth`, `[id, value]` rows coloured through the same `colorAxis` as charts, and `regions`, a list of ids in one colour. A map can have a `legend`, and `labels` writes names or values on the regions where they fit. A region without a value is hatched in grey, and a row whose id no region has is an error that names it; `unmatched: 'leave-out'` leaves such rows out instead. A map without `series` looks as before; the lines that close the gaps between regions without a border now lie under the regions. `MapSeries`, `MapSeriesBase`, `MapSeriesType`, `ChoroplethSeries`, `RegionsSeries`, `UnmatchedRows`, `MapLabels`, `ColorAxis` and `LegendPosition` are exported.

### Patch Changes

- Updated dependencies [03f6fd5]
- Updated dependencies [49823b0]
  - @borrowdale/charts@0.19.0
  - @borrowdale/core@0.19.0
  - @borrowdale/text@0.19.0

## 0.18.0

### Patch Changes

- Updated dependencies [247f529]
  - @borrowdale/charts@0.18.0
  - @borrowdale/core@0.18.0
  - @borrowdale/text@0.18.0

## 0.17.0

### Minor Changes

- 53ba9c2: `@borrowdale/geo` is a new package for hand-drawn maps. `layoutMap` lays out GeoJSON or TopoJSON for the same
  renderers as a chart, in seven projections: Equal Earth, Natural Earth, equirectangular, Mercator, an orthographic
  globe, and azimuthal and conic equal-area ones. A border two regions share is drawn once, `borders: 'coast'` draws the
  coastlines alone, and a region's tooltip is its name. `@borrowdale/geo/countries-110m` holds a map of 177 countries and
  territories, made with Natural Earth.

### Patch Changes

- Updated dependencies [5e337db]
  - @borrowdale/charts@0.17.0
  - @borrowdale/core@0.17.0
  - @borrowdale/text@0.17.0
