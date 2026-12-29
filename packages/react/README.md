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

The host finds what to draw with `resolveView`, picks the views of its `owner`, and draws it with their `View`:

```tsx
import { isSamePlugin, type ResolvedView } from '@texivora/plugin-sdk';
import { cardViews } from './views.js';

const everyView = [cardViews];

export function Spot({ view }: { view: ResolvedView }) {
  const views = everyView.find(({ plugin }) =>
    isSamePlugin(plugin, view.owner),
  );

  return views ? <views.View view={view} /> : null;
}
```

Both have to import the same `card`. One that is defined again is another plugin, and `View` throws an `InvalidViewError` for a component of another plugin. Loading the views, showing that they load, and an error boundary around each one are up to the host.

The types are `DefinedViews` and `PluginViews`.

## Set up a plugin

Use `useOnboarding(controller)` to subscribe to the core controller's cached snapshot through React's external-store API. It renders nothing. Your application owns markup, inputs, navigation, loading states and submission feedback, and calls controller methods to update answers, navigate, retry and submit.

The application creates the controller, calls `refresh()` to load resources and disposes it when the attempt ends. Unmounting the hook detaches its subscription without disposing the controller. The Notes example demonstrates application-owned form and prompt components; these are not SDK exports.

Replace the earlier `OnboardingForm` and `OnboardingPrompt` imports with application components using `useOnboarding`. Real hosts must authorize and validate setup on the server.
