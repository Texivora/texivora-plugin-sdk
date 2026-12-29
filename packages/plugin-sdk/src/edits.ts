import { z } from 'zod';

const part = z.boolean().optional();

const sourceEditsSchema = z
  .strictObject({ label: part, url: part, icon: part })
  .readonly();

const aboutEditsSchema = z.strictObject({
  description: part,
  category: part,
  icon: part,
  sources: z
    .union([
      z.boolean(),
      z
        .record(z.string(), z.union([z.boolean(), sourceEditsSchema]))
        .readonly(),
    ])
    .optional(),
  sections: part,
});

const iconEditsSchema = z.strictObject({
  file: part,
  license: z
    .union([z.boolean(), z.strictObject({ name: part, url: part }).readonly()])
    .optional(),
  count: part,
  brands: part,
});

export const pluginEditsSchema = z.strictObject({
  name: part,
  author: z
    .union([z.boolean(), z.record(z.string(), z.boolean()).readonly()])
    .optional(),
  about: z.union([z.boolean(), aboutEditsSchema.readonly()]).optional(),
});

/** What can change about a plugin of any type. Only what is `true` can. */
export type PluginEdits = Readonly<z.infer<typeof pluginEditsSchema>>;

export const assetEditsSchema = pluginEditsSchema.extend({
  icons: z.union([z.boolean(), iconEditsSchema.readonly()]).optional(),
});

/** The same for an `assets` plugin, whose assets can change too. */
export type AssetEdits = Readonly<z.infer<typeof assetEditsSchema>>;
