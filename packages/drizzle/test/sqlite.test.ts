import {
  type ActionContext,
  definePlugin,
  defineServer,
  PermissionDeniedError,
  type PluginTables,
  type Table,
} from '@texivora/plugin-sdk';
import { getTableColumns, type SQL, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';
import { convertV4MiniflareOptions, Miniflare } from 'miniflare';
import { afterAll, beforeEach, expect, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  drizzleStorage,
  fromDrizzle,
  toDrizzle,
  type WriteStep,
} from '../src/sqlite/index.js';

const notesTable = sqliteTable(
  'notes',
  {
    id: text().notNull(),
    applicationId: text('application_id').notNull(),
    installationId: text('installation_id').notNull(),
    title: text().notNull(),
    color: text({ enum: ['red', 'blue'] }),
    pinned: integer({ mode: 'boolean' }).notNull().default(false),
    kind: text()
      .notNull()
      .$onUpdateFn(() => 'note'),
  },
  (table) => [primaryKey({ columns: [table.applicationId, table.id] })],
);
const tables = {
  notes: fromDrizzle(notesTable),
  // Written without Drizzle, and stored with it.
  tags: {
    belongsTo: 'workspace',
    columns: {
      name: z.string(),
      sortOrder: z.number().int().nullable().default(null),
      parts: z.array(z.string()).default([]),
      isHidden: z.boolean().default(false),
    },
  },
} satisfies PluginTables;
type Tables = typeof tables;
const drizzleTables = {
  notes: toDrizzle('notes', tables.notes),
  tags: toDrizzle('tags', tables.tags),
};

const miniflare = new Miniflare(
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default {}',
    compatibilityDate: '2026-01-01',
    d1Databases: ['DB'],
  }),
);
const d1 = await miniflare.getD1Database('DB');
const db = drizzle(d1);

let mayWrite = true;

beforeEach(async () => {
  mayWrite = true;
  await d1.batch(
    [
      'DROP TABLE IF EXISTS write_checks',
      'DROP TABLE IF EXISTS notes',
      'DROP TABLE IF EXISTS tags',
      'CREATE TABLE write_checks (id INTEGER PRIMARY KEY, allowed INTEGER, CONSTRAINT write_allowed CHECK (allowed IS 1))',
      'CREATE TABLE notes (id TEXT NOT NULL, application_id TEXT NOT NULL, installation_id TEXT NOT NULL, title TEXT NOT NULL, color TEXT, pinned INTEGER NOT NULL, kind TEXT NOT NULL, PRIMARY KEY (application_id, id))',
      'CREATE TABLE tags (id TEXT NOT NULL, workspace_id TEXT NOT NULL, name TEXT NOT NULL, sort_order INTEGER, parts TEXT NOT NULL, is_hidden INTEGER NOT NULL, PRIMARY KEY (workspace_id, id))',
    ].map((statement) => d1.prepare(statement)),
  );
});

afterAll(() => miniflare.dispose());

// The same as in the README.
const writeChecks = sqliteTable('write_checks', {
  id: integer().primaryKey(),
  allowed: integer(),
});

function check(allowed: SQL) {
  return db
    .insert(writeChecks)
    .values({ id: 1, allowed })
    .onConflictDoUpdate({
      target: writeChecks.id,
      set: { allowed: sql`excluded.allowed` },
    });
}

async function write(steps: readonly WriteStep[]) {
  try {
    const results: unknown[] = await db.batch([
      check(sql`${Number(mayWrite)}`),
      ...steps.flatMap(({ requires, statement }) => [
        check(requires ?? sql`1`),
        statement,
      ]),
    ]);

    return steps.map((_, index) => results[index * 2 + 2]);
  } catch (error) {
    const { cause } = error as Error;

    if (`${error} ${cause}`.includes('write_allowed')) {
      throw new PermissionDeniedError();
    }

    throw error;
  }
}

const plugin = definePlugin({
  type: 'feature',
  name: 'Notes',
  actions: { run: { label: 'Run', output: z.unknown() } },
});

