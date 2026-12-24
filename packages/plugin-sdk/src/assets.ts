import { z } from 'zod';
import { pluginName } from './plugin-name.js';

/**
 * Where a JSON file is, as an import specifier: `./icons.json` in the plugin's
 * own package, or `@scope/package/icons.json` in one it depends on. Parent
 * directories, absolute paths and web addresses are refused.
 */
const jsonFile = z
  .string()
  .max(200)
  .regex(
    /^(?:\.\/|@[a-z0-9][\w.-]*\/[a-z0-9][\w.-]*\/|[a-z0-9][\w.-]*\/)(?:\w[\w.-]*\/)*\w[\w.-]*\.json$/i,
  );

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

const icons = z
  .object({
    file: jsonFile,
    license: z
      .object({
        name: z.string().trim().min(1).max(100),
        url: z.url({ protocol: /^https$/ }).max(500),
      })
      .strict(),
    brands: z.boolean().optional(),
  })
  .strict();

const kinds = { icons: icons.optional() };

export const assetsPluginSchema = z
  .object({ type: z.literal('assets'), name: pluginName, ...kinds })
  .strict()
  .refine((plugin) =>
    Object.keys(kinds).some(
      (kind) => plugin[kind as keyof typeof kinds] !== undefined,
    ),
  );
