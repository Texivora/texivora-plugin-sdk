import { z } from 'zod';
import { type AboutFields, aboutSchema } from './about.js';
import { authorSchema, type PluginAuthor } from './author.js';

/** What every plugin has, whatever its type. */
export interface PluginBase {
  /** What people see. It does not identify the plugin. */
  name: string;
  /** Who made it, or who made each part of it. */
  author?: PluginAuthor;
  /** How the plugin presents itself. A host decides what it looks like. */
  about?: AboutFields;
}

const pluginName = z.string().trim().min(1).max(100);

export const pluginBaseSchema = z.strictObject({
  name: pluginName,
  author: authorSchema.optional(),
  about: aboutSchema.optional(),
});
