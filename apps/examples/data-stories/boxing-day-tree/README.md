# Boxing Day football grows its own Christmas tree

The Premier League played 283 matches on Boxing Day, 26 December, from 1992 to 2025. Stack them by goals scored, and they grow a Christmas tree: one match with nine goals for the star, 68 with two goals for the widest branch, and 31 goalless draws for the pot.

This figure is [BorrowdaleJS data story 14](https://borrowdalejs.com/examples/stories/boxing-day-tree/).

## Draw the figure

With Node.js 24, in this folder:

```sh
npm ci
node render-svg.mjs out
```

`out/14-boxing-day.svg` is the published figure, byte for byte. `package-lock.json` pins
`@borrowdale/core`, `@borrowdale/text` and `@borrowdale/charts` 0.14.0 from npm. The archive on
the story page also holds the figure as SVG and as PNG; the PNG is the SVG exported in a browser.

## Grow the tree from the results

`node specs.mjs` writes both files in `specs/` again from `matches.json`. To make `matches.json` again
from the source, in this folder:

```sh
git clone https://github.com/openfootball/england.git
git -C england checkout 6e4993ec11ef5f5951ad0d6406f2c98eafa57c34
node matches.mjs england
```

## Files

- `render-svg.mjs` writes the figure to the folder you name.
- `render.mjs` places the figure’s text, its key and its two charts, which `@borrowdale/charts` lays out and draws.
- `story.mjs` holds the figure’s text: headline, labels and credit.
- `specs/` holds the chart specs, with every value the figure draws.
- `specs.mjs` works out both chart specs from `matches.json`.
- `matches.json` holds the 283 matches, and the number of matches and goals on all other days.
- `matches.mjs` makes `matches.json` from OpenFootball’s season files.

## Data and method

The results come from OpenFootball’s files of the 34 Premier League seasons from 1992/93 to 2025/26, which hold all 13,166 matches. The figure counts the 283 played on 26 December: a match moved to another day of the Christmas round is not one of them. A match’s goals are both teams’ goals at full time. The rows of one and no goals are drawn as the trunk and the pot. With each bauble’s place counted as 1, a branch is its number of matches plus 6 wide at its foot, and the trunk and the pot are theirs plus 2. A club’s goal difference adds up all its Boxing Day matches, so clubs with more seasons in the league have had more chances to move it. Manchester City’s 4–0 half-time lead over Leicester City in 2021 is in the same files, but not in `matches.json`. `matches.mjs`, in the source folder, reads the files again at the version linked here, and `specs.mjs` turns the matches into the charts.

- [OpenFootball: England, at the version used](https://github.com/openfootball/england/tree/6e4993ec11ef5f5951ad0d6406f2c98eafa57c34)
- [Licence: CC0 1.0](https://github.com/openfootball/england/blob/6e4993ec11ef5f5951ad0d6406f2c98eafa57c34/LICENSE.md)

## Licences

The code is under the MIT License: `LICENSE` in the archive, at the root of the repository. The figure
embeds Excalifont, under the SIL Open Font License 1.1: `OFL.txt` in the archive,
`packages/text/OFL.txt` in the repository. The data keep their own terms. Data: OpenFootball, Premier League results, CC0 1.0.
