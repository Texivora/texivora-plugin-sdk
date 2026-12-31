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
  type ContextType,
  type ReactNode,
  Suspense,
  use,
  useEffect,
  useMemo,
} from 'react';
import { withGiver } from './given-component.js';
import {
  DrawnPluginContext,
  HostContext,
  type PluginHostOptions,
  TryContext,
  useHost,
  type ViewFailure,
} from './host-context.js';
import { ResolvedComponent } from './resolved-component.js';
import { runWith } from './run-with.js';

export interface PluginViewProps {
  /** The plugin that contributed the view. */
  plugin: FeaturePlugin;
  view: View;
  /** What the placeholder gives. The component gets only what it takes. */
  props?: Readonly<Record<string, unknown>> | undefined;
  /** Shown while the plugin's views load, and until a failed one is tried again. */
  loading?: ReactNode;
  /** Shown when it cannot be drawn. A function gets why, and can start over. */
  failed?: ReactNode | ((failure: FailedView) => ReactNode);
}

/** What `failed` gets of a view that could not be drawn. */
export interface FailedView extends ViewFailure {
  /** Draws it again, and tries as often as the first time. */
  retry(): void;
}

/** How long it waits before it tries again, each time in milliseconds. */
const waits = [100, 400, 1000];
/** After this long, a view worked, and a later error in it is a new one. */
const settledAfter = 10_000;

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
 * What draws a view that another component has as a prop. An error in it is not
 * one of that component. It is the same one each time, as React would otherwise
 * start it over.
 */
function componentFor(caller: FeaturePlugin, view: View) {
  const known = given.get(view)?.get(caller);

  if (known) {
    return known;
  }

  function Given(props: Readonly<Record<string, unknown>>) {
    return <TriedView plugin={caller} view={view} props={props} isPart />;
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
  const giver = use(DrawnPluginContext);
  const resolved = useMemo(
    () =>
      withCode(
        withGiver(resolveView(plugin, view, props), giver),
        plugin,
        host,
      ),
    [plugin, view, props, giver, host],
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

/** Says once that what is beside it has been drawn for a while. */
function Settled({ onSettled }: { onSettled: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onSettled, settledAfter);

    return () => clearTimeout(timer);
  }, [onSettled]);

  return null;
}

/** Without an `attempt`, it is a part of the one around it. */
function Try({
  attempt,
  children,
}: {
  attempt: object | undefined;
  children: ReactNode;
}) {
  const around = use(TryContext);

  return <TryContext value={attempt ?? around}>{children}</TryContext>;
}

type State = {
  failure?: { error: unknown } | undefined;
  /** How often it was tried again since it last worked. */
  retries: number;
  /**
   * Another one each time it is drawn again. A part has none the first time, as
   * React forgets it when it loads before it was ever shown.
   */
  attempt?: object | undefined;
};

type TriedViewProps = PluginViewProps & {
  /** It is inside another view, whose `loading` shows until both load. */
  isPart?: boolean;
};

/** Draws a view, and tries it again when it fails. */
class TriedView extends Component<TriedViewProps, State> {
  static override contextType = HostContext;
  declare context: ContextType<typeof HostContext>;
  override state: State = {
    retries: 0,
    attempt: this.props.isPart ? undefined : {},
  };
  private timer: ReturnType<typeof setTimeout> | undefined;

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { failure: { error } };
  }

  private readonly startOver = () => {
    clearTimeout(this.timer);
    this.setState({ failure: undefined, retries: 0, attempt: {} });
  };

  private readonly settle = () => this.setState({ retries: 0 });

  private describe(error: unknown): ViewFailure {
    const { plugin, view } = this.props;

    return {
      plugin,
      view,
      error: drawingError(plugin, view, error),
      attempts: this.state.retries + 1,
    };
  }

  /** Draws it again a little later, unless that was done often enough. */
  private retryLater() {
    const { retries } = this.state;
    const wait = waits[retries];
    clearTimeout(this.timer);

    if (wait !== undefined) {
      this.timer = setTimeout(
        () =>
          this.setState({
            failure: undefined,
            retries: retries + 1,
            attempt: {},
          }),
        wait,
      );
    }

    return wait !== undefined;
  }

  override componentDidMount() {
    // In strict mode, React unmounts it once, which stopped the timer.
    if (this.state.failure) {
      this.retryLater();
    }
  }

  override componentDidCatch(error: unknown) {
    if (!this.retryLater()) {
      this.context?.onFailure?.(this.describe(error));
    }
  }

  override componentWillUnmount() {
    clearTimeout(this.timer);
  }

  override componentDidUpdate({ plugin, view, props }: PluginViewProps) {
    // Another view, or the same one with something else, may work.
    if (
      this.state.failure &&
      (plugin !== this.props.plugin ||
        view !== this.props.view ||
        !givesSame(props, this.props.props))
    ) {
      this.startOver();
    }
  }

  private renderFailure(error: unknown) {
    const { loading, failed } = this.props;

    if (this.state.retries < waits.length) {
      return loading;
    }

    return typeof failed === 'function'
      ? failed({ ...this.describe(error), retry: this.startOver })
      : failed;
  }

  override render() {
    const { plugin, view, loading, isPart } = this.props;
    const { failure, attempt } = this.state;
    const drawn = (
      <>
        <Drawn {...this.props} />
        <Settled onSettled={this.settle} />
      </>
    );

    return (
      <>
        <ObserveView plugin={plugin} view={view} failure={failure} />
        {failure ? (
          this.renderFailure(failure.error)
        ) : (
          <Try attempt={attempt}>
            {isPart && !attempt ? (
              drawn
            ) : (
              // What is around a part shows by now, and stays.
              <Suspense fallback={loading}>{drawn}</Suspense>
            )}
          </Try>
        )}
      </>
    );
  }
}

/**
 * Draws one view of a plugin. An error in it stays inside. It is tried again
 * three times, and then the host hears of it. The same goes for each view that
 * it was given, on its own.
 */
export function PluginView(props: PluginViewProps) {
  return <TriedView {...props} />;
}
