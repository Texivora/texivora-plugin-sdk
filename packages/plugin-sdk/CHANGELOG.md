# @texivora/plugin-sdk

## 0.28.0

### Minor Changes

- 9edeaa8: Let a `ui` plugin draw an image from the site of the host, with `html.img`

## 0.27.0

### Minor Changes

- 78ee9cb: Let a query or an action use other plugins on the server, with `use`. A `QueryContext` or `ActionContext` that you make yourself, such as in a test, now needs `use` too

## 0.26.1

### Patch Changes

- 6537c40: A placeholder can give a component to what it draws, such as `view({ item: view() })`. What code gives to draw uses the plugins of that code, not those of the plugin that draws it.

## 0.26.0

### Minor Changes

- 98ee683: What `createDefinePlugin` returns has an `extend`, which makes another `definePlugin` with more defaults, such as one for each type of plugin that you make. `createDefinePluginOf` makes a `createDefinePlugin` for a `definePlugin` of your own. A plugin with `dataAttributes: true` takes `data-*` attributes from the code that draws its components, such as those of tests and developer tools. Without it, they are still refused. `ResolvedView` has a new field for them, `dataAttributes`, which `resolveView` and `resolveComponent` fill in.
- 8f462ea: `PluginView` tries a view that fails three more times before it shows `failed`. `PluginHost` takes an `onFailure`, which hears which plugin put the view there, why it failed and how often, and `failed` can be a function that gets the same with a `retry`. `lazyView` loads what draws a plugin when it is first drawn, and calls the loader again on the next try if that failed, which React's `lazy` never does. It fails with the new `ViewNotLoadedError`.

## 0.25.0

### Minor Changes

- b46b095: Let queries and actions read the files a plugin keeps, take a file with `file()`, and let views give and read files

## 0.24.0

### Minor Changes

- 5a56e83: Add `createDefinePlugin`, which makes a `definePlugin` with defaults, such as the author of all your plugins. A plugin that has a field itself keeps its own.

## 0.23.0

### Minor Changes

- 8bc26d9: Let the label of a `ui` plugin belong to a control, with an `htmlFor` that code has to give

## 0.22.0

### Minor Changes

- 9d6eaeb: Define a `ui` plugin that is its own React component, with the `definePlugin` of the React package

## 0.21.0

### Minor Changes

- e9a642a: Let a component take another component as a prop, and choose with `with` what an action or a component is given
- acc91b4: Tell a host what someone can use with `allows`, to leave out contributions and buttons that they can't
- 1dbb730: Give `when` a function to pass a value on to a used plugin that requires it

## 0.20.0

### Minor Changes

- 24df0ff: Define `ui` plugins: one component for other plugins to use, which can say what it draws without any code

## 0.19.0

### Minor Changes

- 7b93f60: Style the parts of a component with CSS, let a component do an action, use the components of another plugin in a view, and mark queries and actions that only a browser runs

## 0.18.0

### Minor Changes

- fe57dc7: Let an action keep files: `files.save({ bytes, contentType })` gives an `id`, and the host stores them with `saveFile`.

## 0.17.1

### Patch Changes

- 002664e: Leave schemas in what a plugin contributes as they are, so they keep working after the plugin is defined.

## 0.17.0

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

- 9658183: The next version of a plugin follows from what changed in it.
  - `version` in `definePlugin` says where a plugin starts, which is `1.0.0` without it.
  - `nextRelease` in the new `@texivora/plugin-sdk-release` compares a plugin with its last release. It returns the next version by semver, and what changed.
  - A query or an action whose input can be `undefined` can be called without one.

## 0.16.0

### Minor Changes

