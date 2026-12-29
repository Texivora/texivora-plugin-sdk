import { expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  type ActionContext,
  type Change,
  definePlugin,
  defineServer,
  type ExecutionHost,
  PermissionDeniedError,
  type PluginStorage,
  type PluginTables,
  type Row,
  type ServerHandlers,
} from '../src/index.js';

const tables = {
  notes: {
    belongsTo: 'project',
    columns: {
      title: z.string().trim().min(1),
      pinned: z.boolean().default(false),
      revision: z.number().int(),
    },
  },
  labels: { belongsTo: 'workspace', columns: { name: z.string() } },
} satisfies PluginTables;
type Tables = typeof tables;

const row = { id: 'one', title: 'Hello', pinned: false, revision: 1 };
const context = {
  executionId: 'execution',
  actor: { id: 'user' },
  scope: {
    workspaceId: 'workspace',
    applicationId: 'application',
    installationId: 'installation',
  },
};
const plugin = definePlugin({
  type: 'feature',
  name: 'Notes',
  queries: { look: { label: 'See notes', output: z.unknown() } },
  actions: { change: { label: 'Write notes', output: z.unknown() } },
});

/** Runs this as an action, and gives what the host was asked to do. */
async function run(
  change: (context: ActionContext<Tables>) => unknown,
  host: Partial<ExecutionHost<Tables>> = {},
) {
  const storage = {
    find: vi.fn<PluginStorage['find']>(async () => [row]),
    commit: vi.fn<PluginStorage['commit']>(async (changes) =>
      changes.map(() => [row]),
    ),
  };
  const server = defineServer(plugin, {
    tables,
    queries: { look: (context) => 'commit' in context },
    actions: { change },
  });
  const runtime = {
    context,
    authorize: () => true,
    storage: () => storage,
    ...host,
  };

  return {
    storage,
    looked: await server.execute({ kind: 'query', name: 'look' }, runtime),
    result: await server.execute({ kind: 'action', name: 'change' }, runtime),
  };
}

it('asks the host for checked changes, all at once', async () => {
  const { storage, result } = await run(({ commit }) =>
    commit((tables) => [
      tables.notes.insert({ id: 'one', title: ' Hello ', revision: 1 }),
      tables.notes.update({ id: 'one', revision: 1 }, { revision: 2 }),
      tables.labels.delete({ name: { anyOf: ['a', 'b'] } }),
    ]),
  );

  expect(result).toEqual([row, [row], [row]]);
  expect(storage.commit.mock.calls).toEqual([
    [
      [
        {
          type: 'insert',
          table: 'notes',
          values: { id: 'one', title: 'Hello', pinned: false, revision: 1 },
        },
        {
          type: 'update',
          table: 'notes',
          where: { id: ['one'], revision: [1] },
          values: { revision: 2 },
        },
        { type: 'delete', table: 'labels', where: { name: ['a', 'b'] } },
      ],
    ],
  ]);
});

it('gives a new row an id', async () => {
  const { storage } = await run(({ commit }) =>
    commit((tables) => [tables.labels.insert({ name: 'a' })]),
  );

  expect(storage.commit.mock.calls[0]?.[0]).toMatchObject([
    { values: { id: expect.stringMatching(/.{36}/), name: 'a' } },
  ]);
});

it('uses the default of a column with a name that every object has', async () => {
  const commit = vi.fn<PluginStorage['commit']>(async () => [[]]);
  const server = defineServer(plugin, {
    tables: {
      looks: {
        belongsTo: 'workspace',
        columns: { constructor: z.string().default('standard') },
      },
    },
    queries: { look: () => null },
    actions: {
      change: async ({ commit }) => {
        await commit((tables) => [tables.looks.insert({ id: 'one' } as never)]);
      },
    },
  });
  await server.execute(
    { kind: 'action', name: 'change' },
    {
      context,
      authorize: () => true,
      storage: () => ({ find: vi.fn(), commit }),
    },
  );

  expect(commit.mock.calls[0]?.[0]).toMatchObject([
    { values: { id: 'one', constructor: 'standard' } },
  ]);
});

