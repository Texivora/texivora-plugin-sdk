import type {
  PropDefinitions,
  ResolvePropsAsDefined,
} from '@jfdevelops/react-layout-validator';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import { z } from 'zod';
import {
  type AssetPlugin,
  type AssetsFields,
  assetsPluginSchema,
} from './assets.js';
import type { Action, Query } from './capability.js';
import type { Component } from './components.js';
import {
  type Contribution,
  type Handles,
  identityOf,
  markDefined,
  type OwnHandles,
  type RenderName,
  type UsedPlugins,
  type UsedUi,
} from './contributions.js';
import {
  type DescribeOptions,
  describePlugin,
  type PluginDescription,
} from './describe.js';
import { applyChanges, type PluginChanges } from './edit.js';
import {
  type AnyFormValues,
  type EditFieldName,
  type EditForm,
  editForm,
  type FormValues,
} from './edit-form.js';
import type { AssetEdits, PluginEdits } from './edits.js';
import { AuthoredIdentityError } from './errors/authored-identity.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import {
  type FeatureFields,
  type FeaturePlugin,
  featurePluginSchema,
} from './feature.js';
import { partsOf } from './find.js';
import type {
  Content,
  Html,
  PartsOfRender,
  Rendered,
  UiNode,
  UsedInRender,
  ValueOf,
} from './html.js';
import { pluginBaseSchema } from './plugin-base.js';
import { addErrors, type ErrorMethods } from './plugin-errors.js';
import type { Placeholder, Setting } from './settings-and-placeholders.js';
import { type UiFields, type UiPlugin, uiPluginSchema } from './ui.js';
import { freezeDeep, isRecord, issueProperty, type Strict } from './utils.js';

/**
 * The general categories of plugins, and the fields each adds. A new kind of
 * asset or capability is a field of a category, not a category of its own.
 */
export interface PluginTypes {
  /** Content for the builder. It is data and runs no code. */
  assets: AssetsFields;
  /** Something an application can do. */
  feature: FeatureFields;
  /** Something to draw, for other plugins to use. */
  ui: UiFields;
}

export type PluginType = keyof PluginTypes;

/** A plugin of any type, or of the types named. */
export type Plugin<Type extends PluginType = PluginType> = {
  assets: AssetPlugin;
  feature: FeaturePlugin;
  ui: UiPlugin;
}[Type];

/** A plugin as it is written, where `contributes` is still a function. */
type PluginInput =
  | AssetPlugin
  | (Omit<UiPlugin, 'render'> & { render?: unknown })
  | (Omit<FeaturePlugin, 'contributes' | 'placeholders'> & {
      contributes?: unknown;
      // `describe` gets what its own placeholder accepts, which is not known here.
      placeholders?:
        | Readonly<
            Record<
              string,
              Omit<Placeholder, 'describe'> & { describe?: unknown }
            >
          >
        | undefined;
    });

/**
 * `T` with general texts and numbers, because checking a plugin trims its
 * texts and an edit can change them.
 */
type Widened<T> = T extends string
  ? string
  : T extends number
    ? number
    : T extends object
      ? { [Key in keyof T]: Widened<T[Key]> }
      : T;

/** Plain data that nobody can change, at any depth. */
type Frozen<T> = T extends object
  ? { readonly [Key in keyof T]: Frozen<T[Key]> }
  : T;

/** The same parts, as checking a plugin trims their labels. */
type Labelled<Parts> = {
  readonly [Name in keyof Parts]: {
    [Key in keyof Parts[Name]]: Key extends 'label' ? string : Parts[Name][Key];
  };
};

type CheckedPlaceholders<Parts> = {
  readonly [Name in keyof Parts]: Parts[Name] extends {
    accepts: infer Accepts extends StandardSchemaV1<object>;
  }
    ? Placeholder<Accepts>
    : never;
};

type CheckedSettings<Parts> = {
  readonly [Name in keyof Parts]: Parts[Name] extends Setting<infer Value>
    ? Setting<Value>
    : never;
};

/** A field of a plugin as it is once the plugin is checked and frozen. */
type CheckedField<Key, Value> = Key extends 'icons'
  ? Widened<Value>
  : Key extends 'contributes'
    ? readonly Contribution[]
    : Key extends 'onboarding'
      ? Frozen<Value>
      : Key extends 'queries' | 'actions'
        ? Labelled<Value>
        : Key extends 'placeholders'
          ? CheckedPlaceholders<Value>
          : Key extends 'settings'
            ? CheckedSettings<Value>
            : Value;

