import type {
  StandardJSONSchemaV1,
  StandardSchemaV1,
} from '@standard-schema/spec';
import type { Offer, Plugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

const typeSchema = z.strictObject({
  /** As JSON Schema. Left out when its library cannot say what it checks. */
  schema: z.record(z.string(), z.json()).optional(),
  /** Whether it can be left out. */
  optional: z.boolean(),
});

/** What a schema of a plugin takes or gives, as plain data. */
export type ContractType = z.infer<typeof typeSchema>;

const offerSchema = z.discriminatedUnion('kind', [
  z.strictObject({
    kind: z.enum(['query', 'action']),
    label: z.string(),
    input: typeSchema.optional(),
    output: typeSchema.optional(),
  }),
  z.strictObject({
    kind: z.literal('placeholder'),
    label: z.string(),
    accepts: typeSchema,
  }),
  z.strictObject({
    kind: z.literal('component'),
    props: z.record(z.string(), typeSchema),
  }),
  z.strictObject({
    kind: z.literal('setting'),
    label: z.string(),
    /** The label of each value. */
    values: z.record(z.string(), z.string()),
  }),
]);

export type ContractOffer = z.infer<typeof offerSchema>;

export const contractSchema = z.strictObject({
  type: z.enum(['assets', 'feature']),
  /** What others can use, by its name. */
  offers: z.record(z.string(), offerSchema),
  /** What it puts in others: the plugin, the placeholder and its key. */
  contributes: z.record(z.string(), z.json()),
  /** The names of the plugins that it needs. */
  uses: z.array(z.string()),
  /** Everything else that it says, such as its description. */
  presents: z.record(z.string(), z.json()),
});

/** What others can see of a plugin, as plain data to keep and compare. */
export type Contract = z.infer<typeof contractSchema>;

/** Only what JSON keeps, as it is read back from a file. */
function toRecord(value: object): Contract['presents'] {
  return JSON.parse(JSON.stringify(value));
}

/**
 * The JSON Schema that the library of `schema` makes, if it can. One that reads
 * its input in a way that JSON Schema has no words for may know its output.
 */
function jsonSchemaOf(schema: StandardSchemaV1, side: 'input' | 'output') {
  const { jsonSchema }: Partial<StandardJSONSchemaV1.Props> =
    schema['~standard'];

  for (const known of new Set([side, 'output'] as const)) {
    try {
      return jsonSchema?.[known]({ target: 'draft-07' });
    } catch {
      // The other side, or nothing.
    }
  }

  return undefined;
}

function isOptional(schema: StandardSchemaV1) {
  try {
    const result = schema['~standard'].validate(undefined);

    if (result instanceof Promise) {
      // Not known in time, however it ends.
      result.catch(() => undefined);

      return false;
    }

    return !result.issues;
  } catch {
    return false;
  }
}

function typeOf(
  schema: StandardSchemaV1,
  side: 'input' | 'output',
): ContractType {
  const json = jsonSchemaOf(schema, side);

  return {
    ...(json && { schema: toRecord(json) }),
    optional: isOptional(schema),
  };
}

function contractOffer(offer: Offer): ContractOffer {
  switch (offer.kind) {
    case 'query':
    case 'action':
      return {
        kind: offer.kind,
        label: offer.label,
        ...(offer.input && { input: typeOf(offer.input, 'input') }),
        ...(offer.output && { output: typeOf(offer.output, 'output') }),
      };
    case 'placeholder':
      return {
        kind: offer.kind,
        label: offer.label,
        accepts: typeOf(offer.accepts, 'input'),
      };
    case 'component':
      return {
        kind: offer.kind,
        props: Object.fromEntries(
          Object.entries(offer.props).map(([name, schema]) => [
            name,
            typeOf(schema, 'input'),
          ]),
        ),
      };
    case 'setting':
      return {
        kind: offer.kind,
        label: offer.label,
        values: Object.fromEntries(
          offer.options.map(({ value, label }) => [value, label]),
        ),
      };
  }
}

/** What others can see of `plugin`. What it keeps to itself is left out. */
export function contractOf(plugin: Plugin): Contract {
  const { type, name, author, about } = plugin;
  const presents = { name, author, about };

  if (plugin.type === 'assets') {
    return {
      type,
      offers: {},
      contributes: {},
      uses: [],
      presents: toRecord({ ...presents, icons: plugin.icons }),
    };
  }

  const { offers = {}, uses = {}, contributes = [], onboarding } = plugin;

  return {
    type,
    offers: Object.fromEntries(
      Object.entries(offers).map(([name, offer]) => [
        name,
        contractOffer(offer),
      ]),
    ),
    contributes: toRecord(
      Object.fromEntries(
        contributes.map(({ to, key, value }) => [
          `${uses[to.uses]?.name}.${to.offer}.${key}`,
          value,
        ]),
      ),
    ),
    uses: Object.values(uses)
      .map(({ name }) => name)
      .sort(),
    presents: toRecord({ ...presents, onboarding }),
  };
}
