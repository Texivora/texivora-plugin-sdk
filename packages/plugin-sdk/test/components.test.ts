import { expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  contributionsTo,
  definePlugin,
  doneBy,
  InvalidViewError,
  resolveView,
  view,
} from '../src/index.js';

const person = z.strictObject({ id: z.string() });

const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  placeholders: {
    settings: {
      label: 'Settings',
      accepts: z.strictObject({ label: z.string(), view: view() }),
    },
    personAccess: {
      label: 'What a person can do',
      accepts: z.strictObject({
        view: view({ person, compact: z.boolean() }),
      }),
    },
    list: {
      label: 'A list',
      accepts: z.strictObject({ view: view({ item: view({ person }) }) }),
    },
  },
});

const card = definePlugin({
  type: 'feature',
  name: 'Card',
  components: {
    card: {
      props: { label: z.string().trim(), icon: z.string().optional() },
    },
    shadow: { internal: true },
  },
});

const permissions = definePlugin({
  type: 'feature',
  name: 'Permissions',
  uses: { workspace, card },
  components: {
    rolesScreen: {},
    roleChoice: { props: { person } },
    people: { props: { item: view({ person }) } },
  },
  contributes: ({ workspace, card }, own) => [
    workspace.settings.add({
      key: 'roles',
      label: 'Roles',
      view: own.rolesScreen(),
    }),
    workspace.settings.add({
      key: 'help',
      label: 'Help',
      view: card.card({ label: ' Help ' }),
    }),
    workspace.personAccess.add({ key: 'role', view: own.roleChoice }),
    // The placeholder gives what draws each item.
    workspace.list.add({ key: 'people', view: own.people }),
  ],
});

const [rolesScreen, help] = contributionsTo(permissions, workspace, 'settings');
const [roleChoice] = contributionsTo(permissions, workspace, 'personAccess');

/** A plugin like Permissions, but that contributes this. */
function contribute(contributes: unknown, fields: object = {}) {
  return () =>
    definePlugin({
      type: 'feature',
      name: 'Other',
      uses: { workspace, card },
      contributes,
      ...fields,
    } as never);
}

it('keeps a view as plain data', () => {
  expect(JSON.parse(JSON.stringify(permissions.contributes))).toEqual(
    permissions.contributes,
  );
  expect(rolesScreen?.value.view).toEqual({
    type: 'component',
    component: { name: 'rolesScreen' },
    props: {},
  });
  expect(help?.value.view).toEqual({
    type: 'component',
    component: { uses: 'card', name: 'card' },
    props: { label: 'Help' },
  });
  expect(roleChoice?.value.view).toEqual({
    type: 'component',
    component: { name: 'roleChoice' },
  });
});

it('finds the plugin and the props of a view', () => {
  expect(resolveView(permissions, help!.value.view)).toEqual({
    owner: card,
    name: 'card',
    props: { label: 'Help' },
    given: {},
    actions: {},
    views: {},
    components: {},
    parts: {},
    css: {},
    styles: [],
    dataAttributes: {},
  });

  // The placeholder gives more than this component takes.
  const given = { person: { id: 'one' }, compact: true };
  const resolved = resolveView(permissions, roleChoice!.value.view, given);

  expect(resolved.owner).toBe(permissions);
  expect(resolved.props).toEqual({ person: { id: 'one' } });
});

it('refuses a view that it cannot draw', () => {
  const { view } = roleChoice!.value;

  for (const [given, property] of [
    [{}, 'person'],
    [{ person: { id: 7 } }, 'person.id'],
  ] as const) {
    expect(() => resolveView(permissions, view, given)).toThrow(
      `Permissions \u203a roleChoice failed while checking its props (${property})`,
    );
  }

  for (const component of [
    { name: 'toString' },
    // Only its own plugin can use this one.
    { uses: 'card', name: 'shadow' },
    { uses: 'workspace', name: 'settings' },
  ]) {
    expect(() => resolveView(permissions, { ...view, component })).toThrow(
      InvalidViewError,
    );
  }
});

it('refuses props that a component does not take', () => {
  type Used = { card: { card(props: unknown): unknown } };

  for (const [props, property] of [
    [{}, 'label'],
    [{ label: 'One', size: 2 }, 'size'],
    ['text', 'props'],
  ] as const) {
    expect(
      contribute(({ card }: Used) => [card.card(props)]),
      property,
    ).toThrow(`Invalid plugin property: contributes.card.card.${property}`);
  }

  const slow = definePlugin({
    type: 'feature',
    name: 'Slow',
    components: {
      card: {
        props: { label: z.string().refine(async () => true) },
      },
    },
  });

  expect(
    contribute(({ card }: Used) => [card.card({ label: 'One' })], {
      uses: { card: slow },
    }),
  ).toThrow('Invalid plugin property: contributes.card.card.props');
});

it('uses a placeholder from another copy of the SDK', async () => {
  vi.resetModules();
  const other = await import('../src/index.js');
  const host = other.definePlugin({
    type: 'feature',
    name: 'Host',
    placeholders: {
      spot: {
        label: 'Spot',
        accepts: z.strictObject({ view: other.view({ person }) }),
      },
    },
  });

  expect(other.view).not.toBe(view);
  expect(
    definePlugin({
      type: 'feature',
      name: 'Guest',
      uses: { host },
      components: { choice: { props: { person } } },
      contributes: ({ host }, own) => [
        host.spot.add({ key: 'choice', view: own.choice }),
      ],
    }).contributes,
  ).toHaveLength(1);
});

