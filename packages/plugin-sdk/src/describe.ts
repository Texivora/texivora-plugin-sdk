import type {
  AboutSection,
  AboutSource,
  Fact,
  FactsSection,
  GalleryItem,
  GallerySection,
  TextSection,
} from './about.js';
import { authorLabel, namesOf } from './author.js';
import { type CapabilityRef, capabilitiesOf } from './capability.js';
import type { FeaturePlugin } from './feature.js';
import type { IconAssets } from './icons.js';
import type { Plugin, PluginType } from './plugin.js';
import type { Placeholder } from './settings-and-placeholders.js';

export interface DescribedGalleryItem extends GalleryItem {
  label: string;
}

/** A gallery whose items all have a label. */
export interface DescribedGallery extends GallerySection {
  items: readonly DescribedGalleryItem[];
}

export type DescribedSection = TextSection | DescribedGallery | FactsSection;

/** A place that has more about a plugin, ready to link to. */
export interface DescribedSource extends Omit<AboutSource, 'icon'> {
  /** The name the plugin gives it. */
  id: string;
  /** Where the host serves its icon. */
  iconUrl?: string;
}

/** Who made a part of a plugin. */
export interface DescribedAuthor {
  /** The part, such as `plugin` or `icons`. */
  id: string;
  /** What to show before the name, such as `Icons by`. */
  label: string;
  name: string;
}

/** Everything there is to show about a plugin, as plain data. */
export interface PluginDescription {
  type: PluginType;
  name: string;
  description: string;
  /** Who made it, for each part that names someone, in order. */
  authors: readonly DescribedAuthor[];
  category: string;
  /** Where the host serves the plugin's own icon. */
  iconUrl?: string;
  /** Where what it brings comes from, in order. */
  sources: readonly DescribedSource[];
  /** What to show of it where there is little room. */
  preview?: DescribedSection;
  /** What its own page shows, in order. */
  sections: readonly DescribedSection[];
}

export interface DescribeOptions {
  /** Where the host serves the license, instead of the plugin's address. */
  licenseUrl?: string;
  /** Where the host serves the plugin's own icon, if it has one. */
  iconUrl?: string;
  /** Where the host serves the icons of its sources, by their names. */
  sourceIconUrls?: Readonly<Record<string, string>>;
}

const capabilityLabels: Record<CapabilityRef['kind'], string> = {
  query: 'Can read',
  action: 'Can change',
};

function describeSection(section: AboutSection): DescribedSection {
  if (section.type !== 'gallery') {
    return section;
  }

  return {
    ...section,
    items: section.items.map((item) => ({
      ...item,
      label: item.label ?? item.icon,
    })),
  };
}

function describeSources(
  sources: Readonly<Record<string, AboutSource>>,
  { sourceIconUrls = {} }: DescribeOptions,
) {
  return Object.entries(sources).map(
    ([id, { icon, label, url }]): DescribedSource => {
      const iconUrl =
        icon && Object.hasOwn(sourceIconUrls, id)
          ? sourceIconUrls[id]
          : undefined;

      return { id, label, url, ...(iconUrl && { iconUrl }) };
    },
  );
}

function iconSections(
  { brands, license }: IconAssets,
  { licenseUrl = license.url }: DescribeOptions,
): DescribedSection[] {
  const terms: FactsSection = {
    type: 'facts',
    items: [{ label: 'License', value: license.name, url: licenseUrl }],
  };

  if (!brands) {
    return [terms];
  }

  return [
    {
      type: 'text',
      text: 'Logos are trademarks of their owners, who may limit how you use them.',
    },
    terms,
  ];
}

/** What its queries and actions let people do, by their labels. */
function capabilitySections(plugin: FeaturePlugin): DescribedSection[] {
  const items = (['query', 'action'] as const).flatMap((kind): Fact[] => {
    const labels = [...capabilitiesOf(plugin, kind).values()].map(
      ({ label }) => label,
    );

    return labels.length > 0
      ? [{ label: capabilityLabels[kind], value: labels.join(', ') }]
      : [];
  });

  return items.length > 0
    ? [{ type: 'facts', title: 'What it can do', items }]
    : [];
}

/** What it puts in each placeholder, as the owner of that presents it. */
function contributionSections({
  uses = {},
  contributes = [],
}: FeaturePlugin): DescribedSection[] {
  const sections = new Map<Placeholder, Fact[]>();

  for (const { to, value } of contributes) {
    const { [to.uses]: owner } = uses;
    const placeholder =
      owner?.type === 'feature' ? owner.placeholders?.[to.name] : undefined;

    if (placeholder?.describe) {
      sections.set(placeholder, [
        ...(sections.get(placeholder) ?? []),
        placeholder.describe(value as never),
      ]);
    }
  }

  return [...sections].map(([{ label }, items]) => ({
    type: 'facts',
    title: label,
    items,
  }));
}

/** What follows from the plugin's own fields, so no author has to repeat it. */
function ownSections(plugin: Plugin, options: DescribeOptions) {
  switch (plugin.type) {
    case 'assets':
      return plugin.icons ? iconSections(plugin.icons, options) : [];
    case 'feature':
      return [...contributionSections(plugin), ...capabilitySections(plugin)];
    case 'ui':
      return [];
  }
}

function defaultCategory(plugin: Plugin) {
  switch (plugin.type) {
    case 'assets':
      return plugin.icons ? 'Icons' : 'Assets';
    case 'feature':
      return 'Feature';
    case 'ui':
      return 'Interface';
  }
}

/** What a plugin says about itself when its author wrote no description. */
export function generatedDescription(plugin: Plugin) {
  const count = plugin.type === 'assets' ? plugin.icons?.count : undefined;

  if (count === undefined) {
    return '';
  }

  const icons = `${count.toLocaleString('en-US')} ${count === 1 ? 'icon' : 'icons'}`;

  const names = namesOf(plugin.author);
  const author = names['icons'] ?? names['plugin'];

  return author ? `${icons} by ${author}.` : `${icons}.`;
}

/**
 * Everything there is to show about a plugin: what its `about` says, then what
 * its own fields say, such as its license. The result is plain data, so a
 * server can send it to a browser.
 */
export function describePlugin(
  plugin: Plugin,
  options: DescribeOptions = {},
): PluginDescription {
  const authored = (plugin.about?.sections ?? []).map(describeSection);
  const preview = authored.find((section) => section.type === 'gallery');
  const { icon, sources = {} } = plugin.about ?? {};

  return {
    type: plugin.type,
    name: plugin.name,
    description: plugin.about?.description ?? generatedDescription(plugin),
    authors: Object.entries(namesOf(plugin.author)).map(([id, name]) => ({
      id,
      label: authorLabel(id),
      name,
    })),
    category: plugin.about?.category ?? defaultCategory(plugin),
    ...(icon && options.iconUrl && { iconUrl: options.iconUrl }),
    sources: describeSources(sources, options),
    ...(preview && { preview }),
    sections: [...authored, ...ownSections(plugin, options)],
  };
}
