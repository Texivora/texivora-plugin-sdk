import type {
  GivenComponents,
  ResolvedView,
  UsablePlugin,
} from '@texivora/plugin-sdk';
import { type ComponentType, createElement, use, useMemo } from 'react';
import { DrawnPluginContext } from './host-context.js';

type Props = Readonly<Record<string, unknown>>;
type AnyComponent = ComponentType<Props>;
type Drawn = {
  giver: UsablePlugin | undefined;
  components: GivenComponents;
  Component: AnyComponent;
};

// React starts over what is another component than before, so each one is kept.
const known = new WeakMap<AnyComponent, Drawn[]>();

function isSame(one: GivenComponents, other: GivenComponents): boolean {
  const parts = Object.entries(one);

  return (
    parts.length === Object.keys(other).length &&
    parts.every(
      ([name, inside]) =>
        Object.hasOwn(other, name) && isSame(inside, other[name]!),
    )
  );
}

/**
 * Draws `Given` as a part of the plugin whose code gave it to another one. That
 * one can give it `components` in turn, which are its own.
 */
function drawnFor(
  giver: UsablePlugin | undefined,
  Given: AnyComponent,
  components: GivenComponents,
) {
  const all = known.get(Given) ?? [];
  const same = all.find(
    (one) => one.giver === giver && isSame(one.components, components),
  );

  if (same) {
    return same.Component;
  }

  function GivenComponent(props: Props) {
    const drawer = use(DrawnPluginContext);
    const own = useMemo(
      () => givenBy(drawer, props, components),
      [drawer, props],
    );

    return (
      <DrawnPluginContext value={giver}>
        {createElement(Given, own)}
      </DrawnPluginContext>
    );
  }

  known.set(Given, [...all, { giver, components, Component: GivenComponent }]);

  return GivenComponent;
}

/** The same props, of which each component is a part of `giver`. */
function givenBy(
  giver: UsablePlugin | undefined,
  props: Props,
  components: GivenComponents,
): Record<string, unknown> {
  return {
    ...props,
    ...Object.fromEntries(
      Object.entries(components).flatMap(([name, inside]) =>
        // It can be left out.
        Object.hasOwn(props, name) && props[name]
          ? [[name, drawnFor(giver, props[name] as AnyComponent, inside)]]
          : [],
      ),
    ),
  };
}

/**
 * What code gives to draw uses the plugins of that code, wherever it is drawn.
 * `giver` is the plugin with that code, or nothing for the host.
 */
export function withGiver(
  view: ResolvedView,
  giver: UsablePlugin | undefined,
): ResolvedView {
  return { ...view, props: givenBy(giver, view.props, view.components) };
}
