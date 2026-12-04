import type { OnboardingController } from '@texivora/plugin-sdk';
import { useOnboarding } from '@texivora/plugin-sdk-react';
import { type ComponentProps, useState } from 'react';

export interface OnboardingFormProps
  extends Omit<ComponentProps<'form'>, 'onSubmit'> {
  controller: OnboardingController;
}

/** Callers compose prompts and actions as children; no page structure is prescribed. */
export function OnboardingForm({
  controller,
  children,
  ...props
}: OnboardingFormProps) {
  const snapshot = useOnboarding(controller);
  const [failed, setFailed] = useState(false);

  return (
    <form
      {...props}
      onSubmit={(event) => {
        event.preventDefault();
        setFailed(false);
        void controller.submit().catch(() => setFailed(true));
      }}
      aria-busy={snapshot.status === 'submitting'}
    >
      <fieldset
        disabled={
          snapshot.status === 'submitting' || snapshot.status === 'complete'
        }
      >
        {children}
      </fieldset>
      {failed && (
        <p role='alert'>
          Setup could not be completed. Check the fields and retry.
        </p>
      )}
    </form>
  );
}
