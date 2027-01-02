// Fails when the publish plan that Changesets wrote holds a version that is not on npm.
// Usage: node scripts/check-unpublished-versions.mjs PLAN_FILE   (the release workflow runs it)
import { readJson, report } from './release-support.mjs';

try {
  const file = readJson(process.argv[2]);
  if (file?.version !== 1 || !Array.isArray(file.plan)) throw new Error(`unrecognised format, version ${file?.version}`);
  // 0.0.0 is the unreleased version. An entry to tag only is a private package, which never goes to npm; one
  // of a kind this script doesn't know is reported.
  for (const { name, version } of file.plan.flat().filter((entry) => entry.kind !== 'tag-only' && entry.version !== '0.0.0'))
    report(`${name}@${version} is not on npm while a changeset waits. If a release run is still publishing it, re-run this job when that run ends.`);
} catch (error) {
  report(`The publish plan could not be read: ${error.message.split('\n')[0]}`);
}