it('refuses a prop with a name that is taken', () => {
  for (const name of ['key', 'ref', 'css', 'parts']) {
    expect(
      contribute(undefined, {
        components: { card: { props: { [name]: z.string() } } },
      }),
    ).toThrow(`Invalid plugin property: components.card.props.${name}`);
  }
});

it('gives a prop its default when every object inherits its name', () => {
  const { contributes } = definePlugin({
    type: 'feature',
    name: 'Defaults',
    uses: { workspace },
    components: {
      card: { props: { constructor: z.string().default('none') } },
    },
    contributes: ({ workspace }, own) => [
      // Every object has a `constructor`, so its type is of no use here.
      workspace.settings.add({
        key: 'card',
        label: 'Card',
        view: own.card({} as never),
      }),
    ],
  });

  expect(contributes[0]?.value).toMatchObject({
    view: { props: { constructor: 'none' } },
  });
});

const tile = definePlugin({
  type: 'feature',
  name: 'Tile',
  components: {
    tile: {
      props: {
        label: z.string(),
        onPress: doneBy(),
        onHold: doneBy().optional(),
      },
      parts: ['root', 'icon'],
    },
  },
});

const search = definePlugin({
  type: 'feature',
  name: 'Search',
  actions: {
    open: { label: 'Search', browser: true },
    find: { label: 'Find', input: z.string() },
  },
});

it('keeps the CSS and the action of a component', () => {
  const css = { root: '&:hover { color: red; }' };
  const plugin = definePlugin({
    type: 'feature',
    name: 'Find something',
    uses: { workspace, tile, search },
    contributes: ({ workspace, tile, search }) => [
      workspace.settings.add({
        key: 'find',
        label: 'Find',
        view: tile.tile({ label: 'Find', onPress: search.open, css }),
      }),
    ],
  });
  const [found] = contributionsTo(plugin, workspace, 'settings');
  const resolved = resolveView(
    plugin,
    JSON.parse(JSON.stringify(found!.value.view)),
  );

  expect(found!.value.view.css).toEqual(css);
  expect(resolved.actions).toEqual({
    onPress: {
      owner: search,
      name: 'open',
      capability: search.actions.open,
    },
  });
  expect(resolved.parts['icon']).toBe('');
  expect(resolved.css).toEqual({ ...css, icon: '' });
  expect(resolved.styles).toEqual([
    {
      className: resolved.parts['root'],
      css: `.${resolved.parts['root']}:hover{color:red;}`,
    },
  ]);
});

it('refuses CSS that a component has no part for, or that reaches further', () => {
  type Used = { tile: { tile(props: unknown): unknown } };

  for (const css of [{ label: 'color: red;' }, { icon: 'b { color: red; }' }]) {
    expect(
      contribute(
        ({ tile }: Used) => [
          tile.tile({
            label: 'Find',
            onPress: { kind: 'action', name: 'open' },
            css,
          }),
        ],
        { uses: { tile } },
      ),
    ).toThrow(
      `Invalid plugin property: contributes.tile.tile.css.${Object.keys(css)[0]}`,
    );
  }
});

it('has one name for each part of a plugin', () => {
  expect(
    contribute(undefined, {
      queries: { card: { label: 'See cards', output: z.string() } },
      components: { card: {} },
    }),
  ).toThrow('Invalid plugin property: components.card');
});

function typeContracts() {
  definePlugin({
    type: 'feature',
    name: 'Other',
    // @ts-expect-error a prop needs its schema
    components: { card: { props: { label: 'text' } } },
  });
  definePlugin({
    type: 'feature',
    name: 'Other',
    uses: { workspace, card },
    components: {
      roleChoice: { props: { person } },
      role: { props: { role: z.string() } },
    },
    contributes: ({ workspace, card }, own) => [
      // @ts-expect-error nothing gives its person here
      workspace.settings.add({ key: 'a', label: 'A', view: own.roleChoice }),
      // @ts-expect-error this placeholder gives no role
      workspace.personAccess.add({ key: 'b', view: own.role }),
      // @ts-expect-error it takes a label
      workspace.personAccess.add({ key: 'c', view: card.card() }),
      // @ts-expect-error only its own plugin can use it
      workspace.personAccess.add({ key: 'd', view: card.shadow }),
      workspace.personAccess.add({ key: 'e', view: own.role({ role: 'one' }) }),
    ],
  });
  definePlugin({
    type: 'feature',
    name: 'Other',
    uses: { card, tile, search },
    contributes: ({ card, tile, search }) => {
      // @ts-expect-error it has no parts to style
      card.card({ label: 'One', css: { root: '' } });
      tile.tile({ label: 'One', onPress: search.open, css: { icon: '' } });
      // @ts-expect-error there is no such part
      tile.tile({ label: 'One', onPress: search.open, css: { label: '' } });
      // @ts-expect-error nothing gives the text to find
      tile.tile({ label: 'One', onPress: search.find });

      return [];
    },
  });
}

void typeContracts;
