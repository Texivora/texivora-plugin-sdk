import { z } from 'zod';
import type { AboutFields } from './about.js';
import type { IconAssets } from './assets.js';
import type { PluginAuthors } from './author.js';

type Leaf = string | number | boolean | readonly unknown[];

/** Which parts of `T` can change: all of it, none, or those it names. */
type EditsOf<T> = T extends Leaf
  ? boolean
  : boolean | { readonly [Key in keyof T]?: EditsOf<NonNullable<T[Key]>> };

/** What can change about a plugin of any type. Only what is `true` can. */
export interface PluginEdits {
  readonly name?: boolean;
  readonly author?: EditsOf<PluginAuthors>;
  readonly about?: EditsOf<AboutFields>;
}

/** The same for an `assets` plugin, whose assets can change too. */
export interface AssetEdits extends PluginEdits {
  readonly icons?: EditsOf<IconAssets>;
}

type AnyEdits = boolean | { readonly [part: string]: AnyEdits };

const part: z.ZodType<AnyEdits> = z.lazy(() =>
  z.union([z.boolean(), z.record(z.string(), part)]),
);

export const pluginEditsSchema = z
  .strictObject({ name: z.boolean(), author: part, about: part })
  .partial();

export const assetEditsSchema = pluginEditsSchema.extend({
  icons: part.optional(),
});
