import type { OnboardingController } from '@texivora/plugin-sdk';
import { useOnboarding } from '@texivora/plugin-sdk-react';
import { type ComponentProps, useId } from 'react';

export interface OnboardingPromptProps extends ComponentProps<'div'> {
  controller: OnboardingController;
  promptId: string;
}

/** Application-owned prompt rendering for this example. */
export function OnboardingPrompt({
  controller,
  promptId,
  children,
  ...props
}: OnboardingPromptProps) {
  const snapshot = useOnboarding(controller);
  const id = useId();
  const step = snapshot.steps.find((item) =>
    item.prompts.some((prompt) => prompt.id === promptId),
  );
  const prompt = step?.prompts.find((item) => item.id === promptId);

  if (
    !prompt?.visible ||
    (snapshot.mode === 'steps' && snapshot.activeStep !== step?.id)
  ) {
    return null;
  }

  const disabled =
    prompt.status !== 'ready' ||
    snapshot.status === 'submitting' ||
    snapshot.status === 'complete';
  const common = {
    id,
    value: prompt.value,
    disabled,
    required: prompt.required,
    'aria-describedby': `${id}-status`,
  };

  function change(value: string) {
    void controller.setAnswer(promptId, value).catch(() => {});
  }

  return (
    <div {...props}>
      <label htmlFor={id}>{prompt.label}</label>
      {prompt.type === 'text' ? (
        <input
          {...common}
          type={prompt.sensitive ? 'password' : 'text'}
          onChange={(event) => change(event.target.value)}
        />
      ) : (
        <select {...common} onChange={(event) => change(event.target.value)}>
          <option value=''>Choose an option</option>
          {prompt.options.map((option) => (
            <option
              key={option.id}
              value={option.id}
              disabled={!!option.disabled}
            >
              {option.label}
              {option.disabled ? ` (${option.disabled})` : ''}
            </option>
          ))}
        </select>
      )}
      <div id={`${id}-status`} aria-live='polite'>
        {prompt.status === 'loading'
          ? 'Loading choices…'
          : (prompt.error ??
            (prompt.type !== 'text' && prompt.options.length === 0
              ? 'No choices available.'
              : ''))}
      </div>
      {prompt.status === 'error' && (
        <button
          type='button'
          onClick={() => {
            void controller.retry(promptId);
          }}
        >
          Retry
        </button>
      )}
      {children}
    </div>
  );
}
