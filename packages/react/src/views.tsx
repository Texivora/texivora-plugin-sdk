import {
  type Component,
  type ComponentProps,
  type FeaturePlugin,
  InvalidViewError,
  InvalidViewsError,
  isSamePlugin,
  type ResolvedView,
} from '@texivora/plugin-sdk';
import type { ComponentType } from 'react';
import { DrawnPluginContext } from './host-context.js';

/** Everything that `P` offers or keeps to itself, by name. */
type Declared<P extends FeaturePlugin> = NonNullable<P['offers']> &
  NonNullable<P['components']>;

type ComponentName<P extends FeaturePlugin> = {
  [Name in keyof Declared<P>]: Declared<P>[Name] extends Component
    ? Name
    : never;
}[keyof Declared<P>];

/** A React component for each component that `P` has, offered or its own. */
export type PluginViews<P extends FeaturePlugin> = {
  [Name in ComponentName<P>]: ComponentType<
    ComponentProps<Extract<Declared<P>[Name], Component>>
  >;
};

/** How to draw the components of one plugin. */
export interface DefinedViews {
  /** The plugin whose components these are. */
  plugin: FeaturePlugin;
  /** Draws what `resolveView` found, if it is of this plugin. */
  View: ComponentType<{ view: ResolvedView }>;
}

/**
 * Binds a React component to each component that a plugin has. Keep this in a
 * file of its own, so that only a browser loads it.
 */
export function defineViews<const P extends FeaturePlugin>(
  plugin: P,
  views: PluginViews<P>,
): DefinedViews {
  const declared = Object.entries({ ...plugin.offers, ...plugin.components })
    .filter(([, { kind }]) => kind === 'component')
    .map(([name]) => name);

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

  function View({ view: { owner, name, props } }: { view: ResolvedView }) {
    const Component =
      isSamePlugin(owner, plugin) && Object.hasOwn(components, name)
        ? components[name]
        : undefined;

    if (!Component) {
      throw new InvalidViewError({ property: 'component' });
    }

    return (
      <DrawnPluginContext value={plugin}>
        <Component {...props} />
      </DrawnPluginContext>
    );
  }

  return { plugin, View };
}