/**
 * What every defined plugin can do. It is a class only for its type: a spread
 * leaves out the methods of a class, which is what happens with these.
 */
export declare abstract class PluginMethods {
  /** Everything there is to show about it. */
  describe(options?: DescribeOptions): PluginDescription;
}

/** What a plugin can do once `withEdits` says what can change about it. */
export declare abstract class EditMethods<Changes, Values, Edited> {
  /**
   * A new plugin with these changes. It takes only what is `true` in the
   * plugin's `edits`. Whether this person may edit it is for the host to
   * decide, and so is storing the result.
   */
  edit(changes: Changes): Edited;
  /** Everything a form needs for the texts that `edit` takes. */
  editForm(): EditForm<Values, EditFieldName<Values>>;
}

declare abstract class AssetMethods<Assets extends AssetsFields> {
  /** The same plugin, of which only what is `true` here can be edited. */
  withEdits<const Edits extends AssetEdits>(
    edits: Edits & Strict<Edits, AssetEdits>,
  ): DefinedAssetPlugin<Assets, Edits>;
}

declare abstract class FeatureMethods<Feature extends FeatureFields> {
  /** The same plugin, of which only what is `true` here can be edited. */
  withEdits<const Edits extends PluginEdits>(
    edits: Edits & Strict<Edits, PluginEdits>,
  ): DefinedFeaturePlugin<Feature, Edits>;
}

// Classes of their own, because a type cannot name itself in its own arguments.
declare abstract class EditableAssets<
  Assets extends AssetsFields,
  Edits extends AssetEdits,
> extends EditMethods<
  PluginChanges<Edits>,
  FormValues<Edits>,
  DefinedAssetPlugin<Assets, Edits>
> {}

declare abstract class EditableFeature<
  Feature extends FeatureFields,
  Edits extends PluginEdits,
> extends EditMethods<
  PluginChanges<Edits>,
  FormValues<Edits>,
  DefinedFeaturePlugin<Feature, Edits>
> {}

/**
 * An `assets` plugin that was defined with `Assets`, and that lets `Edits`
 * change if it has any.
 */
export type DefinedAssetPlugin<
  Assets extends AssetsFields = AssetsFields,
  Edits extends AssetEdits | undefined = undefined,
> = Readonly<AssetPlugin<Assets>> &
  PluginMethods &
  AssetMethods<Assets> &
  (Edits extends AssetEdits
    ? { readonly edits: Edits } & EditableAssets<Assets, Edits>
    : unknown);

/** A `feature` plugin that was defined with `Feature`, in the same way. */
export type DefinedFeaturePlugin<
  Feature extends FeatureFields = FeatureFields,
  Edits extends PluginEdits | undefined = undefined,
> = Readonly<FeaturePlugin<Feature>> &
  PluginMethods &
  ErrorMethods<Feature> &
  FeatureMethods<Feature> &
  (Edits extends PluginEdits
    ? { readonly edits: Edits } & EditableFeature<Feature, Edits>
    : unknown);

declare abstract class UiMethods<Ui extends UiFields> {
  /** The same plugin, of which only what is `true` here can be edited. */
  withEdits<const Edits extends PluginEdits>(
    edits: Edits & Strict<Edits, PluginEdits>,
  ): DefinedUiPlugin<Ui, Edits>;
}

declare abstract class EditableUi<
  Ui extends UiFields,
  Edits extends PluginEdits,
> extends EditMethods<
  PluginChanges<Edits>,
  FormValues<Edits>,
  DefinedUiPlugin<Ui, Edits>
> {}

/** A `ui` plugin that was defined with `Ui`, in the same way. */
export type DefinedUiPlugin<
  Ui extends UiFields = UiFields,
  Edits extends PluginEdits | undefined = undefined,
> = Readonly<UiPlugin<Ui>> &
  PluginMethods &
  ErrorMethods<{ components: { component: Ui } }> &
  UiMethods<Ui> &
  (Edits extends PluginEdits
    ? { readonly edits: Edits } & EditableUi<Ui, Edits>
    : unknown);

