import { expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  action,
  answeredBy,
  contributionsTo,
  definePlugin,
  placeholder,
  query,
  resolveCapability,
} from '../src/index.js';

const person = z.strictObject({ id: z.string() });
const rules = z.array(z.string());

const core = definePlugin({
  type: 'feature',
  name: 'Core',
  offers: {
    checkpoint: placeholder({
      label: 'Who can do what',
      accepts: z.strictObject({
        decides: answeredBy({ input: person, output: rules }),
      }),
    }),
  },
});

const permissions = definePlugin({
  type: 'feature',
  name: 'Permissions',
  uses: { core },
  queries: {
    rulesOf: query({ label: 'See rules', input: person, output: rules }),
  },
  contributes: ({ core }, own) => [
    core.checkpoint.add({ key: 'rules', decides: own.rulesOf }),
  ],
});

it('lets a query answer a placeholder', () => {
  const [answer] = contributionsTo(permissions, core, 'checkpoint');

  expect(answer?.value.decides).toEqual({ kind: 'query', name: 'rulesOf' });
  expect(resolveCapability(permissions, answer!.value.decides).name).toBe(
    'rulesOf',
  );
});

it('refuses an action as an answer', () => {
  expect(() =>
    definePlugin({
      type: 'feature',
      name: 'Other',
      uses: { core },
      actions: { change: action({ label: 'Change' }) },
      contributes: ({ core }, own) => [
        core.checkpoint.add({ key: 'rules', decides: own.change as never }),
      ],
    }),
  ).toThrow('Invalid plugin property: contributes.0.value.decides.kind');
});

function typeContracts() {
  definePlugin({
    type: 'feature',
    name: 'Other',
    uses: { core },
    queries: {
      any: query({ label: 'Any', output: rules }),
      wrong: query({ label: 'Wrong', input: person, output: z.number() }),
      either: query({
        label: 'Either',
        input: Math.random() > 0.5 ? person : z.number(),
        output: rules,
      }),
      more: query({ label: 'More', input: z.number(), output: rules }),
    },
    actions: { change: action({ label: 'Change', output: rules }) },
    contributes: ({ core }, own) => [
      // @ts-expect-error one of the two does not take it
      core.checkpoint.add({ key: 'either', decides: own.either }),
      // @ts-expect-error it takes nothing, and is given a person
      core.checkpoint.add({ key: 'one', decides: own.any }),
      // @ts-expect-error it gives something else
      core.checkpoint.add({ key: 'two', decides: own.wrong }),
      // @ts-expect-error it takes something else
      core.checkpoint.add({ key: 'three', decides: own.more }),
      // @ts-expect-error an action could change something
      core.checkpoint.add({ key: 'four', decides: own.change }),
    ],
  });
}

void typeContracts;
