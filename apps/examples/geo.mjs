// Render maps of the bundled countries, and a plan, as standalone SVG documents with their font embedded.
// Usage: npm run build && node apps/examples/geo.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { layoutMap, toSvgChart } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

// The coordinates of the cities: GeoNames (CC BY 4.0).
const budapest = { longitude: 19.04, latitude: 47.5, name: 'Budapest' };
const singapore = { longitude: 103.85, latitude: 1.29, name: 'Singapore' };
const sydney = { longitude: 151.21, latitude: -33.87, name: 'Sydney' };
const newYork = { longitude: -74.01, latitude: 40.71, name: 'New York' };
// Invented sightings, closer together towards the middle. Rounded, as engines can differ in the last digits of a sine.
const sightings = Array.from({ length: 600 }, (_, i) => ({
  longitude: Number((-19 + (i / 80) * Math.cos(2.4 * i)).toFixed(2)),
  latitude: Number((65 + (i / 190) * Math.sin(2.4 * i)).toFixed(2)),
}));
const iceland = {
  width: 560, height: 480, title: 'Invented sightings of puffins round Iceland', borders: 'coast', graticule: false,
  projection: { type: 'azimuthalEqualArea', rotate: [19, -65] }, fit: { west: -29, south: 61.5, east: -9, north: 68.5 },
};

