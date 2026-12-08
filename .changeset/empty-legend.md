---
'@borrowdale/charts': patch
---

A legend with no entries, as in a word cloud whose every word has its own colour or a graph whose every node is in a group and has its own colour, now draws nothing and takes no room. With `legend: 'right'` such a chart failed with a plain error about a number that was not finite, rather than being drawn; above or below the plot, it moved the plot by 2 units.
