import { z } from 'zod';
import { type AboutFields, aboutSchema } from './about.js';

/** Who made what a plugin brings. */
export interface PluginAuthor {
  name: string;
}

/** What every plugin has, whatever its type. */
export interface PluginBase {
  /** What people see. It does not identify the plugin. */
  name: string;
  /** Who made it. */
  author?: PluginAuthor;
  /** How the plugin presents itself. A host decides what it looks like. */
  about?: AboutFields;
}

const pluginName = z.string().trim().min(1).max(100);

export const pluginBaseSchema = z.strictObject({
  name: pluginName,
  author: z
    .strictObject({ name: z.string().trim().min(1).max(200) })
    .optional(),
  about: aboutSchema.optional(),
});
