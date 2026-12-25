---
"@borrowdale/geo": minor
---

Draw each region of a map as large as a value. A `cartogram` series takes `[id, size]` rows, or `[id, size, value]` rows coloured through the colour axis, and shrinks each region where it lies until its area stands in proportion to its size, over the pale outlines of the map. It needs a projection that keeps areas in proportion, or a plan. `CartogramSeries` and `CartogramSize` are exported.
