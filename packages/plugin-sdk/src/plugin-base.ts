import { z } from 'zod';
import { aboutSchema } from './about.js';
import { authorSchema } from './author.js';
import { text } from './utils.js';

export const pluginBaseSchema = z.strictObject({
  /** What people see. It does not identify the plugin. */
  name: text(100),
  /** Who made it, or who made each part of it. */
  author: authorSchema.optional(),
  /** How the plugin presents itself. A host decides what it looks like. */
  about: aboutSchema.optional(),
});

/** What every plugin has, whatever its type. */
export type PluginBase = z.infer<typeof pluginBaseSchema>;
