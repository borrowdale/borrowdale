# @borrowdale/geo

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
