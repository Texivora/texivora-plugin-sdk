# @texivora/plugin-sdk-react

React bindings for `@texivora/plugin-sdk`. They bring no markup or styles: your application draws everything.

## Show a plugin

`createPluginRenderer` takes one component for each type of section a plugin can have and one for a link to a source, and returns the components that show any plugin with them. Call it once, outside a component.

```tsx
import type { PluginDescription } from '@texivora/plugin-sdk';
import { createPluginRenderer } from '@texivora/plugin-sdk-react';

const { PluginPage, PluginPreview, PluginSources } = createPluginRenderer({
  text: ({ section }) => <p>{section.text}</p>,
  gallery: ({ section, preview }) => (
    <ul>
      {section.items.map(({ icon, label }) => (
        <li key={icon}>{preview ? icon : label}</li>
      ))}
    </ul>
  ),
  facts: ({ section }) => (
    <dl>
      {section.items.map(({ label, value }) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  ),
  source: ({ source }) => (
    <a href={source.url} target='_blank' rel='noreferrer'>
      {source.iconUrl && <img src={source.iconUrl} alt='' width={16} />}
      {source.label}
    </a>
  ),
});

export function PluginDetails({ plugin }: { plugin: PluginDescription }) {
  return (
    <article>
      <h1>{plugin.name}</h1>
      <p>{plugin.description}</p>
      <PluginSources plugin={plugin} />
      <PluginPage plugin={plugin} />
    </article>
  );
}
```

The `plugin` is what `describePlugin` from `@texivora/plugin-sdk` returns. `PluginPage` draws all its sections in order. `PluginPreview` draws only its `preview`, such as on a card, and nothing when it has none. `PluginSources` draws a link to each of its `sources` in order, such as its website and its repository, with nothing around them.

The `source` component gets one `source` and the whole `plugin`. Each other component gets the `section`, the whole `plugin` and `preview`, which is `true` inside `PluginPreview`. TypeScript requires a component for every type of section. A section of a type that the installed version does not know, from a plugin described by a later one, is left out.

To declare the components on their own, use the type `PluginComponents`.

If your components need more than the description, such as the drawings of the icons, extend it and name the type. The plugin you pass and the one your components get then both have it:

```tsx
import type { PluginDescription } from '@texivora/plugin-sdk';
import { createPluginRenderer } from '@texivora/plugin-sdk-react';

interface AppPlugin extends PluginDescription {
  drawings: Record<string, string>;
}

const { PluginPage } = createPluginRenderer<AppPlugin>({
  text: ({ section }) => <p>{section.text}</p>,
  gallery: ({ section, plugin }) => (
    <ul>
      {section.items.map(({ icon, label }) => (
        <li key={icon}>
          <img src={plugin.drawings[icon]} alt={label} />
        </li>
      ))}
    </ul>
  ),
  facts: ({ section }) => <p>{section.items.length} facts</p>,
  source: ({ source }) => <a href={source.url}>{source.label}</a>,
});
```

A gallery names icons and never holds their markup. Check the plugin's icon file yourself before you draw from it.

## Draw the components of a plugin

A plugin's definition says which [components](../plugin-sdk/README.md#draw-something-in-a-placeholder) it has. `defineViews` binds a React component to each one, those it offers and those it keeps to itself. Keep it in a file of its own, so that a server never loads it.

Here `card.ts` has the definition, with nothing to draw in it:

```ts
import { component, definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const card = definePlugin({
  type: 'feature',
  name: 'Card',
  offers: { card: component({ props: { label: z.string() } }) },
});
```

And `views.tsx` draws it:

```tsx
import { defineViews } from '@texivora/plugin-sdk-react';
import { card } from './card.js';

export const cardViews = defineViews(card, {
  card: ({ label }) => <article>{label}</article>,
});
```

The props are typed by the definition. TypeScript reports a missing component, and `defineViews` throws an `InvalidViewsError` when one is missing or unknown.

