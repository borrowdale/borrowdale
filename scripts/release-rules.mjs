// What a release has to keep to. The functions take what was read from the repository or from npm and
// say what is wrong with it.
const parts = (version) => /^(\d+)\.(\d+)\.(\d+)(-[0-9A-Za-z.-]+)?$/.exec(version);
const isPlain = (version) => /^\d+\.\d+\.\d+$/.test(version);
// Where a new package starts.
const UNRELEASED = '0.0.0';

// Only the version to publish has to be three plain numbers. npm's latest may be a prerelease, such as the
// 0.0.0-stage a new package starts with; a prerelease ranks below the same numbers without a suffix.
export function orderProblem(version, latest) {
  if (version === UNRELEASED) return `${version} is the unreleased version. It needs a changeset, so that a release raises it`;
  if (!isPlain(version)) return `${version} is not a version of three plain numbers`;
  const [ours, theirs] = [parts(version), parts(latest)];
  if (!theirs) return latest ? `npm's latest version, ${latest}, cannot be compared` : 'npm shows no latest version of it, so there is nothing to compare with';
  const [a, b] = [ours, theirs].map((match) => match.slice(1, 4).map(Number));
  const first = a.findIndex((number, i) => number !== b[i]);
  if (first !== -1 && a[first] < b[first]) return `${version} is lower than ${latest}, npm's latest version, and would take its place`;
}

// A changeset for a private package is never applied, and an empty one is applied only together with
// others. While either waits, no version on main is published. `fixed` and `ignore` are the settings of
// Changesets by those names.
export function setupProblems(published, changesets, { fixed, ignore }) {
  const names = published.map(({ name }) => name);
  const problems = [];
  for (const { id, releases } of changesets) {
    const others = releases.map(({ name }) => name).filter((name) => !names.includes(name));
    if (releases.length === 0)
      problems.push(`.changeset/${id}.md names no package. Delete it, or name the packages it describes: while it waits alone, nothing is released.`);
    if (others.length)
      problems.push(`.changeset/${id}.md may name only packages published to npm, not ${others.join(' or ')}. Keep only the published ones, or delete the file if it names none.`);
  }
  if (!fixed.some((group) => names.every((name) => group.includes(name))))
    problems.push(`No "fixed" group in .changeset/config.json holds all published packages: ${names.join(', ')}.`);
  if (ignore.length)
    problems.push(`"ignore" in .changeset/config.json must stay empty, not ${ignore.join(', ')}: a changeset for an ignored package is never applied.`);
  for (const { name, version } of published)
    if (!isPlain(version)) problems.push(`${name} is at ${version}. Only a version of three plain numbers can be released.`);
  // Only a waiting changeset makes the release that raises a new package: without one, 0.0.0 itself would be
  // published.
  const fresh = published.filter(({ version }) => version === UNRELEASED).map(({ name }) => name);
  if (fresh.length && changesets.length === 0)
    problems.push(`${fresh.join(' and ')} at ${UNRELEASED} needs a changeset: the first release raises it to the version the other packages get.`);
  const versions = published.filter(({ version }) => version !== UNRELEASED).map(({ name, version }) => `${name} ${version}`);
  if (new Set(versions.map((entry) => entry.split(' ')[1])).size > 1)
    problems.push(`The published packages must share one version: ${versions.join(', ')}. A new one stays at ${UNRELEASED} until its first release.`);
  return problems;
}
