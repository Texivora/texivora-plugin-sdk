import {
  contributionsTo,
  type FeaturePlugin,
  type PlaceholderName,
  resolveCapability,
} from '@texivora/plugin-sdk';
import { useEffect, useMemo } from 'react';
import { useHost } from './host-context.js';

/** Who made a plugin and what it is called, whichever way its author is given. */
function nameOf({ author, name }: FeaturePlugin) {
  return JSON.stringify([
    typeof author === 'object' ? author['plugin'] : author,
    name,
  ]);
}

/**
 * Everything that the host's plugins put in a placeholder of `owner`, in order.
 * Each has an `id` of its own, and the `plugin` that `PluginView` needs. One
 * that `needs` something the host does not allow is left out.
 */
export function useContributions<
  const Owner extends FeaturePlugin,
  Name extends PlaceholderName<Owner>,
>(owner: Owner, name: Name) {
  const { plugins, allows, observer } = useHost();
  const contributions = useMemo(
    () =>
      plugins.flatMap(({ plugin }) =>
        // A `ui` plugin puts nothing anywhere. Others do that with it.
        plugin.type === 'ui'
          ? []
          : contributionsTo(plugin, owner, name)
              .filter(({ needs }) => {
                if (!needs || !allows) {
                  return true;
                }

                const { owner, name } = resolveCapability(plugin, needs);

                return allows({ plugin: owner, kind: needs.kind, name });
              })
              .map((contribution) => ({
                ...contribution,
                // Two plugins can use the same key. An app can keep this one, so
                // it does not depend on which other plugins there are.
                id: `${nameOf(plugin)}.${contribution.key}`,
                plugin,
              })),
      ),
    [plugins, allows, owner, name],
  );

  useEffect(
    () => observer?.placeholder({ owner, name, contributions }),
    [observer, owner, name, contributions],
  );

  return contributions;
}
