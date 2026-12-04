# The shoot-out on Madrid’s path to the title

Real Madrid won the 2023/24 men’s Champions League through four knockout rounds. One of them went to penalties: the quarter-final against Manchester City, drawn 4–4 on aggregate and won 4–3 in the shoot-out. Arsenal–Porto and Atlético–Inter were also settled by shoot-outs.

This figure is [BorrowdaleJS data story 06](https://borrowdalejs.com/examples/stories/champions-league-bracket/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/06-football.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core` and `@borrowdale/text` 0.8.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` draws the bracket: its boxes and connectors with `@borrowdale/core`, its names and scores with `@borrowdale/text`, placed by the code itself.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the result of every tie, which the figure draws.

## Data and method

Results are from OpenFootball’s record of the 2023/24 season. Through the semi-finals, each tie’s score adds up both legs; the final is a single match. The first club named in each tie went through. Shoot-out scores are kept apart from goals.

- [OpenFootball: the 2023/24 Champions League, at the version used](https://github.com/openfootball/champions-league/blob/abfaeddc2ee3d14f99ecc163c9ddb46cb4d67cef/2023-24/cl.txt)
- [Licence: CC0 1.0](https://github.com/openfootball/champions-league/blob/abfaeddc2ee3d14f99ecc163c9ddb46cb4d67cef/LICENSE.md)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: OpenFootball, 2023/24 men’s Champions League, CC0 1.0.
