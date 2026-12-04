# Two Pacific midnights, a day apart

The year 2027 begins first on Kiritimati, at 10:00 UTC on 31 December 2026. Tokyo follows 5 hours later, Budapest after 13, New York after 19 and Honolulu after 24, at the same UTC time as Kiritimati one day later.

This figure is [BorrowdaleJS data story 08](https://borrowdalejs.com/examples/stories/new-year-midnights/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/08-new-year.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text and its chart, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

Midnight on 1 January 2027 in Pacific/Kiritimati, Asia/Tokyo, Europe/Budapest, America/New_York and Pacific/Honolulu is converted to UTC with the IANA Time Zone Database, then measured from Kiritimati’s midnight, 10:00 UTC on 31 December 2026. These are civil-time rules, which can change; check them again before reusing the offsets for another year.

- [IANA Time Zone Database](https://www.iana.org/time-zones)
- [Time zone data and its terms](https://www.iana.org/time-zones/tz-link)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Civil time offsets from the IANA Time Zone Database.
