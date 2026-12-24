// @vitest-environment happy-dom

import { act, cleanup, renderHook } from '@testing-library/react';
import { createOnboarding } from '@texivora/plugin-sdk';
import { afterEach, expect, it } from 'vite-plus/test';
import { useOnboarding } from '../src/index.js';

afterEach(cleanup);

function createController() {
  return createOnboarding(
    {
      type: 'feature',
      name: 'Notes',
      onboarding: {
        mode: 'form',
        prompts: { title: { type: 'text', label: 'Title' } },
      },
    },
    { resolve: async () => ({}), submit: async () => {} },
  );
}

it('subscribes to answers and submission state without prescribing rendering', async () => {
  const controller = createController();
  const { result, unmount } = renderHook(() => useOnboarding(controller));

  await act(() => controller.setAnswer('title', 'My notes'));
  expect(result.current.steps[0]?.prompts[0]?.value).toBe('My notes');
  await act(() => controller.submit());
  expect(result.current.status).toBe('complete');
  unmount();
  controller.dispose();
});

it('switches subscriptions and leaves controller lifetime to the application', async () => {
  const first = createController();
  const second = createController();
  const { result, rerender, unmount } = renderHook(
    ({ controller }) => useOnboarding(controller),
    {
      initialProps: { controller: first },
    },
  );

  rerender({ controller: second });
  await act(() => first.setAnswer('title', 'Old controller'));
  expect(result.current.steps[0]?.prompts[0]?.value).toBe('');
  await act(() => second.setAnswer('title', 'Current controller'));
  expect(result.current.steps[0]?.prompts[0]?.value).toBe('Current controller');
  unmount();
  await second.setAnswer('title', 'Still usable');
  expect(second.getSnapshot().steps[0]?.prompts[0]?.value).toBe('Still usable');
  first.dispose();
  second.dispose();
});
