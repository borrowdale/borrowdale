import { beforeAll, describe, expect, it } from 'vitest';
import type { ChartLayout } from '@borrowdale/charts';
import type { MapSpec } from '@borrowdale/geo';
import goldens from './golden/goldens.json' with { type: 'json' };
import { ENGINES, evaluateIn } from '../../core/test/support/browsers.js';
import { cases, type Golden } from './support/cases.js';

// Lays out the whole golden corpus in headless Chromium, Firefox and WebKit and compares it with the
// goldens, which golden.test.ts checks against Node: every projected, clipped and drawn point must match.

type Geo = { layoutMap: (spec: MapSpec) => ChartLayout; toSvgChart: (layout: ChartLayout) => string };

const expected = goldens as unknown as Record<string, Golden>;

describe.each(ENGINES)('%s parity', (engine) => {
  let rendered: Record<string, Golden> = {};

  beforeAll(async () => {
    rendered = await evaluateIn(
      engine,
      new URL('../src/index.ts', import.meta.url),
      'borrowdaleGeo',
      '',
      (entries: typeof cases) => {
        const { layoutMap, toSvgChart } = (globalThis as unknown as { borrowdaleGeo: Geo }).borrowdaleGeo;
        return Object.fromEntries(
          entries.map((entry) => {
            const layout = layoutMap(entry.spec);
            return [entry.name, { svg: toSvgChart(layout), missing: layout.missing }];
          }),
        );
      },
      cases,
    );
  }, 120_000);

  it(`lays out exactly the corpus in ${engine}`, () => {
    expect(Object.keys(rendered)).toEqual(Object.keys(expected));
  });

  it.each(cases)(`$name is byte for byte the same in ${engine}`, ({ name }) => {
    expect(rendered[name]).toEqual(expected[name]);
  });
});
