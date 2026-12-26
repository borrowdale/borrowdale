// The names a figure of several charts shows, each in one colour in every panel.
import type { PanelChart } from './check-panels.js';
import { BY_VALUE_PAINT, LEGEND_PALETTES, listedEntries, type ListedEntry, type PaintedEntry } from './layout.js';
import { ownPaint, pairAt, type Paint } from './palette.js';
import { fail, show } from './read.js';

/** An entry of one panel, with its places as the figure's spec has them. */
interface PanelEntry extends ListedEntry {
  panel: PanelChart;
}

/** The entries of each chart, painted: a name takes the next colour where it first appears, and keeps it in every panel. */
export function paintNames(panels: readonly PanelChart[]): Map<PanelChart, PaintedEntry[]> {
  const listed = panels.map((panel) => listedEntries(panel.chart).map((entry): PanelEntry => ({
    ...entry, panel, path: `${panel.path}.${entry.path}`, colorPath: `${panel.path}.${entry.colorPath}`, style: { ...panel.chart.style, ...entry.style },
  })));
  const named = new Map<string, PanelEntry[]>();
  // A series coloured by value has no colour that a name could keep.
  for (const entry of listed.flat().filter(({ byValue }) => !byValue)) {
    const others = named.get(entry.name);
    if (others) others.push(entry);
    else named.set(entry.name, [entry]);
  }
  let next = 0;
  const given = new Map([...named].map(([name, entries]) => {
    const place = takesPlace(entries) ? next++ : undefined;
    return [name, colorOf(entries) ?? place!];
  }));
  return new Map(panels.map((panel, i) => [panel, listed[i]!.map((entry) => ({ ...entry, paint: entry.byValue ? BY_VALUE_PAINT : paintOf(entry, given.get(entry.name)!) }))]));
}

/**
 * Whether a name takes a colour of the palette: where no panel gives it one, or no inset where only insets have it. A name
 * of a panel that only an inset gives a colour takes one too, unused, so that the names after it keep theirs.
 */
function takesPlace(entries: readonly PanelEntry[]): boolean {
  const inPanels = entries.filter(({ panel }) => !panel.inset);
  return (inPanels.length > 0 ? inPanels : entries).every(({ color }) => color === undefined);
}

/** A name's own colour, or the pair at its place in the palette that the panel draws in: a word cloud's has the same hues, as text. */
function paintOf({ panel, colorPath }: PanelEntry, given: string | number): Paint {
  return typeof given === 'string' ? ownPaint(given) : pairAt(given, colorPath, LEGEND_PALETTES[panel.chart.system]);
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
