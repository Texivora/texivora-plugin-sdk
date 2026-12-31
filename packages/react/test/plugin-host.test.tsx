// @vitest-environment happy-dom

import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react';
import {
  contributionsTo,
  definePlugin,
  doneBy,
  type FeaturePlugin,
  file,
  type PluginObserver,
  view,
} from '@texivora/plugin-sdk';
import { type ReactNode, StrictMode, useEffect, useState } from 'react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  type AskedCapability,
  defineViews,
  lazyView,
  PluginHost,
  PluginView,
  useAllowed,
  useContributions,
  useFiles,
  usePlugin,
} from '../src/index.js';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const core = definePlugin({
  type: 'feature',
  name: 'Core',
  queries: {
    greeting: {
      label: 'Greet someone',
      input: z.strictObject({ name: z.string() }),
      output: z.string(),
    },
  },
  actions: { reset: { label: 'Start again', internal: true } },
  placeholders: {
    bar: {
      label: 'Bar',
      accepts: z.strictObject({ view: view({ name: z.string() }) }),
    },
  },
});

const stranger = definePlugin({ type: 'feature', name: 'Stranger' });

const greeter = definePlugin({
  type: 'feature',
  name: 'Greeter',
  uses: { core },
  components: {
    greeting: { props: { name: z.string() } },
    broken: {},
    nosy: {},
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
      seen.push(failure ? `${failure.error}` : `${view.component.name} drawn`);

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
  expect(
    await screen.findAllByText('Failed', {}, { timeout: 3000 }),
  ).toHaveLength(1);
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
      'GreeterBrokenError: Greeter \u203a broken failed while drawing',
      'Greeter asks greeting',
      'greeting done',
      'bar gone',
    ]),
  );
});

/** What draws the greeting, which fails as long as `draw` throws. */
function greetingView(draw: (name: string) => ReactNode) {
  const [, , greeting] = contributionsTo(greeter, core, 'bar');
  const { View } = defineViews(greeter, {
    greeting: ({ name }) => draw(name),
    broken: () => null,
    nosy: () => null,
  });

  return { view: greeting!.value.view, plugins: [{ plugin: greeter, View }] };
}

/** Lets the time go by after which a view that failed is tried again. */
async function retryViews(times = 3) {
  for (const wait of [100, 400, 1000].slice(0, times)) {
    await act(() => vi.advanceTimersByTimeAsync(wait));
  }
}

it('tries a view that failed again, and then tells the host why', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  let isBroken = true;
  const { view, plugins } = greetingView((name) => {
    if (isBroken) {
      throw new Error('Not ready');
    }

    return <p>{`Hi ${name}`}</p>;
  });
  const onFailure = vi.fn();
  const run = async () => undefined;
  const { unmount } = render(
    <StrictMode>
      <PluginHost plugins={plugins} run={run} onFailure={onFailure}>
        <PluginView
          plugin={greeter}
          view={view}
          props={{ name: 'Robin' }}
          loading={<i>Loading</i>}
          failed={({ error, retry }) => (
            <button type='button' onClick={retry}>
              {`${error}`}
            </button>
          )}
        />
      </PluginHost>
    </StrictMode>,
  );
  expect(screen.getByText('Loading')).toBeTruthy();
  await retryViews(2);
  expect(onFailure).not.toHaveBeenCalled();
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(onFailure).toHaveBeenCalledOnce();
  expect(onFailure.mock.calls[0]?.[0]).toMatchObject({
    plugin: { name: 'Greeter' },
    error: { plugin: 'Greeter', part: 'greeting', step: 'drawing' },
    attempts: 4,
  });

  // Someone can start over, and it may only work a little later.
  fireEvent.click(screen.getByRole('button', { name: /failed while drawing/ }));
  expect(screen.getByText('Loading')).toBeTruthy();
  isBroken = false;
  await retryViews(1);
  expect(screen.getByText('Hi Robin')).toBeTruthy();
  expect(onFailure).toHaveBeenCalledOnce();
  unmount();
});

