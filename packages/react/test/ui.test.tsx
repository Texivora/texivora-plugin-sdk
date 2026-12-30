// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  type ActionRef,
  definePlugin,
  doneBy,
  type FeaturePlugin,
  type View,
  view,
} from '@texivora/plugin-sdk';
import { useState } from 'react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  componentOf,
  defineView,
  defineViews,
  type HostedPlugin,
  PluginHost,
  PluginView,
} from '../src/index.js';

afterEach(cleanup);

const row = definePlugin({
  type: 'ui',
  name: 'Row',
  props: { label: z.string(), onPress: doneBy() },
  children: true,
  render: ({ html, props, children }) =>
    html.button({
      part: 'root',
      css: 'gap: 1px;',
      onClick: props.onPress,
      children: [props.label, children],
    }),
});

const item = definePlugin({
  type: 'ui',
  name: 'Item',
  uses: { row },
  props: { label: z.string(), onPress: doneBy() },
  render: ({ html, row, props }) =>
    row({
      ...props,
      css: { root: 'gap: 2px;' },
      children: html.small({ children: 'New' }),
    }),
});

const page = definePlugin({
  type: 'feature',
  name: 'Page',
  placeholders: {
    main: { label: 'Main', accepts: z.strictObject({ view: view() }) },
  },
});

function draw(
  plugin: FeaturePlugin,
  plugins: readonly HostedPlugin[] = [{ plugin }],
) {
  const run = vi.fn(async () => undefined);
  const { view } = plugin.contributes?.[0]?.value as { view: View };

  render(
    <PluginHost plugins={plugins} run={run}>
      <PluginView plugin={plugin} view={view} failed='Failed' />
    </PluginHost>,
  );

  return run;
}

it('draws what a ui plugin is made of, without code for it', async () => {
  const theme = definePlugin({
    type: 'feature',
    name: 'Theme',
    uses: { page, item },
    actions: { open: { label: 'Open' } },
    contributes: ({ page, item }, own) => [
      page.main.add({
        key: 'theme',
        view: item({
          label: 'Theme',
          onPress: own.open as ActionRef & typeof own.open,
          css: { root: 'gap: 3px;' },
        }),
      }),
    ],
  });
  const run = draw(theme);
  const button = screen.getByRole('button');

  expect(button.textContent).toBe('ThemeNew');
  expect(getComputedStyle(button).gap).toBe('3px');

  fireEvent.click(button);
  await vi.waitFor(() =>
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ plugin: theme, caller: theme, name: 'open' }),
    ),
  );
});

it('draws a ui plugin with code, and in the code of others', () => {
  const dialog = definePlugin({
    type: 'ui',
    name: 'Dialog',
    uses: { row },
    props: { title: z.string() },
    parts: ['root'],
    children: true,
  });
  const Row = componentOf(row);
  const dialogView = defineView(dialog, ({ title, parts, children }) => {
    const [isOpen, setIsOpen] = useState(false);

    return (
      <div className={parts.root}>
        <Row label={title} onPress={() => setIsOpen(true)} />
        {isOpen && children}
      </div>
    );
  });
  const Dialog = componentOf(dialog);
  const app = definePlugin({
    type: 'feature',
    name: 'App',
    uses: { page, dialog },
    components: { screen: {} },
    contributes: ({ page }, own) => [
      page.main.add({ key: 'screen', view: own.screen() }),
    ],
  });
  const views = defineViews(app, {
    screen: () => <Dialog title='Open'>Inside</Dialog>,
  });

  draw(app, [views, dialogView]);
  expect(screen.queryByText('Inside')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Open' }));
  expect(screen.getByText('Inside')).toBeTruthy();
});

it('refuses code for a ui plugin that says itself what it draws', () => {
  expect(() => defineView(row, () => null)).toThrow();
});
