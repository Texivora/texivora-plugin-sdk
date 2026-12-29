import { type ReactNode, useMemo } from 'react';
import { HostContext, type PluginHostOptions } from './host-context.js';

export interface PluginHostProps extends PluginHostOptions {
  children: ReactNode;
}

/**
 * Lets everything inside it draw and use these plugins. Give it the same
 * `plugins` and `run` each time, as new ones draw every plugin again.
 */
export function PluginHost({
  plugins,
  run,
  observer,
  children,
}: PluginHostProps) {
  const host = useMemo(
    () => ({ plugins, run, observer }),
    [plugins, run, observer],
  );

  return <HostContext value={host}>{children}</HostContext>;
}
