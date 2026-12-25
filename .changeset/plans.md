---
"@borrowdale/geo": minor
---

Draw a plan: a floor, a theatre or anything else that is no globe. `map` takes `{ type: 'Plan', regions }`, each region an SVG `path`, with an `id` and a `name` if you like. The plan fills the drawing, a wall that two regions draw alike is drawn once, and series, legend, labels and borders work as on a map of the globe. Names are written on its regions by default. `Plan` and `PlanRegion` are exported.