const maps = {
  'world-coastlines': { width: 800, height: 440, title: 'The world, every area in proportion', borders: 'coast' },
  // Life expectancy at birth in years, 2024: World Bank, World Development Indicators (CC BY 4.0).
  'northern-europe': {
    width: 480, height: 520, title: 'Life expectancy, 2024', borders: 'coast', labels: 'name',
    projection: { type: 'conicEqualArea', rotate: [-17, 0], parallels: [56, 68] }, fit: { west: 4, south: 54, east: 32, north: 71.5 },
    colorAxis: { type: 'linear', title: 'Years' },
    series: [{ type: 'choropleth', name: 'Life expectancy', data: [['NOR', 83.2], ['SWE', 84.1], ['FIN', 82.3], ['DNK', 82.3], ['EST', 79.3], ['LVA', 76.4], ['LTU', 77.2]] }],
  },
  // Life expectancy at birth in years and GDP per capita in current US dollars, 2024: from the same source.
  'south-america': {
    width: 520, height: 520, title: 'South America, 2024', borders: 'coast', graticule: false,
    projection: { type: 'azimuthalEqualArea', rotate: [60, 20] }, fit: { west: -82, south: -56, east: -34, north: 13 },
    series: [{
      type: 'bivariate', name: 'Life expectancy and GDP',
      x: { title: 'Life expectancy', format: { suffix: ' years' } }, y: { title: 'GDP per person', format: { prefix: '$' } },
      data: [
        ['ARG', 77.5, 13981], ['BOL', 68.7, 4421], ['BRA', 76, 10311], ['CHL', 81.4, 16659], ['COL', 77.9, 7951], ['ECU', 77.6, 6827],
        ['GUY', 70.3, 29675], ['PER', 77.9, 8526], ['PRY', 74, 6457], ['SUR', 73.8, 6705], ['URY', 78.3, 24308], ['VEN', 72.7, 4244],
      ],
    }],
  },
  // People in 2025, and life expectancy at birth in years, 2024: from the same source.
  'south-america-by-people': {
    width: 480, height: 560, title: 'South America by people', borders: 'coast', graticule: false,
    projection: { type: 'azimuthalEqualArea', rotate: [60, 20] }, fit: { west: -82, south: -56, east: -34, north: 13 },
    colorAxis: { type: 'linear', title: 'Life expectancy', format: { suffix: ' years' } },
    series: [{
      type: 'cartogram', name: 'People', size: { title: 'People' },
      data: [
        ['ARG', 45851378, 77.5], ['BOL', 12581843, 68.7], ['BRA', 212812405, 76], ['CHL', 19859921, 81.4], ['COL', 53425635, 77.9], ['ECU', 18289896, 77.6],
        ['GUY', 835986, 70.3], ['PER', 34576665, 77.9], ['PRY', 7013078, 74], ['SUR', 639850, 73.8], ['URY', 3384688, 78.3], ['VEN', 28516896, 72.7],
      ],
    }],
  },
  ways: {
    width: 800, height: 440, title: 'Two routes from Budapest', borders: 'coast', legend: 'none',
    series: [
      { type: 'route', name: 'Ways', links: 'arrow', data: [{ from: budapest, to: newYork }, { from: budapest, via: [singapore], to: sydney }] },
      { type: 'points', name: 'Cities', labels: 'name', data: [budapest, singapore, sydney, newYork] },
    ],
  },
  // People in each capital: GeoNames (CC BY 4.0).
  capitals: {
    width: 560, height: 480, title: 'Capitals of central Europe', borders: 'coast', graticule: false,
    projection: { type: 'azimuthalEqualArea', rotate: [-16, -49] }, fit: { west: 8, south: 45, east: 24, north: 54 },
    sizeAxis: { title: 'People' },
    series: [{
      type: 'bubble', name: 'Capitals', labels: 'name',
      data: [
        { longitude: 13.41, latitude: 52.52, name: 'Berlin', size: 3426354 }, { longitude: 21.01, latitude: 52.23, name: 'Warsaw', size: 1702139 },
        { longitude: 14.42, latitude: 50.09, name: 'Prague', size: 1165581 }, { longitude: 16.37, latitude: 48.21, name: 'Vienna', size: 1691468 },
        { longitude: 19.04, latitude: 47.5, name: 'Budapest', size: 1741041 },
      ],
    }],
  },
  sightings: { ...iceland, series: [{ type: 'density', name: 'Sightings', data: sightings }] },
  'sightings-in-hexagons': { ...iceland, colorAxis: { type: 'linear', title: 'Sightings' }, series: [{ type: 'hexbin', name: 'Sightings', binWidth: 30, data: sightings }] },
  globe: { width: 440, height: 480, title: 'A globe, turned to Europe', borders: 'coast', projection: { type: 'orthographic', rotate: [-19, -47] } },
  // People by age in 2025, in percent: World Bank, World Development Indicators (CC BY 4.0).
  ages: {
    width: 560, height: 460, title: 'People by age, 2025', borders: 'coast', graticule: false,
    projection: { type: 'azimuthalEqualArea', rotate: [-108, -20] }, fit: { west: 66, south: -10, east: 148, north: 50 },
    series: [{
      type: 'pie', name: 'Ages', symbolSize: 44, labels: 'name', parts: [{ name: 'Under 15' }, { name: '15 to 64' }, { name: '65 and over' }],
      data: [
        { id: 'CHN', values: [15.4, 69.7, 14.9] }, { id: 'IDN', values: [24.2, 68.3, 7.5] }, { id: 'IND', values: [24.2, 68.4, 7.4] },
        { id: 'JPN', values: [11.2, 58.8, 30] }, { id: 'MNG', values: [31.6, 63, 5.4] }, { id: 'PHL', values: [27.1, 67.2, 5.7] }, { id: 'THA', values: [14.4, 69.6, 16] },
      ],
    }],
  },
  // An invented theatre, a plan rather than a globe.
  theatre: {
    width: 480, height: 360, title: 'Who sits where',
    map: {
      type: 'Plan',
      regions: [
        { id: 'stage', name: 'Stage', path: 'M40 0H240V40Q140 70 40 40Z' },
        { id: 'left', name: 'Left', path: 'M0 70Q70 105 140 105V175Q40 175 0 130Z' },
        { id: 'right', name: 'Right', path: 'M280 70Q210 105 140 105V175Q240 175 280 130Z' },
        { id: 'balcony', name: 'Balcony', path: 'M0 150Q40 195 140 195T280 150V190Q240 235 140 235T0 190Z' },
      ],
    },
    colorAxis: { type: 'linear', title: 'Price', format: { prefix: '€' } },
    series: [
      { type: 'choropleth', name: 'Price', data: [['left', 60], ['right', 60], ['balcony', 35]] },
      { type: 'regions', name: 'Not for sale', data: ['stage'] },
    ],
  },
};

const directory = new URL('./out/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const [name, spec] of Object.entries(maps)) {
  const svg = toSvgChart(layoutMap({ map: countries, ...spec }), { fontFiles: excalifontFiles });
  writeFileSync(new URL(`${name}.svg`, directory), svg);
  console.log(name);
}
