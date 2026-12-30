import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import type { ExecutionContext } from './server.js';
import type { PluginTables, Table } from './tables.js';
import { isRecord } from './utils.js';

type Values = Readonly<Record<string, unknown>>;

const storedValueSchema = z.union([
  z.string(),
  z.number(),
  z.boolean(),
  z.null(),
]);
type StoredValue = z.infer<typeof storedValueSchema>;

/** What someone looks for in a column, as a list of the values that count. */
const searchedSchema = z.union([
  storedValueSchema.transform((value) => [value]),
  z
    .strictObject({ anyOf: z.array(storedValueSchema) })
    .transform(({ anyOf }) => anyOf),
]);

/** For each column the values that count. With none, no row does. */
export type StoredWhere = Readonly<Record<string, readonly StoredValue[]>>;

/** Which rows a host has to find, as plain data that was checked. */
export interface StoredFind {
  table: string;
  where: StoredWhere;
  /** Always ends with `id`, in the same direction. */
  orderBy: { column: string; descending: boolean };
  limit: number;
  /** Only the rows that come after this one, by `orderBy` and then `id`. */
  after?: Values;
}

/** A change that a host has to make, as plain data that was checked. */
export type StoredChange =
  | { type: 'insert'; table: string; values: Values }
  | { type: 'update'; table: string; where: StoredWhere; values: Values }
  | { type: 'delete'; table: string; where: StoredWhere };

/** What a host does to keep the rows of a plugin, for one call. */
export interface PluginStorage {
  find(find: StoredFind): Promise<readonly Values[]>;
  /**
   * Makes all changes in one write, or none, and gives back the rows of each.
   * It throws a `PermissionDeniedError` when the actor may no longer use this
   * action, or when an update finds no row.
   */
  commit(
    changes: readonly StoredChange[],
  ): Promise<readonly (readonly Values[])[]>;
}

/** A file that a plugin wants to keep, as plain data that was checked. */
const newFileSchema = z.strictObject({
  bytes: z
    .custom<Uint8Array>((value) => value instanceof Uint8Array)
    .refine(({ byteLength }) => byteLength > 0),
  /** Such as `font/woff2`. */
  contentType: z.string().regex(/^[a-z]+\/[a-z0-9][a-z0-9.+-]*$/),
});
export type NewFile = z.infer<typeof newFileSchema>;

export interface StoredFile extends NewFile {
  /** The SHA-256 of its bytes, as 64 hexadecimal digits. */
  id: string;
}

/** What an action keeps files with. */
export interface PluginFiles {
  /** Gives the `id` of the file, which is the same for the same bytes. */
  save(file: NewFile): Promise<string>;
}

/** What an action gets to keep files with, until `close`. */
export function filesFor(
  store: ((file: StoredFile) => Promise<void> | undefined) | undefined,
) {
  let isOpen = true;
  const files: PluginFiles = {
    save: async (file) => {
      const { bytes, contentType } = newFileSchema.parse(file);
      // A copy, so that it can't change after its `id` was made.
      const copy = Uint8Array.from(bytes);
      const digest = await crypto.subtle.digest('SHA-256', copy);
      const id = Array.from(new Uint8Array(digest), (byte) =>
        byte.toString(16).padStart(2, '0'),
      ).join('');

      if (!isOpen) {
        throw new Error('The call that `files` was for has ended');
      }

      if (!store) {
        throw new Error('A host needs `saveFile` for a plugin to keep files');
      }

      await store({ id, bytes: copy, contentType });

      return id;
    },
  };

  return {
    files: Object.freeze(files),
    close: () => {
      isOpen = false;
    },
  };
}

const findSchema = z.strictObject({
  where: z.custom<Values>(isRecord).optional(),
  orderBy: z
    .union([
      z.string().transform((column) => ({ column, descending: false })),
      z.strictObject({ column: z.string(), descending: z.boolean() }),
    ])
    .default({ column: 'id', descending: false }),
  limit: z.int().min(1).max(1000),
  after: z.custom<Values>(isRecord).optional(),
});

/** What is wrong with how a plugin uses its table. The host never sees it. */
function misuse(table: string, problem: string): never {
  throw new Error(`Table ${table}: ${problem}`);
}

function checkColumns(
  name: string,
  { columns }: Table,
  used: Iterable<string>,
) {
  for (const column of used) {
    if (column !== 'id' && !Object.hasOwn(columns, column)) {
      misuse(name, `there is no column ${column}`);
    }
  }
}

/** Which rows to change. All of them is never what someone meant. */
function changedWhere(name: string, table: Table, where: Values) {
  return Object.keys(where).length === 0
    ? misuse(name, 'a change needs to say which rows')
    : storedWhere(name, table, where);
}

function storedWhere(name: string, table: Table, where: Values): StoredWhere {
  checkColumns(name, table, Object.keys(where));

  return Object.fromEntries(
    Object.entries(where).map(([column, value]) => {
      const values = searchedSchema.safeParse(value);

      // Without a value, it would count for every row instead of none.
      return values.success
        ? [column, values.data]
        : misuse(name, `${column} has nothing to look for`);
    }),
  );
}

