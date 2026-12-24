import type {
  DescribedSection,
  DescribedSource,
  PluginDescription,
} from '@texivora/plugin-sdk';
import type { ComponentType } from 'react';

type SectionType = DescribedSection['type'];

/** What a component gets to draw one section of a plugin. */
export interface PluginSectionProps<
  Type extends SectionType = SectionType,
  Described extends PluginDescription = PluginDescription,
> {
  section: Extract<DescribedSection, { type: Type }>;
  plugin: Described;
  /** It is shown where there is little room, such as on a card. */
  preview: boolean;
}

/** What a component gets to draw a link to one of a plugin's sources. */
export interface PluginSourceProps<
  Described extends PluginDescription = PluginDescription,
> {
  source: DescribedSource;
  plugin: Described;
}

/** The application's component for each type of section. */
export type PluginSectionComponents<
  Described extends PluginDescription = PluginDescription,
> = {
  [Type in SectionType]: ComponentType<PluginSectionProps<Type, Described>>;
};

/** The application's component for each part of a plugin. */
export type PluginComponents<
  Described extends PluginDescription = PluginDescription,
> = PluginSectionComponents<Described> & {
  source: ComponentType<PluginSourceProps<Described>>;
};

/**
 * Creates the components that show any plugin, drawn with the application's
 * own. `PluginPage` shows every section, `PluginPreview` the one to show where
 * there is little room, and `PluginSources` a link to each of its sources.
 * Call it once, outside a component.
 */
export function createPluginRenderer<
  Described extends PluginDescription = PluginDescription,
>({ source: Source, ...components }: PluginComponents<Described>) {
  function PluginSection({
    section,
    ...props
  }: Omit<PluginSectionProps<SectionType, Described>, 'section'> & {
    section: DescribedSection;
  }) {
    // A plugin made with a later SDK can have sections this one can't draw.
    if (!Object.hasOwn(components, section.type)) {
      return null;
    }

    const Component = components[section.type] as ComponentType<
      PluginSectionProps<SectionType, Described>
    >;

    return <Component section={section} {...props} />;
  }

  function PluginPage({ plugin }: { plugin: Described }) {
    return plugin.sections.map((section, index) => (
      <PluginSection
        // biome-ignore lint/suspicious/noArrayIndexKey: sections keep their order
        key={index}
        section={section}
        plugin={plugin}
        preview={false}
      />
    ));
  }

  function PluginPreview({ plugin }: { plugin: Described }) {
    return plugin.preview ? (
      <PluginSection section={plugin.preview} plugin={plugin} preview />
    ) : null;
  }

  function PluginSources({ plugin }: { plugin: Described }) {
    return plugin.sources.map((source) => (
      <Source key={source.id} source={source} plugin={plugin} />
    ));
  }

  return { PluginPage, PluginPreview, PluginSources };
}
