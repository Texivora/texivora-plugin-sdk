import type { OnboardingController, Snapshot } from '@texivora/plugin-sdk';

export function redactSnapshot(snapshot: Snapshot): Snapshot {
  return {
    ...snapshot,
    steps: snapshot.steps.map((step) => ({
      ...step,
      prompts: step.prompts.map((prompt) =>
        prompt.sensitive
          ? {
              ...prompt,
              value: '[redacted]',
              options: [],
              defaultWinner: undefined,
            }
          : {
              ...prompt,
              options: prompt.options.map((option) => ({ ...option })),
            },
      ),
    })),
  };
}

/** Explicit attachment; never retains a raw answer snapshot. */
export function createInspector(controller: OnboardingController, limit = 50) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    throw new Error('Inspector history limit must be between 1 and 500');
  }

  const listeners = new Set<() => void>();
  let history: readonly Snapshot[] = [redactSnapshot(controller.getSnapshot())];
  const unsubscribe = controller.subscribe(() => {
    history = [...history, redactSnapshot(controller.getSnapshot())].slice(
      -limit,
    );

    for (const listener of listeners) {
      listener();
    }
  });

  return {
    getSnapshot: () => history,
    subscribe(listener: () => void) {
      listeners.add(listener);

      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      unsubscribe();
      listeners.clear();
      history = [];
    },
  };
}

export type Inspector = ReturnType<typeof createInspector>;
