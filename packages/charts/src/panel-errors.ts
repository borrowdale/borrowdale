// Names the panel, and the place in the figure's spec, in an error of one of its charts.
import { aChart } from './frame.js';
import { InvalidChartError } from './read.js';

/** Where a panel's chart comes from in the spec. */
export interface PanelSource {
  /** The place of the panel or the inset: `panels[2]` or `panels[2].insets[0]`. */
  path: string;
  /**
   * Where the spec gives the options that are not the chart's alone, by where the chart has them: those of an axis or
   * of colours that it shares, its own among them, and the style it has from the figure.
   */
  origins: Map<string, string>;
  /** The size of the figure, which a panel's chart has as its own. */
  figure: { width: number; height: number };
}

/**
 * Runs a step for a panel, naming the panel in any error of its chart. A shared option is named where the spec
 * gives it, and so is every other one that the problem is about or names in passing. Where only this panel's own
 * content does not suit an option from elsewhere, `where` says which panel that is. A size that leaves no room is
 * the figure's.
 */
export function inPanel<T>({ path, origins, figure: { width, height } }: PanelSource, step: () => T, where = `, in ${path}`): T {
  try {
    return step();
  } catch (error) {
    if (!(error instanceof InvalidChartError)) throw error;
    const sized = besideQuotes(error.problem, (words) => words.replace(aChart(width, height), aChart(width, height, 'figure')));
    // What panels share is named in its own panel already: a series on one colour scale, or an option whose marks leave no room.
    if (error.path.startsWith('panels[')) throw new InvalidChartError(error.path, sized);
    if (error.path === '') throw new InvalidChartError(path, `cannot be drawn: ${sized}`);
    const option = [...origins.keys()].find((inChart) => error.path === inChart || error.path.startsWith(`${inChart}.`) || error.path.startsWith(`${inChart}[`));
    const place = option === undefined ? `${path}.${error.path}` : `${origins.get(option)!}${error.path.slice(option.length)}`;
    // A place without a panel is in that of `place`.
    const problem = [...origins].filter(([, given]) => panelOf(given) !== panelOf(place)).reduce((text, [inChart, given]) => besideQuotes(text, (words) => words.replaceAll(inChart, given)), sized);
    const axis = /^(?:axes\.[xy]|colorAxis)\b/.exec(error.path)?.[0];
    const others = [...origins].filter(([inChart, given]) => axis !== undefined && inChart.startsWith(`${axis}.`)
      && panelOf(given) !== panelOf(place) && !problem.includes(given) && isAbout(problem, inChart.slice(axis.length + 1))).map(([, given]) => given);
    const from = others.length > 0 ? `, with ${others.join(' and ')}` : panelOf(place) === path ? '' : where;
    throw new InvalidChartError(place, `${problem}${from}`);
  }
}

/** The panel or inset of a place in a figure's spec: `panels[2]` of `panels[2].axes.x.min`, and none of an option of the figure. */
const panelOf = (place: string): string => /^panels\[\d+\](?:\.insets\[\d+\])?/.exec(place)?.[0] ?? '';

/** A text of the spec as a message quotes it, with the quotes inside it escaped, or its beginning where a long message is cut. */
const QUOTED = /("(?:[^"\\]|\\.)*(?:"|\\?…$))/;

/** Changes the words of a message, and leaves the texts of the spec that it quotes as they are. */
const besideQuotes = (message: string, change: (words: string) => string): string =>
  message.split(QUOTED).map((part, i) => (i % 2 === 0 ? change(part) : part)).join('');

/** Whether a problem names an option of an axis, outside the texts of the spec that it quotes. `min` and `max` are also the ends it tells of. */
function isAbout(problem: string, option: string): boolean {
  return new RegExp(`\\b${option}\\b`).test(problem.split(QUOTED).filter((_, i) => i % 2 === 0).join(''))
    || ((option === 'min' || option === 'max') && /fixed ends|no tick between|ticks from/.test(problem));
}
