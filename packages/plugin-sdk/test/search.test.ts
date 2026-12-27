import { expect, it } from 'vite-plus/test';
import { definePlugin, matchesSearch } from '../src/index.js';

const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  author: { plugin: 'Me', icons: 'Harbor' },
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/license' },
  },
}).describe();

it('finds a plugin when every word is somewhere in what it shows', () => {
  for (const search of ['', ' shape ', 'mit HARBOR', 'icons shapes']) {
    expect(matchesSearch(shapes, search), search).toBe(true);
  }

  expect(matchesSearch(shapes, 'shapes apache')).toBe(false);
  expect(matchesSearch(shapes, 'mdi')).toBe(false);
  expect(matchesSearch(shapes, 'mdi', ['mdi'])).toBe(true);
});
