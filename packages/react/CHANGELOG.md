# @texivora/plugin-sdk-react

## 0.14.4

### Patch Changes

- Updated dependencies [9edeaa8]
  - @texivora/plugin-sdk@0.28.0

## 0.14.3

### Patch Changes

- Updated dependencies [78ee9cb]
  - @texivora/plugin-sdk@0.27.0

## 0.14.2

### Patch Changes

- 9d5949f: A view that fails inside another plugin's component is tried again and reported on its own, so that the host hears which plugin failed. What is around it stays.

## 0.14.1

### Patch Changes

- 6537c40: A placeholder can give a component to what it draws, such as `view({ item: view() })`. What code gives to draw uses the plugins of that code, not those of the plugin that draws it.
- 6537c40: `lazyView` also loads again after a `load` that throws at once.
- Updated dependencies [6537c40]
  - @texivora/plugin-sdk@0.26.1

## 0.14.0

### Minor Changes

- 98ee683: What `createDefinePlugin` returns has an `extend`, which makes another `definePlugin` with more defaults, such as one for each type of plugin that you make. `createDefinePluginOf` makes a `createDefinePlugin` for a `definePlugin` of your own. A plugin with `dataAttributes: true` takes `data-*` attributes from the code that draws its components, such as those of tests and developer tools. Without it, they are still refused. `ResolvedView` has a new field for them, `dataAttributes`, which `resolveView` and `resolveComponent` fill in.
- 8f462ea: `PluginView` tries a view that fails three more times before it shows `failed`. `PluginHost` takes an `onFailure`, which hears which plugin put the view there, why it failed and how often, and `failed` can be a function that gets the same with a `retry`. `lazyView` loads what draws a plugin when it is first drawn, and calls the loader again on the next try if that failed, which React's `lazy` never does. It fails with the new `ViewNotLoadedError`.

### Patch Changes

- Updated dependencies [98ee683]
- Updated dependencies [8f462ea]
  - @texivora/plugin-sdk@0.26.0

## 0.13.0

### Minor Changes

- b46b095: Let queries and actions read the files a plugin keeps, take a file with `file()`, and let views give and read files

### Patch Changes

- Updated dependencies [b46b095]
  - @texivora/plugin-sdk@0.25.0

## 0.12.0

### Minor Changes

- 5a56e83: Add `createDefinePlugin`, which makes a `definePlugin` with defaults, such as the author of all your plugins. A plugin that has a field itself keeps its own.

### Patch Changes

- Updated dependencies [5a56e83]
  - @texivora/plugin-sdk@0.24.0

## 0.11.0

### Minor Changes

- 9e9c41a: Name a contribution after its plugin, so its `id` stays the same when a host adds or removes other plugins

## 0.10.0

### Minor Changes

- c3c23ca: Draw a part of your application inside a view of a plugin with `HostContent`

## 0.9.1

### Patch Changes

- 8bc26d9: Let the label of a `ui` plugin belong to a control, with an `htmlFor` that code has to give
- Updated dependencies [8bc26d9]
  - @texivora/plugin-sdk@0.23.0

## 0.9.0

### Minor Changes

- 9d6eaeb: Define a `ui` plugin that is its own React component, with the `definePlugin` of the React package

### Patch Changes

- Updated dependencies [9d6eaeb]
  - @texivora/plugin-sdk@0.22.0

## 0.8.0

### Minor Changes

- e9a642a: Let a component take another component as a prop, and choose with `with` what an action or a component is given
- acc91b4: Tell a host what someone can use with `allows`, to leave out contributions and buttons that they can't

### Patch Changes

- Updated dependencies [e9a642a]
- Updated dependencies [acc91b4]
- Updated dependencies [1dbb730]
  - @texivora/plugin-sdk@0.21.0

## 0.7.0

### Minor Changes

- 24df0ff: Define `ui` plugins: one component for other plugins to use, which can say what it draws without any code

### Patch Changes

- Updated dependencies [24df0ff]
  - @texivora/plugin-sdk@0.20.0

## 0.6.0

### Minor Changes

- 7b93f60: Style the parts of a component with CSS, let a component do an action, use the components of another plugin in a view, and mark queries and actions that only a browser runs

