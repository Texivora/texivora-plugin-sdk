import { expect, it } from 'vite-plus/test';
import { definePlugin, loadPlugin } from '../src/index.js';

const toggleTheme = {
  label: 'Toggle theme',
  description: 'Switches between light and dark.',
  changes: 'colorScheme',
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
      { toggleTheme: { ...toggleTheme, changes: 'cookies' } },
      'elementActions.toggleTheme.changes',
    ],
    [
      { toggleTheme: { ...toggleTheme, run: 'alert(1)' } },
      'elementActions.toggleTheme.run',
    ],
    [
      { toggleTheme: { ...toggleTheme, options: [light] } },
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
  definePlugin({
    type: 'feature',
    name: 'Theme toggle',
    elementActions: {
      toggleTheme: {
        ...toggleTheme,
        // @ts-expect-error a plugin cannot change anything else for visitors
        changes: 'cookies',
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
