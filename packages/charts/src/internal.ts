// What `@borrowdale/geo` draws maps with. It is not public API and can change in any release: the packages
// depend on each other at exact versions, so each always gets the charts it was built with.
export { openHead } from './arrow.js';
export { BASE_KEYS, checkStyle, readChartBase, type CheckedChartBase } from './chart-base.js';
export { MAX_NAME, readNumberFormat } from './check-axis.js';
export { checkColorAxis, COLOR_AXIS_KEYS, sharedAxis } from './color-axis.js';
export { classOf, colorAxisOf, colorScaleOf, inkOn, interpolate, isHex, SCHEMES, type CheckedColorAxis, type ColorScale } from './color-scale.js';
export { contourLines, contoursOf } from './contour-geometry.js';
export { ringsPath } from './curves.js';
export { decimalsOf, writesExactly } from './decimals.js';
export { CENTRED, Drawing, START, Steps, type Extent, type SeedKey, type SketchNode } from './drawing.js';
export { assertRoom } from './frame.js';
export { sliceShape } from './geometry.js';
export { boxAt, LabelRoom, takeRoom } from './label-room.js';
export { colorItem, namedItem, noValueItem, placeLegend, SWATCH, swatchBox, swatchHatching, type LegendItem, type PlacedLegend } from './legend.js';
export { NO_VALUE, solid } from './marks.js';
export { drawTitle, finished } from './page.js';
export { GRID, GRID_WIDTH, hatchableWidth, hatched, INK, ownPaint, paints, type Paint } from './palette.js';
export { clipHalfPlane, polygonArea, polygonCentroid, polygonContains } from './polygon.js';
export {
  aSeries, boolean, color, enumerated, fail, fields, list, MAX_VALUE, nullable, number, oneOf, probe, rising, shortText, show, text, unique, uniqueBy, type Check, type Fields,
} from './read.js';
export { formatShare, formatValue } from './scale.js';
export type { ChartNode } from './types.js';
