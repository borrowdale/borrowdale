// Fields for the series that are drawn from one.

/** A grid of one value. */
export const grid = (columns: number, rows: number, value: unknown = 1) =>
  ({ x: Array.from({ length: columns }, (_, i) => i), y: Array.from({ length: rows }, (_, i) => i), values: Array(rows).fill(Array(columns).fill(value)) });
