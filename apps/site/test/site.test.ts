import { afterEach, describe, expect, it, vi } from 'vitest';
import { allPaths, pageHtml, pageTitle, route } from '../src/pages';
import { docs, documentPage } from '../src/documents';
import { legacyPath } from '../src/routing';
import { escape } from '../src/drawing';
import { codeBlock } from '../src/gallery';
import { stories } from '../src/stories';

// The first heading of a Markdown source, as the page renders it.
const firstHeading = (markdown: string) => escape(markdown.match(/^#{1,2} (.+)$/m)![1]!);
afterEach(() => vi.unstubAllEnvs());

describe('static website routes and shared documentation', () => {
  it('has distinct paths for every example and public page', () => {
    const paths = allPaths();
    expect(new Set(paths).size).toBe(paths.length);
    for (const path of paths) {
      expect(path).toMatch(/^\/.*\/$|^\/$/);
      expect(route(path)).not.toBe('404');
    }
    expect(paths).toContain('/docs/');
    expect(paths).toContain('/contributing/');
  });
  it.each(docs)('$title renders its shared Markdown without JavaScript', (page) => {
    const html = documentPage(page.url);
    expect(html).toContain('<h1');
    expect(html).toContain(`>${firstHeading(page.body)}</h`);
    expect(html).not.toMatch(/href="\.\.?\//);
  });
  it('includes real license texts and third-party credits', () => {
    const html = documentPage('/license/');
    expect(html).toContain('Permission is hereby granted');
    expect(html).toContain('SIL OPEN FONT LICENSE');
    expect(html).toContain('Sun Microsystems');
    expect(html).toContain('Mike Bostock');
  });

  // Each data story's source is credited on the License & credits page, as well as on its own page.
  it.each(stories)('credits the data of the $slug story on the License & credits page', ({ licenceCredit }) => {
    expect(documentPage('/license/')).toContain(licenceCredit);
  });
  // The World Bank and GeoNames data are CC BY 4.0, which asks for a link to the licence.
  it('links the licence of the New Year story’s CC BY 4.0 data on the License & credits page', () => {
    expect(documentPage('/license/')).toContain('href="https://creativecommons.org/licenses/by/4.0/"');
  });
  // The New Year story draws on three sources, and each is credited there.
  it.each(['SP.POP.TOTL', 'GeoNames', 'IANA Time Zone Database'])('credits %s, a New Year story source, on the License & credits page', (credit) => {
    expect(documentPage('/license/')).toContain(credit);
  });
  it('renders whole-card links to static playground pages', () => {
    const html = pageHtml('/playground/');
    expect(html).toContain('href="/playground/charts/bars-grouped/"');
    expect(html).not.toContain('href="#example');
    const example = pageHtml('/playground/charts/bars-grouped/');
    expect(example).toContain('Example JavaScript code');
    expect(example).toContain('Live preview');
  });
  it('has requested navigation and footer pages', () => {
    const html = pageHtml('/');
    for (const text of [
      'Docs',
      'Playground',
      'Examples',
      'GitHub',
      'About',
      'Contributing',
      'Changelog',
      'License &amp; credits',
    ]) {
      expect(html).toContain(text === 'License &amp; credits' ? 'License & credits' : text);
    }
    expect(html).not.toContain('>Dashboards</a>');
    expect(html).toContain('Borrowdale<span class="brand-js">JS');
  });
  it('installs the published packages from npm on the home page', () => {
    const html = pageHtml('/');
    expect(html).toContain('<code>npm install @borrowdale/charts @borrowdale/text</code>');
    expect(html).not.toContain('not published');
    expect(html).toContain('Until 1.0, a minor release can include breaking changes.');
    expect(html).toContain('<div class="code-bar"><span>JavaScript</span>');
  });
  it('labels every code block as JavaScript', () => {
    expect(codeBlock('render(42)')).toContain('<div class="code-bar"><span>JavaScript</span>');
  });
  it('preserves old links and handles missing pages honestly', () => {
    expect(legacyPath('#gallery?category=text')).toBe('/playground/?category=text');
    expect(legacyPath('#example/charts/bars-grouped')).toBe('/playground/charts/bars-grouped/');
    expect(legacyPath('#main')).toBeUndefined();
    expect(route('/missing/')).toBe('404');
    expect(pageTitle('/missing/')).toBe('Page not found');
  });
});

it('emits static-host-safe paths for every playground name', () => {
  for (const path of allPaths()) {
    expect(path).not.toMatch(/%|\s/);
    expect(pageTitle(path)).not.toBe('Page not found');
  }
  expect(allPaths()).toContain('/playground/components/note-disclosure/');
  expect(allPaths()).toContain('/playground/shapes/star-dots-b/');
});
it('ignores a malformed old example link instead of failing to start', () => {
  expect(legacyPath('#example/charts/%')).toBeUndefined();
});
it('routes and links under a project base path', () => {
  vi.stubEnv('BASE_URL', '/borrowdale/');
  expect(route('/borrowdale/docs/')).toBe('docs');
  expect(route('/borrowdale/playground/charts/bars-grouped/')).toBe('example');
  expect(pageHtml('/borrowdale/')).toContain('href="/borrowdale/docs/"');
});

it('keeps documentation example links local under project-path hosting', () => {
  vi.stubEnv('BASE_URL', '/borrowdale/');
  for (const page of ['/docs/cartesian/', '/docs/rendering/']) {
    const html = pageHtml(`/borrowdale${page}`);
    expect(html).toContain('href="/borrowdale/playground/charts/image-markers/"');
    expect(html).not.toContain('blob/main/playground/');
  }
  expect(pageHtml('/borrowdale/docs/cartesian/')).toContain('href="/borrowdale/playground/charts/data-labels/"');
});
