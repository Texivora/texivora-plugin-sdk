import { defineMultiStepForm } from '@jfdevelops/multi-step-form-core';
import {
  matches,
  type Option,
  ordered,
  type Prompt,
  type Step,
} from './definition.js';
import { DisposedError } from './errors/disposed.js';
import { IncompleteError } from './errors/incomplete.js';
import { InvalidPromptKeysError } from './errors/invalid-prompt-keys.js';
import { MissingSourceError } from './errors/missing-source.js';
import { NotEditableError } from './errors/not-editable.js';
import { ResolutionFailedError } from './errors/resolution-failed.js';
import { SetupFailedError } from './errors/setup-failed.js';
import { SourceCycleError } from './errors/source-cycle.js';
import { UnknownPromptError } from './errors/unknown-prompt.js';
import type { Plugin } from './plugin.js';

export interface Host {
  resolve(
    source: string,
    answers: Readonly<Record<string, string>>,
    signal: AbortSignal,
  ): Promise<Readonly<Record<string, Option>>>;
  /** The host must revalidate permissions, resources and all inputs before applying setup. */
  submit(answers: Readonly<Record<string, string>>): Promise<void>;
}

export interface ResolvedPrompt {
  id: string;
  label: string;
  type: Prompt['type'];
  visible: boolean;
  reason: string;
  value: string;
  sensitive: boolean;
  required: boolean;
  status: 'ready' | 'loading' | 'error';
  error: string | undefined;
  options: readonly {
    id: string;
    label: string;
    disabled: string | undefined;
    default: boolean;
  }[];
  defaultWinner: string | undefined;
  valid: boolean;
}

export interface Snapshot {
  mode: 'form' | 'steps';
  activeStep: string | undefined;
  steps: readonly {
    id: string;
    title: string;
    visible: boolean;
    prompts: readonly ResolvedPrompt[];
  }[];
  status: 'idle' | 'submitting' | 'complete' | 'error';
}

/** One stable form-core instance per prompt; SDK step identity never depends on position. */
function createAnswer() {
  const form = defineMultiStepForm({
    steps: {
      step1: {
        title: 'Answer',
        fields: { answer: { defaultValue: '' as string } },
      },
    },
  }).configure()();

  return {
    get: () => form.stepSchema.getValue('step1', 'answer'),
    set: (value: string) =>
      form.stepSchema.value.step1.update({
        fields: ['fields.answer.defaultValue'],
        updater: value,
      }),
  };
}

