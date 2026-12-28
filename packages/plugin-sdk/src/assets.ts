import { z } from 'zod';
import { type AssetEdits, assetEditsSchema } from './edits.js';
import { type PluginBase, pluginBaseSchema } from './plugin-base.js';
import { httpsUrl, packageFile } from './utils.js';

/** Under which terms people can use what a plugin brings. */
export interface PluginLicense {
  /** Its name, or its SPDX identifier when it has one. */
  name: string;
  url: string;
}

/** Icons, as an Iconify JSON set. */
export interface IconAssets {
  /** The import specifier of the set's JSON file. */
  file: string;
  license: PluginLicense;
  /** How many icons the set has. */
  count?: number;
  /** The icons are logos, whose owners may restrict how they are used. */
  brands?: boolean;
}

/** What an `assets` plugin can hold. It needs at least one kind. */
export interface AssetsFields {
  icons?: IconAssets;
}

/** A plugin that brings `Assets`: any, or exactly those it was defined with. */
export type AssetPlugin<Assets extends AssetsFields = AssetsFields> =
  PluginBase & {
    type: 'assets';
    /** What `withEdits` lets change. Without it, nothing can. */
    edits?: AssetEdits;
  } & Assets;

const icons = z.strictObject({
  file: packageFile(/\.json$/i),
  license: z.strictObject({
    name: z.string().trim().min(1).max(100),
    url: httpsUrl(),
  }),
  count: z.int().positive().optional(),
  brands: z.boolean().optional(),
});

const kinds = { icons: icons.optional() };

export const assetsPluginSchema = pluginBaseSchema
  .extend({
    type: z.literal('assets'),
    ...kinds,
    edits: assetEditsSchema.optional(),
  })
  .refine((plugin) =>
    Object.keys(kinds).some(
      (kind) => plugin[kind as keyof typeof kinds] !== undefined,
    ),
  );
