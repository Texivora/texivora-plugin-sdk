import { z } from 'zod';

/**
 * Who made what, by its part of the plugin. `plugin` is the plugin itself, and
 * `icons` the icons it brings.
 */
export type PluginAuthors = Readonly<Record<string, string>>;

/** Who made a plugin. A name on its own is the same as `{ plugin: name }`. */
export type PluginAuthor = string | PluginAuthors;

/** Starts with a letter, because an object moves numbers to its front. */
const part = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/i);

/** An author whose names follow `name`. */
export function authorOf(name: z.ZodString) {
  return z.union([
    name,
    z.record(part, name).refine((names) => Object.keys(names).length <= 10),
  ]);
}

export const authorName = z.string().trim().max(200);
export const authorSchema = authorOf(authorName.min(1)).refine(
  (author) => Object.keys(namesOf(author)).length > 0,
);

/** The names in an author, by part. */
export function namesOf(author: PluginAuthor = {}): PluginAuthors {
  return typeof author === 'string' ? { plugin: author } : author;
}

/** How a part is introduced before the name of who made it. */
export function authorLabel(part: string) {
  return `${part.charAt(0).toUpperCase()}${part.slice(1)} by`;
}
