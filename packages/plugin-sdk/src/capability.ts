import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import type { FeaturePlugin } from './feature.js';
import type { PartsIn } from './find.js';
import { keySchema } from './key.js';
import { hasMark, standardSchema, text } from './utils.js';

export const querySchema = z.strictObject({
  /** What it lets someone do, such as `See notes`. */
  label: text(100),
  /** What it takes. Without it, it takes nothing. */
  input: standardSchema.optional(),
  /** What it gives back. */
  output: standardSchema,
  /** Only its own plugin can build on it. */
  internal: z.literal(true).optional(),
  /**
   * It only does something in the browser of whoever asks, such as opening a
   * dialog. No server runs it, so there is nobody to allow it to.
   */
  browser: z.literal(true).optional(),
});

/** Something that a plugin can look up. */
export type Query = z.infer<typeof querySchema>;

export const actionSchema = querySchema.extend({
  /** What it gives back. Without it, it gives nothing. */
  output: standardSchema.optional(),
});

/** Something that a plugin can do. */
export type Action = z.infer<typeof actionSchema>;

export type Capability = Query | Action;

export const capabilityRefSchema = z.strictObject({
  kind: z.enum(['query', 'action']),
  /** The name in `uses`. Without it, it is the plugin's own. */
  uses: keySchema.optional(),
  name: keySchema,
});

/** Which query or action, as plain data. */
export type CapabilityRef = z.infer<typeof capabilityRefSchema>;

type CapabilityField = 'queries' | 'actions';

/** The names of the queries or actions that `P` has. */
export type CapabilityName<
  P extends FeaturePlugin,
  Field extends CapabilityField,
> = keyof PartsIn<P, Field> & string;

/** One query or action of `P`, by its name. */
export type CapabilityOf<
  P extends FeaturePlugin,
  Field extends CapabilityField,
  Name extends CapabilityName<P, Field>,
> = Extract<PartsIn<P, Field>[Name], Capability>;

/** The names of those that are not of a kind, such as `{ browser: true }`. */
export type CapabilityNameWithout<
  P extends FeaturePlugin,
  Field extends CapabilityField,
  Kind,
> = {
  [Name in CapabilityName<P, Field>]: CapabilityOf<P, Field, Name> extends Kind
    ? never
    : Name;
}[CapabilityName<P, Field>];

/** The schema in a field, `undefined` without one, or both if it may have one. */
type SchemaIn<C, Field extends 'input' | 'output'> = C extends unknown
  ? Field extends keyof C
    ? C[Field]
    : undefined
  : never;

// These take the schema as a type parameter, so that each one of a union counts.
type Taken<Schema, None> = Schema extends StandardSchemaV1
  ? StandardSchemaV1.InferInput<Schema>
  : None;

type Given<Schema, None> = Schema extends StandardSchemaV1
  ? StandardSchemaV1.InferOutput<Schema>
  : None;

type Args<Schema> = Schema extends StandardSchemaV1
  ? undefined extends StandardSchemaV1.InferInput<Schema>
    ? [input?: StandardSchemaV1.InferInput<Schema>]
    : [input: StandardSchemaV1.InferInput<Schema>]
  : [];

export type HandlerInput<C> = Given<SchemaIn<C, 'input'>, undefined>;

export type HandlerOutput<C> = Taken<SchemaIn<C, 'output'>, void>;

/** Arguments that are right for every one of a union, or `never`. */
export type ClientArgs<C> = (
  C extends unknown
    ? (args: Args<SchemaIn<C, 'input'>>) => void
    : never
) extends (args: infer All extends readonly unknown[]) => void
  ? All
  : never;

export type CapabilityOutput<C> = Given<SchemaIn<C, 'output'>, undefined>;

// Never there when it runs. It says what a query or action takes and gives.
declare const runs: unique symbol;

/** Something that takes what `Takes` does, and gives a `Result`. */
export interface Runs<Takes, Result> {
  readonly [runs]: { takes: Takes; gives: Result };
}

/** One function for each schema of a union, as any of them could be it. */
type Takes<Schema> = Schema extends StandardSchemaV1
  ? (given: StandardSchemaV1.InferInput<Schema>) => void
  : (given: undefined) => void;

/** Chooses what an action is given, for a component that gives it nothing. */
interface GivenInput<Input, Result> {
  with(input: Input): ActionRef & Runs<(given: undefined) => void, Result>;
}

