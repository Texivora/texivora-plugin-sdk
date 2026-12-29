import type { StandardJSONSchemaV1 } from '@standard-schema/spec';
import type { Table } from '@texivora/plugin-sdk';
import { toSnakeCase } from 'drizzle-orm/casing';
import {
  integer,
  primaryKey,
  real,
  type SQLiteColumnBuilderBase,
  type SQLiteTable,
  sqliteTable,
  text,
} from 'drizzle-orm/sqlite-core';
import { withOwnNames } from './columns.js';
import { sourceOf } from './from-drizzle.js';

interface JsonSchema {
  type?: string | readonly string[];
  anyOf?: readonly JsonSchema[];
  const?: unknown;
  enum?: readonly unknown[];
}

/** The types of value that a schema allows, such as `string` and `null`. */
function typesOf(schema: JsonSchema): string[] {
  if (schema.anyOf) {
    return schema.anyOf.flatMap(typesOf);
  }

  return schema.type === undefined ? ['any'] : [schema.type].flat();
}

function builderFor(column: string, types: ReadonlySet<string>) {
  const [type, ...others] = types;

  // Several types, lists and objects are kept as JSON.
  switch (others.length === 0 ? type : 'any') {
    case 'string':
      return text(column);
    case 'integer':
      return integer(column);
    case 'number':
      return real(column);
    case 'boolean':
      return integer(column, { mode: 'boolean' });
    default:
      return text(column, { mode: 'json' });
  }
}

function columnFor(name: string, schema: unknown): SQLiteColumnBuilderBase {
  const { jsonSchema } = (schema as Partial<StandardJSONSchemaV1>)[
    '~standard'
  ] as Partial<StandardJSONSchemaV1.Props>;

  if (!jsonSchema) {
    throw new Error(`The schema of ${name} has no JSON Schema`);
  }

  const types = new Set(
    typesOf(jsonSchema.output({ target: 'draft-2020-12' })),
  );
  const canBeNull = types.delete('null') || types.has('any');
  const builder = builderFor(toSnakeCase(name), types);

  return canBeNull ? builder : builder.notNull();
}

/**
 * The Drizzle table for what a plugin described, with a column that says whose
 * a row is. One that came from `fromDrizzle` is given back as it was.
 */
export function toDrizzle(name: string, description: Table): SQLiteTable {
  const source = sourceOf(description);

  if (source) {
    return source;
  }

  const { belongsTo, columns } = description;
  const owner = belongsTo === 'project' ? 'applicationId' : 'workspaceId';
  const builders: Record<string, SQLiteColumnBuilderBase> = {
    id: text().notNull(),
    [owner]: text(toSnakeCase(owner)).notNull(),
  };

  for (const [column, schema] of Object.entries(columns)) {
    builders[column] = columnFor(column, schema);
  }

  // A plugin can choose an id, which others may have chosen too.
  return withOwnNames(
    sqliteTable(name, builders, (table) => [
      primaryKey({ columns: [table[owner]!, table['id']!] }),
    ]),
  );
}
