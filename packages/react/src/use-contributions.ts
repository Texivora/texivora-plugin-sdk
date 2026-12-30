import {
  contributionsTo,
  type FeaturePlugin,
  type PlaceholderName,
} from '@texivora/plugin-sdk';
import { useEffect, useMemo } from 'react';
import { useHost } from './host-context.js';

/**
 * Everything that the host's plugins put in a placeholder of `owner`, in order.
 * Each has an `id` of its own, and the `plugin` that `PluginView` needs.
 */
export function useContributions<
  const Owner extends FeaturePlugin,
  Name extends PlaceholderName<Owner>,
>(owner: Owner, name: Name) {
  const { plugins, observer } = useHost();
  const contributions = useMemo(
    () =>
      plugins.flatMap(({ plugin }, index) =>
        // A `ui` plugin puts nothing anywhere. Others do that with it.
        plugin.type === 'ui'
          ? []
          : contributionsTo(plugin, owner, name).map((contribution) => ({
              ...contribution,
              // Two plugins can use the same key.
              id: `${index}.${contribution.key}`,
              plugin,
            })),
      ),
    [plugins, owner, name],
  );

  useEffect(
    () => observer?.placeholder({ owner, name, contributions }),
    [observer, owner, name, contributions],
  );

  return contributions;
}
