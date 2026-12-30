import { createError } from '@jfdevelops/create-error';
import { z } from 'zod';
import { UnknownCapabilityError } from './errors/unknown-capability.js';
import { type PartsIn, partsOf, type UsablePlugin } from './find.js';

const stepSchema = z.enum([
  'input',
  'permission',
  'running',
  'output',
  'connection',
  'props',
  'drawing',
  'accepting',
]);

/** What a part of a plugin was doing when it failed. */
export type PluginErrorStep = z.infer<typeof stepSchema>;

const steps: Record<PluginErrorStep, { code: string; says: string }> = {
  input: { code: 'invalid_input', says: 'failed while checking its input' },
  permission: { code: 'permission_denied', says: 'is not allowed' },
  running: { code: 'execution_failed', says: 'failed while running' },
  output: { code: 'invalid_output', says: 'failed while checking its output' },
  connection: { code: 'no_answer', says: 'got no answer' },
  props: { code: 'invalid_props', says: 'failed while checking its props' },
  drawing: { code: 'drawing_failed', says: 'failed while drawing' },
  accepting: { code: 'not_accepted', says: 'does not accept what it got' },
};

const failureSchema = z.object({
  step: stepSchema,
  /** What its author says about it, for people to read. */
  reason: z.string().optional(),
  /** Which field was wrong, and never its value. */
  property: z.string().optional(),
  /** The plugin that put something in a placeholder. */
  from: z.string().optional(),
});

type Failure = z.infer<typeof failureSchema>;

const partSchema = z.object({
  plugin: z.string(),
  kind: z.enum(['query', 'action', 'component', 'placeholder']),
  /** The name that the plugin has for it, such as `create`. */
  part: z.string(),
});

const dataSchema = z.object({ ...partSchema.shape, ...failureSchema.shape });

/** An error of a plugin as plain data, to send to a browser. */
export type PluginErrorData = z.infer<typeof dataSchema> & {
  name: string;
  code: string;
  message: string;
};

/** An error that says which part of which plugin failed, and at what. */
export interface PluginError<Part extends string = string>
  extends Error,
    z.infer<typeof dataSchema> {
  /** The name that the plugin has for it, such as `create`. */
  part: Part;
  /** The same for each `step`, such as `invalid_input`. */
  code: string;
  /** Without the `cause`, which can have what nobody else may see. */
  toJSON(): PluginErrorData;
}

/** The error of one part. Its author can throw it with a reason to read. */
export type PartErrorClass<Part extends string = string> = new (
  reason: string,
  options?: ErrorOptions,
) => PluginError<Part>;

/** The names of everything in `P` that can fail. */
type FailingPart<P> = (
  | keyof PartsIn<P, 'queries'>
  | keyof PartsIn<P, 'actions'>
  | keyof PartsIn<P, 'components'>
  | keyof PartsIn<P, 'placeholders'>
) &
  string;

/** An error for each query, action, component and placeholder of `P`. */
export type PluginErrors<P> = {
  readonly [Part in FailingPart<P>]: PartErrorClass<Part>;
};

/** What a defined plugin has to tell its errors from others. */
export declare abstract class ErrorMethods<P> {
  /** What all of its errors are, for `instanceof`. */
  readonly Error: abstract new (
    ...args: never
  ) => PluginError<FailingPart<P>>;
  /** The error of each part, by its name. */
  readonly errors: PluginErrors<P>;
  /** Whether something is an error of this plugin, and so which part failed. */
  isError(error: unknown): error is PluginError<FailingPart<P>>;
}

function pascalCase(name: string) {
  return name
    .split(/[^\p{L}\p{N}]+/u)
    .map((word) => word.slice(0, 1).toUpperCase() + word.slice(1))
    .join('');
}

function messageFor(part: string, { step, reason, property, from }: Failure) {
  const details = [
    property && ` (${property})`,
    from && ` from ${from}`,
    reason && `: ${reason}`,
  ];

  return `${part} ${steps[step].says}${details.filter(Boolean).join('')}`;
}

/** The same class, for what only the SDK and a host know. */
type FailureClass = new (
  failure: Failure,
  options?: ErrorOptions,
) => PluginError;

