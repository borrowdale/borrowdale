// Which way the types that take an `orientation` run: funnels, histograms, arc diagrams and calendars.
import { fail, oneOf, type Fields } from './read.js';

export type Orientation = 'vertical' | 'horizontal';

interface Oriented {
  path: string;
  orientation: Orientation;
  /** Whether the spec gave it: `checkOneWay` names only one given. */
  orientationGiven: boolean;
}

/** Reads `orientation`, or `fallback` where the spec gives none, which an error lists first. */
export function readOrientation(r: Fields, fallback: Orientation): Pick<Oriented, 'orientation' | 'orientationGiven'> {
  const choices = oneOf<Orientation>(fallback === 'vertical' ? ['vertical', 'horizontal'] : ['horizontal', 'vertical']);
  return { orientation: r.optional('orientation', choices) ?? fallback, orientationGiven: r.has('orientation') };
}

/** Rejects two series that run different ways; `rule` ends the error, saying why they may not. */
export function checkOneWay(first: Oriented, second: Oriented, rule: string): void {
  if (second.orientation === first.orientation) return;
  const [given, other] = second.orientationGiven ? [second, first] : [first, second];
  const theirs = other.orientationGiven ? `${other.path}.orientation is ${other.orientation}` : `${other.path} has the default, ${other.orientation}`;
  fail(`${given.path}.orientation`, `is ${given.orientation}, but ${theirs}: ${rule}`);
}
