import {
  createOnboarding,
  definePlugin,
  type Onboarding,
  type Option,
  type Step,
} from '@texivora/plugin-sdk';
import { createInspector } from '@texivora/plugin-sdk-devtools';
import { OnboardingInspector } from '@texivora/plugin-sdk-devtools-react';
import { useOnboarding } from '@texivora/plugin-sdk-react';
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { OnboardingForm } from './form.js';
import { OnboardingPrompt } from './prompt.js';

const steps: Record<string, Step> = {
  placement: {
    title: 'Placement',
    prompts: {
      placement: {
        label: 'Where should Notes appear?',
        type: 'choice',
        required: true,
        options: {
          newPage: { label: 'Create a Notes page', default: true },
          existing: {
            label: 'Add a panel to an existing page',
            order: -1,
            default: true,
          },
        },
      },
    },
  },
  target: {
    title: 'Choose a page',
    when: { answer: 'placement', equals: 'existing' },
    prompts: {
      page: {
        type: 'resource',
        label: 'Page',
        required: true,
        source: { name: 'application.pages' },
      },
    },
  },
  title: {
    title: 'Name the page',
    when: { answer: 'placement', equals: 'newPage' },
    prompts: { title: { type: 'text', label: 'Page title', required: true } },
  },
};

function createExample(mode: 'form' | 'steps') {
  let fail = false;
  let pages: Record<string, Option> = {
    overview: { label: 'Project overview' },
    dashboard: { label: 'Dashboard' },
  };
  const onboarding: Onboarding =
    mode === 'steps'
      ? { mode, steps }
      : {
          mode,
          prompts: Object.fromEntries(
            Object.values(steps).flatMap((step) =>
              Object.entries(step.prompts).map(([id, prompt]) => [
                id,
                { ...prompt, ...(step.when ? { when: step.when } : {}) },
              ]),
            ),
          ),
        };
  const controller = createOnboarding(
    definePlugin({ type: 'feature', name: 'Notes', onboarding }),
    {
      async resolve() {
        await new Promise((resolve) => setTimeout(resolve, 250));

        if (fail) {
          throw new Error('Simulated source failure');
        }

        return pages;
      },
      async submit(answers) {
        if (
          answers.placement === 'existing' &&
          (!answers.page || !pages[answers.page])
        ) {
          throw new Error('Page no longer exists');
        }
      },
    },
  );

  return {
    controller,
    inspector: createInspector(controller),
    toggleFailure: () => {
      fail = !fail;
    },
    removePages: () => {
      pages = {};
    },
  };
}

function Example({ mode }: { mode: 'form' | 'steps' }) {
  const [example] = useState(() => createExample(mode));
  const snapshot = useOnboarding(example.controller);
  const visible = snapshot.steps.filter((step) => step.visible);
  const last = visible.at(-1)?.id === snapshot.activeStep;

  useEffect(() => {
    void example.controller.refresh();

    return () => {
      example.inspector.dispose();
      example.controller.dispose();
    };
  }, [example]);

  return (
    <main>
      <h1>Notes onboarding proof</h1>
      <p>Fixture pages only. No real application is modified.</p>
      <OnboardingForm controller={example.controller}>
        {snapshot.steps
          .filter(
            (step) =>
              step.visible &&
              (mode === 'form' || step.id === snapshot.activeStep),
          )
          .map((step) => (
            <section key={step.id}>
              <h2>{step.title}</h2>
              {step.prompts.map((prompt) => (
                <OnboardingPrompt
                  key={prompt.id}
                  controller={example.controller}
                  promptId={prompt.id}
                />
              ))}
            </section>
          ))}
        {mode === 'steps' && (
          <button type='button' onClick={() => example.controller.back()}>
            Back
          </button>
        )}
        {mode === 'steps' && !last ? (
          <button type='button' onClick={() => example.controller.next()}>
            Next
          </button>
        ) : (
          <button type='submit'>Install</button>
        )}
      </OnboardingForm>
      <p role='status'>Setup: {snapshot.status}</p>
      <button
        onClick={() => {
          example.toggleFailure();
          void example.controller.retry('page');
        }}
      >
        Toggle lookup failure and refresh
      </button>
      <button
        onClick={() => {
          example.removePages();
          void example.controller.retry('page');
        }}
      >
        Remove fixture pages
      </button>
      <OnboardingInspector inspector={example.inspector} open />
    </main>
  );
}

function App() {
  const [mode, setMode] = useState<'form' | 'steps'>('steps');

  return (
    <>
      <label>
        Example mode{' '}
        <select
          value={mode}
          onChange={(event) =>
            setMode(event.target.value === 'form' ? 'form' : 'steps')
          }
        >
          <option value='steps'>Multistep</option>
          <option value='form'>Single form</option>
        </select>
      </label>
      <Example key={mode} mode={mode} />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
