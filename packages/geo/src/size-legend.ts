// The size axis in the legend: the marks of its round sizes, each with its number, as the marks of its type are laid out.
import { INK, START, type Drawing, type LegendItem } from '@borrowdale/charts/internal';
import { CIRCLE, markSize, TRIANGLE, type CheckedSizeAxis, type SizedSeriesType, type Stand } from './size-axis.js';

/** A size in the legend: how large its mark is, and its number. */
interface Step {
  extent: number;
  written: string;
}

/** The marks of some sizes in the legend with their numbers, from their top left corner. */
interface SizeMarks {
  width: number;
  height: number;
  draw: (left: number, top: number) => void;
}

const MARK = { stroke: INK, strokeWidth: 1 };
const LEADER = { stroke: '#999999', strokeWidth: 0.7 };
// The room between the marks and their numbers, and that between a leader and its number.
const LEAD = 12;
const LEADER_GAP = 3;

/** The marks of sizes on one foot, so far `apart`, each with its number at its top: circles inside one another, or spikes side by side. */
function onOneFoot({ reach, shape }: Stand, apart: number): (drawing: Drawing, steps: readonly Step[]) => SizeMarks {
  return (drawing, steps) => {
    const line = drawing.lineHeight();
    const tallest = steps[0]!.extent;
    // Each number stands level with the top of its mark, or a line under the one above it.
    const levels = steps.reduce<number[]>((above, { extent }) => [...above, Math.max(tallest - extent, (above.at(-1) ?? -line) + line)], []);
    const foremost = reach(tallest);
    const across = foremost.left + foremost.right + (steps.length - 1) * apart;
    return {
      width: across + LEAD + Math.max(...steps.map(({ written }) => drawing.width(written))),
      height: Math.max(tallest, levels.at(-1)! + line / 2),
      draw: (left, top) => {
        const foot = top + tallest;
        const right = left + across + LEAD;
        steps.forEach(({ extent, written }, i) => {
          const x = left + foremost.left + i * apart;
          const y = top + levels[i]!;
          drawing.push(
            drawing.outline(shape([x, foot - reach(extent).down], extent), MARK, ['legend', 'sizeAxis', i]),
            drawing.outline({ kind: 'line', x1: x, y1: foot - extent, x2: right - LEADER_GAP, y2: y }, LEADER, ['legend', 'sizeAxis', i, 'leader']),
            drawing.text(written, { ...START, x: right, y }),
          );
        });
      },
    };
  };
}

// How long a stretch of a flow the legend shows, the widest that is drawn as a line, and the room between one and the next.
const STRETCH = 24;
const WIDEST_LINE = 3;
const ROW_GAP = 3;

/** Stretches of flows as wide as sizes, under one another, each with its number. */
function inRows(drawing: Drawing, steps: readonly Step[]): SizeMarks {
  const line = drawing.lineHeight();
  const heights = steps.map(({ extent }) => Math.max(line, extent + ROW_GAP));
  return {
    width: STRETCH + LEAD + Math.max(...steps.map(({ written }) => drawing.width(written))),
    height: heights.reduce((sum, height) => sum + height, 0),
    draw: (left, top) => {
      let above = top;
      steps.forEach(({ extent, written }, i) => {
        const y = above + heights[i]! / 2;
        above += heights[i]!;
        const key = ['legend', 'sizeAxis', i];
        drawing.push(
          extent <= WIDEST_LINE
            ? drawing.outline({ kind: 'line', x1: left, y1: y, x2: left + STRETCH, y2: y }, { stroke: INK }, key, { strokeWidth: extent })
            : drawing.outline({ kind: 'rectangle', x: left, y: y - extent / 2, width: STRETCH, height: extent }, MARK, key),
          drawing.text(written, { ...START, x: left + STRETCH + LEAD, y }),
        );
      });
    },
  };
}

// How far apart the spikes of the legend stand.
const SPIKES_APART = 12;

/** How the legend shows the sizes of each type. A `Record`, so a type added without it fails to compile. */
const SIZE_MARKS: Readonly<Record<SizedSeriesType, (drawing: Drawing, steps: readonly Step[]) => SizeMarks>> = {
  bubble: onOneFoot(CIRCLE, 0), pie: onOneFoot(CIRCLE, 0), spike: onOneFoot(TRIANGLE, SPIKES_APART), flow: inRows,
};

/** The size axis in the legend: its title over the marks of its round sizes, each with its number. */
export function sizeItem(drawing: Drawing, axis: CheckedSizeAxis, row: number): LegendItem {
  const { type, title, format, shown } = axis;
  const marks = SIZE_MARKS[type](drawing, shown.map((size) => ({ extent: markSize(axis, size), written: format(size) })));
  const line = drawing.lineHeight();
  const heading = title === undefined ? undefined : drawing.fit(title, row, 'sizeAxis.title');
  const head = (heading === undefined ? 0 : line) + line / 2;
  const height = head + marks.height;
  return {
    what: 'the size axis',
    width: Math.max(heading === undefined ? 0 : drawing.width(heading), marks.width),
    height,
    draw: (left, middle) => {
      const top = middle - height / 2;
      if (heading !== undefined) drawing.push(drawing.text(heading, { ...START, x: left, y: top + line / 2 }));
      marks.draw(left, top + head);
    },
  };
}
