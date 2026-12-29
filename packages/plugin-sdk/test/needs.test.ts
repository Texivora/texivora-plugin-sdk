import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  action,
  type CapabilityRef,
  contributionsTo,
  definePlugin,
  placeholder,
  query,
  resolveCapability,
  UnknownCapabilityError,
} from '../src/index.js';

const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  offers: {
    buttons: placeholder({
      label: 'Buttons',
      accepts: z.strictObject({ label: z.string() }),
    }),
  },
});

const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  offers: { create: action({ label: 'Write notes' }) },
  actions: { tidy: action({ label: 'Tidy up notes' }) },
});

const drafts = definePlugin({
  type: 'feature',
  name: 'Drafts',
  uses: { notes, workspace },
  offers: { list: query({ label: 'See drafts', output: z.string() }) },
  actions: { clear: action({ label: 'Remove drafts' }) },
  contributes: ({ notes, workspace }, own) => [
    workspace.buttons.add({ key: 'list', label: 'Drafts', needs: own.list }),
    workspace.buttons.add({ key: 'clear', label: 'Clear', needs: own.clear }),
    workspace.buttons.add({ key: 'note', label: 'New', needs: notes.create }),
    workspace.buttons.add({ key: 'help', label: 'Help' }),
  ],
});

it('keeps what a contribution needs as plain data that a host can resolve', () => {
  const needed = contributionsTo(drafts, workspace, 'buttons').map(
    ({ needs }) => needs,
  );

  expect(needed).toEqual([
    { kind: 'query', name: 'list' },
    { kind: 'action', name: 'clear' },
    { kind: 'action', uses: 'notes', name: 'create' },
    undefined,
  ]);
  expect(resolveCapability(drafts, needed[1]!)).toEqual({
    owner: drafts,
    name: 'clear',
    capability: drafts.actions.clear,
  });
  expect(resolveCapability(drafts, needed[2]!).owner).toBe(notes);
});

it('refuses a need that is not one', () => {
  for (const needs of [null, '', false, { kind: 'action' }]) {
    expect(() =>
      definePlugin({
        type: 'feature',
        name: 'Other',
        uses: { workspace },
        contributes: ({ workspace }) => [
          workspace.buttons.add({
            key: 'one',
            label: 'One',
            needs: needs as never,
          }),
        ],
      }),
    ).toThrow('Invalid plugin property: contributes.0.needs');
  }
});

it('refuses to need what the plugin cannot use', () => {
  const refs: CapabilityRef[] = [
    { kind: 'action', name: 'missing' },
    { kind: 'action', name: 'toString' },
    { kind: 'action', name: 'list' },
    // Only Notes uses it.
    { kind: 'action', uses: 'notes', name: 'tidy' },
    { kind: 'action', uses: 'other', name: 'create' },
    { kind: 'action', uses: 'toString', name: 'create' },
  ];

  for (const needs of refs) {
    expect(() =>
      definePlugin({
        type: 'feature',
        name: 'Other',
        uses: { notes, workspace },
        offers: { list: query({ label: 'See', output: z.string() }) },
        contributes: ({ workspace }) => [
          workspace.buttons.add({ key: 'one', label: 'One', needs }),
        ],
      }),
    ).toThrow('Invalid plugin property: contributes.0.needs');
    expect(() => resolveCapability(drafts, needs)).toThrow(
      UnknownCapabilityError,
    );
  }
});

function typeContracts() {
  definePlugin({
    type: 'feature',
    name: 'Other',
    uses: { notes, workspace },
    contributes: ({ notes, workspace }, own) => [
      // @ts-expect-error only Notes uses it
      workspace.buttons.add({ key: 'one', label: 'One', needs: notes.tidy }),
      // @ts-expect-error it has no such action
      workspace.buttons.add({ key: 'two', label: 'Two', needs: own.tidy }),
      workspace.buttons.add({
        key: 'three',
        label: 'Three',
        // @ts-expect-error a placeholder is not an action
        needs: workspace.buttons,
      }),
    ],
  });
}

void typeContracts;