/** What `contributes` gets for a query or an action: which one it is. */
export type CapabilityHandle<
  C extends Capability,
  Kind extends CapabilityRef['kind'] = CapabilityRef['kind'],
> = CapabilityRef & { kind: Kind } & Runs<
    Takes<SchemaIn<C, 'input'>>,
    CapabilityOutput<C>
  > &
  ('action' extends Kind
    ? SchemaIn<C, 'input'> extends StandardSchemaV1
      ? GivenInput<
          StandardSchemaV1.InferInput<SchemaIn<C, 'input'>>,
          CapabilityOutput<C>
        >
      : unknown
    : unknown);

const queryRefSchema = capabilityRefSchema.extend({ kind: z.literal('query') });

/** Which query, as plain data. */
export type QueryRef = z.infer<typeof queryRefSchema>;

/** The schema of a query that takes `Given` and gives a `Result`. */
export interface QueryRefSchema<Given, Result>
  extends z.ZodType<
    QueryRef,
    QueryRef & Runs<(given: Given) => void, Result>
  > {}

/**
 * What a placeholder accepts to have a query answer it. The host runs the query
 * with what `input` says, and gets what `output` says.
 */
export function answeredBy<
  Output extends StandardSchemaV1,
  Input extends StandardSchemaV1 | undefined = undefined,
>(
  // Only their types are used. The query checks what it gets and gives.
  _expected: { input?: Input; output: Output },
): QueryRefSchema<
  Given<Input, undefined>,
  StandardSchemaV1.InferInput<Output>
> {
  return queryRefSchema as unknown as QueryRefSchema<
    Given<Input, undefined>,
    StandardSchemaV1.InferInput<Output>
  >;
}

const actionRefSchema = capabilityRefSchema.extend({
  kind: z.literal('action'),
  /** What it is given, by whoever chose it. */
  input: z.json().optional(),
});

/** Which action, as plain data. */
export type ActionRef = z.infer<typeof actionRefSchema>;

/** What `contributes` gets for an action. `fail` refuses a wrong input. */
export function actionHandle(
  { input }: Action,
  ref: CapabilityRef,
  fail: (...path: string[]) => never,
) {
  function given(value: unknown) {
    const { data, error } = actionRefSchema.safeParse({ ...ref, input: value });
    const result = input?.['~standard'].validate(value);

    // The server checks it again, so what the schema makes of it is not kept.
    if (error || !result || result instanceof Promise || result.issues) {
      return fail('input');
    }

    return data;
  }

  // Left out of the reference, which has to stay plain data.
  return Object.defineProperty({ ...ref }, 'with', { value: given });
}

/** The schema of a prop that does an action. A view gets a function for it. */
export interface ActionRefSchema
  extends z.ZodType<
    () => Promise<void>,
    ActionRef & Runs<(given: undefined) => void, unknown>
  > {}

// Shared by every copy of the SDK, as plugins can be on different versions.
const actionMark = Symbol.for('@texivora/plugin-sdk/does-action');

/**
 * A prop of a component that does an action, such as `onPress`. Whoever uses
 * the component chooses which one, as long as that needs no input.
 */
export function doneBy(): ActionRefSchema {
  return Object.assign(actionRefSchema.clone(), {
    [actionMark]: true,
  }) as unknown as ActionRefSchema;
}

/** Whether a prop does an action, also when it can be left out. */
export function doesAction(schema: object) {
  return hasMark(schema, actionMark);
}

/** Every query or every action of a plugin. */
export function capabilitiesOf(
  { queries = {}, actions = {} }: FeaturePlugin,
  kind: CapabilityRef['kind'],
): ReadonlyMap<string, Capability> {
  return new Map(Object.entries(kind === 'query' ? queries : actions));
}

/** The value as `schema` reads it. `fail` makes the error if it does not fit. */
export async function validateValue(
  schema: StandardSchemaV1,
  value: unknown,
  fail: (property: string | undefined, cause: unknown) => Error,
): Promise<unknown> {
  let result: StandardSchemaV1.Result<unknown>;

  try {
    result = await schema['~standard'].validate(value);
  } catch (error) {
    throw fail(undefined, error);
  }

  if (result.issues) {
    const path = result.issues[0]?.path?.map((part) =>
      String(typeof part === 'object' ? part.key : part),
    );

    throw fail(path?.join('.') || undefined, result.issues);
  }

  return result.value;
}