- 788c9ef: A plugin can keep data in tables of its own, and let one of its queries answer something for a host.
  - `table` describes the rows that a plugin keeps, with a schema for each column. `defineServer` takes `tables`. A query gets them to read, and an action also gets `commit`, which makes several changes together or none.
  - A host of a plugin with tables needs `storage`, which finds and changes rows. It gets plain data and can use any database.
  - The scope of a call has a `workspaceId`, which a host has to give. `applicationId` can be left out for a plugin that runs for a whole workspace, so a handler has to expect that.
  - `answeredBy` is what a placeholder accepts to have a query of another plugin answer it.
  - A handler that throws a `PermissionDeniedError` ends the call with one. It ended with an `ExecutionFailedError`.
  - A handler gets a context of its own that is frozen, as a `QueryContext` or an `ActionContext`, and not the object that `authorize` got. Use `executionId` to connect the two. Code that calls a handler directly has to give it `tables` too.
  - `ExecutionHost` is a type and no longer an interface, so extend it in a type of your own.
  - `Handles` and `OwnHandles` have a `CapabilityHandle` for each query and action, which knows what it takes and gives. `CapabilityRef` is still what is stored.
  - The package can also be loaded with `require`, as tools such as Drizzle Kit do.

## 0.15.0

### Minor Changes

- 65e97da: A plugin says what it can do with `query()` and `action()`, and can offer them to other plugins.
  - Each query and action has a `label` and is a permission of its own. Write `list: query({ label: 'See notes', output })` instead of `list: { permission: 'read', output }`, and put what was in its `description` in the `label`.
  - `permissions`, the `permission` of a query or action, `permissionSchema`, `Permission`, `PermissionDefinition`, `CapabilityContract`, `UndeclaredPermissionError` and its code `undeclared_permission` are removed.
  - `authorize` gets the `kind` and `name` of a query or action, and no longer a `permission`.
  - The name of a query or action has 1 to 40 letters and digits and starts with a letter, like the other names in a plugin. Rename one such as `list-notes`, also where it is called and handled. A name is used once in `offers`, `components`, `queries` and `actions` together.
  - An action without an `output` gives nothing back.
  - A contribution can say which query or action it is for with `needs`, and `resolveCapability` finds the plugin that has it. A placeholder can no longer take a field of its own named `needs`.
  - `describe()` lists the labels of the queries and actions under `What it can do`, where it had the descriptions of `permissions`.
  - An `Offer` can also be a `Query` or an `Action`, so code that handles every kind has two more.

## 0.14.0

### Minor Changes

- aa61c46: Infer the type of everything that is checked from its schema:
  - An optional field of a plugin also takes `undefined`, which the checks already allowed. Describing a plugin with an `undefined` permission no longer throws.
  - The `permissions`, `queries`, `actions` and `onboarding` of a defined plugin are frozen.
  - `edits` that name something no plugin has, or that are not `true` or `false`, are refused when they run too.

- e344e5e: Let a plugin have components. `component` declares one with the props it takes, `view` lets a placeholder accept one, and `resolveView` finds what a host has to draw. `defineViews` in `@texivora/plugin-sdk-react` binds the React component of each.

## 0.13.0

### Minor Changes

- b9e767b: Let plugins build on each other. A feature says what it `offers`, which plugins it `uses` and what it `contributes` to their placeholders. `setting` and `placeholder` make what it offers, and `contributionsTo` and `changesSetting` read contributions in a host.

  This replaces `elementActions`, and the types `ElementAction` and `ElementActionOption`. An application now offers a placeholder for them, and a setting for each value that they change. The placeholder's schema decides how long a label or description can be. Nothing limits a plugin to 20 actions or refuses two with the same label any more, so an application that needs that checks it itself.

## 0.12.0

### Minor Changes

- ba9f1cb: A `feature` plugin can declare `elementActions`: what an element of a page does when a visitor presses it, such as switching between light and dark. They are data, so the plugin adds no code to a page.

## 0.11.0

### Minor Changes

- 4b08e76: `withEdits` is documented and typed for conditions, such as `.withEdits({ name: true, author: isOwn, icons: isOwn && { license: true } })`. In TypeScript, the values of `editForm()` that only a condition allows are now optional, because the form doesn't ask for them when the condition was `false`.

## 0.10.0

### Minor Changes

