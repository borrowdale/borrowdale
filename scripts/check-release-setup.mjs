// Finds changesets, settings and versions that would stop the next release once a pull request is merged.
// Usage: node scripts/check-release-setup.mjs   (the Release checks workflow runs it)
//
// It reads the changesets and their settings with the packages that Changesets itself uses, which come
// with @changesets/cli, so it sees what the release will see.
import { readConfig } from '@changesets/config';
import { readChangesets } from '@changesets/read';
import { setupProblems } from './release-rules.mjs';
import { publishedWorkspaces, report } from './release-support.mjs';

const published = publishedWorkspaces().map(({ pkg }) => pkg);
try {
  // Settings that readConfig can't accept come back as a list of reasons, without a config.
  const { config, errors } = await readConfig(process.cwd());
  if (!config) throw new Error(`config.json: ${errors.join(' ').replace(/\s+/g, ' ')}`);
  const changesets = await readChangesets(process.cwd());
  setupProblems(published, changesets, config).forEach((problem) => report(problem));
  console.log(`Waiting changesets: ${changesets.length}. Published packages: ${published.map(({ name, version }) => `${name} ${version}`).join(', ')}.`);
} catch (error) {
  report(`A file in .changeset can't be read: ${error.message}`);
}
