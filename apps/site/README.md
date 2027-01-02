# BorrowdaleJS website

The product website, documentation and playground, using the BorrowdaleJS workspace packages directly, so it shows `main`, which can be ahead of the release on npm.

Requires **Node.js 24**. From the repository root:

```sh
nvm use
npm ci
npm run site
```

Open http://127.0.0.1:5173/. The server binds to loopback only. `npm run site:build` type-checks and builds the static site. It needs a Git checkout with at least one commit, because the data stories link their source at the commit the site is built from; a shallow clone is enough. The root `npm test` and `npm run typecheck` include the website, and need no Git.

## Collection and playgrounds

The collection includes every case of the packages' golden corpora, among them the 42 Cartesian compositions and the 12 time, log, square-root and timeline ones, plus composed UI recipes. These cover the supported families and reference edge cases, rather than every possible combination of options. UI recipes combine native HTML with BorrowdaleJS primitives; they are not a separate component package.

Click anywhere on an example card to open its own URL. Edit JavaScript on the left and see the SVG or HTML preview on the right. Run, automatic execution, Reset, Copy, and Command/Control+Enter are supported. Drafts remain in memory while navigating and are lost on reload. The collection can also preview charts, figures of several charts and maps using Canvas; the interactive editor uses SVG/HTML output.

The playground accepts named imports from the five local packages, `@borrowdale/geo/countries-110m` and `@borrowdale/text/excalifont-files`. Call `render(markup)` synchronously to display output. Execution runs in a fresh worker with a three-second timeout; markup appears in a sandboxed iframe that cannot run scripts or fetch subresources. The worker is not a security boundary for untrusted code: only run code you trust. The preview supplies Excalifont and the site stylesheet, including the UI recipe styles.

## Open-data dashboards

Each chart includes a table of its data and its copyable chart spec. A histogram's table lists its bins and counts, a sample its observations, and a fitted curve one row naming the fit. A heatmap's table lists one row per cell, named by its place, a calendar's one row per day, a contour's, a raster's or a surface's one row per value of its grid or per sample, named by its place on x and y, a vector series' one row per vector, a polygon series' one row per corner, and a unit chart's one row per category. A bump chart's table gives each value with the rank it is drawn at, a row of parallel coordinates its value on each dimension, and a row of parallel sets its categories and count. Controls use stored snapshots; no live data service is needed. Download buttons export the corresponding saved JSON.

- **World atlas:** World Bank World Development Indicators, CC BY 4.0. Twelve selected countries, 2010–2024; GDP per capita in current US dollars, life expectancy, and population. Missing observations remain missing; country comparisons do not represent the entire world. Source query is stored in `src/data/world.json`.
- **Climate notebook:** NASA GISS GISTEMP v4 global land–ocean anomalies, relative to 1951–1980. Annual and monthly values from the official CSV are stored in `src/data/climate.json`; incomplete annual values are excluded from annual charts. The monthly envelope is a range, not an uncertainty estimate. Cite GISTEMP Team (2026), and Lenssen et al. (2024), https://doi.org/10.1029/2023JD040179.
- **Earthquake watch:** USGS M4.5+ 30-day GeoJSON feed, U.S. public-domain data, stored in `src/data/quakes.json`. The feed generation time and original event identifiers and links are preserved. End days can be partial. This is an archived example, not live monitoring.

Snapshots were retrieved on 2026-10-29. Each JSON file preserves its original source URL. To refresh, retrieve those sources and preserve the existing schema: World Bank missing values as null; NASA years with twelve monthly values and nullable annual mean; USGS magnitude, location, time, coordinates, depth, event ID and URL. Review changed dataset dates and visible attribution alongside any refresh.

## Data stories

Each data story at `/examples/stories/<slug>/` shows one finding: the published figure, in one story a light-hearted section of short notes, its charts drawn live with their code, another way to draw the same data, tables of the values drawn, the method, the sources and downloads. The page is built from `src/stories/<slug>.ts`, which reads the chart specs, the headline, the pinned package version and, for the Boxing Day tree, the list of matches from the story's folder in `apps/examples/data-stories/`. A value a table prints that is missing or not a number stops the build. The figure files are in `public/examples/stories/<slug>/`.

The build writes `<slug>-source.zip` beside each figure with `git archive`, from the commit it builds: the story's folder, the MIT licence, the font licence and the figure as SVG and PNG. It stops if any of those paths has uncommitted or untracked changes, so each archive matches the commit its page links to. Unpacked, `npm ci` and `node render-svg.mjs out` draw the figure again, byte for byte. `node apps/site/scripts/check-stories.mjs`, run from the root of the repository after a build, checks both for every story: that the archive holds exactly those files, and that it draws the published SVG. It needs `unzip` and `diff`, and installs the pinned packages from npm.

