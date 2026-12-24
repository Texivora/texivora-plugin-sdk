import type {
  CapabilityMap,
  CapabilityOutput,
  ClientArgs,
} from './capability.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { Plugin } from './plugin.js';
import type { CapabilityRequest } from './server.js';

/** A transport must return the validated result of defineServer.execute. */
export type CapabilityTransport = (
  request: CapabilityRequest,
) => Promise<unknown>;

export function createClient<const P extends Plugin<'feature'>>(
  plugin: P,
  transport: CapabilityTransport,
) {
  async function query<
    K extends Extract<keyof CapabilityMap<P, 'queries'>, string>,
  >(
    name: K,
    ...args: ClientArgs<CapabilityMap<P, 'queries'>[K]>
  ): Promise<CapabilityOutput<CapabilityMap<P, 'queries'>[K]>> {
    if (!Object.hasOwn(plugin.queries ?? {}, name)) {
      throw new UnknownCapabilityError();
    }

    // Runtime validation occurs once at the server boundary, including schema transforms.
    return (await transport({
      kind: 'query',
      name,
      input: args[0],
    })) as CapabilityOutput<CapabilityMap<P, 'queries'>[K]>;
  }

  async function action<
    K extends Extract<keyof CapabilityMap<P, 'actions'>, string>,
  >(
    name: K,
    ...args: ClientArgs<CapabilityMap<P, 'actions'>[K]>
  ): Promise<CapabilityOutput<CapabilityMap<P, 'actions'>[K]>> {
    if (!Object.hasOwn(plugin.actions ?? {}, name)) {
      throw new UnknownCapabilityError();
    }

    return (await transport({
      kind: 'action',
      name,
      input: args[0],
    })) as CapabilityOutput<CapabilityMap<P, 'actions'>[K]>;
  }

  return { query, action };
}
