import {
  type CapabilityRequest,
  type FeaturePlugin,
  MissingHostError,
  type PluginObserver,
  type UsablePlugin,
} from '@texivora/plugin-sdk';
import { createContext, use } from 'react';
import type { DefinedViews } from './views.js';

/** A plugin that a host has, with what draws its components. */
export interface HostedPlugin {
  plugin: UsablePlugin;
  /**
   * Left out for a plugin that draws nothing, or that says itself what it
   * draws. It can be a `lazy` one.
   */
  View?: DefinedViews['View'] | undefined;
}

/** A query or an action that someone may or may not use. */
export type AskedCapability = Pick<PluginCall, 'plugin' | 'kind' | 'name'>;

/** A query or an action for a host to run. */
export interface PluginCall extends CapabilityRequest {
  plugin: FeaturePlugin;
  /** The plugin whose view asks, or nothing when the host itself does. */
  caller?: FeaturePlugin | undefined;
}

export interface PluginHostOptions {
  plugins: readonly HostedPlugin[];
  /**
   * Runs a query or an action and gives its validated result. A server has to
   * decide who can do what, as a browser can send anything.
   */
  run(call: PluginCall): Promise<unknown>;
  /**
   * Whether someone can use a query or an action, to leave out what they
   * can't. It only decides what shows, so `run` still has to check.
   */
  allows?: ((capability: AskedCapability) => boolean) | undefined;
  /** Watches what is drawn and run, such as devtools. */
  observer?: PluginObserver | undefined;
}

export const HostContext = createContext<PluginHostOptions | null>(null);

/** The plugin whose view is being drawn, or nothing outside of one. */
export const DrawnPluginContext = createContext<UsablePlugin | undefined>(
  undefined,
);

export function useHost() {
  const host = use(HostContext);

  if (!host) {
    throw new MissingHostError();
  }

  return host;
}