/** The edits that a definition comes with, as a copy of a plugin does. */
type EditsIn<T> = T extends { edits: infer Edits extends PluginEdits }
  ? Edits
  : undefined;

/**
 * What `definePlugin` returns for `T`: the plugin type it names, with the
 * fields it was defined with, and what a defined plugin can do.
 */
export type DefinedPlugin<T extends PluginInput = Plugin> = T extends {
  type: 'assets';
}
  ? {
      [Key in keyof T as Extract<Key, keyof AssetsFields>]: CheckedField<
        Key,
        T[Key]
      >;
    } extends infer Assets extends AssetsFields
    ? DefinedAssetPlugin<Assets, EditsIn<T>>
    : never
  : T extends { type: 'ui' }
    ? DefinedUiPlugin<
        Pick<T, Extract<keyof T, 'uses' | 'props' | 'parts' | 'children'>> &
          (T extends { render: (...input: never) => infer Drawn }
            ? PartsIn<PartsOfRender<Drawn>>
            : unknown),
        EditsIn<T>
      >
    : {
          [Key in keyof T as Extract<Key, keyof FeatureFields>]: CheckedField<
            Key,
            T[Key]
          >;
        } extends infer Feature extends FeatureFields
      ? DefinedFeaturePlugin<Feature, EditsIn<T>>
      : never;

/**
 * A plugin from elsewhere, of any type. What can change about it is only known
 * when it runs, so `edit` takes any change and refuses what it has to then.
 */
export type LoadedPlugin = (
  | (Readonly<AssetPlugin> & AssetMethods<AssetsFields>)
  | (Readonly<FeaturePlugin> & FeatureMethods<FeatureFields>)
  | (Readonly<UiPlugin> & UiMethods<UiFields>)
) &
  PluginMethods &
  EditMethods<PluginChanges, AnyFormValues, LoadedPlugin>;

/** Checks a plugin from elsewhere. It refuses fields its type does not have. */
export const pluginSchema = z.discriminatedUnion('type', [
  featurePluginSchema,
  assetsPluginSchema,
  uiPluginSchema,
]);

/** The plugin as its type's schema reads it, with nothing that was not checked. */
export function parsePlugin(plugin: unknown): Plugin {
  if (typeof plugin === 'object' && plugin !== null && 'id' in plugin) {
    throw new AuthoredIdentityError();
  }

  const result = pluginSchema.safeParse(plugin);

  if (!result.success) {
    const [issue] = result.error.issues;
    const name = pluginBaseSchema.shape.name.safeParse(
      isRecord(plugin) ? plugin['name'] : undefined,
    );
    const cause = issue?.code === 'custom' && issue.params?.['cause'];

    throw new InvalidPluginError(
      {
        property: issueProperty(issue),
        // A value that was refused stays out of the message.
        ...(name.success && { plugin: name.data }),
      },
      cause ? { cause } : undefined,
    );
  }

  return result.data;
}

/**
 * Gives a checked plugin its methods. They are not enumerable, so the plugin
 * is still plain data to copy, store and send. Only `edit` makes changes, so
 * the plugin itself, who made it and what can change are frozen.
 */
function addMethods(plugin: Plugin, identity?: unknown): LoadedPlugin {
  function change(changed: unknown) {
    return addMethods(parsePlugin(changed), identityOf(plugin));
  }

  const methods = {
    withEdits: (edits: unknown) => change({ ...plugin, edits }),
    edit: (changes: unknown) => change(applyChanges(plugin, changes)),
    editForm: () => editForm(plugin),
    describe: (options?: DescribeOptions) => describePlugin(plugin, options),
  };

  Object.freeze(plugin.author);
  freezeDeep(plugin.edits);
  markDefined(plugin, identity);

  if (plugin.type === 'feature') {
    addErrors(plugin);
    freezeDeep(plugin.contributes);

    for (const { kind, part } of partsOf(plugin).values()) {
      // Schemas, as in the other kinds, belong to their library.
      if (kind === 'setting') {
        freezeDeep(part);
      } else if (kind === 'component') {
        Object.freeze(part.props);
      }

      Object.freeze(part);
    }

    Object.freeze(plugin.queries);
    Object.freeze(plugin.actions);
    Object.freeze(plugin.components);
    Object.freeze(plugin.placeholders);
    Object.freeze(plugin.settings);
    Object.freeze(plugin.uses);
  }

  if (plugin.type === 'ui') {
    addErrors(plugin);
    freezeDeep(plugin.render);
    freezeDeep(plugin.parts);
    Object.freeze(plugin.props);
    Object.freeze(plugin.uses);
  }

  return Object.freeze(
    Object.defineProperties(
      plugin,
      Object.fromEntries(
        Object.entries(methods).map(([name, value]) => [name, { value }]),
      ),
    ),
  ) as LoadedPlugin;
}

