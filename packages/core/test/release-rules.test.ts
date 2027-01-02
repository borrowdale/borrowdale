import { describe, expect, it } from 'vitest';

type Package = { name: string; version: string };
type Changeset = { id: string; releases: { name: string }[] };
type Settings = { fixed: string[][]; ignore: string[] };

// A JavaScript file without types, so it is imported by its address.
const script = new URL('../../../scripts/release-rules.mjs', import.meta.url);
const { orderProblem, setupProblems } = (await import(script.href)) as {
  orderProblem: (version: string, latest: string) => string | undefined;
  setupProblems: (published: Package[], changesets: Changeset[], settings: Settings) => string[];
};

describe('a version to publish', () => {
  // The same version as npm's latest: a release that stopped halfway is run again.
  // 0.0.0-stage: what npm holds of a new package before its first release.
  it.each([
    ['0.23.0', '0.22.0'],
    ['0.22.1', '0.22.0'],
    ['1.0.0', '0.99.99'],
    ['0.10.0', '0.9.0'],
    ['0.22.0', '0.22.0'],
    ['0.23.0', '0.0.0-stage'],
    ['0.23.0', '0.23.0-beta.1'],
  ])('%s may follow %s', (version, latest) => {
    expect(orderProblem(version, latest)).toBeUndefined();
  });

  it.each([
    ['0.21.0', '0.22.0'],
    ['0.22.0', '0.22.1'],
    ['0.9.0', '0.10.0'],
    ['0.99.99', '1.0.0'],
    ['0.22.0', '0.23.0-beta.1'],
  ])('%s may not replace %s', (version, latest) => {
    expect(orderProblem(version, latest)).toBe(`${version} is lower than ${latest}, npm's latest version, and would take its place`);
  });

  it.each(['0.23.0-beta.1', 'v0.23.0', '0.23', '0.23.0.1', '0.23.0+build', ''])('%j is refused, as it is not three plain numbers', (version) => {
    expect(orderProblem(version, '0.22.0')).toBe(`${version} is not a version of three plain numbers`);
  });

  it('0.0.0 is refused, also over the version a new package starts with on npm', () => {
    expect(orderProblem('0.0.0', '0.0.0-stage')).toBe('0.0.0 is the unreleased version. It needs a changeset, so that a release raises it');
  });

  it('is refused where npm shows no latest version', () => {
    expect(orderProblem('0.23.0', '')).toBe('npm shows no latest version of it, so there is nothing to compare with');
  });

  it.each(['undefined', '0.22'])('is refused where npm answers %j', (latest) => {
    expect(orderProblem('0.23.0', latest)).toBe(`npm's latest version, ${latest}, cannot be compared`);
  });
});

const ink = { name: '@demo/ink', version: '1.2.0' };
const pen = { name: '@demo/pen', version: '1.2.0' };
const settings = { fixed: [['@demo/ink', '@demo/pen', '@demo/website']], ignore: [] };
const good = { id: 'new-nib', releases: [{ name: '@demo/pen' }, { name: '@demo/ink' }] };

// Five packages with a release behind them, and a sixth that is new.
const released = ['charts', 'core', 'fills', 'geo', 'text'].map((name) => ({ name: `@borrowdale/${name}`, version: '0.22.0' }));
const withNew = [...released, { name: '@borrowdale/svg', version: '0.0.0' }];
const allSix = { fixed: [withNew.map(({ name }) => name)], ignore: [] };

describe('what would stop the next release', () => {
  it.each([
    { what: 'a pair of changesets for published packages', published: [ink, pen], changesets: [good, { id: 'blue', releases: [{ name: '@demo/ink' }] }], with: settings },
    { what: 'the lack of a changeset', published: [ink, pen], changesets: [], with: settings },
    { what: 'a new package at 0.0.0 while a changeset waits', published: withNew, changesets: [{ id: 'ring', releases: [{ name: '@borrowdale/core' }] }], with: allSix },
  ])('is not $what', ({ published, changesets, with: given }) => {
    expect(setupProblems(published, changesets, given)).toEqual([]);
  });

  it.each([
    {
      what: 'a changeset for a private package only',
      published: [ink, pen],
      changesets: [good, { id: 'new-page', releases: [{ name: '@demo/website' }] }],
      with: settings,
      problems: ['.changeset/new-page.md may name only packages published to npm, not @demo/website. Keep only the published ones, or delete the file if it names none.'],
    },
    {
      what: 'a changeset for a published, a private and an unknown package',
      published: [ink, pen],
      changesets: [{ id: 'mixed', releases: [{ name: '@demo/website' }, { name: '@demo/ink' }, { name: '@demo/gone' }] }],
      with: settings,
      problems: ['.changeset/mixed.md may name only packages published to npm, not @demo/website or @demo/gone. Keep only the published ones, or delete the file if it names none.'],
    },
    {
      what: 'a changeset that names nothing',
      published: [ink, pen],
      changesets: [{ id: 'nothing', releases: [] }],
      with: settings,
      problems: ['.changeset/nothing.md names no package. Delete it, or name the packages it describes: while it waits alone, nothing is released.'],
    },
    {
      what: 'a published package outside the fixed group',
      published: [ink, pen],
      changesets: [],
      with: { fixed: [['@demo/ink'], ['@demo/pen', '@demo/website']], ignore: [] },
      problems: ['No "fixed" group in .changeset/config.json holds all published packages: @demo/ink, @demo/pen.'],
    },
    {
      what: 'a config without a fixed group',
      published: [ink, pen],
      changesets: [],
      with: { fixed: [], ignore: [] },
      problems: ['No "fixed" group in .changeset/config.json holds all published packages: @demo/ink, @demo/pen.'],
    },
    {
      what: 'an ignored package',
      published: [ink, pen],
      changesets: [good],
      with: { ...settings, ignore: ['@demo/pen'] },
      problems: ['"ignore" in .changeset/config.json must stay empty, not @demo/pen: a changeset for an ignored package is never applied.'],
    },
    {
      what: 'a second version among the published packages',
      published: [ink, { name: '@demo/pen', version: '1.3.0' }],
      changesets: [good],
      with: settings,
      problems: ['The published packages must share one version: @demo/ink 1.2.0, @demo/pen 1.3.0. A new one stays at 0.0.0 until its first release.'],
    },
    {
      what: 'a new package at 0.0.0 that no changeset will raise',
      published: withNew,
      changesets: [],
      with: allSix,
      problems: ['@borrowdale/svg at 0.0.0 needs a changeset: the first release raises it to the version the other packages get.'],
    },
    {
      what: 'a prerelease, and then each problem by itself',
      published: [ink, { name: '@demo/pen', version: '1.3.0-next.0' }],
      changesets: [{ id: 'nothing', releases: [] }],
      with: settings,
      problems: [
        '.changeset/nothing.md names no package. Delete it, or name the packages it describes: while it waits alone, nothing is released.',
        '@demo/pen is at 1.3.0-next.0. Only a version of three plain numbers can be released.',
        'The published packages must share one version: @demo/ink 1.2.0, @demo/pen 1.3.0-next.0. A new one stays at 0.0.0 until its first release.',
      ],
    },
  ])('is $what', ({ published, changesets, with: given, problems }) => {
    expect(setupProblems(published, changesets, given)).toEqual(problems);
  });
});
