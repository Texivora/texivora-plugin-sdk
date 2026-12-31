import { pluginErrorFrom, withUploads } from '@texivora/plugin-sdk';
import type { PluginCall, PluginHostOptions } from './host-context.js';

/** Runs a query or an action, and tells the observer about it. */
export async function runWith(
  {
    run,
    files,
    observer,
  }: Pick<PluginHostOptions, 'run' | 'files' | 'observer'>,
  call: PluginCall,
) {
  const { plugin, caller, kind, name } = call;
  const end = observer?.call({ plugin, caller, kind, name });

  try {
    const input = await withUploads(call.input, async (file) => {
      if (!files) {
        throw new Error('A host needs `files` for a view to give a file');
      }

      return files.upload(file, { plugin, kind, name });
    });
    const result = await run(input === undefined ? call : { ...call, input });
    end?.();

    return result;
  } catch (cause) {
    const error = pluginErrorFrom(plugin, name, cause);
    end?.({ error });

    throw error;
  }
}