/** One family of errors for a plugin, with a class for each of its parts. */
function defineErrors(plugin: UsablePlugin) {
  const createPluginError = createError({
    definition: partSchema,
    data: { property: 'failure', resolve: ({ input }) => input },
    message: ({ data, implementation }) => implementation(data),
    properties: ({ definition, data }) => {
      // Each class has checked it with `failureSchema`.
      const failure = data as unknown as Failure;

      return { ...definition, ...failure, code: steps[failure.step].code };
    },
    toJSON: ({ name, message, code, ...error }) => ({
      name,
      message,
      code,
      ...dataSchema.parse(error),
    }),
  });
  const errors = new Map<string, FailureClass>();
  // It is its only component, so its own name says enough.
  const isUi = plugin.type === 'ui';

  for (const [part, { kind }] of partsOf(plugin)) {
    // Others only choose from a setting, so nothing of it can fail.
    if (kind !== 'setting') {
      const PartError = createPluginError({ plugin: plugin.name, kind, part })
        .defineContext(
          z.union([
            z.string().transform(
              (reason): Failure => ({
                // Where the code of its author runs.
                step: kind === 'component' ? 'drawing' : 'running',
                reason,
              }),
            ),
            failureSchema,
          ]),
        )
        .implement(
          (failure) =>
            messageFor(
              isUi ? plugin.name : `${plugin.name} \u203a ${part}`,
              failure,
            ),
          {
            name: `${pascalCase(plugin.name)}${isUi ? '' : pascalCase(part)}Error`,
          },
        );

      // Its fields are known here, and not to the blueprint of every error.
      errors.set(part, PartError as unknown as FailureClass);
    }
  }

  return { family: createPluginError, errors };
}

type DefinedErrors = ReturnType<typeof defineErrors>;

const defined = new WeakMap<UsablePlugin, DefinedErrors>();
// A package that draws a plugin can make it something else as well, such as a
// function. That takes its properties over, and so has the same errors.
const errorsKey = Symbol('errors');

/** The same errors each time, as `instanceof` goes by the classes. */
function errorsOf(plugin: UsablePlugin) {
  const { [errorsKey]: own } = plugin as { [errorsKey]?: DefinedErrors };
  const known = own ?? defined.get(plugin) ?? defineErrors(plugin);
  defined.set(plugin, known);

  return known;
}

/** Adds what `ErrorMethods` describes. A copy leaves them out. */
export function addErrors(plugin: UsablePlugin) {
  const known = errorsOf(plugin);
  const { family, errors } = known;

  Object.defineProperties(plugin, {
    [errorsKey]: { value: known },
    Error: { value: family.Error },
    isError: { value: family.is },
    errors: { value: Object.freeze(Object.fromEntries(errors)) },
  });
}

/** The error of one part, when the SDK notices that it failed. */
export function partError(
  plugin: UsablePlugin,
  part: string,
  failure: Failure,
  options?: ErrorOptions,
) {
  const PartError = errorsOf(plugin).errors.get(part);

  if (!PartError) {
    throw new UnknownCapabilityError();
  }

  return new PartError(failure, options);
}

/** Whether it is an error of this plugin, and not only of one with its name. */
export function isErrorOf(
  plugin: UsablePlugin,
  error: unknown,
): error is PluginError {
  return errorsOf(plugin).family.is(error);
}

/** Whether a part of any plugin failed. Another copy of the SDK can say so. */
export function isPluginError(error: unknown): error is PluginError {
  return error instanceof Error && dataSchema.safeParse(error).success;
}

/**
 * What stopped a part of `plugin`, as an error that says so. It keeps one that
 * already does, also as the plain data that a server sent.
 */
export function pluginErrorFrom(
  plugin: UsablePlugin,
  part: string,
  cause: unknown,
): PluginError {
  if (isErrorOf(plugin, cause) && cause.part === part) {
    return cause;
  }

  const { data } = dataSchema.safeParse(cause);

  if (data && data.plugin === plugin.name && data.part === part) {
    return partError(
      plugin,
      part,
      data,
      cause instanceof Error ? { cause } : undefined,
    );
  }

  const isDrawn = partsOf(plugin).get(part)?.kind === 'component';

  return partError(
    plugin,
    part,
    { step: isDrawn ? 'drawing' : 'connection' },
    { cause },
  );
}
