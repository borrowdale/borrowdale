# Contributing to BorrowdaleJS

Contributions can improve code, documentation, examples, accessibility or bug reports. Start with a
focused change and include enough context for someone else to check it. Everyone taking part follows
the [code of conduct](CODE_OF_CONDUCT.md).

## Set up the workspace

Development uses Node.js 24 (see `.nvmrc`). Clone the repository, then run:

```sh
nvm use
npm ci
npx playwright-core install chromium firefox webkit   # once: the parity tests render in all three
npm run build
npm test
npm run typecheck
```

The parity tests draw every golden in headless Chromium, Firefox and WebKit and compare the output
with Node's byte for byte. They fail, rather than skip, when a browser is not installed. Continuous
integration runs the same steps on Node.js 22, 24 and 26 for every pull request. `npm test`
and `npm run typecheck` cover the website too. To work on it, run `npm run site` to preview it and
`npm run site:build` to build it and check the static pages.

| Path | What it holds |
|---|---|
| `packages/core`, `packages/fills`, `packages/text`, `packages/charts`, `packages/geo` | The published packages: `src/`, `test/`, and a `README.md` that is the package's reference |
| `packages/*/test/golden/` | The golden corpora: `corpus.json` lists the inputs, `goldens.json` the expected output. Charts also read `apps/examples/statistical-cases.json` and, for figures of several charts, `packages/charts/test/golden/panels.json`; maps read `packages/geo/test/golden/maps.json` and, for figures that hold maps, `packages/geo/test/golden/panels.json` |
| `apps/examples` | Runnable examples that load the built packages, and in `data-stories/` the code of each data story, pinned to a release on npm |
| `apps/site` | The website: the guides in `content/`, and pages built from the package READMEs, the golden corpora and `apps/examples/statistical-cases.json` |
| `scripts/` | Recording the goldens, generating the bundled font modules and country map, preparing the manifests the release publishes, and checking what a release is about to publish |
| `.changeset/` | Release notes waiting for the next release |

## Report a bug

