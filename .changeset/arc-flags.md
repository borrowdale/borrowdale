---
"@borrowdale/core": patch
"@borrowdale/charts": patch
---

Read the two flags of an arc in path data that are written without a space, as in `a1 1 0 011 1`. Programs that make SVG files smaller write them so, and such a path failed with an error or, with several arcs in a row, could come out wrong. A flag is now one digit, `0` or `1`, as in SVG. One written with more, as `1.0`, `01` or `1e0`, was taken for the flag before. What follows its first digit is now read as the next number, so such a path usually ends in an error: write the flag as one digit.
