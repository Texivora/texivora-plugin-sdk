import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';

/** A text that people read, without spaces around it. */
export function text(maximum: number) {
  return z.string().trim().min(1).max(maximum);
}

/** An address that people can open to read more. */
export function httpsUrl(error?: string) {
  return z
    .url({ protocol: /^https$/, ...(error && { error }) })
    .trim()
    .max(500);
}

/** A schema of any library that follows Standard Schema v1. */
export const standardSchema = z.custom<StandardSchemaV1>((value) => {
  const standard = (value as StandardSchemaV1 | undefined)?.['~standard'];

  return standard?.version === 1 && typeof standard.validate === 'function';
});

const packagePath =
  /^(?:\.\/|@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*\/|[a-z0-9][\w.-]*\/)(?:\w[\w.-]*\/)*\w[\w.-]*$/i;

/**
 * Where a file is, as an import specifier: `./icons.json` in the plugin's own
 * package, or `@scope/package/icons.json` in one it depends on. Parent
 * directories, absolute paths and web addresses are refused.
 */
export function packageFile(extension: RegExp) {
  return z.string().max(200).regex(packagePath).regex(extension);
}

/** Whether a schema has a mark of the SDK, also when it is optional. */
export function hasMark(schema: object, mark: symbol): boolean {
  return markOf(schema, mark) !== undefined;
}

/** What a schema was marked with, also when it can be left out. */
export function markOf(schema: object, mark: symbol): unknown {
  if (mark in schema) {
    return (schema as Record<symbol, unknown>)[mark];
  }

  return 'unwrap' in schema && typeof schema.unwrap === 'function'
    ? markOf(schema.unwrap() as object, mark)
    : undefined;
}

/** Where the field is that an issue is about. */
export function issuePath(issue: z.core.$ZodIssue | undefined) {
  const field =
    issue?.code === 'unrecognized_keys' ? issue.keys.slice(0, 1) : [];

  return [...(issue?.path ?? []), ...field];
}

/** The path of the field an issue is about, never its value. */
export function issueProperty(issue: z.core.$ZodIssue | undefined) {
  return issuePath(issue).map(String).join('.');
}

/** Whether a value is an object with fields, rather than a list. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlain(value: unknown): value is object {
  if (Array.isArray(value)) {
    return true;
  }

  const prototype: unknown = isRecord(value)
    ? Object.getPrototypeOf(value)
    : undefined;

  return prototype === null || prototype === Object.prototype;
}

/**
 * Freezes plain data and everything in it. Anything else, such as a schema,
 * belongs to its library, which may still change it.
 */
export function freezeDeep(value: unknown) {
  if (isPlain(value)) {
    Object.values(value).forEach(freezeDeep);
    Object.freeze(value);
  }
}

type Keys<Shape> = Shape extends unknown ? keyof Shape : never;
type At<Shape, Key> = Shape extends unknown
  ? Key extends keyof Shape
    ? Shape[Key]
    : never
  : never;
type Leaf =
  | StandardSchemaV1
  // A plugin that is defined already, as in `uses`.
  | { withEdits(edits: never): unknown }
  | readonly unknown[]
  | string
  | number
  | boolean
  | undefined;

/**
 * `T` with every field `Shape` does not have turned into `never`. A generic
 * parameter that only extends a type takes any extra field, at every depth.
 */
export type Strict<T, Shape> = T extends Leaf
  ? T
  : {
      [Key in keyof T]: Key extends Keys<Shape>
        ? Strict<T[Key], NonNullable<At<Shape, Key>>>
        : never;
    };
