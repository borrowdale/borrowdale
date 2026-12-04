# Eagle spent 21 hours 36 minutes on the Moon

Apollo 11’s lunar module, Eagle, was on the Moon for 21 hours 36 minutes on 20 and 21 July 1969. Its hatch was open for 2 hours 32 minutes of that stay, less than an eighth of it.

This figure is [BorrowdaleJS data story 05](https://borrowdalejs.com/examples/stories/apollo-11-timeline/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/05-apollo.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text and its chart, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

Four event times from NASA’s timeline, in hours, minutes and seconds since launch: landing at 102:45:39.9, hatch open at 109:07:33, hatch closed at 111:39:13 and lift-off at 124:22:00.79. They are converted to decimal hours, and each duration is the difference between two of them, rounded to the minute. Hatch opening and closing mark the moonwalk here.

- [NASA, Apollo by the Numbers: Apollo 11 Timeline](https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: NASA, Apollo by the Numbers: Apollo 11 Timeline.
