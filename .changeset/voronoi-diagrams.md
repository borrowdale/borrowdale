---
'@borrowdale/charts': minor
---

Add Voronoi diagrams. A `voronoi` series draws up to 1,000 `[x, y]` points on two continuous axes with each point's cell, the part of the plot nearer to it than to any other point (`display: 'cells'`, the default), the edges between the cells (`'mesh'`), their Delaunay triangulation (`'delaunay'`) or their convex hull (`'hull'`). The diagram is worked out from the points where they are drawn, so it follows log and time axes, and each series has its own. Each cell is the plot cut by the bisector with every other point, so the cells cover the plot without gaps or overlaps however close together or nearly in line the points are, and two points drawn at the same spot are an error. The triangulation is ported from delaunator with robust-predicates' exact orientation test, and its edges and hull from d3-delaunay. `VoronoiSeries` and `VoronoiDisplay` are exported.
