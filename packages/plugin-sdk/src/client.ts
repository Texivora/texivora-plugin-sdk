import {
  type CapabilityName,
  type CapabilityOf,
  type CapabilityOutput,
  type ClientArgs,
  capabilitiesOf,
} from './capability.js';
import { SdkError } from './errors/blueprint.js';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import type { FeaturePlugin } from './feature.js';
import { pluginErrorFrom } from './plugin-errors.js';
import type { CapabilityRequest } from './server.js';

/** A transport must return the validated result of defineServer.execute. */
export type CapabilityTransport = (
  request: CapabilityRequest,
) => Promise<unknown>;

/**
 * Runs the queries and actions of `P`. It has a name because an inferred type
 * would be written out in the types of a package that returns one, which is
 * more than TypeScript can read.
 */
export interface Client<P extends FeaturePlugin> {
  query<Name extends CapabilityName<P, 'queries'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'queries', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'queries', Name>>>;
  action<Name extends CapabilityName<P, 'actions'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'actions', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'actions', Name>>>;
}

/** What a call was given, or nothing for one that takes nothing. */
function inputOf([input]: readonly unknown[]) {
  return input;
}

export function createClient<const P extends FeaturePlugin>(
  plugin: P,
  transport: CapabilityTransport,
): Client<P> {
  async function ask(request: CapabilityRequest) {
    try {
      return await transport(request);
    } catch (error) {
      // Such as `UnknownCapabilityError`, which is no failure of the part.
      throw error instanceof SdkError
        ? error
        : pluginErrorFrom(plugin, request.name, error);
    }
  }

  async function query<Name extends CapabilityName<P, 'queries'>>(
    name: Name,
    ...args: ClientArgs<CapabilityOf<P, 'queries', Name>>
  ): Promise<CapabilityOutput<CapabilityOf<P, 'queries', Name>>> {
    if (!capabilitiesOf(plugin, 'query').has(name)) {
      throw new UnknownCapabilityError();
    }

    // Runtime validation occurs once at the server boundary, including schema transforms.
    return (await ask({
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

    return (await ask({
      kind: 'action',
      name,
      input: inputOf(args),
    })) as CapabilityOutput<CapabilityOf<P, 'actions', Name>>;
  }

  return { query, action };
}
