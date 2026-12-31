import { MissingHostError } from '@texivora/plugin-sdk';
import { use, useMemo } from 'react';
import { DrawnPluginContext, useHost } from './host-context.js';

/** What a view reads the files of its plugin with. */
export interface FileReader {
  /** What is in the file with this `id`. */
  read(id: string): Promise<Blob>;
}

/**
 * Reads the files that the plugin of this view keeps. It can't read those of
 * another plugin, which has to give what is in them.
 */
export function useFiles(): FileReader {
  const { files } = useHost();
  const plugin = use(DrawnPluginContext);

  if (!files || !plugin || plugin.type === 'ui') {
    throw new MissingHostError();
  }

  return useMemo(
    () => ({ read: (id) => files.read(id, plugin) }),
    [files, plugin],
  );
}
