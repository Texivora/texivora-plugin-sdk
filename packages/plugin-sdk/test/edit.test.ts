import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  definePlugin,
  type EditForm,
  InvalidPluginError,
  type LoadedPlugin,
  LockedFieldError,
  loadPlugin,
  type Plugin,
} from '../src/index.js';

const license = { name: 'MIT', url: 'https://example.com/license' } as const;
const plain = definePlugin({
  type: 'assets',
  name: 'Shapes',
  author: 'Harbor',
  about: { category: 'Icons' },
  icons: { file: './icons.json', license, count: 1200 },
});
const shapes = plain.withEdits({
  name: true,
  about: { description: true, sections: true },
  icons: { license: true, count: true },
});

it('makes a new plugin of the changes and keeps the rest', () => {
  const sections = [{ type: 'text', text: 'Now with stars.' }] as const;
  const edited = shapes.edit({
    name: ' Figures ',
    about: { sections },
    icons: { count: 40 },
  });

  expect(edited).toEqual({
    ...shapes,
    name: 'Figures',
    about: { category: 'Icons', sections },
    icons: { ...shapes.icons, count: 40 },
  });
  expect(edited.describe().description).toBe('40 icons by Harbor.');
  expect(shapes.name).toBe('Shapes');
  expect(edited.edit({ name: 'Forms' }).name).toBe('Forms');
  expect(shapes.edit({})).toEqual({ ...shapes });
});

it('changes only what is true, at any depth', () => {
  for (const [changes, property] of [
    [{ author: 'Me' }, 'author'],
    [{ about: { category: 'Mine' } }, 'about.category'],
    [{ about: { sections: [], icon: './mine.svg' } }, 'about.icon'],
    [{ icons: { file: './mine.json' } }, 'icons.file'],
    [{ about: '' }, 'about'],
    [{ type: 'feature' }, 'type'],
    // What can change is not part of what can.
    [{ edits: { author: true } }, 'edits'],
    [{ toString: 'mine' }, 'toString'],
  ] as const) {
    expect(() => shapes.edit(changes as never), property).toThrow(
      new LockedFieldError({ property }),
    );
  }

  const turnedOff = plain.withEdits({ name: true, author: { plugin: false } });

  expect(() => turnedOff.edit({ author: 'Me' } as never)).toThrow(
    new LockedFieldError({ property: 'author.plugin' }),
  );
  expect(() => Object.assign(shapes.edits, { author: true })).toThrow(
    TypeError,
  );
});

it('changes nothing without edits', () => {
  expect(() => loadPlugin(plain).edit({ name: 'Mine' })).toThrow(
    new LockedFieldError({ property: 'name' }),
  );
  expect(loadPlugin(plain).editForm().fields).toEqual([]);
  // Other edits take the place of the ones it had.
  expect(() =>
    shapes.withEdits({ author: true }).edit({ name: 'Mine' } as never),
  ).toThrow(LockedFieldError);
});

it('lets a whole part change, or only some of it', () => {
  const whole = plain.withEdits({ author: true, icons: true });
  const credited = definePlugin({
    ...plain,
    author: { plugin: 'Texivora', icons: 'Harbor' },
  }).withEdits({ author: { plugin: true } });

  expect(whole.edit({ author: 'Me', icons: { brands: true } })).toMatchObject({
    author: 'Me',
    icons: { ...plain.icons, brands: true },
  });
  expect(whole.edit({ author: { icons: 'Harbor North' } }).author).toEqual({
    plugin: 'Harbor',
    icons: 'Harbor North',
  });
  // A name on its own is the plugin's, so the other names stay.
  expect(credited.edit({ author: { plugin: 'Me' } }).author).toEqual({
    plugin: 'Me',
    icons: 'Harbor',
  });
  expect(() => credited.edit({ author: { icons: 'Me' } } as never)).toThrow(
    new LockedFieldError({ property: 'author.icons' }),
  );
});

it('names the change that is wrong', () => {
  for (const [changes, property] of [
    [{ name: '' }, 'name'],
    [{ name: 'a'.repeat(101) }, 'name'],
    [{ icons: { count: -1 } }, 'icons.count'],
    [
      { icons: { license: { name: 'ISC', url: 'http://example.com' } } },
      'icons.license.url',
    ],
  ] as const) {
    expect(() => shapes.edit(changes), property).toThrow(
      `Invalid plugin property: ${property}`,
    );
  }

  expect(() => shapes.edit('Mine' as never)).toThrow(InvalidPluginError);
  expect(() => plain.withEdits({ licence: true } as never)).toThrow(
    'Invalid plugin property: edits.licence',
  );
  expect(() => plain.withEdits({ name: 'yes' } as never)).toThrow(
    'Invalid plugin property: edits.name',
  );
});

