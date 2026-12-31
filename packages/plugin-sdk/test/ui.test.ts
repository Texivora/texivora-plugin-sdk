import { expect, expectTypeOf, it } from 'vite-plus/test';
import { z } from 'zod';
import {
  type ComponentProps,
  contributionsTo,
  definePlugin,
  doneBy,
  drawUi,
  each,
  loadPlugin,
  match,
  resolveComponent,
  resolveView,
  type UiPlugin,
  view,
  when,
} from '../src/index.js';

const row = definePlugin({
  type: 'ui',
  name: 'Row',
  props: { label: z.string(), onPress: doneBy().optional() },
  render: ({ html, props }) =>
    html.button({
      part: 'root',
      css: 'display: flex;',
      onClick: props.onPress,
      children: [html.span({ part: 'label', children: props.label })],
    }),
});

const sidebarItem = definePlugin({
  type: 'ui',
  name: 'Sidebar item',
  uses: { row },
  props: { label: z.string(), onPress: doneBy() },
  render: ({ row, props }) =>
    row({
      label: props.label,
      onPress: props.onPress,
      css: { root: 'border-radius: 0.75rem;' },
    }),
});

function draw(plugin: UiPlugin, given: Record<string, unknown> = {}) {
  return drawUi(plugin, resolveComponent(plugin, 'component', given));
}

it('draws elements with the values of its props', () => {
  const { nodes, styles } = draw(row, { label: 'Theme' });

  expect(nodes).toEqual([
    {
      type: 'element',
      tag: 'button',
      attributes: { type: 'button' },
      className: styles[0]?.className,
      children: [
        {
          type: 'element',
          tag: 'span',
          attributes: {},
          className: '',
          children: ['Theme'],
        },
      ],
    },
  ]);
  expect(styles[0]?.css).toContain('display:flex');
});

it('passes its props and the css of others on to what it is made of', () => {
  const pressed: string[] = [];
  const {
    nodes: [used],
  } = draw(sidebarItem, {
    label: 'Theme',
    onPress: () => pressed.push('Theme'),
    css: { label: 'color: red;', root: 'gap: 1rem;' },
  });

  if (typeof used !== 'object' || used.type !== 'used') {
    throw new Error('Expected a used plugin');
  }

  expect(used.view.owner).toBe(row);
  expect(used.view.css).toEqual({
    root: 'border-radius: 0.75rem;;\ngap: 1rem;',
    label: 'color: red;',
  });

  const { nodes, styles } = drawUi(row, used.view);
  const [button] = nodes;

  // Its own comes first, so that whoever uses it can change it.
  expect(styles[0]?.css).toMatch(/display:flex;.*border-radius.*gap:1rem;/);

  if (typeof button === 'object' && button.type === 'element') {
    button.onClick?.();
  }

  expect(pressed).toEqual(['Theme']);
});

it('has the parts of what it draws', () => {
  const card = definePlugin({
    type: 'ui',
    name: 'Card',
    uses: { row },
    children: true,
    render: ({ html, row, children }) =>
      html.section({
        part: 'root',
        children: [row({ part: 'top', label: 'Top' }), children],
      }),
  });

  expect(sidebarItem.parts).toEqual(['root', 'label']);
  expect(card.parts).toEqual(['root', 'top']);
  expectTypeOf<ComponentProps<typeof sidebarItem>['css']>().toEqualTypeOf<
    Readonly<Record<'root' | 'label', string>>
  >();
  expectTypeOf<ComponentProps<typeof card>['css']>().toEqualTypeOf<
    Readonly<Record<'root' | 'top', string>>
  >();
});

it('draws what depends on a value, and each item of a list', () => {
  const list = definePlugin({
    type: 'ui',
    name: 'List',
    props: {
      title: z.string().optional(),
      groups: z.array(
        z.object({ name: z.string(), items: z.array(z.string()) }),
      ),
    },
    render: ({ html, props }) => [
      when(props.title, html.h2({ children: props.title }), 'Untitled'),
      each(props.groups, (group) =>
        each(group.items, (item) => [group.name, item]),
      ),
    ],
  });
  const groups = [{ name: 'a', items: ['1', '2'] }];

  expect(draw(list, { groups }).nodes).toEqual([
    'Untitled',
    'a',
    '1',
    'a',
    '2',
  ]);
  expect(draw(list, { groups: [], title: 'Fonts' }).nodes).toMatchObject([
    { tag: 'h2', children: ['Fonts'] },
  ]);
});