it('tells the host which view failed inside another one', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const frame = definePlugin({
    type: 'feature',
    name: 'Frame',
    components: { frame: { props: { inside: view() } } },
  });
  const owner = definePlugin({
    type: 'feature',
    name: 'Owner',
    uses: { core, frame },
    components: { broken: {}, late: {} },
    contributes: ({ core, frame }, own) => [
      core.bar.add({
        key: 'broken',
        view: frame.frame({ inside: own.broken }),
      }),
      core.bar.add({ key: 'late', view: frame.frame({ inside: own.late }) }),
    ],
  });
  const loaded = { default: () => <p>Late</p> };
  const load = vi
    .fn<() => Promise<typeof loaded>>()
    .mockRejectedValueOnce(new Error('Offline'))
    .mockImplementationOnce(
      () => new Promise((resolve) => setTimeout(resolve, 600, loaded)),
    );
  const onFailure = vi.fn();

  await act(
    async () =>
      void render(
        <PluginHost
          plugins={[
            { plugin: core },
            defineViews(frame, {
              frame: ({ inside: Inside }) => (
                <section>
                  Around <Inside />
                </section>
              ),
            }),
            defineViews(owner, {
              broken: () => {
                throw new Error('Not ready');
              },
              late: lazyView(load),
            }),
          ]}
          run={async () => undefined}
          onFailure={onFailure}
        >
          <Bar />
        </PluginHost>,
      ),
  );
  await retryViews(1);
  // It loads again now, and what is around it shows meanwhile.
  expect(screen.getAllByText(/Around/)[1]?.checkVisibility()).toBe(true);
  expect(screen.queryByText('Late')).toBeNull();
  await retryViews();

  expect(onFailure).toHaveBeenCalledOnce();
  expect(onFailure.mock.calls[0]?.[0]).toMatchObject({
    plugin: { name: 'Owner' },
    view: { component: { name: 'broken' } },
    error: { plugin: 'Owner', part: 'broken', step: 'drawing' },
    attempts: 4,
  });
  expect(screen.getAllByText(/Around/)).toHaveLength(2);
  expect(screen.getByText('Late')).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(2);
});

it('loads a view again when it could not be loaded', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { view, plugins } = greetingView((name) => <p>{`Hi ${name}`}</p>);
  const { View } = plugins[0]!;
  const load = vi.fn(async () => ({ default: View }));

  load.mockImplementationOnce(() => {
    throw new Error('Offline');
  });

  for (let failure = 2; failure <= 5; failure++) {
    load.mockRejectedValueOnce(new Error('Offline'));
  }

  // React only goes on with what suspends in an `act` that is awaited.
  await act(
    async () =>
      void render(
        <PluginHost
          plugins={[{ plugin: greeter, View: lazyView(load) }]}
          run={async () => undefined}
        >
          <PluginView
            plugin={greeter}
            view={view}
            props={{ name: 'Robin' }}
            failed={({ attempts, error, retry }) => (
              <button type='button' onClick={retry}>
                {`Failed ${attempts} times: ${(error as Error).cause}`}
              </button>
            )}
          />
        </PluginHost>,
      ),
  );
  expect(load).toHaveBeenCalledOnce();
  await retryViews();
  expect(load).toHaveBeenCalledTimes(4);

  // The first try after that fails as well.
  await act(async () =>
    screen.getByText(/^Failed 4 times: ViewNotLoaded/).click(),
  );
  await retryViews(1);
  expect(screen.getByText('Hi Robin')).toBeTruthy();
  expect(load).toHaveBeenCalledTimes(6);
});