/** The license and the author can only change when the maker has the plugin. */
function definePack(isOwn: boolean) {
  return plain.withEdits({
    name: true,
    author: isOwn,
    about: { description: true, sections: isOwn },
    icons: isOwn && { license: true, count: true },
  });
}

it('lets a condition decide what can change', () => {
  const own = definePack(true);
  const other = definePack(false);

  function names({ fields }: EditForm) {
    return fields.map(({ name }) => name);
  }

  expect(own.edit({ author: 'Me', icons: { count: 4 } })).toMatchObject({
    author: 'Me',
    icons: { count: 4 },
  });
  expect(other.edit({ name: 'Mine' }).name).toBe('Mine');
  expect(() => other.edit({ author: 'Me' })).toThrow(
    new LockedFieldError({ property: 'author' }),
  );
  expect(() => other.edit({ icons: { count: 4 } })).toThrow(
    new LockedFieldError({ property: 'icons' }),
  );
  expect(names(own.editForm())).toEqual([
    'name',
    'about.description',
    'author.plugin',
    'icons.license.name',
    'icons.license.url',
  ]);
  expect(names(other.editForm())).toEqual(['name', 'about.description']);
  // What the condition gave is stored, not the condition.
  expect(JSON.parse(JSON.stringify(other)).edits).toEqual({
    name: true,
    author: false,
    about: { description: true, sections: false },
    icons: false,
  });
});

it('keeps whoever is named, once someone is', () => {
  const plugin = definePlugin({ type: 'feature', name: 'Notes' }).withEdits({
    name: true,
    about: { description: true },
    author: true,
  });
  const { schema, values } = plugin.editForm();

  // The blanks of a form that nobody filled in add nothing.
  expect(plugin.edit(schema.parse({ ...values, name: 'Mine' }))).toEqual({
    ...plugin,
    name: 'Mine',
  });

  const authored = plugin.edit({ author: 'Harbor' });

  expect(authored.author).toBe('Harbor');
  expect(() => authored.edit({ author: ' ' })).toThrow(
    'Invalid plugin property: author.plugin',
  );
});

it('writes a description until someone does', () => {
  const described = shapes.edit({ about: { description: 'Simple shapes.' } });

  expect(shapes.describe().description).toBe('1,200 icons by Harbor.');
  expect(described.describe().description).toBe('Simple shapes.');
  expect(described.edit({ about: { description: ' ' } })).toEqual({
    ...shapes,
  });
});

it('says what a form for its texts needs', () => {
  const { fields, schema, values } = shapes.editForm();

  // Its sections and how many icons it has are not texts to type.
  expect(fields).toEqual([
    { name: 'name', label: 'Name', type: 'text', required: true },
    {
      name: 'about.description',
      label: 'Description',
      type: 'text',
      required: false,
      placeholder: '1,200 icons by Harbor.',
    },
    {
      name: 'icons.license.name',
      label: 'License',
      type: 'text',
      required: true,
    },
    {
      name: 'icons.license.url',
      label: 'License website',
      type: 'url',
      required: true,
    },
  ]);
  expect(values).toEqual({
    name: 'Shapes',
    about: { description: '' },
    icons: { license },
  });
  // What a form starts with can be saved as it is.
  expect(shapes.edit(schema.parse(values))).toEqual({ ...shapes });
  expect(schema.safeParse({ ...values, name: '' }).success).toBe(false);
  // It takes nothing that it does not ask for.
  expect(
    schema.safeParse({ ...values, icons: { license, count: 9 } }).success,
  ).toBe(false);
});

it('asks for the names of the parts that can change', () => {
  const credited = definePlugin({
    ...plain,
    author: { plugin: 'Texivora', icons: 'Harbor' },
  });
  const names = (plugin: { editForm(): EditForm }) =>
    plugin.editForm().fields.map(({ name, label }) => [name, label]);

  expect(names(credited.withEdits({ author: true }))).toEqual([
    ['author.plugin', 'Plugin by'],
    ['author.icons', 'Icons by'],
  ]);
  expect(names(credited.withEdits({ author: { icons: true } }))).toEqual([
    ['author.icons', 'Icons by'],
  ]);
  // Nobody is named for them yet.
  expect(names(plain.withEdits({ author: { icons: true } }))).toEqual([
    ['author.icons', 'Icons by'],
  ]);
});

