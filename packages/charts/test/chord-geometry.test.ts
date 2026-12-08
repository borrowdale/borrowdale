import { describe, expect, it } from 'vitest';
import { chordLayout } from '../src/chord-geometry.js';
import { chordShape } from '../src/chord.js';

// Four nodes by rows, what each sends each: the first and second trade both ways, the third only
// sends to the second, and the fourth only to the first.
const MATRIX = Float64Array.from([0, 5, 2, 0, 3, 0, 0, 1, 0, 4, 0, 0, 2, 0, 0, 0]);
// Three nodes, the third only receiving: undirected, its arc has no length.
const SINK = Float64Array.from([0, 3, 2, 1, 0, 4, 0, 0, 0]);
/** Each arc's [start, end, value], and each chord's ends, [index, start, end] twice, at a pad of 0.05. */
const laidOut = (matrix: Float64Array, n: number, directed: boolean) => {
  const { groups, chords } = chordLayout(matrix, n, 0.05, directed);
  return {
    groups: groups.map((g) => [g.startAngle, g.endAngle, g.value]),
    chords: chords.map(({ source: s, target: t }) => [s.index, s.startAngle, s.endAngle, t.index, t.startAngle, t.endAngle]),
  };
};
// Computed once by d3-chord 3.0.2 itself, `chord` and `chordDirected` with a pad angle of 0.05, on
// the same matrix: the port must place every arc and chord exactly where d3 does.
const D3 = {
  sink: {
    groups: [[0, 3.066592653589793, 5], [3.1165926535897928, 6.183185307179586, 5], [6.2331853071795855, 6.2331853071795855, 0]],
    chords: [[0, 0, 1.839955592153876, 1, 3.1165926535897928, 3.7299111843077513], [0, 1.839955592153876, 3.066592653589793, 2, 6.2331853071795855, 6.2331853071795855], [1, 3.7299111843077513, 6.183185307179586, 2, 6.2331853071795855, 6.2331853071795855]],
  },
  sinkDirected: {
    groups: [[0, 1.839955592153876, 6], [1.889955592153876, 4.343229715025711, 8], [4.3932297150257105, 6.233185307179586, 6]],
    chords: [[0, 0.3066592653589793, 1.2266370614359172, 1, 1.889955592153876, 2.8099333882308137], [0, 1.2266370614359172, 1.839955592153876, 2, 5.6198667764616275, 6.233185307179586], [1, 2.8099333882308137, 3.116592653589793, 0, 0, 0.3066592653589793], [1, 3.116592653589793, 4.343229715025711, 2, 4.3932297150257105, 5.6198667764616275]],
  },
  chord: {
    groups: [[0, 2.5048410088386532, 7], [2.554841008838653, 3.9861787281750263, 4], [4.0361787281750265, 5.4675164475114, 4], [5.5175164475114, 6.233185307179586, 2]],
    chords: [[0, 0, 1.7891721491704664, 1, 2.554841008838653, 3.628344298340933], [0, 1.7891721491704664, 2.5048410088386532, 2, 4.0361787281750265, 4.0361787281750265], [3, 5.5175164475114, 6.233185307179586, 0, 2.5048410088386532, 2.5048410088386532], [2, 4.0361787281750265, 5.4675164475114, 1, 3.628344298340933, 3.628344298340933], [1, 3.628344298340933, 3.9861787281750263, 3, 6.233185307179586, 6.233185307179586]],
  },
  chordDirected: {
    groups: [[0, 2.1470065790045596, 12], [2.1970065790045594, 4.522930372926167, 13], [4.572930372926167, 5.646433662428446, 6], [5.696433662428446, 6.233185307179586, 3]],
    chords: [[0, 0.8945860745852333, 1.7891721491704664, 1, 2.9126754386727463, 3.8072615132579797], [0, 1.7891721491704664, 2.1470065790045596, 2, 4.572930372926167, 4.93076480276026], [1, 3.8072615132579797, 4.34401315800912, 0, 0.3578344298340933, 0.8945860745852333], [1, 4.34401315800912, 4.522930372926167, 3, 5.696433662428446, 5.875350877345493], [2, 4.93076480276026, 5.646433662428446, 1, 2.1970065790045594, 2.9126754386727463], [3, 5.875350877345493, 6.233185307179586, 0, 0, 0.3578344298340933]],
  },
};

/** The first chord of `MATRIX`, laid out as `chordLayout` lays it out. */
const firstChord = (directed: boolean) => chordLayout(MATRIX, 4, 0.05, directed).chords[0]!;
/**
 * The points a chord's path passes through or curves by: its start, the end of each arc (each drawn
 * as two, the first ending at its middle, which d3 does not draw), each curve's control point and end,
 * and each line's end.
 */
const pointsOf = (shape: ReturnType<typeof chordShape>) => {
  const d = shape.kind === 'path' ? shape.d : '';
  const commands = [...d.matchAll(/([MALQ])([^MALQZ]*)/g)].map(([, command, rest]) => ({ command: command!, numbers: rest!.trim().split(/[ ,]+/).map(Number) }));
  let arcs = 0;
  return commands.flatMap(({ command, numbers }) => {
    switch (command) {
      case 'A':
        return arcs++ % 2 === 1 ? [numbers.slice(5, 7)] : [];
      case 'Q':
        return [numbers.slice(0, 2), numbers.slice(2, 4)];
      default:
        return [numbers.slice(0, 2)];
    }
  });
};
// Recorded from d3-chord 3.0.2's own `ribbon` and `ribbonArrow` (its default arrowhead of 10), drawing
// the first chord of each layout of MATRIX on a ring of radius 100 about the origin, written to two
// decimals as the chart writes its path data.
const D3_RIBBON = [[0, -100], [97.63, 21.66], [0, 0], [55.37, 83.27], [-46.78, 88.39], [0, 0], [0, -100]];
const D3_ARROW = [[78, -62.58], [97.63, 21.66], [0, 0], [20.42, 87.65], [-21.66, 97.63], [-55.58, 70.79], [0, 0], [78, -62.58]];

describe('chord layout', () => {
  it.each([
    ['', MATRIX, 4, false, D3.chord],
    [', directed', MATRIX, 4, true, D3.chordDirected],
    [' with a node that only receives', SINK, 3, false, D3.sink],
    [' with a node that only receives, directed', SINK, 3, true, D3.sinkDirected],
  ] as const)('places arcs and chords as d3-chord does%s', (_, matrix, n, directed, expected) => {
    expect(laidOut(matrix, n, directed)).toEqual(expected);
  });

  it('draws a ribbon through the points d3-chord draws it through', () => {
    expect(pointsOf(chordShape(firstChord(false), 'ribbon', [0, 0], 100))).toEqual(D3_RIBBON);
  });

  it('draws an arrow through the points d3-chord draws it through', () => {
    expect(pointsOf(chordShape(firstChord(true), 'arrow', [0, 0], 100))).toEqual(D3_ARROW);
  });
});