### Patch Changes

- Updated dependencies [7b93f60]
  - @texivora/plugin-sdk@0.19.0

## 0.5.2

### Patch Changes

- Updated dependencies [fe57dc7]
  - @texivora/plugin-sdk@0.18.0

## 0.5.1

### Patch Changes

- 690e75c: Give the published package its types again: `useContributions` said that everything was `any`.

## 0.5.0

### Minor Changes

- d47b361: **Breaking:** a definition is plain objects, grouped by what they are. `offers` is gone, and so are `query()`, `action()`, `component()`, `placeholder()`, `setting()` and `table()`.

  ```ts
  // Before
  definePlugin({
    type: "feature",
    name: "Notes",
    offers: {
      list: query({ label: "See notes", output: z.array(note) }),
      toolbar: placeholder({ label: "Toolbar", accepts: button }),
    },
    actions: { tidy: action({ label: "Tidy up notes" }) },
  });

  // After
  definePlugin({
    type: "feature",
    name: "Notes",
    queries: { list: { label: "See notes", output: z.array(note) } },
    actions: { tidy: { label: "Tidy up notes", internal: true } },
    placeholders: { toolbar: { label: "Toolbar", accepts: button } },
  });
  ```

  To update a plugin:
  - Move each part of `offers` to `queries`, `actions`, `components`, `placeholders` or `settings`, and write its object without the function around it. `component()` becomes `{}`.
  - Add `internal: true` to what was in `queries`, `actions` or `components` before. Without it, other plugins can use it now.
  - Write a table as the object that `table()` took. Outside of the call of `defineServer`, add `satisfies Table` to one table, or `satisfies PluginTables` to an object of them.
  - In the data of a contribution, `to` and the `setting` of a change have a `name` instead of an `offer`. The type `OfferRef` is now `PartRef`, and `Offer` is gone.
  - `Query`, `Action`, `Component`, `Placeholder` and `Setting` have no `kind`. The `kind` of a `CapabilityRef` still says whether it is a query or an action. `Component` has no type argument, and its `props` can be left out.
  - `OwnHandles` takes `Components, Queries, Actions`. `CapabilityHandle` takes the kind as its second type argument, such as `CapabilityHandle<Query, 'query'>`.
  - `createClient` and `usePlugin` return a `Client`, which has a name so that the types of a package can have it.
  - Update plugins that use each other together. A plugin that was defined with an older version is refused in `uses`.

- 1f14432: Every query, action, component and placeholder has an error of its own, so an error says which part of which plugin failed, and at what. `definePlugin` makes them, so there is nothing to set up.

  ```ts
  if (notes.isError(error)) {
    error.message; // Notes › create failed while checking its input (title)
    error.part; // create
    error.step; // input
  }

  // In the function of an action, for people to read
  throw new notes.errors.create("A title can have 500 characters.");
  ```

  - A server throws these from `execute`, with what caused it as the `cause`, if there is something. JSON leaves the `cause` out, and `createClient` makes the same error of that JSON again.
  - `isPluginError` tells whether something is an error of any plugin, and `pluginErrorFrom` makes one for a host that calls plugins in another way.
  - The devtools show the error and the step that failed.
  - The message of an `InvalidPluginError` also names the plugin.

  **Breaking:** `InvalidInputError`, `InvalidOutputError` and `ExecutionFailedError` are gone. The new errors have the same `code` as these had. `execute` also throws them instead of `PermissionDeniedError`, `resolveView` instead of an `InvalidViewError` for wrong props, and a client instead of what its transport threw. A plugin's error is not an `SdkError`. The `observer` of a `PluginHost` gets these errors instead of what was thrown, and the devtools name them, as in `NotesCreateError (input)`.

- b676aac: An application can draw what plugins contribute, and their views can use queries and actions.
  - `PluginHost` gives everything inside it the plugins of an application, and runs their queries and actions.
  - `useContributions` returns what plugins put in a placeholder. `PluginView` draws one view of it, and keeps an error inside.
  - `usePlugin` gives a view the queries and actions of its own plugin, and those of the plugins in its `uses`.
  - `createPluginInspector` and `PluginInspectorPanel` show the plugins on a page, what fills each placeholder, and the queries and actions that ran.
  - New errors: `MissingHostError` and `UnusedPluginError`.

