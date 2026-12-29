import { getTableColumns } from 'drizzle-orm';
import { toCamelCase, toSnakeCase } from 'drizzle-orm/casing';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

/** The columns that say whose a row is. The host fills them in. */
export const scopeColumns = [
  'workspaceId',
  'applicationId',
  'installationId',
] as const;

export type ScopeColumn = (typeof scopeColumns)[number];

export type Columns = Readonly<Record<string, SQLiteColumn>>;

export function isScopeColumn(name: string): name is ScopeColumn {
  return scopeColumns.some((column) => column === name);
}

/** The columns that a plugin knows about, which are all but those of the host. */
export function ownColumns(columns: Columns): Columns {
  return Object.fromEntries(
    Object.entries(columns).filter(([name]) => !isScopeColumn(name)),
  );
}

/**
 * Every name that this column can have in the database, as SQLite compares them.
 * The host can let Drizzle change one that was not given.
 */
function storedNames({ name, keyAsName }: SQLiteColumn) {
  const names = keyAsName
    ? [name, toSnakeCase(name), toCamelCase(name)]
    : [name];

  return new Set(names.map((one) => one.toLowerCase()));
}

/**
 * Refuses two columns that are one in the database. A plugin could otherwise
 * reach a column of the host, such as with `applicationID`.
 */
export function withOwnNames<T extends SQLiteTable>(table: T): T {
  const taken = new Map<string, string>();

  for (const [key, column] of Object.entries(getTableColumns(table))) {
    for (const stored of storedNames(column)) {
      const other = taken.get(stored);

      if (other) {
        throw new Error(`Columns ${other} and ${key} have the same name`);
      }

      taken.set(stored, key);
    }
  }

  return table;
}
