---
"@borrowdale/charts": patch
---

Name the clip paths of an SVG by their place and size. Until now they were numbered, so of two SVG strings on one page without an `idPrefix` of their own, the second was cut by the clip path of the first in some browsers, and could stay empty. Pictorial bars and stacked pictorials have clip paths, and so do insets. Only these ids differ: every chart looks as before. An `idPrefix` for each SVG string is still the safe choice, and needed for gradients and images.
