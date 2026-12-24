---
"@borrowdale/geo": minor
---

Colour the regions of a map by value, or in groups. `series` takes a `choropleth`, `[id, value]` rows coloured through the same `colorAxis` as charts, and `regions`, a list of ids in one colour. A map can have a `legend`, and `labels` writes names or values on the regions where they fit. A region without a value is hatched in grey, and a row whose id no region has is an error that names it; `unmatched: 'leave-out'` leaves such rows out instead. A map without `series` looks as before; the lines that close the gaps between regions without a border now lie under the regions. `MapSeries`, `MapSeriesBase`, `MapSeriesType`, `ChoroplethSeries`, `RegionsSeries`, `UnmatchedRows`, `MapLabels`, `ColorAxis` and `LegendPosition` are exported.