- 26c9cdd: A plugin says what can change about it with `.withEdits()`, in the shape of the plugin: `definePlugin({ … }).withEdits({ name: true, author: { plugin: true }, icons: { count: true } })`. Only what is `true` can change, at any depth, and TypeScript knows which changes `edit` takes. This replaces the list in `editable`, which could only name a few fields. Now everything in `about` and `icons` can be allowed to change too.

  To know when you update from 0.9.0:
  - Write `.withEdits({ name: true, about: { description: true }, icons: { license: true } })` instead of `editable: ['name', 'description', 'license']`. TypeScript only offers `edit` and `editForm` on a plugin with edits, and always on one from `loadPlugin`.
  - Changes have the shape of the plugin: `edit({ about: { description } })` instead of `edit({ description })`, and `edit({ icons: { license } })` instead of `edit({ license })`. The inputs and values of `editForm` follow it, such as `icons.license.url`.
  - What can change is stored with the plugin as `edits`. A plugin you stored with `editable` is refused, so convert it before you load it.
  - `edit` checks whether a change is allowed before it checks its value. `LockedFieldError` names the first path that can't change, such as `about.category`, or `about` when nothing in it can, and is now also thrown for a field that no plugin can change.
  - `pluginChangesSchema` is gone. Check a submitted form with the `schema` of the plugin's `editForm()`, which needs every value that the form asks for. For other changes, `edit` checks them itself.
  - The types `EditableField`, `EditableAssetsField` and `PluginValues` are gone. `loadPlugin` returns a `LoadedPlugin`. `PluginChanges` takes edits instead of names, such as `PluginChanges<{ name: true }>`, and `EditFieldName` takes the values of a form. `edit` and `editForm` moved from `PluginMethods` to `EditMethods`.

## 0.9.0

### Minor Changes

- f256ccd: A plugin's `author` is now a name, such as `'Harbor'`, or a name for each part of it, such as `{ plugin: 'Texivora', icons: 'Harbor' }`. That tells who made the plugin apart from who made the icons it brings. The generated description names whoever made the `icons`, or else the `plugin`.

  To know when you update from 0.8.0:
  - Write `author: 'Harbor'` instead of `author: { name: 'Harbor' }`. The old form is not refused, but reads as the author of a part called `name`, so change it in plugins you stored too.
  - `describe()` returns `authors`, a list with the `id`, `label` and `name` of each part, instead of `author`. `matchesSearch` reads that list, so describe a plugin again if you stored its description, or pass `authors: []`.
  - In `editForm()`, the inputs for the author are named after the part, such as `author.plugin`, and so are their labels, such as `Plugin by` and `Icons by`, instead of `Made by`.
  - `edit` changes the names of the parts you pass and keeps the others.

## 0.8.0

### Minor Changes

- 889a627: `definePlugin` returns a plugin with methods. `edit(changes)` makes a new plugin of the changes, `editForm()` returns the fields, values and schema for a form that asks for them, and `describe()` does what `describePlugin` does. A plugin names what its owner can change in `editable`. `edit` throws `LockedFieldError` for a field that is not listed there, and without a list no field can change. Who can edit a plugin stays the application's decision.

  `loadPlugin(value)` checks a plugin that was stored as JSON and returns it with its methods. `pluginChangesSchema` checks changes before you know which plugin they are for.

  A plugin can say who its `author` is and how many icons it has, in `icons.count`. `about.description` is now optional: without it, a plugin with a count gets a description such as `1,200 icons by Harbor.`, or `1,200 icons.` without an author.

  `matchesSearch` and `listFacts` search what a plugin shows and list its facts.

  To know when you update:
  - `definePlugin` returns a checked, read-only copy of the object you pass, instead of that object itself. Spaces around its name, the texts and addresses in `about`, and the license are removed.
  - The type of the result is `DefinedAssetPlugin` or `DefinedFeaturePlugin`, which can be used wherever `AssetPlugin` or `FeaturePlugin` is asked for. The texts and numbers in its `icons` are any `string` and `number`, instead of the ones you passed.
  - `DefinedPlugin` now has the methods, so a plain object no longer fits it. Use the type `Plugin` for one, or pass it to `loadPlugin`.
  - `about.description` can be `undefined`. To show a plugin, read `description` from what `describe()` returns.

