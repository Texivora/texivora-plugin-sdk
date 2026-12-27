import type { PluginDescription } from './describe.js';

/** What a plugin states as facts, such as its license, from all its sections. */
export function listFacts({ sections }: Pick<PluginDescription, 'sections'>) {
  return sections.flatMap((section) =>
    section.type === 'facts' ? section.items : [],
  );
}

/**
 * Whether every word of `search` is in what a plugin shows: its name, its
 * description, who made it or a part of it, its category or its facts. `others` are more words
 * to find it by, such as an ID that the host gave it.
 */
export function matchesSearch(
  plugin: Pick<
    PluginDescription,
    'name' | 'description' | 'authors' | 'category' | 'sections'
  >,
  search: string,
  others: readonly string[] = [],
) {
  const text = [
    plugin.name,
    plugin.description,
    ...plugin.authors.map(({ name }) => name),
    plugin.category,
    ...listFacts(plugin).map(({ value }) => value),
    ...others,
  ]
    .join(' ')
    .toLocaleLowerCase();

  return search
    .toLocaleLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