it('gives a function a context that is frozen', async () => {
  const { result } = await run((context) => Object.isFrozen(context));

  expect(result).toBe(true);
});

it('finds rows page by page', async () => {
  const { storage, result } = await run(async ({ tables }) => {
    await tables.labels.find({ limit: 1 });

    return tables.notes.find({
      where: { pinned: false },
      orderBy: { column: 'title', descending: true },
      limit: 10,
      after: row,
    });
  });

  expect(result).toEqual([row]);
  expect(storage.find.mock.calls).toEqual([
    [
      {
        table: 'labels',
        where: {},
        orderBy: { column: 'id', descending: false },
        limit: 1,
      },
    ],
    [
      {
        table: 'notes',
        where: { pinned: [false] },
        orderBy: { column: 'title', descending: true },
        limit: 10,
        after: row,
      },
    ],
  ]);
});

it('never asks the host for something that could reach too much', async () => {
  const misuses: ((context: ActionContext<Tables>) => unknown)[] = [
    // Without a value, it would find or change every row.
    ({ tables }) =>
      tables.notes.find({ where: { id: undefined as never }, limit: 1 }),
    ({ commit }) => commit((tables) => [tables.notes.delete({})]),
    ({ commit }) =>
      commit((tables) => [tables.notes.update({}, { revision: 2 })]),
    ({ commit }) =>
      commit((tables) => [
        tables.notes.delete({ id: { anyOf: [undefined as never] } }),
      ]),
    // An empty spot in a list is no value.
    ({ tables }) =>
      tables.notes.find({ where: { title: { anyOf: Array(1) } }, limit: 1 }),
    // The host says whose a row is.
    ({ commit }) =>
      commit((tables) => [
        tables.labels.insert({ name: 'a', workspaceId: 'other' } as never),
      ]),
    ({ commit }) =>
      commit((tables) => [
        tables.notes.update({ id: 'one' }, { applicationId: 'other' } as never),
      ]),
    ({ commit }) =>
      commit((tables) => [tables.notes.update({ id: 'one' }, { title: ' ' })]),
    ({ commit }) =>
      commit((tables) => [
        tables.notes.update({ id: 'one' }, { id: 'two' } as never),
      ]),
    // Its schema refuses this.
    ({ commit }) =>
      commit((tables) => [
        tables.notes.update({ id: 'one' }, { pinned: null as never }),
      ]),
    ({ tables }) =>
      tables.notes.find({ where: { title: {} as never }, limit: 1 }),
    ({ tables }) => tables.notes.find({ limit: 0 }),
    ({ tables }) =>
      tables.notes.find({ orderBy: 'title', limit: 1, after: { id: 'one' } }),
  ];

  for (const misuse of misuses) {
    const commit = vi.fn();
    const find = vi.fn();
    await expect(
      run(misuse, { storage: () => ({ find, commit }) }),
    ).rejects.toMatchObject({ code: 'execution_failed' });
    expect(commit).not.toHaveBeenCalled();
    expect(find).not.toHaveBeenCalled();
  }
});

it('has no rows of a project when it runs for a workspace', async () => {
  const { applicationId: _project, ...scope } = context.scope;
  const forWorkspace = { context: { ...context, scope } };

  await run(({ tables }) => tables.labels.find({ limit: 1 }), forWorkspace);
  await expect(
    run(({ tables }) => tables.notes.find({ limit: 1 }), forWorkspace),
  ).rejects.toMatchObject({ code: 'execution_failed' });
  await expect(
    run(
      ({ commit }) => commit((tables) => [tables.notes.delete({ id: 'one' })]),
      forWorkspace,
    ),
  ).rejects.toMatchObject({ code: 'execution_failed' });
});