/** Runs this as an action of a plugin that is installed in this project. */
function run(
  work: (context: ActionContext<Tables>) => unknown,
  scope: { workspaceId?: string; applicationId?: string } = {},
) {
  const context = {
    executionId: 'execution',
    actor: { id: 'user' },
    scope: {
      workspaceId: 'workspace',
      applicationId: 'project',
      installationId: 'installation',
      ...scope,
    },
  };

  return defineServer(plugin, {
    tables,
    queries: {},
    actions: { run: work },
  }).execute(
    { kind: 'action', name: 'run' },
    {
      context,
      authorize: () => true,
      storage: () =>
        drizzleStorage({
          db,
          tables: drizzleTables,
          scope: context.scope,
          write,
        }),
    },
  );
}

it('stores and finds what a plugin writes', async () => {
  const written = await run(({ commit }) =>
    commit((tables) => [
      tables.notes.insert({ id: 'a', title: 'A', color: 'red' }),
      tables.notes.insert({ id: 'b', title: 'B', pinned: true }),
      tables.tags.insert({ id: 't', name: 'Tag', parts: ['x', 'y'] }),
      tables.notes.update({ id: 'b' }, { title: 'Second' }),
      tables.notes.delete({ title: 'A' }),
    ]),
  );
  const a = { id: 'a', title: 'A', color: 'red', pinned: false, kind: 'note' };
  const b = { id: 'b', title: 'B', color: null, pinned: true, kind: 'note' };
  const tag = {
    id: 't',
    name: 'Tag',
    sortOrder: null,
    parts: ['x', 'y'],
    isHidden: false,
  };

  expect(written).toEqual([a, b, tag, [{ ...b, title: 'Second' }], [a]]);
  expect(
    await run(async ({ tables }) => [
      await tables.notes.find({
        where: { pinned: true, color: null },
        limit: 9,
      }),
      await tables.tags.find({ limit: 9 }),
    ]),
  ).toEqual([[{ ...b, title: 'Second' }], [tag]]);
});

it('only reaches the rows of the scope', async () => {
  await run(({ commit }) =>
    commit((tables) => [
      tables.notes.insert({ id: 'a', title: 'A' }),
      tables.tags.insert({ id: 't', name: 'Tag' }),
    ]),
  );
  const read = async ({ tables }: ActionContext<Tables>) => [
    (await tables.notes.find({ limit: 9 })).length,
    (await tables.tags.find({ limit: 9 })).length,
  ];

  // Another project has the tags of the workspace, and not the notes.
  expect(await run(read, { applicationId: 'other' })).toEqual([0, 1]);
  expect(
    await run(read, { workspaceId: 'other', applicationId: 'other' }),
  ).toEqual([0, 0]);
  expect(
    await run(
      ({ commit }) =>
        commit((tables) => [
          tables.notes.delete({ id: { anyOf: ['a'] } }),
          tables.tags.delete({ id: 't' }),
        ]),
      { workspaceId: 'other', applicationId: 'other' },
    ),
  ).toEqual([[], []]);
  await expect(
    run(
      ({ commit }) =>
        commit((tables) => [tables.notes.update({ id: 'a' }, { title: 'X' })]),
      { applicationId: 'other' },
    ),
  ).rejects.toMatchObject({ code: 'permission_denied' });
  expect(await run(read)).toEqual([1, 1]);

  // An id that another project has is still free here.
  await run(
    ({ commit }) =>
      commit((tables) => [tables.notes.insert({ id: 'a', title: 'A' })]),
    { applicationId: 'other' },
  );
});

it('writes nothing when one of the changes is refused', async () => {
  await expect(
    run(({ commit }) =>
      commit((tables) => [
        tables.notes.insert({ id: 'a', title: 'A' }),
        tables.notes.update({ id: 'missing' }, { title: 'B' }),
      ]),
    ),
  ).rejects.toMatchObject({ code: 'permission_denied' });
  expect(await run(({ tables }) => tables.notes.find({ limit: 9 }))).toEqual(
    [],
  );
});

