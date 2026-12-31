import {
  type Client,
  createClient,
  type FeaturePlugin,
  isSamePlugin,
  UnknownCapabilityError,
  UnusedPluginError,
} from '@texivora/plugin-sdk';
import { use, useMemo } from 'react';
import { DrawnPluginContext, useHost } from './host-context.js';
import { runWith } from './run-with.js';

/**
 * The queries and actions of a plugin. A view can use those of its own plugin,
 * and those of the plugins in its `uses` that are not internal.
 */
export function usePlugin<const P extends FeaturePlugin>(plugin: P): Client<P> {
  const { run, files, observer } = useHost();
  const caller = use(DrawnPluginContext);

  return useMemo(() => {
    const isOwn = !caller || isSamePlugin(caller, plugin);

    // A `ui` plugin only draws, so whoever uses it gives it what it needs.
    if (
      caller?.type === 'ui' ||
      (!isOwn &&
        !Object.values(caller.uses ?? {}).some((used) =>
          isSamePlugin(used, plugin),
        ))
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

      return runWith(
        { run, files, observer },
        { plugin, caller, kind, name, input },
      );
    });
  }, [run, files, observer, caller, plugin]);
}
