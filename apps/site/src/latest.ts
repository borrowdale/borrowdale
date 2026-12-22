// Pages and categories that load something first can finish out of order. Only the one asked for last is shown.
let asked = 0;

/** Waits for `loading`, and says whether nothing newer has been asked for by then. */
export async function isLatest(loading: Promise<unknown>): Promise<boolean> {
  const turn = ++asked;
  await loading;
  return turn === asked;
}

/** Shows nothing of what is still loading. */
export function forgetLoading(): void {
  asked++;
}
