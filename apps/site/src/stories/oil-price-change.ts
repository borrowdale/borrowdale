import oilBand from '../../../examples/data-stories/oil-price-change/specs/09-oil.json';
import oilChange from '../../../examples/data-stories/oil-price-change/specs/09-oil-change.json';
import oilPackage from '../../../examples/data-stories/oil-price-change/package.json';
import { story as figure } from '../../../examples/data-stories/oil-price-change/story.mjs';
import { spec, points, bands, lineAt, pinned, twoPlaces, axisLabel, type Story, type StoryChart } from './shared';

const band = spec(oilBand);
const change = spec(oilChange);
const oilStates = ['North Dakota', 'Oklahoma', 'Texas', 'Utah', 'California'] as const;
const dollars = (value: number) => `$${twoPlaces(value)}`;
const oilPriceBand: StoryChart = { name: 'oil-price-band', title: 'Monthly first purchase prices', note: 'US dollars per barrel, March to August 2026.', spec: band };
const oilPriceMayToAugust: StoryChart = { name: 'oil-price-may-to-august', title: 'May and August, state by state', note: 'US dollars per barrel.', spec: change };
export const oilPriceChange: Story = {
  slug: 'oil-price-change',
  edition: '09',
  kicker: figure.section,
  title: figure.headline,
  description:
    'Compare the 2026 fall in crude oil prices across five US producing states with a hand-drawn price band and paired May and August prices, using U.S. EIA data.',
  finding:
    'Between May and August 2026, the average first purchase price of Texas crude fell by $25.91 a barrel, from $106.68 to $80.77. Utah’s fell by $14.39, from $82.14 to $67.75. August’s prices were preliminary in the release used.',
  date: 'March to August 2026',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1329,
    alt: 'Monthly prices for March to August 2026. A band spans five selected US states, with US, Texas and Utah lines. A second plot compares May and August. Texas falls from $106.68 to $80.77 per barrel, Utah from $82.14 to $67.75. National first purchase prices fall from $105.01 to $80.06. August was preliminary in this release.',
  },
  how: [
    'The band is an `xyArea` series with two values each month: the lowest and the highest price among the five states. Lines for the US, Texas and Utah are drawn over it, so you can see where each sits within the spread.',
    'The lower chart pairs May and August for each state: a diamond for May and a circle for August, joined by a line. The longer the line, the bigger the fall.',
  ],
  charts: [
    oilPriceBand,
    oilPriceMayToAugust,
  ],
  tables: [
    {
      caption: 'Monthly prices, US dollars per barrel',
      columns: ['Month', 'US', 'Texas', 'Utah', 'Lowest of the five states', 'Highest of the five states'],
      rows: bands(band, 'Range of five states').map(([x, low, high]) => [
        axisLabel(band, 'x', x),
        dollars(lineAt(band, 'US', x)),
        dollars(lineAt(band, 'Texas', x)),
        dollars(lineAt(band, 'Utah', x)),
        dollars(low),
        dollars(high),
      ]),
    },
    {
      caption: 'May and August, US dollars per barrel',
      columns: ['State', 'May', 'August', 'Change'],
      rows: oilStates.map((state) => {
        // Each state's line joins its May price to its August price, along the x axis.
        const [may, august] = points(change, 'xyLine', state).map(([price]) => price);
        if (may === undefined || august === undefined) throw new Error(`No May and August prices for ${state}.`);
        const difference = august - may;
        return [state, dollars(may), dollars(august), `${difference < 0 ? '−' : '+'}${dollars(Math.abs(difference))}`];
      }),
    },
  ],
  method:
    'Prices are monthly averages paid at first purchase, in nominal US dollars per barrel, from the release of 2 November 2026; August was preliminary in it. The US series is the national one as reported. The band takes the lowest and the highest price each month across North Dakota, Oklahoma, Texas, Utah and California. Each change is August’s price minus May’s, from the values as published.',
  sources: [
    { label: 'U.S. EIA: domestic crude oil first purchase prices', url: 'https://www.eia.gov/dnav/pet/pet_pri_dfp1_k_m.htm' },
    { label: 'U.S. EIA: copyright and reuse', url: 'https://www.eia.gov/about/copyrights_reuse.php' },
  ],
  credit: 'Data: U.S. Energy Information Administration, domestic crude oil first purchase prices, 2 November 2026 release.',
  licenceCredit: 'U.S. Energy Information Administration',
  packages: pinned(oilPackage),
};
