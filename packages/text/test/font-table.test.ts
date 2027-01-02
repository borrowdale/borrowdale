import { describe, expect, it } from 'vitest';
import { excalifont, type FontFile } from '@borrowdale/text';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

type Ranges = FontFile['ranges'];

/** Every code point in the ranges, as often as they list it. */
const codePointsOf = (ranges: Ranges) =>
  ranges.flatMap(([first, last]) => Array.from({ length: last - first + 1 }, (_, index) => first + index));

const served = excalifontFiles.files.flatMap(({ ranges }) => codePointsOf(ranges)).sort((a, b) => a - b);
const advances = Object.entries(excalifont.advances).map(([codePoint, advance]) => ({ codePoint: Number(codePoint), advance }));
const covered = advances.map(({ codePoint }) => codePoint).sort((a, b) => a - b);
const withoutWidth = advances.filter(({ advance }) => !(advance > 0)).map(({ codePoint, advance }) => [codePoint, advance]);

// The combining marks, which are drawn with the letter before them: grave, acute, circumflex, tilde,
// macron, breve, dot, diaeresis, ring, double acute and caron above; comma, cedilla and ogonek below.
const markAdvances = [
  0x0300, 0x0301, 0x0302, 0x0303, 0x0304, 0x0306, 0x0307, 0x0308, 0x030a, 0x030b, 0x030c, 0x0326, 0x0327, 0x0328,
].map((mark) => [mark, 0]);

describe('the advance table of Excalifont', () => {
  it('has an advance for exactly the code points its files serve, each served by one file', () => {
    expect(covered).toEqual(served);
    expect(new Set(served).size).toBe(served.length);
  });

  it('gives every character a width, except the combining marks, which have none', () => {
    expect(withoutWidth).toEqual(markAdvances);
  });
});
