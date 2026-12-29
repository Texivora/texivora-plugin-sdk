import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  action,
  definePlugin,
  describePlugin,
  InvalidPluginError,
  query,
} from '../src/index.js';

const icons = {
  file: './icons.json',
  license: { name: 'ISC', url: 'https://example.com/license' },
};
const gallery = {
  type: 'gallery',
  title: 'Some of its icons',
  items: [{ icon: 'house' }, { icon: 'x', label: 'Close' }],
} as const;

it('describes assets with what they say and what follows from them', () => {
  const plugin = definePlugin({
    type: 'assets',
    name: 'Logos',
    about: {
      description: 'Logos of companies.',
      icon: './icon.svg',
      sources: {
        website: { label: 'Website', url: 'https://example.com' },
        code: {
          label: 'GitHub',
          url: 'https://example.com/logos',
          icon: './github.svg',
        },
      },
      sections: [{ type: 'text', text: 'Hello' }, gallery],
    },
    icons: { ...icons, brands: true },
  });
  const described = {
    ...gallery,
    items: [
      { icon: 'house', label: 'house' },
      { icon: 'x', label: 'Close' },
    ],
  };
  const description = describePlugin(plugin, {
    licenseUrl: '/plugins/logos.license.txt',
    iconUrl: '/plugins/logos.icon.svg',
    // The website has no icon to serve.
    sourceIconUrls: { code: '/github.svg', website: '/website.svg' },
  });

  expect(description).toEqual({
    type: 'assets',
    name: 'Logos',
    description: 'Logos of companies.',
    authors: [],
    category: 'Icons',
    iconUrl: '/plugins/logos.icon.svg',
    sources: [
      { id: 'website', label: 'Website', url: 'https://example.com' },
      {
        id: 'code',
        label: 'GitHub',
        url: 'https://example.com/logos',
        iconUrl: '/github.svg',
      },
    ],
    preview: described,
    sections: [
      { type: 'text', text: 'Hello' },
      described,
      { type: 'text', text: expect.stringContaining('trademarks') },
      {
        type: 'facts',
        items: [
          {
            label: 'License',
            value: 'ISC',
            url: '/plugins/logos.license.txt',
          },
        ],
      },
    ],
  });
  expect(JSON.parse(JSON.stringify(description))).toEqual(description);
});

it('describes a plugin that says nothing about itself', () => {
  expect(
    describePlugin(definePlugin({ type: 'assets', name: 'Shapes', icons }), {
      // It has no icon to serve.
      iconUrl: '/plugins/shapes.icon.svg',
    }),
  ).toEqual({
    type: 'assets',
    name: 'Shapes',
    description: '',
    authors: [],
    category: 'Icons',
    sources: [],
    sections: [
      {
        type: 'facts',
        items: [{ label: 'License', value: 'ISC', url: icons.license.url }],
      },
    ],
  });
});

it('says what a feature may do, and never how', () => {
  const notes = definePlugin({
    type: 'feature',
    name: 'Notes',
    about: { description: 'Keeps notes.', category: 'Writing' },
    offers: {
      list: query({ label: 'See notes', output: z.array(z.string()) }),
      create: action({ label: 'Write notes' }),
    },
    actions: { tidy: action({ label: 'Tidy up notes' }) },
  });

  expect(describePlugin(notes)).toEqual({
    type: 'feature',
    name: 'Notes',
    description: 'Keeps notes.',
    authors: [],
    category: 'Writing',
    sources: [],
    sections: [
      {
        type: 'facts',
        title: 'What it can do',
        items: [
          { label: 'Can read', value: 'See notes' },
          { label: 'Can change', value: 'Write notes, Tidy up notes' },
        ],
      },
    ],
  });
});

it('refuses an about that is not only content', () => {
  const description = 'Shapes.';
  const source = { label: 'Code', url: 'https://example.com' };

  for (const [about, property] of [
    [{ description: ' ' }, 'about.description'],
    [{ description, html: '<b>' }, 'about.html'],
    [{ description, icon: '<svg/>' }, 'about.icon'],
    [{ description, icon: '../icon.svg' }, 'about.icon'],
    [{ description, icon: 'https://example.com/icon.svg' }, 'about.icon'],
    [{ description, icon: './icon.html' }, 'about.icon'],
    [
      { description, sources: { code: { ...source, url: 'javascript:0' } } },
      'about.sources.code.url',
    ],
    [
      { description, sources: { code: { ...source, icon: '<svg/>' } } },
      'about.sources.code.icon',
    ],
    [{ description, sources: { '1': source } }, 'about.sources.1'],
    [
      { description, sections: [{ type: 'html', text: '' }] },
      'about.sections.0.type',
    ],
    [
      { description, sections: [{ type: 'text', text: 'a', style: '' }] },
      'about.sections.0.style',
    ],
    [
      { description, sections: [{ type: 'gallery', items: [] }] },
      'about.sections.0.items',
    ],
    [
      {
        description,
        sections: [
          {
            type: 'gallery',
            items: [{ icon: 'x' }, { icon: 'x', label: 'X' }],
          },
        ],
      },
      'about.sections.0.items',
    ],
    [
      {
        description,
        sections: [
          {
            type: 'facts',
            items: [{ label: 'a', value: 'b', url: 'javascript:0' }],
          },
        ],
      },
      'about.sections.0.items.0.url',
    ],
  ] as const) {
    expect(() =>
      definePlugin({ type: 'assets', name: 'Shapes', icons, about } as never),
    ).toThrow(`Invalid plugin property: ${property}`);
  }

  // It has no icons to show.
  expect(() =>
    definePlugin({
      type: 'feature',
      name: 'Notes',
      about: { description, sections: [gallery] },
    }),
  ).toThrow(InvalidPluginError);
});
