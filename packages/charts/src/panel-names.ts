// The names a figure of several charts shows, each in one colour in every panel.
import { inPanel, type CheckedPanel } from './check-panels.js';
import { BY_VALUE_PAINT, listedEntries, type ListedEntry } from './layout.js';
import type { LegendEntry } from './legend.js';
import { paints, wordPaint, type Paint } from './palette.js';
import { fail, show } from './read.js';

/** An entry of one panel, with its places as the figure's spec has them. */
interface PanelEntry extends ListedEntry {
  panel: CheckedPanel;
}

/** An entry with its colour and hatching: one of a series coloured by value is never shown. */
export type PaintedEntry = ListedEntry & LegendEntry;

/** The entries of each panel, painted: a name takes the next colour where it first appears, and keeps it in every panel. */
export function paintNames(panels: readonly CheckedPanel[]): PaintedEntry[][] {
  const listed = panels.map((panel) => inPanel(panel, () => listedEntries(panel.chart)).map((entry): PanelEntry => ({
    ...entry, panel, path: `${panel.path}.${entry.path}`, colorPath: `${panel.path}.${entry.colorPath}`, style: { ...panel.chart.style, ...entry.style },
  })));
  const named = new Map<string, PanelEntry[]>();
  // A series coloured by value has no colour that a name could keep.
  for (const entry of listed.flat().filter(({ byValue }) => !byValue)) {
    const others = named.get(entry.name);
    if (others) others.push(entry);
    else named.set(entry.name, [entry]);
  }
  const colors = new Map([...named].map(([name, entries]) => [name, colorOf(entries)]));
  const painted = paints([...named].map(([name, entries]) => ({ color: colors.get(name), path: entries[0]!.colorPath })));
  const paintOf = new Map([...named.keys()].map((name, i) => [name, painted[i]!]));
  return listed.map((entries) => entries.map((entry) => ({ ...entry, paint: entry.byValue ? BY_VALUE_PAINT : paintFor(entry, paintOf.get(entry.name)!, colors.get(entry.name)) })));
}

/** The words of a word cloud are text: they take the palette's colour for it, unless the name has its own. */
function paintFor({ panel, colorPath }: PanelEntry, paint: Paint, own: string | undefined): Paint {
  return panel.chart.system === 'wordCloud' && own === undefined ? wordPaint(paint, colorPath) : paint;
}

/** The colour one or more of the panels give a name, or an error where two give or draw it differently. */
function colorOf(entries: readonly PanelEntry[]): string | undefined {
  const giver = entries.find(({ color }) => color !== undefined);
  const other = entries.find(({ color }) => color !== undefined && color !== giver!.color);
  if (other) fail(`${other.colorPath}.color`, `is ${show(other.color)}, but ${giver!.colorPath}.color is ${show(giver!.color)}: ${ONE_COLOR}`);
  const first = entries[0]!;
  for (const key of ['stroke', 'fill'] as const) {
    const styled = entries.find(({ style }) => style[key] !== first.style[key]);
    if (styled) fail(styled.colorPath, `draws ${show(first.name)} with ${written(styled, key)}, but ${first.colorPath} with ${written(first, key)}: ${ONE_COLOR}`);
  }
  return giver?.color;
}

const ONE_COLOR = 'a name has one colour in every panel';

const written = ({ style }: PanelEntry, key: 'stroke' | 'fill'): string => (style[key] === undefined ? `no style.${key}` : `style.${key} ${show(style[key])}`);
