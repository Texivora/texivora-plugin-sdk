import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { InvalidInputError } from './errors/invalid-input.js';
import { InvalidOutputError } from './errors/invalid-output.js';
import type { FeaturePlugin } from './feature.js';
import { keySchema } from './key.js';
import { type Strict, standardSchema, text } from './utils.js';

export const querySchema = z.strictObject({
  kind: z.literal('query'),
  /** What it lets someone do, such as `See notes`. */
  label: text(100),
  /** What it takes. Without it, it takes nothing. */
  input: standardSchema.optional(),
  /** What it gives back. */
  output: standardSchema,
});

/** Something that a plugin can look up. */
export type Query = z.infer<typeof querySchema>;

export const actionSchema = querySchema.extend({
  kind: z.literal('action'),
  /** What it gives back. Without it, it gives nothing. */
  output: standardSchema.optional(),
});

/** Something that a plugin can do. */
export type Action = z.infer<typeof actionSchema>;

export type Capability = Query | Action;

/** The same fields. Checking a plugin trims a label, so it is any text. */
type Labelled<Fields> = {
  [Key in keyof Fields]: Key extends 'label' ? string : Fields[Key];
};

/** A query for a plugin to have. It is a permission of its own. */
export function query<const Fields extends Omit<Query, 'kind'>>(
  fields: Fields & Strict<Fields, Omit<Query, 'kind'>>,
): Labelled<Fields> & { kind: 'query' } {
  return { ...fields, kind: 'query' } as Labelled<Fields> & { kind: 'query' };
}

/** An action for a plugin to have. It is a permission of its own. */
export function action<const Fields extends Omit<Action, 'kind'>>(
  fields: Fields & Strict<Fields, Omit<Action, 'kind'>>,
): Labelled<Fields> & { kind: 'action' } {
  return { ...fields, kind: 'action' } as Labelled<Fields> & {
    kind: 'action';
  };
}

export const capabilityRefSchema = z.strictObject({
  kind: z.enum(['query', 'action']),
  /** The name in `uses`. Without it, it is the plugin's own. */
  uses: keySchema.optional(),
  name: keySchema,
});

/** Which query or action, as plain data. */
export type CapabilityRef = z.infer<typeof capabilityRefSchema>;

type CapabilityKinds = { queries: Query; actions: Action };

/** What `P` has in a field, or nothing. */
type In<P extends FeaturePlugin, Field extends keyof FeaturePlugin> = [
  NonNullable<P[Field]>,
] extends [never]
  ? Record<never, never>
  : NonNullable<P[Field]>;

/** Everything that `P` offers, and what it keeps to itself of this kind. */
export type Declared<
  P extends FeaturePlugin,
  K extends keyof CapabilityKinds,
> = In<P, 'offers'> & In<P, K>;

/** The names in `Things` that are, or can be, of this kind. */
type NamesOf<Things, Kind> = {
  [Name in keyof Things]: [Extract<Things[Name], Kind>] extends [never]
    ? never
    : Name;
}[keyof Things] &
  string;

type Named<Things, Name, Kind> = Name extends keyof Things
  ? Extract<Things[Name], Kind>
  : never;

/** The names of the queries or actions that `P` has, offered or its own. */
export type CapabilityName<
  P extends FeaturePlugin,
  K extends keyof CapabilityKinds,
> =
  | NamesOf<In<P, 'offers'>, CapabilityKinds[K]>
  | NamesOf<In<P, K>, CapabilityKinds[K]>;

/** The names in `Things` that are written out, rather than any text. */
type ExactNames<Things> = string extends keyof Things ? never : keyof Things;

/**
 * One query or action of `P`, by its name. A plugin uses a name once, so where
 * it is written out is the one it means.
 */
export type CapabilityOf<
  P extends FeaturePlugin,
  K extends keyof CapabilityKinds,
  Name extends CapabilityName<P, K>,
> =
  Name extends ExactNames<In<P, K>>
    ? Named<In<P, K>, Name, CapabilityKinds[K]>
    : Name extends ExactNames<In<P, 'offers'>>
      ? Named<In<P, 'offers'>, Name, CapabilityKinds[K]>
      :
          | Named<In<P, 'offers'>, Name, CapabilityKinds[K]>
          | Named<In<P, K>, Name, CapabilityKinds[K]>;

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
  ? unknown extends StandardSchemaV1.InferInput<Schema>
    ? [input?: unknown]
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

/** What `contributes` gets for a query or an action: which one it is. */
export type CapabilityHandle<C extends Capability> = CapabilityRef & {
  kind: C['kind'];
} & Runs<Takes<SchemaIn<C, 'input'>>, CapabilityOutput<C>>;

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

/** Every query or every action of a plugin, offered or its own. */
export function capabilitiesOf(
  { offers, queries, actions }: FeaturePlugin,
  kind: Capability['kind'],
) {
  return new Map(
    Object.entries({ ...offers, ...queries, ...actions }).flatMap(
      ([name, offer]): [string, Capability][] =>
        (offer.kind === 'query' || offer.kind === 'action') &&
        offer.kind === kind
          ? [[name, offer]]
          : [],
    ),
  );
}

export async function validateValue(
  schema: StandardSchemaV1,
  value: unknown,
  code: 'invalid_input' | 'invalid_output',
): Promise<unknown> {
  const error =
    code === 'invalid_input' ? InvalidInputError : InvalidOutputError;

  try {
    const result = await schema['~standard'].validate(value);

    if (result.issues) {
      throw new error();
    }

    return result.value;
  } catch {
    throw new error();
  }
}