it('draws a view again once the placeholder gives something else', async () => {
  vi.useFakeTimers();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const { view, plugins } = greetingView((name) => {
    if (name === 'Nobody') {
      throw new Error('There is nobody to greet');
    }

    return <p>{`Hi ${name}`}</p>;
  });
  const run = async () => undefined;
  const drawFor = (name: string) => (
    <PluginHost plugins={plugins} run={run}>
      <PluginView
        plugin={greeter}
        view={view}
        props={{ name }}
        failed={<b>Failed</b>}
      />
    </PluginHost>
  );
  const { rerender } = render(drawFor('Nobody'));
  await retryViews();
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

it('styles the parts of a component, and does its actions', async () => {
  const search = definePlugin({
    type: 'feature',
    name: 'Search',
    actions: { open: { label: 'Search', browser: true } },
  });
  const tile = definePlugin({
    type: 'feature',
    name: 'Tile',
    components: { tile: { props: { onPress: doneBy() }, parts: ['root'] } },
  });
  const finder = definePlugin({
    type: 'feature',
    name: 'Finder',
    uses: { core, tile, search },
    contributes: ({ core, tile, search }) =>
      ['one', 'two'].map((key) =>
        core.bar.add({
          key,
          view: tile.tile({ onPress: search.open, css: { root: 'order: 1' } }),
        }),
      ),
  });
  const views = defineViews(tile, {
    tile: ({ onPress, parts }) => (
      <button type='button' className={parts.root} onClick={onPress}>
        Find
      </button>
    ),
  });
  const run = vi.fn(async () => undefined);

  render(
    <PluginHost
      plugins={[{ plugin: finder }, { plugin: tile, View: views.View }]}
      run={run}
    >
      <Bar />
    </PluginHost>,
  );

  const [button] = screen.getAllByRole('button');
  fireEvent.click(button!);

  expect(run).toHaveBeenCalledExactlyOnceWith({
    plugin: search,
    caller: finder,
    kind: 'action',
    name: 'open',
    input: undefined,
  });
  expect(
    [...document.querySelectorAll('style')].map(
      ({ textContent }) => textContent,
    ),
  ).toEqual([`.${button!.className}{order:1;}`]);
});

it('leaves out what someone can not use', () => {
  const editor = definePlugin({
    type: 'feature',
    name: 'Editor',
    uses: { core },
    queries: { list: { label: 'See pages', output: z.string() } },
    actions: { remove: { label: 'Remove pages' } },
    components: { bar: {} },
    contributes: ({ core }, own) => [
      core.bar.add({ key: 'list', view: own.bar(), needs: own.list }),
      core.bar.add({ key: 'remove', view: own.bar(), needs: own.remove }),
    ],
  });

  function Bar() {
    const contributions = useContributions(core, 'bar');
    const canRemove = useAllowed(editor, 'remove');

    return (
      <p>
        {contributions.map(({ key }) => key).join()} {String(canRemove)}
      </p>
    );
  }

  function draw(allows?: (asked: AskedCapability) => boolean) {
    return render(
      <PluginHost
        plugins={[{ plugin: editor }]}
        run={async () => undefined}
        allows={allows}
      >
        <Bar />
      </PluginHost>,
    ).container.textContent;
  }

  expect(draw()).toBe('list,remove true');
  expect(
    draw(({ plugin, kind }) => plugin === editor && kind === 'query'),
  ).toBe('list false');
});

it('gives and reads the files of the plugin that a view is of', async () => {
  const album = definePlugin({
    type: 'feature',
    name: 'Album',
    actions: {
      add: { label: 'Add a photo', input: z.strictObject({ photo: file() }) },
    },
    uses: { core },
    components: { photo: {} },
    contributes: ({ core }, own) => [
      core.bar.add({ key: 'photo', view: own.photo() }),
    ],
  });
  const photo = new Blob(['photo']);

  function Photo() {
    const { action } = usePlugin(album);
    const { read } = useFiles();
    const [text, setText] = useState('Add');

    return (
      <button
        type='button'
        onClick={async () => {
          await action('add', { photo });
          setText(await (await read('photo-id')).text());
        }}
      >
        {text}
      </button>
    );
  }

  const { View } = defineViews(album, { photo: Photo });
  const run = vi.fn(async () => undefined);
  const upload = vi.fn(async () => 'photo-id');
  const read = vi.fn(async () => photo);
  render(
    <PluginHost
      plugins={[{ plugin: album, View }]}
      run={run}
      files={{ upload, read }}
    >
      <Bar />
    </PluginHost>,
  );
  fireEvent.click(await screen.findByText('Add'));

  expect(await screen.findByText('photo')).toBeTruthy();
  expect(upload).toHaveBeenCalledExactlyOnceWith(photo, {
    plugin: album,
    kind: 'action',
    name: 'add',
  });
  expect(run).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ input: { photo: 'photo-id' } }),
  );
  expect(read).toHaveBeenCalledExactlyOnceWith('photo-id', album);
});
