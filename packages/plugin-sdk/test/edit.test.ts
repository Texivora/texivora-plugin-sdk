import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  type DefinedPlugin,
  definePlugin,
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
  author: { name: 'Harbor' },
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

  expect(() => shapes.edit({ author: { name: 'Me' } } as never)).toThrow(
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
  expect(loadPlugin({ ...shapes, name: ' Shapes ' })).toEqual({ ...shapes });
});

function typeContracts() {
  // @ts-expect-error its author is not editable
  shapes.edit({ author: { name: 'Me' } });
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
  // An edit can have changed the license.
  const url: string = shapes.edit({}).icons.license.url;
  // @ts-expect-error so it is no longer the one it was defined with
  const before: 'https://example.com/license' = url;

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
    before,
    loaded.edit(pluginChangesSchema.parse({})),
    loaded.type === 'assets' && loaded.icons?.count,
  ];
}

void typeContracts;
