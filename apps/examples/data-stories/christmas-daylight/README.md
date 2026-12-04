# Christmas daylight lasts ten hours longer in Cape Town

On 25 December 2026, Cape Town gets about 14 hours 25 minutes of daylight and Reykjavík 4 hours 8 minutes. Follow the year round to June and the order reverses.

This figure is [BorrowdaleJS data story 07](https://borrowdalejs.com/examples/stories/christmas-daylight/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/07-christmas.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text, its key and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

Sunrise and sunset are calculated with SunCalc 1.9.0 at 12:00 UTC on the 25th of each month of 2026, for an observer at sea level in Reykjavík (64.15, −21.94), Budapest (47.50, 19.04) and Cape Town (−33.92, 18.42). Daylight is sunset minus sunrise. Local times use the December offsets from UTC of +0, +1 and +2 hours. Times and durations are rounded to the minute separately, and every estimate assumes a level horizon.

- [SunCalc 1.9.0 and its licence](https://github.com/mourner/suncalc/tree/v1.9.0)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Solar estimates calculated with SunCalc 1.9.0.
