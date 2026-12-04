# Similar flippers, different bills

Adélie and Chinstrap penguins have flippers of almost the same length: the medians are 190 and 196 mm. Their bills tell them apart, with medians of 38.8 and 49.55 mm. Gentoo flippers, at a median of 216 mm, need no second measurement.

This figure is [BorrowdaleJS data story 04](https://borrowdalejs.com/examples/stories/penguin-measurements/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/04-penguins.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text, its key and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

Of the 344 birds measured, the 342 with both a flipper and a bill length are drawn: 151 Adélie, 68 Chinstrap and 123 Gentoo. The other two have neither. Each flipper violin uses a Gaussian kernel with a 2 mm bandwidth, drawn to three bandwidths beyond the species’ range and scaled to a common maximum width. Each box uses linearly interpolated quartiles and Tukey whiskers, so two Adélie birds are drawn as outliers. Birds with identical measurements share a mark.

- [The measurements, as a CSV file at the version used](https://github.com/allisonhorst/palmerpenguins/blob/8957207b78d6ccd1b4654a9dd9c9041b657478ab/inst/extdata/penguins.csv)
- [palmerpenguins: citation and methods](https://allisonhorst.github.io/palmerpenguins/)
- [Licence: CC0](https://allisonhorst.github.io/palmerpenguins/LICENSE.html)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: Kristen Gorman and Palmer Station LTER, distributed as palmerpenguins by Horst, Hill and Gorman, CC0.