## 0.7.0

### Minor Changes

- 715976b: `about.source` is now `about.sources`: up to 10 places to link to, by names of your own, each with a `label`, a `url` and an optional `icon`. In a plugin, replace `source: url` with `sources: { website: { label: 'Website', url } }`; the old field is refused. In an application, show the list `description.sources`, which can be empty, instead of `description.source`, and describe stored plugins again. `describePlugin` takes `sourceIconUrls` for where you serve the icons.

  `definePlugin` returns an `AssetPlugin` or a `FeaturePlugin`, which keep the exact types of what the plugin adds, instead of the type of the object you pass. Its `name` and `about` now have their general types.

## 0.6.0

### Minor Changes

- b8c60d5: A plugin can have its own `icon` and a link to its `source` in `about`. `describePlugin` returns the `source`. It returns an `iconUrl` when the plugin has an icon and the application says where it serves it.

## 0.5.0

### Minor Changes

- ef29b8c: Let a plugin say what it is with `about`: a description, a category and sections of text, icons and facts. `describePlugin` turns any plugin into plain data to show, and `createPluginRenderer` draws it with the application's own React components.

## 0.4.0

### Minor Changes

- 7773fe7: Give every plugin a required `type`, a general category that decides its fields. `definePlugin` takes `assets`, which holds content for the builder such as icons, or a `feature`, with permissions, queries, actions and onboarding. A field from another type is a TypeScript error, and `definePlugin` checks the whole plugin again when it runs.

  To upgrade, add `type: 'feature'` to every plugin without icons. For icons, use `type: 'assets'`, move `contributions.iconPack` to `icons`, and rename its `icons` to `file`. Split a plugin that has both into one of each type.

  `InvalidPluginError` replaces `InvalidPropertyError`, `InvalidSchemaError` and `InvalidContributionError`, and names the field when one is wrong. `IconAssets` replaces `IconPack`, and `Contributions` is gone. `pluginSchema` replaces `iconPackSchema` and checks the whole plugin instead of only the pack: `pluginSchema.safeParse({ type: 'assets', name, icons })`.

## 0.3.0

### Minor Changes

- 29142e0: Let a plugin declare what it adds to the builder with `contributions`, starting with `iconPack`: an Iconify JSON set, its license and whether its icons are brand logos. A contribution is plain data. `definePlugin` throws `InvalidContributionError` for one that is unknown or malformed.

## 0.2.0

### Minor Changes

- f439328: Restrict capability permissions to the fixed read/write Zod enum. Infer Permission from that schema, remove plugin-derived permission generics, and throw InvalidPropertyError for invalid permission values. Permission metadata now uses PermissionDefinition.

## 0.1.0

### Minor Changes

- 5dcd56b: Use @jfdevelops/create-error to define a shared SDK error family, preserving capability error codes and introducing typed definition/onboarding errors with safe serialization.
- 42616f8: Replace category errors with concrete classes extending the configured error factory. Error codes and categories are fixed definition metadata; instance context is validated separately. Replace new CapabilityError('invalid_input') with new InvalidInputError(), and catch concrete classes or SdkError. Remove category code-union exports.
- 5ecd7b0: Add a headless onboarding proof with conditional steps, ordered choices, dynamic sources and form-core answer storage. This initial proof supports string-valued text, choice and resource prompts.
- 17b4cff: Add Standard Schema capability contracts, inferred server handlers and a transport-independent typed client. Validate inputs and outputs at execution, check host authorization per call, and return redacted boundary errors.
- 7ddb23e: Establish independently versioned SDK package boundaries.

### Patch Changes

- 3cc83db: Update create-error to 0.2.3 so inferred error blueprints support declaration generation without explicit type annotations. Add repository metadata to published packages for provenance.
- ec98dff: Organize custom errors into dedicated class, blueprint, schema and message modules while preserving package exports and safe error behavior.
- ca31f5e: Prevent setup application if its controller is disposed while submission is resolving resource choices.
- 09ecf2d: Use Zod as a runtime dependency for SDK-owned error schemas while preserving Standard Schema support for plugin contracts.
