import type { PanelsSpec } from '@borrowdale/charts';
import panelCases from '../../../packages/charts/test/golden/panels.json';

/** A figure of several charts in the collection. */
export type PanelExample = { name: string; spec: PanelsSpec };

export const panelExamples = panelCases as unknown as PanelExample[];

/** The code of a figure up to its `svg`. */
export function panelsCode({ spec }: PanelExample, seed: string | number): string {
  return `import { layoutPanels, toSvgChart } from '@borrowdale/charts';\nimport { excalifontFiles } from '@borrowdale/text/excalifont-files';\n\nconst spec = ${JSON.stringify({ ...spec, seed }, null, 2)};\n\nconst svg = toSvgChart(layoutPanels(spec), { fontFiles: excalifontFiles });`;
}
