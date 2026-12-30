import type {
  StandardJSONSchemaV1,
  StandardSchemaV1,
} from '@standard-schema/spec';
import type {
  Action,
  Component,
  Placeholder,
  Plugin,
  Query,
  Setting,
} from '@texivora/plugin-sdk';
import { uiPart } from '@texivora/plugin-sdk';
import { z } from 'zod';

const typeSchema = z.strictObject({
  /** As JSON Schema. Left out when its library cannot say what it checks. */
  schema: z.record(z.string(), z.json()).optional(),
  /** Whether it can be left out. */
  optional: z.boolean(),
});

/** What a schema of a plugin takes or gives, as plain data. */
export type ContractType = z.infer<typeof typeSchema>;

const capabilitySchema = z.strictObject({
  label: z.string(),
  input: typeSchema.optional(),
  output: typeSchema.optional(),
});

const componentSchema = z.strictObject({
  props: z.record(z.string(), typeSchema),
  /** The names of what others can style. */
  parts: z.array(z.string()).optional(),
  /** Whether other things go inside it. */
  children: z.literal(true).optional(),
});

const placeholderSchema = z.strictObject({
  label: z.string(),
  accepts: typeSchema,
});

const settingSchema = z.strictObject({
  label: z.string(),
  /** In the order that a host shows them. */
  options: z.array(z.strictObject({ value: z.string(), label: z.string() })),
});

export const contractSchema = z.strictObject({
  type: z.enum(['assets', 'feature', 'ui']),
  queries: z.record(z.string(), capabilitySchema),
  actions: z.record(z.string(), capabilitySchema),
  components: z.record(z.string(), componentSchema),
  placeholders: z.record(z.string(), placeholderSchema),
  settings: z.record(z.string(), settingSchema),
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

/** The JSON Schema that the library of `schema` makes, if it can. */
function jsonSchemaOf(schema: StandardSchemaV1, side: 'input' | 'output') {
  const { jsonSchema }: Partial<StandardJSONSchemaV1.Props> =
    schema['~standard'];

  try {
    return jsonSchema?.[side]({ target: 'draft-07' });
  } catch {
    // It has a part that JSON Schema has no words for.
    return undefined;
  }
}

/** Whether it takes nothing, or can give nothing. A default never does. */
function isOptional(schema: StandardSchemaV1, side: 'input' | 'output') {
  try {
    const result = schema['~standard'].validate(undefined);

    if (result instanceof Promise) {
      // Not known in time, however it ends.
      result.catch(() => undefined);

      return false;
    }

    return !result.issues && (side === 'input' || result.value === undefined);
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
    optional: isOptional(schema, side),
  };
}

/** Each of these that others can use, as `describe` says it. */
function sharedParts<Part extends object, Described>(
  parts: Readonly<Record<string, Part>> = {},
  describe: (part: Part) => Described,
) {
  return Object.fromEntries(
    Object.entries(parts)
      .filter(([, part]) => !('internal' in part && part.internal))
      .map(([name, part]) => [name, describe(part)]),
  );
}

function capability({ label, input, output }: Query | Action) {
  return {
    label,
    ...(input && { input: typeOf(input, 'input') }),
    ...(output && { output: typeOf(output, 'output') }),
  };
}

function component({ props = {}, parts, children }: Component) {
  return {
    ...(parts && { parts: [...parts].sort() }),
    ...(children && { children }),
    props: Object.fromEntries(
      Object.entries(props).map(([name, schema]) => [
        name,
        typeOf(schema, 'input'),
      ]),
    ),
  };
}

function placeholder({ label, accepts }: Placeholder) {
  return { label, accepts: typeOf(accepts, 'input') };
}

function setting({ label, options }: Setting) {
  return {
    label,
    options: options.map(({ value, label }) => ({ value, label })),
  };
}

/**
 * Keeps each value by its name. Only a second one with the same name gets what
 * tells it apart, so that adding it renames nothing.
 */
function byName<T>(items: readonly { name: string; key: string; value: T }[]) {
  const found = new Map<string, T>();

  for (const { name, key, value } of items) {
    found.set(found.has(name) ? `${name} (${key})` : name, value);
  }

  return found;
}

function namesOfUsed(uses: Readonly<Record<string, { name: string }>> = {}) {
  const used = Object.entries(uses).map(([key, { name }]) => ({
    name,
    key,
    value: key,
  }));

  return [...byName(used).keys()].sort();
}

/** What others can see of `plugin`. What is internal is left out. */
export function contractOf(plugin: Plugin): Contract {
  const { type, name, author, about } = plugin;
  const presents = { name, author, about };

  const nothing = {
    type,
    queries: {},
    actions: {},
    components: {},
    placeholders: {},
    settings: {},
    contributes: {},
    uses: [],
  };

  if (plugin.type === 'assets') {
    return {
      ...nothing,
      presents: toRecord({ ...presents, icons: plugin.icons }),
    };
  }

  if (plugin.type === 'ui') {
    return {
      ...nothing,
      components: { [uiPart]: component(plugin) },
      uses: namesOfUsed(plugin.uses),
      presents: toRecord({ ...presents, render: plugin.render }),
    };
  }

  const { uses = {}, contributes = [], onboarding } = plugin;

  return {
    type,
    queries: sharedParts(plugin.queries, capability),
    actions: sharedParts(plugin.actions, capability),
    components: sharedParts(plugin.components, component),
    placeholders: sharedParts(plugin.placeholders, placeholder),
    settings: sharedParts(plugin.settings, setting),
    contributes: toRecord(
      Object.fromEntries(
        byName(
          contributes.map(({ to, key, needs, value }) => ({
            name: `${uses[to.uses]?.name}.${to.name}.${key}`,
            key: to.uses,
            value: { ...(needs && { needs }), value },
          })),
        ),
      ),
    ),
    uses: namesOfUsed(uses),
    presents: toRecord({ ...presents, onboarding }),
  };
}