/** What `render` gets: the used plugins, `html` and a value for each prop. */
type RenderInput<
  Uses,
  Props extends PropDefinitions,
  Inside,
> = UsedInRender<Uses> & {
  html: Html;
  props: {
    readonly [Name in keyof ResolvePropsAsDefined<Props>]-?: ValueOf<
      ResolvePropsAsDefined<Props>[Name]
    >;
  };
} & (Inside extends true ? { children: Rendered } : unknown);

type PartsIn<Part extends string> = [Part] extends [never]
  ? unknown
  : { parts: readonly Part[] };

type UiFrom<Uses, Props, Part extends string, Inside> = {
  render?: readonly UiNode[];
} & ([keyof Props] extends [never] ? unknown : { props: Props }) &
  ([keyof Uses] extends [never] ? unknown : { uses: Uses }) &
  PartsIn<Part> &
  (Inside extends true ? { children: true } : unknown);

/**
 * What a `ui` plugin is besides a plugin, for a package that draws them. Extend
 * it and give `drawn` a type made of `this['ui']`.
 */
export interface Drawing {
  /** The plugin. Nothing is known of it until one is defined. */
  readonly ui: unknown;
  readonly drawn: unknown;
}

type DrawnAs<How extends Drawing, Ui> = Ui &
  (How & { readonly ui: Ui })['drawn'];

/** No defaults: a plugin says everything itself. */
type NoDefaults = Record<never, never>;

/** The fields that are always there. */
type RequiredKeys<T> = {
  [Key in keyof T]-?: {} extends Pick<T, Key> ? never : Key;
}[keyof T];

/** What a plugin of the type of `P` can leave out. */
type HasDefault<P extends PluginInput, Defaults> =
  // One of another type than the default one says so.
  Defaults extends Pick<P, 'type'>
    ? RequiredKeys<Defaults>
    : Exclude<RequiredKeys<Defaults>, 'type'>;

/** The fields of `P`, where a plugin can leave out what has a default. */
type Defaulted<P extends PluginInput, Defaults> = [keyof Defaults] extends [
  never,
]
  ? P
  : P extends unknown
    ? Omit<P, HasDefault<P, Defaults>> &
        Partial<Pick<P, keyof P & HasDefault<P, Defaults>>>
    : never;

/** A field of a plugin, or its default if the plugin can be without it. */
type FieldOrDefault<T, Defaults, Key> = Key extends keyof T
  ? Key extends RequiredKeys<T>
    ? T[Key]
    : T[Key] | (Key extends keyof Defaults ? Defaults[Key] : never)
  : Key extends keyof Defaults
    ? Defaults[Key]
    : never;

/** A plugin with the defaults of the fields that it does not have. */
type Completed<T, Defaults> = [keyof Defaults] extends [never]
  ? T
  : T extends unknown
    ? {
        [Key in keyof T | keyof Defaults]: FieldOrDefault<T, Defaults, Key>;
      }
    : never;

/**
 * Defaults with those that they are made from. A field that can be missing in
 * both stays one that a plugin needs.
 */
type Layered<Defaults, Base> =
  Completed<Defaults, Base> extends infer Whole
    ? Simplified<
        Pick<
          Whole,
          keyof Whole & (RequiredKeys<Defaults> | RequiredKeys<Base>)
        > &
          Partial<Whole>
      >
    : never;

type Simplified<T> = { [Key in keyof T]: T[Key] };

/** The default of one field, or `Otherwise` when it has none. */
type DefaultOf<Defaults, Key extends string, Is, Otherwise> =
  Defaults extends Readonly<Record<Key, infer Value extends Is>>
    ? Value
    : Otherwise;

type DrawnIn<Defaults> = Defaults extends {
  render: (...input: never) => infer Drawn extends Content;
}
  ? Drawn
  : undefined;

