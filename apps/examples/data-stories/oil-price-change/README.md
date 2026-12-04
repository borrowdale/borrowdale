# The same oil slump looked different in Texas and Utah

Between May and August 2026, the average first purchase price of Texas crude fell by $25.91 a barrel, from $106.68 to $80.77. Utah’s fell by $14.39, from $82.14 to $67.75. August’s prices were preliminary in the release used.

This figure is [BorrowdaleJS data story 09](https://borrowdalejs.com/examples/stories/oil-price-change/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/09-oil.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text, its key and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

Prices are monthly averages paid at first purchase, in nominal US dollars per barrel, from the release of 2 November 2026; August was preliminary in it. The US series is the national one as reported. The band takes the lowest and the highest price each month across North Dakota, Oklahoma, Texas, Utah and California. Each change is August’s price minus May’s, from the values as published.

- [U.S. EIA: domestic crude oil first purchase prices](https://www.eia.gov/dnav/pet/pet_pri_dfp1_k_m.htm)
- [U.S. EIA: copyright and reuse](https://www.eia.gov/about/copyrights_reuse.php)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: U.S. Energy Information Administration, domestic crude oil first purchase prices, 2 November 2026 release.
