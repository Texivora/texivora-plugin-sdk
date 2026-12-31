import { z } from 'zod';
import { doesAction } from './capability.js';
import {
  componentSchema,
  drawsView,
  type ResolvedView,
  resolveComponent,
} from './components.js';
import { type UsedUi, usesUiSchema } from './contributions.js';
import { joinCss, type PartStyle, partStyle } from './css.js';
import { pluginEditsSchema } from './edits.js';
import { uiPart } from './find.js';
import {
  html,
  isVoidTag,
  nodeSchema,
  propsFor,
  toData,
  type UiCss,
  type UiNode,
  usedBy,
  type ValueRef,
} from './html.js';
import { pluginBaseSchema, refuseGallery } from './plugin-base.js';
import { partError } from './plugin-errors.js';
import { RefusedContribution, refuse } from './refusal.js';
import { isRecord, issuePath } from './utils.js';

const uiFieldsSchema = componentSchema.omit({ internal: true });

/** What a `ui` plugin declares: what it takes, and what it is made of. */
// An interface, because a plugin can use plugins and a type cannot name itself.
export interface UiFields extends z.infer<typeof uiFieldsSchema> {
  /** The `ui` plugins that it is made of, by names of its own. */
  uses?: UsedUi | undefined;
  /** What it draws. Without it, code does, with `defineView`. */
  render?: readonly UiNode[] | undefined;
}

const uiBaseSchema = pluginBaseSchema.extend({
  type: z.literal('ui'),
  /** What `withEdits` lets change. Without it, nothing can. */
  edits: pluginEditsSchema.readonly().optional(),
});

/** A plugin that is one component: any, or exactly what it was defined with. */
export type UiPlugin<Ui extends UiFields = UiFields> = z.infer<
  typeof uiBaseSchema
> &
  Ui;

const uiSchema = uiBaseSchema.extend({
  ...uiFieldsSchema.shape,
  uses: usesUiSchema.optional(),
  // Checked with the props and the plugins that it can use, once those are.
  render: z.unknown().optional(),
});

type Path = readonly (string | number)[];

function isRef(value: unknown): value is ValueRef {
  return (
    isRecord(value) && value['type'] === 'value' && Array.isArray(value['path'])
  );
}