type PartIn<Defaults> = Defaults extends {
  parts: readonly (infer Part extends string)[];
}
  ? Part
  : never;

/** The fields of a plugin that depend on its other fields. */
interface LinkedFields<
  Uses,
  Components,
  Queries,
  Actions,
  Accepts extends Readonly<Record<string, StandardSchemaV1<object>>>,
  Props extends PropDefinitions,
  Drawn,
  Part,
  Inside,
> {
  uses?: Uses;
  placeholders?: {
    readonly [Name in keyof Accepts]: Placeholder<Accepts[Name]>;
  };
  components?: Components;
  queries?: Queries;
  actions?: Actions;
  contributes?: (
    used: Handles<Uses>,
    own: OwnHandles<Components, Queries, Actions>,
  ) => readonly Contribution[];
  props?: Props;
  parts?: readonly Part[];
  children?: Inside;
  /**
   * What a `ui` plugin draws, which also says which parts it has. It runs
   * once, and what it gives is kept as plain data. So it uses `when` and
   * `each`, as the values of its props are not known yet.
   */
  render?: (input: RenderInput<Uses, Props, Inside>) => Drawn;
}

/** The names in `uses` that `render` has a meaning of its own for. */
type FreeNames<T> = T extends { type: 'ui' }
  ? { uses?: { readonly [Name in RenderName]?: never } }
  : unknown;

/**
 * The signature of `definePlugin`, also for a package that draws plugins and
 * for one with `Defaults`.
 */
export type DefinePlugin<
  How extends Drawing = Drawing,
  Defaults = NoDefaults,
> = <
  const T extends Defaulted<PluginInput, Defaults>,
  const Uses extends UsedPlugins = DefaultOf<
    Defaults,
    'uses',
    UsedPlugins,
    Record<never, never>
  >,
  const Components extends Readonly<Record<string, Component>> = DefaultOf<
    Defaults,
    'components',
    Readonly<Record<string, Component>>,
    Record<never, never>
  >,
  const Queries extends Readonly<Record<string, Query>> = DefaultOf<
    Defaults,
    'queries',
    Readonly<Record<string, Query>>,
    Record<never, never>
  >,
  const Actions extends Readonly<Record<string, Action>> = DefaultOf<
    Defaults,
    'actions',
    Readonly<Record<string, Action>>,
    Record<never, never>
  >,
  Accepts extends Readonly<Record<string, StandardSchemaV1<object>>> = Record<
    never,
    never
  >,
  const Props extends PropDefinitions = DefaultOf<
    Defaults,
    'props',
    PropDefinitions,
    {}
  >,
  const Drawn extends Content = DrawnIn<Defaults>,
  const Part extends string = PartIn<Defaults>,
  const Inside extends true | undefined = DefaultOf<
    Defaults,
    'children',
    true,
    undefined
  >,
>(
  plugin: T &
    Strict<T, Plugin<TypeOf<Completed<T, Defaults>>>> &
    LinkedFields<
      Uses,
      Components,
      Queries,
      Actions,
      Accepts,
      Props,
      Drawn,
      Part,
      Inside
    > &
    FreeNames<Completed<T, Defaults>>,
) => Completed<T, Defaults> extends infer Whole extends PluginInput
  ? Whole extends { type: 'ui' }
    ? DrawnAs<
        How,
        DefinedUiPlugin<
          UiFrom<Uses, Props, Part | PartsOfRender<Drawn>, Inside>,
          EditsIn<Whole>
        >
      >
    : DefinedPlugin<Whole>
  : never;

type TypeOf<T> = T extends { type: infer Type extends PluginType }
  ? Type
  : PluginType;

/**
 * Defines a plugin of one type. Its fields are checked against that type, by
 * TypeScript and again when it runs. The result is a copy that keeps the types
 * of what it adds, and can be described. `withEdits` lets it be edited too.
 */
export const definePlugin: DefinePlugin = (plugin) =>
  loadPlugin(plugin) as never;

/** Every field that a plugin of some type has, none of which has to be there. */
type DefaultFields<P = PluginInput> = P extends unknown ? Partial<P> : never;

