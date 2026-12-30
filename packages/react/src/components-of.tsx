import {
  type ActionRef,
  type Component,
  type FeaturePlugin,
  isSamePlugin,
  type PartOf,
  type PropsInput,
  type PropsOf,
  resolveComponent,
  type UiPlugin,
  UnusedPluginError,
  type UsablePlugin,
  uiPart,
} from '@texivora/plugin-sdk';
import { type ComponentType, type ReactNode, use } from 'react';
import { DrawnPluginContext } from './host-context.js';
import { ResolvedComponent } from './resolved-component.js';
import type { Inside } from './views.js';

type Props<C extends Component> = PropsInput<PropsOf<C>>;

/** Its props, with a function for each one that does an action. */
type PropsInCode<C extends Component> = {
  [Name in keyof Props<C>]:
    | Exclude<Props<C>[Name], ActionRef>
    | ([Extract<Props<C>[Name], ActionRef>] extends [never]
        ? never
        : () => unknown);
};

/** CSS for its parts. Of several for one part, a later one wins. */
type StyledInCode<Part extends string> = [Part] extends [never]
  ? unknown
  : {
      css?:
        | { readonly [Name in Part]?: string | readonly (string | undefined)[] }
        | undefined;
    };

/** What the code of a plugin gives a component of another one. */
type Given<C extends Component> = PropsInCode<C> &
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
      <ResolvedComponent view={resolveComponent(plugin, name, given)}>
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

/** The same for a `ui` plugin, which is one component. */
export function componentOf<const P extends UiPlugin>(
  plugin: P,
): ComponentType<Given<P>> {
  return usedComponent(plugin, uiPart) as unknown as ComponentType<Given<P>>;
}