A [host](#host-plugins) draws them. Both have to import the same `card`, as one that is defined again is another plugin. `View` throws an `InvalidViewError` for a component of another plugin.

The types are `DefinedViews` and `PluginViews`.

## Host plugins

`PluginHost` lets everything inside it draw and use plugins. It takes two things: the `plugins` that the application has, each with the `View` that `defineViews` returned, and `run`, which runs their queries and actions.

Here `workspace.ts` offers a placeholder, and the card fills it:

```ts
import {
  component,
  definePlugin,
  placeholder,
  view,
} from '@texivora/plugin-sdk';
import { z } from 'zod';

export const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  offers: {
    home: placeholder({
      label: 'Home screen',
      accepts: z.strictObject({ view: view() }),
    }),
  },
});

export const card = definePlugin({
  type: 'feature',
  name: 'Card',
  uses: { workspace },
  components: { card: component({ props: { label: z.string() } }) },
  contributes: ({ workspace }, own) => [
    workspace.home.add({ key: 'card', view: own.card({ label: 'Hello' }) }),
  ],
});
```

And the application shows what is in it:

```tsx
import {
  defineViews,
  type PluginCall,
  PluginHost,
  PluginView,
  useContributions,
} from '@texivora/plugin-sdk-react';
import { card, workspace } from './workspace.js';

const { View } = defineViews(card, {
  card: ({ label }) => <article>{label}</article>,
});

const plugins = [{ plugin: workspace }, { plugin: card, View }];

// How the server knows each one, as a name does not identify a plugin.
const ids = new Map<object, string>([
  [workspace, 'workspace'],
  [card, 'card'],
]);

async function run({ plugin, kind, name, input }: PluginCall) {
  const response = await fetch('/api/plugins', {
    method: 'POST',
    body: JSON.stringify({ plugin: ids.get(plugin), kind, name, input }),
  });

  if (!response.ok) {
    throw new Error('The plugin could not be reached.');
  }

  return response.json();
}

function Home() {
  return useContributions(workspace, 'home').map(({ id, plugin, value }) => (
    <PluginView key={id} plugin={plugin} view={value.view} />
  ));
}

export function App() {
  return (
    <PluginHost plugins={plugins} run={run}>
      <Home />
    </PluginHost>
  );
}
```

Create `plugins` and `run` outside the component, or keep them with `useMemo` and `useCallback`. New ones on each render make every view start its queries again.

`useContributions` returns what the plugins put in a placeholder, in the order of `plugins`. Each one has an `id` for React's `key`, the `plugin` that contributed it, and the `key`, `value` and `needs` that it gave. It does not leave anything out, so check `needs` yourself.

`PluginView` draws one view, and an error in it stays inside.

| Prop      | What it is                                                               |
| --------- | ------------------------------------------------------------------------ |
| `plugin`  | The plugin that contributed the view                                     |
| `view`    | The view that it contributed                                             |
| `props`   | What the placeholder gives. The component gets only the ones it takes    |
| `loading` | Shown while the plugin's views load, when its `View` is a `lazy` one     |
| `failed`  | Shown when it cannot be drawn. Without it, there is nothing in its place |

`run` gets the `plugin` that has the query or action, its `kind`, `name` and `input`, and the `caller`: the plugin whose view asks, or `undefined` when the application does. It returns the validated result, such as what the `execute` of [`defineServer`](../plugin-sdk/README.md#features) gave. The server has to decide who can do what, because a browser can send anything.

### Use a query or an action in a view

`usePlugin` gives the queries and actions of a plugin, typed by its definition:

```tsx
import { definePlugin, query } from '@texivora/plugin-sdk';
import { usePlugin } from '@texivora/plugin-sdk-react';
import { useEffect, useState } from 'react';
import { z } from 'zod';

export const core = definePlugin({
  type: 'feature',
  name: 'Core',
  offers: {
    greeting: query({
      label: 'Greet someone',
      input: z.strictObject({ name: z.string() }),
      output: z.string(),
    }),
  },
});

export function Greeting({ name }: { name: string }) {
  const { query } = usePlugin(core);
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    void query('greeting', { name }).then(setGreeting);
  }, [query, name]);

  return <p>{greeting}</p>;
}
```

`query` and `action` stay the same between renders, so they also work with a library that caches results.

A view can use everything of its own plugin, and what the plugins in its `uses` offer. For a plugin that is not in `uses`, `usePlugin` throws an `UnusedPluginError`. A query or an action that another plugin keeps to itself fails with an `UnknownCapabilityError`. The application itself can use everything of every plugin.

All of these throw a `MissingHostError` without a `PluginHost` around them.

### Watch what plugins do

`PluginHost` also takes an `observer`, which is told about the placeholders and views on the page and about each query and action that runs. [`createPluginInspector`](../devtools/README.md#inspect-the-plugins-on-a-page) makes one for devtools. To write your own, implement `PluginObserver` from `@texivora/plugin-sdk`.

## Set up a plugin

Use `useOnboarding(controller)` to subscribe to the core controller's cached snapshot through React's external-store API. It renders nothing. Your application owns markup, inputs, navigation, loading states and submission feedback, and calls controller methods to update answers, navigate, retry and submit.

The application creates the controller, calls `refresh()` to load resources and disposes it when the attempt ends. Unmounting the hook detaches its subscription without disposing the controller. The Notes example demonstrates application-owned form and prompt components; these are not SDK exports.

Replace the earlier `OnboardingForm` and `OnboardingPrompt` imports with application components using `useOnboarding`. Real hosts must authorize and validate setup on the server.
