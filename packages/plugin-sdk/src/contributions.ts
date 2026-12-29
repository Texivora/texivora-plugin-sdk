import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import type { FeaturePlugin } from './feature.js';
import {
  keySchema,
  type Offer,
  offerRefSchema,
  type Placeholder,
  type Setting,
  type SettingChange,
} from './offers.js';
import { issueProperty } from './utils.js';

const contributionSchema = z.strictObject({
  /** The placeholder it goes in. */
  to: offerRefSchema,
  /** A name of the plugin's own, once for each placeholder. */
  key: keySchema,
  /** What the placeholder accepted. */
  value: z.unknown(),
});

/** What a plugin puts in a placeholder of a plugin that it uses. */
export type Contribution = z.infer<typeof contributionSchema>;

/** The plugins that a plugin builds on, by names of its own. */
export type UsedPlugins = Readonly<Record<string, FeaturePlugin>>;

type PlaceholderHandle<Accepts extends StandardSchemaV1> = {
  /** Puts something in it, under a name of the plugin's own. */
  add(
    contribution: { key: string } & StandardSchemaV1.InferInput<Accepts>,
  ): Contribution;
};

type SettingHandle<Value extends string> = {
  /** Goes to the next of these values each time, in this order. */
  cycle(
    values: readonly (Value | { value: Value; icon?: string })[],
  ): SettingChange;
};

type Handle<O> =
  O extends Placeholder<infer Accepts>
    ? PlaceholderHandle<Accepts>
    : O extends Setting<infer Value>
      ? SettingHandle<Value>
      : never;

/** What `contributes` is given: everything that the used plugins offer. */
export type Handles<Uses> = {
  readonly [Name in keyof Uses]: Uses[Name] extends { offers: infer Offers }
    ? { readonly [Key in keyof Offers]: Handle<Offers[Key]> }
    : Record<never, never>;
};

// Shared by every copy of the SDK, as plugins can be on different versions.
const definedMark = Symbol.for('@texivora/plugin-sdk/defined');

/** Marks a plugin as defined. A copy of it does not have the mark. */
export function markDefined(plugin: object) {
  Object.defineProperty(plugin, definedMark, { value: true });
}

export const usesSchema = z.record(
  keySchema,
  z.custom<FeaturePlugin>(
    (value) =>
      typeof value === 'object' &&
      value !== null &&
      Object.hasOwn(value, definedMark) &&
      (value as FeaturePlugin).type === 'feature',
  ),
);

function refuse(...path: (string | number)[]): never {
  throw new InvalidPluginError({ property: path.join('.') });
}

function handleOf(offer: Offer, to: Contribution['to']) {
  if (offer.kind === 'placeholder') {
    return {
      add: ({ key, ...value }: { key: string }): Contribution => ({
        to,
        key,
        value,
      }),
    };
  }

  return {
    cycle: (
      values: readonly (string | { value: string; icon?: string })[],
    ): SettingChange => ({
      type: 'cycle',
      setting: to,
      options: values.map((item) => {
        const { value, ...icon } =
          typeof item === 'string' ? { value: item } : item;
        const option = offer.options.find((known) => known.value === value);

        return option
          ? { ...option, ...icon }
          : refuse('contributes', to.uses, to.offer, value);
      }),
    }),
  };
}

function handlesOf(uses: UsedPlugins) {
  return Object.fromEntries(
    Object.entries(uses).map(([name, { offers = {} }]) => [
      name,
      Object.fromEntries(
        Object.entries(offers).map(([key, offer]) => [
          key,
          handleOf(offer, { uses: name, offer: key }),
        ]),
      ),
    ]),
  );
}

function offerOf(uses: UsedPlugins, ref: Contribution['to']) {
  const offers = Object.hasOwn(uses, ref.uses) && uses[ref.uses]?.offers;

  return offers && Object.hasOwn(offers, ref.offer)
    ? offers[ref.offer]
    : undefined;
}

/**
 * What a plugin contributes, checked by the placeholders it goes in. It is a
 * function of what the used plugins offer when it is written, and a list once
 * it is defined.
 */
export function checkContributions(
  contributes: unknown,
  uses: UsedPlugins = {},
): readonly Contribution[] {
  const listed = z
    .array(contributionSchema)
    .safeParse(
      typeof contributes === 'function'
        ? contributes(handlesOf(uses))
        : contributes,
    );

  if (!listed.success) {
    return refuse('contributes', issueProperty(listed.error.issues[0]));
  }

  const seen = new Set<string>();

  return listed.data.map(({ to, key, value }, index) => {
    const offer = offerOf(uses, to);

    if (offer?.kind !== 'placeholder') {
      return refuse('contributes', index, 'to');
    }

    const place = `${to.uses}.${to.offer}.${key}`;

    if (seen.has(place)) {
      return refuse('contributes', index, 'key');
    }

    seen.add(place);
    const result = offer.accepts['~standard'].validate(value);

    if (result instanceof Promise) {
      return refuse('uses', to.uses, 'offers', to.offer, 'accepts');
    }

    if (result.issues) {
      const path = (result.issues[0]?.path ?? []).map((part) =>
        String(typeof part === 'object' ? part.key : part),
      );

      return refuse('contributes', index, 'value', ...path);
    }

    return { to, key, value: result.value };
  });
}

/** Everything that `plugin` puts in one placeholder of `owner`, in order. */
export function contributionsTo<
  Owner extends FeaturePlugin & { offers: Readonly<Record<string, Offer>> },
  Name extends keyof Owner['offers'] & string,
>(plugin: FeaturePlugin, owner: Owner, name: Name) {
  return (plugin.contributes ?? [])
    .filter(
      ({ to }) =>
        to.offer === name &&
        plugin.uses?.[to.uses] === (owner as FeaturePlugin),
    )
    .map(({ key, value }) => ({
      key,
      // Checked by this placeholder when the plugin was defined.
      value: value as Owner['offers'][Name] extends Placeholder<infer Accepts>
        ? StandardSchemaV1.InferOutput<Accepts>
        : never,
    }));
}

/** Whether a change of `plugin` is of this setting of `owner`. */
export function changesSetting<
  Owner extends FeaturePlugin & { offers: Readonly<Record<string, Offer>> },
>(
  plugin: FeaturePlugin,
  { setting: { uses, offer } }: SettingChange,
  owner: Owner,
  name: keyof Owner['offers'] & string,
) {
  return offer === name && plugin.uses?.[uses] === (owner as FeaturePlugin);
}
