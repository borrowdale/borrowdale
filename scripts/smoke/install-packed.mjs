// Installs the packed packages as somebody who uses them would: each of them alone, and all together in three
// small projects that draw with them in Node.js, in TypeScript and in a page built with Vite.
// Usage: node scripts/smoke/install-packed.mjs FOLDER [--chrome]   (both release workflows run it)
//
// FOLDER holds the packed files, somewhere below it, as `npm pack` or the release's pack step leaves them.
// The page opens in the Chromium of the browser tests, or with --chrome in the installed Google Chrome.
// The workspaces' own tests load the packages' source and find every other package linked. So they can't
// find an export that leads to no file, a module missing from `files`, a type that isn't packed, or a package
// used without being declared.
//
// TypeScript, Vite, happy-dom and the browser's driver come from this repository's node_modules, which also
// links the workspaces. So the projects lie outside the repository: a broken package must not pass by way
// of a workspace.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, globSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { chromium } from 'playwright-core';
import { build, preview } from 'vite';
import { publishedWorkspaces, readJson, report } from '../release-support.mjs';

const [folder, option] = process.argv.slice(2);
if (!folder) throw new Error('Usage: node scripts/smoke/install-packed.mjs FOLDER [--chrome]');
const packedFiles = globSync('**/*.tgz', { cwd: folder }).sort().map((file) => resolve(folder, file));
const require = createRequire(import.meta.url);
const typescript = dirname(require.resolve('typescript/package.json'));
const work = realpathSync(mkdtempSync(join(tmpdir(), 'installed-')));

// Of a command that fails, the lines that name a file or an error say most. TypeScript writes them to
// standard output.
function run(cwd, command, ...args) {
  try {
    return execFileSync(command, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000 });
  } catch (error) {
    const lines = `${error.stdout ?? ''}${error.stderr ?? ''}`.split('\n').filter((line) => /^(file:\S+:\d+$|\w*Error\b|npm error (?!A complete log)|error TS|\S+: error TS)/.test(line));
    // npm writes the slash in a package's name as %2f.
    throw new Error(lines.slice(0, 12).join('\n').replaceAll(work, '').replaceAll('%2f', '/') || error.message);
  }
}

/**
 * Fails when a folder above the projects has a node_modules. Node.js, TypeScript and Vite look for a package
 * in the node_modules beside the file that imports it, then beside each folder above, and nowhere else. So
 * without one up there, the projects use what is installed in them, and neither a workspace nor something
 * left in a temporary or a home folder.
 */
function refusePackagesAbove(folder) {
  const found = join(folder, 'node_modules');
  if (existsSync(found)) throw new Error(`the projects would also find the packages in ${found}. Move it away, or set TMPDIR to a folder with none above it.`);
  if (folder !== dirname(folder)) refusePackagesAbove(dirname(folder));
}

const label = ({ name, version }) => `${name}@${version}`;

/** Reports each script that npm would run on the machine of everybody who installs the package. */
function refuseInstallScripts(pkg) {
  for (const when of ['preinstall', 'install', 'postinstall']) {
    const script = pkg.scripts?.[when];
    if (script) report(`${label(pkg)} has the ${when} script "${script}", which npm runs for everybody who installs it`);
  }
}

/**
 * The published packages, each with its `source`: its packed file, or its version when an earlier run that
 * stopped halfway has put it on npm. The release's publish plan names the packages that have to be packed.
 * Without a plan, as on a pull request, all of them do.
 */
function releases() {
  const published = publishedWorkspaces().map(({ pkg }) => pkg);
  const packed = new Map();
  for (const file of packedFiles) {
    const pkg = JSON.parse(run(work, 'tar', '-xzOf', file, 'package/package.json'));
    refuseInstallScripts(pkg);
    packed.set(label(pkg), `file:${file}`);
  }
  const [plan] = globSync('**/publish-plan.json', { cwd: folder });
  const planned = plan ? readJson(join(folder, plan)).plan.flat().filter(({ kind }) => kind === 'publish') : published;
  const missing = planned.map(label).filter((release) => !packed.has(release));
  if (missing.length) throw new Error(`${folder} has no packed file for ${missing.join(', ')}; it holds ${[...packed.keys()].join(', ') || 'none'}`);
  return published.map((pkg) => ({ ...pkg, source: packed.get(label(pkg)) ?? pkg.version }));
}

