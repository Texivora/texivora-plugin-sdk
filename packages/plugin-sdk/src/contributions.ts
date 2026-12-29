import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import {
  type Capability,
  type CapabilityHandle,
  type CapabilityRef,
  capabilityRefSchema,
} from './capability.js';
import {
  type Component,
  type ComponentHandle,
  componentHandle,
} from './components.js';
import type { FeaturePlugin } from './feature.js';
import { everythingOf, find } from './find.js';
import { keySchema } from './key.js';
import {
  type Offer,
  offerRefSchema,
  type Placeholder,
  type Setting,
  type SettingChange,
  settingChangeSchema,
} from './offers.js';
import type { PluginMethods } from './plugin.js';
import { refuse } from './refusal.js';
import { isRecord, issuePath } from './utils.js';

const contributionSchema = z.strictObject({
  /** The placeholder it goes in. */
  to: offerRefSchema,
  /** A name of the plugin's own, once for each placeholder. */
  key: keySchema,
  /**
   * The query or action that it is for. A host leaves it out for someone who
   * cannot use that.
   */
  needs: capabilityRefSchema.optional(),
  /** What the placeholder accepted. */
  value: z.custom<object>(isRecord),
});

/** What `cycle` takes. The labels come from the setting. */
const cycleSchema = z.array(
  z.union([
    z.string(),
    z.strictObject({ value: z.string(), icon: z.string().optional() }),
  ]),
);

/** What a plugin puts in a placeholder of a plugin that it uses. */
export type Contribution = z.infer<typeof contributionSchema>;

/** A feature that is defined already. */
type UsedPlugin = FeaturePlugin & PluginMethods;

/** The plugins that a plugin builds on, by names of its own. */
export type UsedPlugins = Readonly<Record<string, UsedPlugin>>;

