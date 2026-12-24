import { z } from 'zod';
import { packageFile } from './package-file.js';
import { type PluginBase, pluginBaseSchema } from './plugin-base.js';

/** Icons, as an Iconify JSON set. */
export interface IconAssets {
  /** The import specifier of the set's JSON file. */
  file: string;
  license: {
    /** Its name, or its SPDX identifier when it has one. */
    name: string;
    url: string;
  };
  /** The icons are logos, whose owners may restrict how they are used. */
  brands?: boolean;
}

/** What an `assets` plugin can hold. It needs at least one kind. */
export interface AssetsFields {
  icons?: IconAssets;
}

/** A plugin that brings `Assets`: any, or exactly those it was defined with. */
export type AssetPlugin<Assets extends AssetsFields = AssetsFields> =
  PluginBase & { type: 'assets' } & Assets;

const icons = z.strictObject({
  file: packageFile(/\.json$/i),
  license: z.strictObject({
    name: z.string().trim().min(1).max(100),
    url: z.url({ protocol: /^https$/ }).max(500),
  }),
  brands: z.boolean().optional(),
});

const kinds = { icons: icons.optional() };

export const assetsPluginSchema = pluginBaseSchema
  .extend({ type: z.literal('assets'), ...kinds })
  .refine((plugin) =>
    Object.keys(kinds).some(
      (kind) => plugin[kind as keyof typeof kinds] !== undefined,
    ),
  );
