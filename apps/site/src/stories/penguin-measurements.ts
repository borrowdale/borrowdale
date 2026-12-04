import penguinFlippers from '../../../examples/data-stories/penguin-measurements/specs/04-penguins.json';
import penguinBills from '../../../examples/data-stories/penguin-measurements/specs/04-penguins-bills.json';
import penguinPackage from '../../../examples/data-stories/penguin-measurements/package.json';
import { story as figure } from '../../../examples/data-stories/penguin-measurements/story.mjs';
import type { ChartSpec } from '@borrowdale/charts';
import { spec, points, median, pinned, type Story, type StoryChart } from './shared';

const flippers = spec(penguinFlippers);
const bills = spec(penguinBills);
const species = ['Adélie', 'Chinstrap', 'Gentoo'] as const;
const oneDecimal = new Intl.NumberFormat('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format;
const birds = (name: (typeof species)[number]) => points(bills, 'scatter', name);
/** The flipper violins and boxes drawn again from each species' bill lengths. */
export function billViolins(flipperSpec: ChartSpec, billSpec: ChartSpec): ChartSpec {
  const billsOf = (name: string) => {
    const found = species.find((s) => name === s || name === `${s} quartiles`);
    if (!found) throw new Error(`No species for the series ${JSON.stringify(name)}.`);
    return points(billSpec, 'scatter', found).map(([, bill]) => bill);
  };
  const bandwidth = 1;
  const all = species.flatMap((s) => billsOf(s));
  // A violin reaches three bandwidths beyond its data, so the axis does too.
  const min = Math.floor(Math.min(...all) - 3 * bandwidth);
  const max = Math.ceil(Math.max(...all) + 3 * bandwidth);
  const ticks = Array.from({ length: Math.floor(max / 5) - Math.ceil(min / 5) + 1 }, (_, i) => (Math.ceil(min / 5) + i) * 5);
  const axes = flipperSpec.axes as { x: object; y: object };
  return {
    ...flipperSpec,
    axes: { ...axes, x: { type: 'linear', min, max, ticks } },
    series: flipperSpec.series.map((s) => {
      if (s.type !== 'distribution') throw new Error(`Expected only distributions, found ${s.type}.`);
      return s.display === 'violin' ? { ...s, data: billsOf(s.name), bandwidth } : { ...s, data: billsOf(s.name) };
    }),
  } as ChartSpec;
}
const penguinFlipperViolins: StoryChart = { name: 'penguin-flipper-violins', title: 'Flipper lengths by species', note: 'Violins and boxes, in millimetres.', spec: flippers };
const penguinBillsAndFlippers: StoryChart = { name: 'penguin-bills-and-flippers', title: 'Bill against flipper length', note: 'One mark per bird, in millimetres.', spec: bills };
const penguinBillViolins: StoryChart = { name: 'penguin-bill-violins', title: 'Bill lengths by species', note: 'Violins and boxes, in millimetres.', spec: billViolins(flippers, bills) };
export const penguinMeasurements: Story = {
  slug: 'penguin-measurements',
  edition: '04',
  kicker: figure.section,
  title: figure.headline,
  description:
    'See how bill length separates Adélie and Chinstrap penguins whose flippers overlap, in hand-drawn violins and a scatter plot of 342 birds, with code and data.',
  finding:
    'Adélie and Chinstrap penguins have flippers of almost the same length: the medians are 190 and 196 mm. Their bills tell them apart, with medians of 38.8 and 49.55 mm. Gentoo flippers, at a median of 216 mm, need no second measurement.',
  date: '2007–2009',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1220,
    alt: 'Violin plots show flipper lengths for 151 Adélie, 68 Chinstrap and 123 Gentoo penguins, with a box over each marking the middle half. Median flipper lengths are 190, 196 and 216 mm. Below, individual bill and flipper lengths reveal that Adélie and Chinstrap flippers overlap, while their median bills measure 38.8 and 49.55 mm. Identical measurements can overlap.',
  },
  how: [
    'Each species has two `distribution` series drawn from its raw measurements. One is a `violin`: a smoothed outline that is widest where most birds are. The other is a `box` over it, marking the median, the middle half and the whiskers. The chart computes the density and the quartiles itself.',
    'The scatter plot puts the same 342 birds on two axes, flipper length across and bill length up, with one mark per bird and a symbol per species. Adélie and Chinstrap overlap across the chart and separate up it.',
  ],
  charts: [
    penguinFlipperViolins,
    penguinBillsAndFlippers,
  ],
  view: {
    label: 'Measurement',
    options: [
      { value: 'bill', label: 'Bill length', note: 'The same violins and boxes, drawn from each bird’s bill length with a 1 mm bandwidth.', chart: penguinBillViolins },
      { value: 'flipper', label: 'Flipper length', note: 'The violins and boxes in the figure, drawn from flipper lengths with a 2 mm bandwidth.', chart: penguinFlipperViolins },
    ],
  },
  tables: [
    {
      caption: 'Medians by species',
      columns: ['Species', 'Birds', 'Median flipper length (mm)', 'Median bill length (mm)'],
      rows: species.map((s) => [
        s,
        String(birds(s).length),
        String(median(birds(s).map(([flipper]) => flipper))),
        String(median(birds(s).map(([, bill]) => bill))),
      ]),
    },
    {
      caption: 'Every bird',
      columns: ['Species', 'Flipper length (mm)', 'Bill length (mm)'],
      rows: species.flatMap((s) => birds(s).map(([flipper, bill]) => [s, String(flipper), oneDecimal(bill)])),
    },
  ],
  method:
    'Of the 344 birds measured, the 342 with both a flipper and a bill length are drawn: 151 Adélie, 68 Chinstrap and 123 Gentoo. The other two have neither. Each flipper violin uses a Gaussian kernel with a 2 mm bandwidth, drawn to three bandwidths beyond the species’ range and scaled to a common maximum width. Each box uses linearly interpolated quartiles and Tukey whiskers, so two Adélie birds are drawn as outliers. Birds with identical measurements share a mark.',
  sources: [
    { label: 'The measurements, as a CSV file at the version used', url: 'https://github.com/allisonhorst/palmerpenguins/blob/8957207b78d6ccd1b4654a9dd9c9041b657478ab/inst/extdata/penguins.csv' },
    { label: 'palmerpenguins: citation and methods', url: 'https://allisonhorst.github.io/palmerpenguins/' },
    { label: 'Licence: CC0', url: 'https://allisonhorst.github.io/palmerpenguins/LICENSE.html' },
  ],
  credit: 'Data: Kristen Gorman and Palmer Station LTER, distributed as palmerpenguins by Horst, Hill and Gorman, CC0.',
  licenceCredit: 'Palmer Station LTER',
  packages: pinned(penguinPackage),
};
