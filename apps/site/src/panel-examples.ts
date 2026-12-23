import type { PanelsSpec } from '@borrowdale/charts';
import panelCases from '../../../packages/charts/test/golden/panels.json';

/** A figure of several charts in the collection. */
export type PanelExample = { name: string; spec: PanelsSpec };

export const panelExamples = panelCases as unknown as PanelExample[];
