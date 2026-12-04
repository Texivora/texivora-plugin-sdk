import type { Inspector } from '@texivora/plugin-sdk-devtools';
import { type ComponentProps, useSyncExternalStore } from 'react';

export interface OnboardingInspectorProps extends ComponentProps<'details'> {
  inspector: Inspector;
}

/** Mount explicitly in development; snapshots have already been redacted. */
export function OnboardingInspector({
  inspector,
  children,
  ...props
}: OnboardingInspectorProps) {
  const history = useSyncExternalStore(
    inspector.subscribe,
    inspector.getSnapshot,
    inspector.getSnapshot,
  );
  const snapshot = history.at(-1);

  return (
    <details {...props}>
      <summary>Onboarding inspector ({history.length} snapshots)</summary>
      <p>
        Active step: {snapshot?.activeStep ?? 'none'} · Status:{' '}
        {snapshot?.status}
      </p>
      {snapshot?.steps.map((step) => (
        <section key={step.id}>
          <h3>
            {step.title} ({step.id}) — {step.visible ? 'visible' : 'hidden'}
          </h3>
          <ol>
            {step.prompts.map((prompt) => (
              <li key={prompt.id}>
                <strong>{prompt.label}</strong>: {prompt.reason} · Source:{' '}
                {prompt.status} · Valid: {String(prompt.valid)}
                <div>
                  Value: {prompt.value || '(unanswered)'} · First available
                  default: {prompt.defaultWinner ?? 'none'}
                </div>
                <ol>
                  {prompt.options.map((option) => (
                    <li key={option.id}>
                      {option.label}
                      {option.default ? ' (declared default)' : ''}
                      {option.disabled ? ` — ${option.disabled}` : ''}
                    </li>
                  ))}
                </ol>
                {prompt.error && <p>{prompt.error}</p>}
              </li>
            ))}
          </ol>
        </section>
      ))}
      {children}
    </details>
  );
}
