import { z } from 'zod';
import { type AboutFields, aboutSchema } from './about.js';

/** What every plugin has, whatever its type. */
export interface PluginBase {
  /** What people see. It does not identify the plugin. */
  name: string;
  /** How the plugin presents itself. A host decides what it looks like. */
  about?: AboutFields;
}

const pluginName = z.string().trim().min(1).max(100);

export const pluginBaseSchema = z.strictObject({
  name: pluginName,
  about: aboutSchema.optional(),
});
