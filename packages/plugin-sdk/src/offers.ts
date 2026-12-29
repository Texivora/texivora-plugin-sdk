import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import type { Fact } from './about.js';
import {
  type Action,
  actionSchema,
  type Query,
  querySchema,
} from './capability.js';
import { type Component, componentSchema } from './components.js';
import { keySchema } from './key.js';
import { packageFile, standardSchema, text } from './utils.js';

const settingOptionSchema = z.strictObject({
  /** What the setting becomes, such as `dark`. */
  value: z.string().regex(/^[a-z0-9][a-z0-9-]{0,39}$/i),
  /** What people see, such as `Dark`. */
  label: text(40),
});

/** Whether no two of these have the same value. */
function haveOwnValues(options: readonly { value: string }[]) {
  return new Set(options.map(({ value }) => value)).size === options.length;
}

const settingSchema = z.strictObject({
  kind: z.literal('setting'),
  /** What people see, such as `Color scheme`. */
  label: text(40),
  options: z.array(settingOptionSchema).min(1).refine(haveOwnValues).readonly(),
});

type SettingOption = z.infer<typeof settingOptionSchema>;

/** A value that a plugin owns and that others can change. */
export type Setting<Value extends string = string> = Omit<
  z.infer<typeof settingSchema>,
  'options'
> & { options: readonly Readonly<SettingOption & { value: Value }>[] };

const placeholderSchema = z.strictObject({
  kind: z.literal('placeholder'),
  /** What people read above what is in it, such as `What elements can do`. */
  label: text(100),
  /**
   * What can go in it: a schema of an object of plain data. It has to check
   * without waiting, and to give the same result for its own output.
   */
  accepts: standardSchema as z.ZodType<StandardSchemaV1<object>>,
  /** How the plugin that puts something in it presents that to people. */
  describe: z
    .custom<(value: never) => Fact>((value) => typeof value === 'function')
    .optional(),
});

type AnyPlaceholder = z.infer<typeof placeholderSchema>;

/** A named spot that other plugins put things in. */
export type Placeholder<
  Accepts extends StandardSchemaV1<object> = AnyPlaceholder['accepts'],
> = Omit<AnyPlaceholder, 'accepts' | 'describe'> & {
  accepts: Accepts;
  // Read from a method, so that one for a certain value is a placeholder too.
  describe?:
    | { of(value: StandardSchemaV1.InferOutput<Accepts>): Fact }['of']
    | undefined;
};

/** What a plugin has for others to build on. */
export type Offer = Setting | Placeholder | Component | Query | Action;

export const offersSchema = z.record(
  keySchema,
  z.discriminatedUnion('kind', [
    settingSchema,
    placeholderSchema,
    componentSchema,
    querySchema,
    actionSchema,
  ]),
);

/** A setting for a plugin to offer. Others choose which of its values to use. */
export function setting<const Value extends string>({
  label,
  options,
}: {
  label: string;
  options: readonly { value: Value; label: string }[];
}): Setting<Value> {
  return { kind: 'setting', label, options };
}

/** A placeholder for a plugin to offer. Others put in it what it accepts. */
export function placeholder<Accepts extends StandardSchemaV1<object>>(
  fields: Omit<Placeholder<Accepts>, 'kind'>,
): Placeholder<Accepts> {
  return { kind: 'placeholder', ...fields };
}

/** Something that a used plugin offers, by the names its user has for both. */
export const offerRefSchema = z.strictObject({
  /** The name in `uses`. */
  uses: keySchema,
  /** The name in the `offers` of that plugin. */
  offer: keySchema,
});

export type OfferRef = z.infer<typeof offerRefSchema>;

/**
 * What a setting's `cycle` returns, for a placeholder to accept. It says which
 * setting changes and never how, so it adds no code of its own.
 */
export const settingChangeSchema = z.strictObject({
  type: z.literal('cycle'),
  setting: offerRefSchema,
  /** The values it chooses, in the order it goes through them. */
  options: z
    .array(
      settingOptionSchema.extend({
        /**
         * The import specifier of its icon, an SVG file, to show while the
         * option is chosen.
         */
        icon: packageFile(/\.svg$/i).optional(),
      }),
    )
    .min(1)
    .refine(haveOwnValues)
    .readonly(),
});

export type SettingChange = z.infer<typeof settingChangeSchema>;
