# More than 3.8 billion reach 2027 in 2½ hours

From China’s midnight, 6 hours after Kiritimati’s, to India’s, 2½ hours later, more than 3.8 billion people reach 2027: 47% of the 8.19 billion people in the 217 economies the World Bank lists. The year begins first on Kiritimati, at 10:00 UTC on 31 December 2026, and Honolulu reaches midnight 24 hours after it.

This figure is [BorrowdaleJS data story 08](https://borrowdalejs.com/examples/stories/new-year-midnights/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/08-new-year.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.14.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.
- `population.mjs` works out the population totals in `specs/08-new-year.json` from the World Bank and GeoNames downloads it names, and writes them there.

## Data and method

Each of the 217 economies the World Bank lists takes its 2025 population. Its people are split between the hours in which their midnight falls as the people of its GeoNames places are, places of 500 or more each with its time zone, so the United States, for example, is split between its six zones, and France’s overseas departments count in their own. GeoNames lists some people twice, a city and its districts, as New York City and its boroughs are, and its place populations come from different years, so a country’s split between its zones is an estimate: the hourly figures of countries with several zones, such as the United States, can be off by millions. Each zone’s offset that night comes from the IANA Time Zone Database, release 2026f, which keeps Cuba at UTC−4. Hours are counted from Kiritimati’s midnight, 10:00 UTC on 31 December 2026, and each hour holds the midnights that fall in it: India’s, 8½ hours after Kiritimati’s, counts in hour 8. The populations are added up by World Bank region, in millions; the stream joins the hourly totals with a smooth curve. Places in Taiwan, Western Sahara and a few small territories, which the World Bank does not list as economies, are not counted; the World Bank’s own world total for 2025 is 8.22 billion. The World Bank and GeoNames files were downloaded on 15 December 2026. Both are updated over time, so `population.mjs`, in the source folder, works out these totals again only from those downloads; newer ones give slightly different totals. City midnights convert local midnight in Pacific/Kiritimati, Asia/Tokyo, Europe/Budapest, America/New_York and Pacific/Honolulu to UTC in the same way. Civil time rules can change; check them again before reusing the offsets for another year.

- [World Bank: population, total (SP.POP.TOTL)](https://data.worldbank.org/indicator/SP.POP.TOTL)
- [World Bank: economies and their regions](https://datahelpdesk.worldbank.org/knowledgebase/articles/906519-world-bank-country-and-lending-groups)
- [GeoNames: places of 500 or more people (cities500)](https://download.geonames.org/export/dump/)
- [Licence of the World Bank and GeoNames data: CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [IANA Time Zone Database](https://www.iana.org/time-zones)
- [Time zone data and its terms](https://www.iana.org/time-zones/tz-link)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: World Bank population, CC BY 4.0; GeoNames, CC BY 4.0; civil time offsets from the IANA Time Zone Database.