const safeAddress = /^(?:https?:|mailto:|tel:|[/?#]|\.{1,2}\/|$)/i;

/** Of the host's own site, however a browser reads slashes and spaces. */
const ownAddress = /^(?:\/(?!\/)|\.{1,2}\/)[^\\\s\p{Cc}]*$/u;

/** What the attributes with an address can have. */
const addresses: Readonly<Record<string, RegExp>> = {
  // It leads somewhere, and runs nothing.
  href: safeAddress,
  // It loads by itself, so nobody else may learn that it does.
  src: ownAddress,
};

/** Whether an attribute can have a value. Most take any. */
function isAllowed(name: string, value: unknown) {
  const allowed = Object.hasOwn(addresses, name) ? addresses[name] : undefined;

  return !allowed || (typeof value === 'string' && allowed.test(value));
}

type Choice<Item> =
  | { type: 'when'; children: Item[]; otherwise?: Item[] | undefined }
  | { type: 'match'; cases: Record<string, Item[]> };

/** Everything that a choice can give. */
function insideOf<Item>(choice: Choice<Item>): Item[][] {
  return choice.type === 'when'
    ? [choice.children, choice.otherwise ?? []]
    : Object.values(choice.cases);
}

/** What a choice gives for a value. */
function chosen<Item>(choice: Choice<Item>, value: unknown): Item[] {
  if (choice.type === 'when') {
    return isThere(value) ? choice.children : (choice.otherwise ?? []);
  }

  return typeof value === 'string' && Object.hasOwn(choice.cases, value)
    ? choice.cases[value]!
    : [];
}

/** Finds the parts of what a plugin draws, and refuses what it can't draw. */
function checkNodes(plugin: UiPlugin, all: readonly UiNode[]) {
  const { props = {}, uses = {} } = plugin;
  const parts = new Set<string>();

  function isPropWith(
    { item, path }: ValueRef,
    is: (schema: object) => boolean,
  ) {
    const [name] = path;

    return (
      item === undefined &&
      path.length === 1 &&
      name !== undefined &&
      Object.hasOwn(props, name) &&
      is(props[name]!)
    );
  }

  const isAction = (ref: ValueRef) => isPropWith(ref, doesAction);

  function checkRef(ref: ValueRef, depth: number, at: Path) {
    const { item, path } = ref;
    const [name] = path;
    const isKnown =
      item === undefined
        ? name !== undefined && Object.hasOwn(props, name)
        : item < depth;

    if (!isKnown || isAction(ref) || isPropWith(ref, drawsView)) {
      refuse(...at);
    }
  }

  function checkChoice(
    { type, value }: Pick<Choice<unknown>, 'type'> & { value: ValueRef },
    depth: number,
    at: Path,
  ) {
    // Whether there is an action or a component can be asked too.
    if (
      type === 'match' ||
      !(isAction(value) || isPropWith(value, drawsView))
    ) {
      checkRef(value, depth, at);
    }
  }

  function checkCss(css: UiCss, depth: number, at: Path): void {
    for (const item of [css].flat()) {
      if (typeof item === 'string') {
        if (!partStyle(item)) {
          refuse(...at);
        }

        continue;
      }

      checkChoice(item, depth, at);

      for (const inside of insideOf(item)) {
        checkCss(inside, depth, at);
      }
    }
  }

  function checkUsed(
    node: Extract<UiNode, { type: 'used' }>,
    { depth, isTop, at }: { depth: number; isTop: boolean; at: Path },
  ) {
    const used = Object.hasOwn(uses, node.uses) ? uses[node.uses] : undefined;

    if (!used || (node.children && !used.children)) {
      return refuse(...at, used ? 'children' : 'uses');
    }

    const { props: takes = {}, parts: has = [] } = used;
    const unknown = Object.keys(node.props).find(
      (name) => !Object.hasOwn(takes, name),
    );

    if (unknown !== undefined) {
      return refuse(...at, 'props', unknown);
    }

    for (const [name, schema] of Object.entries(takes)) {
      const { [name]: value } = node.props;
      const isAbsent = value === undefined;

      if (isRef(value) && (doesAction(schema) || drawsView(schema))) {
        if (!isPropWith(value, doesAction(schema) ? doesAction : drawsView)) {
          refuse(...at, 'props', name);
        }
      } else if (refsIn(value).length > 0) {
        for (const ref of refsIn(value)) {
          checkRef(ref, depth, [...at, 'props', name]);
        }
      } else {
        const result = schema['~standard'].validate(value);

        if (result instanceof Promise) {
          // It is refused either way, so nobody hears how it ends.
          result.catch(() => undefined);
        }

        // An action is no plain data, so it has to be one that is given.
        if (
          result instanceof Promise ||
          result.issues ||
          ((doesAction(schema) || drawsView(schema)) && !isAbsent)
        ) {
          refuse(...at, 'props', name);
        }
      }
    }

    for (const [part, css] of Object.entries(node.css ?? {})) {
      if (!has.includes(part)) {
        refuse(...at, 'css', part);
      }

      checkCss(css, depth, [...at, 'css', part]);
    }

    if (node.part !== undefined) {
      if (!has.includes('root')) {
        refuse(...at, 'part');
      }

      parts.add(node.part);
    } else if (isTop) {
      // It is all that there is, so its parts are the parts of this one.
      for (const part of has) {
        parts.add(part);
      }
    }
  }

  function check(
    nodes: readonly UiNode[],
    depth: number,
    isTop: boolean,
    at: Path,
  ) {
    for (const [index, node] of nodes.entries()) {
      const here = [...at, index];

      if (typeof node !== 'object') {
        continue;
      }

      switch (node.type) {
        case 'value':
          checkRef(node, depth, here);
          break;

        case 'inside':
          if (!plugin.children) {
            refuse(...here);
          }

          break;

        case 'when':
        case 'match':
          checkChoice(node, depth, here);
          insideOf(node).forEach((inside) =>
            check(inside, depth, isTop && inside.length === 1, here),
          );
          break;

        case 'each':
          checkRef(node.items, depth, here);

          if (node.key) {
            checkRef(node.key, depth + 1, here);
          }

          check(node.children, depth + 1, false, here);
          break;

        case 'used':
          checkUsed(node, { depth, isTop, at: here });
          check(node.children ?? [], depth, false, here);
          break;

        case 'element': {
          for (const [name, value] of Object.entries(node.attributes ?? {})) {
            if (name === 'htmlFor' && !isWholeProp(value)) {
              refuse(...here, name);
            } else if (isRef(value)) {
              checkRef(value, depth, [...here, name]);
            } else if (!isAllowed(name, value)) {
              refuse(...here, name);
            }
          }

          if (node.css !== undefined) {
            checkCss(node.css, depth, [...here, 'css']);
          }

          if (node.onClick && !isAction(node.onClick)) {
            refuse(...here, 'onClick');
          }

          if (node.part !== undefined) {
            parts.add(node.part);
          }

          if (isVoidTag(node.tag) && node.children) {
            refuse(...here, 'children');
          }

          check(node.children ?? [], depth, false, here);
        }
      }
    }
  }

  check(all, 0, all.length === 1, ['render']);

  return [...parts];
}

/** Every value that is only known when it is drawn, at any depth. */
function refsIn(value: unknown): ValueRef[] {
  if (isRef(value)) {
    return [value];
  }

  return typeof value === 'object' && value !== null
    ? Object.values(value).flatMap(refsIn)
    : [];
}

/** What `render` draws, as plain data. */
function readRender(
  render: unknown,
  { props = {}, uses = {}, children }: UiPlugin,
) {
  const drawn =
    typeof render === 'function'
      ? render({
          ...Object.fromEntries(
            Object.keys(uses).map((name) => [name, usedBy(name)]),
          ),
          html,
          props: propsFor(Object.keys(props)),
          ...(children && { children: { type: 'inside' } }),
        })
      : render;
  const nodes = z
    .array(nodeSchema)
    .safeParse([toData(drawn)].flat().filter((node) => node !== undefined));

  return nodes.success
    ? nodes.data
    : refuse('render', ...issuePath(nodes.error.issues[0]));
}

export const uiPluginSchema = uiSchema
  .superRefine(refuseGallery)
  .transform(({ render, ...ui }, context): UiPlugin => {
    if (render === undefined) {
      return ui;
    }

    // What it draws says which parts it has.
    if (typeof render === 'function' && ui.parts) {
      context.addIssue({ code: 'custom', path: ['parts'] });

      return z.NEVER;
    }

    try {
      const nodes = readRender(render, ui);
      const parts = checkNodes(ui, nodes);
      // In data from elsewhere, these can be of what it drew before.
      const { parts: _, ...others } = ui;

      return { ...others, render: nodes, ...(parts.length > 0 && { parts }) };
    } catch (error) {
      if (!(error instanceof RefusedContribution)) {
        throw error;
      }

      context.addIssue({ code: 'custom', path: [...error.path] });

      return z.NEVER;
    }
  });

/** Something to put on the page. */
export type DrawnNode =
  | string
  | {
      type: 'element';
      tag: string;
      attributes: Readonly<Record<string, string | number | boolean>>;
      className: string;
      onClick?: () => unknown;
      /** Tells it apart from the other items of its list. */
      key?: string;
      children: readonly DrawnNode[];
    }
  | {
      type: 'used';
      view: ResolvedView;
      key?: string;
      children: readonly DrawnNode[];
    }
  | { type: 'inside' };

/** What a `ui` plugin with a `render` puts on the page, and the CSS for it. */
export interface DrawnUi {
  nodes: readonly DrawnNode[];
  styles: readonly PartStyle[];
}

/** Whether it is all of a prop, and not something in it or an item of a list. */
function isWholeProp(value: unknown): value is ValueRef {
  return isRef(value) && value.item === undefined && value.path.length === 1;
}

function isThere(value: unknown) {
  return (
    value !== undefined &&
    value !== null &&
    value !== false &&
    value !== '' &&
    !(Array.isArray(value) && value.length === 0)
  );
}

/** Fills in what a plugin draws with the props and the CSS that it gets. */
export function drawUi(
  plugin: UiPlugin,
  {
    props,
    css,
    given,
    dataAttributes = {},
  }: Pick<ResolvedView, 'props' | 'css' | 'given'> &
    Partial<Pick<ResolvedView, 'dataAttributes'>>,
): DrawnUi {
  const styles = new Map<string, PartStyle>();

  function fail(property: string): never {
    throw partError(plugin, uiPart, { step: 'drawing', property });
  }

  function valueOf({ item, path }: ValueRef, items: readonly unknown[]) {
    return path.reduce<unknown>(
      (value, name) =>
        typeof value === 'object' &&
        value !== null &&
        Object.hasOwn(value, name)
          ? (value as Record<string, unknown>)[name]
          : undefined,
      item === undefined ? props : items[item],
    );
  }

  function filled(value: unknown, items: readonly unknown[]): unknown {
    if (isRef(value)) {
      return valueOf(value, items);
    }

    if (Array.isArray(value)) {
      return value.map((one) => filled(one, items));
    }

    return isRecord(value)
      ? Object.fromEntries(
          Object.entries(value).map(([name, one]) => [
            name,
            filled(one, items),
          ]),
        )
      : value;
  }

  /** What code gave for a value, and nothing for one that is only data. */
  function givenBy(value: unknown) {
    return isWholeProp(value) && Object.hasOwn(given, value.path[0]!)
      ? given[value.path[0]!]
      : undefined;
  }

  function textOf(value: unknown): DrawnNode[] {
    switch (typeof value) {
      case 'string':
        return value ? [value] : [];
      case 'number':
        return [String(value)];
      case 'undefined':
        return [];
      default:
        return value === null ? [] : fail('children');
    }
  }

  /** Its CSS in one text, with what depends on a value filled in. */
  function cssOf(css: UiCss | undefined, items: readonly unknown[]): string {
    return joinCss(
      [css]
        .flat()
        .map((item) =>
          typeof item === 'object'
            ? cssOf(chosen(item, valueOf(item.value, items)), items)
            : item,
        ),
    );
  }

  function classOf(part: string | undefined, own: string) {
    const joined = joinCss([own, part === undefined ? undefined : css[part]]);
    const style = joined ? partStyle(joined) : undefined;

    if (joined && !style) {
      return fail(`css.${part}`);
    }

    if (style) {
      styles.set(style.className, style);
    }

    return style?.className ?? '';
  }

  function attributesOf(
    { tag, attributes = {} }: Extract<UiNode, { type: 'element' }>,
    items: readonly unknown[],
    isTop: boolean,
  ) {
    const given = Object.entries({
      ...(isTop && dataAttributes),
      ...attributes,
    }).flatMap(([name, attribute]): [string, string | number | boolean][] => {
      const value =
        name === 'htmlFor' ? givenBy(attribute) : filled(attribute, items);

      switch (typeof value) {
        case 'boolean':
          if (Object.hasOwn(addresses, name)) {
            return [];
          }

          // The page has the word for these, and only the name for others.
          return [[name, /^(?:aria|data)-/.test(name) ? `${value}` : value]];
        case 'string':
        case 'number':
          return isAllowed(name, value) ? [[name, value]] : [];
        case 'undefined':
          return [];
        default:
          return fail(name);
      }
    });

    return {
      ...(tag === 'button' && { type: 'button' }),
      ...(tag === 'a' && { rel: 'noopener' }),
      // Without words for it, an image only decorates.
      ...(tag === 'img' && { alt: '' }),
      ...Object.fromEntries(given),
    };
  }

  function usedView(
    node: Extract<UiNode, { type: 'used' }>,
    items: readonly unknown[],
    isTop: boolean,
  ) {
    const used = plugin.uses?.[node.uses] ?? fail('uses');

    const givenTo = (part: string) => {
      if (node.part !== undefined) {
        return part === 'root' ? css[node.part] : undefined;
      }

      return isTop ? css[part] : undefined;
    };

    const view = resolveComponent(used, uiPart, {
      ...(filled(node.props, items) as Record<string, unknown>),
      css: Object.fromEntries(
        (used.parts ?? []).map((part) => [
          part,
          [cssOf(node.css?.[part], items), givenTo(part)],
        ]),
      ),
    });

    return {
      ...view,
      // It is all that this one draws, so what was given to this one is for it.
      ...(isTop && used.dataAttributes && { dataAttributes }),
      given: Object.fromEntries(
        Object.entries(node.props)
          .map(([name, value]) => [name, givenBy(value)])
          .filter(([, value]) => value !== undefined),
      ),
    };
  }

  /** Several lists, and lists in lists, can be beside each other. */
  function withKey(node: DrawnNode, key: readonly unknown[]): DrawnNode {
    return typeof node === 'object' && node.type !== 'inside'
      ? { ...node, key: [...key, node.key].join(':') }
      : node;
  }

  function draw(
    nodes: readonly UiNode[],
    items: readonly unknown[],
    isTop: boolean,
  ): DrawnNode[] {
    return nodes.flatMap((node, index): DrawnNode[] => {
      if (typeof node !== 'object') {
        return textOf(node);
      }

      switch (node.type) {
        case 'value':
          return textOf(valueOf(node, items));
        case 'inside':
          return [node];
        case 'when':

        case 'match': {
          const inside = chosen(node, valueOf(node.value, items));

          return draw(inside, items, isTop && inside.length === 1);
        }

        case 'each': {
          const list = valueOf(node.items, items) ?? [];

          return Array.isArray(list)
            ? list.flatMap((item) => {
                const inside = [...items, item];
                const drawn = draw(node.children, inside, false);
                const key = node.key && valueOf(node.key, inside);

                return key === undefined
                  ? drawn
                  : drawn.map((one, at) => withKey(one, [index, key, at]));
              })
            : fail('each');
        }

        case 'used':
          return [
            {
              type: 'used',
              view: usedView(node, items, isTop),
              children: draw(node.children ?? [], items, false),
            },
          ];

        case 'element': {
          const onClick = node.onClick && valueOf(node.onClick, items);

          return [
            {
              type: 'element',
              tag: node.tag,
              attributes: attributesOf(node, items, isTop),
              className: classOf(node.part, cssOf(node.css, items)),
              ...(typeof onClick === 'function' && {
                onClick: onClick as () => unknown,
              }),
              children: draw(node.children ?? [], items, false),
            },
          ];
        }
      }
    });
  }

  const { render = [] } = plugin;
  const nodes = draw(render, [], render.length === 1);

  return { nodes, styles: [...styles.values()] };
}
