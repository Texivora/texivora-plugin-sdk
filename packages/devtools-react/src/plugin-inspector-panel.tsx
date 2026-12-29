import type {
  InspectedCall,
  PluginInspector,
} from '@texivora/plugin-sdk-devtools';
import {
  type ComponentProps,
  type ReactNode,
  useSyncExternalStore,
} from 'react';

export interface PluginInspectorPanelProps extends ComponentProps<'div'> {
  inspector: PluginInspector;
}

const failed = { color: '#ef4444' };
const cell = { padding: '4px 16px 4px 0', textAlign: 'left' } as const;

function Table({
  title,
  columns,
  rows,
  empty,
}: {
  title: string;
  columns: readonly string[];
  rows: readonly { id: number; cells: readonly ReactNode[] }[];
  empty: string;
}) {
  return (
    <section>
      <h3 style={{ margin: '0 0 4px', fontSize: 14 }}>
        {title} ({rows.length})
      </h3>
      {rows.length === 0 ? (
        <p style={{ margin: 0, opacity: 0.7 }}>{empty}</p>
      ) : (
        <table style={{ borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column} style={{ ...cell, opacity: 0.7 }}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ id, cells }) => (
              <tr key={id}>
                {columns.map((column, index) => (
                  <td key={column} style={{ ...cell, verticalAlign: 'top' }}>
                    {cells[index]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function resultOf({ state, duration, error }: InspectedCall) {
  switch (state) {
    case 'running':
      return 'Running';
    case 'done':
      return `Done in ${duration} ms`;
    case 'failed':
      return (
        <span style={failed}>
          Failed after {duration} ms: {error}
        </span>
      );
  }
}

/** The plugins on the page and what they do. Mount it during development. */
export function PluginInspectorPanel({
  inspector,
  style,
  children,
  ...props
}: PluginInspectorPanelProps) {
  const { plugins, placeholders, views, calls } = useSyncExternalStore(
    inspector.subscribe,
    inspector.getSnapshot,
    inspector.getSnapshot,
  );

  return (
    <div
      style={{
        display: 'grid',
        gap: 24,
        padding: 16,
        fontSize: 13,
        ...style,
      }}
      {...props}
    >
      <p style={{ margin: 0 }}>
        {plugins.length > 0
          ? `On this page: ${plugins.join(', ')}`
          : 'No plugins on this page.'}
      </p>
      <Table
        title='Placeholders'
        columns={['Placeholder', 'Filled by']}
        empty='None on this page.'
        rows={placeholders.map(({ id, owner, name, contributions }) => ({
          id,
          cells: [
            `${owner}: ${name}`,
            contributions
              .map(({ plugin, key }) => `${plugin} (${key})`)
              .join(', ') || 'Empty',
          ],
        }))}
      />
      <Table
        title='Components'
        columns={['Component', 'Put there by', 'State']}
        empty='None on this page.'
        rows={views.map(({ id, plugin, owner, component, error }) => ({
          id,
          cells: [
            `${owner}: ${component}`,
            plugin,
            error === undefined ? (
              'Drawn'
            ) : (
              <span style={failed}>Failed: {error}</span>
            ),
          ],
        }))}
      />
      <Table
        title='Queries and actions'
        columns={['Name', 'Kind', 'Asked by', 'Result']}
        empty='None ran yet.'
        rows={calls.map((call) => ({
          id: call.id,
          cells: [
            `${call.plugin}: ${call.name}`,
            call.kind,
            call.caller ?? 'The app',
            resultOf(call),
          ],
        }))}
      />
      {calls.length > 0 && (
        <button
          type='button'
          style={{ justifySelf: 'start' }}
          onClick={() => inspector.clearCalls()}
        >
          Clear queries and actions
        </button>
      )}
      {children}
    </div>
  );
}
