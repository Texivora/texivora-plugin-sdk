import {
  type Client,
  createClient,
  type FeaturePlugin,
  isSamePlugin,
  pluginErrorFrom,
  UnknownCapabilityError,
  UnusedPluginError,
} from '@texivora/plugin-sdk';
import { use, useMemo } from 'react';
import { DrawnPluginContext, useHost } from './host-context.js';

/**
 * The queries and actions of a plugin. A view can use those of its own plugin,
 * and those of the plugins in its `uses` that are not internal.
 */
export function usePlugin<const P extends FeaturePlugin>(plugin: P): Client<P> {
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
      const { [name]: asked } =
        (kind === 'query' ? plugin.queries : plugin.actions) ?? {};

      if (!isOwn && asked?.internal) {
        throw new UnknownCapabilityError();
      }

      const end = observer?.call({ plugin, caller, kind, name });

      try {
        const result = await run({ plugin, caller, kind, name, input });
        end?.();

        return result;
      } catch (cause) {
        const error = pluginErrorFrom(plugin, name, cause);
        end?.({ error });

        throw error;
      }
    });
  }, [run, observer, caller, plugin]);
}
