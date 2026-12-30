import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  type Contribution,
  changesSetting,
  contributionsTo,
  definePlugin,
  loadPlugin,
  pluginSchema,
  settingChangeSchema,
} from '../src/index.js';

const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  settings: {
    colorScheme: {
      label: 'Color scheme',
      options: [
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ],
    },
  },
});

const editor = definePlugin({
  type: 'feature',
  name: 'Editor',
  placeholders: {
    elementActions: {
      label: 'What elements can do',
      accepts: z.strictObject({
        label: z.string().trim().min(1),
        does: settingChangeSchema,
      }),
      describe: ({ label }) => ({ label, value: 'Changes a setting.' }),
    },
  },
});

const toggle = definePlugin({
  type: 'feature',
  name: 'Theme toggle',
  uses: { theme, editor },
  contributes: ({ theme, editor }) => [
    editor.elementActions.add({
      key: 'toggleTheme',
      label: ' Toggle theme ',
      does: theme.colorScheme.cycle([
        { value: 'dark', icon: './dark.svg' },
        'light',
      ]),
    }),
  ],
});

/** A plugin like the toggle, but with these fields. */
function define(fields: object) {
  return () =>
    definePlugin({
      type: 'feature',
      name: 'Other',
      uses: { theme, editor },
      ...fields,
    } as never);
}

it('puts what a plugin contributes in the placeholder of another', () => {
  const [action, ...others] = contributionsTo(toggle, editor, 'elementActions');

  expect(others).toEqual([]);
  expect(action).toEqual({
    key: 'toggleTheme',
    value: {
      label: 'Toggle theme',
      does: {
        type: 'cycle',
        setting: { uses: 'theme', name: 'colorScheme' },
        options: [
          { value: 'dark', label: 'Dark', icon: './dark.svg' },
          { value: 'light', label: 'Light' },
        ],
      },
    },
  });
  expect(changesSetting(toggle, action!.value.does, theme, 'colorScheme')).toBe(
    true,
  );
  expect(toggle.describe().sections).toEqual([
    {
      type: 'facts',
      title: 'What elements can do',
      items: [{ label: 'Toggle theme', value: 'Changes a setting.' }],
    },
  ]);
});

it('tells plugins apart with the same names', () => {
  const lookalike = definePlugin({
    type: 'feature',
    name: 'Both',
    settings: theme.settings,
    placeholders: editor.placeholders,
  });
  const [action] = contributionsTo(toggle, editor, 'elementActions');

  expect(contributionsTo(toggle, lookalike, 'elementActions')).toEqual([]);
  expect(
    changesSetting(toggle, action!.value.does, lookalike, 'colorScheme'),
  ).toBe(false);
});

it('knows a used plugin after it is edited', () => {
  const [action] = contributionsTo(toggle, editor, 'elementActions');
  const { does } = action!.value;
  const canvas = editor.withEdits({ name: true }).edit({ name: 'Canvas' });
  const colors = theme.withEdits({ name: true }).edit({ name: 'Colors' });

  expect(contributionsTo(toggle, canvas, 'elementActions')).toEqual([action]);
  expect(changesSetting(toggle, does, colors, 'colorScheme')).toBe(true);
  expect(define({ uses: { editor, canvas } })).toThrow(
    'Invalid plugin property: uses',
  );
});

it('does not confirm a change that the setting cannot make', () => {
  const [action] = contributionsTo(toggle, editor, 'elementActions');
  const { does } = action!.value;

  expect(
    changesSetting(
      toggle,
      { ...does, options: [{ value: 'sepia', label: 'Sepia' }] },
      theme,
      'colorScheme',
    ),
  ).toBe(false);
  expect(
    changesSetting(
      toggle,
      { ...does, setting: { uses: 'editor', name: 'elementActions' } },
      editor,
      'elementActions' as never,
    ),
  ).toBe(false);
});

it('checks contributions without throwing too', () => {
  const plugin = { type: 'feature', name: 'Other', contributes: 7 };

  expect(pluginSchema.safeParse(plugin).error?.issues[0]?.path).toEqual([
    'contributes',
  ]);
});

it('keeps what it contributes when it is edited', () => {
  const renamed = toggle.withEdits({ name: true }).edit({ name: 'Switch' });

  expect(renamed.contributes).toEqual(toggle.contributes);
  expect(contributionsTo(renamed, editor, 'elementActions')).toHaveLength(1);
});

