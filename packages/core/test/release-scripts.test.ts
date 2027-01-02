import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The release workflow runs on main only, so a fault in one of its scripts would first show in a release.
// Here each script runs as the workflow runs it, in a small repository made for the case.
type Files = Record<string, unknown>;

/** Answers `npm view` from the versions beside it, and refuses everything else. */
const standInForNpm = `
const [command, name] = process.argv.slice(2);
const latest = require('./latest.json');
if (command === '--version') console.log('11.0.0');
else if (command === 'view' && name in latest) console.log(latest[name]);
else { console.error('npm error code E404'); process.exitCode = 1; }
`;
// Started by the shell, as the first line of a script cannot name a path to Node with a space in it.
const npm = `#!/bin/sh\nexec '${process.execPath}' "\${0%/*}/npm.cjs" "$@"\n`;

/**
 * Runs a script in a folder that holds these files: a text as it is, anything else as JSON. The stand-in is
 * the only program on the path, so no script can reach the real npm.
 */
function run(script: string, files: Files, latest: Record<string, string> = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'release-'));
  try {
    for (const [name, content] of Object.entries({ ...files, 'bin/npm': npm, 'bin/npm.cjs': standInForNpm, 'bin/latest.json': latest })) {
      mkdirSync(dirname(join(folder, name)), { recursive: true });
      writeFileSync(join(folder, name), typeof content === 'string' ? content : JSON.stringify(content));
    }
    chmodSync(join(folder, 'bin/npm'), 0o755);
    const path = fileURLToPath(new URL(`../../../scripts/${script}.mjs`, import.meta.url));
    const { status, stdout, stderr } = spawnSync(process.execPath, [path, 'plan.json'], { cwd: folder, encoding: 'utf8', env: { PATH: join(folder, 'bin') } });
    // All it printed, and of an error that ended it the message without the stack.
    const ending = stderr.split('\n').filter((line) => line.startsWith('Error: '));
    return { status, lines: [...stdout.split('\n').slice(0, -1), ...ending] };
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

const published = (name: string, more: object = {}) => ({
  name,
  version: '1.2.0',
  exports: { '.': { '@borrowdale/source': './src/index.ts', default: './dist/index.js' } },
  publishConfig: { access: 'public' },
  ...more,
});
const website = { name: '@demo/website', version: '0.0.0', private: true };
const settings = { fixed: [['@demo/*']], access: 'public', privatePackages: { version: false, tag: false } };
const repository: Files = {
  'package.json': { name: 'demo', private: true, workspaces: ['packages/*', 'apps/*'] },
  'package-lock.json': { packages: { 'packages/ink': { version: '1.2.0' }, 'packages/pen': { version: '1.2.0' }, 'apps/website': { version: '0.0.0' } } },
  'packages/ink/package.json': published('@demo/ink'),
  'packages/pen/package.json': published('@demo/pen'),
  'apps/website/package.json': website,
  '.changeset/config.json': settings,
  '.changeset/new-nib.md': '---\n"@demo/pen": minor\n---\n\nA finer nib.\n',
};
const plan = (...entries: object[]) => ({ ...repository, 'plan.json': { version: 1, plan: [entries] } });

// The stand-in for npm is a shell script, which Windows does not run.
describe.runIf(process.platform !== 'win32')('the scripts of a release', () => {
  it.each([
    {
      what: 'lets a release go on that stopped after its first package',
      script: 'check-version-order',
      files: repository,
      latest: { '@demo/ink': '1.2.0', '@demo/pen': '1.1.0' },
      status: 0,
      lines: ['npm 11.0.0', "@demo/ink: this release has 1.2.0, npm's latest is 1.2.0", "@demo/pen: this release has 1.2.0, npm's latest is 1.1.0"],
    },
    {
      what: 'stops a release behind npm, and names every package',
      script: 'check-version-order',
      files: repository,
      latest: { '@demo/ink': '1.10.0', '@demo/pen': '1.3.0' },
      status: 1,
      lines: [
        'npm 11.0.0',
        "@demo/ink: this release has 1.2.0, npm's latest is 1.10.0",
        "::error::@demo/ink: 1.2.0 is lower than 1.10.0, npm's latest version, and would take its place",
        "@demo/pen: this release has 1.2.0, npm's latest is 1.3.0",
        "::error::@demo/pen: 1.2.0 is lower than 1.3.0, npm's latest version, and would take its place",
      ],
    },
    {
      what: 'stops a release with a package npm does not know',
      script: 'check-version-order',
      files: repository,
      latest: { '@demo/ink': '1.1.0' },
      status: 1,
      lines: [
        'npm 11.0.0',
        "@demo/ink: this release has 1.2.0, npm's latest is 1.1.0",
        '::error::@demo/pen: npm did not say which version is its latest (Command failed: npm view @demo/pen dist-tags.latest, npm error code E404). A package that is new to npm first needs a version published by hand and its trusted publisher. Then re-run this job.',
      ],
    },
    {
      what: 'stops where nothing is published, instead of finding nothing wrong',
      script: 'check-version-order',
      files: { ...repository, 'packages/ink/package.json': website, 'packages/pen/package.json': website },
      latest: {},
      status: 1,
      lines: ['npm 11.0.0', 'Error: No workspace is published'],
    },
    {
      what: 'names a version that is not on npm, and no private package',
      script: 'check-unpublished-versions',
      files: plan({ kind: 'tag-only', name: '@demo/website', version: '1.0.0' }, { kind: 'publish', name: '@demo/pen', version: '1.2.0' }),
      latest: {},
      status: 1,
      lines: ['::error::@demo/pen@1.2.0 is not on npm while a changeset waits. If a release run is still publishing it, re-run this job when that run ends.'],
    },
    {
      what: 'reports a plan it cannot read in one line',
      script: 'check-unpublished-versions',
      files: { ...repository, 'plan.json': { version: 2, plan: [] } },
      latest: {},
      status: 1,
      lines: ['::error::The publish plan could not be read: unrecognised format, version 2'],
    },
    {
      what: 'finds a private workspace that the lockfile lists at another version',
      script: 'check-lockfile-versions',
      files: { ...repository, 'apps/website/package.json': { ...website, version: '0.1.0' } },
      latest: {},
      status: 1,
      lines: ['::error::apps/website: package.json has 0.1.0, the lockfile has 0.0.0. Run "npm run lockfile" and commit package-lock.json.'],
    },
    {
      what: 'fails where it finds no workspace',
      script: 'check-lockfile-versions',
      files: { ...repository, 'package.json': { workspaces: ['moved/*'] } },
      latest: {},
      status: 1,
      lines: ['::error::package.json lists no workspace that exists, so no version was compared.'],
    },
    {
      what: 'reads the waiting changesets and the packages',
      script: 'check-release-setup',
      files: repository,
      latest: {},
      status: 0,
      lines: ['Waiting changesets: 1. Published packages: @demo/ink 1.2.0, @demo/pen 1.2.0.'],
    },
    {
      what: 'fails on a changeset for a private package, and keeps an odd file name on one line',
      script: 'check-release-setup',
      files: { ...repository, '.changeset/50%\rnew\npage.md': "---\n'@demo/website': patch\n---\n\nA page.\n" },
      latest: {},
      status: 1,
      lines: [
        '::error::.changeset/50%25%0Dnew%0Apage.md may name only packages published to npm, not @demo/website. Keep only the published ones, or delete the file if it names none.',
        'Waiting changesets: 2. Published packages: @demo/ink 1.2.0, @demo/pen 1.2.0.',
      ],
    },
    {
      what: 'shows a changeset it cannot read, on one line',
      script: 'check-release-setup',
      files: { ...repository, '.changeset/broken.md': 'no front matter\n' },
      latest: {},
      status: 1,
      lines: [
        "::error::A file in .changeset can't be read: could not parse changeset - missing or invalid frontmatter.%0A" +
          'Changesets must start with frontmatter delimited by "---".%0AExample:%0A---%0A"package-name": patch%0A---%0A%0A' +
          'Your changeset summary here.%0AReceived content:%0Ano front matter',
      ],
    },
    {
      what: 'gives the reason where a setting is refused',
      script: 'check-release-setup',
      files: { ...repository, '.changeset/config.json': { ...settings, access: 'everyone' } },
      latest: {},
      status: 1,
      lines: [
        '::error::A file in .changeset can\'t be read: config.json: access: Invalid type: Expected ("public" | "restricted") but received "everyone"',
      ],
    },
    {
      what: 'says from which manifests it took the source condition',
      script: 'published-manifests',
      files: repository,
      latest: {},
      status: 0,
      lines: ['@demo/ink: @borrowdale/source left out of 1 exports', '@demo/pen: @borrowdale/source left out of 1 exports'],
    },
    {
      what: 'refuses a manifest that would make a package private',
      script: 'published-manifests',
      files: { ...repository, 'packages/ink/package.json': published('@demo/ink', { publishConfig: { access: 'restricted' } }) },
      latest: {},
      status: 1,
      lines: ['Error: packages/ink/package.json: publishConfig may hold only "access": "public", not {"access":"restricted"}'],
    },
    {
      what: 'refuses a manifest that turns provenance off',
      script: 'published-manifests',
      files: { ...repository, 'packages/ink/package.json': published('@demo/ink', { publishConfig: { access: 'public', provenance: false } }) },
      latest: {},
      status: 1,
      lines: ['Error: packages/ink/package.json: publishConfig may hold only "access": "public", not {"access":"public","provenance":false}'],
    },
  ])('$script $what', ({ script, files, latest, status, lines }) => {
    expect(run(script, files, latest)).toEqual({ status, lines });
  }, 60_000);
});
