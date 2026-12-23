import { z } from 'zod';
import { InvalidContributionError } from './errors/invalid-contribution.js';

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

/** Icons a plugin adds, as an Iconify JSON set. It is data and runs no code. */
export const iconPackSchema = z
  .object({
    icons: jsonFile,
    license: z
      .object({
        /** Its name, or its SPDX identifier when it has one. */
        name: z.string().trim().min(1).max(100),
        url: z.url({ protocol: /^https$/ }).max(500),
      })
      .strict(),
    /** The icons are logos, whose owners may restrict how they are used. */
    brands: z.boolean().optional(),
  })
  .strict();

export type IconPack = z.infer<typeof iconPackSchema>;

/** What a plugin adds to the builder. */
export interface Contributions {
  iconPack?: IconPack;
}

const schemas = { iconPack: iconPackSchema };

export function assertContributions(contributions: Contributions = {}) {
  for (const [kind, contribution] of Object.entries(contributions)) {
    InvalidContributionError.invariant(
      Object.hasOwn(schemas, kind) &&
        schemas[kind as keyof typeof schemas].safeParse(contribution).success,
      { contribution: kind },
    );
  }
}
