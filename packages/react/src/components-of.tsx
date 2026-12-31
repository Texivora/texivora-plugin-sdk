import {
  type Component,
  type CreateDefinePlugin,
  type DefinePlugin,
  type Drawing,
  type FeaturePlugin,
  isSamePlugin,
  loadPlugin,
  type PartOf,
  resolveComponent,
  type UiPlugin,
  UnusedPluginError,
  type UsablePlugin,
  uiPart,
} from '@texivora/plugin-sdk';
import { type ComponentType, type ReactNode, use } from 'react';
import { DrawnPluginContext } from './host-context.js';
import type { PropsFromCode } from './props.js';
import { ResolvedComponent } from './resolved-component.js';
import type { Inside } from './views.js';

/** CSS for its parts. Of several for one part, a later one wins. */
type StyledInCode<Part extends string> = [Part] extends [never]
  ? unknown
  : {
      css?:
        | { readonly [Name in Part]?: string | readonly (string | undefined)[] }
        | undefined;
    };

/** What the code of a plugin gives a component of another one. */
type Given<C extends Component> = PropsFromCode<C> &
  StyledInCode<PartOf<C>> &
  Inside<C>;

/** A React component for each one of `P` that others can use. */
export type UsedComponents<P extends FeaturePlugin> = {
  readonly [Name in keyof NonNullable<P['components']> as NonNullable<
    P['components']
  >[Name] extends { internal: true }
    ? never
    : Name]: ComponentType<
    Given<Extract<NonNullable<P['components']>[Name], Component>>
  >;
};

/**
 * What was given, without the `data-*` attributes that tools for developers put
 * on every element, such as where it is in the code. JSX lets anyone write
 * those, and no component can have a prop with such a name.
 */
function withoutMarks(given: Record<string, unknown>) {
  return Object.fromEntries(
    Object.entries(given).filter(([name]) => !name.startsWith('data-')),
  );
}

/** One component of a plugin, for the code of another one. */
function usedComponent(plugin: UsablePlugin, name: string) {
  function Used({
    children,
    ...given
  }: Record<string, unknown> & { children?: ReactNode }) {
    const caller = use(DrawnPluginContext);

    if (
      caller &&
      !isSamePlugin(caller, plugin) &&
      !Object.values(caller.uses ?? {}).some((used) =>
        isSamePlugin(used, plugin),
      )
    ) {
      throw new UnusedPluginError({
        plugin: plugin.name,
        caller: caller.name,
      });
    }

    return (
      <ResolvedComponent
        view={resolveComponent(plugin, name, withoutMarks(given))}
      >
        {/* What is inside belongs to the plugin that put it there. A view can
            ask whether there is anything. */}
        {children === undefined || children === null || children === false ? (
          children
        ) : (
          <DrawnPluginContext value={caller}>{children}</DrawnPluginContext>
        )}
      </ResolvedComponent>
    );
  }

  Used.displayName =
    plugin.type === 'ui' ? plugin.name : `${plugin.name}.${name}`;

  return Used;
}

/**
 * The components of a plugin, for the views of one that has it in its `uses`.
 * Call it once, outside a component.
 */
export function componentsOf<const P extends FeaturePlugin>(
  plugin: P,
): UsedComponents<P> {
  return Object.fromEntries(
    Object.entries(plugin.components ?? {})
      .filter(([, { internal }]) => !internal)
      .map(([name]) => [name, usedComponent(plugin, name)]),
  ) as unknown as UsedComponents<P>;
}

/** A `ui` plugin is the React component that it is about, too. */
interface DrawnByReact extends Drawing {
  readonly drawn: ComponentType<
    // One with no props, parts or children has nothing of a component.
    this['ui'] extends Component ? Given<this['ui']> : Given<{}>
  >;
}

/**
 * The `definePlugin` of the SDK, of which a `ui` plugin is a React component as
 * well. Other plugins have it in their `uses`, and their code draws it.
 */
export const definePlugin: DefinePlugin<DrawnByReact> = (plugin) => {
  const defined = loadPlugin(plugin);

  return (
    defined.type === 'ui'
      ? Object.defineProperties(
          componentOf(defined),
          // With what makes it this plugin, and its methods.
          Object.getOwnPropertyDescriptors(defined),
        )
      : defined
  ) as never;
};

/**
 * The `createDefinePlugin` of the SDK, for the `definePlugin` of this package.
 */
export const createDefinePlugin: CreateDefinePlugin<DrawnByReact> =
  (defaults) => (plugin) =>
    definePlugin({ ...defaults, ...(plugin as object) } as never) as never;

/**
 * The React component of a `ui` plugin that was defined without React, such as
 * one that was loaded.
 */
export function componentOf<const P extends UiPlugin>(
  plugin: P,
): ComponentType<Given<P>> {
  return usedComponent(plugin, uiPart) as unknown as ComponentType<Given<P>>;
}
