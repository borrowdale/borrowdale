---
"@borrowdale/charts": minor
---

Put a chart on another, and a map beside one. `layoutPanels` draws `insets` on the plot of a panel, such as a close-up in an empty corner: `left`, `right`, `top` and `bottom` say how much of the plot stays free. An inset that would hide marks or labels is an error that counts them, unless it has `covered: 'hide'`. A panel or an inset can also hold a finished drawing, such as a map of `@borrowdale/geo`: the spec names it with `drawing`, and the new option `drawings` has a function that lays it out in the size of its place, so that a map cut to a `fit` box lines up with the plots beside it, unless it has a title or a legend of its own. `InsetSpec`, `DrawingPanelSpec`, `LayoutPanelsOptions`, `PanelDrawing` and `DrawingBox` are exported. In TypeScript, the `panels` of a `PanelsSpec` can now hold a chart or a finished drawing, whose `series` is `undefined`, so code that reads the `series` of a panel has to check for that first.
