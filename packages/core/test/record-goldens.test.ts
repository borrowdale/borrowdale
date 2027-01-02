import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Case = { name: string };
type Recorder = () => Promise<{ dir: string; render: (entry: Case) => unknown; additional?: Case[] }>;

const scripts = new URL('../../../scripts/', import.meta.url);
// A JavaScript file without types, so it is imported by its address.
const { recorders } = (await import(new URL('golden-recorders.mjs', scripts).href)) as { recorders: Record<string, Recorder> };
const packages = ['core', 'fills', 'text', 'charts', 'geo'];

/**
 * What a package's recorder draws of its first and its last case, and the names of all its cases, each
 * beside what is recorded.
 */
async function recorded(name: string) {
  const { dir, render, additional = [] } = await recorders[name]!();
  const read = (file: string) => JSON.parse(readFileSync(new URL(`${dir}/${file}`, scripts), 'utf8'));
  const cases: Case[] = [...read('corpus.json'), ...additional];
  const goldens: Record<string, unknown> = read('goldens.json');
  const ends = [cases[0]!, cases.at(-1)!];
  return {
    // As they would be written: JSON leaves out what is undefined.
    drawn: JSON.parse(JSON.stringify(ends.map(render))),
    golden: ends.map((entry) => goldens[entry.name]),
    names: cases.map((entry) => entry.name),
    goldenNames: Object.keys(goldens),
  };
}

/** Runs the script for a package it does not know, which it refuses before it records anything. */
const refusal = () => spawnSync(process.execPath, [fileURLToPath(new URL('record-goldens.mjs', scripts)), 'txt'], { encoding: 'utf8' });

describe('recording the goldens', () => {
  it('has a recorder for each of the five packages', () => {
    expect(Object.keys(recorders)).toEqual(packages);
  });

  // The ends of the list show that a recorder still calls the package as it is now: figures of several
  // panels come last. The golden tests draw every case.
  it.each(packages)('draws the first and the last case of %s as they are recorded, and has all its cases', async (name) => {
    const { drawn, golden, names, goldenNames } = await recorded(name);

    expect(drawn).toEqual(golden);
    expect(names).toEqual(goldenNames);
  }, 60_000);

  it('names the packages it can record when it is asked for another', () => {
    const { status, stderr } = refusal();

    expect(status).toBe(1);
    expect(stderr).toContain('Unknown package: txt. Choose from: core, fills, text, charts, geo');
  }, 60_000);
});