## Public documentation and URLs

The website and GitHub share the same Markdown sources: `apps/site/content/*.md`, the five package READMEs, `CONTRIBUTING.md` and `CHANGELOG.md`. The license page also renders the original MIT, font-license and third-party-notice files. Only these explicitly listed public files are included in the site.

`npm run site:build` produces a static HTML file for every page, including `/docs/`, `/playground/`, `/examples/`, their detail pages and the footer pages. Documentation is readable without JavaScript. Interactive examples and editing require JavaScript. Old hash links are translated to the corresponding paths in the browser.

The default build uses `/`, suitable for a custom domain. To prepare a GitHub project-site build instead:

```sh
SITE_BASE=/borrowdale/ npm run site:build
```

To generate canonical URLs and a sitemap, set `SITE_ORIGIN` to the HTTPS origin the site is served from. `SITE_BASE` must start and end with `/`. Search engines read `robots.txt` only at the root of a host, so the build writes it only when `SITE_BASE` is `/`; under a project path, submit `sitemap.xml` to the search engines directly.

The [Website workflow](../../.github/workflows/site.yml) runs the site's tests and static builds for both root and project paths on every pull request, and after each merge to `main` that changes what the site is built from. It installs no browser, so it skips the site's browser tests (`*.browser.test.ts`); the [Library workflow](../../.github/workflows/library.yml) runs them on every pull request. After the builds, the Website workflow draws every data story again from its source archive. It never deploys on its own. A manual run validates by default; publishing requires selecting `main` and enabling the `deploy` input. Other branches cannot deploy. Publishing waits for all of this workflow's checks, so a story that no longer draws its figure, or a pinned version that npm no longer serves, stops it too.

Before publishing, enable GitHub Pages with **GitHub Actions** as its source and allow `main` to deploy through the `github-pages` environment. The repository must be eligible for Pages: public on GitHub Free, or on a plan supporting private-repository Pages. The workflow does not enable Pages automatically.

For publishing, `actions/configure-pages` reads the actual Pages URL. Its `origin` becomes `SITE_ORIGIN`; its `base_path` plus a trailing slash becomes `SITE_BASE`. A project site normally uses `/borrowdale/`; a custom domain configured directly on this repository uses `/`. An inherited organization domain can retain the project path. No separate domain variable is required. The workflow builds and uploads only `apps/site/dist`, using the provided workflow token rather than a personal deployment token. It builds and uploads in one job and deploys in the next. If a deploy fails, re-run only the failed "Publish website" job: it deploys the upload already made, whereas re-running the whole workflow would upload a second copy, which the deploy refuses.

To add a custom domain later, verify the domain, configure it in the repository's Pages settings, then configure DNS at your domain provider and enable HTTPS. Run the publishing workflow again to regenerate asset paths, canonical URLs and the sitemap. With Actions publishing, a `CNAME` file is not required and does not configure the domain. See [GitHub's custom-domain instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site). Domain registration and renewal are separate from Pages hosting.

The output includes `404.html`, and `.nojekyll` for publishing from a branch; the Website workflow publishes through Actions, which runs no Jekyll build and leaves dotfiles out of the upload. Each route has its own `index.html`, so direct visits and refreshes do not depend on a single-page-app rewrite. Use a normal static server against `apps/site/dist` to inspect the output locally. Nothing is published by the build command.

## Site checks

The build checks every local link, asset and heading fragment in the generated HTML. Playground URLs use lowercase hyphenated slugs so spaces and slashes in fixture names cannot break static hosting. The full playground directory is available as ordinary links as well as the interactive filters.

With `SITE_ORIGIN` configured, the build emits canonical URLs, a sitemap, a robots sitemap declaration at a host root, and basic Schema.org page metadata. Titles, descriptions and social metadata update during client navigation as well as direct loads. Without a chosen origin, domain-specific metadata is omitted. The 404 page is marked `noindex`; site hosting still needs to return the proper HTTP status. No analytics, indexing submission or deployment is performed by these commands.

On narrow screens, dashboard and story charts scroll within their panels to preserve legible labels, and long story tables within their boxes; each scrolling box takes keyboard focus. Tab leaves the code editor; Command/Control+] inserts indentation, and Command/Control+Enter runs code.
