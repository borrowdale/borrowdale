// What `@borrowdale/geo` draws maps with. It is not public API and can change in any release: the packages
// depend on each other at exact versions, so each always gets the charts it was built with.
export { BASE_KEYS, checkStyle, readChartBase, type CheckedChartBase } from './chart-base.js';
export { MAX_NAME } from './check-axis.js';
export { sharedColors } from './color-axis.js';
export { colorAxisOf, inkOn, interpolate, isHex } from './color-scale.js';
export { ringsPath } from './curves.js';
export { CENTRED, Drawing, type Extent, type SeedKey, type SketchNode } from './drawing.js';
export { assertRoom } from './frame.js';
export { boxAt } from './label-room.js';
export { colorItem, namedItem, noValueItem, placeLegend, swatchBox, swatchHatching, type LegendItem, type PlacedLegend } from './legend.js';
export { NO_VALUE } from './marks.js';
export { drawTitle, finished } from './page.js';
export { GRID, GRID_WIDTH, hatched, INK, paints, type Paint } from './palette.js';
export { polygonArea, polygonCentroid, polygonContains } from './polygon.js';
export {
  boolean, color, fail, fields, list, MAX_VALUE, nullable, number, oneOf, shortText, show, text, unique, uniqueBy, type Check, type Fields,
} from './read.js';
export type { ChartNode } from './types.js';
