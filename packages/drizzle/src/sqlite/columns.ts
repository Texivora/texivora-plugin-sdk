import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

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