const isPacked = ({ source }) => source.startsWith('file:');

/**
 * Makes a project that depends on the `wanted` packages, and a file in it that imports every path they
 * export. npm takes what they depend on from the same sources. The paths come from the workspaces' manifests,
 * so one that got lost in packing is asked for and not found.
 */
function makeProject(folder, wanted, all) {
  const project = join(work, folder);
  mkdirSync(project, { recursive: true });
  const sources = (packages) => Object.fromEntries(packages.map(({ name, source }) => [name, source]));
  const manifest = { private: true, type: 'module', dependencies: sources(wanted), overrides: sources(all.filter((each) => !wanted.includes(each))) };
  writeFileSync(join(project, 'package.json'), JSON.stringify(manifest));
  // The packages depend on each other only. So when all of them are packed, npm installs them offline, and a
  // dependency that somebody has added on any other package shows here first, unless it is optional.
  const offline = all.every(isPacked);
  const options = ['--ignore-scripts', '--no-audit', '--no-fund', '--no-update-notifier', '--cache', join(work, 'cache')];
  // A folder above could be the root of somebody's workspaces, which npm would install into.
  options.push('--workspaces=false');
  // npm lifts what a dependency brings with it to the top, where the one wanted package could use it without
  // declaring it.
  if (wanted.length === 1) options.push('--install-strategy=nested');
  if (offline) options.push('--offline');
  try {
    run(project, 'npm', 'install', ...options);
  } catch (error) {
    const hint = offline
      ? 'npm runs offline here, because the packages depend only on each other. Does one now depend on another package, or on another version of one of them?'
      : 'npm can take minutes to serve a version that was just published. Wait, then run this again.';
    throw new Error(`${error.message}\n${hint}`);
  }
  const paths = wanted.flatMap(({ name, exports }) => Object.keys(exports).map((path) => `${name}${path.slice(1)}`));
  const imports = paths.map((path, i) => `import * as path${i} from '${path}';\n`).join('');
  writeFileSync(join(project, 'paths.ts'), `${imports}export const paths: Record<string, object> = { ${paths.map((path, i) => `'${path}': path${i}`).join(', ')} };\n`);
  return { project, paths };
}

/** A project that holds all the packages, and the program that draws with them. */
function makeProgram(folder, all) {
  const { project } = makeProject(folder, all, all);
  for (const file of ['use.ts', 'node.mjs', 'page.ts']) copyFileSync(join(import.meta.dirname, file), join(project, file));
  // Without an icon of its own, a page makes Chrome ask the server for favicon.ico, which isn't there.
  writeFileSync(join(project, 'index.html'), '<!doctype html><title>Installed</title><link rel="icon" href="data:,"><body><script type="module" src="/page.ts"></script></body>');
  return project;
}

const typeOptions = ['--ignoreConfig', '--strict', '--exactOptionalPropertyTypes', '--target', 'es2022', '--lib', 'es2022,dom'];
const compile = (project, ...options) => run(project, process.execPath, join(typescript, 'bin/tsc'), ...typeOptions, ...options);

/**
 * Most users install one package. In its project it finds only what it declares, whereas among all the
 * packages one that uses another without declaring it still works.
 */
function alone(release, all) {
  const { project, paths } = makeProject(release.name, [release], all);
  compile(project, '--module', 'nodenext', '--noEmit', 'paths.ts');
  run(project, process.execPath, 'paths.ts');
  return { 'paths imported': paths.length };
}

const happyDom = pathToFileURL(require.resolve('happy-dom')).href;
const inNode = (project, program) => JSON.parse(run(project, process.execPath, 'node.mjs', happyDom, program));

