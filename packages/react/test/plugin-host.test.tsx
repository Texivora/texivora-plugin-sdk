// @vitest-environment happy-dom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import {
  action,
  component,
  contributionsTo,
  definePlugin,
  type FeaturePlugin,
  type PluginObserver,
  placeholder,
  query,
  view,
} from '@texivora/plugin-sdk';
import { useEffect, useState } from 'react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  defineViews,
  PluginHost,
  PluginView,
  useContributions,
  usePlugin,
} from '../src/index.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const core = definePlugin({
  type: 'feature',
  name: 'Core',
  offers: {
    greeting: query({
      label: 'Greet someone',
      input: z.strictObject({ name: z.string() }),
      output: z.string(),
    }),
    bar: placeholder({
      label: 'Bar',
      accepts: z.strictObject({ view: view({ name: z.string() }) }),
    }),
  },
  actions: { reset: action({ label: 'Start again' }) },
});

const stranger = definePlugin({ type: 'feature', name: 'Stranger' });

const greeter = definePlugin({
  type: 'feature',
  name: 'Greeter',
  uses: { core },
  components: {
    greeting: component({ props: { name: z.string() } }),
    broken: component(),
    nosy: component(),
  },
  contributes: ({ core }, own) => [
    core.bar.add({ key: 'nosy', view: own.nosy() }),
    core.bar.add({ key: 'broken', view: own.broken() }),
    core.bar.add({ key: 'greeting', view: own.greeting }),
  ],
});

function Greeting({ name }: { name: string }) {
  const { query } = usePlugin(core);
  const [text, setText] = useState('');

  useEffect(() => {
    void query('greeting', { name }).then(setText);
  }, [query, name]);

  return <p>{text}</p>;
}

/** Asks for what the core keeps to itself. */
function Nosy() {
  const { action } = usePlugin(core);
  const [text, setText] = useState('');

  useEffect(() => {
    action('reset').catch((error: Error) => setText(error.message));
  }, [action]);

  return <i>{text}</i>;
}

function Broken() {
  usePlugin(stranger);

  return null;
}

const { View } = defineViews(greeter, {
  greeting: Greeting,
  broken: Broken,
  nosy: Nosy,
});

function Bar() {
  return useContributions(core, 'bar').map(({ id, plugin, value }) => (
    <PluginView
      key={id}
      plugin={plugin}
      view={value.view}
      props={{ name: 'Robin' }}
      failed={<b>Failed</b>}
    />
  ));
}

const plugins = [{ plugin: core }, { plugin: greeter, View }];

it('draws what plugins contribute, and runs what they ask', async () => {
  // React reports what the broken one throws.
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const run = vi.fn(async (_call: { plugin: FeaturePlugin }) => 'Hi Robin');
  const seen: string[] = [];
  const observer: PluginObserver = {
    placeholder({ name, contributions }) {
      seen.push(`${name} ${contributions.length}`);

      return () => seen.push(`${name} gone`);
    },
    view({ view, failure }) {
      seen.push(`${view.component.name}${failure ? ' failed' : ''}`);

      return () => {};
    },
    call({ caller, name }) {
      seen.push(`${caller?.name} asks ${name}`);

      return (failure) => seen.push(`${name} ${failure ? 'failed' : 'done'}`);
    },
  };
  const { unmount } = render(
    <PluginHost plugins={plugins} run={run} observer={observer}>
      <Bar />
    </PluginHost>,
  );

  // One fails, as its plugin does not use the plugin that it asks for.
  expect(await screen.findByText('Hi Robin')).toBeTruthy();
  expect(screen.getAllByText('Failed')).toHaveLength(1);
  await waitFor(() =>
    expect(screen.getByText('unknown_capability')).toBeTruthy(),
  );
  expect(run).toHaveBeenCalledOnce();
  expect(run.mock.calls[0]?.[0]).toMatchObject({
    kind: 'query',
    name: 'greeting',
    input: { name: 'Robin' },
    caller: { name: 'Greeter' },
  });
  unmount();
  expect(seen).toEqual(
    expect.arrayContaining([
      'bar 3',
      'broken failed',
      'Greeter asks greeting',
      'greeting done',
      'bar gone',
    ]),
  );
});

it('draws a view again once the placeholder gives something else', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { View } = defineViews(greeter, {
    greeting: ({ name }) => {
      if (name === 'Nobody') {
        throw new Error('There is nobody to greet');
      }

      return <p>{`Hi ${name}`}</p>;
    },
    broken: () => null,
    nosy: () => null,
  });
  const [, , greeting] = contributionsTo(greeter, core, 'bar');
  const plugins = [{ plugin: greeter, View }];
  const run = async () => undefined;
  const drawFor = (name: string) => (
    <PluginHost plugins={plugins} run={run}>
      <PluginView
        plugin={greeter}
        view={greeting!.value.view}
        props={{ name }}
        failed={<b>Failed</b>}
      />
    </PluginHost>
  );
  const { rerender } = render(drawFor('Nobody'));
  expect(screen.getByText('Failed')).toBeTruthy();

  rerender(drawFor('Robin'));
  expect(screen.getByText('Hi Robin')).toBeTruthy();
});

function TypeContracts() {
  const { query } = usePlugin(core);
  void query('greeting', { name: 'Robin' }).then((text) => text.length);
  // @ts-expect-error it needs a name
  void query('greeting');
  // @ts-expect-error `greeting` is not a placeholder
  useContributions(core, 'greeting');

  return null;
}

void TypeContracts;
