import { getTableColumns } from 'drizzle-orm';
import { toSnakeCase } from 'drizzle-orm/casing';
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
 * Refuses two columns that are one in the database. A plugin could otherwise
 * reach a column of the host, such as with `applicationID`.
 */
export function withOwnNames<T extends SQLiteTable>(table: T): T {
  const taken = new Map<string, string>();

  for (const [key, { name, keyAsName }] of Object.entries(
    getTableColumns(table),
  )) {
    // Drizzle can still change a name that was not given, and SQLite does not
    // tell capitals apart.
    const stored = (keyAsName ? toSnakeCase(name) : name).toLowerCase();
    const other = taken.get(stored);

    if (other) {
      throw new Error(`Columns ${other} and ${key} have the same name`);
    }

    taken.set(stored, key);
  }

  return table;
}