it('stays plain data that can be stored, copied and loaded', () => {
  const stored = JSON.stringify(shapes);
  const loaded = loadPlugin(JSON.parse(stored));

  expect(Object.keys(shapes)).not.toContain('edit');
  expect(structuredClone(shapes)).toEqual(JSON.parse(stored));
  // What can change is stored with it.
  expect(loaded.edit({ name: 'Figures' }).name).toBe('Figures');
  expect(() => loaded.edit({ author: 'Me' })).toThrow(LockedFieldError);
  expect(definePlugin({ ...shapes }).edit({ name: 'Figures' }).name).toBe(
    'Figures',
  );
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

it('refuses edits of something that no plugin has', () => {
  for (const [about, property] of [
    [{ slogan: true }, 'edits.about'],
    [{ description: { enabled: true } }, 'edits.about'],
  ] as const) {
    expect(() =>
      loadPlugin({ type: 'feature', name: 'Notes', edits: { about } }),
    ).toThrow(`Invalid plugin property: ${property}`);
  }
});

function typeContracts() {
  const { edits } = loadPlugin({});

  if (typeof edits?.about === 'object') {
    // @ts-expect-error edits are frozen at any depth
    edits.about.description = false;
  }

  // @ts-expect-error nothing about it can change without edits
  plain.edit({ name: 'Mine' });
  // @ts-expect-error its author cannot change
  shapes.edit({ author: 'Me' });
  // @ts-expect-error only some parts of its about can
  shapes.edit({ about: { category: 'Mine' } });
  // @ts-expect-error it is turned off
  plain.withEdits({ name: true, author: false }).edit({ author: 'Me' });
  // @ts-expect-error a plugin has no such part
  plain.withEdits({ icons: { licence: true } });

  const notes = definePlugin({
    type: 'feature',
    name: 'Notes',
    queries: { list: { permission: 'read', output: z.string() } },
  });
  // @ts-expect-error a feature has no icons
  notes.withEdits({ icons: true });

  const editable = notes.withEdits({ name: true, author: { plugin: true } });
  // @ts-expect-error only the name of the plugin's author can change
  editable.edit({ author: { icons: 'Me' } });
  // An edit keeps what the plugin can do.
  const permission: 'read' = editable.edit({ name: 'Mine' }).queries.list
    .permission;
  const name: string = editable.editForm().values.name;
  // Checking a plugin trims its texts, so they are not the ones it was given.
  // @ts-expect-error any text
  const before: 'https://example.com/license' = shapes.icons.license.url;
  // What it has is still known, also after an edit.
  const count: number = shapes.edit({ name: 'Figures' }).icons.count;
  // @ts-expect-error only an edit changes it
  shapes.name = 'Figures';
  // Every input has a text to start with, and nothing else has an input.
  const path:
    | 'name'
    | 'about.description'
    | 'icons.license.name'
    | 'icons.license.url' = shapes.editForm().fields[0]!.name;
  const description: string = shapes.editForm().values.about.description;
  // @ts-expect-error a number has no input
  shapes.editForm().values.icons.count;
  const pack = definePack(Math.random() > 0.5);
  pack.edit({ author: { plugin: 'Me' }, icons: { count: 4 } });
  // @ts-expect-error no condition lets its file change
  pack.edit({ icons: { file: './other.json' } });
  const texts = pack.editForm().values;
  const always: string = texts.name + texts.about.description;
  // @ts-expect-error the form only asks for it under a condition
  const sometimes: string = texts.icons.license.name;
  const either = plain.withEdits({
    icons: Math.random() > 0.5 ? { license: true } : { count: true },
  });
  // @ts-expect-error only one of the two asks for the license
  const inOne: string = either.editForm().values.icons.license.name;
  // One component can draw the form of any plugin.
  const forms: EditForm[] = [editable.editForm(), shapes.editForm()];
  const general: Plugin<'assets'> = shapes;
  const loaded: LoadedPlugin = loadPlugin(general);

  return [
    permission,
    name,
    before,
    count,
    path,
    description,
    always,
    sometimes,
    inOne,
    forms,
    loaded.edit({ author: { plugin: 'Me' }, icons: { count: 3 } }),
    loaded.type === 'assets' && loaded.icons?.count,
    loaded.type === 'assets' && loaded.withEdits({ icons: true }),
  ];
}

void typeContracts;
