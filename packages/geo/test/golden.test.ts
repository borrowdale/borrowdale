import { describe, expect, it } from 'vitest';
// Before the package, so the guard also reaches Math references it takes when it loads.
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutMap, toSvgChart } from '@borrowdale/geo';
import goldens from './golden/goldens.json' with { type: 'json' };
import { cases, type Golden } from './support/cases.js';

// Recorded from this package with `npm run goldens geo`, and reviewed, after each deliberate change to what a
// map looks like.
const expected = goldens as unknown as Record<string, Golden>;
const names = cases.map((entry) => entry.name);

describe('golden maps', () => {
  it('has exactly one golden per corpus case, in corpus order', () => {
    expect(Object.keys(expected)).toEqual(names);
  });

  it.each(cases)('$name', ({ name, spec }) => {
    const layout = layoutMap(spec);

    expect({ svg: toSvgChart(layout), missing: layout.missing }).toEqual(expected[name]);
  });
});
