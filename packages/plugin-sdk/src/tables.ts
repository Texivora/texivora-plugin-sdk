import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { keySchema } from './key.js';
import { type Strict, standardSchema } from './utils.js';

/** The host has these for every row. */
const hostColumns = ['id', 'workspaceId', 'applicationId', 'installationId'];

const tableSchema = z.strictObject({
  /** Whose each row is. A plugin only reaches those that it runs for. */
  belongsTo: z.enum(['project', 'workspace']),
  /**
   * What a row has, besides an `id`: a schema of plain data for each. One that
   * can be empty is `null` then, and never `undefined`.
   */
  columns: z
    .record(
      keySchema.refine((name) => !hostColumns.includes(name)),
      standardSchema,
    )
    .readonly(),
});

type AnyTable = z.infer<typeof tableSchema>;

/** Rows that a plugin keeps. Where and how they are stored is up to the host. */
export type Table<Columns extends AnyTable['columns'] = AnyTable['columns']> = {
  belongsTo: AnyTable['belongsTo'];
  columns: Columns;
};

export const tablesSchema = z.record(keySchema, tableSchema).readonly();

export type PluginTables = z.infer<typeof tablesSchema>;

/** Describes a table for `defineServer`. */
export function table<const Fields extends AnyTable>(
  fields: Fields & Strict<Fields, AnyTable>,
): Fields {
  return fields;
}

type Columns<T extends Table> = {
  -readonly [Name in keyof T['columns']]: T['columns'][Name];
};

/** A row as it is stored. */
export type Row<T extends Table = Table> = { id: string } & {
  [Name in keyof Columns<T>]: StandardSchemaV1.InferOutput<Columns<T>[Name]>;
};

type Inputs<T extends Table> = {
  [Name in keyof Columns<T>]: StandardSchemaV1.InferInput<Columns<T>[Name]>;
};

/** The columns that can be left out, because their schema has a default. */
type OptionalColumn<T extends Table> = {
  [Name in keyof Inputs<T>]: undefined extends Inputs<T>[Name] ? Name : never;
}[keyof Inputs<T>];

/** What a new row is made of. Without an `id` it gets one. */
export type NewRow<T extends Table = Table> = { id?: string } & Omit<
  Inputs<T>,
  OptionalColumn<T>
> &
  Partial<Pick<Inputs<T>, OptionalColumn<T>>>;

/** What rows can be found by, which is not a list or an object. */
type Findable<Value> = Extract<Value, string | number | boolean | null>;

/** The rows that have exactly these values, or any of several. */
export type Where<T extends Table = Table> = {
  [Name in keyof Row<T>]?:
    | Findable<Row<T>[Name]>
    | { anyOf: readonly Findable<Row<T>[Name]>[] };
};

export interface Find<T extends Table = Table> {
  where?: Where<T>;
  /** Rows with the same value are ordered by `id`, as they all are without it. */
  orderBy?: keyof Row<T> | { column: keyof Row<T>; descending: boolean };
  /** 1 to 1000. */
  limit: number;
  /** The last row of the page before: its `id` and what it is ordered by. */
  after?: { id: string } & Partial<Row<T>>;
}

/** The rows of a table that belong to who the server runs for. */
export interface TableReader<T extends Table = Table> {
  find(options: Find<T>): Promise<Row<T>[]>;
}

// Never there when it runs. It says what a change gives back.
declare const gives: unique symbol;

/** One change in a `commit`. */
export interface Change<Result = unknown> {
  readonly [gives]: Result;
}

export interface TableWriter<T extends Table = Table> {
  insert(row: NewRow<T>): Change<Row<T>>;
  /** Refuses the whole `commit` when there is no such row. */
  update(where: Where<T>, values: Partial<Inputs<T>>): Change<Row<T>[]>;
  delete(where: Where<T>): Change<Row<T>[]>;
}

export type TableReaders<Tables extends PluginTables = PluginTables> = {
  readonly [Name in keyof Tables]: TableReader<Tables[Name]>;
};

export type TableWriters<Tables extends PluginTables = PluginTables> = {
  readonly [Name in keyof Tables]: TableWriter<Tables[Name]>;
};

/**
 * Makes these changes together, or none of them. In the same write, the host
 * checks that the actor may still use this action.
 */
export type Commit<Tables extends PluginTables = PluginTables> = <
  const Changes extends readonly [Change, ...Change[]],
>(
  changes: (tables: TableWriters<Tables>) => Changes,
) => Promise<{
  -readonly [Index in keyof Changes]: Changes[Index] extends Change<
    infer Result
  >
    ? Result
    : never;
}>;
