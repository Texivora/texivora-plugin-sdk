import {
  type Component,
  type ComponentProps,
  type FeaturePlugin,
  InvalidViewError,
  InvalidViewsError,
  isSamePlugin,
  type ResolvedView,
} from '@texivora/plugin-sdk';
import type { ComponentType, ReactNode } from 'react';
import { DrawnPluginContext } from './host-context.js';

type Components<P extends FeaturePlugin> = NonNullable<P['components']>;

/** What goes inside a component, if it takes that. */
export type Inside<C> = C extends { children: true }
  ? { children?: ReactNode }
  : unknown;

/** A React component for each component that `P` has. */
export type PluginViews<P extends FeaturePlugin> = {
  [Name in keyof Components<P>]: ComponentType<
    ComponentProps<Extract<Components<P>[Name], Component>> &
      Inside<Components<P>[Name]>
  >;
};

/** How to draw the components of one plugin. */
export interface DefinedViews {
  /** The plugin whose components these are. */
  plugin: FeaturePlugin;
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
  const components = { ...views } as unknown as Record<
    string,
    ComponentType<Record<string, unknown>>
  >;

  if (
    declared.length !== Object.keys(components).length ||
    declared.some((name) => !Object.hasOwn(components, name))
  ) {
    throw new InvalidViewsError();
  }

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
        {/* React puts each one in the head, once for the whole page. */}
        {styles.map(({ className, css }) => (
          <style key={className} href={className} precedence='plugins'>
            {css}
          </style>
        ))}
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
