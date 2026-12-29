# @texivora/plugin-sdk-drizzle

Keeps the tables of a plugin in a database with [Drizzle](https://orm.drizzle.team). The SDK itself knows no database, so you only need this when you use Drizzle.

Each kind of database has an entry point of its own, as in Drizzle. For now there is `@texivora/plugin-sdk-drizzle/sqlite`, for an async SQLite driver that can write several changes at once, such as Cloudflare D1.

```sh
pnpm add @texivora/plugin-sdk @texivora/plugin-sdk-drizzle drizzle-orm
```

There are two sides to it. The author of a plugin can use `fromDrizzle`, or describe the tables with [`table`](https://github.com/Texivora/texivora-plugin-sdk/tree/main/packages/plugin-sdk#keep-data-in-tables) from the SDK. The host uses `toDrizzle` and `drizzleStorage`, and does not have to know which of the two it was.

## Describe a table with Drizzle

`fromDrizzle` makes the description that `defineServer` takes, so you write the columns down once:

```ts
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import {
  integer,
  primaryKey,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';

export const tasksTable = sqliteTable(
  'tasks',
  {
    id: text().notNull(),
    applicationId: text('application_id').notNull(),
    title: text().notNull(),
    status: text({ enum: ['open', 'done'] })
      .notNull()
      .default('open'),
    revision: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.applicationId, table.id] })],
);

export const tables = { tasks: fromDrizzle(tasksTable) };
```

- The table needs a text `id`, and an `applicationId` when its rows belong to a project or a `workspaceId` when they belong to a workspace. It can have both, and an `installationId`. With an `applicationId`, the rows belong to a project.
- A plugin can choose the `id` of a row, so make it unique within the project or workspace. With `id` alone as the primary key, an id that one project uses is taken in all others.
- The plugin does not see `workspaceId`, `applicationId` and `installationId`. The host fills them in, and only finds rows where all of them fit.
- Defaults from `.default(value)`, `.$defaultFn()` and `.$onUpdateFn()` work, and the last also sets a value on an update that has none. Both functions have to return a plain value and not SQL. A column that can be empty is `null` without a value.
- A column has to hold a text, a number, a boolean or JSON. `fromDrizzle` throws an error for any other, such as a date or a blob, for a default in SQL, and for a column that the database generates.
- Give a JSON column a type with `.$type<...>()`. Without one, TypeScript lets a plugin leave out a value that is required.
- It checks the type of a value and the choices of an `enum`. It does not check what is in a JSON column, or a length. Use `table` with a schema for that.

## Store the rows

The host makes a Drizzle table for each table of the plugin, once:

```ts
import { toDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { tables } from './tables.js';

export const tasks = toDrizzle('tasks', tables.tasks);
```

`toDrizzle` gives back the table that `fromDrizzle` got, with its own name. For one that was described with `table`, it makes a table with the name you give, and names its columns in snake case, as Drizzle does. Its primary key is the project or workspace with the `id`. Give it the same object that `table` or `fromDrizzle` returned. Two plugins can use the same name for a table, so give each its own in your database.

It makes a column from the JSON Schema of what a schema returns, as Zod 4.2 and others provide under `~standard`. Without that, it throws an error. It also does for two columns with the same name in the database, such as `applicationID`, which is `application_id` like the column of the host. Texts, numbers and booleans get a column of their own, and anything else is kept as JSON.

It does not create the table in the database. Export the tables from the schema that Drizzle Kit reads, or write the migration yourself.

`drizzleStorage` is what the `storage` of a host returns. It finds rows itself, and gives `write` the changes to make:

```ts
import { PermissionDeniedError } from '@texivora/plugin-sdk';
import {
  drizzleStorage,
  type WriteStep,
} from '@texivora/plugin-sdk-drizzle/sqlite';
import { type SQL, sql } from 'drizzle-orm';
import type { DrizzleD1Database } from 'drizzle-orm/d1';
import { integer, sqliteTable } from 'drizzle-orm/sqlite-core';
import { tasks } from './schema.js';

const writeChecks = sqliteTable('write_checks', {
  id: integer().primaryKey(),
  allowed: integer(),
});

interface Scope {
  workspaceId: string;
  applicationId?: string;
  installationId: string;
}

export function storageOf(db: DrizzleD1Database, scope: Scope, mayWrite: SQL) {
  // Fails the whole batch when this is not true.
  const check = (allowed: SQL) =>
    db
      .insert(writeChecks)
      .values({ id: 1, allowed })
      .onConflictDoUpdate({
        target: writeChecks.id,
        set: { allowed: sql`excluded.allowed` },
      });

  async function write(steps: readonly WriteStep[]) {
    try {
      const results: unknown[] = await db.batch([
        check(mayWrite),
        ...steps.flatMap(({ requires, statement }) => [
          check(requires ?? sql`1`),
          statement,
        ]),
      ]);

      // The rows of each change come after its check.
      return steps.map((_, index) => results[index * 2 + 2]);
    } catch (error) {
      const { cause } = error as Error;

      if (`${error} ${cause}`.includes('write_allowed')) {
        throw new PermissionDeniedError();
      }

      throw error;
    }
  }

  return drizzleStorage({ db, tables: { tasks }, scope, write });
}
```

The constraint of `write_checks` is what stops the batch, so create that table with it:

```sql
CREATE TABLE write_checks (
  id INTEGER PRIMARY KEY,
  allowed INTEGER,
  CONSTRAINT write_allowed CHECK (allowed IS 1)
);
```

Pass it to `execute`. What decides `mayWrite` is up to the host. Here it is a table that says who may use which action of an installed plugin:

```ts
import { sql } from 'drizzle-orm';

await tasksServer.execute(request, {
  context,
  authorize,
  storage: (_tables, { name }, { actor, scope }) =>
    storageOf(
      db,
      scope,
      sql`EXISTS (SELECT 1 FROM allowed_actions WHERE user_id = ${actor.id} AND installation_id = ${scope.installationId} AND action = ${name})`,
    ),
});
```

What `write` has to do:

- Make all changes in the order of the list, in one write or none.
- Check in that same write that the actor may still use the action. `drizzleStorage` does not know who that is.
- Check `requires` right before the `statement` it comes with. It is there for an `update`, which needs a row to change.
- Return the result of each `statement`, which is the list of its rows.
- Throw a `PermissionDeniedError` when one of the checks fails.

`drizzleStorage` keeps every `find` and change to the rows of the scope. It throws an error when a table has a column for the scope that the call has no value for, such as `applicationId` for a plugin that runs for a whole workspace.
