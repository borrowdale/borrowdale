# @borrowdale/geo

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
