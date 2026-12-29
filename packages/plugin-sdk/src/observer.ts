import type { View } from './components.js';
import type { PlaceholderName } from './contributions.js';
import type { FeaturePlugin } from './feature.js';
import type { CapabilityRequest } from './server.js';

/** A placeholder that a host shows, and what is in it. */
export interface ObservedPlaceholder {
  owner: FeaturePlugin;
  name: PlaceholderName<FeaturePlugin>;
  contributions: readonly { plugin: FeaturePlugin; key: string }[];
}

/** A component that a host draws for `plugin`. */
export interface ObservedView {
  plugin: FeaturePlugin;
  view: View;
  /** Why it could not be drawn. */
  failure?: { error: unknown } | undefined;
}

/** A query or an action that runs. It leaves out what it was given. */
export interface ObservedCall extends Pick<CapabilityRequest, 'kind' | 'name'> {
  plugin: FeaturePlugin;
  /** The plugin whose view asked, or nothing when the host itself did. */
  caller?: FeaturePlugin | undefined;
}

/**
 * What a host tells about the plugins it draws and runs, such as for devtools.
 * It can only watch: nothing it does changes what happens.
 */
export interface PluginObserver {
  /** Returns what to call once the placeholder is gone. */
  placeholder(shown: ObservedPlaceholder): () => void;
  /** Returns what to call once the view is gone. */
  view(drawn: ObservedView): () => void;
  /** Returns what to call once it is done, with the error if it failed. */
  call(started: ObservedCall): (failure?: { error: unknown }) => void;
}
