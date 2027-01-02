// What the release's scripts share. They run from the root of the repository.
import { globSync, readFileSync } from 'node:fs';

export const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** Every workspace, as the path of its package.json with what that file holds, in the order of the paths. */
export const workspaces = () =>
  globSync(readJson('package.json').workspaces.map((folder) => `${folder}/package.json`))
    .sort()
    .map((file) => ({ file, pkg: readJson(file) }));

/** The workspaces that are published to npm. A check that found none would pass with nothing checked. */
export function publishedWorkspaces() {
  const published = workspaces().filter(({ pkg }) => !pkg.private);
  if (published.length === 0) throw new Error('No workspace is published');
  return published;
}

/**
 * Shows a problem on the page of the run and makes the script fail at its end, so one run names them all.
 * Names of files and packages come from a pull request: a line break in one must not start a new line,
 * which GitHub could take for a command.
 */
export function report(problem) {
  console.log(`::error::${problem.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`);
  process.exitCode = 1;
}