[Open an issue](https://github.com/borrowdale/borrowdale/issues/new/choose) with the bug form. Give
the smallest input that shows the problem, the output you expected and the output you got, the
package version or commit, and the runtime or browser and operating system. Include the seed when a
drawing differs. Remove private data and credentials before posting.

Report a security problem privately instead, as [the security policy](SECURITY.md) describes.

## Propose a change

For a new feature, or a change to an API or to drawn output, explain the use case in an issue first.
Small fixes and documentation improvements can go straight to a pull request.

## Making a change

### Keep drawings deterministic

The same input must give the same drawing, byte for byte, on every render, in Node and in every
browser. Drawing code therefore never reads the clock, a random source, the locale or the time zone,
and never calls a `Math` function whose result the engine is free to approximate. Use
`@borrowdale/core/math` for `sin`, `cos`, `acos`, `atan2`, `log` and `exp`, and take randomness
from the seed. The test guard in `packages/core/test/support/forbid-unportable-calls.ts` makes such
calls throw while a golden is drawn.

Inputs that would make drawing hang or run out of memory must fail with a named error instead, and
the limit must be documented in the package README.

### Change drawn output on purpose only

Golden output changes only when a drawing is meant to change. Regenerate it with `npm run goldens`,
then read the diff of `goldens.json`: replacing a baseline is not a substitute for finding out why a
test failed. A change to drawn output is visible to every user, so it needs a changeset (below).

### Write tests that read as data and checks

- Every bug fix comes with a test that fails without the fix.
- A test body holds its data and its checks only: no loops, conditionals or inline functions. Shared
  data and helpers are defined beside the tests, at module level, and a table of cases goes through
  `it.each`.
- A comment that describes a test sits directly above it.
- A case that only some runtimes can run says so with `it.runIf`, with a comment naming the runtimes.

### Update the documentation with the code

The package `README.md` files are the reference documentation. Change them in the same pull request
as the behaviour they describe. Keep examples runnable, state limits as numbers, and say what has
been measured rather than what is expected.

### Name options consistently

- Functions are camelCase and types and classes PascalCase, with an acronym written as a word
  (`toSvgChart`, `fontFaceCss`, `SvgChartOptions`). A type named after a series type keeps that
  type's letters (`XYLineSeries` for `xyLine`). Limits are upper case with underscores
  (`MAX_ANGLE`); exported data, such as a font, is camelCase (`excalifont`).
- Option keys are camelCase (`binWidth`, `fontFiles`).
- The values of discriminants (a series' `type`, `display` and `method`, a projection's `type`, and a
  shape's `kind`) are camelCase, with an acronym in lower case at the start and upper case inside
  (`qq`, `normalQQ`, `xyLine`, `linearPath`).
- Other option values name a style or a behaviour and are kebab-case (`step-before`, `min-max`, and
  a pattern's `kind`, such as `cross-hatch`).
- A choice between named alternatives is a string union, which a later release can widen, not a
  boolean: `orientation: 'horizontal' | 'vertical'`, `mode: 'mirror' | 'offset'`. The booleans of
  0.2.0's statistical series (`horizontal`, `mirrored`) stay as they are. A flag that only switches a
  behaviour on, such as `dataLabels` or `correlation`, stays a boolean.
- An option name means one thing across the package: the gauge's `bands` are coloured stretches of
  the dial, so a horizon's folds are its `layers`.
- Angles in chart, map and text options are in degrees. Core's `arc` shape and the trigonometry of
  `@borrowdale/core/math` take radians.
- A size option means the same extent wherever it appears: `binWidth` is a cell's full width on
  every display that takes it.

Once a version is published, renaming or removing an exported name, an option key or an option
value is a breaking change. Adding a series type, a `display` value or a method is not: say so
where the set is documented, so that callers who switch over it keep a default branch.

### Keep the website in step

The website renders the package READMEs and the guides in `apps/site/content/` directly, and builds
its playground from the golden corpora in `packages/*/test/golden/` and the statistical and financial cases in `apps/examples/statistical-cases.json`. Adding, renaming or removing a
golden case therefore also changes a public page and its URL. Keep the examples runnable, and use
public data whose source is stated. The statistical and financial gallery cases use synthetic observations
and prices created for the examples.

Each data story under `/examples/stories/` shows a figure that its folder in
`apps/examples/data-stories/` draws byte for byte, from the packages on npm at the version its lockfile
pins. The page reads its charts, tables and headline from that folder. After changing a story's code or
specs, draw the figure again in its folder and copy the SVG, with a PNG exported from it, into
`apps/site/public/examples/stories/<slug>/`. The site build makes each story's source archive from the
commit it builds, so it needs a Git checkout, and it stops while those folders hold uncommitted changes.
The Website workflow draws each story again from that archive, and fails when the SVG differs from the
published one or the archive does not hold exactly the files it should. To check that before you push,
commit the story, run `npm run site:build`, then `node apps/site/scripts/check-stories.mjs`. The script
checks the archives of the last build, needs `unzip` and `diff`, and installs each story's packages from
npm. Nothing compares the PNG with the drawing, so export it again whenever the figure changes.

### Add a changeset for anything a package user can notice

Run `npx changeset` for a new or changed API, a change to drawn output, a new or changed error, or a
change to supported runtimes, and describe the change for someone reading the changelog. The
packages share one version and are released together. While the version is 0.x, a breaking change
or a substantial new feature is a minor release and anything else a patch. Changes to tests, CI or development tooling need no
changeset.

After each merge to `main`, the Release workflow gathers the waiting changesets into a draft pull
request that sets the new version and writes each package's changelog. A maintainer releases by
approving its workflow runs, marking it ready and merging it; the workflow then tests that commit,
installs the packed packages and uses them, and publishes them to npm. Merge it only after the Release
run for the newest commit on `main` has updated it: updating its branch from `main` does not apply new
changesets, and a changeset still waiting on the merged commit stops that release from being published.
A changeset names only packages that are published to npm, never the website or the examples; one that does is
never applied, and no release is published until it is deleted. The Release checks workflow fails on
such a changeset in a pull request, and on one that names no package. A new package starts at version 0.0.0
and needs a changeset: its first release raises it to the version the other packages get.

## Commits

Subjects follow `[scope] TYPE: sentence`:

- **scope:** `core`, `fills`, `text`, `charts`, `geo` or `site`, or `repo` for anything across the
  repository;
- **TYPE:** `FEAT`, `FIX`, `REFACTOR`, `TEST`, `DOCS`, `STYLE` or `CHORE`;
- **sentence:** lower case, in the imperative, with no full stop at the end.

For example: `[charts] FIX: end a free time axis no later than year 9999`. Explain in the body why
the change is needed when that is not obvious from the diff. Keep each commit to one concern.

## Pull requests

- Open pull requests against `main`, and keep each one to a single change.
- Fill in the template: what changed and why, the risks, and how it was tested.
- Continuous integration runs on every pull request: the Library workflow builds, typechecks and
  tests on Node.js 22, 24 and 26, the Website workflow builds and tests the website, and the Release
  checks workflow looks at the changesets, the lockfile, the published manifests and the workflow
  files. That workflow also packs the packages, installs them in small projects outside the repository
  and uses them. Run `npm run build`, `npm run typecheck` and `npm test` yourself first, with the browsers
  installed, and `npm run site:build` too when the website changes. Runs for a pull request from someone
  outside the project wait until a maintainer approves them. After the merge, the Library workflow
  runs again unless the merge changes only documentation (Markdown, the licence files and the issue
  forms), and the Website workflow runs when what the website is built from changes, the package
  READMEs, `CONTRIBUTING.md`, `CHANGELOG.md` and the licence files included.
- To install and use the packed packages yourself, make an empty folder outside the repository. With its
  path as FOLDER, run `npm run build`, `npm pack --workspace packages --pack-destination FOLDER` and
  `node scripts/smoke/install-packed.mjs FOLDER`. The page opens in the Chromium installed for the
  [set-up](#set-up-the-workspace).
- A maintainer merges the pull request once it is approved.

## What not to commit

Credentials or tokens, `.env` files, machine-specific paths, personal data, build output (`dist/`,
`apps/examples/out/`, a data story's `out/`) and private working notes.

## Licence

Contributions are licensed under the [MIT License](LICENSE). Code or data taken from another project
needs a compatible licence, and its notice goes into the package's `THIRD_PARTY_NOTICES.md` (create
one, and list it in the package's `files`, if the package has none yet). The
bundled Excalifont files keep their own [SIL Open Font License 1.1](packages/text/OFL.txt). Credits
for incorporated code, fonts and datasets are on the website's
[License & credits page](apps/site/content/license.md).

## Contributors

The [contributor history](https://github.com/borrowdale/borrowdale/graphs/contributors) lists
the people behind the project.
