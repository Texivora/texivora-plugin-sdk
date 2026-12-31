// @vitest-environment happy-dom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import {
  type ActionRef,
  definePlugin,
  doneBy,
  type FeaturePlugin,
  pluginErrorFrom,
  type View,
  view,
} from '@texivora/plugin-sdk';
import { type ComponentProps, useState } from 'react';
import { afterEach, expect, expectTypeOf, it, vi } from 'vite-plus/test';
import { z } from 'zod';
import {
  componentOf,
  createDefinePlugin,
  definePlugin as defineComponent,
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

it('draws what code gives as a part of the plugin with that code', () => {
  const Mark = defineComponent({
    type: 'ui',
    name: 'Mark',
    render: ({ html }) => html.small({ children: '!' }),
  });
  const Opener = defineComponent({
    type: 'ui',
    name: 'Opener',
    uses: { mark: Mark },
    props: { trigger: view({ label: z.string(), mark: view({}) }) },
  });
  const openerView = defineView(Opener, ({ trigger: Trigger }) => (
    <Trigger label='Open' mark={() => <Mark />} />
  ));
  const Item = componentOf(item);
  const app = defineComponent({
    type: 'feature',
    name: 'App',
    // `Opener` does not use the item, and this one does not use the mark.
    uses: { page, opener: Opener, item },
    components: { screen: {} },
    contributes: ({ page }, own) => [
      page.main.add({ key: 'screen', view: own.screen() }),
    ],
  });
  const views = defineViews(app, {
    screen: () => (
      <Opener
        trigger={({ label, mark: OpenerMark }) => (
          <>
            <Item label={label} onPress={() => undefined} />
            <OpenerMark />
          </>
        )}
      />
    ),
  });

  draw(app, [views, openerView]);
  expect(screen.getByRole('button', { name: /Open/ })).toBeTruthy();
  expect(screen.getByText('!')).toBeTruthy();
});

it('refuses code for a ui plugin that says itself what it draws', () => {
  expect(() => defineView(row, () => null)).toThrow();
});

it('draws a component that another one was given', async () => {
  const link = definePlugin({
    type: 'feature',
    name: 'Link',
    components: {
      link: {
        props: {
          screen: z.string(),
          item: view({ onPress: doneBy(), isActive: z.boolean() }),
        },
      },
    },
  });
  const button = definePlugin({
    type: 'ui',
    name: 'Button',
    props: {
      label: z.string(),
      isActive: z.boolean().optional(),
      onPress: doneBy(),
      onClose: doneBy().optional(),
    },
    parts: ['root'],
  });
  const buttonView = defineView(
    button,
    ({ label, isActive, onPress, onClose, parts }) => {
      const [presses, setPresses] = useState(0);

      return (
        <>
          <button
            type='button'
            aria-pressed={isActive}
            className={parts.root}
            onClick={() => {
              setPresses(presses + 1);
              void onPress();
            }}
          >
            {`${label} ${presses}`}
          </button>
          <button type='button' onClick={() => void onClose?.()}>
            Close
          </button>
        </>
      );
    },
  );
  const linkViews = defineViews(link, {
    link: function Link({ screen, item: Item }) {
      const [isActive, setIsActive] = useState(false);

      return (
        <section aria-label={screen}>
          <Item isActive={isActive} onPress={() => setIsActive(true)} />
        </section>
      );
    },
  });
  const theme = definePlugin({
    type: 'feature',
    name: 'Theme',
    uses: { page, link, button },
    actions: {
      close: { label: 'Close', input: z.strictObject({ screen: z.string() }) },
    },
    contributes: ({ page, link, button }, own) => [
      page.main.add({
        key: 'theme',
        view: link.link({
          screen: 'theme',
          item: button.with({
            label: 'Theme',
            onClose: own.close.with({ screen: 'theme' }),
            css: { root: 'color: red;' },
          }),
        }),
      }),
    ],
  });
  const run = draw(theme, [{ plugin: theme }, buttonView, linkViews]);
  const shown = screen.getByRole('button', { name: 'Theme 0' });

  expect(screen.getByRole('region', { name: 'theme' }).contains(shown)).toBe(
    true,
  );
  fireEvent.click(shown);
  // It is the same component as before, so it kept what it counted.
  expect(
    screen
      .getByRole('button', { name: 'Theme 1' })
      .getAttribute('aria-pressed'),
  ).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Close' }));
  await vi.waitFor(() =>
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'close', input: { screen: 'theme' } }),
    ),
  );
});

it('defines a ui plugin that is its own React component', () => {
  const Row = defineComponent({
    type: 'ui',
    name: 'Row',
    props: { label: z.string(), onPress: doneBy() },
    render: ({ html, props }) =>
      html.button({
        part: 'root',
        onClick: props.onPress,
        children: props.label,
      }),
  });
  const Item = defineComponent({
    type: 'ui',
    name: 'Item',
    uses: { row: Row },
    props: { label: z.string(), onPress: doneBy() },
    render: ({ row, props }) => row({ ...props, css: { root: 'gap: 2px;' } }),
  });
  const app = defineComponent({
    type: 'feature',
    name: 'App',
    uses: { page, item: Item },
    actions: { open: { label: 'Open' } },
    components: { screen: {} },
    contributes: ({ page, item }, own) => [
      page.main.add({ key: 'screen', view: own.screen() }),
      page.main.add({
        key: 'item',
        view: item({ label: 'Placed', onPress: own.open }),
      }),
    ],
  });
  const pressed = vi.fn();
  const views = defineViews(app, {
    screen: () => <Item label='Drawn' onPress={pressed} />,
  });

  expect([Item.type, Item.name, Item.parts]).toEqual(['ui', 'Item', ['root']]);
  expect(Item.describe().name).toBe('Item');
  expectTypeOf<ComponentProps<typeof Item>['label']>().toEqualTypeOf<string>();

  draw(app, [views]);
  fireEvent.click(screen.getByRole('button', { name: 'Drawn' }));
  expect(pressed).toHaveBeenCalledOnce();

  const { view } = app.contributes?.[1]?.value as { view: View };
  render(
    <PluginHost plugins={[views]} run={async () => undefined}>
      <PluginView plugin={app} view={view} />
    </PluginHost>,
  );
  expect(screen.getByRole('button', { name: 'Placed' })).toBeTruthy();

  // Its errors are the same ones, wherever it failed.
  const failure = pluginErrorFrom(Item, 'component', new Error('No'));
  expect(Item.isError(failure)).toBe(true);
  expect(failure).toBeInstanceOf(Item.errors.component);

  const Line = defineComponent({
    type: 'ui',
    name: 'Line',
    render: ({ html }) => html.hr(),
  });
  render(
    <PluginHost plugins={[]} run={async () => undefined}>
      <Line />
    </PluginHost>,
  );
  expect(screen.getByRole('separator')).toBeTruthy();
});

it('makes components with the defaults of all of them', () => {
  const defineOurs = createDefinePlugin({ author: 'Texivora' });
  const defineOurUi = defineOurs.extend({ type: 'ui' });
  const Label = defineOurUi({
    name: 'Label',
    props: { text: z.string() },
    render: ({ html, props }) =>
      html.span({ part: 'root', children: props.text }),
  });

  render(
    <PluginHost plugins={[]} run={async () => undefined}>
      <Label text='Saved' />
    </PluginHost>,
  );

  expect(screen.getByText('Saved').tagName).toBe('SPAN');
  expect(Label.author).toBe('Texivora');
  expectTypeOf<ComponentProps<typeof Label>['text']>().toEqualTypeOf<string>();
});
