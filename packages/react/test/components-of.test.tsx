// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  definePlugin,
  doneBy,
  type FeaturePlugin,
  view,
} from '@texivora/plugin-sdk';
import { type ReactNode, useState } from 'react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  componentsOf,
  defineViews,
  HostContent,
  PluginHost,
  PluginView,
  usePlugin,
} from '../src/index.js';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const panel = definePlugin({
  type: 'feature',
  name: 'Panel',
  components: {
    panel: {
      props: { title: z.string().trim(), onClose: doneBy().optional() },
      parts: ['root'],
      children: true,
    },
    shadow: { internal: true },
  },
});

const panelViews = defineViews(panel, {
  panel: ({ title, onClose, parts, children }) => (
    <section className={parts.root}>
      <h2>{title}</h2>
      {onClose && (
        <button type='button' onClick={() => void onClose().then(() => {})}>
          Close
        </button>
      )}
      {children}
    </section>
  ),
  shadow: () => null,
});

const host = definePlugin({
  type: 'feature',
  name: 'Host',
  placeholders: {
    page: { label: 'Page', accepts: z.strictObject({ view: view() }) },
  },
});

const settings = definePlugin({
  type: 'feature',
  name: 'Settings',
  uses: { host, panel },
  queries: { saved: { label: 'See settings', output: z.string() } },
  components: { screen: {} },
  contributes: ({ host }, own) => [
    host.page.add({ key: 'screen', view: own.screen() }),
  ],
});

const ui = componentsOf(panel);

/** What is inside is still of Settings, so it can use its own query. */
function Inside() {
  usePlugin(settings);

  return <p>Inside</p>;
}

function draw(plugin: FeaturePlugin, screen: () => ReactNode) {
  const views = defineViews(plugin, { screen } as never);
  const [contribution] = plugin.contributes ?? [];

  return render(
    <PluginHost
      plugins={[
        { plugin, View: views.View },
        { plugin: panel, View: panelViews.View },
      ]}
      run={async () => undefined}
    >
      <PluginView
        plugin={plugin}
        view={(contribution!.value as { view: never }).view}
        failed='Failed'
      />
    </PluginHost>,
  );
}

it('draws a component of another plugin, with things inside it', () => {
  function Screen() {
    const [isOpen, setOpen] = useState(true);

    return isOpen ? (
      <ui.panel
        title=' Search '
        onClose={() => setOpen(false)}
        css={{ root: 'order: 1' }}
      >
        <Inside />
      </ui.panel>
    ) : (
      'Closed'
    );
  }

  const { container } = draw(settings, Screen);
  const section = container.querySelector('section')!;

  expect(section.innerHTML).toBe(
    '<h2>Search</h2><button type="button">Close</button><p>Inside</p>',
  );
  expect(document.querySelector('style')?.textContent).toBe(
    `.${section.className}{order:1;}`,
  );

  fireEvent.click(screen.getByRole('button'));
  expect(container.textContent).toBe('Closed');
});

it('passes CSS on to the component that draws a part', () => {
  const box = definePlugin({
    type: 'feature',
    name: 'Box',
    uses: { panel },
    components: { box: { parts: ['root'] } },
  });
  const boxViews = defineViews(box, {
    box: ({ css }) => (
      <ui.panel
        title='Box'
        css={{ root: ['&:hover { order: 1; }', undefined, css.root] }}
      />
    ),
  });
  const { box: Box } = componentsOf(box);

  const { container } = render(
    <PluginHost
      plugins={[
        { plugin: box, View: boxViews.View },
        { plugin: panel, View: panelViews.View },
      ]}
      run={async () => undefined}
    >
      <Box css={{ root: '&:hover { order: 2; }' }} />
    </PluginHost>,
  );
  const { className } = container.querySelector('section')!;
  const style = document.querySelector(`style[data-href='${className}']`);

  expect(style?.textContent).toBe(
    `.${className}:hover{order:1;}.${className}:hover{order:2;}`,
  );
});

it('refuses what a plugin cannot use', async () => {
  // React reports what the failing ones throw.
  vi.spyOn(console, 'error').mockImplementation(() => {});

  const stranger = definePlugin({
    type: 'feature',
    name: 'Stranger',
    uses: { host },
    components: { screen: {} },
    contributes: ({ host }, own) => [
      host.page.add({ key: 'screen', view: own.screen() }),
    ],
  });
  const wrong = { title: 7 } as never;

  for (const [plugin, given] of [
    [stranger, { title: 'Search' }],
    [settings, wrong],
  ] as const) {
    const { container } = draw(plugin, () => <ui.panel {...given} />);

    // It is tried again before it says so.
    await vi.waitFor(() => expect(container.textContent).toBe('Failed'), 3000);
  }

  // What belongs to the application can use every plugin.
  const { container } = draw(stranger, () => (
    <HostContent>
      <ui.panel title='Search' />
    </HostContent>
  ));

  expect(container.textContent).toBe('Search');
  expect(ui).not.toHaveProperty('shadow');
});

function typeContracts() {
  // @ts-expect-error it takes a title
  <ui.panel />;
  // @ts-expect-error it gets a function here
  <ui.panel title='One' onClose={{ kind: 'action', name: 'close' }} />;
  // @ts-expect-error there is no such part
  <ui.panel title='One' css={{ icon: '' }} />;
  // @ts-expect-error only its own plugin can use it
  ui.shadow;
}

void typeContracts;
