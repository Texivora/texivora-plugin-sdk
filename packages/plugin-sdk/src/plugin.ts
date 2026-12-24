import { z } from 'zod';
import {
  type AssetPlugin,
  type AssetsFields,
  assetsPluginSchema,
} from './assets.js';
import { AuthoredIdentityError } from './errors/authored-identity.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import {
  type FeatureFields,
  type FeaturePlugin,
  featurePluginSchema,
} from './feature.js';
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

/**
 * What `definePlugin` returns for `T`: the plugin type it names, with exactly
 * the fields it was defined with.
 */
export type DefinedPlugin<T extends Plugin> = T extends { type: 'assets' }
  ? {
      [Key in keyof T as Extract<Key, keyof AssetsFields>]: T[Key];
    } extends infer Assets extends AssetsFields
    ? AssetPlugin<Assets>
    : never
  : {
        [Key in keyof T as Extract<Key, keyof FeatureFields>]: T[Key];
      } extends infer Feature extends FeatureFields
    ? FeaturePlugin<Feature>
    : never;

/** Checks a plugin from elsewhere. It refuses fields its type does not have. */
export const pluginSchema = z.discriminatedUnion('type', [
  featurePluginSchema,
  assetsPluginSchema,
]);

/** The path of the field an issue is about, never its value. */
function issueProperty(issue: z.core.$ZodIssue | undefined) {
  const field =
    issue?.code === 'unrecognized_keys' ? issue.keys.slice(0, 1) : [];

  return [...(issue?.path ?? []), ...field].map(String).join('.');
}

export function assertPlugin(plugin: unknown) {
  if (typeof plugin === 'object' && plugin !== null && 'id' in plugin) {
    throw new AuthoredIdentityError();
  }

  const result = pluginSchema.safeParse(plugin);

  if (!result.success) {
    throw new InvalidPluginError({
      property: issueProperty(result.error.issues[0]),
    });
  }
}

/**
 * Defines a plugin of one type. Its fields are checked against that type, by
 * TypeScript and again when it runs. The result is an `AssetPlugin` or a
 * `FeaturePlugin` that keeps the exact types of what it adds.
 */
export function definePlugin<const T extends Plugin>(
  plugin: T & Strict<T, Plugin<T['type']>>,
): DefinedPlugin<T> {
  assertPlugin(plugin);

  return plugin as unknown as DefinedPlugin<T>;
}
