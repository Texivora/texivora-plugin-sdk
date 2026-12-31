import type { ResolvedView, UsablePlugin } from '@texivora/plugin-sdk';
import { type ComponentType, createElement } from 'react';
import { DrawnPluginContext } from './host-context.js';

type AnyComponent = ComponentType<Record<string, unknown>>;

// React starts over what is another component than before, so each one is kept.
const forHost = new WeakMap<AnyComponent, AnyComponent>();
const forPlugins = new WeakMap<
  UsablePlugin,
  WeakMap<AnyComponent, AnyComponent>
>();

function componentsFrom(giver: UsablePlugin | undefined) {
  if (!giver) {
    return forHost;
  }

  const known = forPlugins.get(giver) ?? new WeakMap();
  forPlugins.set(giver, known);

  return known;
}

/** Draws `Given` as a part of the plugin whose code gave it to another one. */
function drawnFor(giver: UsablePlugin | undefined, Given: AnyComponent) {
  const components = componentsFrom(giver);
  const known = components.get(Given);

  if (known) {
    return known;
  }

  function GivenComponent(props: Record<string, unknown>) {
    return (
      <DrawnPluginContext value={giver}>
        {createElement(Given, props)}
      </DrawnPluginContext>
    );
  }

  components.set(Given, GivenComponent);

  return GivenComponent;
}

/**
 * What code gives to draw uses the plugins of that code, wherever it is drawn.
 * `giver` is the plugin with that code, or nothing for the host.
 */
export function withGiver(
  view: ResolvedView,
  giver: UsablePlugin | undefined,
): ResolvedView {
  return view.components.length === 0
    ? view
    : {
        ...view,
        props: {
          ...view.props,
          ...Object.fromEntries(
            view.components.map((name) => [
              name,
              drawnFor(giver, view.props[name] as AnyComponent),
            ]),
          ),
        },
      };
}
