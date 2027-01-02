---
"@borrowdale/text": patch
"@borrowdale/charts": patch
---

Draw and measure many labels faster. In Chromium, `drawText`, which draws the labels of `drawChart` too, took most of its time asking the browser whether the font had loaded. It now asks only when a face of the font has not. In one measurement, short labels were drawn about 20 times faster. Measuring text no longer checks the default font again for every label; a font of your own is still checked each time, as it may have changed. In a font split into many files it finds each character without reading every range, as long as a file's ranges ascend and do not overlap. `fontFaceCss` no longer compares every range with every character of the document.
