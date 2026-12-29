import { z } from 'zod';
import { assetEditsSchema } from './edits.js';
import { iconsSchema } from './icons.js';
import { pluginBaseSchema } from './plugin-base.js';

const assetsFieldsSchema = z.strictObject({ icons: iconsSchema.optional() });

/** What an `assets` plugin can hold. It needs at least one kind. */
export type AssetsFields = z.infer<typeof assetsFieldsSchema>;

const assetsBaseSchema = pluginBaseSchema.extend({
  type: z.literal('assets'),
  /** What `withEdits` lets change. Without it, nothing can. */
  edits: assetEditsSchema.readonly().optional(),
});

/** A plugin that brings `Assets`: any, or exactly those it was defined with. */
export type AssetPlugin<Assets extends AssetsFields = AssetsFields> = z.infer<
  typeof assetsBaseSchema
> &
  Assets;

export const assetsPluginSchema = assetsBaseSchema
  .extend(assetsFieldsSchema.shape)
  .refine((plugin) =>
    assetsFieldsSchema
      .keyof()
      .options.some((kind) => plugin[kind] !== undefined),
  );
