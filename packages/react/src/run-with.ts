import { hasFiles, pluginErrorFrom, withUploads } from '@texivora/plugin-sdk';
import type { PluginCall, PluginHostOptions } from './host-context.js';

/** The same call, once the host has the files in its input. */
async function uploaded(
  call: PluginCall,
  files: PluginHostOptions['files'],
): Promise<PluginCall> {
  const { plugin, kind, name } = call;

  if (!files) {
    throw new Error('A host needs `files` for a view to give a file');
  }

  return {
    ...call,
    input: await withUploads(call.input, (file) =>
      files.upload(file, { plugin, kind, name }),
    ),
  };
}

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
    // Without a file it runs at once, as a browser only lets some things happen
    // right after a press.
    const result = await run(
      hasFiles(call.input) ? await uploaded(call, files) : call,
    );
    end?.();

    return result;
  } catch (cause) {
    const error = pluginErrorFrom(plugin, name, cause);
    end?.({ error });

    throw error;
  }
}
