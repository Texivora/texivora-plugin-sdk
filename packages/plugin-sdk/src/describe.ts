import type {
  AboutSection,
  Fact,
  FactsSection,
  GalleryItem,
  GallerySection,
  TextSection,
} from './about.js';
import type { IconAssets } from './assets.js';
import type { Permission, PermissionDefinition } from './capability.js';
import type { Plugin, PluginType } from './plugin.js';

export interface DescribedGalleryItem extends GalleryItem {
  label: string;
}

/** A gallery whose items all have a label. */
export interface DescribedGallery extends GallerySection {
  items: readonly DescribedGalleryItem[];
}

export type DescribedSection = TextSection | DescribedGallery | FactsSection;

/** Everything there is to show about a plugin, as plain data. */
export interface PluginDescription {
  type: PluginType;
  name: string;
  description: string;
  category: string;
  /** Where the host serves the plugin's own icon. */
  iconUrl?: string;
  /** Where the source of what it brings is. */
  source?: string;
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
}

const permissionLabels: Record<Permission, string> = {
  read: 'Can read',
  write: 'Can change',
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

function permissionSections(
  permissions: Readonly<Partial<Record<Permission, PermissionDefinition>>>,
): DescribedSection[] {
  const items = Object.entries(permissions).map(
    ([permission, { description }]): Fact => ({
      label: permissionLabels[permission as Permission],
      value: description,
    }),
  );

  return items.length > 0
    ? [{ type: 'facts', title: 'What it can do', items }]
    : [];
}

/** What follows from the plugin's own fields, so no author has to repeat it. */
function ownSections(plugin: Plugin, options: DescribeOptions) {
  switch (plugin.type) {
    case 'assets':
      return plugin.icons ? iconSections(plugin.icons, options) : [];
    case 'feature':
      return permissionSections(plugin.permissions ?? {});
  }
}

function defaultCategory(plugin: Plugin) {
  switch (plugin.type) {
    case 'assets':
      return plugin.icons ? 'Icons' : 'Assets';
    case 'feature':
      return 'Feature';
  }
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
  const { icon, source } = plugin.about ?? {};

  return {
    type: plugin.type,
    name: plugin.name,
    description: plugin.about?.description ?? '',
    category: plugin.about?.category ?? defaultCategory(plugin),
    ...(icon && options.iconUrl && { iconUrl: options.iconUrl }),
    ...(source && { source }),
    ...(preview && { preview }),
    sections: [...authored, ...ownSections(plugin, options)],
  };
}
