import { type ReactNode, useMemo } from 'react';
import { HostContext, type PluginHostOptions } from './host-context.js';

export interface PluginHostProps extends PluginHostOptions {
  children: ReactNode;
}

/**
 * Lets everything inside it draw and use these plugins. Give it the same
 * `plugins`, `run` and `allows` each time, as new ones draw every plugin again.
 */
export function PluginHost({
  plugins,
  run,
  allows,
  observer,
  children,
}: PluginHostProps) {
  const host = useMemo(
    () => ({ plugins, run, allows, observer }),
    [plugins, run, allows, observer],
  );

  return <HostContext value={host}>{children}</HostContext>;
}
