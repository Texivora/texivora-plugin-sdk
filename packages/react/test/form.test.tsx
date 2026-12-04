// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vite-plus/test';

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

import { createOnboarding } from '@texivora/plugin-sdk';

import { OnboardingForm, OnboardingPrompt } from '../src/index.js';

afterEach(cleanup);

it('renders controller answers, submits and locks completed forms', async () => {
  const submit = vi.fn(async () => {});
  const controller = createOnboarding(
    { name: 'Notes', onboarding: { mode: 'form', prompts: { title: { type: 'text', label: 'Title', required: true } } } },
    { resolve: async () => ({}), submit },
  );
  render(
    <OnboardingForm controller={controller}>
      <OnboardingPrompt controller={controller} promptId="title" />
      <button>Install</button>
    </OnboardingForm>,
  );
  fireEvent.change(screen.getByLabelText('Title'), { target: { value: 'My notes' } });
  fireEvent.click(screen.getByText('Install'));
  await waitFor(() => expect(submit).toHaveBeenCalledWith({ title: 'My notes' }));
  expect((screen.getByText('Install').closest('fieldset') as HTMLFieldSetElement).disabled).toBe(true);
});

it('shows a safe submission failure and supports retry', async () => {
  const submit = vi.fn().mockRejectedValueOnce(new Error('private provider details')).mockResolvedValue(undefined);
  const controller = createOnboarding({ name: 'Empty' }, { resolve: async () => ({}), submit });
  render(
    <OnboardingForm controller={controller}>
      <button>Install</button>
    </OnboardingForm>,
  );
  fireEvent.click(screen.getByText('Install'));
  await screen.findByRole('alert');
  expect(screen.queryByText('private provider details')).toBeNull();
  fireEvent.click(screen.getByText('Install'));
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2));
});
