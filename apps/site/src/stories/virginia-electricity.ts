import virginiaMonths from '../../../examples/data-stories/virginia-electricity/specs/11-virginia.json';
import virginiaYears from '../../../examples/data-stories/virginia-electricity/specs/11-virginia-annual.json';
import virginiaPackage from '../../../examples/data-stories/virginia-electricity/package.json';
import { story as figure } from '../../../examples/data-stories/virginia-electricity/story.mjs';
import type { ChartSpec } from '@borrowdale/charts';
import { spec, values, points, lineAt, pinned, twoPlaces, months, month, axisLabel, type Story, type StoryChart } from './shared';

const monthly = spec(virginiaMonths);
const annual = spec(virginiaYears);
const virginiaYearsShown = ['2019', '2020', '2021', '2022', '2023', '2024', '2025'] as const;
/** The monthly sales as a heatmap, coloured from the 2019 peak up. */
export function salesAgainstPeak(monthlySpec: ChartSpec): ChartSpec {
  const years = virginiaYearsShown.map((y) => [y, points(monthlySpec, 'xyLine', y)] as const);
  const peak = Math.max(...points(monthlySpec, 'xyLine', '2019').map(([, v]) => v));
  const sales = years.flatMap(([, data]) => data.map(([, v]) => v));
  const heatmap: ChartSpec = {
    width: 720,
    height: 360,
    fontSize: 16,
    colorAxis: {
      type: 'linear',
      title: 'TWh a month, from the 2019 peak up',
      scale: 'threshold',
      breaks: [peak],
      stops: ['#d9d3c3', '#b5532c'],
      min: Math.floor(Math.min(...sales)),
      max: Math.ceil(Math.max(...sales)),
      // The legend writes the break exactly, so it gets as many decimals as the peak has.
      format: { decimals: String(peak).split('.')[1]?.length ?? 0 },
    },
    axes: { x: { type: 'band', categories: [...months] }, y: { type: 'band', categories: [...virginiaYearsShown] } },
    series: [
      {
        type: 'heatmap',
        name: 'Commercial electricity sales',
        data: years.flatMap(([y, data]) => data.map(([m, v]): [string, string, number] => [month(m), y, v])),
      },
    ],
  };
  return heatmap;
}
const virginiaMonthlySales: StoryChart = { name: 'virginia-monthly-sales', title: 'Monthly commercial electricity sales', note: 'Terawatt-hours, one line per year.', spec: monthly };
const virginiaAnnualSales: StoryChart = { name: 'virginia-annual-sales', title: 'Annual commercial electricity sales', note: 'Terawatt-hours.', spec: annual };
const virginiaSalesAgainst2019Peak: StoryChart = { name: 'virginia-sales-against-2019-peak', title: 'Months at or above the 2019 peak', note: 'Terawatt-hours; the 2019 peak itself is in the upper colour.', spec: salesAgainstPeak(monthly) };
export const virginiaElectricity: Story = {
  slug: 'virginia-electricity',
  edition: '11',
  kicker: figure.section,
  title: figure.headline,
  description:
    'See seven years of Virginia’s commercial electricity sales as hand-drawn monthly profiles and annual totals, from U.S. EIA data.',
  finding:
    'Virginia’s businesses bought more electricity in every month of 2025 than in any month of 2019. February 2025, the lowest month of the year, used 6.38 TWh; August 2019, the highest of its year, 5.09 TWh. Annual commercial sales rose from 53.98 TWh in 2019 to 86.62 TWh in 2025.',
  date: 'Virginia, 2019–2025',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1256,
    alt: 'Seven lines show monthly commercial electricity sales in Virginia from 2019 to 2025. Every 2025 month exceeds every 2019 month. The 2025 minimum is 6.38 TWh in February and the 2019 maximum 5.09 TWh in August. Annual bars rise from 53.98 TWh in 2019 to 86.62 in 2025. All commercial uses are included.',
  },
  how: [
    'Seven `xyLine` series share one axis from January to December, one line per year, so the shape of a whole year can be compared with another’s.',
    'The bars below are each year’s twelve months added up, which gives the size of the change.',
  ],
  charts: [
    virginiaMonthlySales,
    virginiaAnnualSales,
  ],
  view: {
    label: 'Draw the months as',
    options: [
      { value: 'heatmap', label: 'A heatmap against the 2019 peak', note: 'The same 84 months as a heatmap, coloured from the 2019 peak up: every 2025 cell is in the upper colour.', chart: virginiaSalesAgainst2019Peak },
      { value: 'lines', label: 'One line per year', note: 'The drawing in the figure: one line per year, January to December.', chart: virginiaMonthlySales },
    ],
  },
  tables: [
    {
      caption: 'Monthly commercial electricity sales, TWh',
      columns: ['Month', ...virginiaYearsShown],
      rows: months.map((m, i) => [m, ...virginiaYearsShown.map((y) => twoPlaces(lineAt(monthly, y, i)))]),
    },
    {
      caption: 'Annual commercial electricity sales, TWh',
      columns: ['Year', 'Sales (TWh)'],
      rows: values(annual, 'bar', 'Annual commercial electricity sales').map((value, i) => [axisLabel(annual, 'x', i), twoPlaces(value)]),
    },
  ],
  method:
    'The 84 monthly values are retail sales of electricity to the commercial sector in Virginia, January 2019 to December 2025, retrieved on 5 November 2026. Million kWh are divided by 1,000 to give TWh, and annual totals add the unrounded months. They cover every commercial use. The U.S. EIA names data centres as a major reason for the growth, but the series does not separate them.',
  sources: [
    { label: 'U.S. EIA: electricity retail sales', url: 'https://www.eia.gov/opendata/browser/electricity/retail-sales' },
    { label: 'U.S. EIA: data centres and commercial electricity use', url: 'https://www.eia.gov/todayinenergy/detail.php?id=67664' },
    { label: 'U.S. EIA: copyright and reuse', url: 'https://www.eia.gov/about/copyrights_reuse.php' },
  ],
  credit: 'Data: U.S. Energy Information Administration, retail sales of electricity, retrieved 5 November 2026.',
  licenceCredit: 'U.S. Energy Information Administration',
  packages: pinned(virginiaPackage),
};
