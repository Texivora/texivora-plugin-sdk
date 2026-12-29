import { z } from 'zod';
import type { AboutFields } from './about.js';
import type { PluginAuthors } from './author.js';
import type { IconAssets } from './icons.js';

type Leaf = string | number | boolean | readonly unknown[];

/** Which parts of `T` can change: all of it, none, or those it names. */
type EditsOf<T> = T extends Leaf
  ? boolean
  : boolean | { readonly [Key in keyof T]?: EditsOf<NonNullable<T[Key]>> };

type AnyEdits = boolean | { readonly [part: string]: AnyEdits };

// A schema cannot infer its own type when it is a record of itself.
const anyEditsSchema: z.ZodType<AnyEdits> = z.lazy(() =>
  z.union([z.boolean(), z.record(z.string(), anyEditsSchema)]),
);

/** Edits of `T`. A name that it does not have does nothing when it runs. */
function editsOf<T>() {
  return (anyEditsSchema as z.ZodType<EditsOf<T>>).optional();
}

export const pluginEditsSchema = z.strictObject({
  name: z.boolean().optional(),
  author: editsOf<PluginAuthors>(),
  about: editsOf<AboutFields>(),
});

/** What can change about a plugin of any type. Only what is `true` can. */
export type PluginEdits = Readonly<z.infer<typeof pluginEditsSchema>>;

export const assetEditsSchema = pluginEditsSchema.extend({
  icons: editsOf<IconAssets>(),
});

/** The same for an `assets` plugin, whose assets can change too. */
export type AssetEdits = Readonly<z.infer<typeof assetEditsSchema>>;
