import type { Capability, CapabilityRef } from './capability.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { FeaturePlugin } from './feature.js';

/** Everything a plugin has under a name, offered or its own. */
export function everythingOf({
  offers,
  components,
  queries,
  actions,
}: Pick<FeaturePlugin, 'offers' | 'components' | 'queries' | 'actions'>) {
  return { ...offers, ...components, ...queries, ...actions };
}

/**
 * What `plugin` means by a name: something of its own, or something that a
 * plugin it uses offers.
 */
export function find(
  plugin: FeaturePlugin,
  { uses, name }: { uses?: string | undefined; name: string },
) {
  const owner =
    uses === undefined
      ? plugin
      : Object.hasOwn(plugin.uses ?? {}, uses) && plugin.uses?.[uses];

  if (!owner) {
    return undefined;
  }

  const things = owner === plugin ? everythingOf(owner) : (owner.offers ?? {});
  const found = Object.hasOwn(things, name) ? things[name] : undefined;

  return found && { owner, found };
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
  const { owner, found } = find(plugin, ref) ?? {};

  if (
    !owner ||
    (found?.kind !== 'query' && found?.kind !== 'action') ||
    found.kind !== ref.kind
  ) {
    throw new UnknownCapabilityError();
  }

  return { owner, name: ref.name, capability: found };
}