it('keeps a plugin to the call that it was allowed to make', async () => {
  let kept: ActionContext<Tables> | undefined;
  let change: Change<Row<Tables['labels']>[]> | undefined;
  const { storage } = await run(async (context) => {
    kept = context;
    await context.commit((tables) => {
      change = tables.labels.delete({ id: 'one' });

      return [change];
    });

    return Object.isFrozen(context.scope);
  });

  // What it kept is of no use after that, nor in another call.
  await expect(kept!.tables.labels.find({ limit: 1 })).rejects.toThrow('ended');
  await expect(
    kept!.commit((tables) => [tables.labels.delete({ id: 'one' })]),
  ).rejects.toThrow('ended');
  expect(storage.commit).toHaveBeenCalledTimes(1);

  for (const other of [change!, { store: () => ({}), read: () => null }]) {
    await expect(
      run(({ commit }) => commit(() => [other as Change])),
    ).rejects.toMatchObject({ code: 'execution_failed' });
  }
});

it('lets only an action write, and only when the host still allows it', async () => {
  expect((await run(() => null)).looked).toBe(false);

  for (const [error, code] of [
    [new PermissionDeniedError(), 'permission_denied'],
    // One of another copy of the SDK counts too.
    [
      Object.assign(new Error(), { code: 'permission_denied' }),
      'permission_denied',
    ],
    [new Error('private database details'), 'execution_failed'],
  ] as const) {
    await expect(
      run(
        ({ commit }) => commit((tables) => [tables.notes.delete({ id: '' })]),
        {
          storage: () => ({
            find: async () => [],
            commit: async () => {
              throw error;
            },
          }),
        },
      ),
    ).rejects.toMatchObject({ code });
  }
});

it('refuses a table that is not described well', () => {
  const name = z.string();

  for (const [invalid, property] of [
    [{ columns: { name } }, 'one.belongsTo'],
    [{ belongsTo: 'project', columns: { id: name } }, 'one.columns.id'],
    [
      { belongsTo: 'project', columns: { workspaceId: name } },
      'one.columns.workspaceId',
    ],
    [{ belongsTo: 'project', columns: { name: 'text' } }, 'one.columns.name'],
  ] as const) {
    expect(() =>
      defineServer(plugin, {
        tables: { one: invalid as never },
        queries: { look: () => null },
        actions: { change: () => null },
      }),
    ).toThrow(`Invalid plugin property: tables.${property}`);
  }
});

function typeContracts() {
  // @ts-expect-error the functions use tables, so these have to be there
  const withoutTables: ServerHandlers<typeof plugin, Tables> = {
    queries: { look: () => null },
    actions: { change: () => null },
  };
  void withoutTables;
  const functions = {
    queries: { look: () => null },
    actions: { change: () => null },
  };
  defineServer(plugin, {
    // @ts-expect-error a table has no such field
    tables: { notes: { belongsTo: 'project', columns: {}, name: 'notes' } },
    ...functions,
  });
  defineServer(plugin, {
    // @ts-expect-error rows belong to a project or a workspace
    tables: { notes: { belongsTo: 'everyone', columns: {} } },
    ...functions,
  });

  const server = defineServer(plugin, {
    tables,
    queries: {
      // @ts-expect-error a query cannot write
      look: ({ commit }) => commit,
    },
    actions: {
      change: async ({ commit, tables }) => {
        const [created, changed] = await commit((tables) => [
          tables.notes.insert({ title: '', revision: 1 }),
          tables.notes.update({ id: '' }, { title: '' }),
        ]);
        const one: Row<Tables['notes']> = created;
        const pinned: boolean | undefined = changed[0]?.pinned;
        await commit((tables) => [
          // @ts-expect-error a note has a title
          tables.notes.insert({ revision: 1 }),
          // @ts-expect-error a title is a text
          tables.notes.update({ id: '' }, { title: 1 }),
          // @ts-expect-error there is no such column
          tables.notes.delete({ name: '' }),
        ]);
        // @ts-expect-error there is no such column
        await tables.notes.find({ orderBy: 'name', limit: 1 });
        // @ts-expect-error it only reads
        tables.notes.insert({ title: '', revision: 1 });

        return [one, pinned];
      },
    },
  });
  // @ts-expect-error a plugin with tables needs a host that keeps them
  void server.execute({}, { context, authorize: () => true });
}

void typeContracts;
