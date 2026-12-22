/**
 * The ring without the places where it stays or runs out and straight back, which enclose nothing. `same`
 * says whether two places are one. What is left of a ring that encloses nothing has fewer than three places.
 */
export function unfolded<T>(ring: readonly T[], same: (a: T, b: T) => boolean): T[] {
  const kept: T[] = [];
  for (const place of ring) {
    if (kept.length > 1 && same(place, kept[kept.length - 2]!)) kept.pop();
    else if (kept.length === 0 || !same(place, kept[kept.length - 1]!)) kept.push(place);
  }
  // The same again where the end of the ring meets its start.
  let start = 0;
  while (kept.length - start > 2) {
    const [first, second, last] = [kept[start]!, kept[start + 1]!, kept[kept.length - 1]!];
    if (same(last, first) || same(kept[kept.length - 2]!, first)) kept.pop();
    else if (same(last, second)) start++;
    else break;
  }
  return kept.slice(start);
}
