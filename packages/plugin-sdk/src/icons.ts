import { z } from 'zod';
import { httpsUrl, packageFile, text } from './utils.js';

const licenseSchema = z.strictObject({
  /** Its name, or its SPDX identifier when it has one. */
  name: text(100),
  url: httpsUrl(),
});

/** Under which terms people can use what a plugin brings. */
export type PluginLicense = z.infer<typeof licenseSchema>;

export const iconsSchema = z.strictObject({
  /** The import specifier of the set's JSON file. */
  file: packageFile(/\.json$/i),
  license: licenseSchema,
  /** How many icons the set has. */
  count: z.int().positive().optional(),
  /** The icons are logos, whose owners may restrict how they are used. */
  brands: z.boolean().optional(),
});

/** Icons, as an Iconify JSON set. */
export type IconAssets = z.infer<typeof iconsSchema>;
