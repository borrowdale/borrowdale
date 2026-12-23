// Names the panel, and the place in the figure's spec, in an error of one of its charts.
import { InvalidChartError } from './read.js';

/** Where a panel's chart comes from in the spec. */
export interface PanelSource {
  /** The panel's place: `panels[2]`. */
  path: string;
  /** The options its chart has from elsewhere in the spec: where its chart would have them, and where the spec does. */
  origins: Map<string, string>;
}

/**
 * Runs a step for a panel, naming the panel in any error of its chart. An option the chart has from elsewhere is
 * named where the spec gives it, with `where` saying which panel it does not suit.
 */
export function inPanel<T>({ path, origins }: PanelSource, step: () => T, where = `, in ${path}`): T {
  try {
    return step();
  } catch (error) {
    if (!(error instanceof InvalidChartError)) throw error;
    // The colours that panels share name the series of any of them.
    if (error.path.startsWith('panels[')) throw error;
    if (error.path === '') throw new InvalidChartError(path, `cannot be drawn: ${error.problem}`);
    const from = [...origins].find(([inChart]) => error.path === inChart || error.path.startsWith(`${inChart}.`) || error.path.startsWith(`${inChart}[`));
    if (from) throw new InvalidChartError(`${from[1]}${error.path.slice(from[0].length)}`, `${error.problem}${where}`);
    // An axis can be wrong through what another panel gives it, such as a `max` under another's `min`.
    const axis = /^(?:axes\.[xy]|colorAxis)\b/.exec(error.path)?.[0];
    const given = [...origins].filter(([inChart]) => axis !== undefined && inChart.startsWith(`${axis}.`) && isAbout(error.problem, inChart.slice(axis.length + 1)))
      .map(([, place]) => place);
    throw new InvalidChartError(`${path}.${error.path}`, `${error.problem}${given.length > 0 ? `, with ${given.join(' and ')}` : ''}`);
  }
}

/** Whether a problem names an option of an axis: `min` and `max` are its fixed ends too. */
function isAbout(problem: string, option: string): boolean {
  return new RegExp(`\\b${option}\\b`).test(problem) || ((option === 'min' || option === 'max') && problem.includes('fixed ends'));
}
