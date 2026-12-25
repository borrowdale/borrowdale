// Draws the insets of a panel: charts and finished drawings that stand on its plot.
import { NOTHING_ASKED } from './cartesian-fit.js';
import type { CheckedInset } from './check-panels.js';
import { visibleIn, type Visible } from './covered.js';
import { PAD, type Rect } from './frame.js';
import { drawContent, hundredths, stageContent, type Content, type DrawnContent, type Stage } from './panel-content.js';
import { fail, show } from './read.js';

/**
 * Draws the insets of a panel, which is drawn already, each over those before it: a white plate, so that nothing under it
 * shows through, and on it what the inset shows, with the padding that a chart or a drawing of the plate's size has.
 */
export function drawInsets(stage: Stage, panel: Content, host: DrawnContent, insets: readonly CheckedInset[]): void {
  const { drawing } = stage;
  const below = [layerOf(panel, host)];
  for (const { free, covered, shows } of insets) {
    const plate = plateOf(free, host);
    for (const layer of below) {
      if ((covered ?? (layer.finished ? 'hide' : 'refuse')) === 'refuse') assertClear(shows.path, plate, layer);
    }
    const content = stageContent(stage, shows);
    const box: Rect = { left: plate.left + PAD, top: plate.top + PAD + content.head, right: plate.right - PAD, bottom: plate.bottom - PAD };
    drawing.push(drawing.plate(plate, ['inset', shows.path]));
    below.push(layerOf(content, drawContent(stage, content, box, NOTHING_ASKED)));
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

/** What an inset can cover: its panel, or an inset before it. */
interface Layer {
  path: string;
  /** Whether it is a finished drawing. */
  finished: boolean;
  visible: () => readonly Visible[];
}

function layerOf({ path, shows }: Content, { group, noted }: DrawnContent): Layer {
  let visible: readonly Visible[] | undefined;
  return { path, finished: !('placed' in shows), visible: () => (visible ??= visibleIn([group], noted)) };
}

/** Fails where an inset hides something of a layer below it. */
function assertClear(path: string, plate: Rect, { path: below, visible }: Layer): void {
  const covered = visible().filter(({ touches }) => touches(plate));
  for (const kind of ['mark', 'noted', 'label'] as const) {
    const [first, ...others] = covered.filter((one) => one.kind === kind);
    if (!first) continue;
    const what = kind === 'noted' ? `${first.name} of ${below}`
      : others.length === 0 ? `the ${kind} ${show(first.name)} of ${below}` : `${others.length + 1} ${kind}s of ${below}, such as ${show(first.name)}`;
    fail(path, `covers ${what}: move it, or allow it with covered: "hide"`);
  }
}