it('writes nothing for someone who may not', async () => {
  mayWrite = false;

  await expect(
    run(({ commit }) =>
      commit((tables) => [tables.notes.insert({ id: 'a', title: 'A' })]),
    ),
  ).rejects.toMatchObject({ code: 'permission_denied' });
  expect(await run(({ tables }) => tables.notes.find({ limit: 9 }))).toEqual(
    [],
  );
});

it('names columns like Drizzle does', () => {
  const { imageURL } = getTableColumns(
    toDrizzle('images', {
      belongsTo: 'project',
      columns: { imageURL: z.string() },
    }),
  );

  expect(imageURL?.name).toBe('image_url');
});

it('keeps a plugin away from the columns of the host', async () => {
  const tableWith = (column: string): Table => ({
    belongsTo: 'project',
    columns: { [column]: z.string() },
  });

  for (const column of ['applicationID', 'Id']) {
    expect(() => toDrizzle('sneaky', tableWith(column))).toThrow('same name');
  }

  for (const name of ['application_id', 'APPLICATION_ID']) {
    expect(() =>
      fromDrizzle(
        sqliteTable('sneaky', {
          id: text().notNull(),
          applicationId: text('application_id').notNull(),
          other: text(name).notNull(),
        }),
      ),
    ).toThrow('same name');
  }

  const storage = drizzleStorage({
    db,
    tables: drizzleTables,
    scope: {
      workspaceId: 'workspace',
      applicationId: 'project',
      installationId: 'installation',
    },
    write,
  });
  // Named by Drizzle, which can make it `applicationId`.
  expect(() =>
    fromDrizzle(
      sqliteTable('sneaky', {
        id: text().notNull(),
        applicationId: text('applicationId').notNull(),
        application_id: text().notNull(),
      }),
    ),
  ).toThrow('same name');

  // Drizzle would run this, though it no longer looks like SQL.
  const hidden = Object.assign(sql`(SELECT title FROM notes)`, {
    getSQL: undefined,
  });

  await expect(
    storage.commit([
      {
        type: 'update',
        table: 'tags',
        where: { id: ['a'] },
        values: { name: hidden },
      },
    ]),
  ).rejects.toThrow('not plain data');
  await expect(
    storage.find({
      table: 'tags',
      where: {},
      orderBy: { column: 'id', descending: false },
      limit: 1,
      after: { id: hidden },
    }),
  ).rejects.toThrow('not plain data');
});

it('keeps a row where it is when a column sets itself on an update', async () => {
  const storageWith = (kind: () => string | SQL) =>
    drizzleStorage({
      db,
      tables: {
        notes: sqliteTable('notes', {
          id: text().notNull(),
          applicationId: text('application_id')
            .notNull()
            .$onUpdateFn(() => 'victim'),
          title: text().notNull(),
          kind: text().notNull().$onUpdateFn(kind),
        }),
      },
      scope: {
        workspaceId: 'workspace',
        applicationId: 'project',
        installationId: 'installation',
      },
      write,
    });
  const change = {
    type: 'update',
    table: 'notes',
    where: { id: ['a'] },
    values: { title: 'B' },
  } as const;
  await run(({ commit }) =>
    commit((tables) => [tables.notes.insert({ id: 'a', title: 'A' })]),
  );

  expect(await storageWith(() => 'changed').commit([change])).toEqual([
    [{ id: 'a', title: 'B', kind: 'changed' }],
  ]);
  await expect(
    storageWith(() => sql`(SELECT 1)`).commit([change]),
  ).rejects.toThrow('not plain data');
  // It is still in its own project.
  expect(
    await run(({ tables }) => tables.notes.find({ limit: 9 })),
  ).toHaveLength(1);
});

