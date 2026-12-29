import { definePlugin, pluginErrorFrom } from '@texivora/plugin-sdk';
import { expect, it } from 'vite-plus/test';
import { createPluginInspector } from '../src/index.js';

const core = definePlugin({
  type: 'feature',
  name: 'Core',
  actions: { check: { label: 'Check for updates' } },
});
const updates = definePlugin({
  type: 'feature',
  name: 'Updates',
  uses: { core },
  components: { version: {} },
});

it('follows what is on the page, and keeps the newest calls', () => {
  const inspector = createPluginInspector(2);
  const { observer } = inspector;
  const leave = observer.view({
    plugin: updates,
    view: { type: 'component', component: { uses: 'core', name: 'button' } },
  });
  expect(inspector.getSnapshot()).toMatchObject({
    plugins: ['Core', 'Updates'],
    views: [{ plugin: 'Updates', owner: 'Core', component: 'button' }],
  });
  const secret = new Error('hunter2');
  const leaveFailed = observer.view({
    plugin: updates,
    view: { type: 'component', component: { name: 'version' } },
    failure: {
      error: new updates.errors.version('Offline.', { cause: secret }),
    },
  });
  expect(inspector.getSnapshot().views[1]?.error).toBe(
    'UpdatesVersionError (drawing): Updates \u203a version failed while drawing: Offline.',
  );
  leaveFailed();
  leave();
  expect(inspector.getSnapshot()).toMatchObject({ plugins: [], views: [] });

  const call = { plugin: core, kind: 'action', name: 'check' } as const;
  const [endFirst, , endLast] = [1, 2, 3].map(() => observer.call(call));
  // It is no longer listed.
  endFirst?.();
  const cause = new Error('Wrong password: hunter2');
  endLast?.({ error: pluginErrorFrom(core, 'check', cause) });

  const { calls } = inspector.getSnapshot();
  expect(calls.map(({ state }) => state)).toEqual(['failed', 'running']);
  expect(calls[0]?.error).toBe('CoreCheckError (connection)');
});
