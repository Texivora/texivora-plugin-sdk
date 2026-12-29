import { z } from 'zod';

const part = z.boolean().optional();

const sourceEditsSchema = z.strictObject({
  label: part,
  url: part,
  icon: part,
});

const aboutEditsSchema = z.strictObject({
  description: part,
  category: part,
  icon: part,
  sources: z
    .union([
      z.boolean(),
      z.record(z.string(), z.union([z.boolean(), sourceEditsSchema])),
    ])
    .optional(),
  sections: part,
});

const iconEditsSchema = z.strictObject({
  file: part,
  license: z
    .union([z.boolean(), z.strictObject({ name: part, url: part })])
    .optional(),
  count: part,
  brands: part,
});

export const pluginEditsSchema = z.strictObject({
  name: part,
  author: z.union([z.boolean(), z.record(z.string(), z.boolean())]).optional(),
  about: z.union([z.boolean(), aboutEditsSchema]).optional(),
});

/** What can change about a plugin of any type. Only what is `true` can. */
export type PluginEdits = Readonly<z.infer<typeof pluginEditsSchema>>;

export const assetEditsSchema = pluginEditsSchema.extend({
  icons: z.union([z.boolean(), iconEditsSchema]).optional(),
});

/** The same for an `assets` plugin, whose assets can change too. */
export type AssetEdits = Readonly<z.infer<typeof assetEditsSchema>>;
