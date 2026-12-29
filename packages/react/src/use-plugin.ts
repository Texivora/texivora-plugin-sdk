import {
  createClient,
  type FeaturePlugin,
  isSamePlugin,
  UnknownCapabilityError,
  UnusedPluginError,
} from '@texivora/plugin-sdk';
import { use, useMemo } from 'react';
import { DrawnPluginContext, useHost } from './host-context.js';

/**
 * The queries and actions of a plugin. A view can use those of its own plugin,
 * and what the plugins in its `uses` offer.
 */
export function usePlugin<const P extends FeaturePlugin>(plugin: P) {
  const { run, observer } = useHost();
  const caller = use(DrawnPluginContext);

  return useMemo(() => {
    const isOwn = !caller || isSamePlugin(caller, plugin);

    if (
      !isOwn &&
      !Object.values(caller.uses ?? {}).some((used) =>
        isSamePlugin(used, plugin),
      )
    ) {
      throw new UnusedPluginError({
        plugin: plugin.name,
        caller: caller.name,
      });
    }

    return createClient(plugin, async ({ kind, name, input }) => {
      // What a plugin keeps to itself is not for others.
      if (!isOwn && !Object.hasOwn(plugin.offers ?? {}, name)) {
        throw new UnknownCapabilityError();
      }

      const end = observer?.call({ plugin, caller, kind, name });

      try {
        const result = await run({ plugin, caller, kind, name, input });
        end?.();

        return result;
      } catch (error) {
        end?.({ error });

        throw error;
      }
    });
  }, [run, observer, caller, plugin]);
}
