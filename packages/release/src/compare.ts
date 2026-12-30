import isEqual from 'fast-deep-equal';
import type { Contract, ContractType } from './contract.js';
import { covers, isSameSchema, withOtherFields } from './schemas.js';

export type ChangeLevel = 'major' | 'minor' | 'patch';

/** Something that changed, and how much that matters to others. */
export interface Change {
  level: ChangeLevel;
  what: 'added' | 'removed' | 'changed';
  /** Where it is, such as `actions.create.input`. */
  path: string;
}

type Side = 'takes' | 'gives';

/** Everything in either, by name, with what each has. */
function pairs<T>(
  last: Readonly<Record<string, T>>,
  next: Readonly<Record<string, T>>,
) {
  return [...new Set([...Object.keys(last), ...Object.keys(next)])].map(
    (name) => ({
      name,
      last: Object.hasOwn(last, name) ? last[name] : undefined,
      next: Object.hasOwn(next, name) ? next[name] : undefined,
    }),
  );
}

function compareSchemas(
  path: string,
  side: Side,
  last: ContractType,
  next: ContractType,
): Change[] {
  const changed = (level: ChangeLevel): Change[] => [
    { level, what: 'changed', path },
  ];

  // Others left it out, or count on getting something.
  if (
    side === 'takes'
      ? last.optional && !next.optional
      : !last.optional && next.optional
  ) {
    return changed('major');
  }

  if (!last.schema || !next.schema) {
    // What changed is not known when only one says what it is.
    return last.schema || next.schema ? changed('major') : [];
  }

  if (isEqual(last.schema, next.schema)) {
    return last.optional === next.optional ? [] : changed('minor');
  }

  if (isSameSchema(last.schema, next.schema)) {
    return changed('patch');
  }

  // What others gave has to fit still. What they got can have more fields.
  const fits =
    side === 'takes'
      ? covers(next.schema, last.schema)
      : covers(withOtherFields(last.schema), withOtherFields(next.schema));

  return changed(fits ? 'minor' : 'major');
}

function compareTypes(
  path: string,
  side: Side,
  last: ContractType | undefined,
  next: ContractType | undefined,
): Change[] {
  if (last && next) {
    return compareSchemas(path, side, last, next);
  }

  if (last) {
    return [{ level: 'major', what: 'removed', path }];
  }

  if (next) {
    const breaks = side === 'takes' && !next.optional;

    return [{ level: breaks ? 'major' : 'minor', what: 'added', path }];
  }

  return [];
}

function compareLabels(path: string, last: string, next: string): Change[] {
  return last === next ? [] : [{ level: 'patch', what: 'changed', path }];
}

type Compare<Part> = (path: string, last: Part, next: Part) => Change[];

const compareCapabilities: Compare<Contract['actions'][string]> = (
  path,
  last,
  next,
) => [
  ...compareLabels(`${path}.label`, last.label, next.label),
  ...compareTypes(`${path}.input`, 'takes', last.input, next.input),
  ...compareTypes(`${path}.output`, 'gives', last.output, next.output),
];

function namesOf(names: readonly string[] = []) {
  return Object.fromEntries(names.map((name) => [name, true]));
}

const compareComponents: Compare<Contract['components'][string]> = (
  path,
  last,
  next,
) => [
  ...pairs(last.props, next.props).flatMap(({ name, last, next }) =>
    compareTypes(`${path}.props.${name}`, 'takes', last, next),
  ),
  ...compareNamed(
    `${path}.parts`,
    namesOf(last.parts),
    namesOf(next.parts),
    'minor',
  ),
  ...compareNamed(
    path,
    namesOf(last.children && ['children']),
    namesOf(next.children && ['children']),
    'minor',
  ),
];

const comparePlaceholders: Compare<Contract['placeholders'][string]> = (
  path,
  last,
  next,
) => [
  ...compareLabels(`${path}.label`, last.label, next.label),
  ...compareTypes(`${path}.accepts`, 'takes', last.accepts, next.accepts),
];