/** The signature of `extend`, on a `definePlugin` that has the defaults `Base`. */
type ExtendDefinePlugin<How extends Drawing, Base> = <
  const Defaults extends DefaultFields,
  const Uses extends UsedPlugins = DefaultOf<
    Base,
    'uses',
    UsedPlugins,
    Record<never, never>
  >,
  const Components extends Readonly<Record<string, Component>> = DefaultOf<
    Base,
    'components',
    Readonly<Record<string, Component>>,
    Record<never, never>
  >,
  const Queries extends Readonly<Record<string, Query>> = DefaultOf<
    Base,
    'queries',
    Readonly<Record<string, Query>>,
    Record<never, never>
  >,
  const Actions extends Readonly<Record<string, Action>> = DefaultOf<
    Base,
    'actions',
    Readonly<Record<string, Action>>,
    Record<never, never>
  >,
  Accepts extends Readonly<Record<string, StandardSchemaV1<object>>> = Record<
    never,
    never
  >,
  const Props extends PropDefinitions = DefaultOf<
    Base,
    'props',
    PropDefinitions,
    {}
  >,
  const Drawn extends Content = DrawnIn<Base>,
  const Part extends string = PartIn<Base>,
  const Inside extends true | undefined = DefaultOf<
    Base,
    'children',
    true,
    undefined
  >,
>(
  defaults: Defaults &
    Strict<Defaults, Plugin<TypeOf<Completed<Defaults, Base>>>> &
    LinkedFields<
      Uses,
      Components,
      Queries,
      Actions,
      Accepts,
      Props,
      Drawn,
      Part,
      Inside
    > &
    FreeNames<Completed<Defaults, Base>>,
) => CreatedDefinePlugin<How, Layered<Defaults, Base>>;

/** A `definePlugin` with `Defaults`, which another one can be made from. */
export type CreatedDefinePlugin<
  How extends Drawing = Drawing,
  Defaults = NoDefaults,
> = DefinePlugin<How, Defaults> & {
  /**
   * Makes another one with more defaults, such as one for each type of plugin
   * that you make. They come before the defaults that it has already.
   */
  readonly extend: ExtendDefinePlugin<How, Defaults>;
};

/** The signature of `createDefinePlugin`, also for a package that draws plugins. */
export type CreateDefinePlugin<How extends Drawing = Drawing> = <
  const Defaults extends DefaultFields,
  const Uses extends UsedPlugins = Record<never, never>,
  const Components extends Readonly<Record<string, Component>> = Record<
    never,
    never
  >,
  const Queries extends Readonly<Record<string, Query>> = Record<never, never>,
  const Actions extends Readonly<Record<string, Action>> = Record<never, never>,
  Accepts extends Readonly<Record<string, StandardSchemaV1<object>>> = Record<
    never,
    never
  >,
  const Props extends PropDefinitions = {},
  const Drawn extends Content = undefined,
  const Part extends string = never,
  const Inside extends true | undefined = undefined,
>(
  defaults: Defaults &
    Strict<Defaults, Plugin<TypeOf<Defaults>>> &
    LinkedFields<
      Uses,
      Components,
      Queries,
      Actions,
      Accepts,
      Props,
      Drawn,
      Part,
      Inside
    > &
    FreeNames<Defaults>,
) => CreatedDefinePlugin<How, Defaults>;

/**
 * The `createDefinePlugin` of a `definePlugin` that does more than this one,
 * such as for a package that draws plugins.
 */
export function createDefinePluginOf<How extends Drawing>(
  definePlugin: DefinePlugin<How>,
): CreateDefinePlugin<How> {
  const define = definePlugin as (plugin: object) => unknown;

  function create(defaults: object): unknown {
    return Object.assign(
      (plugin: object) => define({ ...defaults, ...plugin }),
      { extend: (more: object) => create({ ...defaults, ...more }) },
    );
  }

  return create as never;
}

/**
 * A `definePlugin` with defaults, such as the author of all your plugins. It
 * takes any field of a plugin. A plugin that has the field itself keeps its
 * own, all of it, and the whole is checked once it is defined. Its `extend`
 * makes another one with more defaults.
 */
export const createDefinePlugin = createDefinePluginOf(definePlugin);

/**
 * The plugin in data from elsewhere, such as a definition that was stored as
 * JSON. It is checked as `definePlugin` checks one. Look at its `type` to know
 * which fields it has.
 */
export function loadPlugin(plugin: unknown): LoadedPlugin {
  return addMethods(parsePlugin(plugin));
}
