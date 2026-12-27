import { z } from 'zod';
import {
  type AssetPlugin,
  type AssetsFields,
  assetsPluginSchema,
} from './assets.js';
import {
  type DescribeOptions,
  describePlugin,
  type PluginDescription,
} from './describe.js';
import {
  applyChanges,
  type EditForm,
  editForm,
  type PluginChanges,
  type PluginValues,
} from './edit.js';
import { AuthoredIdentityError } from './errors/authored-identity.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import {
  type FeatureFields,
  type FeaturePlugin,
  featurePluginSchema,
} from './feature.js';
import { issueProperty } from './issue-property.js';
import type { Strict } from './strict.js';

/**
 * The general categories of plugins, and the fields each adds. A new kind of
 * asset or capability is a field of a category, not a category of its own.
 */
export interface PluginTypes {
  /** Content for the builder. It is data and runs no code. */
  assets: AssetsFields;
  /** Something an application can do. */
  feature: FeatureFields;
}

export type PluginType = keyof PluginTypes;

/** A plugin of any type, or of the types named. */
export type Plugin<Type extends PluginType = PluginType> = {
  assets: AssetPlugin;
  feature: FeaturePlugin;
}[Type];

/** The names in a plugin's `editable`, or none. */
type EditableOf<Fields extends AssetsFields | FeatureFields> =
  'editable' extends keyof Fields
    ? NonNullable<Fields['editable']>[number]
    : never;

/** The fields that a list has for certain: those it names one by one. */
type CertainOf<List> = List extends readonly [infer Field, ...infer Rest]
  ? (IsUnion<Field> extends true ? never : Field) | CertainOf<Rest>
  : never;

type IsUnion<T, Whole = T> = T extends unknown
  ? [Whole] extends [T]
    ? false
    : true
  : never;

/**
 * What a form for a plugin starts with. Which fields the list of a loaded
 * plugin has is only known when it runs, so those can be missing.
 */
type FormValues<
  Fields extends AssetsFields | FeatureFields,
  // One of several lists has no field for certain.
  Certain = IsUnion<Fields['editable']> extends true
    ? never
    : CertainOf<Fields['editable']>,
> = Pick<PluginValues, Extract<EditableOf<Fields>, Certain>> &
  Partial<Pick<PluginValues, Exclude<EditableOf<Fields>, Certain>>>;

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

/** A field of a plugin as it is once the plugin is checked and frozen. */
type CheckedField<Key, Value> = Key extends 'icons'
  ? Widened<Value>
  : Key extends 'editable'
    ? Readonly<Value>
    : Value;

/**
 * What a defined plugin can do. It is a class only for its type: a spread
 * leaves out the methods of a class, which is what happens with these.
 */
export declare abstract class PluginMethods<
  Fields extends AssetsFields | FeatureFields,
  Edited,
> {
  /**
   * A new plugin with these changes. It takes only what the plugin names in
   * `editable`. Whether this person may edit it is for the host to decide,
   * and so is storing the result.
   */
  edit(changes: PluginChanges<EditableOf<Fields>>): Edited;
  /** Everything a form needs for what `edit` takes. */
  editForm(): EditForm<FormValues<Fields>>;
  /** Everything there is to show about it. */
  describe(options?: DescribeOptions): PluginDescription;
}

/** An `assets` plugin that was defined with `Assets`. */
export type DefinedAssetPlugin<Assets extends AssetsFields = AssetsFields> =
  Readonly<AssetPlugin<Assets>> &
    PluginMethods<Assets, DefinedAssetPlugin<Assets>>;

/** A `feature` plugin that was defined with `Feature`. */
export type DefinedFeaturePlugin<
  Feature extends FeatureFields = FeatureFields,
> = Readonly<FeaturePlugin<Feature>> &
  PluginMethods<Feature, DefinedFeaturePlugin<Feature>>;

/**
 * What `definePlugin` returns for `T`: the plugin type it names, with the
 * fields it was defined with, and what a defined plugin can do.
 */
export type DefinedPlugin<T extends Plugin = Plugin> = T extends {
  type: 'assets';
}
  ? {
      [Key in keyof T as Extract<Key, keyof AssetsFields>]: CheckedField<
        Key,
        T[Key]
      >;
    } extends infer Assets extends AssetsFields
    ? DefinedAssetPlugin<Assets>
    : never
  : {
        [Key in keyof T as Extract<Key, keyof FeatureFields>]: CheckedField<
          Key,
          T[Key]
        >;
      } extends infer Feature extends FeatureFields
    ? DefinedFeaturePlugin<Feature>
    : never;

/** Checks a plugin from elsewhere. It refuses fields its type does not have. */
export const pluginSchema = z.discriminatedUnion('type', [
  featurePluginSchema,
  assetsPluginSchema,
]);

/** The plugin as its type's schema reads it, with nothing that was not checked. */
export function parsePlugin(plugin: unknown) {
  if (typeof plugin === 'object' && plugin !== null && 'id' in plugin) {
    throw new AuthoredIdentityError();
  }

  const result = pluginSchema.safeParse(plugin);

  if (!result.success) {
    throw new InvalidPluginError({
      property: issueProperty(result.error.issues[0]),
    });
  }

  // The schema checks it, but its type has `undefined` for what is left out.
  return result.data as Plugin;
}

/**
 * Gives a checked plugin its methods. They are not enumerable, so the plugin
 * is still plain data to copy, store and send. Only `edit` makes changes, so
 * the plugin itself, who made it and the list of what can change are frozen.
 */
function addMethods(plugin: Plugin): DefinedPlugin {
  const methods = {
    edit: (changes: unknown) => loadPlugin(applyChanges(plugin, changes)),
    editForm: () => editForm(plugin),
    describe: (options?: DescribeOptions) => describePlugin(plugin, options),
  };

  Object.freeze(plugin.author);
  Object.freeze(plugin.editable);

  return Object.freeze(
    Object.defineProperties(
      plugin,
      Object.fromEntries(
        Object.entries(methods).map(([name, value]) => [name, { value }]),
      ),
    ),
  ) as DefinedPlugin;
}

/**
 * Defines a plugin of one type. Its fields are checked against that type, by
 * TypeScript and again when it runs. The result is a copy that keeps the types
 * of what it adds, and can be described and edited.
 */
export function definePlugin<const T extends Plugin>(
  plugin: T & Strict<T, Plugin<T['type']>>,
): DefinedPlugin<T> {
  return loadPlugin(plugin) as unknown as DefinedPlugin<T>;
}

/**
 * The plugin in data from elsewhere, such as a definition that was stored as
 * JSON. It is checked as `definePlugin` checks one. Look at its `type` to know
 * which fields it has.
 */
export function loadPlugin(plugin: unknown): DefinedPlugin {
  return addMethods(parsePlugin(plugin));
}
