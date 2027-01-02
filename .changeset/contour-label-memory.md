---
'@borrowdale/charts': patch
---

Lay out a chart with many series of labelled contour lines in about as much memory as the same chart without labels. With `dataLabels`, the grid of each such series stayed in memory until the last contour had been drawn, or the next raster or filled contour was reached. A service that draws charts from specs it does not control should upgrade, as such a chart could use up its memory. Where another series that writes text stands between a labelled contour and a later contour, with or without labels, `layout.labels` and `layout.missing` can list the same entries in another order than before.
