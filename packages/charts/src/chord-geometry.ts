// The chord layout: each node an arc of the circle, as long as what it sends (and, directed, what it
// receives), and each chord the two ends that join a pair of nodes. A port of d3-chord 3.0.2
// (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), from its `chord` and
// `chordDirected`, with no sorting. Angles are in radians clockwise from the top. It uses + − × ÷ and
// Math's exact max only, so every engine places the same arcs.

/** One end of a chord, or a node's whole arc: from `startAngle` to `endAngle`, and the value it stands for. */
export interface ChordEnd {
  index: number;
  startAngle: number;
  endAngle: number;
  value: number;
}

/** A pair of ends: the larger one first, undirected; from source to target, directed. */
export interface Chord {
  source: ChordEnd;
  target: ChordEnd;
}

const TAU = 2 * Math.PI;

/**
 * The arcs of `n` nodes and the chords between them, from `matrix`, n × n by rows, whose entry
 * i × n + j is what node i sends node j. `padAngle` is left between neighbouring arcs. Undirected, a
 * node's arc holds what it sends, and a chord's ends what each of its nodes sends the other; directed,
 * a node's arc holds what it sends and receives, and each chord is one way.
 */
export function chordLayout(matrix: Float64Array, n: number, padAngle: number, directed: boolean): { groups: ChordEnd[]; chords: Chord[] } {
  const groupSums = groupValues(matrix, n, directed);
  const chords = new Array<{ source: ChordEnd | null; target: ChordEnd | null } | undefined>(n * n);
  const groups = new Array<ChordEnd>(n);
  let k = 0;

  // The scaling factor from value to angle in [0, 2π], the sums added in d3's order.
  for (let i = 0; i < n; ++i) k += groupSums[i]!;
  k = Math.max(0, TAU - padAngle * n) / k;
  const dx = k ? padAngle : TAU / n;

  // The angles of each node's arc and of each chord's ends.
  let x = 0;
  for (let i = 0; i < n; ++i) {
    const x0 = x;
    if (directed) {
      // Negative entries ~j stand for what node j sends node i; the others for what i sends j.
      const subgroupIndex = range(~n + 1, n).filter((j) => (j < 0 ? matrix[~j * n + i] : matrix[i * n + j]));
      for (const j of subgroupIndex) {
        if (j < 0) {
          const chord = (chords[~j * n + i] ??= { source: null, target: null });
          const v = matrix[~j * n + i]!;
          chord.target = { index: i, startAngle: x, endAngle: (x += v * k), value: v };
        } else {
          const chord = (chords[i * n + j] ??= { source: null, target: null });
          const v = matrix[i * n + j]!;
          chord.source = { index: i, startAngle: x, endAngle: (x += v * k), value: v };
        }
      }
    } else {
      const subgroupIndex = range(0, n).filter((j) => matrix[i * n + j] || matrix[j * n + i]);
      for (const j of subgroupIndex) {
        const v = matrix[i * n + j]!;
        let chord;
        if (i < j) {
          chord = chords[i * n + j] ??= { source: null, target: null };
          chord.source = { index: i, startAngle: x, endAngle: (x += v * k), value: v };
        } else {
          chord = chords[j * n + i] ??= { source: null, target: null };
          chord.target = { index: i, startAngle: x, endAngle: (x += v * k), value: v };
          if (i === j) chord.source = chord.target;
        }
        if (chord.source && chord.target && chord.source.value < chord.target.value) {
          const source = chord.source;
          chord.source = chord.target;
          chord.target = source;
        }
      }
    }
    groups[i] = { index: i, startAngle: x0, endAngle: x, value: groupSums[i]! };
    x += dx;
  }

  // Every pair with a chord, in the order of its place in the matrix. Each has both ends: a value that
  // is not 0 is visited from both of its nodes, undirected as the one sending and the one sent to.
  const placed = chords.filter((chord) => chord !== undefined) as Chord[];
  return { groups, chords: placed };
}

/**
 * What each node's arc holds, from `matrix` as `chordLayout` takes it: what it sends and, directed,
 * what it receives, added up as d3-chord adds them.
 */
export function groupValues(matrix: Float64Array, n: number, directed: boolean): number[] {
  return Array.from({ length: n }, (_, i) => {
    let x = 0;
    for (let j = 0; j < n; ++j) x += matrix[i * n + j]! + (directed ? 1 : 0) * matrix[j * n + i]!;
    return x;
  });
}

function range(i: number, j: number): number[] {
  return Array.from({ length: j - i }, (_, k) => i + k);
}
