import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { cleanEmptyChangesets } from './clean-empty-changesets.mjs';

test('removes only empty Changesets, preserving real releases and other files', () => {
  const directory = mkdtempSync(join(tmpdir(), 'texivora-empty-changesets-'));

  try {
    for (const [file, text] of Object.entries({
      'empty.md': '---\n---\n',
      'described.md': '---\r\n  \r\n---\r\nTooling change\r\n',
      'release.md': '---\n"@texivora/plugin-sdk": patch\n---\nA fix\n',
      'README.md': '---\n---\n',
      'invalid.md': 'Not a Changeset',
      'config.json': '{}',
    })) {
      writeFileSync(join(directory, file), text);
    }

    assert.deepEqual(cleanEmptyChangesets(directory).sort(), [
      'described.md',
      'empty.md',
    ]);
    assert.deepEqual(readdirSync(directory).sort(), [
      'README.md',
      'config.json',
      'invalid.md',
      'release.md',
    ]);
    assert.deepEqual(cleanEmptyChangesets(directory), []);
  } finally {
    rmSync(directory, { recursive: true });
  }
});
