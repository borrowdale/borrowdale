// Draws the insets of a panel: charts and finished drawings that stand on its plot.
import { NOTHING_ASKED } from './cartesian-fit.js';
import type { CheckedInset } from './check-panels.js';
import { PAD, type Rect } from './frame.js';
import { drawContent, hundredths, stageContent, type DrawnContent, type Stage } from './panel-content.js';
import { fail, show } from './read.js';

/**
 * Draws the insets of a panel, which is drawn already, each over those before it: a white plate, so that nothing under it
 * shows through, and on it what the inset shows, with the padding that a chart or a drawing of the plate's size has. All of
 * it is cut off at the edge of the plate, as strokes can be wide or rough enough to reach far past it, over data that only
 * the plate is held against.
 */
export function drawInsets(stage: Stage, panel: DrawnContent, insets: readonly CheckedInset[]): void {
  const { drawing } = stage;
  const below = [panel];
  for (const { free, covered, shows } of insets) {
    const plate = plateOf(free, panel);
    for (const one of below) {
      if ((covered ?? (one.finished ? 'hide' : 'refuse')) === 'refuse') assertClear(shows.path, plate, one);
    }
    const content = stageContent(stage, shows);
    const box: Rect = { left: plate.left + PAD, top: plate.top + PAD + content.head, right: plate.right - PAD, bottom: plate.bottom - PAD };
    drawing.push(drawing.plate(plate, ['inset', shows.path]));
    below.push(drawContent(stage, content, box, NOTHING_ASKED, plate));
  }
}

/** Where an inset stands in the figure: on the plot of its host, but for the shares that it keeps free. */
function plateOf(free: Rect, { group, plot }: DrawnContent): Rect {
  const [across, down] = [plot.right - plot.left, plot.bottom - plot.top];
  return {
    left: hundredths(group.x + plot.left + free.left * across),
    top: hundredths(group.y + plot.top + free.top * down),
    right: hundredths(group.x + plot.right - free.right * across),
    bottom: hundredths(group.y + plot.bottom - free.bottom * down),
  };
}

/** Fails where an inset hides something of its panel, or of an inset before it. */
function assertClear(path: string, plate: Rect, { path: host, visible }: DrawnContent): void {
  const hidden = visible().filter(({ touches }) => touches(plate));
  for (const kind of ['mark', 'noted', 'label'] as const) {
    const [first, ...others] = hidden.filter((one) => one.kind === kind);
    if (!first) continue;
    const what = kind === 'noted' ? `${first.name} of ${host}`
      : others.length === 0 ? `the ${kind} ${show(first.name)} of ${host}` : `${others.length + 1} ${kind}s of ${host}, such as ${show(first.name)}`;
    fail(path, `covers ${what}: move it, or allow it with covered: "hide"`);
  }
}