/** These values as the schemas of their columns read them. */
async function storedValues(
  name: string,
  { columns }: Table,
  values: Values,
  used: readonly string[],
) {
  const entries = await Promise.all(
    used.map(async (column) => {
      const schema = columns[column] as StandardSchemaV1;
      // A column can have the name of something that every object has.
      const value = Object.hasOwn(values, column) ? values[column] : undefined;
      const result = await schema['~standard'].validate(value);

      // A database has no `undefined`, so it would come back as something else.
      return result.issues || result.value === undefined
        ? misuse(name, `${column} is not valid`)
        : [column, result.value];
    }),
  );

  return Object.fromEntries(entries);
}

/** The changes that a plugin wrote down, before their values are checked. */
interface Planned {
  store(): Promise<StoredChange>;
  read(rows: readonly Values[]): unknown;
}

function writerOf(name: string, table: Table) {
  return {
    insert: (row: Values): Planned => ({
      store: async () => {
        const { id = crypto.randomUUID(), ...values } = row;
        checkColumns(name, table, Object.keys(values));

        return {
          type: 'insert',
          table: name,
          values: {
            ...(await storedValues(
              name,
              table,
              values,
              Object.keys(table.columns),
            )),
            id: z.string().min(1).parse(id),
          },
        };
      },
      read: ([row]) => row,
    }),
    update: (where: Values, values: Values): Planned => ({
      store: async () => {
        const used = Object.keys(values);

        if (used.includes('id') || used.length === 0) {
          misuse(name, 'an update changes at least one column, and never id');
        }

        checkColumns(name, table, used);

        return {
          type: 'update',
          table: name,
          where: changedWhere(name, table, where),
          values: await storedValues(name, table, values, used),
        };
      },
      read: (rows) => rows,
    }),
    delete: (where: Values): Planned => ({
      store: async () => ({
        type: 'delete',
        table: name,
        where: changedWhere(name, table, where),
      }),
      read: (rows) => rows,
    }),
  };
}

function readerOf(name: string, table: Table, storage: PluginStorage) {
  return {
    find: async (options: unknown) => {
      const { where = {}, orderBy, limit, after } = findSchema.parse(options);
      checkColumns(name, table, [orderBy.column, ...Object.keys(after ?? {})]);

      if (
        after &&
        !['id', orderBy.column].every((column) => Object.hasOwn(after, column))
      ) {
        misuse(name, `after needs id and ${orderBy.column}`);
      }

      const rows = await storage.find({
        table: name,
        where: storedWhere(name, table, where),
        orderBy,
        limit,
        ...(after && { after }),
      });

      return [...rows];
    },
  };
}

/** What a query or an action gets to work with its tables, until `close`. */
export function storageFor(
  tables: PluginTables,
  { scope }: ExecutionContext,
  storage: PluginStorage,
) {
  // What was written down in this call. Nothing else can be in its commits.
  const planned = new WeakMap<object, Planned>();
  let isOpen = true;

  /** Whether the plugin may use it now, as it could have kept it from before. */
  function check(name: string, belongsTo: Table['belongsTo']) {
    if (!isOpen) {
      misuse(name, 'the call that it was for has ended');
    }

    if (belongsTo === 'project' && scope.applicationId === undefined) {
      misuse(name, 'its rows belong to a project, and this call has none');
    }
  }

  function plan<Args extends unknown[]>(
    name: string,
    { belongsTo }: Table,
    write: (...args: Args) => Planned,
  ) {
    return (...args: Args) => {
      check(name, belongsTo);
      const change = Object.freeze({});
      planned.set(change, write(...args));

      return change;
    };
  }

  const entries = Object.entries(tables);
  const readers = entries.map(([name, table]) => {
    const { find } = readerOf(name, table, storage);

    return [
      name,
      {
        find: async (options: unknown) => {
          check(name, table.belongsTo);

          return find(options);
        },
      },
    ];
  });
  const writers = entries.map(([name, table]) => {
    const writer = writerOf(name, table);

    return [
      name,
      {
        insert: plan(name, table, writer.insert),
        update: plan(name, table, writer.update),
        delete: plan(name, table, writer.delete),
      },
    ];
  });

  return {
    tables: Object.fromEntries(readers),
    commit: async (change: (tables: unknown) => readonly object[]) => {
      const changes = change(Object.fromEntries(writers)).map(
        (one) =>
          planned.get(one) ?? misuse('commit', 'a change is not of this call'),
      );
      const stored = await Promise.all(changes.map(({ store }) => store()));

      if (!isOpen) {
        misuse('commit', 'the call that it was for has ended');
      }

      const rows = await storage.commit(stored);

      return changes.map(({ read }, index) => read(rows[index] ?? []));
    },
    close: () => {
      isOpen = false;
    },
  };
}
