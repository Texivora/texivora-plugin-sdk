import type { DescribedSection, PluginDescription } from '@texivora/plugin-sdk';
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

/** The application's component for each type of section. */
export type PluginSectionComponents<
  Described extends PluginDescription = PluginDescription,
> = {
  [Type in SectionType]: ComponentType<PluginSectionProps<Type, Described>>;
};

/**
 * Creates the components that show any plugin, drawn with the application's
 * own. `PluginPage` shows every section, and `PluginPreview` the one to show
 * where there is little room. Call it once, outside a component.
 */
export function createPluginRenderer<
  Described extends PluginDescription = PluginDescription,
>(components: PluginSectionComponents<Described>) {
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

  return { PluginPage, PluginPreview };
}
