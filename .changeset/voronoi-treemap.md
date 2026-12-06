---
'@borrowdale/charts': minor
---

Add the Voronoi treemap. A `hierarchy` series with `display: 'voronoi'` divides the plot among its branches, and each parent's cell among its children, in convex cells whose areas come within 1% of the parent's area of their values' shares, added up, as d3-voronoi-map's rounds bring them. A value under 1% of its largest sibling's is drawn at 1% of it. It takes `padding`, `sort` and `dataLabels`, and a parent has at most 100 children above 0. Its cells depend on the names and values alone: the chart's `seed` changes the strokes, never the cells, and a change inside one branch that keeps its total leaves the other branches' cells in place.
