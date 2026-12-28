import { expect, it } from 'vite-plus/test';
import { definePlugin, loadPlugin } from '../src/index.js';

const toggleTheme = {
  label: 'Toggle theme',
  description: 'Switches between light and dark.',
  setting: 'colorScheme',
  options: [
    { value: 'light', label: 'Light', icon: './light.svg' },
    { value: 'dark', label: 'Dark' },
  ],
} as const;

it('declares what elements can do as data that is stored and described', () => {
  const plugin = definePlugin({
    type: 'feature',
    name: 'Theme toggle',
    elementActions: { toggleTheme },
  });
  const loaded = loadPlugin(JSON.parse(JSON.stringify(plugin)));

  expect(plugin.elementActions.toggleTheme.options[1].value).toBe('dark');
  expect(loaded).toEqual(plugin);
  expect(loaded.describe().sections).toEqual([
    {
      type: 'facts',
      title: 'What elements can do',
      items: [
        { label: 'Toggle theme', value: 'Switches between light and dark.' },
      ],
    },
  ]);
});

it('refuses an action that is not only a declaration', () => {
  const [light] = toggleTheme.options;

  for (const [elementActions, property] of [
    [{ '1': toggleTheme }, 'elementActions.1'],
    [
      { toggleTheme: { ...toggleTheme, setting: 'document.cookie' } },
      'elementActions.toggleTheme.setting',
    ],
    [
      { toggleTheme: { ...toggleTheme, run: 'alert(1)' } },
      'elementActions.toggleTheme.run',
    ],
    [
      { toggleTheme: { ...toggleTheme, options: [] } },
      'elementActions.toggleTheme.options',
    ],
    [
      { toggleTheme: { ...toggleTheme, options: [light, light] } },
      'elementActions.toggleTheme.options',
    ],
    [
      {
        toggleTheme: {
          ...toggleTheme,
          options: [light, { value: '"><script>', label: 'Dark' }],
        },
      },
      'elementActions.toggleTheme.options.1.value',
    ],
    [
      {
        toggleTheme: {
          ...toggleTheme,
          options: [light, { value: 'dark', label: 'Dark', icon: '<svg/>' }],
        },
      },
      'elementActions.toggleTheme.options.1.icon',
    ],
    [{ one: toggleTheme, two: toggleTheme }, 'elementActions'],
  ] as const) {
    expect(() =>
      definePlugin({
        type: 'feature',
        name: 'Theme toggle',
        elementActions,
      } as never),
    ).toThrow(`Invalid plugin property: ${property}`);
  }
});

function typeContracts() {
  const spaced = definePlugin({
    type: 'feature',
    name: 'Theme toggle',
    elementActions: { toggleTheme: { ...toggleTheme, label: ' Toggle ' } },
  });
  // Checking trims it, so its type cannot be the text that was written.
  const label: 'Toggle' extends typeof spaced.elementActions.toggleTheme.label
    ? true
    : false = true;

  void label;
  definePlugin({
    type: 'feature',
    name: 'Theme toggle',
    elementActions: {
      toggleTheme: {
        ...toggleTheme,
        // @ts-expect-error an action only declares what it changes
        run: 'alert(1)',
      },
    },
  });
  definePlugin({
    type: 'assets',
    name: 'Shapes',
    // @ts-expect-error only a feature has actions
    elementActions: { toggleTheme },
  });
}

void typeContracts;
