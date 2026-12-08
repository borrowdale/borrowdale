---
'@borrowdale/charts': minor
---

Draw a stem-and-leaf display as a table, with a key. Its rows now run down from the top of the plot, a line apart, where they were spread over the plot's height by the y axis, which left two stems at the top and the bottom of the plot with nothing between them. A blank line below them, a key reads a value back, such as `1 | 2 = 12`, so a reader can tell what a stem and a leaf stand for. Lines that do not fit the plot's height are an error, as a row wider than the plot already was: make the chart taller, or show fewer stems. For the axes' ranges each line counts as x = 0, and as y = 0 for the first and one less for each next, the blank line and the key included.
