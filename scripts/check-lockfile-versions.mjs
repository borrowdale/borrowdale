// Fails when the lockfile lists a workspace at another version than its manifest.
// Usage: node scripts/check-lockfile-versions.mjs   (run on pull requests, and by the release before packing)
import { dirname } from 'node:path';
import { readJson, report, workspaces } from './release-support.mjs';

const locked = readJson('package-lock.json').packages;
const all = workspaces();
if (all.length === 0) report('package.json lists no workspace that exists, so no version was compared.');
for (const { file, pkg } of all) {
  const folder = dirname(file);
  const lockedVersion = folder in locked ? locked[folder].version : 'no entry';
  if (lockedVersion !== pkg.version)
    report(`${folder}: package.json has ${pkg.version}, the lockfile has ${lockedVersion}. Run "npm run lockfile" and commit package-lock.json.`);
}
