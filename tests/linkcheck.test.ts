import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

import {
  DEFAULT_EXTENSIONS,
  checkInputs,
  extractLinkTargets,
  scanMarkdown,
  shouldSkipTarget,
} from '../src/linkcheck.ts';

test('extracts inline link and image targets', () => {
  const targets = extractLinkTargets('See [guide](docs/guide.md) and ![logo](img/logo.png).');
  assert.deepEqual(targets, ['docs/guide.md', 'img/logo.png']);
});

test('ignores targets inside fenced code blocks', () => {
  const hits = scanMarkdown('```md\n[missing](nope.md)\n```\n[ok](yes.md)\n');
  assert.equal(hits.length, 1);
  assert.equal(hits[0]?.target, 'yes.md');
});

test('skips external and anchor targets', () => {
  assert.equal(shouldSkipTarget('https://docs.invalid', []), true);
  assert.equal(shouldSkipTarget('#top', []), true);
  assert.equal(shouldSkipTarget('/guide.md', []), true);
  assert.equal(shouldSkipTarget('guide.md', []), false);
});

test('honours ignore prefixes', () => {
  assert.equal(shouldSkipTarget('draft/notes.md', ['draft/']), true);
  assert.equal(shouldSkipTarget('mailto:docs', ['mailto']), true);
});

test('reports missing local targets', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mdlinks-'));
  try {
    await mkdir(join(dir, 'docs'));
    await writeFile(join(dir, 'docs', 'index.md'), '[ok](guide.md)\n[bad](missing.md)\n');
    await writeFile(join(dir, 'docs', 'guide.md'), '# Guide\n');
    const summary = await checkInputs([join(dir, 'docs')], {
      ignorePrefixes: [],
      extensions: DEFAULT_EXTENSIONS,
    });
    assert.equal(summary.filesScanned, 2);
    assert.equal(summary.linksChecked, 2);
    assert.equal(summary.issues.length, 1);
    assert.equal(summary.issues[0]?.target, 'missing.md');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('accepts fragments on existing files', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mdlinks-'));
  try {
    await writeFile(join(dir, 'a.md'), '[b](b.md#part)\n');
    await writeFile(join(dir, 'b.md'), '# Part\n');
    const summary = await checkInputs([join(dir, 'a.md')], {
      ignorePrefixes: [],
      extensions: DEFAULT_EXTENSIONS,
    });
    assert.equal(summary.issues.length, 0);
    assert.equal(summary.linksChecked, 1);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
