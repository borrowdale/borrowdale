// What `npm run goldens` records for each package, and a test checks without recording. Nothing here writes.
// A recorder returns the folder of its goldens (seen from this one), a function that draws one case, and
// any cases from outside the corpus. Each package is imported only when its recorder is called, so this
// runs in a checkout that lacks the others.
export const recorders = {
  async core() {
    const { sketch } = await import('@borrowdale/core');
    return { dir: '../packages/core/test/golden', render: ({ shape, options }) => sketch(shape, options) };
  },
  async fills() {
    const { pattern } = await import('@borrowdale/fills');
    return { dir: '../packages/fills/test/golden', render: ({ options }) => pattern(options) };
  },
  async text() {
    const { layoutText, toSvgText } = await import('@borrowdale/text');
    const render = ({ text, options, style }) => {
      const layout = layoutText(text, options);
      return { ...layout, svg: toSvgText(layout, style) };
    };
    return { dir: '../packages/text/test/golden', render };
  },
  async charts() {
    const { layoutChart, layoutPanels, toSvgChart } = await import('@borrowdale/charts');
    const { default: examples } = await import('../apps/examples/statistical-cases.json', { with: { type: 'json' } });
    const { default: figures } = await import('../packages/charts/test/golden/panels.json', { with: { type: 'json' } });
    const render = ({ spec }) => {
      const layout = 'panels' in spec ? layoutPanels(spec) : layoutChart(spec);
      return { svg: toSvgChart(layout), missing: layout.missing };
    };
    return { dir: '../packages/charts/test/golden', render, additional: [...examples, ...figures] };
  },
  async geo() {
    const { layoutMap, toSvgChart } = await import('@borrowdale/geo');
    const { layoutPanels } = await import('@borrowdale/charts');
    const { countries } = await import('@borrowdale/geo/countries-110m');
    const { default: maps } = await import('../packages/geo/test/golden/maps.json', { with: { type: 'json' } });
    // Figures whose drawings are maps of the bundled countries.
    const { default: figures } = await import('../packages/geo/test/golden/panels.json', { with: { type: 'json' } });
    const drawn = (drawings) => new Map(Object.entries(drawings).map(([name, map]) => [name, (box) => layoutMap({ map: countries, ...map, ...box })]));
    const render = ({ map, spec, drawings }) => {
      const layout = drawings ? layoutPanels(spec, { drawings: drawn(drawings) }) : layoutMap({ ...spec, map: { countries, ...maps }[map] });
      return { svg: toSvgChart(layout), missing: layout.missing };
    };
    return { dir: '../packages/geo/test/golden', render, additional: figures };
  },
};
