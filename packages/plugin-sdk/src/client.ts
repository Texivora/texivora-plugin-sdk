import {
  type CapabilityName,
  type CapabilityOf,
  type CapabilityOutput,
  type ClientArgs,
  capabilitiesOf,
} from './capability.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { Plugin } from './plugin.js';
import type { CapabilityRequest } from './server.js';

/** A transport must return the validated result of defineServer.execute. */
export type CapabilityTransport = (
  request: CapabilityRequest,
) => Promise<unknown>;

/** What a call was given, or nothing for one that takes nothing. */
function inputOf([input]: readonly unknown[]) {
  return input;
}

export function createClient<const P extends Plugin<'feature'>>(
  plugin: P,
  transport: CapabilityTransport,
) {
  async function query<Name extends CapabilityName<P, 'queries'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'queries', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'queries', Name>>> {
    if (!capabilitiesOf(plugin, 'query').has(name)) {
      throw new UnknownCapabilityError();
    }

    // Runtime validation occurs once at the server boundary, including schema transforms.
    return (await transport({
      kind: 'query',
      name,
      input: inputOf(args),
    })) as CapabilityOutput<CapabilityOf<P, 'queries', Name>>;
  }

  async function action<Name extends CapabilityName<P, 'actions'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'actions', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'actions', Name>>> {
    if (!capabilitiesOf(plugin, 'action').has(name)) {
      throw new UnknownCapabilityError();
    }

    return (await transport({
      kind: 'action',
      name,
      input: inputOf(args),
    })) as CapabilityOutput<CapabilityOf<P, 'actions', Name>>;
  }

  return { query, action };
}
