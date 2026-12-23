// Layouts built by hand, node by node, for the tests of the renderers, and a canvas that records what is called on it.
import type { ChartLayout } from '@borrowdale/charts';
import type { ChartNode } from '../../src/types.js';

export const line = { kind: 'sketch' as const, sketch: { paths: [{ d: 'M0 0 L1 1', stroke: '#000', strokeWidth: 1, fill: 'none' }] } };
export const gradient: ChartNode = { kind: 'gradient', from: [0, 0], to: [10, 0],
  stops: [{ offset: 0, color: '#f00' }, { offset: 1, color: '#00f' }],
  sketch: { paths: [{ d: 'M0 0 L10 0', fill: 'none', stroke: '#000', strokeWidth: 2 }] } };

export function layoutOf(nodes: ChartNode[]): ChartLayout {
  return { width: 100, height: 100, family: 'test', labels: [], missing: [], nodes };
}

/** Records each canvas call by name, with the arguments of `rect` and `translate`. */
export class RecordingContext {
  readonly calls: string[] = [];
  save(): void { this.calls.push('save'); }
  restore(): void { this.calls.push('restore'); }
  translate(x: number, y: number): void { this.calls.push(`translate ${x} ${y}`); }
  beginPath(): void { this.calls.push('beginPath'); }
  rect(x: number, y: number, width: number, height: number): void { this.calls.push(`rect ${x} ${y} ${width} ${height}`); }
  clip(): void { this.calls.push('clip'); }
  setLineDash(): void {}
  fill(): void { this.calls.push('fill'); }
  stroke(): void { this.calls.push('stroke'); }
  drawImage(): void { this.calls.push('drawImage'); }
}

/** Stands in for the browser's `Path2D`. */
export class RecordingPath2D {
  constructor(readonly d: string) {}
}
