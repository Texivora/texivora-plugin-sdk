import {
  type CapabilityRequest,
  type FeaturePlugin,
  MissingHostError,
  type PluginObserver,
  type UsablePlugin,
  type View,
} from '@texivora/plugin-sdk';
import { createContext, use } from 'react';
import type { DefinedViews } from './views.js';

/** A plugin that a host has, with what draws its components. */
export interface HostedPlugin {
  plugin: UsablePlugin;
  /**
   * Left out for a plugin that draws nothing, or that says itself what it
   * draws. It can be one of `lazyView`.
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

/** Where a host keeps the files of plugins. It has to decide who can do what. */
export interface HostFiles {
  /** Keeps a file that someone gives to a query or an action. Gives its `id`. */
  upload(file: Blob, capability: AskedCapability): Promise<string>;
  /** What is in a file that `plugin` keeps. */
  read(id: string, plugin: FeaturePlugin): Promise<Blob>;
}

/** A view that could not be drawn, also after it was tried again. */
export interface ViewFailure {
  /** The plugin that put it there, which can use the one that failed. */
  plugin: FeaturePlugin;
  view: View;
  /** The error of the component that failed, or whatever else was thrown. */
  error: unknown;
  /** How often it was drawn and failed, the first time included. */
  attempts: number;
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
  /** Without it, views can neither give files nor read them. */
  files?: HostFiles | undefined;
  /**
   * Hears of each view that could not be drawn, once it was tried again. It can
   * tell the person, or leave the plugin out from then on.
   */
  onFailure?: ((failure: ViewFailure) => void) | undefined;
  /** Watches what is drawn and run, such as devtools. */
  observer?: PluginObserver | undefined;
}

export const HostContext = createContext<PluginHostOptions | null>(null);

/** The plugin whose view is being drawn, or nothing outside of one. */
export const DrawnPluginContext = createContext<UsablePlugin | undefined>(
  undefined,
);

/**
 * Stands for one try to draw a view. A new one is a reason to load again what
 * could not be loaded. Outside of a `PluginView`, there is only one.
 */
export const TryContext = createContext<object>({});

export function useHost() {
  const host = use(HostContext);

  if (!host) {
    throw new MissingHostError();
  }

  return host;
}
