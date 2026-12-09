// Bump charts: each category's ranks among the bump series, and where each series is drawn at them.
// The line and area drawers draw them, as a line and as a range area are drawn.
import { MAX_CATEGORIES } from './check-axis.js';
import { fail, fields, list, MAX_SERIES, MAX_VALUE, nullable, number } from './read.js';
import type { Span } from './stack.js';
import type { BumpDisplay } from './types.js';

/** How far a band of an area bump reaches either side of its rank at the largest value, in ranks. */
const BAND_REACH = 0.4;

/**
 * The rank of each series' value in each category among the series with a value there: 1 for the
 * largest, equal values in series order; null where a series has none. A bump chart ranks its bump
 * series so, in the order the chart lists them. The series are read as a chart reads them: at most
 * 100, each with as many values as the first, at most 1,000, each a number within ±1e15 or null;
 * anything else throws an `InvalidChartError` naming its place in the list given.
 */
export function bumpRanks(series: readonly { data: readonly (number | null)[] }[]): (number | null)[][] {
  const values = nullable(number(-MAX_VALUE, MAX_VALUE, 'or null'));
  const data = list(0, MAX_SERIES, (path, entry) => fields(path, entry).required('data', list(0, MAX_CATEGORIES, values)))('series', series);
  data.forEach((entry, s) => {
    if (entry.length !== data[0]!.length) fail(`series[${s}].data`, `has ${entry.length} values, but series[0].data has ${data[0]!.length}`);
  });
  return ranksOf(data);
}

// The ranks of values a chart has read, one list per series.
function ranksOf(series: readonly (readonly (number | null)[])[]): (number | null)[][] {
  const ranks = series.map((data) => data.map((): number | null => null));
  const categories = series[0]?.length ?? 0;
  for (let i = 0; i < categories; i++) {
    const present = series.flatMap((data, s) => (data[i] === null ? [] : [{ s, value: data[i]! }]));
    present.sort((a, b) => b.value - a.value || a.s - b.s);
    present.forEach(({ s }, r) => {
      ranks[s]![i] = r + 1;
    });
  }
  return ranks;
}

/**
 * Where each bump series is drawn in each category, in ranks: at its rank for a line, and for a band
 * from its rank less the band's reach to its rank plus it. The reach is `BAND_REACH` at the chart's
 * largest value and in proportion below it; band values are never negative (refused when read), so
 * bands never meet.
 */
export function bumpSpans<E extends { display: BumpDisplay; data: readonly (number | null)[] }>(series: readonly E[]): Map<E, Span[]> {
  const ranks = ranksOf(series.map((entry) => entry.data));
  // A loop, not a spread: a chart's values are more than an engine allows as arguments to one call.
  let largest = 0;
  for (const entry of series) {
    for (const value of entry.data) largest = Math.max(largest, value ?? 0);
  }
  return new Map(
    series.map((entry, s) => [
      entry,
      ranks[s]!.map((rank, i): Span => {
        if (rank === null) return null;
        const reach = entry.display === 'area' && largest > 0 ? (entry.data[i]! / largest) * BAND_REACH : 0;
        return [rank - reach, rank + reach];
      }),
    ]),
  );
}
