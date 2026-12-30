import {
  type CapabilityName,
  type FeaturePlugin,
  UnknownCapabilityError,
} from '@texivora/plugin-sdk';
import { useHost } from './host-context.js';

/**
 * Whether the person can use a query or an action, to leave out its button if
 * not. Everything is allowed in a host without `allows`.
 */
export function useAllowed<const P extends FeaturePlugin>(
  plugin: P,
  name: CapabilityName<P, 'queries'> | CapabilityName<P, 'actions'>,
) {
  const { allows } = useHost();
  const isQuery = Object.hasOwn(plugin.queries ?? {}, name);

  if (!isQuery && !Object.hasOwn(plugin.actions ?? {}, name)) {
    throw new UnknownCapabilityError();
  }

  return allows?.({ plugin, kind: isQuery ? 'query' : 'action', name }) ?? true;
}
