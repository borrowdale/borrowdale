---
'@borrowdale/charts': minor
---

Add volume bars, horizontal histograms and a size for points. A `market` series with `display: 'volume'` draws a hatched bar from 0 for what was traded in each session, given as one number a session, 0 or more. A `histogram` with `orientation: 'horizontal'` puts its bins along y, with bars from 0 to the right; a chart whose histograms run different ways is an error. `symbolSize`, on `scatter` and `polarScatter` series, sets how far across each point's symbol or image is, 2 to 60 units, 6 by default; the labels around a polar chart move out to make room for larger points, and points of more than 6 units in a series with `dataLabels` are hatched, so that their values can be read. A `symbolSize` that leaves no room for the plot is an `InvalidChartError`, which names the option where it can tell that it is the cause.
