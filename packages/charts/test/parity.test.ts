import { beforeAll, describe, expect, it } from 'vitest';
import type * as Charts from '@borrowdale/charts';
import { ENGINES, evaluateIn } from '../../core/test/support/browsers.js';
import { charts, figures, goldenOf, type Golden } from './support/cases.js';

// Lays out the whole golden corpus in headless Chromium, Firefox and WebKit and compares it with the
// goldens, which golden.test.ts checks against Node: every scale, tick, label position and stroke
// must match.

describe.each(ENGINES)('%s parity', (engine) => {
  let rendered: Record<string, Golden> = {};

  beforeAll(async () => {
    rendered = await evaluateIn(
      engine,
      new URL('../src/index.ts', import.meta.url),
      'borrowdaleCharts',
      '',
      (recorded: { charts: typeof charts; figures: typeof figures }) => {
        const { layoutChart, layoutPanels, toSvgChart } = (globalThis as unknown as { borrowdaleCharts: typeof Charts }).borrowdaleCharts;
        const layouts = [
          ...recorded.charts.map(({ name, spec }) => ({ name, layout: layoutChart(spec) })),
          ...recorded.figures.map(({ name, spec }) => ({ name, layout: layoutPanels(spec) })),
        ];
        return Object.fromEntries(layouts.map(({ name, layout }) => [name, { svg: toSvgChart(layout), missing: [...layout.missing] }]));
      },
      { charts, figures },
    );
  }, 120_000);

  it(`lays out exactly the corpus in ${engine}`, () => {
    expect(Object.keys(rendered)).toEqual(Object.keys(goldenOf));
  });

  it.each([...charts, ...figures])(`$name is byte for byte the same in ${engine}`, ({ name }) => {
    expect(rendered[name]).toEqual(goldenOf[name]);
  });
});
