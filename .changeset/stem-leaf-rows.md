---
'@borrowdale/charts': minor
---

Draw a stem-and-leaf display as a table. Its rows now run down from the top of the plot, a line apart, where they were spread over the plot's height by the y axis, which left two stems at the top and the bottom of the plot with nothing between them. Rows that do not fit the plot's height are an error, as a row wider than the plot already was: make the chart taller, or show fewer stems. For the axes' ranges the rows count as before, as x = 0 and as y = 0 for the lowest stem and one less for each next.
