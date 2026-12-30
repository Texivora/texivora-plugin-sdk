import { definePlugin, type Plugin, view } from '@texivora/plugin-sdk';
import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { nextRelease, releaseSchema } from '../src/index.js';

const note = z.strictObject({ id: z.string(), text: z.string().max(100) });

const list = { label: 'See notes', output: z.array(note) };
const create = {
  label: 'Add a note',
  input: z.strictObject({ text: z.string().max(100) }),
  output: note,
};
const menu = { label: 'Menu', accepts: z.strictObject({ view: view() }) };
const order = {
  label: 'Order',
  options: [
    { value: 'newest', label: 'Newest first' },
    { value: 'oldest', label: 'Oldest first' },
  ],
};
const parts = {
  queries: { list },
  actions: { create },
  components: { card: { props: { title: z.string() }, parts: ['root'] } },
  placeholders: { menu },
  settings: { order },
};

function notes(changes: object = {}): Plugin {
  return definePlugin({
    type: 'feature',
    name: 'Notes',
    ...parts,
    ...changes,
  } as never);
}

// Kept as JSON, as a release file has it.
const last = releaseSchema.parse(
  JSON.parse(JSON.stringify(nextRelease(notes({ version: '1.2.3' })).release)),
);

function versionWith(changed: object) {
  const { release, changes } = nextRelease(notes(changed), last);

  return [release.version, ...changes.map(({ path }) => path)];
}

it('starts at the version of the plugin, or at 1.0.0', () => {
  expect(last.version).toBe('1.2.3');
  expect(nextRelease(notes()).release.version).toBe('1.0.0');
});

it('stays the same when nothing changed', () => {
  expect(nextRelease(notes(), last).release).toBe(last);
});

it('is a patch when others see no difference in what they can use', () => {
  expect(
    nextRelease(notes({ about: { description: 'Short texts.' } }), last).release
      .version,
  ).toBe('1.2.4');
  expect(
    versionWith({ queries: { list: { ...list, label: 'Read notes' } } }),
  ).toEqual(['1.2.4', 'queries.list.label']);
  // Only in another order.
  expect(
    versionWith({
      queries: {
        list: {
          ...list,
          output: z.array(
            z.strictObject({ text: note.shape.text, id: note.shape.id }),
          ),
        },
      },
      settings: { order: { ...order, options: order.options.toReversed() } },
    }),
  ).toEqual(['1.2.4', 'queries.list.output', 'settings.order.options']);
  expect(
    nextRelease(
      notes({
        actions: { create, tidy: { label: 'Tidy up', internal: true } },
      }),
      last,
    ).release,
  ).toBe(last);
});

it('is a minor one when everything that others use still works', () => {
  for (const [changed, path] of [
    [
      { actions: { create, remove: { label: 'Remove a note' } } },
      'actions.remove',
    ],
    [
      {
        actions: {
          create: {
            ...create,
            input: z.strictObject({
              text: z.string().max(200),
              color: z.string().optional(),
            }),
          },
        },
      },
      'actions.create.input',
    ],
    [
      {
        queries: {
          list: {
            ...list,
            output: z.array(note.extend({ createdAt: z.string() })),
          },
        },
      },
      'queries.list.output',
    ],
    [
      {
        components: {
          card: {
            props: { title: z.string(), icon: z.string().optional() },
            parts: ['root'],
          },
        },
      },
      'components.card.props.icon',
    ],
    [
      {
        components: {
          card: { props: { title: z.string() }, parts: ['root', 'icon'] },
        },
      },
      'components.card.parts.icon',
    ],
  ] as const) {
    expect(versionWith(changed)).toEqual(['1.3.0', path]);
  }
});

it('is a major one when something that others use stops working', () => {
  for (const [changed, path] of [
    [{ placeholders: {} }, 'placeholders.menu'],
    [{ actions: { create: { ...create, internal: true } } }, 'actions.create'],
    [
      { queries: { list: { ...list, output: z.array(note).optional() } } },
      'queries.list.output',
    ],
    [
      {
        actions: {
          create: {
            ...create,
            input: z.strictObject({ text: z.string().max(50) }),
          },
        },
      },
      'actions.create.input',
    ],
    [
      { queries: { list: { ...list, output: z.array(z.string()) } } },
      'queries.list.output',
    ],
    [
      {
        queries: {
          list: { ...list, input: z.strictObject({ search: z.string() }) },
        },
      },
      'queries.list.input',
    ],
    [
      {
        components: {
          card: {
            props: { title: z.string(), icon: z.string() },
            parts: ['root'],
          },
        },
      },
      'components.card.props.icon',
    ],
    [
      { components: { card: { props: { title: z.string() } } } },
      'components.card.parts.root',
    ],
    [
      {
        placeholders: {
          menu: {
            label: 'Menu',
            accepts: z.strictObject({ view: view(), label: z.string() }),
          },
        },
      },
      'placeholders.menu.accepts',
    ],
    [
      {
        settings: { order: { ...order, options: order.options.slice(0, 1) } },
      },
      'settings.order.options.oldest',
    ],
  ] as const) {
    expect(versionWith(changed)).toEqual(['2.0.0', path]);
  }
});