it('chooses css and content by the values of its props', () => {
  const badge = definePlugin({
    type: 'ui',
    name: 'Badge',
    props: {
      isActive: z.boolean().optional(),
      size: z.enum(['small', 'large']).optional(),
    },
    render: ({ html, props }) =>
      html.span({
        part: 'root',
        css: [
          'gap: 0;',
          when(props.isActive, 'color: red;', 'color: blue;'),
          match(props.size, {
            small: 'gap: 1px;',
            large: ['gap: 2px;', when(props.isActive, 'gap: 3px;')],
          }),
        ],
        children: match(props.size, { small: 'S', large: 'L' }),
      }),
  });
  const cssOf = (given: Record<string, unknown>) =>
    draw(badge, given).styles[0]?.css.replace(/^[^{]*/, '');

  expect(cssOf({})).toBe('{gap:0;color:blue;}');
  expect(cssOf({ size: 'small' })).toBe('{gap:0;color:blue;gap:1px;}');
  expect(cssOf({ isActive: true, size: 'large' })).toBe(
    '{gap:0;color:red;gap:2px;gap:3px;}',
  );
  // Whoever uses it comes last.
  expect(cssOf({ isActive: true, css: { root: 'color: green;' } })).toBe(
    '{gap:0;color:red;color:green;}',
  );
  expect(draw(badge, { size: 'large' }).nodes).toMatchObject([
    { children: ['L'] },
  ]);
});

it('leaves out a link that runs something', () => {
  const link = definePlugin({
    type: 'ui',
    name: 'Link',
    props: { to: z.string() },
    render: ({ html, props }) => html.a({ href: props.to, children: 'Open' }),
  });

  const hrefOf = (to: string) => {
    const [node] = draw(link, { to }).nodes;

    return typeof node === 'object' && node.type === 'element'
      ? node.attributes['href']
      : undefined;
  };

  expect(hrefOf('/theme')).toBe('/theme');
  expect(hrefOf('https://example.com')).toBe('https://example.com');
  expect(hrefOf('javascript:alert(1)')).toBeUndefined();
  expect(hrefOf('java\nscript:alert(1)')).toBeUndefined();
  expect(hrefOf('data:text/html,hi')).toBeUndefined();
});

it('draws an image only from the site of the host', () => {
  const picture = definePlugin({
    type: 'ui',
    name: 'Picture',
    props: { image: z.string() },
    render: ({ html, props }) => html.img({ src: props.image }),
  });

  const attributesOf = (image: string) => {
    const [node] = draw(picture, { image }).nodes;

    return typeof node === 'object' && node.type === 'element'
      ? node.attributes
      : undefined;
  };

  expect(attributesOf('/images/1.png')).toEqual({
    src: '/images/1.png',
    alt: '',
  });

  for (const elsewhere of [
    'https://example.com/1.png',
    '//example.com/1.png',
    '/\\example.com/1.png',
    '/\t/example.com/1.png',
    'data:image/svg+xml,hi',
  ]) {
    expect(attributesOf(elsewhere)).toEqual({ alt: '' });
  }
});

it('keeps an image without words for it a decoration', () => {
  const picture = definePlugin({
    type: 'ui',
    name: 'Picture',
    props: { caption: z.union([z.string(), z.literal(false)]) },
    render: ({ html, props }) => html.img({ alt: props.caption }),
  });

  expect(draw(picture, { caption: 'A cat' }).nodes).toMatchObject([
    { attributes: { alt: 'A cat' } },
  ]);
  expect(draw(picture, { caption: false }).nodes).toMatchObject([
    { attributes: { alt: '' } },
  ]);
});

it('is a component for the features that use it', () => {
  const page = definePlugin({
    type: 'feature',
    name: 'Page',
    placeholders: {
      items: { label: 'Items', accepts: z.strictObject({ view: view() }) },
    },
  });
  const theme = definePlugin({
    type: 'feature',
    name: 'Theme',
    uses: { page, sidebarItem },
    actions: { open: { label: 'Open' } },
    contributes: ({ page, sidebarItem }, own) => [
      page.items.add({
        key: 'theme',
        view: sidebarItem({
          label: 'Theme',
          onPress: own.open,
          css: { root: ['gap: 1px;', 'gap: 2px;'] },
        }),
      }),
    ],
  });
  const resolved = resolveView(
    theme,
    theme.contributes?.[0]?.value['view' as never] as never,
  );

  expect(resolved).toMatchObject({
    owner: { name: 'Sidebar item' },
    css: { root: 'gap: 1px;;\ngap: 2px;', label: '' },
    actions: { onPress: { name: 'open' } },
  });

  expect(() =>
    definePlugin({
      type: 'feature',
      name: 'Wrong',
      uses: { page, row },
      contributes: ({ page, row }) => [
        page.items.add({
          key: 'theme',
          // @ts-expect-error It has no such part.
          view: row({ label: 'Theme', css: { icon: 'color: red;' } }),
        }),
      ],
    }),
  ).toThrow('contributes.row.component.css.icon');
});

it('stays the same as plain data, and when it is edited', () => {
  const editable = sidebarItem.withEdits({ name: true });
  const edited = editable.edit({ name: 'Item' });

  expect(edited).toMatchObject({ name: 'Item', render: sidebarItem.render });
  expect(edited.parts).toEqual(sidebarItem.parts);
  expect(JSON.parse(JSON.stringify(row.render))).toEqual(row.render);
});

const base = { type: 'ui', name: 'Wrong' };

it.each([
  [
    'a prop that it does not have',
    { render: [{ type: 'value', path: ['x'] }] },
    'render.0',
  ],
  [
    'an unknown element',
    { render: [{ type: 'element', tag: 'script' }] },
    'render',
  ],
  [
    'an unknown attribute',
    { render: [{ type: 'element', tag: 'a', attributes: { style: 'x' } }] },
    'render',
  ],
  [
    'a link that runs something',
    {
      render: [
        { type: 'element', tag: 'a', attributes: { href: 'javascript:1' } },
      ],
    },
    'render.0.href',
  ],
  [
    'css for other elements',
    { render: [{ type: 'element', tag: 'a', css: '& p { color: red; }' }] },
    'render.0.css',
  ],
  ['children without saying so', { render: [{ type: 'inside' }] }, 'render.0'],
  [
    'a plugin that it does not use',
    { render: [{ type: 'used', uses: 'row', props: {} }] },
    'render.0.uses',
  ],
  [
    'a used plugin without a prop that it needs',
    { uses: { row }, render: [{ type: 'used', uses: 'row', props: {} }] },
    'render.0.props.label',
  ],
  [
    'an unknown prop in one of a used plugin',
    {
      uses: { row },
      render: [
        {
          type: 'used',
          uses: 'row',
          props: { label: { type: 'value', path: ['x'] } },
        },
      ],
    },
    'render.0.props.label',
  ],
  [
    'css for a part that a used plugin does not have',
    {
      uses: { row },
      render: [
        {
          type: 'used',
          uses: 'row',
          props: { label: 'x' },
          css: { icon: 'gap: 0;' },
        },
      ],
    },
    'render.0.css.icon',
  ],
  [
    'parts of its own next to what it draws',
    { parts: ['root'], render: () => 'Hi' },
    'parts',
  ],
])('refuses %s', (_case, fields, property) => {
  let refused: unknown;

  try {
    loadPlugin({ ...base, ...fields });
  } catch (error) {
    refused = error;
  }

  expect(refused).toMatchObject({
    context: { property: expect.stringContaining(property) },
  });
});

it('checks what it is made of by its types', () => {
  definePlugin({
    type: 'ui',
    name: 'Typed',
    uses: { row },
    props: {
      label: z.string(),
      count: z.number(),
      size: z.enum(['small', 'large']),
      onPress: doneBy(),
    },
    render: ({ html, row, props }) => {
      // @ts-expect-error It takes a text.
      row({ label: props.count });
      // @ts-expect-error It has no css for `large`.
      match(props.size, { small: 'gap: 0;' });
      // @ts-expect-error There is no such size.
      match(props.size, { small: '', large: '', huge: '' });
      // @ts-expect-error An element is no css.
      html.span({ css: when(props.label, html.span({ part: 'a' })) });
      // @ts-expect-error It does an action.
      html.button({ onClick: props.label });
      // @ts-expect-error There is no such prop.
      html.span({ children: props.title });

      return row({ label: props.label, onPress: props.onPress });
    },
  });
});

it('tells the items of a list apart by a key', () => {
  const list = definePlugin({
    type: 'ui',
    name: 'List',
    props: { items: z.array(z.string()) },
    render: ({ html, props }) => [
      each(
        props.items,
        (item) => html.span({ children: item }),
        (item) => item,
      ),
      each(props.items, (item) => html.span({ children: item })),
    ],
  });
  const { nodes } = drawUi(list, {
    props: { items: ['a', 'b'] },
    css: {},
    given: {},
  });

  expect(
    nodes.map((node) => typeof node === 'object' && 'key' in node),
  ).toEqual([true, true, false, false]);
  expect(
    new Set(nodes.slice(0, 2).map((node) => JSON.stringify(node))).size,
  ).toBe(2);
});

it('joins CSS of several plugins that is long together', () => {
  const box = definePlugin({
    type: 'ui',
    name: 'Box',
    render: ({ html }) => html.div({ part: 'root' }),
  });
  const css = 'color: red;'.repeat(300);
  const card = definePlugin({
    type: 'ui',
    name: 'Card',
    uses: { box },
    render: ({ box }) => box({ css: { root: css } }),
  });

  expect(() =>
    drawUi(card, { props: {}, css: { root: css }, given: {} }),
  ).not.toThrow();
});

it('labels only a control that code names', () => {
  const label = definePlugin({
    type: 'ui',
    name: 'Label',
    props: { controlId: z.string().default('delete') },
    render: ({ html, props }) => html.label({ htmlFor: props.controlId }),
  });
  const field = definePlugin({
    type: 'ui',
    name: 'Field',
    uses: { label },
    props: { controlId: z.string().optional() },
    render: ({ label, props }) =>
      when(props.controlId, (controlId) => label({ controlId })),
  });
  const screen = definePlugin({
    type: 'ui',
    name: 'Screen',
    uses: { label },
    render: ({ label }) => label({ controlId: 'delete' }),
  });
  const page = definePlugin({
    type: 'feature',
    name: 'Page',
    uses: { label },
    placeholders: { main: { label: 'Main', accepts: view() } },
  });

  function labelled(plugin: UiPlugin, given = {}) {
    const [node] = draw(plugin, given).nodes;

    return typeof node === 'object' && node.type === 'used'
      ? drawUi(label, node.view).nodes
      : [node];
  }

  const named = [{ attributes: { htmlFor: 'title' } }];

  expect(labelled(label, { controlId: 'title' })).toMatchObject(named);
  expect(labelled(field, { controlId: 'title' })).toMatchObject(named);
  // One from a default, a definition or a view could be of anything.
  expect(labelled(label)[0]).toHaveProperty('attributes', {});
  expect(labelled(screen)[0]).toHaveProperty('attributes', {});
  expect(
    drawUi(
      label,
      resolveView(page, {
        type: 'component',
        component: { uses: 'label', name: 'component' },
        props: { controlId: 'delete' },
      }),
    ).nodes[0],
  ).toHaveProperty('attributes', {});
  expect(() =>
    definePlugin({
      type: 'ui',
      name: 'Trap',
      render: ({ html }) => html.label({ htmlFor: 'delete' }),
    }),
  ).toThrow('htmlFor');
});

it('refuses what only a wrong definition can have', () => {
  const box = definePlugin({
    type: 'ui',
    name: 'Box',
    render: ({ html }) => html.div(),
  });

  expect(() =>
    // @ts-expect-error: `render` gets something else by this name.
    definePlugin({ type: 'ui', name: 'Card', uses: { html: box } }),
  ).toThrow('uses');
  expect(() =>
    definePlugin({
      type: 'ui',
      name: 'Line',
      // @ts-expect-error: a line has nothing in it.
      render: ({ html }) => html.hr({ children: 'Text' }),
    }),
  ).toThrow('render');
  expect(() =>
    definePlugin({
      type: 'ui',
      name: 'Name',
      props: { user: z.object({ name: z.string() }).optional() },
      uses: {
        text: definePlugin({
          type: 'ui',
          name: 'Text',
          props: { label: z.string() },
          render: ({ props }) => props.label,
        }),
      },
      // @ts-expect-error: there is no name without a user.
      render: ({ text, props }) => text({ label: props.user.name }),
    }),
  ).not.toThrow();
});

it('takes a component that lacks only what the other one gives', () => {
  const link = definePlugin({
    type: 'feature',
    name: 'Link',
    components: { link: { props: { item: view({ onPress: doneBy() }) } } },
  });

  expect(() =>
    definePlugin({
      type: 'feature',
      name: 'Theme',
      uses: { link, row },
      actions: {
        open: { label: 'Open', input: z.strictObject({ id: z.string() }) },
      },
      contributes: ({ link, row }, own) => {
        expect(link.link({ item: row.with({ label: 'Theme' }) }).props).toEqual(
          {
            item: {
              type: 'component',
              component: { uses: 'row', name: 'component' },
              props: { label: 'Theme' },
              partial: true,
            },
          },
        );
        // @ts-expect-error: nobody gives the label.
        link.link({ item: row.with({}) });
        // @ts-expect-error: it has no such prop.
        expect(() => row.with({ title: 'Theme' })).toThrow();
        // @ts-expect-error: the ID is a text.
        expect(() => own.open.with({ id: 1 })).toThrow();

        return [];
      },
    }),
  ).not.toThrow();
});

it('passes on a value that can be missing, once it is there', () => {
  const note = definePlugin({
    type: 'ui',
    name: 'Note',
    props: { content: z.string() },
    render: ({ html, props }) => html.p({ children: props.content }),
  });
  const field = definePlugin({
    type: 'ui',
    name: 'Field',
    uses: { note },
    props: { hint: z.string().optional() },
    render: ({ note, props }) => [
      when(props.hint, (hint) => note({ content: hint })),
      when(
        props.hint,
        // @ts-expect-error -- A note needs a text, and this can be missing.
        note({ content: props.hint }),
      ),
    ],
  });

  expect(draw(field).nodes).toEqual([]);
  expect(draw(field, { hint: 'Short' }).nodes).toMatchObject([
    { type: 'used', view: { props: { content: 'Short' } } },
    { type: 'used' },
  ]);
});

it('takes data attributes only when the plugin says so', () => {
  const link = definePlugin({
    type: 'ui',
    name: 'Link',
    dataAttributes: true,
    props: { label: z.string() },
    render: ({ html, props }) =>
      html.a({
        'data-kind': 'link',
        children: html.span({ children: props.label }),
      }),
  });
  const menuLink = definePlugin({
    type: 'ui',
    name: 'Menu link',
    dataAttributes: true,
    uses: { link },
    render: ({ link }) => link({ label: 'Theme' }),
  });
  const given = { 'data-id': 'theme', 'data-open': true, 'data-kind': 'other' };

  // They go on the element around everything, where its own ones win.
  expect(draw(link, { ...given, label: 'Theme' }).nodes).toEqual([
    {
      type: 'element',
      tag: 'a',
      attributes: {
        rel: 'noopener',
        'data-id': 'theme',
        'data-open': 'true',
        'data-kind': 'link',
      },
      className: '',
      children: [
        expect.objectContaining({ tag: 'span', attributes: {} }) as unknown,
      ],
    },
  ]);
  expect(draw(menuLink, given).nodes).toEqual([
    expect.objectContaining({
      view: expect.objectContaining({ dataAttributes: given }) as unknown,
    }) as unknown,
  ]);
  expect(() => draw(row, { label: 'Theme', 'data-id': 'theme' })).toThrow(
    'data-id',
  );
  expect(() => draw(link, { label: 'Theme', 'data-id': {} })).toThrow(
    'data-id',
  );

  // A host gives them to a view that a plugin placed, whatever it placed.
  const bar = definePlugin({
    type: 'feature',
    name: 'Bar',
    placeholders: {
      items: { label: 'Items', accepts: z.strictObject({ view: view({}) }) },
    },
  });
  const menu = definePlugin({
    type: 'feature',
    name: 'Menu',
    uses: { bar, link },
    contributes: ({ bar, link }) => [
      bar.items.add({ key: 'theme', view: link({ label: 'Theme' }) }),
    ],
  });
  const [item] = contributionsTo(menu, bar, 'items');
  const { props, dataAttributes } = resolveView(menu, item!.value.view, {
    'data-id': 'theme',
    label: 'Other',
  });

  expect([props, dataAttributes]).toEqual([
    { label: 'Theme' },
    { 'data-id': 'theme' },
  ]);
});
