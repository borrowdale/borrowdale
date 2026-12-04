# Every month of 2025 topped Virginia’s 2019 peak

Virginia’s businesses bought more electricity in every month of 2025 than in any month of 2019. February 2025, the lowest month of the year, used 6.38 TWh; August 2019, the highest of its year, 5.09 TWh. Annual commercial sales rose from 53.98 TWh in 2019 to 86.62 TWh in 2025.

This figure is [BorrowdaleJS data story 11](https://borrowdalejs.com/examples/stories/virginia-electricity/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/11-virginia.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text, its key and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

The 84 monthly values are retail sales of electricity to the commercial sector in Virginia, January 2019 to December 2025, retrieved on 5 November 2026. Million kWh are divided by 1,000 to give TWh, and annual totals add the unrounded months. They cover every commercial use. The U.S. EIA names data centres as a major reason for the growth, but the series does not separate them.

- [U.S. EIA: electricity retail sales](https://www.eia.gov/opendata/browser/electricity/retail-sales)
- [U.S. EIA: data centres and commercial electricity use](https://www.eia.gov/todayinenergy/detail.php?id=67664)
- [U.S. EIA: copyright and reuse](https://www.eia.gov/about/copyrights_reuse.php)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: U.S. Energy Information Administration, retail sales of electricity, retrieved 5 November 2026.