export function createOnboarding(plugin: Plugin<'feature'>, host: Host) {
  const definition = structuredClone(plugin.onboarding);
  const steps: Readonly<Record<string, Step>> = !definition
    ? {}
    : definition.mode === 'steps'
      ? definition.steps
      : { form: { title: plugin.name, prompts: definition.prompts } };
  const fields = new Map<
    string,
    {
      definition: Prompt;
      step: string;
      answer: ReturnType<typeof createAnswer>;
      touched: boolean;
      invalidated: boolean;
      sourceKey?: string;
      controller?: AbortController;
      options?: Readonly<Record<string, Option>>;
      status: ResolvedPrompt['status'];
    }
  >();
  const listeners = new Set<() => void>();
  let activeStep: string | undefined;
  let status: Snapshot['status'] = 'idle';
  let snapshot: Snapshot;
  let disposed = false;

  for (const [step, value] of Object.entries(steps)) {
    for (const [id, prompt] of Object.entries(value.prompts)) {
      if (/^\d+$/.test(id) || fields.has(id)) {
        throw new InvalidPromptKeysError();
      }

      if (prompt.type === 'resource' && !prompt.source) {
        throw new MissingSourceError();
      }

      fields.set(id, {
        definition: prompt,
        step,
        answer: createAnswer(),
        touched: false,
        invalidated: false,
        status: 'ready',
      });
    }
  }

  function answers() {
    return Object.fromEntries(
      [...fields].map(([id, field]) => [id, field.answer.get()]),
    );
  }

  function publish() {
    if (disposed) {
      return;
    }

    // Defaults can reveal later prompts. Bound convergence prevents dependency cycles spinning.
    for (let pass = 0; pass <= fields.size; pass++) {
      let changed = false;
      const values = answers();

      for (const field of fields.values()) {
        const prompt = field.definition;
        const visible =
          matches(steps[field.step]?.when, values) &&
          matches(prompt.when, values);

        if (!visible || field.status !== 'ready' || prompt.type === 'text') {
          continue;
        }

        const options = ordered(field.options ?? prompt.options ?? {}).filter(
          (option) =>
            matches(option.value.when, values) && !option.value.disabled,
        );
        const current = field.answer.get();

        if (current && !options.some((option) => option.id === current)) {
          field.answer.set('');
          field.touched = true;
          field.invalidated = true;
          changed = true;
        } else if (!current && !field.touched) {
          const winner = options.find((option) => option.value.default);

          if (winner) {
            field.answer.set(winner.id);
            changed = true;
          }
        }
      }

      if (!changed) {
        break;
      }
    }

    const values = answers();
    const resolvedSteps = ordered(steps).map(({ id, value: step }) => ({
      id,
      title: step.title,
      visible: matches(step.when, values),
      prompts: ordered(step.prompts).map(
        ({ id: promptId, value: prompt }): ResolvedPrompt => {
          const field = fields.get(promptId)!;
          const visible =
            matches(step.when, values) && matches(prompt.when, values);
          const options = ordered(field.options ?? prompt.options ?? {}).filter(
            (option) => matches(option.value.when, values),
          );
          const value = field.answer.get();
          const selected = options.find(
            (option) => option.id === value && !option.value.disabled,
          );

          return {
            id: promptId,
            label: prompt.label,
            type: prompt.type,
            visible,
            reason: visible
              ? 'Conditions satisfied'
              : 'Step or prompt condition not satisfied',
            value,
            sensitive: prompt.sensitive ?? false,
            required: prompt.required ?? false,
            status: field.status,
            error:
              field.status === 'error'
                ? 'Unable to load choices. Retry.'
                : field.invalidated
                  ? 'The selected option is no longer available.'
                  : undefined,
            options: options.map((option) => ({
              id: option.id,
              label: option.value.label,
              disabled: option.value.disabled,
              default: option.value.default ?? false,
            })),
            defaultWinner: options.find(
              (option) => option.value.default && !option.value.disabled,
            )?.id,
            valid:
              !visible ||
              (field.status === 'ready' &&
                (!prompt.required || value.trim().length > 0) &&
                (prompt.type === 'text' || !value || !!selected)),
          };
        },
      ),
    }));

    if (!resolvedSteps.some((step) => step.id === activeStep && step.visible)) {
      activeStep = resolvedSteps.find((step) => step.visible)?.id;
    }

    snapshot = {
      mode: definition?.mode ?? 'form',
      activeStep,
      steps: resolvedSteps,
      status,
    };

    for (const listener of listeners) {
      listener();
    }
  }

  function assertMutable() {
    if (disposed || status === 'submitting' || status === 'complete') {
      throw new NotEditableError();
    }
  }

  async function refresh(force?: string, depth = 0) {
    if (disposed) {
      return;
    }

    if (depth > fields.size + 1) {
      throw new SourceCycleError();
    }

    const values = answers();
    const jobs: Promise<void>[] = [];

    for (const [id, field] of fields) {
      const source = field.definition.source;

      if (
        !source ||
        !matches(steps[field.step]?.when, values) ||
        !matches(field.definition.when, values)
      ) {
        continue;
      }

      const inputs = Object.fromEntries(
        (source.dependsOn ?? []).map((key) => [key, values[key] ?? '']),
      );
      const key = JSON.stringify(inputs);

      if (field.sourceKey === key && force !== id && force !== '*') {
        continue;
      }

      field.controller?.abort();
      const controller = new AbortController();
      field.controller = controller;
      field.sourceKey = key;
      field.status = 'loading';
      jobs.push(
        Promise.resolve()
          .then(() => host.resolve(source.name, inputs, controller.signal))
          .then((options) => {
            if (!controller.signal.aborted && !disposed) {
              field.options = structuredClone(options);
              field.status = 'ready';
            }
          })
          .catch(() => {
            if (!controller.signal.aborted && !disposed) {
              field.status = 'error';
            }
          })
          .then(() => publish()),
      );
    }

    publish();
    await Promise.all(jobs);

    if (jobs.length > 0) {
      await refresh(undefined, depth + 1);
    }
  }

  publish();

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    async setAnswer(id: string, value: string) {
      assertMutable();
      const field = fields.get(id);

      if (!field) {
        throw new UnknownPromptError();
      }

      field.answer.set(value);
      field.touched = true;
      field.invalidated = false;
      publish();
      await refresh();
    },
    refresh,
    retry: (id: string) => refresh(id),
    next() {
      assertMutable();
      const available = snapshot.steps.filter((step) => step.visible);
      const index = available.findIndex((step) => step.id === activeStep);

      if (available[index]?.prompts.some((prompt) => !prompt.valid)) {
        return false;
      }

      activeStep = available[index + 1]?.id ?? activeStep;
      publish();

      return true;
    },
    back() {
      assertMutable();
      const available = snapshot.steps.filter((step) => step.visible);
      const index = available.findIndex((step) => step.id === activeStep);
      activeStep = available[index - 1]?.id ?? activeStep;
      publish();
    },
    async submit() {
      assertMutable();
      status = 'submitting';
      publish();

      try {
        await refresh('*');
      } catch {
        status = 'error';
        publish();
        throw new ResolutionFailedError();
      }

      if (disposed) {
        throw new DisposedError();
      }

      if (
        snapshot.steps.some((step) =>
          step.prompts.some((prompt) => !prompt.valid),
        )
      ) {
        status = 'idle';
        publish();
        throw new IncompleteError();
      }

      const input = Object.fromEntries(
        snapshot.steps.flatMap((step) =>
          step.prompts
            .filter((prompt) => prompt.visible)
            .map((prompt) => [prompt.id, prompt.value]),
        ),
      );

      try {
        await host.submit(input);
        status = 'complete';
      } catch {
        status = 'error';
        throw new SetupFailedError();
      } finally {
        publish();
      }
    },
    dispose() {
      disposed = true;

      for (const field of fields.values()) {
        field.controller?.abort();
      }

      listeners.clear();
    },
  };
}

export type OnboardingController = ReturnType<typeof createOnboarding>;
