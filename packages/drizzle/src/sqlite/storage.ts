import type {
  ExecutionContext,
  PluginStorage,
  StoredChange,
  StoredFind,
  StoredWhere,
} from '@texivora/plugin-sdk';
import {
  and,
  asc,
  desc,
  eq,
  exists,
  getTableColumns,
  gt,
  isNotNull,
  isNull,
  lt,
  or,
  type SQL,
  sql,
} from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import type {
  BaseSQLiteDatabase,
  SQLiteColumn,
  SQLiteTable,
} from 'drizzle-orm/sqlite-core';
import { type Columns, isScopeColumn, ownColumns } from './columns.js';

type Values = Readonly<Record<string, unknown>>;

/** One change to make, in the order that they are given. */
export interface WriteStep {
  /** Has to be true right before the change, or nothing may be written. */
  requires?: SQL;
  /** The change, which returns the rows that it wrote. */
  statement: BatchItem<'sqlite'>;
}

export interface DrizzleStorageOptions<Result, Schema extends Values> {
  db: BaseSQLiteDatabase<'async', Result, Schema>;
  /** The Drizzle table for each table of the plugin, by its name there. */
  tables: Readonly<Record<string, SQLiteTable>>;
  scope: ExecutionContext['scope'];
  /**
   * Makes all changes in one write or none, and gives the rows of each. It has
   * to check in that same write that the actor may still do this.
   */
  write(steps: readonly WriteStep[]): Promise<readonly unknown[]>;
}

/**
 * A value as the database takes it. Drizzle would run some objects as SQL, which
 * could reach any row, so nothing but plain values gets through.
 */
function plain(column: SQLiteColumn, value: unknown) {
  const stored = value === null ? null : column.mapToDriverValue(value);

  if (
    stored !== null &&
    !['string', 'number', 'boolean'].includes(typeof stored)
  ) {
    throw new Error(`The value for ${column.name} is not plain data`);
  }

  return stored;
}

function bind(column: SQLiteColumn, value: unknown) {
  return sql`${sql.param(plain(column, value))}`;
}

/** What the columns with an `$onUpdateFn` get in an update. */
function updated(columns: Columns): Values {
  return Object.fromEntries(
    Object.entries(columns).flatMap(([name, { onUpdateFn }]) =>
      onUpdateFn ? [[name, onUpdateFn()]] : [],
    ),
  );
}

/** Where a value is one of these. SQL never finds `null` as a value. */
function isAnyOf(column: SQLiteColumn, values: StoredWhere[string]) {
  const stored = values
    .filter((value) => value !== null)
    .map((value) => plain(column, value));
  // As one parameter, because D1 allows only 100 of them.
  const found = sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(stored)}))`;

  return values.includes(null) ? or(isNull(column), found) : found;
}

/** The rows after this one. SQLite has `null` before every other value. */
function follows(
  { id, ...columns }: Columns & { id: SQLiteColumn },
  { column: name, descending }: StoredFind['orderBy'],
  row: Values,
) {
  const beyond = descending ? lt : gt;
  const later = beyond(id, bind(id, row['id']));
  const column = columns[name];
  const value = row[name];

  if (!column) {
    return later;
  }

  if (value === null) {
    const isSame = and(isNull(column), later);

    return descending ? isSame : or(isNotNull(column), isSame);
  }

  const last = bind(column, value);

  return or(
    beyond(column, last),
    and(eq(column, last), later),
    descending ? isNull(column) : undefined,
  );
}

/** Keeps the rows of a plugin in Drizzle tables, for one call. */
export function drizzleStorage<Result, Schema extends Values>({
  db,
  tables,
  scope,
  write,
}: DrizzleStorageOptions<Result, Schema>): PluginStorage {
  function open(name: string) {
    const table = Object.hasOwn(tables, name) ? tables[name] : undefined;

    if (!table) {
      throw new Error(`There is no Drizzle table for ${name}`);
    }

    const all: Columns = getTableColumns(table);
    const columns = ownColumns(all) as Columns & { id: SQLiteColumn };
    const owner = Object.fromEntries(
      Object.keys(all)
        .filter(isScopeColumn)
        .map((column) => [column, scope[column]]),
    );

    // Without one of these, the rows of others would count too.
    if (
      !('workspaceId' in owner || 'applicationId' in owner) ||
      Object.values(owner).some((value) => !value)
    ) {
      throw new Error(`The scope does not say whose the rows of ${name} are`);
    }

    function columnOf(column: string) {
      const found = Object.hasOwn(columns, column)
        ? columns[column]
        : undefined;

      if (!found) {
        throw new Error(`The Drizzle table for ${name} has no ${column}`);
      }

      return found;
    }

    return {
      table,
      columns,
      // Drizzle leaves out a column that it does not know without a word.
      bound: (values: Values) =>
        Object.fromEntries(
          Object.entries(values).map(([column, value]) => [
            column,
            bind(columnOf(column), value),
          ]),
        ),
      owner,
      columnOf,
      within: (where: StoredWhere) =>
        and(
          ...Object.entries(owner).map(([column, value]) =>
            eq(all[column]!, value),
          ),
          ...Object.entries(where).map(([column, values]) =>
            isAnyOf(columnOf(column), values),
          ),
        ),
    };
  }

  function step(change: StoredChange): WriteStep {
    const { table, columns, owner, bound, within } = open(change.table);

    switch (change.type) {
      case 'insert':
        return {
          statement: db
            .insert(table)
            .values({ ...bound(change.values), ...owner })
            .returning(columns),
        };
      case 'update':
        return {
          requires: exists(
            db
              .select({ found: sql`1` })
              .from(table)
              .where(within(change.where)),
          ),
          statement: db
            .update(table)
            // With a value for all that have an `$onUpdateFn`, Drizzle uses none
            // of what those return, which could be SQL or another scope.
            .set({
              ...bound({ ...updated(columns), ...change.values }),
              ...owner,
            })
            .where(within(change.where))
            .returning(columns),
        };
      case 'delete':
        return {
          statement: db
            .delete(table)
            .where(within(change.where))
            .returning(columns),
        };
    }
  }

  return {
    find: async ({ table: name, where, orderBy, limit, after }) => {
      const { table, columns, columnOf, within } = open(name);
      const order = orderBy.descending ? desc : asc;

      return db
        .select(columns)
        .from(table)
        .where(and(within(where), after && follows(columns, orderBy, after)))
        .orderBy(order(columnOf(orderBy.column)), order(columns.id))
        .limit(limit);
    },
    commit: async (changes) => (await write(changes.map(step))) as Values[][],
  };
}
