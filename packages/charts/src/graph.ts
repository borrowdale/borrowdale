// Lays out a graph by its display: a sankey, a chord diagram, an arc diagram, a network or a tangled
// tree. Each draws its edges first, in their sources' paints, each a mark naming its edge in its
// tooltip (a chord diagram's ribbon names both edges of its pair), then its nodes, each with its name
// beside it where the name fits. An edge or node with nothing to draw keeps its tooltip, as a
// hierarchy's node too small to draw does, so every edge and node is still named.
import { layoutArcDiagram } from './arc-diagram.js';
import { layoutChord } from './chord.js';
import type { Drawing } from './drawing.js';
import { assertRoom, type Rect } from './frame.js';
import { nodePaint } from './graph-nodes.js';
import type { CheckedGraphChart } from './graph-series.js';
import type { Paint } from './palette.js';
import { layoutNetwork } from './network.js';
import { layoutSankey } from './sankey.js';
import { unhandled } from './statistics/types.js';
import { layoutTangledTree } from './tangled-tree.js';

/** `paintOf` gives each group, and each node in no group, its legend entry's paint. */
export function layoutGraph(drawing: Drawing, chart: CheckedGraphChart, rect: Rect, paintOf: ReadonlyMap<string, Paint>): void {
  assertRoom(rect, chart.width, chart.height);
  const series = chart.series[0]!;
  const paints = series.nodes.map((node) => nodePaint(node, paintOf));
  switch (series.display) {
    case 'sankey':
      return layoutSankey(drawing, series, rect, paints);
    case 'chord':
      return layoutChord(drawing, series, rect, paints);
    case 'arc':
      return layoutArcDiagram(drawing, series, rect, paints);
    case 'network':
      return layoutNetwork(drawing, series, rect, paints);
    case 'tangledTree':
      return layoutTangledTree(drawing, series, rect, paints);
    default:
      return unhandled(series);
  }
}
