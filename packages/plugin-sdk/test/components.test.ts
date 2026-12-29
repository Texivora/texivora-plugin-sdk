import { expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  component,
  contributionsTo,
  definePlugin,
  InvalidViewError,
  placeholder,
  resolveView,
  view,
} from '../src/index.js';

const person = z.strictObject({ id: z.string() });

const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  offers: {
    settings: placeholder({
      label: 'Settings',
      accepts: z.strictObject({ label: z.string(), view: view() }),
    }),
    personAccess: placeholder({
      label: 'What a person can do',
      accepts: z.strictObject({
        view: view({ person, compact: z.boolean() }),
      }),
    }),
  },
});

const card = definePlugin({
  type: 'feature',
  name: 'Card',
  offers: {
    card: component({
      props: { label: z.string().trim(), icon: z.string().optional() },
    }),
  },
  components: { shadow: component() },
});

const permissions = definePlugin({
  type: 'feature',
  name: 'Permissions',
  uses: { workspace, card },
  components: {
    rolesScreen: component(),
    roleChoice: component({ props: { person } }),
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
  });

  // The placeholder gives more than this component takes.
  const given = { person: { id: 'one' }, compact: true };
  const resolved = resolveView(permissions, roleChoice!.value.view, given);

  expect(resolved.owner).toBe(permissions);
  expect(resolved.props).toEqual({ person: { id: 'one' } });
});

it('refuses a view that it cannot draw', () => {
  const { view } = roleChoice!.value;

  for (const [other, given, property] of [
    [view, {}, 'props.person'],
    [view, { person: { id: 7 } }, 'props.person.id'],
    [{ ...view, component: { name: 'toString' } }, {}, 'component'],
    // Only its own plugin can use this one.
    [{ ...view, component: { uses: 'card', name: 'shadow' } }, {}, 'component'],
    [
      { ...view, component: { uses: 'workspace', name: 'settings' } },
      {},
      'component',
    ],
  ] as const) {
    expect(() => resolveView(permissions, other, given), property).toThrow(
      new InvalidViewError({ property }),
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
    offers: {
      card: component({
        props: { label: z.string().refine(async () => true) },
      }),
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
    offers: {
      spot: other.placeholder({
        label: 'Spot',
        accepts: z.strictObject({ view: other.view({ person }) }),
      }),
    },
  });

  expect(other.view).not.toBe(view);
  expect(
    definePlugin({
      type: 'feature',
      name: 'Guest',
      uses: { host },
      components: { choice: component({ props: { person } }) },
      contributes: ({ host }, own) => [
        host.spot.add({ key: 'choice', view: own.choice }),
      ],
    }).contributes,
  ).toHaveLength(1);
});

it('refuses a prop that React would keep', () => {
  for (const name of ['key', 'ref']) {
    expect(
      contribute(undefined, {
        components: { card: component({ props: { [name]: z.string() } }) },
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
      card: component({ props: { constructor: z.string().default('none') } }),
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

it('has one name for each component of a plugin', () => {
  expect(
    contribute(undefined, {
      offers: { card: component() },
      components: { card: component() },
    }),
  ).toThrow('Invalid plugin property: components.card');
});

function typeContracts() {
  // @ts-expect-error a prop needs its schema
  component<{ label: z.ZodString }>();
  definePlugin({
    type: 'feature',
    name: 'Other',
    uses: { workspace, card },
    components: {
      roleChoice: component({ props: { person } }),
      role: component({ props: { role: z.string() } }),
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
}

void typeContracts;
