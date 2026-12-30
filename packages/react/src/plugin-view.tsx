import {
  type FeaturePlugin,
  type ObservedView,
  pluginErrorFrom,
  type ResolvedView,
  resolveView,
  type UsablePlugin,
  type View,
} from '@texivora/plugin-sdk';
import {
  Component,
  type ComponentType,
  type ReactNode,
  Suspense,
  useEffect,
  useMemo,
} from 'react';
import { type PluginHostOptions, useHost } from './host-context.js';
import { ResolvedComponent } from './resolved-component.js';
import { runWith } from './run-with.js';

export interface PluginViewProps {
  /** The plugin that contributed the view. */
  plugin: FeaturePlugin;
  view: View;
  /** What the placeholder gives. The component gets only what it takes. */
  props?: Readonly<Record<string, unknown>> | undefined;
  /** Shown while the plugin's views load. */
  loading?: ReactNode;
  /** Shown when it cannot be drawn. */
  failed?: ReactNode;
}

function hasComponent(owner: UsablePlugin, name: string) {
  // A `ui` plugin is one component itself.
  return owner.type === 'ui' || Object.hasOwn(owner.components ?? {}, name);
}

/** What went wrong, as an error of the component if there is one. */
function drawingError(
  plugin: FeaturePlugin,
  { component: { uses, name } }: View,
  error: unknown,
) {
  const owner = uses === undefined ? plugin : plugin.uses?.[uses];

  return owner && hasComponent(owner, name)
    ? pluginErrorFrom(owner, name, error)
    : error;
}

function ObserveView({ plugin, view, failure }: ObservedView) {
  const { observer } = useHost();

  useEffect(
    () =>
      observer?.view({
        plugin,
        view,
        failure: failure && {
          error: drawingError(plugin, view, failure.error),
        },
      }),
    [observer, plugin, view, failure],
  );

  return null;
}

/**
 * What draws a view that another component has as a prop. It is the same one
 * each time, as React would otherwise start it over.
 */
function componentFor(caller: FeaturePlugin, view: View) {
  const known = given.get(view)?.get(caller);

  if (known) {
    return known;
  }

  function Given(props: Readonly<Record<string, unknown>>) {
    return <Drawn plugin={caller} view={view} props={props} />;
  }

  given.set(view, (given.get(view) ?? new WeakMap()).set(caller, Given));

  return Given;
}

const given = new WeakMap<
  View,
  WeakMap<FeaturePlugin, ComponentType<Readonly<Record<string, unknown>>>>
>();

/** Gives each prop that is an action or another component the code for it. */
function withCode(
  resolved: ResolvedView,
  caller: FeaturePlugin,
  host: PluginHostOptions,
): ResolvedView {
  const views = Object.entries(resolved.views).map(([prop, view]) => [
    prop,
    componentFor(caller, view),
  ]);
  const actions = Object.entries(resolved.actions).map(
    ([prop, { owner, name, input }]) => [
      prop,
      async () => {
        await runWith(host, {
          plugin: owner,
          caller,
          kind: 'action',
          name,
          input,
        });
      },
    ],
  );

  return {
    ...resolved,
    props: {
      ...resolved.props,
      ...Object.fromEntries(actions),
      ...Object.fromEntries(views),
    },
  };
}

function Drawn({ plugin, view, props }: PluginViewProps) {
  const host = useHost();
  const resolved = useMemo(
    () => withCode(resolveView(plugin, view, props), plugin, host),
    [plugin, view, props, host],
  );

  return <ResolvedComponent view={resolved} />;
}

/** Whether both give the same, as a placeholder can make them each time. */
function givesSame(one: PluginViewProps['props'], other: typeof one) {
  const [before, after] = [Object.entries(one ?? {}), other ?? {}];

  return (
    before.length === Object.keys(after).length &&
    before.every(
      ([name, value]) =>
        Object.hasOwn(after, name) && Object.is(value, after[name]),
    )
  );
}

type State = { failure?: { error: unknown } | undefined };

/** Draws one view of a plugin. An error in it stays inside. */
export class PluginView extends Component<PluginViewProps, State> {
  override state: State = {};

  static getDerivedStateFromError(error: unknown): State {
    return { failure: { error } };
  }

  override componentDidUpdate({ plugin, view, props }: PluginViewProps) {
    // Another view, or the same one with something else, may work.
    if (
      this.state.failure &&
      (plugin !== this.props.plugin ||
        view !== this.props.view ||
        !givesSame(props, this.props.props))
    ) {
      this.setState({ failure: undefined });
    }
  }

  override render() {
    const { plugin, view, loading, failed } = this.props;
    const { failure } = this.state;

    return (
      <>
        <ObserveView plugin={plugin} view={view} failure={failure} />
        {failure ? (
          failed
        ) : (
          <Suspense fallback={loading}>
            <Drawn {...this.props} />
          </Suspense>
        )}
      </>
    );
  }
}
