import { expect, expectTypeOf, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  createDefinePlugin,
  definePlugin,
  InvalidPluginError,
  settingChangeSchema,
} from '../src/index.js';

const defineOurs = createDefinePlugin({ author: 'Texivora' });
const shapesIcons = {
  file: './icons.json',
  license: { name: 'ISC', url: 'https://example.com/license' },
};
const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  placeholders: {
    sidebar: {
      label: 'Sidebar',
      accepts: z.strictObject({ change: settingChangeSchema }),
    },
  },
  settings: {
    theme: {
      label: 'Theme',
      options: [
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ],
    },
  },
});

it('uses a default until a plugin has the field itself', () => {
  const ours = defineOurs({ type: 'feature', name: 'Notes' });
  const theirs = defineOurs({
    type: 'feature',
    name: 'Icons',
    author: { icons: 'Harbor' },
  });
  const nobodys = defineOurs({
    type: 'feature',
    name: 'Draft',
    author: undefined,
  });

  expect(ours.author).toBe('Texivora');
  expect(theirs.author).toEqual({ icons: 'Harbor' });
  expect(nobodys.author).toBeUndefined();
});

it('keeps what a plugin adds in its type', () => {
  const notes = defineOurs({
    type: 'feature',
    name: 'Notes',
    queries: { list: { label: 'See notes', output: z.string() } },
  });

  expectTypeOf(notes.queries).toHaveProperty('list');
  expectTypeOf(notes).toEqualTypeOf(
    definePlugin({
      type: 'feature',
      name: 'Notes',
      queries: { list: { label: 'See notes', output: z.string() } },
    }),
  );
});

it('takes any field, also the type and what others depend on', () => {
  const defineForTheme = createDefinePlugin({
    type: 'feature',
    uses: { theme },
  });
  const toggle = defineForTheme({
    name: 'Theme toggle',
    contributes: ({ theme }) => [
      theme.sidebar.add({
        key: 'toggle',
        change: theme.theme.cycle(['light', 'dark']),
      }),
    ],
  });
  const defineLabel = createDefinePlugin({
    type: 'ui',
    props: { text: z.string() },
    render: ({ html, props }) =>
      html.span({ part: 'root', children: props.text }),
  });
  const label = defineLabel({ name: 'Label' });
  const strong = defineLabel({
    name: 'Strong label',
    render: ({ html, props }) =>
      html.strong({ part: 'text', children: props.text }),
  });

  expect(toggle.contributes).toHaveLength(1);
  expect(label.parts).toEqual(['root']);
  expect(strong.parts).toEqual(['text']);
  expectTypeOf(label.props).toHaveProperty('text');
  expectTypeOf(label.parts).toEqualTypeOf<readonly 'root'[]>();
  expectTypeOf(strong.parts).toEqualTypeOf<readonly 'text'[]>();
});

it('checks the defaults with the plugin that gets them', () => {
  const defineWrong = createDefinePlugin({ author: ' ' });

  expect(() => defineWrong({ type: 'feature', name: 'Notes' })).toThrow(
    'Invalid plugin property: author',
  );
  expect(() =>
    createDefinePlugin({ queries: {} })({
      type: 'assets',
      name: 'Shapes',
      icons: shapesIcons,
    }),
  ).toThrow(InvalidPluginError);
});

it('can draw a plugin that takes nothing', () => {
  const line = definePlugin({
    type: 'ui',
    name: 'Line',
    render: ({ html }) => html.hr({}),
  });
  const defineWithLine = createDefinePlugin({ type: 'ui', uses: { line } });
  const footer = defineWithLine({
    name: 'Footer',
    render: ({ line }) => line(),
  });

  expect(footer.render).toHaveLength(1);
});

function typeContracts() {
  // @ts-expect-error no plugin has this field
  createDefinePlugin({ autor: 'Texivora' });
  // @ts-expect-error an author is a name
  createDefinePlugin({ author: 1 });
  // @ts-expect-error a feature has no icons
  createDefinePlugin({ type: 'feature', icons: {} });
  // @ts-expect-error what has no default is still needed
  defineOurs({ type: 'feature' });
  // @ts-expect-error a plugin has a type
  defineOurs({ name: 'Notes' });
  // @ts-expect-error a feature has no icons
  defineOurs({ type: 'feature', name: 'Notes', icons: {} });
  const maybeNamed: { name?: string } = {};
  // @ts-expect-error the default can be missing too
  createDefinePlugin(maybeNamed)({ type: 'feature' });
  // @ts-expect-error a plugin of type ui uses only those
  createDefinePlugin({ type: 'ui' })({ name: 'Label', uses: { theme } });
  // One of another type than the default
  createDefinePlugin({ type: 'ui' })({ type: 'feature', name: 'Notes' });

  const defineFeature = defineOurs.extend({ type: 'feature' });

  // @ts-expect-error a feature has no icons
  defineFeature({ name: 'Notes', icons: {} });
  // @ts-expect-error what has no default is still needed
  defineFeature({});
  // @ts-expect-error the default can be missing in both
  defineFeature.extend(maybeNamed)({});
  // @ts-expect-error a feature, which it is made from, has no icons
  defineFeature.extend({ icons: {} });
  // @ts-expect-error it has no defaults to start from
  definePlugin.extend({ type: 'feature' });

  const either = defineOurs(
    {} as
      | { type: 'ui'; name: string; children: true }
      | { type: 'assets'; name: string; icons: typeof shapesIcons },
  );

  expectTypeOf(either.type).toEqualTypeOf<'ui' | 'assets'>();

  // @ts-expect-error its type is the default, so it has no icons
  createDefinePlugin({ type: 'feature' })({ name: 'Notes', icons: {} });
}

void typeContracts;

it('makes one definePlugin from another', () => {
  const defineUi = defineOurs.extend({
    type: 'ui',
    props: { text: z.string() },
    children: true,
  });
  const defineRow = defineUi.extend({
    author: 'Rows',
    render: ({ html, props, children }) =>
      html.div({ part: 'root', children: [props.text, children] }),
  });
  const label = defineUi({
    name: 'Label',
    render: ({ html, props }) =>
      html.span({ part: 'text', children: props.text }),
  });
  const row = defineRow({ name: 'Row' });
  const list = defineRow({ name: 'List', author: 'Lists' });

  expect([label.type, label.author]).toEqual(['ui', 'Texivora']);
  // Each step wins over the ones before it, and a plugin over all of them.
  expect([row.author, row.parts]).toEqual(['Rows', ['root']]);
  expect(list.author).toBe('Lists');
  expectTypeOf(row.props).toHaveProperty('text');
  expectTypeOf(row.parts).toEqualTypeOf<readonly 'root'[]>();
});
