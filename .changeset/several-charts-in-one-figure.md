---
'@borrowdale/charts': minor
---

Add `layoutPanels`, which lays out a figure of up to 100 charts in a grid, for the same three renderers as `layoutChart`: its spec is a `PanelsSpec`, and each chart in it a `PanelSpec`. The plots of a column and those of a row line up, whatever room their labels need, and a panel can span several columns and rows. With `share`, panels show one scale for `x`, for `y` or for their colours: equal values then stand at the same place in plots of the same length, or have the same colour, and the labels of an axis are written once for each column or row. A name has one colour in every panel and stands in the legend once. Errors name the panel, and both places where two panels do not agree. The `nodes` of a layout can now hold a `group`, which moves the nodes in it: code of your own that walks them has to step into it, as into `mark` and `clip`.
