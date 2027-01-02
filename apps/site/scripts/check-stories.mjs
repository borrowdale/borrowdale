// Draws every data story again from the source archive the build made for it, the way its page tells a
// reader to, and compares the result with the published figure. Before that, it compares what the
// archive holds with the repository.
// Usage: node apps/site/scripts/check-stories.mjs   (after `npm run site:build`)
//
// It needs `unzip` and `diff`, and installs each story's pinned packages from npm. It goes through
// every story before it fails, and names each story with what is wrong.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../../..');
const built = resolve(root, 'apps/site/dist/examples/stories');
// What an archive should hold: the files Git tracks in the story's two folders, and both licences. This
// list is kept apart from the build's on purpose, so that a file the build leaves out is noticed.
const sources = resolve(root, 'apps/examples/data-stories');
const figures = resolve(root, 'apps/site/public/examples/stories');
const licences = ['LICENSE', 'packages/text/OFL.txt'];

// Standard input is closed, so a command that would ask a question fails instead of waiting. The error
// of a command that fails holds the command and what it wrote to standard error.
const run = (cwd, command, ...args) => execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const tracked = (folder) => run(root, 'git', '-C', folder, 'ls-files', '-z').split('\0').filter(Boolean);
const sourceFiles = tracked(sources);
const figureFiles = tracked(figures);
const slugs = new Set(sourceFiles.filter((name) => name.includes('/')).map((name) => name.slice(0, name.indexOf('/'))));
if (slugs.size === 0) throw new Error('Git lists no data stories: is this a checkout of the repository?');

// Each fault is printed as soon as it is found, so a run that is stopped early has named what it found.
function fault(text) {
  console.error(text);
  process.exitCode = 1;
}

// `diff` ends with 0 and writes nothing when two folders hold the same files with the same bytes. On
// macOS it also ends with 0 after naming a broken link, or a file that is a folder on the other side, so
// anything it writes counts as a difference. An end above 1 means that it could not compare everything.
function compare(what, cwd, expected, found) {
  const { error, status, signal, stdout, stderr } = spawnSync('diff', ['-rq', expected, found], { cwd, encoding: 'utf8' });
  if (error) throw error;
  const written = `${stdout}${stderr}`.trimEnd();
  if (status !== 0 && status !== 1) throw new Error(`\`diff\` ended with ${status ?? signal}: ${written}`);
  if (status === 1 || written) fault(`${what}:\n${written}`);
}

function checkStory(slug, folder) {
  const ofStory = (name) => name.startsWith(`${slug}/`);
  for (const name of sourceFiles.filter(ofStory)) cpSync(join(sources, name), join(folder, 'repository', name));
  for (const name of figureFiles.filter(ofStory)) cpSync(join(figures, name), join(folder, 'repository', name));
  for (const path of licences) cpSync(join(root, path), join(folder, 'repository', slug, basename(path)));
  run(folder, 'unzip', '-q', join(built, slug, `${slug}-source.zip`), '-d', 'archive');
  compare(`${slug}: the source archive (archive) and the files it should hold (repository) differ`, folder, 'repository', 'archive');

  const source = join(folder, 'archive', slug);
  // npm installs a package that is in its cache without asking the registry, so a version that the
  // registry no longer has would go unnoticed. That is why each story starts with an empty cache. The
  // prefix keeps npm in this folder: without it, a story that lacks a package.json would send npm to the
  // folders above. Unlike the page's `npm ci`, this skips install scripts, which no story needs, and npm's
  // global settings file, which the prefix moves.
  const places = ['--prefix', '.', '--cache', join(folder, 'npm-cache'), '--logs-max=0'];
  run(source, 'npm', 'ci', '--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', ...places);
  // The page's own command draws into a new folder. One that came with the archive could hold the figure
  // already, and a file of that name would stop the reader's command.
  if (existsSync(join(source, 'out'))) throw new Error('the archive already holds `out`, where its page says to draw the figure');
  run(source, 'node', 'render-svg.mjs', 'out');
  // The published figure is the one in the built site, which is what readers get.
  const svgs = figureFiles.filter((name) => ofStory(name) && name.endsWith('.svg'));
  for (const name of svgs) cpSync(join(built, name), join(folder, 'published', basename(name)));
  compare(`${slug}: the figure drawn from the archive (out) and the published one (published) differ`, folder, 'published', join('archive', slug, 'out'));
}

let checked = 0;
for (const slug of slugs) {
  const folder = mkdtempSync(join(tmpdir(), `${slug}-`));
  try {
    checkStory(slug, folder);
    checked += 1;
  } catch (error) {
    fault(`${slug}: ${error.message}`);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}
if (!process.exitCode) console.log(`Drew ${checked} data stories again from their source archives, each byte for byte as published.`);