function labelsOf(options: Contract['settings'][string]['options']) {
  return Object.fromEntries(options.map(({ value, label }) => [value, label]));
}

const compareSettings: Compare<Contract['settings'][string]> = (
  path,
  last,
  next,
) => [
  ...compareLabels(`${path}.label`, last.label, next.label),
  ...compareNamed(
    `${path}.options`,
    labelsOf(last.options),
    labelsOf(next.options),
    'minor',
  ),
  ...compareOrder(
    `${path}.options`,
    last.options.map(({ value }) => value),
    next.options.map(({ value }) => value),
  ),
];

/** What changed in one group of parts, such as `queries`. */
function compareParts<Part>(
  group: string,
  last: Readonly<Record<string, Part>>,
  next: Readonly<Record<string, Part>>,
  compare: Compare<Part>,
) {
  return pairs(last, next).flatMap(({ name, last, next }): Change[] => {
    const path = `${group}.${name}`;

    if (last && next) {
      return compare(path, last, next);
    }

    return last
      ? [{ level: 'major', what: 'removed', path }]
      : [{ level: 'minor', what: 'added', path }];
  });
}

/** Values that others know by name, where only the name matters to them. */
function compareNamed(
  path: string,
  last: Readonly<Record<string, unknown>>,
  next: Readonly<Record<string, unknown>>,
  added: ChangeLevel,
): Change[] {
  return pairs(last, next).flatMap(({ name, last, next }): Change[] => {
    if (next === undefined) {
      return [{ level: 'major', what: 'removed', path: `${path}.${name}` }];
    }

    if (last === undefined) {
      return [{ level: added, what: 'added', path: `${path}.${name}` }];
    }

    return isEqual(last, next)
      ? []
      : [{ level: 'patch', what: 'changed', path: `${path}.${name}` }];
  });
}

/** Whether what is in both is in another order, which a host shows it in. */
function compareOrder(
  path: string,
  last: readonly string[],
  next: readonly string[],
): Change[] {
  const before = last.filter((name) => next.includes(name));
  const after = next.filter((name) => last.includes(name));

  return isEqual(before, after)
    ? []
    : [{ level: 'patch', what: 'changed', path }];
}

/** Everything that changed between two versions of a plugin. */
export function compareContracts(last: Contract, next: Contract): Change[] {
  if (last.type !== next.type) {
    return [{ level: 'major', what: 'changed', path: 'type' }];
  }

  return [
    ...compareParts('queries', last.queries, next.queries, compareCapabilities),
    ...compareParts('actions', last.actions, next.actions, compareCapabilities),
    ...compareParts(
      'components',
      last.components,
      next.components,
      compareComponents,
    ),
    ...compareParts(
      'placeholders',
      last.placeholders,
      next.placeholders,
      comparePlaceholders,
    ),
    ...compareParts('settings', last.settings, next.settings, compareSettings),
    ...compareNamed('contributes', last.contributes, next.contributes, 'minor'),
    ...compareOrder(
      'contributes',
      Object.keys(last.contributes),
      Object.keys(next.contributes),
    ),
    // Whoever has the plugin has to get these with it.
    ...next.uses
      .filter((name) => !last.uses.includes(name))
      .map(
        (name): Change => ({
          level: 'minor',
          what: 'added',
          path: `uses.${name}`,
        }),
      ),
    ...last.uses
      .filter((name) => !next.uses.includes(name))
      .map(
        (name): Change => ({
          level: 'patch',
          what: 'removed',
          path: `uses.${name}`,
        }),
      ),
    ...pairs(last.presents, next.presents)
      .filter(({ last, next }) => !isEqual(last, next))
      .map(
        ({ name }): Change => ({ level: 'patch', what: 'changed', path: name }),
      ),
  ];
}
