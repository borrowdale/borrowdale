# Mbappé erased Argentina’s lead twice

Argentina led the 2022 men’s World Cup final 2–0 until the 80th minute. France scored twice in two minutes to draw level. Argentina led again in the 108th minute and France levelled at 3–3 in the 118th. Argentina won the shoot-out 4–2. Mbappé’s three goals in the final took him to 8 in the tournament, one more than Messi.

This figure is [BorrowdaleJS data story 10](https://borrowdalejs.com/examples/stories/argentina-france-2022/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/10-world-cup.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.14.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text, its key and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.

## Data and method

Every goal Argentina and France scored at the 2022 World Cup comes from OpenFootball’s match records: 15 for Argentina and 16 for France, none of them an own goal. The three group matchdays are one round. Scorers are named by surname, as usually spelt: OpenFootball writes Mbappé two ways, both counted as his, and Hernández without its accent. In the final, Argentina scored in minutes 23, 36 and 108, France in minutes 80, 81 and 118, and the lead is Argentina’s goals minus France’s after each goal. The shoot-out is a separate score, kept out of both charts. Stoppage time has no place of its own on the axis.

- [OpenFootball: the 2022 World Cup, at the version used](https://github.com/openfootball/worldcup.json/blob/0c4b73b3c1fbb877e8274eb321b1ec4d9220a3a4/2022/worldcup.json)
- [Licence: CC0 1.0](https://github.com/openfootball/worldcup.json/blob/0c4b73b3c1fbb877e8274eb321b1ec4d9220a3a4/LICENSE.md)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: OpenFootball, Qatar 2022 match events, CC0 1.0.
