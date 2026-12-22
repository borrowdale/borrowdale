// What the layout of a chart or a map starts and ends with: its title, and the drawing as the renderers take it.
import type { CheckedChartBase } from './chart-base.js';
import type { Drawing } from './drawing.js';
import { GAP, PAD, type Rect } from './frame.js';
import type { ChartLayout } from './types.js';

const TITLE_GROWTH = 4;

/** Draws the title, if there is one, and returns the room left under it. */
export function drawTitle(drawing: Drawing, chart: CheckedChartBase): Rect {
  const rect: Rect = { left: PAD, top: PAD, right: chart.width - PAD, bottom: chart.height - PAD };
  if (chart.title !== undefined) {
    const size = chart.fontSize + TITLE_GROWTH;
    const position = { x: chart.width / 2, y: rect.top, anchor: 'middle' as const, baseline: 'top' as const };
    const title = drawing.fit(chart.title, rect.right - rect.left, 'title', size);
    drawing.push(drawing.text(title, { ...position, fontSize: size }));
    rect.top += drawing.lineHeight(size) + GAP;
  }
  return rect;
}

/** The layout of everything drawn. */
export function finished(drawing: Drawing, chart: CheckedChartBase): ChartLayout {
  return {
    width: chart.width,
    height: chart.height,
    ...(chart.title === undefined ? {} : { title: chart.title }),
    family: chart.font.family,
    nodes: drawing.nodes,
    labels: drawing.labels,
    missing: drawing.missing,
  };
}
