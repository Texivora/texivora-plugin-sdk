import { type ReactNode, useMemo } from 'react';
import {
  DrawnPluginContext,
  HostContext,
  type PluginHostOptions,
} from './host-context.js';

export interface PluginHostProps extends PluginHostOptions {
  children: ReactNode;
}

/**
 * Lets everything inside it draw and use these plugins. Give it the same
 * options each time, as new ones draw every plugin again.
 */
export function PluginHost({
  plugins,
  run,
  allows,
  files,
  onFailure,
  observer,
  children,
}: PluginHostProps) {
  const host = useMemo(
    () => ({ plugins, run, allows, files, onFailure, observer }),
    [plugins, run, allows, files, onFailure, observer],
  );

  return <HostContext value={host}>{children}</HostContext>;
}

/**
 * Something of the application itself, inside the view of a plugin. It can use
 * everything of every plugin again, not only what that plugin has in `uses`.
 */
export function HostContent({ children }: { children: ReactNode }) {
  return <DrawnPluginContext value={undefined}>{children}</DrawnPluginContext>;
}
