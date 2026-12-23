import type { ChartSpec, PanelsSpec } from '@borrowdale/charts';
import statisticalExamples from '../../../../apps/examples/statistical-cases.json' with { type: 'json' };
import corpus from '../golden/corpus.json' with { type: 'json' };
import goldens from '../golden/goldens.json' with { type: 'json' };
import panels from '../golden/panels.json' with { type: 'json' };

/** What a golden holds of a chart, or of a figure of several. */
export type Golden = { svg: string; missing: string[] };

/** Every recorded chart, in the order the goldens hold them. */
export const charts = [...corpus, ...statisticalExamples] as unknown as { name: string; spec: ChartSpec }[];
/** Every recorded figure of several charts: the goldens hold them after the charts. */
export const figures = panels as unknown as { name: string; spec: PanelsSpec }[];

/**
 * What each of them is drawn as, by name: recorded from this package with `npm run goldens charts`, and reviewed, after
 * each deliberate change to what a chart looks like.
 */
export const goldenOf = goldens as unknown as Record<string, Golden>;
