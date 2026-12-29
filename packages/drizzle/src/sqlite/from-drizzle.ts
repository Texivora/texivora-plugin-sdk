import type { StandardSchemaV1 } from '@standard-schema/spec';
import { type Table, table } from '@texivora/plugin-sdk';
import {
  type Column,
  getTableColumns,
  type InferInsertModel,
  type InferSelectModel,
  is,
  isSQLWrapper,
  SQL,
} from 'drizzle-orm';
import type { SQLiteTable } from 'drizzle-orm/sqlite-core';
import { ownColumns, type ScopeColumn, withOwnNames } from './columns.js';

/** A Drizzle table that a plugin can keep data in. */
export type DrizzleTable = SQLiteTable & { id: Column } & (
    | { workspaceId: Column }
    | { applicationId: Column }
  );

/** Known by name, as a plugin and its host can have two versions of this. */
const source = Symbol.for('@texivora/plugin-sdk-drizzle/source');

/** The Drizzle table that a description was made from. */
export function sourceOf(description: Table & { [source]?: SQLiteTable }) {
  return description[source];
}

/** Whether a value is one that this column gives back the same. */
function fits({ dataType, enumValues }: Column, value: unknown) {
  switch (dataType) {
    case 'json':
      return true;
    case 'string':
      return (
        typeof value === 'string' &&
        (!enumValues?.length || enumValues.includes(value))
      );
    default:
      return typeof value === dataType;
  }
}

/** Fills in what Drizzle would, so that the value is known before it is stored. */
function withDefault(column: Column): unknown {
  const makeDefault = column.defaultFn ?? column.onUpdateFn;

  return (
    column.default ?? makeDefault?.() ?? (column.notNull ? undefined : null)
  );
}

function schemaOf(name: string, column: Column): StandardSchemaV1 {
  const isPlain =
    ['string', 'number', 'boolean', 'json'].includes(column.dataType) &&
    column.getSQLType() !== 'blob';

  if (!isPlain) {
    throw new Error(`Column ${name} does not hold plain data`);
  }

  // Only the database knows these, so a plugin could not say what it stores.
  if (is(column.default, SQL)) {
    throw new Error(`Column ${name} has a default in SQL`);
  }

  if (column.generated) {
    throw new Error(`Column ${name} is made by the database`);
  }

  return {
    '~standard': {
      version: 1,
      vendor: 'texivora',
      validate: (given) => {
        const value = given === undefined ? withDefault(column) : given;

        if (isSQLWrapper(value)) {
          return { issues: [{ message: `Column ${name} got SQL` }] };
        }

        const isValid = value === null ? !column.notNull : fits(column, value);

        return isValid ? { value } : { issues: [{ message: 'Invalid value' }] };
      },
    },
  };
}

/**
 * The schema of one column. It has a name of its own, so that a package can
 * export its tables without depending on the types of Standard Schema.
 */
export interface DrizzleColumn<Input, Output>
  extends StandardSchemaV1<Input, Output> {}

type OwnColumn<T extends DrizzleTable> = Exclude<
  keyof InferSelectModel<T>,
  'id' | ScopeColumn
>;

type Described<T extends DrizzleTable> = Table<{
  readonly [Name in OwnColumn<T>]: DrizzleColumn<
    Name extends keyof InferInsertModel<T> ? InferInsertModel<T>[Name] : never,
    InferSelectModel<T>[Name]
  >;
}>;

/**
 * Describes a Drizzle table for a plugin, so its columns are written down once.
 * With an `applicationId`, its rows belong to a project, and to a workspace
 * without one.
 */
export function fromDrizzle<T extends DrizzleTable>(
  drizzleTable: T,
): Described<T> {
  const all = getTableColumns(withOwnNames(drizzleTable));
  const { id, ...columns } = ownColumns(all);

  if (id?.dataType !== 'string') {
    throw new Error('A table of a plugin needs a text as its id');
  }

  if (!('workspaceId' in all || 'applicationId' in all)) {
    throw new Error('The table does not say whose its rows are');
  }

  const description = table({
    belongsTo: 'applicationId' in all ? 'project' : 'workspace',
    columns: Object.fromEntries(
      Object.entries(columns).map(([name, column]) => [
        name,
        schemaOf(name, column),
      ]),
    ),
  });

  return Object.defineProperty(description, source, {
    value: drizzleTable,
  }) as unknown as Described<T>;
}