it('refuses what the used plugins do not have or accept', () => {
  const to = { uses: 'editor', name: 'elementActions' };
  const value = toggle.contributes[0]!.value;
  const valid = { to, key: 'one', value };

  expect(define({ contributes: [valid] })).not.toThrow();

  for (const [fields, property] of [
    // A copy is not the plugin itself, so its schemas may be gone.
    [{ uses: { editor: JSON.parse(JSON.stringify(editor)) } }, 'uses.editor'],
    [{ uses: { editor: undefined } }, 'uses.editor'],
    [{ uses: { one: editor, two: editor } }, 'uses'],
    [
      { contributes: [{ ...valid, to: { ...to, uses: 'other' } }] },
      'contributes.0.to',
    ],
    [
      { contributes: [{ ...valid, to: { ...to, name: 'toString' } }] },
      'contributes.0.to',
    ],
    [
      {
        contributes: [{ ...valid, to: { uses: 'theme', name: 'colorScheme' } }],
      },
      'contributes.0.to',
    ],
    [{ contributes: [valid, valid] }, 'contributes.1.key'],
    [{ contributes: [{ ...valid, key: '1' }] }, 'contributes.0.key'],
    [
      { contributes: [{ ...valid, value: { label: 'No action' } }] },
      'contributes.0.value.does',
    ],
    [
      { contributes: [{ ...valid, value: { ...(value as object), run: '' } }] },
      'contributes.0.value',
    ],
    [
      {
        contributes: (used: {
          theme: { colorScheme: { cycle(values: string[]): unknown } };
        }) => [used.theme.colorScheme.cycle(['sepia'])],
      },
      'contributes.theme.colorScheme.options.0.value',
    ],
    [
      {
        contributes: (used: {
          theme: { colorScheme: { cycle(values: string[]): unknown } };
        }) => [used.theme.colorScheme.cycle([])],
      },
      'contributes.theme.colorScheme.options',
    ],
    [
      {
        contributes: (used: {
          theme: { colorScheme: { cycle(values: unknown): unknown } };
        }) => [
          used.theme.colorScheme.cycle([{ value: 'dark', label: 'Night' }]),
        ],
      },
      'contributes.theme.colorScheme.options.0',
    ],
    [{ contributes: [{ ...valid, value: 'text' }] }, 'contributes.0.value'],
    [{ settings: { '1': theme.settings.colorScheme } }, 'settings.1'],
    [
      { settings: { sizes: { label: 'Sizes', options: [] } } },
      'settings.sizes.options',
    ],
  ] as const) {
    expect(define(fields), property).toThrow(
      `Invalid plugin property: ${property}`,
    );
  }
});

it('refuses a placeholder that needs time to check', () => {
  const slow = definePlugin({
    type: 'feature',
    name: 'Slow',
    placeholders: {
      spot: {
        label: 'Spot',
        accepts: {
          '~standard': {
            version: 1,
            vendor: 'test',
            validate: async () => Promise.reject(new Error('Too late')),
          },
        },
      },
    },
  });

  expect(
    define({
      uses: { slow },
      contributes: [
        { to: { uses: 'slow', name: 'spot' }, key: 'one', value: {} },
      ],
    }),
  ).toThrow('Invalid plugin property: uses.slow.placeholders.spot.accepts');
});

it('refuses to load a plugin from data that builds on others', () => {
  expect(() => loadPlugin(JSON.parse(JSON.stringify(toggle)))).toThrow(
    'Invalid plugin property: uses.theme',
  );
});

function typeContracts() {
  const { data } = pluginSchema.safeParse(toggle);

  if (data?.type === 'feature') {
    data.contributes satisfies readonly Contribution[] | undefined;
  }

  definePlugin({
    type: 'feature',
    name: 'Other',
    uses: { theme, editor },
    contributes: ({ theme, editor }) => [
      editor.elementActions.add({
        key: 'one',
        label: 'One',
        // @ts-expect-error the setting has no such value
        does: theme.colorScheme.cycle(['sepia']),
      }),
      // @ts-expect-error the placeholder needs to know what it does
      editor.elementActions.add({ key: 'two', label: 'Two' }),
      // @ts-expect-error nothing goes in a setting
      theme.colorScheme.add({ key: 'three' }),
    ],
  });
  definePlugin({
    type: 'feature',
    name: 'Other',
    // @ts-expect-error `add` takes an object
    placeholders: { text: { label: 'Text', accepts: z.string() } },
  });
  const loaded = loadPlugin(editor);

  if (loaded.type === 'feature') {
    contributionsTo(toggle, loaded, 'elementActions');
  }

  // @ts-expect-error a setting takes no contributions
  contributionsTo(toggle, theme, 'colorScheme');
  definePlugin({
    type: 'feature',
    name: 'Other',
    // @ts-expect-error only a defined plugin can be used
    uses: { plain: { type: 'feature', name: 'Plain' } },
  });
  definePlugin({
    type: 'assets',
    name: 'Shapes',
    // @ts-expect-error only a feature builds on others
    uses: { theme },
  });
}

void typeContracts;

it('leaves a schema that is contributed as it is', () => {
  const forms = definePlugin({
    type: 'feature',
    name: 'Forms',
    placeholders: {
      fields: {
        label: 'Fields',
        accepts: z.strictObject({
          title: z.string(),
          values: z.custom<z.ZodObject>(
            (value) => value instanceof z.ZodObject,
          ),
        }),
      },
    },
  });
  const about = definePlugin({
    type: 'feature',
    name: 'About',
    uses: { forms },
    contributes: ({ forms }) => [
      forms.fields.add({
        key: 'about',
        title: 'About',
        values: z.strictObject({ name: z.string() }),
      }),
    ],
  });
  const value = contributionsTo(about, forms, 'fields')[0]!.value;

  expect(value.values.optional().parse(undefined)).toBeUndefined();
  expect(Object.isFrozen(value)).toBe(true);
});
