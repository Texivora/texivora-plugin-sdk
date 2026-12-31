import { z } from 'zod';
import { aboutSchema } from './about.js';
import { authorSchema } from './author.js';
import { text } from './utils.js';

export const pluginBaseSchema = z.strictObject({
  /** What people see. It does not identify the plugin. */
  name: text(100),
  /**
   * The version that it starts at, such as `1.0.0`. Later ones follow from what
   * changed, unless this one is higher.
   */
  version: z
    .string()
    .regex(/^(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})\.(0|[1-9]\d{0,8})$/)
    .optional(),
  /** Who made it, or who made each part of it. */
  author: authorSchema.optional(),
  /** How the plugin presents itself. A host decides what it looks like. */
  about: aboutSchema.optional(),
  /**
   * Whether code can give its components `data-*` attributes, such as those of
   * tests and developer tools. Without it, they are refused like any other
   * prop that a component does not have.
   */
  dataAttributes: z.boolean().optional(),
});

/** Only a plugin with icons of its own can show them. */
export function refuseGallery(
  { about }: PluginBase,
  context: { addIssue(issue: { code: 'custom'; path: PropertyKey[] }): void },
) {
  const index =
    about?.sections?.findIndex(({ type }) => type === 'gallery') ?? -1;

  if (index >= 0) {
    context.addIssue({
      code: 'custom',
      path: ['about', 'sections', index, 'type'],
    });
  }
}

/** What every plugin has, whatever its type. */
export type PluginBase = z.infer<typeof pluginBaseSchema>;