### Patch Changes

- Updated dependencies [d47b361]
- Updated dependencies [1f14432]
- Updated dependencies [b676aac]
- Updated dependencies [9658183]
  - @texivora/plugin-sdk@0.17.0

## 0.4.2

### Patch Changes

- Updated dependencies [788c9ef]
  - @texivora/plugin-sdk@0.16.0

## 0.4.1

### Patch Changes

- Updated dependencies [65e97da]
  - @texivora/plugin-sdk@0.15.0

## 0.4.0

### Minor Changes

- e344e5e: Let a plugin have components. `component` declares one with the props it takes, `view` lets a placeholder accept one, and `resolveView` finds what a host has to draw. `defineViews` in `@texivora/plugin-sdk-react` binds the React component of each.

### Patch Changes

- Updated dependencies [aa61c46]
- Updated dependencies [e344e5e]
  - @texivora/plugin-sdk@0.14.0

## 0.3.6

### Patch Changes

- Updated dependencies [b9e767b]
  - @texivora/plugin-sdk@0.13.0

## 0.3.5

### Patch Changes

- Updated dependencies [ba9f1cb]
  - @texivora/plugin-sdk@0.12.0

## 0.3.4

### Patch Changes

- Updated dependencies [4b08e76]
  - @texivora/plugin-sdk@0.11.0

## 0.3.3

### Patch Changes

- Updated dependencies [26c9cdd]
  - @texivora/plugin-sdk@0.10.0

## 0.3.2

### Patch Changes

- Updated dependencies [f256ccd]
  - @texivora/plugin-sdk@0.9.0

## 0.3.1

### Patch Changes

- Updated dependencies [889a627]
  - @texivora/plugin-sdk@0.8.0

## 0.3.0

### Minor Changes

- 715976b: `createPluginRenderer` returns `PluginSources`, which draws a link to each of a plugin's `sources`. Every call now has to pass a `source` component for it. `PluginComponents` is the type of all the components together.

### Patch Changes

- Updated dependencies [715976b]
  - @texivora/plugin-sdk@0.7.0

## 0.2.1

### Patch Changes

- Updated dependencies [b8c60d5]
  - @texivora/plugin-sdk@0.6.0

## 0.2.0

### Minor Changes

- ef29b8c: Let a plugin say what it is with `about`: a description, a category and sections of text, icons and facts. `describePlugin` turns any plugin into plain data to show, and `createPluginRenderer` draws it with the application's own React components.

### Patch Changes

- Updated dependencies [ef29b8c]
  - @texivora/plugin-sdk@0.5.0

## 0.1.3

### Patch Changes

- Updated dependencies [7773fe7]
  - @texivora/plugin-sdk@0.4.0

## 0.1.2

### Patch Changes

- Updated dependencies [29142e0]
  - @texivora/plugin-sdk@0.3.0

## 0.1.1

### Patch Changes

- Updated dependencies [f439328]
  - @texivora/plugin-sdk@0.2.0

## 0.1.0

### Minor Changes

- 177a519: Remove OnboardingForm and OnboardingPrompt exports so applications own rendering. Use useOnboarding to subscribe to core state and build application-specific controls.
- 4fd4979: Add composable React onboarding bindings and an explicitly attached inspector with bounded, redacted history.
- 7ddb23e: Establish independently versioned SDK package boundaries.

### Patch Changes

- 3cc83db: Update create-error to 0.2.3 so inferred error blueprints support declaration generation without explicit type annotations. Add repository metadata to published packages for provenance.
- c1b3f15: Align adapter and devtools package names under the plugin-sdk prefix. Update workspace dependencies and consumer imports to the new package names.
- Updated dependencies [3cc83db]
- Updated dependencies [5dcd56b]
- Updated dependencies [ec98dff]
- Updated dependencies [42616f8]
- Updated dependencies [5ecd7b0]
- Updated dependencies [ca31f5e]
- Updated dependencies [17b4cff]
- Updated dependencies [7ddb23e]
- Updated dependencies [09ecf2d]
  - @texivora/plugin-sdk@0.1.0