it('keeps what a plugin puts in others', () => {
  const host = definePlugin({
    type: 'feature',
    name: 'Host',
    placeholders: { menu },
  });
  const filling = (...keys: string[]) =>
    definePlugin({
      type: 'feature',
      name: 'Filling',
      uses: { host },
      components: { item: {} },
      contributes: ({ host }, own) =>
        keys.map((key) => host.menu.add({ key, view: own.item() })),
    });
  const { release } = nextRelease(filling('one'));

  expect(nextRelease(filling('one', 'two'), release).release.version).toBe(
    '1.1.0',
  );
  expect(nextRelease(filling('two'), release)).toMatchObject({
    release: { version: '2.0.0' },
    changes: [
      { what: 'removed', path: 'contributes.Host.menu.one' },
      { what: 'added', path: 'contributes.Host.menu.two' },
    ],
  });
});

it('tells two used plugins with one name apart', () => {
  const host = {
    type: 'feature',
    name: 'Host',
    placeholders: {
      menu: { label: 'Menu', accepts: z.strictObject({ label: z.string() }) },
    },
  } as const;
  const one = definePlugin(host);
  const before = definePlugin({
    type: 'feature',
    name: 'Filling',
    uses: { one },
    contributes: ({ one }) => [one.menu.add({ key: 'item', label: 'Item' })],
  });
  const after = definePlugin({
    type: 'feature',
    name: 'Filling',
    uses: { one, two: definePlugin(host) },
    contributes: ({ one, two }) => [
      one.menu.add({ key: 'item', label: 'Item' }),
      two.menu.add({ key: 'item', label: 'Item' }),
    ],
  });

  // What was there keeps its name.
  expect(nextRelease(after, nextRelease(before).release)).toMatchObject({
    release: { version: '1.1.0' },
    changes: [
      { what: 'added', path: 'contributes.Host.menu.item (two)' },
      { what: 'added', path: 'uses.Host (two)' },
    ],
  });
});

it('compares patterns where they are, and names that mean something else', () => {
  const save = (input: z.ZodType) => ({
    actions: { save: { label: 'Save', input } },
  });
  const slug = z.string().regex(/^[a-z]+$/);
  const { release } = nextRelease(
    notes(save(z.strictObject({ title: slug, link: z.string() }))),
  );

  for (const input of [
    z.strictObject({ title: z.string(), link: slug }),
    z.strictObject({ link: z.string() }),
  ]) {
    expect(nextRelease(notes(save(input)), release).release.version).toBe(
      '2.0.0',
    );
  }
});

it('knows that an output with a default always gives something', () => {
  const { release } = nextRelease(
    notes({ queries: { sort: { label: 'Sort', output: z.string() } } }),
  );
  const withDefault = z.string().default('newest');

  expect(
    nextRelease(
      notes({ queries: { sort: { label: 'Sort', output: withDefault } } }),
      release,
    ).release.version,
  ).not.toBe('2.0.0');
});

it('lets the author go further, and never back', () => {
  const removed = { queries: {} };

  expect(nextRelease(notes(), last, { atLeast: 'patch' }).release.version).toBe(
    '1.2.4',
  );
  expect(
    nextRelease(notes(removed), last, { atLeast: 'patch' }).release.version,
  ).toBe('2.0.0');
  expect(nextRelease(notes({ version: '3.0.0' }), last).release.version).toBe(
    '3.0.0',
  );
  expect(
    nextRelease(notes({ ...removed, version: '1.2.3' }), last).release.version,
  ).toBe('2.0.0');
});

it('says where it cannot tell what changed', () => {
  const upload = { label: 'Upload', input: z.instanceof(Blob) };

  expect(nextRelease(notes({ actions: { upload } })).unknown).toEqual([
    'actions.upload.input',
  ]);
});
