import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  type AssetPlugin,
  definePlugin,
  type FeaturePlugin,
  InvalidPluginError,
  type Plugin,
} from '../src/index.js';

const license = { name: 'ISC', url: 'https://example.com/license' };
const icons = { file: './icons.json', license };
const shapes: Plugin<'assets'> = { type: 'assets', name: 'Shapes', icons };

function define(plugin: unknown) {
  return () => definePlugin(plugin as never);
}

it('keeps assets as plain data', () => {
  const plugin = definePlugin(shapes);

  expect(JSON.parse(JSON.stringify(plugin))).toEqual(shapes);
});

it('takes icons from the plugin or a package it depends on', () => {
  for (const file of [
    './icons.json',
    './sets/icons.json',
    'shapes/icons.json',
    '@scope/shapes/icons.json',
  ]) {
    expect(define({ ...shapes, icons: { ...icons, file } })).not.toThrow();
  }

  for (const file of [
    '../icons.json',
    './../icons.json',
    './sets/../../icons.json',
    'shapes/../icons.json',
    '/icons.json',
    'C:/icons.json',
    'https://example.com/icons.json',
    'data:application/json,{}/icons.json',
    'icons.json',
    './icons.js',
    '',
  ]) {
    expect(define({ ...shapes, icons: { ...icons, file } }), file).toThrow(
      InvalidPluginError,
    );
  }
});

it('refuses anything that is not a plugin of a known type', () => {
  for (const plugin of [
    undefined,
    null,
    'plugin',
    {},
    { name: 'No type' },
    { type: 'widget', name: 'Unknown type' },
    { type: 'toString', name: 'Unknown type' },
    { type: 'feature' },
    { type: 'feature', name: ' ' },
  ]) {
    expect(define(plugin)).toThrow(InvalidPluginError);
  }
});

it('names the field a type does not have or that is wrong', () => {
  const list = { label: 'See notes', output: z.string() };
  const option = { value: 'one', label: 'One' };

  for (const [plugin, property] of [
    [{ ...shapes, actions: {} }, 'actions'],
    [{ type: 'assets', name: 'Empty' }, ''],
    [{ ...shapes, icons: { ...icons, license: undefined } }, 'icons.license'],
    [
      {
        ...shapes,
        icons: { ...icons, license: { ...license, url: 'javascript:0' } },
      },
      'icons.license.url',
    ],
    [
      { ...shapes, icons: { ...icons, license: { ...license, extra: 1 } } },
      'icons.license.extra',
    ],
    [{ type: 'feature', name: 'Notes', icons }, 'icons'],
    [
      {
        type: 'feature',
        name: 'Notes',
        queries: { list: { ...list, label: '' } },
      },
      'queries.list.label',
    ],
    // Each has one name.
    [
      {
        type: 'feature',
        name: 'Notes',
        queries: { list },
        settings: { list: { label: 'List', options: [option] } },
      },
      'settings.list',
    ],
    [
      {
        type: 'feature',
        name: 'Notes',
        queries: { list },
        actions: { list: { label: 'List' } },
      },
      'actions.list',
    ],
    [
      {
        type: 'feature',
        name: 'Notes',
        queries: { list: { ...list, run: 1 } },
      },
      'queries.list.run',
    ],
    [
      {
        type: 'feature',
        name: 'Notes',
        queries: { list: { ...list, output: {} } },
      },
      'queries.list.output',
    ],
  ] as const) {
    expect(define(plugin)).toThrow(
      property ? `Invalid plugin property: ${property}` : 'Invalid plugin',
    );
  }
});

function typeContracts() {
  const output = z.string();

  // @ts-expect-error every plugin has a type
  definePlugin({ name: 'Invalid' });
  // @ts-expect-error unknown type
  definePlugin({ type: 'widget', name: 'Invalid' });
  // @ts-expect-error icons name their license
  definePlugin({ type: 'assets', name: 'Invalid', icons: { file: '' } });
  // @ts-expect-error a feature has no icons
  definePlugin({ type: 'feature', name: 'Invalid', icons });
  definePlugin({
    type: 'assets',
    name: 'Invalid',
    icons,
    // @ts-expect-error assets have no actions
    actions: {},
  });
  definePlugin({
    type: 'feature',
    name: 'Invalid',
    // @ts-expect-error an action is not a query
    queries: { create: { label: 'Write notes' } },
  });

  const notes = definePlugin({
    type: 'feature',
    name: 'Notes',
    queries: { list: { label: 'See notes', output } },
  });
  const type: 'feature' = notes.type;
  // Checking a plugin trims its texts, so a label is any text.
  const label: string = notes.queries.list.label;
  // @ts-expect-error not the one it was given
  const given: 'See notes' = notes.queries.list.label;

  // Each has the type of its kind, with what it was defined with.
  const feature: FeaturePlugin<{
    readonly queries: {
      readonly list: {
        readonly label: string;
        readonly output: z.ZodString;
      };
    };
  }> = notes;
  const assets: AssetPlugin<{ icons: typeof icons }> = definePlugin({
    type: 'assets',
    name: 'Shapes',
    icons,
  });
  // @ts-expect-error it has no actions
  notes.actions;

  return [type, label, given, feature, assets];
}

void typeContracts;

it('lets nobody add to a defined plugin', () => {
  const plugin = definePlugin({
    type: 'feature',
    name: 'Notes',
    queries: { list: { label: 'See notes', output: z.string() } },
  });

  expect(() =>
    Object.assign(plugin.queries, { all: plugin.queries.list }),
  ).toThrow(TypeError);
});
