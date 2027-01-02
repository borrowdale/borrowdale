// Stops a release that would move the `latest` tag on npm back to an older version.
// Usage: node scripts/check-version-order.mjs   (the release workflow runs it just before publishing)
//
// Every release is published as `latest`. So a release that comes after a newer one, or an old one that
// is run again, would give everybody the older version. A version that is already `latest` passes, so a
// release that stopped halfway can be run again. A package that npm doesn't know stops the release:
// its first version is published by hand, and until then the release would publish only the others.
// npm can take minutes to show a new version, and until it does, this check compares with the one before.
//
// It runs in the job that can publish. That job restores no npm cache, and has to stay so: when npm can't
// reach the registry, it answers from its cache.
import { execFileSync } from 'node:child_process';
import { orderProblem } from './release-rules.mjs';
import { publishedWorkspaces, report } from './release-support.mjs';

// By itself, npm waits up to 15 minutes for an answer, longer than the job may take.
const npm = (...args) => execFileSync('npm', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000 }).trim();
const reason = (error) => error.message.split('\n').slice(0, 2).join(', ');

// The npm that publishes, for the record of the run.
try {
  console.log(`npm ${npm('--version')}`);
} catch (error) {
  report(`npm did not say its version (${reason(error)})`);
}
for (const { pkg: { name, version } } of publishedWorkspaces()) {
  try {
    const latest = npm('view', name, 'dist-tags.latest');
    console.log(`${name}: this release has ${version}, npm's latest is ${latest}`);
    const problem = orderProblem(version, latest);
    if (problem) report(`${name}: ${problem}`);
  } catch (error) {
    report(`${name}: npm did not say which version is its latest (${reason(error)}). A package that is new to npm first needs a version published by hand and its trusted publisher. Then re-run this job.`);
  }
}
