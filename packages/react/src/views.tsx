import {
  type Component,
  type FeaturePlugin,
  InvalidViewError,
  InvalidViewsError,
  isSamePlugin,
  type ResolvedView,
  type UiPlugin,
  type UsablePlugin,
  uiPart,
} from '@texivora/plugin-sdk';
import type { ComponentType, ReactNode } from 'react';
import { DrawnPluginContext } from './host-context.js';
import type { PropsInView } from './props.js';
import { PartStyles } from './resolved-component.js';

type ComponentsIn<P extends FeaturePlugin> = NonNullable<P['components']>;

/** What goes inside a component, if it takes that. */
export type Inside<C> = C extends { children: true }
  ? { children?: ReactNode }
  : unknown;

/** A React component for each component that `P` has. */
export type PluginViews<P extends FeaturePlugin> = {
  [Name in keyof ComponentsIn<P>]: ComponentType<
    PropsInView<Extract<ComponentsIn<P>[Name], Component>> &
      Inside<ComponentsIn<P>[Name]>
  >;
};

/** How to draw the components of one plugin. */
export interface DefinedViews {
  /** The plugin whose components these are. */
  plugin: UsablePlugin;
  /** Draws what `resolveView` found, if it is of this plugin. */
  View: ComponentType<{ view: ResolvedView; children?: ReactNode }>;
}

/**
 * Binds a React component to each component that a plugin has. Keep this in a
 * file of its own, so that only a browser loads it.
 */
export function defineViews<const P extends FeaturePlugin>(
  plugin: P,
  views: PluginViews<P>,
): DefinedViews {
  const declared = Object.keys(plugin.components ?? {});
  // The mapped type above keeps the props of each one for its author.
  const components = { ...views } as unknown as Components;

  if (
    declared.length !== Object.keys(components).length ||
    declared.some((name) => !Object.hasOwn(components, name))
  ) {
    throw new InvalidViewsError();
  }

  return bindViews(plugin, components);
}

/**
 * Binds a React component to a `ui` plugin that does not say what it draws,
 * such as one that opens a dialog. Keep it in a file of its own too.
 */
export function defineView<const P extends UiPlugin>(
  plugin: P,
  View: ComponentType<PropsInView<P> & Inside<P>>,
): DefinedViews {
  if (plugin.render) {
    throw new InvalidViewsError();
  }

  return bindViews(plugin, {
    [uiPart]: View as unknown as Components[string],
  });
}

type Components = Readonly<
  Record<string, ComponentType<Record<string, unknown>>>
>;

function bindViews(plugin: UsablePlugin, components: Components): DefinedViews {
  function View({
    view,
    children,
  }: {
    view: ResolvedView;
    children?: ReactNode;
  }) {
    const { owner, name, props, styles } = view;
    const Component =
      isSamePlugin(owner, plugin) && Object.hasOwn(components, name)
        ? components[name]
        : undefined;

    if (!Component) {
      throw new InvalidViewError({ property: 'component' });
    }

    const hasParts = Object.keys(view.parts).length > 0;

    return (
      <DrawnPluginContext value={plugin}>
        <PartStyles styles={styles} />
        <Component
          {...props}
          {...(hasParts && { parts: view.parts, css: view.css })}
        >
          {children}
        </Component>
      </DrawnPluginContext>
    );
  }

  return { plugin, View };
}
