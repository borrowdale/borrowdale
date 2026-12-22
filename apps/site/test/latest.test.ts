import { describe, expect, it } from 'vitest';
import { forgetLoading, isLatest } from '../src/latest';

/** Something that loads until it is told to end. */
function slowly() {
  let end = () => {};
  const loading = new Promise<void>((resolve) => {
    end = resolve;
  });
  return { loading, end };
}

describe('what is shown when several pages load', () => {
  it('is the one asked for last, though the one before it takes longer', async () => {
    const { loading, end } = slowly();
    const first = isLatest(loading);

    expect(await isLatest(Promise.resolve())).toBe(true);
    end();
    expect(await first).toBe(false);
  });

  it('is a page that nothing else was asked for after', async () => {
    expect(await isLatest(Promise.resolve())).toBe(true);
  });

  it('is nothing that was still loading when the reader went back', async () => {
    const { loading, end } = slowly();
    const first = isLatest(loading);
    forgetLoading();
    end();

    expect(await first).toBe(false);
  });
});
