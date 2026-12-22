// Draws this story's figure as a standalone SVG file. Run it in this folder, after `npm ci`.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { story } from './story.mjs';
import { renderStory } from './render.mjs';

const [output, ...extra] = process.argv.slice(2);
if (!output || extra.length) throw new Error('Usage: node render-svg.mjs OUTPUT_DIRECTORY');
const readSpec = async (name) => JSON.parse(await readFile(new URL(`./specs/${name}.json`, import.meta.url), 'utf8'));
const primary = await readSpec(story.file);
const companion = story.companion ? await readSpec(`${story.file}-${story.companion}`) : undefined;
const { svg } = renderStory(story, primary, companion);
const directory = resolve(output);
await mkdir(directory, { recursive: true });
const file = join(directory, `${story.file}.svg`);
await writeFile(file, svg);
console.log(file);
