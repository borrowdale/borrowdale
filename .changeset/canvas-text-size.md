---
"@borrowdale/text": patch
"@borrowdale/charts": patch
---

Draw canvas text as wide as it was measured at the font sizes that browsers change. Firefox rounds a canvas font size to 7 significant bits and draws none larger than 2,000. Text at most fractional sizes, as in word clouds, and at many whole sizes above 128 came out too wide or too narrow there, by up to 1 part in 128, and text above 2,000 far too narrow. `drawText` now sets the nearest size that every browser keeps and scales the canvas to make up the difference. In Chromium and WebKit the edges of letters at such sizes can change shade slightly. Chromium cut some of these sizes to hundredths, so letters there can also move slightly, to where they were measured. Whole sizes up to 128 are drawn as before, and SVG output does not change.
