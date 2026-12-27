import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  type DefinedPlugin,
  definePlugin,
  type EditableField,
  type EditForm,
  InvalidPluginError,
  LockedFieldError,
  loadPlugin,
  type Plugin,
  pluginChangesSchema,
} from '../src/index.js';

const license = { name: 'MIT', url: 'https://example.com/license' } as const;
const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  author: 'Harbor',
  editable: ['license', 'name', 'description'],
  about: { category: 'Icons' },
  icons: { file: './icons.json', license, count: 1200 },
});

it('makes a new plugin of the changes and keeps the rest', () => {
  const edited = shapes.edit({
    name: ' Figures ',
    license: { name: 'ISC', url: 'https://example.com/isc' },
  });

  expect(edited).toEqual({
    ...shapes,
    name: 'Figures',
    icons: {
      ...shapes.icons,
      license: { name: 'ISC', url: 'https://example.com/isc' },
    },
  });
  expect(shapes.name).toBe('Shapes');
  expect(edited.edit({ name: 'Forms' }).name).toBe('Forms');
});

it('changes only what the plugin lets its owner change', () => {
  const locked = definePlugin({ type: 'feature', name: 'Notes' });

  expect(() => shapes.edit({ author: 'Me' } as never)).toThrow(
    new LockedFieldError({ property: 'author' }),
  );
  expect(() => locked.edit({ name: 'Mine' } as never)).toThrow(
    LockedFieldError,
  );
  // The list of what can change is not part of what can.
  expect(() => shapes.edit({ editable: ['author'] } as never)).toThrow(
    InvalidPluginError,
  );
  expect(locked.editForm().fields).toEqual([]);
  expect(() => Object.assign(locked, { editable: ['name'] })).toThrow(
    TypeError,
  );
});

it('changes other fields of a plugin that has no author', () => {
  const plugin = definePlugin({
    type: 'feature',
    name: 'Notes',
    editable: ['name', 'description', 'author'],
  });
  const { schema, values } = plugin.editForm();

  // The blanks of a form that nobody filled in add nothing.
  expect(plugin.edit(schema.parse({ ...values, name: 'Mine' }))).toEqual({
    ...plugin,
    name: 'Mine',
  });

  // Once someone is named, they stay named.
  const authored = plugin.edit({ author: 'Harbor' });

  expect(authored.author).toBe('Harbor');
  expect(() => authored.edit({ author: ' ' })).toThrow(
    'Invalid plugin property: author.plugin',
  );
});

it('tells who made its icons apart from who made the plugin', () => {
  const plugin = definePlugin({
    ...shapes,
    author: { plugin: 'Texivora', icons: 'Harbor' },
    editable: ['author'],
  });
  const { fields, schema, values } = plugin.editForm();
  const edited = plugin.edit({ author: { icons: 'Harbor North' } });

  expect(fields.map(({ name, label }) => [name, label])).toEqual([
    ['author.plugin', 'Plugin by'],
    ['author.icons', 'Icons by'],
  ]);
  expect(plugin.edit(schema.parse(values))).toEqual({ ...plugin });
  expect(edited.author).toEqual({ plugin: 'Texivora', icons: 'Harbor North' });
  expect(edited.describe()).toMatchObject({
    authors: [
      { id: 'plugin', label: 'Plugin by', name: 'Texivora' },
      { id: 'icons', label: 'Icons by', name: 'Harbor North' },
    ],
    description: '1,200 icons by Harbor North.',
  });
  // Filling in a form does not change the plugin.
  Object.assign(values.author, { icons: '' });
  expect(plugin.author).toEqual({ plugin: 'Texivora', icons: 'Harbor' });
  // Nobody loses their credit.
  expect(plugin.edit({ author: 'Me' }).author).toEqual({
    plugin: 'Me',
    icons: 'Harbor',
  });
  expect(() => plugin.edit({ author: { icons: '' } })).toThrow(
    'Invalid plugin property: author.icons',
  );
  expect(schema.safeParse(values).success).toBe(false);
});

it('names the change that is wrong', () => {
  expect(() =>
    shapes.edit({ license: { name: 'ISC', url: 'http://example.com' } }),
  ).toThrow('Invalid plugin property: license.url');
});

