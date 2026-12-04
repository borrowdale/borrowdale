import type { ChartSpec } from '@borrowdale/charts';
import { chart, escape } from './drawing';
import { chartCode, codeBlock } from './gallery';

/** A chart in a focusable region that scrolls sideways on a narrow screen, with a hint saying so. */
export function chartView(title: string, spec: ChartSpec) {
  // The charts package names its image only by a title drawn in the chart. A chart drawn without one,
  // because the panel's heading titles it, takes that title as its accessible name.
  const svg = spec.title === undefined ? chart(spec).replace('<svg ', () => `<svg aria-label="${escape(title)}" `) : chart(spec);
  return `<p class="chart-scroll-hint">Swipe or scroll sideways to explore the chart →</p><div class="chart-view" tabindex="0" role="region" aria-label="${escape(title)} chart">${svg}</div>`;
}
/** A chart's code, collapsed under the chart. */
export function chartCodeDetails(spec: ChartSpec) {
  return `<details class="dashboard-code"><summary>View chart code <span>⌘</span></summary>${codeBlock(chartCode(spec))}</details>`;
}
