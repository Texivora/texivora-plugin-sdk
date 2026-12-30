import { pluginErrorFrom } from '@texivora/plugin-sdk';
import type { PluginCall, PluginHostOptions } from './host-context.js';

/** Runs a query or an action, and tells the observer about it. */
export async function runWith(
  { run, observer }: PluginHostOptions,
  call: PluginCall,
) {
  const { plugin, caller, kind, name } = call;
  const end = observer?.call({ plugin, caller, kind, name });

  try {
    const result = await run(call);
    end?.();

    return result;
  } catch (cause) {
    const error = pluginErrorFrom(plugin, name, cause);
    end?.({ error });

    throw error;
  }
}
