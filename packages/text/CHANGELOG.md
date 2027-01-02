# @borrowdale/text

## 0.23.0

### Patch Changes

- 5138ebd: Restore the canvas's state when drawing on it throws. After an error in `drawChart`, such as a font that has not loaded, a figure of several panels left its panel's offset on the canvas, and anything cut to a box left the cut, so the next drawing came out in the wrong place or with parts missing. `drawText` left its font, colour and rotation when the canvas itself threw. What was already drawn stays.
- 4178eea: Draw canvas text as wide as it was measured at the font sizes that browsers change. Firefox rounds a canvas font size to 7 significant bits and draws none larger than 2,000. Text at most fractional sizes, as in word clouds, and at many whole sizes above 128 came out too wide or too narrow there, by up to 1 part in 128, and text above 2,000 far too narrow. `drawText` now sets the nearest size that every browser keeps and scales the canvas to make up the difference. In Chromium and WebKit the edges of letters at such sizes can change shade slightly. Chromium cut some of these sizes to hundredths, so letters there can also move slightly, to where they were measured. Whole sizes up to 128 are drawn as before, and SVG output does not change.
- 0a8bbf8: Draw and measure many labels faster. In Chromium, `drawText`, which draws the labels of `drawChart` too, took most of its time asking the browser whether the font had loaded. It now asks only when a face of the font has not. In one measurement, short labels were drawn about 20 times faster. Measuring text no longer checks the default font again for every label; a font of your own is still checked each time, as it may have changed. In a font split into many files it finds each character without reading every range, as long as a file's ranges ascend and do not overlap. `fontFaceCss` no longer compares every range with every character of the document.
- @borrowdale/core@0.23.0

## 0.22.0

### Patch Changes

- @borrowdale/core@0.22.0

## 0.21.0

### Patch Changes

- @borrowdale/core@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [7c4673f]
  - @borrowdale/core@0.20.0

## 0.19.0

### Patch Changes

- @borrowdale/core@0.19.0

## 0.18.0

### Patch Changes

- @borrowdale/core@0.18.0

## 0.17.0

### Patch Changes

- @borrowdale/core@0.17.0

## 0.16.0

### Patch Changes

- @borrowdale/core@0.16.0

## 0.15.0

### Patch Changes

- @borrowdale/core@0.15.0

## 0.14.0

### Patch Changes

- @borrowdale/core@0.14.0

## 0.13.0

### Patch Changes

- @borrowdale/core@0.13.0

## 0.12.0

### Patch Changes

- @borrowdale/core@0.12.0

## 0.11.0

### Patch Changes

- @borrowdale/core@0.11.0

## 0.10.0

### Patch Changes

- @borrowdale/core@0.10.0

## 0.9.0

### Patch Changes

- @borrowdale/core@0.9.0

## 0.8.0

### Patch Changes

- @borrowdale/core@0.8.0

## 0.7.0

### Patch Changes

- @borrowdale/core@0.7.0

## 0.6.0

### Patch Changes

- Updated dependencies [493f918]
  - @borrowdale/core@0.6.0

## 0.5.0

### Patch Changes

- @borrowdale/core@0.5.0

## 0.4.0

### Patch Changes

- @borrowdale/core@0.4.0

## 0.3.0

### Patch Changes

- @borrowdale/core@0.3.0

## 0.2.0

### Patch Changes

- Updated dependencies [db29b69]
  - @borrowdale/core@0.2.0

## 0.1.0

### Minor Changes

- 31fd9ea: First public release. The four packages share one version and are released together. Used in
  Node.js, they need version 22 or later.

### Patch Changes

- Updated dependencies [31fd9ea]
  - @borrowdale/core@0.1.0
