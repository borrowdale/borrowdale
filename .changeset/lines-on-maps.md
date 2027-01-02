---
"@borrowdale/geo": minor
---

Join places on a map with lines, in two new series. `route` draws each as a thin line, and `flow` as a band as wide as its `size`. Flows end in an arrowhead, and routes do with `links: 'arrow'`. Lines take the shortest way over the globe, across 180° and behind its horizon too, and on a plan the straight one. A row gives where a line starts and ends as `from` and `to`, each a place as in the other series, and may give stops in `via`. `bend` pushes lines to the right of their way, so that the way there and the way back part: flows have one by default. `labels` writes names or values in the middle of lines. The size axis and its legend serve flows, and a `value` in the rows colours lines through the colour axis.
