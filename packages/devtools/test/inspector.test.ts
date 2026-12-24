import { createOnboarding } from '@texivora/plugin-sdk';
import { expect, it } from 'vite-plus/test';
import { createInspector } from '../src/index.js';

it('redacts sensitive values before retaining bounded history and detaches', async () => {
  const controller = createOnboarding(
    {
      type: 'feature',
      name: 'Private',
      onboarding: {
        mode: 'form',
        prompts: {
          credential: { type: 'text', label: 'Credential', sensitive: true },
        },
      },
    },
    { resolve: async () => ({}), submit: async () => {} },
  );
  const inspector = createInspector(controller, 2);
  await controller.setAnswer('credential', 'secret-123');
  expect(JSON.stringify(inspector.getSnapshot())).not.toContain('secret-123');
  expect(controller.getSnapshot().steps[0]?.prompts[0]?.value).toBe(
    'secret-123',
  );
  expect(inspector.getSnapshot()).toHaveLength(2);
  inspector.dispose();
  await controller.setAnswer('credential', 'other');
  expect(inspector.getSnapshot()).toEqual([]);
});