type PlaceholderHandle<Accepts extends StandardSchemaV1<object>> = {
  /** Puts something in it, under a name of the plugin's own. */
  add(
    contribution: {
      key: string;
      /** The query or action that it is for. */
      needs?: CapabilityRef | undefined;
    } & StandardSchemaV1.InferInput<Accepts>,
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
      : O extends Component<infer Props>
        ? ComponentHandle<Props>
        : O extends Capability
          ? CapabilityHandle<O>
          : never;

/** What `contributes` is given: everything that the used plugins offer. */
export type Handles<Uses> = {
  readonly [Name in keyof Uses]: Uses[Name] extends { offers: infer Offers }
    ? { readonly [Key in keyof Offers]: Handle<Offers[Key]> }
    : Record<never, never>;
};

/** The components, queries and actions in `Fields`. */
type UsableHandles<Fields> = {
  readonly [Key in keyof Fields as Fields[Key] extends Component | Capability
    ? Key
    : never]: Handle<Fields[Key]>;
};

/** The plugin's own components, queries and actions, offered or not. */
export type OwnHandles<
  Offers,
  Components,
  Queries = Record<never, never>,
  Actions = Record<never, never>,
> = UsableHandles<Offers> &
  UsableHandles<Components> &
  UsableHandles<Queries> &
  UsableHandles<Actions>;

// Shared by every copy of the SDK, as plugins can be on different versions.
const definedMark = Symbol.for('@texivora/plugin-sdk/defined');

/** What tells one defined plugin from another. A copy of it has none. */
export function identityOf(plugin: object | undefined): unknown {
  return plugin && Object.getOwnPropertyDescriptor(plugin, definedMark)?.value;
}

/**
 * Marks a plugin as defined. An edited plugin has the identity of the one it
 * was, so what others put in it stays.
 */
export function markDefined(plugin: object, identity: unknown = {}) {
  Object.defineProperty(plugin, definedMark, { value: identity });
}

/** Whether they are one plugin, also when either was edited since. */
export function isSamePlugin(one: object | undefined, other: object) {
  const identity = identityOf(one);

  return identity !== undefined && identity === identityOf(other);
}

export const usesSchema = z
  .record(
    keySchema,
    z.custom<UsedPlugin>(
      (value) =>
        typeof value === 'object' &&
        value !== null &&
        identityOf(value) !== undefined &&
        (value as FeaturePlugin).type === 'feature',
    ),
  )
  // One name for each, so that a key is used once for each placeholder.
  .refine((uses) => {
    const plugins = Object.values(uses).map(identityOf);

    return new Set(plugins).size === plugins.length;
  });

/** What a plugin has itself that `contributes` can use. */
type OwnFields = Pick<
  FeaturePlugin,
  'offers' | 'components' | 'queries' | 'actions'
>;

function handleOf(offer: Offer, to: Contribution['to']) {
  if (offer.kind === 'placeholder') {
    return {
      add: ({
        key,
        needs,
        ...value
      }: Pick<Contribution, 'key' | 'needs'>): Contribution => ({
        to,
        key,
        ...(needs !== undefined && { needs }),
        value,
      }),
    };
  }

  if (offer.kind === 'component') {
    return componentHandle(offer, { uses: to.uses, name: to.offer });
  }

  if (offer.kind === 'query' || offer.kind === 'action') {
    return { kind: offer.kind, uses: to.uses, name: to.offer };
  }

  return {
    cycle: (values: unknown): SettingChange => {
      const listed = cycleSchema.safeParse(values);

      if (!listed.success) {
        return refuse(
          'contributes',
          to.uses,
          to.offer,
          'options',
          ...issuePath(listed.error.issues[0]),
        );
      }

      const change = settingChangeSchema.safeParse({
        type: 'cycle',
        setting: to,
        options: listed.data.map((item, index) => {
          const { value, ...icon } =
            typeof item === 'string' ? { value: item } : item;
          const option = offer.options.find((known) => known.value === value);

          return option
            ? { ...option, ...icon }
            : refuse(
                'contributes',
                to.uses,
                to.offer,
                'options',
                index,
                'value',
              );
        }),
      });

      return change.success
        ? change.data
        : refuse(
            'contributes',
            to.uses,
            to.offer,
            ...issuePath(change.error.issues[0]),
          );
    },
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

function ownHandlesOf(own: OwnFields) {
  return Object.fromEntries(
    Object.entries(everythingOf(own)).flatMap(
      ([name, thing]): [string, unknown][] => {
        switch (thing.kind) {
          case 'component':
            return [[name, componentHandle(thing, { name })]];
          case 'query':
          case 'action':
            return [[name, { kind: thing.kind, name }]];
          default:
            return [];
        }
      },
    ),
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
  plugin: FeaturePlugin,
): readonly Contribution[] {
  const { uses = {} } = plugin;
  const listed = z
    .array(contributionSchema)
    .safeParse(
      typeof contributes === 'function'
        ? contributes(handlesOf(uses), ownHandlesOf(plugin))
        : contributes,
    );

  if (!listed.success) {
    return refuse('contributes', ...issuePath(listed.error.issues[0]));
  }

  const seen = new Set<string>();

  return listed.data.map(({ to, key, needs, value }, index) => {
    const offer = offerOf(uses, to);

    if (offer?.kind !== 'placeholder') {
      return refuse('contributes', index, 'to');
    }

    const place = `${to.uses}.${to.offer}.${key}`;

    if (seen.has(place)) {
      return refuse('contributes', index, 'key');
    }

    seen.add(place);

    if (needs && find(plugin, needs)?.found.kind !== needs.kind) {
      return refuse('contributes', index, 'needs');
    }

    const result = offer.accepts['~standard'].validate(value);

    if (result instanceof Promise) {
      // Refused either way, so how it ends does not matter.
      result.catch(() => undefined);

      return refuse('uses', to.uses, 'offers', to.offer, 'accepts');
    }

    if (result.issues) {
      const path = (result.issues[0]?.path ?? []).map((part) =>
        String(typeof part === 'object' ? part.key : part),
      );

      return refuse('contributes', index, 'value', ...path);
    }

    return { to, key, ...(needs && { needs }), value: result.value };
  });
}

/** What a plugin offers, also when only running it tells whether it does. */
type OffersOf<Owner extends FeaturePlugin> = NonNullable<Owner['offers']>;

/** The names of what `Owner` offers of one kind. */
type OfferName<Owner extends FeaturePlugin, Kind extends Offer> = {
  [Name in keyof OffersOf<Owner> & string]: Extract<
    OffersOf<Owner>[Name],
    Kind
  > extends never
    ? never
    : Name;
}[keyof OffersOf<Owner> & string];

type Accepted<O> =
  O extends Placeholder<infer Accepts>
    ? StandardSchemaV1.InferOutput<Accepts>
    : never;

/** The names of the placeholders that `Owner` offers. */
export type PlaceholderName<Owner extends FeaturePlugin> = OfferName<
  Owner,
  Placeholder
>;

/** Everything that `plugin` puts in one placeholder of `owner`, in order. */
export function contributionsTo<
  Owner extends FeaturePlugin,
  Name extends PlaceholderName<Owner>,
>(plugin: FeaturePlugin, owner: Owner, name: Name) {
  return (plugin.contributes ?? [])
    .filter(
      ({ to }) =>
        to.offer === name && isSamePlugin(plugin.uses?.[to.uses], owner),
    )
    .map(({ key, needs, value }) => ({
      key,
      ...(needs && { needs }),
      // Checked by this placeholder when the plugin was defined.
      value: value as Accepted<OffersOf<Owner>[Name]>,
    }));
}

/**
 * Whether a change of `plugin` is of this setting of `owner`, to values that
 * the setting has.
 */
export function changesSetting<Owner extends FeaturePlugin>(
  plugin: FeaturePlugin,
  { setting: { uses, offer }, options }: SettingChange,
  owner: Owner,
  name: OfferName<Owner, Setting>,
) {
  const changed: Offer | undefined = owner.offers?.[name];

  return (
    offer === name &&
    isSamePlugin(plugin.uses?.[uses], owner) &&
    changed?.kind === 'setting' &&
    options.every(({ value }) =>
      changed.options.some((option) => option.value === value),
    )
  );
}
