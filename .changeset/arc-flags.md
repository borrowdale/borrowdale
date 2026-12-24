---
"@borrowdale/core": patch
"@borrowdale/charts": patch
---

Read the two flags of an arc in path data that are written without a space, as in `a1 1 0 011 1`. Programs that make SVG files smaller write them so, and such a path failed with an error or, with several arcs in a row, could come out wrong. A second flag written as a decimal after a plain first one, as in `0 1.0`, is now read as SVG reads it, as `1` and `.0`, and no longer as the flag alone.
