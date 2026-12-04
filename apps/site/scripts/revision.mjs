import { execFileSync } from 'node:child_process';
// The commit the site is built from. Story pages link their source at this commit, and the build makes
// their source archives from it, after checking that the files they hold match it.
export function sourceRevision() {
  let revision;
  try {
    revision = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: import.meta.dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (cause) {
    throw new Error('The site needs Git, and a checkout with a commit: story pages link their source at the commit they are built from.', { cause });
  }
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error(`Not a full commit id: ${JSON.stringify(revision)}`);
  return revision;
}