it('writes a description until someone does', () => {
  const described = shapes.edit({ description: 'Simple shapes.' });

  expect(shapes.describe().description).toBe('1,200 icons by Harbor.');
  expect(described.describe().description).toBe('Simple shapes.');
  expect(described.edit({ description: ' ' })).toEqual({ ...shapes });
});

it('says what a form for it needs', () => {
  const { fields, schema, values } = shapes.editForm();

  expect(fields.map(({ name }) => name)).toEqual([
    'name',
    'description',
    'license.name',
    'license.url',
  ]);
  expect(fields[1]?.placeholder).toBe('1,200 icons by Harbor.');
  expect(values).toEqual({ name: 'Shapes', description: '', license });
  // What a form starts with can be saved as it is.
  expect(shapes.edit(schema.parse(values))).toEqual({ ...shapes });
  expect(schema.safeParse({ ...values, name: '' }).success).toBe(false);
});

it('stays plain data that can be stored, copied and loaded', () => {
  const stored = JSON.stringify(shapes);

  expect(Object.keys(shapes)).not.toContain('edit');
  expect(structuredClone(shapes)).toEqual(JSON.parse(stored));
  expect(loadPlugin(JSON.parse(stored)).edit({ name: 'Figures' }).name).toBe(
    'Figures',
  );
  expect(definePlugin({ ...shapes, name: 'Figures' }).name).toBe('Figures');
  expect(() => loadPlugin({ ...shapes, id: 'manual' })).toThrow();
  // What is returned is what was checked.
  expect(
    loadPlugin({
      ...shapes,
      name: ' Shapes ',
      icons: {
        ...shapes.icons,
        license: { ...license, url: ` ${license.url} ` },
      },
    }),
  ).toEqual({ ...shapes });
});

function typeContracts() {
  // @ts-expect-error its author is not editable
  shapes.edit({ author: 'Me' });
  // @ts-expect-error a feature has no license
  definePlugin({ type: 'feature', name: 'Invalid', editable: ['license'] });

  const notes = definePlugin({
    type: 'feature',
    name: 'Notes',
    editable: ['name'],
    queries: { list: { permission: 'read', output: z.string() } },
  });
  // @ts-expect-error only its name is editable
  notes.edit({ description: 'Mine' });
  // An edit keeps what the plugin can do.
  const permission: 'read' = notes.edit({ name: 'Mine' }).queries.list
    .permission;
  const name: string = notes.editForm().values.name;
  // Checking a plugin trims its texts, so they are not the ones it was given.
  // @ts-expect-error any text
  const before: 'https://example.com/license' = shapes.icons.license.url;
  // What it has is still known, also after an edit.
  const count: number = shapes.edit({ name: 'Figures' }).icons.count;
  // @ts-expect-error only an edit changes it
  shapes.name = 'Figures';
  // Every input has a value to start with.
  const path: 'name' | 'description' | 'license.name' | 'license.url' =
    shapes.editForm().fields[0]!.name;

  function chosen(field: 'name' | 'description') {
    const plugin = definePlugin({
      type: 'feature',
      name: 'Chosen',
      editable: [field, 'author'],
    });

    // @ts-expect-error it can be the other one
    plugin.editForm().values.description.length;

    return plugin.editForm().values.author['plugin'];
  }

  function either(first: boolean) {
    const plugin = definePlugin({
      type: 'feature',
      name: 'Either',
      editable: first ? (['name'] as const) : (['description'] as const),
    });

    // @ts-expect-error it can be the other list
    return plugin.editForm().values.description.length;
  }

  const fields: EditableField[] = ['name'];
  const listed = definePlugin({
    type: 'feature',
    name: 'Listed',
    editable: fields,
  });
  // @ts-expect-error the list is frozen
  listed.editable.push('description');
  // One component can draw the form of any plugin.
  const form: EditForm = notes.editForm();

  const locked = definePlugin({ type: 'feature', name: 'Locked' });
  // @ts-expect-error nothing about it is editable
  locked.edit({ name: 'Mine' });

  const general: Plugin<'assets'> = shapes;
  const loaded: DefinedPlugin = loadPlugin(general);
  // @ts-expect-error a loaded plugin may not let its license change
  loaded.editForm().values.license.url;

  return [
    permission,
    name,
    chosen,
    either,
    form,
    before,
    count,
    path,
    loaded.edit(pluginChangesSchema.parse({})),
    loaded.type === 'assets' && loaded.icons?.count,
  ];
}

void typeContracts;
