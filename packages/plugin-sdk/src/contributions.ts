import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import {
  actionHandle,
  type Capability,
  type CapabilityHandle,
  type CapabilityRef,
  capabilityRefSchema,
} from './capability.js';
import {
  type Component,
  type ComponentHandle,
  componentHandle,
  type PartOf,
  type PropsOf,
} from './components.js';
import type { FeaturePlugin } from './feature.js';
import {
  componentOfUi,
  find,
  isInternal,
  type Part,
  type PartsIn,
  partsOf,
  type UsablePlugin,
  uiPart,
} from './find.js';
import { keySchema } from './key.js';
import type { PluginMethods } from './plugin.js';
import { partError } from './plugin-errors.js';
import { RefusedContribution, refuse } from './refusal.js';
import {
  type PartRef,
  type Placeholder,
  partRefSchema,
  type Setting,
  type SettingChange,
  settingChangeSchema,
} from './settings-and-placeholders.js';
import type { UiFields, UiPlugin } from './ui.js';
import { isRecord, issuePath } from './utils.js';

const contributionSchema = z.strictObject({
  /** The placeholder it goes in. */
  to: partRefSchema,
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

/** The plugins that a plugin builds on, by names of its own. */
export type UsedPlugins = Readonly<
  Record<string, UsablePlugin & PluginMethods>
>;

/** The same for a `ui` plugin, which only draws. */
export type UsedUi = Readonly<Record<string, UiPlugin & PluginMethods>>;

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

/** The names in `Parts` that other plugins can use. */
type Shared<Parts> = {
  [Name in keyof Parts]: Parts[Name] extends { internal: true } ? never : Name;
}[keyof Parts];

type ComponentHandles<Parts> = {
  readonly [Name in keyof Parts]: Parts[Name] extends Component
    ? ComponentHandle<PropsOf<Parts[Name]>, PartOf<Parts[Name]>>
    : never;
};

type CapabilityHandles<Parts, Kind extends CapabilityRef['kind']> = {
  readonly [Name in keyof Parts]: Parts[Name] extends Capability
    ? CapabilityHandle<Parts[Name], Kind>
    : never;
};

type PlaceholderHandles<Parts> = {
  readonly [Name in keyof Parts]: Parts[Name] extends {
    accepts: infer Accepts extends StandardSchemaV1<object>;
  }
    ? PlaceholderHandle<Accepts>
    : never;
};

type SettingHandles<Parts> = {
  readonly [Name in keyof Parts]: Parts[Name] extends Setting<infer Value>
    ? SettingHandle<Value>
    : never;
};

/** Everything of a used `feature` for others. */
type FeatureHandles<Used> = PlaceholderHandles<PartsIn<Used, 'placeholders'>> &
  SettingHandles<PartsIn<Used, 'settings'>> &
  Pick<
    OwnHandles<
      PartsIn<Used, 'components'>,
      PartsIn<Used, 'queries'>,
      PartsIn<Used, 'actions'>
    >,
    | Shared<PartsIn<Used, 'components'>>
    | Shared<PartsIn<Used, 'queries'>>
    | Shared<PartsIn<Used, 'actions'>>
  >;

/**
 * What `contributes` is given: everything of the used plugins for others. A
 * `ui` plugin is one component, so it is that.
 */
export type Handles<Uses> = {
  readonly [Name in keyof Uses]: Uses[Name] extends { type: 'ui' } & UiFields
    ? ComponentHandle<PropsOf<Uses[Name]>, PartOf<Uses[Name]>>
    : FeatureHandles<Uses[Name]>;
};

/** The plugin's own components, queries and actions, internal or not. */
export type OwnHandles<
  Components,
  Queries = Record<never, never>,
  Actions = Record<never, never>,
> = ComponentHandles<Components> &
  CapabilityHandles<Queries, 'query'> &
  CapabilityHandles<Actions, 'action'>;

// Shared by every copy of the SDK, as plugins can be on different versions. It
// has another name when their form changes, so that no plugin misreads another.
const definedMark = Symbol.for('@texivora/plugin-sdk/defined/2');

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

/** Plugins that are defined already, of these types. */
function usesOf<Used extends UsablePlugin>(...types: Used['type'][]) {
  return (
    z
      .record(
        keySchema,
        z.custom<Used & PluginMethods>(
          (value) =>
            // A `ui` plugin can be what draws it too, such as a function.
            (typeof value === 'object' || typeof value === 'function') &&
            value !== null &&
            identityOf(value) !== undefined &&
            types.includes((value as Used).type),
        ),
      )
      // One name for each, so that a key is used once for each placeholder.
      .refine((uses) => {
        const plugins = Object.values(uses).map(identityOf);

        return new Set(plugins).size === plugins.length;
      })
  );
}

export const usesSchema = usesOf<UsablePlugin>('feature', 'ui');

/** What `render` gets besides the used plugins, by the same kind of names. */
export type RenderName = 'children' | 'html' | 'props';

const renderNames: readonly string[] = [
  'children',
  'html',
  'props',
] satisfies RenderName[];

export const usesUiSchema = usesOf<UiPlugin>('ui').refine((uses) =>
  Object.keys(uses).every((name) => !renderNames.includes(name)),
);

function placeholderHandle(to: PartRef) {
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

function settingHandle(setting: Setting, to: PartRef) {
  function refuseField(path: readonly PropertyKey[]): never {
    return refuse('contributes', to.uses, to.name, ...path);
  }

  return {
    cycle: (values: unknown): SettingChange => {
      const listed = cycleSchema.safeParse(values);

      if (!listed.success) {
        return refuseField(['options', ...issuePath(listed.error.issues[0])]);
      }

      const change = settingChangeSchema.safeParse({
        type: 'cycle',
        setting: to,
        options: listed.data.map((item, index) => {
          const { value, ...icon } =
            typeof item === 'string' ? { value: item } : item;
          const option = setting.options.find((known) => known.value === value);

          return option
            ? { ...option, ...icon }
            : refuseField(['options', index, 'value']);
        }),
      });

      return change.success
        ? change.data
        : refuseField(issuePath(change.error.issues[0]));
    },
  };
}

/** What `contributes` gets for a part of a used plugin. */
function handleOf({ kind, part }: Part, to: PartRef) {
  switch (kind) {
    case 'placeholder':
      return placeholderHandle(to);
    case 'setting':
      return settingHandle(part, to);
    case 'component':
      return componentHandle(part, to);
    case 'query':
      return { kind, ...to };
    case 'action':
      return actionHandle(part, { kind, ...to }, (...path) =>
        refuse('contributes', to.uses, to.name, ...path),
      );
  }
}

function handlesOf(uses: UsedPlugins) {
  return Object.fromEntries(
    Object.entries(uses).map(([uses, plugin]) => [
      uses,
      plugin.type === 'ui'
        ? componentHandle(componentOfUi(plugin), { uses, name: uiPart })
        : Object.fromEntries(
            [...partsOf(plugin)]
              .filter(([, part]) => !isInternal(part))
              .map(([name, part]) => [name, handleOf(part, { uses, name })]),
          ),
    ]),
  );
}

function ownHandlesOf(plugin: FeaturePlugin) {
  return Object.fromEntries(
    [...partsOf(plugin)].flatMap(
      ([name, { kind, part }]): [string, unknown][] => {
        switch (kind) {
          case 'component':
            return [[name, componentHandle(part, { name })]];
          case 'query':
            return [[name, { kind, name }]];
          case 'action':
            return [
              [
                name,
                actionHandle(part, { kind, name }, (...path) =>
                  refuse('contributes', 'own', name, ...path),
                ),
              ],
            ];
          default:
            return [];
        }
      },
    ),
  );
}

/**
 * What a plugin contributes, checked by the placeholders it goes in. It is a
 * function of the used plugins when it is written, and a list once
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
    const placeholder = find(plugin, to);

    if (placeholder?.kind !== 'placeholder') {
      return refuse('contributes', index, 'to');
    }

    const place = `${to.uses}.${to.name}.${key}`;

    if (seen.has(place)) {
      return refuse('contributes', index, 'key');
    }

    seen.add(place);

    if (needs && find(plugin, needs)?.kind !== needs.kind) {
      return refuse('contributes', index, 'needs');
    }

    const result = placeholder.part.accepts['~standard'].validate(value);

    if (result instanceof Promise) {
      // Refused either way, so how it ends does not matter.
      result.catch(() => undefined);

      return refuse('uses', to.uses, 'placeholders', to.name, 'accepts');
    }

    if (result.issues) {
      const path = (result.issues[0]?.path ?? []).map((part) =>
        String(typeof part === 'object' ? part.key : part),
      );

      throw new RefusedContribution(['contributes', index, 'value', ...path], {
        cause: partError(placeholder.owner, to.name, {
          step: 'accepting',
          from: plugin.name,
          property: [key, ...path].join('.'),
        }),
      });
    }

    return { to, key, ...(needs && { needs }), value: result.value };
  });
}

/** The names of the placeholders that `Owner` has. */
export type PlaceholderName<Owner extends FeaturePlugin> = keyof PartsIn<
  Owner,
  'placeholders'
> &
  string;

type Accepted<Part> = Part extends { accepts: infer Accepts }
  ? Accepts extends StandardSchemaV1
    ? StandardSchemaV1.InferOutput<Accepts>
    : never
  : never;

/** Everything that `plugin` puts in one placeholder of `owner`, in order. */
export function contributionsTo<
  Owner extends FeaturePlugin,
  Name extends PlaceholderName<Owner>,
>(plugin: FeaturePlugin, owner: Owner, name: Name) {
  return (plugin.contributes ?? [])
    .filter(
      ({ to }) =>
        to.name === name && isSamePlugin(plugin.uses?.[to.uses], owner),
    )
    .map(({ key, needs, value }) => ({
      key,
      ...(needs && { needs }),
      // Checked by this placeholder when the plugin was defined.
      value: value as Accepted<PartsIn<Owner, 'placeholders'>[Name]>,
    }));
}

/**
 * Whether a change of `plugin` is of this setting of `owner`, to values that
 * the setting has.
 */
export function changesSetting<Owner extends FeaturePlugin>(
  plugin: FeaturePlugin,
  { setting, options }: SettingChange,
  owner: Owner,
  name: keyof PartsIn<Owner, 'settings'> & string,
) {
  const changed = partsOf(owner).get(name);

  return (
    setting.name === name &&
    isSamePlugin(plugin.uses?.[setting.uses], owner) &&
    changed?.kind === 'setting' &&
    options.every(({ value }) =>
      changed.part.options.some((option) => option.value === value),
    )
  );
}
