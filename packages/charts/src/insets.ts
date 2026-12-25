// Draws the insets of a panel: charts and finished drawings that stand on its plot.
import { NOTHING_ASKED } from './cartesian-fit.js';
import type { CheckedInset } from './check-panels.js';
import { assertRoom, PAD, type Rect } from './frame.js';
import { drawContent, hundredths, stageContent, type DrawnContent, type Stage } from './panel-content.js';
import { inPanel } from './panel-errors.js';

/**
 * Draws an inset on its host, which is drawn already: a white plate, so that nothing of the host shows through, and on it
 * what the inset shows, with the padding that a chart or a finished drawing of the plate's size has.
 */
export function drawInset(stage: Stage, { free, shows }: CheckedInset, { group, plot }: DrawnContent): void {
  const { drawing, figure: { width, height } } = stage;
  const [across, down] = [plot.right - plot.left, plot.bottom - plot.top];
  const plate: Rect = {
    left: hundredths(group.x + plot.left + free.left * across),
    top: hundredths(group.y + plot.top + free.top * down),
    right: hundredths(group.x + plot.right - free.right * across),
    bottom: hundredths(group.y + plot.bottom - free.bottom * down),
  };
  const content = stageContent(stage, shows);
  const box: Rect = { left: plate.left + PAD, top: plate.top + PAD + content.head, right: plate.right - PAD, bottom: plate.bottom - PAD };
  if ('chart' in shows) inPanel(shows, () => assertRoom(box, width, height));
  drawing.push(drawing.plate(plate, ['inset', shows.path]));
  drawContent(stage, content, box, NOTHING_ASKED);
}
