import isEqual from 'fast-deep-equal';
import { JsonSchemaCompatibilityChecker } from 'json-schema-compatibility-checker';
import type { ContractType } from './contract.js';

type JsonSchema = NonNullable<ContractType['schema']>;

const checker = new JsonSchemaCompatibilityChecker();

/** The fields that only say something to people. */
const annotations = new Set([
  '$schema',
  '$id',
  'title',
  'description',
  'examples',
  'deprecated',
]);

/** The fields whose names were chosen by whoever wrote the schema. */
const namedByAuthor = new Set([
  'properties',
  'patternProperties',
  'dependencies',
  '$defs',
  'definitions',
]);

function mapFields(
  value: unknown,
  map: (field: string, value: unknown) => [string, unknown][],
  areNames = false,
): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => mapFields(item, map));
  }

  if (typeof value !== 'object' || value === null) {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value)
      .flatMap(([field, item]): [string, unknown][] =>
        areNames ? [[field, item]] : map(field, item),
      )
      .map(([field, item]) => [
        field,
        // A constant is a value and not a schema.
        !areNames && (field === 'const' || field === 'enum')
          ? item
          : mapFields(item, map, !areNames && namedByAuthor.has(field)),
      ]),
  );
}

function withoutAnnotations(schema: JsonSchema) {
  return mapFields(schema, (field, value) =>
    annotations.has(field) ? [] : [[field, value]],
  ) as JsonSchema;
}

/** The fields with a list whose order means nothing. */
const unordered = new Set(['required', 'enum']);

function withoutOrder(schema: JsonSchema) {
  return mapFields(schema, (field, value) => [
    [
      field,
      unordered.has(field) && Array.isArray(value)
        ? value.map((item) => JSON.stringify(item)).sort()
        : value,
    ],
  ]) as JsonSchema;
}

/** The same, but each object can have other fields too. */
export function withOtherFields(schema: JsonSchema) {
  return mapFields(schema, (field, value) =>
    field === 'additionalProperties' && value === false ? [] : [[field, value]],
  ) as JsonSchema;
}

/** The fields with choices, which say nothing about where something is. */
const choices = new Set(['anyOf', 'oneOf', 'allOf']);

/** Every pattern in a schema, with the place that it is for. */
function patternsIn(value: unknown, place = ''): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item) => patternsIn(item, place));
  }

  if (typeof value !== 'object' || value === null) {
    return [];
  }

  return Object.entries(value).flatMap(([field, item]) => {
    if (field === 'pattern' && typeof item === 'string') {
      return [`${place}: ${item}`];
    }

    return patternsIn(item, choices.has(field) ? place : `${place}/${field}`);
  });
}

/** Whether they are the same, apart from what they say and in which order. */
export function isSameSchema(one: JsonSchema, other: JsonSchema) {
  return isEqual(
    withoutOrder(withoutAnnotations(one)),
    withoutOrder(withoutAnnotations(other)),
  );
}

/** Whether everything that fits `narrow` also fits `wide`. */
export function covers(wide: JsonSchema, narrow: JsonSchema) {
  if (isSameSchema(wide, narrow)) {
    return true;
  }

  const known = new Set(patternsIn(narrow));

  // The library tries random texts to compare two patterns, so it could find
  // another answer each time.
  if (patternsIn(wide).some((pattern) => !known.has(pattern))) {
    return false;
  }

  try {
    return checker.isSubset(
      withoutAnnotations(narrow),
      withoutAnnotations(wide),
    );
  } catch {
    // Not known, so nothing can count on it.
    return false;
  }
}
