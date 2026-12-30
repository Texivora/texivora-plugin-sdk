import {
  type DrawnNode,
  drawUi,
  InvalidViewError,
  isSamePlugin,
  type PartStyle,
  type ResolvedView,
  type UiPlugin,
} from '@texivora/plugin-sdk';
import { createElement, type ReactNode } from 'react';
import { DrawnPluginContext, useHost } from './host-context.js';

export interface ResolvedComponentProps {
  view: ResolvedView;
  children?: ReactNode;
}

/** React puts each one in the head, once for the whole page. */
export function PartStyles({ styles }: { styles: readonly PartStyle[] }) {
  return styles.map(({ className, css }) => (
    <style key={className} href={className} precedence='plugins'>
      {css}
    </style>
  ));
}

function toReact(node: DrawnNode, children: ReactNode): ReactNode {
  if (typeof node === 'string') {
    return node;
  }

  if (node.type === 'inside') {
    return children;
  }

  const inside = node.children.map((child) => toReact(child, children));

  // Only the items of a list can change places, and those can have a key.
  const { key } = node;

  if (node.type === 'used') {
    return createElement(
      ResolvedComponent,
      { key, view: node.view },
      // A view can ask whether there is something inside.
      ...inside,
    );
  }

  const { tag, attributes, className, onClick } = node;

  return createElement(
    tag,
    { key, ...attributes, ...(className && { className }), onClick },
    ...inside,
  );
}

/** Draws what the `render` of a `ui` plugin says. */
function DrawnUi({
  plugin,
  view,
  children,
}: ResolvedComponentProps & { plugin: UiPlugin }) {
  const { nodes, styles } = drawUi(plugin, view);

  return (
    <>
      <PartStyles styles={styles} />
      {createElement(
        DrawnPluginContext,
        { value: plugin },
        ...nodes.map((node) => toReact(node, children)),
      )}
    </>
  );
}

/** Draws a component of any plugin: from its `render`, or with its views. */
export function ResolvedComponent({ view, children }: ResolvedComponentProps) {
  const { plugins } = useHost();
  const { owner } = view;

  if (owner.type === 'ui' && owner.render) {
    return (
      <DrawnUi plugin={owner} view={view}>
        {children}
      </DrawnUi>
    );
  }

  const hosted = plugins.find((known) => isSamePlugin(known.plugin, owner));

  if (!hosted?.View) {
    throw new InvalidViewError({ property: 'component' });
  }

  return <hosted.View view={view}>{children}</hosted.View>;
}
