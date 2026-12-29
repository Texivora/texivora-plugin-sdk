import type { Plugin } from '@texivora/plugin-sdk';
import { gt, inc, valid } from 'semver';
import { z } from 'zod';
import { type Change, type ChangeLevel, compareContracts } from './compare.js';
import {
  type Contract,
  type ContractType,
  contractOf,
  contractSchema,
} from './contract.js';

/** One version of a plugin, as plain data to keep for the next one. */
export const releaseSchema = z.strictObject({
  version: z.string().refine((version) => valid(version) === version),
  contract: contractSchema,
});

export type PluginRelease = z.infer<typeof releaseSchema>;

export interface NextRelease {
  /** The last release itself when nothing changed. */
  release: PluginRelease;
  /** What changed since the last release. Empty for the first one. */
  changes: readonly Change[];
  /**
   * Where a change can't be noticed, such as `actions.save.input`, because its
   * schema can't say what it takes or gives.
   */
  unknown: readonly string[];
}

const levels = ['patch', 'minor', 'major'] as const;

function largest(found: readonly ChangeLevel[]) {
  return levels.findLast((level) => found.includes(level));
}

/** The schemas in one group of a contract that could not say what they are. */
function unknownIn<Part>(
  group: string,
  parts: Readonly<Record<string, Part>>,
  typesOf: (part: Part) => Readonly<Record<string, ContractType | undefined>>,
) {
  return Object.entries(parts).flatMap(([name, part]) =>
    Object.entries(typesOf(part))
      .filter(([, type]) => type && !type.schema)
      .map(([field]) => `${group}.${name}.${field}`),
  );
}

function unknownTypes(contract: Contract) {
  return [
    ...(['queries', 'actions'] as const).flatMap((group) =>
      unknownIn(group, contract[group], ({ input, output }) => ({
        input,
        output,
      })),
    ),
    ...unknownIn('components', contract.components, ({ props }) =>
      Object.fromEntries(
        Object.entries(props).map(([name, type]) => [`props.${name}`, type]),
      ),
    ),
    ...unknownIn('placeholders', contract.placeholders, ({ accepts }) => ({
      accepts,
    })),
  ];
}

/**
 * The next version of a plugin, by what others can see of it. Without `last`,
 * it is the first one. `atLeast` is for what only its author knows, such as
 * `patch` when its code changed.
 */
export function nextRelease(
  plugin: Plugin,
  last?: PluginRelease,
  { atLeast }: { atLeast?: ChangeLevel | undefined } = {},
): NextRelease {
  const contract = contractOf(plugin);
  const unknown = unknownTypes(contract);

  if (!last) {
    return {
      release: { version: plugin.version ?? '1.0.0', contract },
      changes: [],
      unknown,
    };
  }

  const changes = compareContracts(last.contract, contract);
  const level = largest([
    ...changes.map(({ level }) => level),
    ...(atLeast ? [atLeast] : []),
  ]);
  const followed = (level && inc(last.version, level)) ?? last.version;
  // Its author can go further, and never back.
  const version =
    plugin.version && gt(plugin.version, followed) ? plugin.version : followed;

  return {
    release: version === last.version ? last : { version, contract },
    changes,
    unknown,
  };
}
