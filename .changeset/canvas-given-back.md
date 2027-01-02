---
"@borrowdale/text": patch
"@borrowdale/charts": patch
---

Restore the canvas's state when drawing on it throws. After an error in `drawChart`, such as a font that has not loaded, a figure of several panels left its panel's offset on the canvas, and anything cut to a box left the cut, so the next drawing came out in the wrong place or with parts missing. `drawText` left its font, colour and rotation when the canvas itself threw. What was already drawn stays.
