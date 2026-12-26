import { beforeAll, describe, expect, it } from 'vitest';
import goldens from './golden/goldens.json' with { type: 'json' };
import { ENGINES, evaluateIn } from '../../core/test/support/browsers.js';
import { cases, figures, type Golden } from './support/cases.js';
import type * as InBrowser from './support/in-browser.js';

// Lays out the whole golden corpus in headless Chromium, Firefox and WebKit and compares it with the
// goldens, which golden.test.ts checks against Node: every projected, clipped and drawn point must match.

const expected = goldens as unknown as Record<string, Golden>;

describe.each(ENGINES)('%s parity', (engine) => {
  let rendered: Record<string, Golden> = {};

  beforeAll(async () => {
    rendered = await evaluateIn(
      engine,
      new URL('./support/in-browser.ts', import.meta.url),
      'borrowdaleGeo',
      '',
      (recorded: { cases: typeof cases; figures: typeof figures }) => {
        const { drawn, layoutMap, layoutPanels, toSvgChart } = (globalThis as unknown as { borrowdaleGeo: typeof InBrowser }).borrowdaleGeo;
        const layouts = [
          ...recorded.cases.map(({ name, spec }) => ({ name, layout: layoutMap(spec) })),
          ...recorded.figures.map(({ name, spec, drawings }) => ({ name, layout: layoutPanels(spec, { drawings: drawn(drawings) }) })),
        ];
        return Object.fromEntries(layouts.map(({ name, layout }) => [name, { svg: toSvgChart(layout), missing: layout.missing }]));
      },
      { cases, figures },
    );
  }, 120_000);

  it(`lays out exactly the corpus in ${engine}`, () => {
    expect(Object.keys(rendered)).toEqual(Object.keys(expected));
  });

  it.each([...cases, ...figures])(`$name is byte for byte the same in ${engine}`, ({ name }) => {
    expect(rendered[name]).toEqual(expected[name]);
  });
});