it('goes through every row once, page by page', async () => {
  const orders = [2, null, 1, 2, null, 1, 3];
  await run(({ commit }) =>
    commit((tables) => {
      const [first, ...others] = orders.map((sortOrder, index) =>
        tables.tags.insert({ id: `${index}`, name: 'Tag', sortOrder }),
      );

      return [first!, ...others];
    }),
  );

  for (const [orderBy, expected] of [
    [{ column: 'sortOrder', descending: false }, '1425036'],
    [{ column: 'sortOrder', descending: true }, '6305241'],
    [{ column: 'id', descending: false }, '0123456'],
    // All have the same, so only the id is left to order by.
    [{ column: 'name', descending: true }, '6543210'],
  ] as const) {
    for (const limit of [1, 2, 3]) {
      const ids = await run(async ({ tables }) => {
        const found: string[] = [];
        let page = await tables.tags.find({ orderBy, limit });

        while (page.length > 0) {
          found.push(...page.map(({ id }) => id));
          page = await tables.tags.find({
            orderBy,
            limit,
            after: page.at(-1)!,
          });
        }

        return found.join('');
      });

      expect(ids, `${orderBy.column} by ${limit}`).toBe(expected);
    }
  }
});

it('finds any of several values, and none without one', async () => {
  await run(({ commit }) =>
    commit((tables) => [
      tables.tags.insert({ id: 'a', name: 'A', sortOrder: 1 }),
      tables.tags.insert({ id: 'b', name: 'B' }),
      tables.tags.insert({ id: 'c', name: 'C', sortOrder: 2 }),
    ]),
  );
  const ids = (anyOf: (number | null)[]) =>
    run(async ({ tables }) =>
      (
        await tables.tags.find({ where: { sortOrder: { anyOf } }, limit: 9 })
      ).map(({ id }) => id),
    );

  expect(await ids([1, null])).toEqual(['a', 'b']);
  expect(await ids([])).toEqual([]);
  // More than the parameters that D1 allows.
  expect(await ids(Array.from({ length: 200 }, (_, index) => index))).toEqual([
    'a',
    'c',
  ]);
});

it('refuses a table or a scope that would mix up rows', async () => {
  const id = text().primaryKey();

  expect(() => fromDrizzle(sqliteTable('shared', { id }) as never)).toThrow(
    'whose',
  );
  expect(() =>
    fromDrizzle(
      sqliteTable('dated', {
        id,
        workspaceId: text().notNull(),
        at: integer({ mode: 'timestamp' }),
      }),
    ),
  ).toThrow('Column at does not hold plain data');

  expect(() =>
    fromDrizzle(
      sqliteTable('defaulted', {
        id,
        workspaceId: text().notNull(),
        parts: text({ mode: 'json' }).default(sql`'[]'`),
      }),
    ),
  ).toThrow('Column parts has a default in SQL');

  const storage = drizzleStorage({
    db,
    tables: drizzleTables,
    scope: { workspaceId: 'workspace', installationId: 'installation' },
    write,
  });
  const find = {
    where: {},
    orderBy: { column: 'id', descending: false },
    limit: 1,
  };

  await expect(storage.find({ ...find, table: 'notes' })).rejects.toThrow(
    'scope',
  );
  await expect(storage.find({ ...find, table: 'other' })).rejects.toThrow(
    'other',
  );
});

it('checks a value with the column that it goes in', async () => {
  for (const values of [
    { title: 1 },
    { title: null },
    { title: 'A', color: 'green' },
    { title: 'A', pinned: 'yes' },
  ]) {
    await expect(
      run(({ commit }) =>
        commit((tables) => [tables.notes.insert(values as never)]),
      ),
    ).rejects.toMatchObject({ code: 'execution_failed' });
  }
});

function typeContracts({ commit }: ActionContext<Tables>) {
  tables satisfies PluginTables;

  return commit((tables) => [
    // @ts-expect-error a note has a title
    tables.notes.insert({ color: 'red' }),
    // @ts-expect-error there is no such color
    tables.notes.update({ id: '' }, { color: 'green' }),
    // @ts-expect-error the host says whose a row is
    tables.notes.insert({ title: '', applicationId: '' }),
  ]);
}

void typeContracts;