function inTypeScript(project, module, moduleResolution) {
  compile(project, '--rewriteRelativeImportExtensions', '--outDir', moduleResolution, '--module', module, '--moduleResolution', moduleResolution, 'use.ts');
  return inNode(project, `./${moduleResolution}/use.js`);
}

/** Opens the browser without a window, and names the command that installs it when it isn't there. */
async function launch() {
  const [channel, name, install] = option === '--chrome' ? ['chrome', 'Google Chrome', 'Install Google Chrome.'] : ['chromium', 'Chromium', 'Install it with: npx playwright-core install chromium'];
  try {
    const browser = await chromium.launch({ channel });
    console.log(`The page opens in ${name} ${browser.version()}.`);
    return browser;
  } catch (error) {
    // The first line says what failed. What the browser itself wrote before it ended says why.
    const lines = error.message.split('\n').filter((line, i) => i === 0 || line.includes('[err]'));
    throw new Error(`${lines.slice(0, 3).join('\n')}\n${install}`);
  }
}

async function inThePage(project) {
  // Without the empty one given here, Vite would take a PostCSS configuration from a folder above.
  const site = { root: project, logLevel: 'silent', css: { postcss: {} } };
  await build(site);
  const server = await preview({ ...site, preview: { host: '127.0.0.1' } });
  let browser;
  // An open server keeps the script running, so it is closed even when no browser starts.
  try {
    browser = await launch();
    const [address] = server.resolvedUrls.local;
    const page = await browser.newPage();
    const problems = [];
    page.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${message.text()} (${message.location().url})`);
    });
    // The build holds all that the page needs, so the page must not ask another server for anything.
    page.on('request', (request) => {
      const url = request.url();
      if (!/^(data:|blob:)/.test(url) && !url.startsWith(address)) problems.push(`the page asked another server for ${url}`);
    });
    // A page that fails would otherwise show only as one that never finishes.
    const failed = new Promise((_, reject) => page.on('pageerror', reject));
    const finished = page.goto(address).then(() => page.waitForFunction(() => 'drawn' in window, null, { timeout: 30_000 }));
    await Promise.race([finished, failed]).catch((error) => problems.unshift(error.message));
    if (problems.length) throw new Error(problems.join('; '));
    return await page.evaluate(() => window.drawn);
  } finally {
    await browser?.close();
    await server.close();
  }
}

/** Uses the packages in one way, and reports what failed or came out empty. */
async function check(way, use) {
  try {
    const drawn = await use();
    for (const [what, count] of Object.entries(drawn)) if (!count) report(`${way}: no ${what}`);
    console.log(`${way}: ${Object.entries(drawn).map(([what, count]) => `${count} ${what}`).join(', ')}`);
  } catch (error) {
    // Vite writes every error in full, in colour. The first lines name the fault.
    const lines = stripVTControlCharacters(error.message).split('\n').filter(Boolean);
    report(`${way}: ${lines.slice(0, 4).join('\n').replaceAll(work, '')}`);
  }
}

try {
  refusePackagesAbove(work);
  const all = releases();
  const from = (packages) => packages.map(label).join(', ') || 'none';
  console.log(`From the packed files: ${from(all.filter(isPacked))}. From npm: ${from(all.filter((each) => !isPacked(each)))}.`);
  // One for each way, as three users would have them, although they start out the same.
  const [node, typed, page] = ['node', 'typescript', 'vite'].map((name) => makeProgram(name, all));
  await check('Node.js', () => inNode(node, './use.ts'));
  await check('TypeScript, nodenext', () => inTypeScript(typed, 'nodenext', 'nodenext'));
  await check('TypeScript, bundler', () => inTypeScript(typed, 'esnext', 'bundler'));
  await check('Vite', () => inThePage(page));
  for (const release of all.filter(isPacked)) await check(`${release.name} alone`, () => alone(release, all));
} catch (error) {
  report(`The packed packages can't be installed: ${error.message}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
