import { describe, expect, it } from 'vitest';
// Before the package, so the guard also reaches Math references it takes when it loads.
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, layoutPanels, toSvgChart } from '@borrowdale/charts';
import corpus from './golden/corpus.json' with { type: 'json' };
import cartesianExamples from '../../../apps/examples/cartesian-cases.json' with { type: 'json' };
import timeExamples from '../../../apps/examples/time-cases.json' with { type: 'json' };
import gridExamples from '../../../apps/examples/grid-cases.json' with { type: 'json' };
import proportionExamples from '../../../apps/examples/proportion-cases.json' with { type: 'json' };
import hierarchyExamples from '../../../apps/examples/hierarchy-cases.json' with { type: 'json' };
import graphExamples from '../../../apps/examples/graph-cases.json' with { type: 'json' };
import parallelExamples from '../../../apps/examples/parallel-cases.json' with { type: 'json' };
import fieldExamples from '../../../apps/examples/field-cases.json' with { type: 'json' };
import { charts, figures, goldenOf } from './support/cases.js';

const names = [...charts, ...figures].map((entry) => entry.name);

describe('golden charts', () => {
  it('has exactly one golden per corpus case, in corpus order', () => {
    expect(Object.keys(goldenOf)).toEqual(names);
  });

  // The example scripts render these, so they are recorded and reviewed here too.
  it.each([...cartesianExamples, ...timeExamples, ...gridExamples, ...proportionExamples, ...hierarchyExamples, ...graphExamples, ...parallelExamples, ...fieldExamples])('holds the example $name', (example) => {
    expect(corpus).toContainEqual(example);
  });

  it.each(charts)('$name', ({ name, spec }) => {
    const layout = layoutChart(spec);

    expect({ svg: toSvgChart(layout), missing: layout.missing }).toEqual(goldenOf[name]);
  });

  it.each(figures)('$name', ({ name, spec }) => {
    const layout = layoutPanels(spec);

    expect({ svg: toSvgChart(layout), missing: layout.missing }).toEqual(goldenOf[name]);
  });
});
