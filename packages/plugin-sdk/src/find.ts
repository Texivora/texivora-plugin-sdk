import type { Action, Capability, CapabilityRef, Query } from './capability.js';
import type { Component } from './components.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { FeaturePlugin } from './feature.js';
import type { Placeholder, Setting } from './settings-and-placeholders.js';
import type { UiFields, UiPlugin } from './ui.js';

/** A plugin that others can use. */
export type UsablePlugin = FeaturePlugin | UiPlugin;

/** The name of what a `ui` plugin draws, as that is all that it has. */
export const uiPart = 'component';

/** Everything that a plugin can have under a name, by the field it is in. */
export interface PartFields {
  queries: Query;
  actions: Action;
  components: Component;
  placeholders: Placeholder;
  settings: Setting;
}

/** What `P` has in a field, or nothing. */
export type PartsIn<P, Field extends keyof PartFields> = P extends {
  [Name in Field]?: infer Parts;
}
  ? [NonNullable<Parts>] extends [never]
    ? Record<never, never>
    : NonNullable<Parts>
  : Record<never, never>;

/** One thing that a plugin has under a name, and what kind of thing it is. */
export type Part =
  | { kind: 'query'; part: Query }
  | { kind: 'action'; part: Action }
  | { kind: 'component'; part: Component }
  | { kind: 'placeholder'; part: Placeholder }
  | { kind: 'setting'; part: Setting };

function named<Kind extends Part['kind'], Found>(
  kind: Kind,
  parts: Readonly<Record<string, Found>> = {},
) {
  return Object.entries(parts).map(
    ([name, part]) => [name, { kind, part }] as const,
  );
}

/** The component that a `ui` plugin is. */
export function componentOfUi({ props, parts, children }: UiFields): Component {
  return {
    ...(props && { props }),
    ...(parts && { parts }),
    ...(children && { children }),
  };
}

/** Everything that a plugin has under a name. */
export function partsOf(plugin: UsablePlugin): ReadonlyMap<string, Part> {
  if (plugin.type === 'ui') {
    return new Map([
      [uiPart, { kind: 'component', part: componentOfUi(plugin) }],
    ]);
  }

  const { queries, actions, components, placeholders, settings } = plugin;

  return new Map<string, Part>([
    ...named('query', queries),
    ...named('action', actions),
    ...named('component', components),
    ...named('placeholder', placeholders),
    ...named('setting', settings),
  ]);
}

/** Whether only its own plugin can use it. */
export function isInternal({ part }: Part) {
  return 'internal' in part && part.internal === true;
}

/**
 * What `plugin` means by a name: something of its own, or something of a plugin
 * it uses that is not internal.
 */
export function find(
  plugin: UsablePlugin,
  { uses, name }: { uses?: string | undefined; name: string },
): ({ owner: UsablePlugin } & Part) | undefined {
  const owner =
    uses === undefined
      ? plugin
      : Object.hasOwn(plugin.uses ?? {}, uses) && plugin.uses?.[uses];
  const found = owner ? partsOf(owner).get(name) : undefined;

  return owner && found && (owner === plugin || !isInternal(found))
    ? { owner, ...found }
    : undefined;
}

/** A query or an action, and the plugin that has it. */
export interface ResolvedCapability {
  owner: FeaturePlugin;
  name: string;
  capability: Capability;
}

/** Finds the query or action that `plugin` means, such as in `needs`. */
export function resolveCapability(
  plugin: FeaturePlugin,
  ref: CapabilityRef,
): ResolvedCapability {
  const found = find(plugin, ref);

  if (
    (found?.kind !== 'query' && found?.kind !== 'action') ||
    found.kind !== ref.kind ||
    found.owner.type !== 'feature'
  ) {
    throw new UnknownCapabilityError();
  }

  return { owner: found.owner, name: ref.name, capability: found.part };
}
