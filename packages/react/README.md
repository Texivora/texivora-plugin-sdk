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

A plugin's definition says which [components](../plugin-sdk/README.md#draw-something-in-a-placeholder) it has. `defineViews` binds a React component to each one, internal or not. Keep it in a file of its own, so that a server never loads it.

Here `card.ts` has the definition, with nothing to draw in it:

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const card = definePlugin({
  type: 'feature',
  name: 'Card',
  components: { card: { props: { label: z.string() } } },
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

A component with [`parts`](../plugin-sdk/README.md#style-a-component) also gets `parts`: a class for each one, which is empty when nobody gave that part CSS. Put each on its element, next to your own. The CSS is outside of any layer, so it wins over yours if that is in one, apart from `!important`. For a prop of [`doneBy`](../plugin-sdk/README.md#let-a-component-do-an-action) it gets a function, whose promise ends once the action has:

Here `tile` is the plugin from there:

```tsx
import { defineViews } from '@texivora/plugin-sdk-react';
import { tile } from './tile.js';

export const tileViews = defineViews(tile, {
  tile: ({ label, onPress, parts }) => (
    <button
      type='button'
      className={`tile ${parts.root}`}
      onClick={() => onPress().catch(console.error)}
    >
      <span className={parts.label}>{label}</span>
    </button>
  ),
});
```

The types are `DefinedViews` and `PluginViews`.

### Draw a component that is a prop

For a prop of [`view`](../plugin-sdk/README.md#let-a-component-draw-another-one), the view gets a React component. It takes the props that the definition says. `link` is the plugin from there:

```tsx
import { defineViews } from '@texivora/plugin-sdk-react';
import { useState } from 'react';
import { link } from './link.js';

export const linkViews = defineViews(link, {
  link: function Link({ screen, item: Item }) {
    const [isActive, setIsActive] = useState(false);

    return (
      <Item
        isActive={isActive}
        onPress={() => {
          setIsActive(true);
          console.log(`Open ${screen}`);
        }}
      />
    );
  },
});
```

The one who placed `link` in `contributes` chose what it is, and its actions are those of that plugin. It is the same component each time, so it keeps its state.

### Define a `ui` plugin

This package has a `definePlugin` too. It takes the same as [that of the SDK](../plugin-sdk/README.md#interface-plugins), and what it returns for a `ui` plugin is a React component as well:

```tsx
import { doneBy } from '@texivora/plugin-sdk';
import { definePlugin } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

export const MenuItem = definePlugin({
  type: 'ui',
  name: 'Menu item',
  props: { label: z.string(), onPress: doneBy() },
  render: ({ html, props }) =>
    html.button({
      part: 'root',
      onClick: props.onPress,
      children: props.label,
    }),
});

export function Menu() {
  return <MenuItem label='Theme' onPress={() => console.log('Theme')} />;
}
```

- It is still the plugin: others have it in their `uses`, as `uses: { menuItem: MenuItem }`, and it has the methods and errors of one. As it is a function, a spread, JSON or `structuredClone` can't copy it. Define a plugin that you store with the `definePlugin` of the SDK, and draw it with [`componentOf`](#use-the-components-of-another-plugin).
- It has to be drawn inside a `PluginHost`. A plugin whose view draws it needs it in its `uses`, and the code of the application itself does not.
- The host needs nothing for it, unless it has no `render`. Then it needs the [`View` of its code](#draw-a-ui-plugin), also when another plugin is made of it.
- For any other type it returns the same as that of the SDK.
- `createDefinePlugin` of this package does the same as [that of the SDK](../plugin-sdk/README.md#share-defaults-between-plugins), and what it returns is this `definePlugin` with your defaults. Its `extend` makes another one, whose `ui` plugins are components too.
- `withEdits` and `edit` return a plugin without the component. [`componentOf`](#use-the-components-of-another-plugin) makes one for it.

Wherever the definition is loaded, React is too. Use `definePlugin` of the SDK for one that has to work without.

### Draw a `ui` plugin

An [interface plugin](../plugin-sdk/README.md#interface-plugins) with a `render` needs no code: a host draws it from its definition, and does not need it in its `plugins`. For one without `render`, `defineView` binds a React component to it. Give what it returns to the host, as with `defineViews`:

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const details = definePlugin({
  type: 'ui',
  name: 'Details',
  props: { title: z.string() },
  parts: ['root'],
  children: true,
});
```

That is `details.ts`, which a server can load too. `details-view.tsx` draws it:

```tsx
import { defineView } from '@texivora/plugin-sdk-react';
import { useState } from 'react';
import { details } from './details.js';

export const detailsView = defineView(details, ({ title, parts, children }) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <section className={parts.root}>
      <button type='button' onClick={() => setIsOpen(!isOpen)}>
        {title}
      </button>
      {isOpen && children}
    </section>
  );
});
```

An action that fails after a press in a `render` has nobody waiting for it, so it is an `unhandledrejection` of the page. An [observer](#watch-what-plugins-do) hears of it too, which is the place to tell the person.

`defineView` throws an `InvalidViewsError` for a plugin that has a `render`. A `ui` plugin has no queries or actions, and its code can't use those of others: whoever uses it gives it functions for its props.

## Host plugins

`PluginHost` lets everything inside it draw and use plugins. It takes the `plugins` that the application has, and `run`, which runs their queries and actions. A plugin with components also needs the `View` that `defineViews` returned.

Here `greeter.ts` has two plugins. The first has a placeholder and a query. The second fills the placeholder with a component of its own:

```ts
import { definePlugin, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  placeholders: {
    home: {
      label: 'Home screen',
      accepts: z.strictObject({ view: view() }),
    },
  },
  queries: {
    greeting: {
      label: 'Greet someone',
      input: z.strictObject({ name: z.string() }),
      output: z.string(),
    },
  },
});

export const greeter = definePlugin({
  type: 'feature',
  name: 'Greeter',
  uses: { workspace },
  components: { greeting: { props: { name: z.string() } } },
  contributes: ({ workspace }, own) => [
    workspace.home.add({
      key: 'greeting',
      view: own.greeting({ name: 'Robin' }),
    }),
  ],
});
```

`greeter-views.tsx` draws the component. `usePlugin` gives it the queries and actions of a plugin, typed by the definition:

```tsx
import { defineViews, usePlugin } from '@texivora/plugin-sdk-react';
import { useEffect, useState } from 'react';
import { greeter, workspace } from './greeter.js';

function Greeting({ name }: { name: string }) {
  const { query } = usePlugin(workspace);
  const [greeting, setGreeting] = useState('');

  useEffect(() => {
    let isCurrent = true;

    function show(text: string) {
      if (isCurrent) {
        setGreeting(text);
      }
    }

    query('greeting', { name }).then(show, () => show('Could not load.'));

    return () => {
      isCurrent = false;
    };
  }, [query, name]);

  return <p>{greeting}</p>;
}

export const { View } = defineViews(greeter, { greeting: Greeting });
```

And the application shows what is in the placeholder:

```tsx
import {
  type PluginCall,
  PluginHost,
  PluginView,
  useContributions,
} from '@texivora/plugin-sdk-react';
import { greeter, workspace } from './greeter.js';
import { View } from './greeter-views.js';

const plugins = [{ plugin: workspace }, { plugin: greeter, View }];

// How the server knows each one, as a name does not identify a plugin.
const ids = new Map<object, string>([
  [workspace, 'workspace'],
  [greeter, 'greeter'],
]);

async function run({ plugin, kind, name, input }: PluginCall) {
  const response = await fetch('/api/plugins', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ plugin: ids.get(plugin), kind, name, input }),
  });

  if (!response.ok) {
    // The error of the plugin as JSON, unless something else failed.
    throw await response
      .json()
      .catch(() => new Error('The plugin could not be reached.'));
  }

  // An action without an `output` gives nothing.
  return response.status === 204 ? undefined : response.json();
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

The endpoint is yours. It finds the plugin's server, and answers with what the `execute` of [`defineServer`](../plugin-sdk/README.md#features) gives as JSON, or with an empty `204` when that is nothing. When it fails, [send the error](../plugin-sdk/README.md#send-an-error-to-a-browser), so the view gets the same one. It has to decide who can do what, because a browser can send anything.

A query or an action with `browser: true` is for `run` itself to do. A server refuses it, so an application that has one does it before the `fetch`:

```ts
if (plugin === search && name === 'open') {
  openSearch();

  return undefined;
}
```

`run` gets the `plugin` that has the query or action, its `kind`, `name` and `input`, and the `caller`: the plugin whose view asks, or `undefined` when the application does.

Create `run` outside the component or keep it with `useCallback`. A new one gives every view a new `query` and `action`, so effects that depend on them run again. Keep `plugins` the same too, as a new list makes `useContributions` read every plugin again.

### Draw what is in a placeholder

`useContributions` returns what the plugins put in a placeholder, in the order of `plugins`. Each one has an `id` for React's `key`, the `plugin` that contributed it, and the `key`, `value` and `needs` that it gave. It leaves out what [someone can't use](#leave-out-what-someone-cant-use), if the host has `allows`.

`PluginView` draws one view, and an error while it is drawn stays inside. The `observer` gets it as [the error](../plugin-sdk/README.md#errors-of-a-plugin) of that component, or as it is when the plugin has no such component.

| Prop      | What it is                                                                                                                                                                                                            |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `plugin`  | The plugin that contributed the view                                                                                                                                                                                  |
| `view`    | The view that it contributed                                                                                                                                                                                          |
| `props`   | What the placeholder gives. The component gets only the ones it takes. A view that the plugin gave props, as above, keeps its own and ignores these. One made with `with` keeps its own and gets the others from here |
| `loading` | Shown while something in the view loads, such as with [`lazyView`](#load-views-later), and while a view that failed waits to be tried again                                                                           |
| `failed`  | Shown when it can't be drawn. Without it, nothing is in its place. A query that fails does not throw while drawing, so the view has to show that                                                                      |

### When a view fails

`PluginView` tries a view that throws three more times, within about 1.5 seconds. One that then stays for 10 seconds gets as many tries again for a later error. If it still fails, `failed` shows in its place. The application hears why through the `onFailure` of `PluginHost`:

```tsx
import { isPluginError } from '@texivora/plugin-sdk';
import { PluginHost, type ViewFailure } from '@texivora/plugin-sdk-react';

function tellWhy({ plugin, error }: ViewFailure) {
  // Such as `Greeter › greeting failed while drawing`.
  const why = isPluginError(error) ? error.message : 'It could not be drawn.';

  console.error(`A view of ${plugin.name} was left out. ${why}`);
}

<PluginHost plugins={plugins} run={run} onFailure={tellWhy}>
  <Home />
</PluginHost>;
```

`plugin` is the one that put the view there. The `error` is of the component that the view draws, which can be one of another plugin. What failed deeper inside is its `cause`. `attempts` is how often it failed, the first time included. To leave a plugin out from then on, give `PluginHost` a list of `plugins` without it.

`failed` can also be a function. It gets the same, and a `retry` to draw the view again:

```tsx
<PluginView
  plugin={plugin}
  view={value.view}
  failed={({ plugin, retry }) => (
    <button type='button' onClick={retry}>
      Load {plugin.name} again
    </button>
  )}
/>;
```

### Load views later

`lazyView` loads what draws a plugin when it is first drawn. Give it a function that imports a module whose `default` is the component, so `greeter-views.tsx` has `export default View`:

```tsx
import { lazyView, PluginHost } from '@texivora/plugin-sdk-react';
import { greeter } from './greeter.js';

const plugins = [
  { plugin: greeter, View: lazyView(() => import('./greeter-views.js')) },
];
```

Use it in place of React's `lazy`, also for a component inside a view. `lazy` keeps a failure for good, so a view that could not be loaded would fail again each time that `PluginView` tries it. `lazyView` loads it again. Its `preload()` loads the code before it is drawn, and rejects if that fails.

The error is a `ViewNotLoadedError` of `@texivora/plugin-sdk`, with what went wrong as its `cause`, such as a failed download or an error in the module itself. In `onFailure` it can be the `error` or the `cause` of that, so a host can tell it from a view that loaded and then failed.

### Use a query or an action

A view can use everything of its own plugin, and what is not internal in the plugins in its `uses`. For a plugin that is not in `uses`, `usePlugin` throws an `UnusedPluginError`. An internal query or action of another plugin fails with an `UnknownCapabilityError`. The application can call `usePlugin` as well, and use everything of every plugin.

`query` and `action` stay the same between renders, so they also work with a library that caches results.

`usePlugin`, `useAllowed`, `useContributions`, `useFiles`, `PluginView` and the components of plugins throw a `MissingHostError` without a `PluginHost` around them.

### Use the components of another plugin

A plugin can make its own screens with the components of a plugin in its `uses`. `componentsOf` gives a React component for each one that is not internal. Call it once, outside a component.

`panel.ts` and `settings.ts` have the two plugins:

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const panel = definePlugin({
  type: 'feature',
  name: 'Panel',
  components: {
    panel: { props: { title: z.string() }, parts: ['root'], children: true },
  },
});

export const settings = definePlugin({
  type: 'feature',
  name: 'Settings',
  uses: { panel },
  components: { screen: {} },
});
```

And the views of `settings` use the panel:

```tsx
import { componentsOf, defineViews } from '@texivora/plugin-sdk-react';
import { panel } from './panel.js';
import { settings } from './settings.js';

const ui = componentsOf(panel);

function Screen() {
  return (
    <ui.panel title='Search' css={{ root: 'padding: 2rem;' }}>
      <p>What to show in search engines</p>
    </ui.panel>
  );
}

export const settingsViews = defineViews(settings, { screen: Screen });
```

- Only a component with `children: true` in its definition takes something inside it. Its view gets that as `children`. What is inside still belongs to the plugin that put it there, so it can use the queries and actions of that one.
- `css` styles its [parts](../plugin-sdk/README.md#style-a-component), as in `contributes`. A part can also have a list, of which a later one wins.
- A component that is made of another one passes on the CSS that it gets. Its view has that as `css`, next to `parts`, with an empty text for a part without any: `css={{ root: ['padding: 1rem', css.root] }}`.
- A prop of [`doneBy`](../plugin-sdk/README.md#let-a-component-do-an-action) takes a function here, and one of [`view`](../plugin-sdk/README.md#let-a-component-draw-another-one) a React component. Define that one outside of your component, as React starts a new one over.
- The host needs the `View` of that plugin too. Drawing throws an `UnusedPluginError` when the plugin is not in `uses`, an `InvalidViewError` without its `View`, and [the error](../plugin-sdk/README.md#errors-of-a-plugin) of the component for a wrong prop.

A [`ui` plugin](#define-a-ui-plugin) that was defined with this package is a component already. For one that was not, such as a [loaded one](../plugin-sdk/README.md#load-a-stored-plugin), `componentOf` gives it:

```tsx
import { componentOf } from '@texivora/plugin-sdk-react';
import { menuItem } from './menu-item.js';

const MenuItem = componentOf(menuItem);
```

The type of what `componentsOf` returns is `UsedComponents`.

### Draw your application inside a plugin

A plugin can draw what goes around your application, such as its layout. What is inside that view counts as the plugin's, so it can only use what the plugin has in `uses`. Put `HostContent` around what belongs to your application, and it can use everything of every plugin again:

```tsx
import { defineViews, HostContent } from '@texivora/plugin-sdk-react';
import { core } from './core.js';
import { CurrentPage } from './current-page.js';

export const views = defineViews(core, {
  page: () => (
    <HostContent>
      <CurrentPage />
    </HostContent>
  ),
});
```

### Leave out what someone can't use

`PluginHost` also takes `allows`, which says whether the person can use a query or an action. It gets the `plugin` that has it, its `kind` and its `name`:

```tsx
import type { AskedCapability } from '@texivora/plugin-sdk-react';

// Outside the component, so it is the same one each time.
function allows({ plugin, name }: AskedCapability) {
  return plugin !== workspace || name !== 'greeting';
}

function App() {
  return (
    <PluginHost plugins={plugins} run={run} allows={allows}>
      <Home />
    </PluginHost>
  );
}
```

- `useContributions` leaves out a contribution whose [`needs`](../plugin-sdk/README.md#say-what-a-contribution-is-for) is not allowed.
- A view asks for its own buttons with `useAllowed`, such as `const canGreet = useAllowed(workspace, 'greeting')`. It throws an `UnknownCapabilityError` for a name that the plugin does not have.

`allows` is also asked about what has `browser: true`, which nobody has to be allowed, so return `true` for that. Without `allows`, everything is allowed. Keep it the same between renders, like `run`. It only decides what shows: `run`, and the server behind it, still have to refuse a call.

### Give and read files

`PluginHost` takes `files` to let views work with the files of their plugin. This example uses the `ids` from [Host plugins](#host-plugins), as a `name` does not tell plugins apart:

```tsx
import { file } from '@texivora/plugin-sdk';
import type { HostFiles } from '@texivora/plugin-sdk-react';
import { z } from 'zod';

const uploaded = z.object({ id: file() });

function filesUrl(plugin: object) {
  const id = ids.get(plugin);

  if (id === undefined) {
    throw new Error('Unknown plugin.');
  }

  return `/plugins/${encodeURIComponent(id)}/files`;
}

const files: HostFiles = {
  upload: async (chosen, { plugin, name }) => {
    const response = await fetch(`${filesUrl(plugin)}?for=${name}`, {
      method: 'POST',
      body: chosen,
    });

    if (!response.ok) {
      throw new Error('The file could not be uploaded.');
    }

    const { id } = uploaded.parse(await response.json());

    return id;
  },
  read: async (id, plugin) => {
    const response = await fetch(`${filesUrl(plugin)}/${id}`);

    if (!response.ok) {
      throw new Error('The file could not be read.');
    }

    return response.blob();
  },
};
```

- `upload` runs before `run`, for each `File` or `Blob` that a view gives to a query or an action, by itself or in arrays and plain objects. It also gets the `plugin` that has the query or action, its `kind` and its `name`. It returns the `id` of the file, and `run` gets that in its place. The `id` has to be the one that [`file()`](../plugin-sdk/README.md#take-a-file-that-someone-chose) takes: the SHA-256 of the bytes, as 64 lowercase hexadecimal digits.
- `read` runs when a view reads a file: `const { read } = useFiles()`, then `await read(id)`, which gives a `Blob`. A view only reads the files of its own plugin. `useFiles` throws a `MissingHostError` without `files`, in the view of a `ui` plugin, and outside of a view, which the inside of `HostContent` is too.

Keep `files` the same between renders, like `run`. The server has to check for both whether the person may do that, in this plugin and this project.

### Watch what plugins do

`PluginHost` also takes an `observer`, which is told about the placeholders and views on the page and about each query and action that runs. [`createPluginInspector`](../devtools/README.md#inspect-the-plugins-on-a-page) makes one for devtools.

To write your own, implement `PluginObserver` from `@texivora/plugin-sdk`. Each of its functions returns one to call at the end:

| Function      | Gets                  | Returns what is called                                     |
| ------------- | --------------------- | ---------------------------------------------------------- |
| `placeholder` | `ObservedPlaceholder` | Once the placeholder is gone                               |
| `view`        | `ObservedView`        | Once the view is gone, or is reported again with a failure |
| `call`        | `ObservedCall`        | Once the call ends, with `{ error }` if it failed          |

## Set up a plugin

Use `useOnboarding(controller)` to subscribe to the core controller's cached snapshot through React's external-store API. It renders nothing. Your application owns markup, inputs, navigation, loading states and submission feedback, and calls controller methods to update answers, navigate, retry and submit.

The application creates the controller, calls `refresh()` to load resources and disposes it when the attempt ends. Unmounting the hook detaches its subscription without disposing the controller. The Notes example demonstrates application-owned form and prompt components; these are not SDK exports.

Replace the earlier `OnboardingForm` and `OnboardingPrompt` imports with application components using `useOnboarding`. Real hosts must authorize and validate setup on the server.
