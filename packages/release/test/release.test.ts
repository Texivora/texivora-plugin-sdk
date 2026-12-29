import {
  action,
  component,
  definePlugin,
  type Plugin,
  placeholder,
  query,
  setting,
  view,
} from '@texivora/plugin-sdk';
import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { nextRelease, releaseSchema } from '../src/index.js';

const note = z.strictObject({ id: z.string(), text: z.string().max(100) });

const offers = {
  notes: query({ label: 'See notes', output: z.array(note) }),
  create: action({
    label: 'Add a note',
    input: z.strictObject({ text: z.string().max(100) }),
    output: note,
  }),
  card: component({ props: { title: z.string() } }),
  menu: placeholder({
    label: 'Menu',
    accepts: z.strictObject({ view: view() }),
  }),
  order: setting({
    label: 'Order',
    options: [
      { value: 'newest', label: 'Newest first' },
      { value: 'oldest', label: 'Oldest first' },
    ],
  }),
};

function notes(changes: object = {}): Plugin {
  return definePlugin({
    type: 'feature',
    name: 'Notes',
    offers,
    ...changes,
  } as never);
}

// Kept as JSON, as a release file has it.
const last = releaseSchema.parse(
  JSON.parse(JSON.stringify(nextRelease(notes({ version: '1.2.3' })).release)),
);

function versionWith(changed: object) {
  const { release, changes } = nextRelease(
    notes({ offers: { ...offers, ...changed } }),
    last,
  );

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
    versionWith({ notes: { ...offers.notes, label: 'Read notes' } }),
  ).toEqual(['1.2.4', 'offers.notes.label']);
});

it('is a minor one when everything that others use still works', () => {
  for (const [changed, path] of [
    [{ remove: action({ label: 'Remove a note' }) }, 'offers.remove'],
    [
      {
        create: {
          ...offers.create,
          input: z.strictObject({
            text: z.string().max(200),
            color: z.string().optional(),
          }),
        },
      },
      'offers.create.input',
    ],
    [
      {
        notes: {
          ...offers.notes,
          output: z.array(note.extend({ createdAt: z.string() })),
        },
      },
      'offers.notes.output',
    ],
    [
      {
        card: component({
          props: { title: z.string(), icon: z.string().optional() },
        }),
      },
      'offers.card.props.icon',
    ],
  ] as const) {
    expect(versionWith(changed)).toEqual(['1.3.0', path]);
  }
});

it('is a major one when something that others use stops working', () => {
  const { menu, ...withoutMenu } = offers;
  expect(
    nextRelease(notes({ offers: withoutMenu }), last).release.version,
  ).toBe('2.0.0');

  for (const [changed, path] of [
    [
      { notes: { ...offers.notes, output: z.array(note).optional() } },
      'offers.notes.output',
    ],
    [
      {
        create: {
          ...offers.create,
          input: z.strictObject({ text: z.string().max(50) }),
        },
      },
      'offers.create.input',
    ],
    [
      { notes: { ...offers.notes, output: z.array(z.string()) } },
      'offers.notes.output',
    ],
    [
      {
        notes: {
          ...offers.notes,
          input: z.strictObject({ search: z.string() }),
        },
      },
      'offers.notes.input',
    ],
    [
      { card: component({ props: { title: z.string(), icon: z.string() } }) },
      'offers.card.props.icon',
    ],
    [
      {
        menu: placeholder({
          label: 'Menu',
          accepts: z.strictObject({ view: view(), label: z.string() }),
        }),
      },
      'offers.menu.accepts',
    ],
    [
      {
        order: setting({
          label: 'Order',
          options: [{ value: 'newest', label: 'Newest first' }],
        }),
      },
      'offers.order.options.oldest',
    ],
  ] as const) {
    expect(versionWith(changed)).toEqual(['2.0.0', path]);
  }
});

it('keeps what a plugin puts in others', () => {
  const host = definePlugin({
    type: 'feature',
    name: 'Host',
    offers: { menu: offers.menu },
  });
  const filling = (...keys: string[]) =>
    definePlugin({
      type: 'feature',
      name: 'Filling',
      uses: { host },
      components: { item: component() },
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
  const one = definePlugin({ type: 'feature', name: 'Host', offers });
  const two = definePlugin({ type: 'feature', name: 'Host', offers });
  const filling = (uses: object) =>
    definePlugin({ type: 'feature', name: 'Filling', uses } as never) as Plugin;
  const { release } = nextRelease(filling({ one }));

  expect(nextRelease(filling({ one, two }), release).release.version).toBe(
    '1.1.0',
  );
});

it('compares patterns where they are, and names that mean something else', () => {
  const save = (input: z.ZodType) => ({
    save: action({ label: 'Save', input }),
  });
  const slug = z.string().regex(/^[a-z]+$/);
  const { release } = nextRelease(
    notes({
      offers: save(z.strictObject({ title: slug, link: z.string() })),
    }),
  );

  for (const input of [
    z.strictObject({ title: z.string(), link: slug }),
    z.strictObject({ link: z.string() }),
  ]) {
    expect(
      nextRelease(notes({ offers: save(input) }), release).release.version,
    ).toBe('2.0.0');
  }
});

it('lets the author go further, and never back', () => {
  const removed = { offers: {} };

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
  const upload = action({ label: 'Upload', input: z.instanceof(Blob) });

  expect(nextRelease(notes({ offers: { upload } })).unknown).toEqual([
    'offers.upload.input',
  ]);
});
