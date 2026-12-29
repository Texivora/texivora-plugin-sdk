// @vitest-environment happy-dom

import { cleanup, render } from '@testing-library/react';
import {
  component,
  contributionsTo,
  definePlugin,
  placeholder,
  resolveView,
  view,
} from '@texivora/plugin-sdk';
import { afterEach, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import { defineViews } from '../src/index.js';

afterEach(cleanup);

const person = z.strictObject({ name: z.string() });

const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  offers: {
    personAccess: placeholder({
      label: 'What a person can do',
      accepts: z.strictObject({ view: view({ person }) }),
    }),
  },
});

const roles = definePlugin({
  type: 'feature',
  name: 'Roles',
  uses: { workspace },
  offers: { badge: component({ props: { label: z.string() } }) },
  components: { choice: component({ props: { person } }) },
  contributes: ({ workspace }, own) => [
    workspace.personAccess.add({ key: 'choice', view: own.choice }),
    workspace.personAccess.add({
      key: 'badge',
      view: own.badge({ label: 'Client' }),
    }),
  ],
});

const views = defineViews(roles, {
  badge: ({ label }) => <b>{label}</b>,
  choice: ({ person }) => <p>Role of {person.name}</p>,
});

const resolved = contributionsTo(roles, workspace, 'personAccess').map(
  ({ value }) => resolveView(roles, value.view, { person: { name: 'Robin' } }),
);

it('draws the components of a plugin', () => {
  const { container } = render(
    resolved.map((view) => <views.View key={view.name} view={view} />),
  );

  expect(container.innerHTML).toBe('<p>Role of Robin</p><b>Client</b>');
});

it('draws a plugin that was edited', () => {
  const owner = roles.withEdits({ name: true }).edit({ name: 'Access' });
  const { container } = render(
    <views.View view={{ ...resolved[1]!, owner }} />,
  );

  expect(container.textContent).toBe('Client');
});

it('refuses a view of another plugin', () => {
  const view = { ...resolved[1]!, owner: workspace };

  expect(() => render(<views.View view={view} />)).toThrow(
    'Invalid view property: component',
  );
});

it('needs a view for each component, and no others', () => {
  const badge = () => null;

  for (const wrong of [{ badge }, { badge, choice: badge, other: badge }]) {
    expect(() => defineViews(roles, wrong as never)).toThrow(
      'Views must exactly match declared components',
    );
  }

  const inherited = definePlugin({
    type: 'feature',
    name: 'Inherited',
    components: { toString: component() },
  });

  expect(() => defineViews(inherited, { badge } as never)).toThrow(
    'Views must exactly match declared components',
  );
});

function typeContracts() {
  // @ts-expect-error `choice` is missing
  defineViews(roles, { badge: () => null });
  defineViews(roles, {
    badge: () => null,
    choice: () => null,
    // @ts-expect-error there is no such component
    other: () => null,
  });
  defineViews(roles, {
    // @ts-expect-error it gets a label
    badge: ({ size }) => <b>{size}</b>,
    choice: () => null,
  });
}

void typeContracts;
