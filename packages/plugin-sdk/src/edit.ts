import type { AboutFields } from './about.js';
import { namesOf, type PluginAuthor } from './author.js';
import type { AssetEdits, PluginEdits } from './edits.js';
import { InvalidPluginError } from './errors/invalid-plugin.js';
import { LockedFieldError } from './errors/locked-field.js';
import type { IconAssets } from './icons.js';
import type { Plugin } from './plugin.js';
import { isRecord } from './utils.js';

/** The parts of a plugin that can be allowed to change. */
interface EditableParts {
  name: string;
  author: PluginAuthor;
  about: AboutFields;
  icons: IconAssets;
}

type Leaf = string | number | boolean | readonly unknown[];

/** Changes to any part of `T`. What is left out stays as it is. */
type ChangesTo<T> = T extends Leaf
  ? T
  : { [Key in keyof T]?: ChangesTo<NonNullable<T[Key]>> | undefined };

/** Changes to the parts of `T` that are `true` in `Edits`. */
type AllowedChanges<Edits, T> = Edits extends true
  ? ChangesTo<T>
  : Edits extends object
    ? {
        [Key in keyof Edits & keyof T as Edits[Key] extends false
          ? never
          : Key]?:
          | AllowedChanges<
              NonNullable<Edits[Key]>,
              Key extends 'author' ? AuthorFor<Edits[Key]> : NonNullable<T[Key]>
            >
          | undefined;
      }
    : never;

/** A name on its own is only for a plugin that lets any author change. */
type AuthorFor<Edits> = Edits extends object
  ? Extract<PluginAuthor, object>
  : PluginAuthor;

/** The changes that `edit` takes for a plugin with these `Edits`. */
export type PluginChanges<Edits extends PluginEdits = AssetEdits> =
  AllowedChanges<Edits, EditableParts>;

/** The path of a change to something that is not `true` in the edits. */
function findLocked(
  edits: unknown,
  changes: Readonly<Record<string, unknown>>,
): string[] | undefined {
  for (const [key, change] of Object.entries(changes)) {
    const allowed =
      isRecord(edits) && Object.hasOwn(edits, key) ? edits[key] : false;

    if (change === undefined || allowed === true) {
      continue;
    }

    if (!isRecord(allowed) || !isRecord(change)) {
      return [key];
    }

    const locked = findLocked(allowed, change);

    if (locked) {
      return [key, ...locked];
    }
  }

  return undefined;
}

/**
 * A part of a plugin with changes made to it. What the changes leave out stays
 * as it is, and an empty text removes the part it is for.
 */
function merge(before: unknown, change: unknown): unknown {
  if (change === undefined) {
    return before;
  }

  if (!isRecord(change)) {
    return typeof change === 'string' && !change.trim() ? undefined : change;
  }

  const parts = isRecord(before) ? before : {};
  const changed = Object.entries(change).map(([key, value]) => [
    key,
    merge(Object.hasOwn(parts, key) ? parts[key] : undefined, value),
  ]);
  const kept = Object.entries({
    ...parts,
    ...Object.fromEntries(changed),
  }).filter(([, value]) => value !== undefined);

  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}

/** The names with changes made to them, as briefly as they were written. */
function mergeAuthor({ name, author }: Plugin, changes: unknown) {
  const before = namesOf(author);
  const merged = merge(before, changes);
  const after = isRecord(merged) ? merged : {};

  // Who made something can be corrected, but not taken away.
  const lost = Object.keys(before).find((part) => !Object.hasOwn(after, part));

  if (lost !== undefined) {
    throw new InvalidPluginError({
      property: `author.${lost}`,
      plugin: name,
    });
  }

  return typeof author !== 'object' &&
    Object.keys(after).every((part) => part === 'plugin')
    ? after['plugin']
    : after;
}

/**
 * The plugin with changes made to it, as data that is not checked yet. It
 * refuses to change what is not `true` in the plugin's `edits`.
 */
export function applyChanges(plugin: Plugin, changes: unknown) {
  if (!isRecord(changes)) {
    throw new InvalidPluginError({ property: '', plugin: plugin.name });
  }

  const { author } = changes;
  const named = {
    ...changes,
    author: typeof author === 'string' ? { plugin: author } : author,
  };
  const locked = findLocked(plugin.edits, named);

  if (locked) {
    throw new LockedFieldError({ property: locked.join('.') });
  }

  return merge(
    plugin,
    author === undefined
      ? named
      : { ...named, author: mergeAuthor(plugin, named.author) },
  );
}
