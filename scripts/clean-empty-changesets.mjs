import { readdirSync, readFileSync, unlinkSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Empty Changesets describe tooling changes but must not block retrying unpublished versions. */
export function cleanEmptyChangesets(directory = '.changeset') {
  const removed = [];

  for (const file of readdirSync(directory)) {
    if (!file.endsWith('.md') || file === 'README.md') {
      continue;
    }

    const path = resolve(directory, file);
    const contents = readFileSync(path, 'utf8');
    const lines = contents.split(/\r?\n/);
    const closing = lines.indexOf('---', 1);

    if (
      lines[0] === '---' &&
      closing > 0 &&
      lines.slice(1, closing).every((line) => line.trim() === '')
    ) {
      unlinkSync(path);
      removed.push(file);
    }
  }

  return removed;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  console.log('Removed empty release changesets:', cleanEmptyChangesets());
}
