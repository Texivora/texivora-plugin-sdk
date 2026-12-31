# @texivora/plugin-sdk

## Define a plugin

`definePlugin` takes one plugin. Every plugin has a `type` and a `name`. It can also say [who made it](#say-who-made-it) and more [about itself](#present-a-plugin), say [what can change](#edit-a-plugin) about it, [take `data-*` attributes](#take-data-attributes), and have a `version` to start at. [`@texivora/plugin-sdk-release`](../release/README.md) works out the versions after that one. The type is a general category, which decides the other fields:

| `type`    | What it adds                                               | Fields                                                                                              |
| --------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `assets`  | Content for the builder. It is data and runs no code       | `icons`                                                                                             |
| `feature` | Something an application can do                            | `queries`, `actions`, `components`, `placeholders`, `settings`, `uses`, `contributes`, `onboarding` |
| `ui`      | [Something to draw](#interface-plugins), for others to use | `props`, `parts`, `children`, `uses`, `render`                                                      |

A field from another type, such as `icons` on a `feature`, or a value of the wrong type is a TypeScript error. `definePlugin` checks the whole plugin again when it runs. Some rules are only checked then:

- A `name` has 1 to 100 characters after trimming.
- A `version` has three whole numbers, as in `1.0.0`, without a zero in front, such as `01`, and without a suffix, such as `-beta`. Each has at most 9 digits.
- An `author` follows the rules under [Say who made it](#say-who-made-it).
- An `assets` plugin has at least one kind of asset.
- The format and length of the icon file's path, the license's name and its address, and the number of icons follow the rules under [Assets](#assets).
- A `ui` plugin follows the rules under [Interface plugins](#interface-plugins).
- An `about` follows the rules under [Present a plugin](#present-a-plugin), and its sections have no extra fields.
- `components`, `placeholders`, `settings`, `uses` and `contributes` follow the rules under [Build on other plugins](#build-on-other-plugins).
- Onboarding in form mode has no `steps`, and in steps mode no top-level `prompts`.
- A condition inside `all` or `any` has no extra fields.

A plugin that breaks a rule throws `InvalidPluginError`. Its message names the field, such as `queries.list.label`, and never includes its value. It also names the plugin, unless its `name` is what is wrong. When no single field is wrong, as in an `assets` plugin without assets, the message only says which plugin it is, such as `Invalid plugin of Shapes`. An error that its own `contributes` or `render` throws comes through as it is. A plugin can't set its own `id`; one that does throws `AuthoredIdentityError`.

`definePlugin` returns the plugin with these methods. TypeScript offers the last two after `withEdits`:

| Method              | What it returns                                                                                          |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `isError(error)`    | [Whether something is an error of this plugin](#errors-of-a-plugin). An `assets` plugin does not have it |
| `describe(options)` | [Everything there is to show about it](#present-a-plugin)                                                |
| `withEdits(edits)`  | [The same plugin, of which these parts can change](#edit-a-plugin)                                       |
| `edit(changes)`     | [A new plugin with changes](#edit-a-plugin). Only there after `withEdits`                                |
| `editForm()`        | [What a form needs](#show-a-form-for-it) to ask for them. Only there after `withEdits`                   |

The result is a checked copy of what you pass. Spaces around its `name` and `author`, the texts and addresses in `about`, and the license are removed. TypeScript treats the copy as read-only. Its own fields, `author`, `edits`, `queries`, `actions`, `components`, `placeholders`, `settings` and the lists in `about` and `onboarding` are frozen too, but not every object deeper in it, such as `icons.license`. Use `edit` to change it. Its methods are not enumerable, so a copy of it, such as a spread or JSON, leaves them out. To get them back, load the copy.

### Say who made it

`author` is a name. When others made a part of the plugin, such as the icons it brings, give each part a name:

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  author: { plugin: 'Texivora', icons: 'Harbor' },
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/shapes/license' },
    count: 1200,
  },
});

shapes.describe().authors;
// [
//   { id: 'plugin', label: 'Plugin by', name: 'Texivora' },
//   { id: 'icons', label: 'Icons by', name: 'Harbor' },
// ]
```

`author: 'Texivora'` says the same as `author: { plugin: 'Texivora' }`. You choose the parts. Only `icons` and `plugin`, in lowercase, are used in a [generated description](#present-a-plugin). There can be 1 to 10 parts. A part has 1 to 40 characters: letters from `a` to `z` in either case, digits and hyphens, starting with a letter. A name has 1 to 200 characters after trimming.

### Share defaults between plugins

When your plugins have fields in common, such as their author, `createDefinePlugin` makes a `definePlugin` that fills them in:

```ts
import { createDefinePlugin } from '@texivora/plugin-sdk';

const defineOurPlugin = createDefinePlugin({ author: 'Texivora' });

const notes = defineOurPlugin({ type: 'feature', name: 'Notes' });
const shapes = defineOurPlugin({
  type: 'assets',
  name: 'Shapes',
  author: { plugin: 'Texivora', icons: 'Harbor' },
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/shapes/license' },
  },
});

notes.author; // 'Texivora'
shapes.author; // { plugin: 'Texivora', icons: 'Harbor' }
```

- It takes every field that `definePlugin` takes, and none is required. A plugin can leave out a field that has a default, also its `type` or `name`.
- A plugin's own field replaces the whole default. The two are not combined, so with a default `uses`, a plugin that has `uses` lists every plugin it uses, also those that a default `contributes` or `render` needs.
- To leave out a default `author`, `version` or `about`, set it to `undefined` in the plugin.
- What the defaults add has its types too: `contributes` and `render` of a plugin are given what is in a default `uses`, and `render` the default `props`.
- The defaults are checked together with each plugin, by the [rules of `definePlugin`](#define-a-plugin). A wrong value, or a default for a field that the plugin's type does not have, throws when you define a plugin, not when you call `createDefinePlugin`.

In React, use [`createDefinePlugin` of the React package](../react/README.md#define-a-ui-plugin) for `ui` plugins that are components as well.

What it returns has an `extend`, which makes another one with more defaults. Use it for a function for each type of plugin that you make:

```ts
import { createDefinePlugin } from '@texivora/plugin-sdk';

const defineOurPlugin = createDefinePlugin({
  author: 'Texivora',
  dataAttributes: true,
});

const defineFeaturePlugin = defineOurPlugin.extend({
  type: 'feature',
});
const defineUiPlugin = defineOurPlugin.extend({ type: 'ui' });

const notes = defineFeaturePlugin({ name: 'Notes' });

notes.author; // 'Texivora'
```

Those defaults replace the ones with the same name that it had, and the fields of a plugin replace both. You can `extend` the new one too.

### Take data attributes

A component refuses every prop that it does not declare, also `data-*` attributes such as those of tests and developer tools. With `dataAttributes`, the code that draws the components of a plugin can give them too:

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

const badge = definePlugin({
  type: 'ui',
  name: 'Badge',
  dataAttributes: true,
  props: { label: z.string() },
  render: ({ html, props }) => html.span({ children: props.label }),
});
```

- They go on the one element that is around everything `render` draws. If that is another `ui` plugin, it gets them if it takes them itself. An attribute that `render` sets keeps its own value. When `render` draws several things side by side, or an `each` without an element around it, they are left out.
- A component that is drawn by a React component of its own accepts them, and does not get them.
- A value is a string, a number or a boolean, or `undefined` to leave the attribute out. Another one is refused.
- Only code can give them, such as the `props` of `PluginView` in the React package. A view in `contributes` still can't have them.

To allow them in all your plugins, make it [a default](#share-defaults-between-plugins). A plugin with `dataAttributes: false` refuses them again.

### Load a stored plugin

`loadPlugin(value)` takes a plugin from elsewhere, such as one you stored as JSON. It checks the value as `definePlugin` does, throws the same errors, and returns a plugin with its methods:

```ts
import { definePlugin, loadPlugin } from '@texivora/plugin-sdk';

const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/shapes/license' },
  },
});

const stored = JSON.stringify(shapes);
const plugin = loadPlugin(JSON.parse(stored));

if (plugin.type === 'assets') {
  console.log(plugin.icons?.license.name); // MIT
}
```

Parse the JSON yourself first. A feature with a query, or with an action that has a schema, can't be stored as JSON, or copied with `structuredClone`, because schemas have functions. The same goes for a [`ui` plugin](#interface-plugins) with `props`. A spread keeps them. To check a plugin without an error being thrown, use `pluginSchema.safeParse(plugin)`. Only an error that its own `contributes`, `render` or schemas throw still comes through.

### Types of a plugin

`definePlugin` returns a `DefinedAssetPlugin`, a `DefinedFeaturePlugin` or a `DefinedUiPlugin`, after the plugin's `type`. Its type arguments hold what this plugin adds and its edits, if it has any, so your editor shows `DefinedAssetPlugin<{ readonly icons: … }, …>` and a client knows the names of a feature's queries. Its `name`, `author` and `about` have their general types, and the texts and numbers in `icons` are any `string` and `number`. `DefinedPlugin` is what `definePlugin` returns for one definition. `DefinePlugin` and `CreateDefinePlugin` are the types of the two functions, and `CreatedDefinePlugin` is what the second one returns. A package with a `definePlugin` of its own, as the React one has, makes its `createDefinePlugin` with `createDefinePluginOf`. `LoadedPlugin` is a plugin of any type, which is what `loadPlugin` returns.

`AssetPlugin`, `FeaturePlugin`, `UiPlugin` and `Plugin` are the same without the methods. They are what you pass to `definePlugin`, except that you can write `contributes` and `render` as functions there. A defined plugin can be used wherever one of these is asked for.

These types are exported for parts of a plugin:

- `PluginAuthor` is who made it: a name, or `PluginAuthors`, the names by part. `DescribedAuthor` is one of the `authors` that `describe()` returns.
- `PluginLicense` is under which terms it can be used.
- `PluginEdits` is what `withEdits` takes, and `AssetEdits` the same for an `assets` plugin.
- `PluginChanges` is what `edit` takes for some edits, and `FormValues` the values of the form for them. `AnyFormValues` has those that the form of any plugin can have.
- `EditForm` is what `editForm` returns, `EditField` is one of its fields, and `EditFieldName` is where a field's value is.
- `PluginMethods` has `describe`, and `EditMethods` has `edit` and `editForm`.

## Present a plugin

A plugin describes itself with `about`. It holds content only: an application decides what it looks like, so there is no markup, style or component in it.

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  about: {
    description: 'Simple shapes for diagrams.',
    category: 'Icons',
    icon: './icon.svg',
    sources: {
      website: { label: 'Website', url: 'https://example.com/shapes' },
      github: {
        label: 'GitHub',
        url: 'https://github.com/example/shapes',
        icon: './github.svg',
      },
    },
    sections: [
      {
        type: 'gallery',
        title: 'Some of its icons',
        items: [{ icon: 'circle' }, { icon: 'x', label: 'Cross' }],
      },
      { type: 'text', text: 'Every shape is one line thick.' },
    ],
  },
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/shapes/license' },
  },
});

const description = shapes.describe();
```

`about` is optional, and so is everything in it:

- `description` is one sentence on what the plugin is for, with 1 to 300 characters. Without one, a plugin that says how many icons it has gets a sentence such as `1,200 icons by Harbor.` It names who made the `icons`, or else the `plugin`, and is `1,200 icons.` when the `author` names neither.
- `category` is what people look for the plugin as, with 1 to 40 characters.
- `icon` is the plugin's own icon: the import specifier of an SVG, PNG or WebP file, such as `./icon.svg`. It follows the same path rules as [`icons.file`](#assets).
- `sources` are places that have more about the plugin, such as its website and its repository, in the order to show them. It is an object of at most 10, and its keys are names of your own. A name has 1 to 40 characters: letters from `a` to `z` in either case, digits and hyphens, starting with a letter. Each source has:
  - `label`, what people see, with 1 to 40 characters.
  - `url`, an https address of at most 500 characters.
  - `icon`, optional: the import specifier of an image, with the same rules as the plugin's own `icon`.
- `sections` is what the plugin's own page shows, in order, with at most 20 sections.

Each section has a `type` and an optional `title` of 1 to 100 characters:

| `type`    | What it shows                  | Fields                                                                                                                   |
| --------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `text`    | A paragraph                    | `text`, 1 to 2000 characters                                                                                             |
| `gallery` | Some of the plugin's own icons | 1 to 50 `items`, each an `icon` name and an optional `label`, 1 to 100 characters each                                   |
| `facts`   | Short facts, each with a label | 1 to 50 `items`, each a `label` of 1 to 100 characters, a `value` of 1 to 500 and an optional https `url` of at most 500 |

Lengths are counted after trimming. An icon can be in a gallery once, and a label in a list of facts once. A `feature` can have its own `icon`, but only an `assets` plugin can have a `gallery`, which shows the icons it brings. The SDK does not read the set of icons, so it can't tell whether an icon exists; the application decides what to show for one that doesn't.

`describe()` returns everything there is to show about a plugin of any type, as plain data that a server can send to a browser:

- `type` and `name`.
- `description`: the one in `about`, or a sentence made from `icons.count` and [who made the icons](#say-who-made-it). It is empty when the plugin has neither a description nor a count.
- `authors`: a list with the `id`, `label` and `name` of each part in `author`, where `id` is the part. It is empty when the plugin has no `author`.
- `category`. Without one, it is `Icons` for an `assets` plugin, `Feature` for a `feature` and `Interface` for a `ui` plugin.
- `sources`: a list with the `id`, `label` and `url` of each, where `id` is its key in `about.sources`. One that has an `icon` also gets an `iconUrl`, when you pass where you serve it. The list is empty without any.
- `iconUrl`, when the plugin has an `icon` and you pass where you serve it.
- `sections`: those of `about`, then what follows from the plugin's other fields. A plugin with icons gets its license, after a note on trademarks if they are `brands`. A feature gets a `facts` section for each placeholder it contributes to that has a `describe`, titled with the placeholder's `label`. One with queries or actions gets a section titled `What it can do`, with the labels of its queries under `Can read` and those of its actions under `Can change`. Authors don't repeat these.
- `preview`: the first gallery, to show where there is little room. It is left out when there is none.

Gallery items always have a `label` here, which is the icon's name unless the author gave one. When the application serves a plugin's files itself, say where in the same call:

```ts
const description = shapes.describe({
  licenseUrl: '/plugins/shapes.license.txt',
  iconUrl: '/plugins/shapes.icon.svg',
  sourceIconUrls: { github: '/plugins/shapes.github.svg' },
});
```

Without `licenseUrl`, the license links to `icons.license.url`. Without `iconUrl`, the description has no icon, because a browser can't load `about.icon` from the plugin's package. The same goes for a source that `sourceIconUrls` doesn't name. Show these icons with an `<img>`, never by adding an SVG's markup to the page, because the SDK does not check what is in the file.

To draw the result with React, use `createPluginRenderer` from `@texivora/plugin-sdk-react`.

`describePlugin(plugin, options)` does the same for a plugin that was not defined or loaded.

### Search plugins

`matchesSearch(description, search)` tells whether every word of a search is in what a plugin shows: its name, description, authors, category or the values of its facts. It does not look at the labels of facts, so `MIT` finds a license and `license` does not. Part of a word is enough, letter case and the order of the words don't matter, and an empty search matches every plugin. The third argument is a list of other words to find it by, such as an ID your application gave it:

```ts
import { matchesSearch, type PluginDescription } from '@texivora/plugin-sdk';

interface ListedPlugin extends PluginDescription {
  id: string;
}

function findPlugins(plugins: readonly ListedPlugin[], search: string) {
  return plugins.filter((plugin) => matchesSearch(plugin, search, [plugin.id]));
}
```

`listFacts(description)` returns the items of all `facts` sections in one list, such as the license.

## Edit a plugin

Nothing about a plugin can change until you say what can. Add `.withEdits()` to the plugin, and set what can change to `true`:

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  author: { plugin: 'Texivora', icons: 'Harbor' },
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/shapes/license' },
    count: 1200,
  },
}).withEdits({
  name: true,
  author: { icons: true },
  icons: { count: true },
});

const changed = shapes.edit({ name: 'Figures', icons: { count: 40 } });

changed.name; // Figures
changed.describe().description; // 40 icons by Harbor.
shapes.name; // Shapes
```

`withEdits` takes an object with the shape of the plugin. It can have `name`, `author` and `about`, and `icons` for an `assets` plugin. `true` lets all of a part change, and an object only the parts in it that are `true`, at any depth. Above, the author of the icons can change, but not who made the plugin. What you leave out or set to `false` can't change. Calling `withEdits` again replaces the edits.

When something can only change in some cases, put the condition in its place:

```ts
import { definePlugin } from '@texivora/plugin-sdk';

function defineShapes(author: string, isOwn: boolean) {
  return definePlugin({
    type: 'assets',
    name: 'Shapes',
    author,
    icons: {
      file: './icons.json',
      license: { name: 'MIT', url: 'https://example.com/shapes/license' },
      count: 1200,
    },
  }).withEdits({
    name: true,
    author: isOwn,
    icons: isOwn && { license: true, count: true },
  });
}
```

The plugin that `withEdits` returns stores the condition's result, not the condition. TypeScript accepts a change that only a condition allows, and `edit` refuses it when the condition was `false`.

`edit` returns a new plugin and leaves this one as it is. The new one can be edited in the same way. The changes have the shape of the plugin too:

- What you leave out stays the same, at any depth. Above, the icons keep their file and license.
- A list, such as `about.sections`, replaces the whole old list.
- An empty text removes what it is for. A plugin without `about.description` gets its generated one back. A text that a plugin needs, such as its `name`, can't be removed.
- An `author` that is only a name is the plugin's, and the other parts keep theirs. An empty name is only accepted for a part that has none yet, and changes nothing: who made something can be corrected, but not taken away.

TypeScript refuses a change that `withEdits` doesn't allow when you write the changes in the call, as above. It can miss one in a variable, so `edit` always checks again when it runs:

1. A change to something that isn't `true` throws `LockedFieldError`. Its message names the first one it finds, such as `icons.license`, or `icons` when nothing in `icons` can change.
2. If the plugin breaks a [rule](#define-a-plugin) after the changes, `edit` throws `InvalidPluginError`, which names the field too.

The plugin decides what can change. Your application decides who can change it, so check that before you call `edit`, and store the result yourself. The edits are part of the plugin, as `edits`, so a stored plugin still has them:

```ts
import { loadPlugin } from '@texivora/plugin-sdk';

function renamePlugin(stored: string, name: string, isOwner: boolean) {
  if (!isOwner) {
    throw new Error('Only its owner can edit this plugin.');
  }

  return JSON.stringify(loadPlugin(JSON.parse(stored)).edit({ name }));
}
```

What a loaded plugin lets change is only known when it runs. TypeScript accepts a change to any part of it that some plugin could change, and `edit` refuses the ones this plugin doesn't allow.

### Show a form for it

`editForm()` returns what a form needs for the texts that can change, without saying what it looks like. One form can then edit every plugin. It can ask for the name, `about.description`, the names in `author`, and the name and address of the icons' license. Other changes, such as the number of icons, are for your application to make.

- `fields`: the inputs, in order, as plain data. Each has a `name`, a `label`, a `type` of `text` or `url`, and whether it is `required`. For `author`, there is one for each part that can change and that has a name or is in the edits. A plugin without an author gets one for the plugin. They are only required when they already have a name. An input can have a `placeholder`, which is what the plugin shows when it is left empty.
- `values`: what the inputs start with, such as `{ name: 'Shapes', about: { description: '' } }`. Names in `author` are always by part here, such as `{ plugin: 'Harbor' }`. A field's `name` is the path of its value, such as `icons.license.url`. In TypeScript, a value that only a [condition](#edit-a-plugin) allows is optional, because the form doesn't ask for it when the condition was `false`.
- `schema`: a Zod schema for the values, with messages for people. Unlike `edit`, it needs all of them, so submit an empty description as `''`. It refuses anything that the form doesn't ask for. It is also a Standard Schema v1 validator, which form libraries accept.

```ts
import { loadPlugin } from '@texivora/plugin-sdk';

function saveForm(stored: string, submitted: unknown) {
  const plugin = loadPlugin(JSON.parse(stored));
  const { schema } = plugin.editForm();
  const result = schema.safeParse(submitted);

  return result.success ? plugin.edit(result.data) : result.error.issues;
}
```

The labels and messages are in English.

## Assets

An `assets` plugin holds at least one kind of asset. Icons are the only kind so far.

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const shapes = definePlugin({
  type: 'assets',
  name: 'Shapes',
  icons: {
    file: './icons.json',
    license: { name: 'MIT', url: 'https://example.com/shapes/license' },
  },
});
```

- `icons.file` is the import specifier of an Iconify JSON file, which holds the set's `prefix` and an `icons` object keyed by icon name. Use `./icons.json`, or a nested path such as `./sets/icons.json`, for a file in your plugin. Use `package/icons.json` or `@scope/package/icons.json` for one in a dependency. It must end in `.json`, in any letter case, and have at most 200 characters. A bare `icons.json`, `..` segments, absolute paths and web addresses are refused. Each folder and file name starts with a letter, a digit or an underscore, and can then also have dots and hyphens.
- `icons.license` is required. `name` is the license's name or SPDX identifier, with 1 to 100 characters after trimming. `url` is an https address of at most 500 characters.
- `icons.count` is how many icons the set has, a positive safe integer. It is optional.
- `icons.brands: true` marks logos, whose owners may restrict how they are used. Leave it out for other icons.

The SDK does not read the icon file, so a host must check the icons themselves before drawing them.

## Features

A `feature` can have `queries`, `actions`, `components`, `onboarding`, and what it needs to [build on other plugins](#build-on-other-plugins); all are optional. A **query** looks something up, and an **action** does something. The definition says what each one takes and gives back, and the code for it stays on the server. This example uses Zod for the schemas:

```ts
import { createClient, definePlugin, defineServer } from '@texivora/plugin-sdk';
import { z } from 'zod';

const note = z.object({ id: z.string(), title: z.string() });

const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  queries: {
    list: { label: 'See notes', output: z.array(note) },
  },
  actions: {
    create: {
      label: 'Write notes',
      input: z.object({ title: z.string().min(1) }),
      output: note,
    },
    // Only Notes builds on this one.
    tidy: { label: 'Tidy up notes', internal: true },
  },
});

const saved: z.infer<typeof note>[] = [];

const server = defineServer(notes, {
  queries: { list: () => saved },
  actions: {
    create: (context, input) => {
      const created = { id: context.executionId, title: input.title };
      saved.push(created);

      return created;
    },
    tidy: () => {
      saved.length = 0;
    },
  },
});
```

- Each query and action is a permission of its own. Its `label`, of 1 to 100 characters after trimming, says what it lets someone do, for whoever decides who can use it.
- `input` and `output` are Standard Schema v1 validators. Without an `input`, it takes nothing. A query always has an `output`. An action without one gives nothing back.
- Other plugins can [build on](#build-on-other-plugins) each one. With `internal: true`, only its own plugin can. That is no permission: the plugin's client and server have the internal ones too, and the server checks who can use them.
- A plugin uses a name once in all of its `queries`, `actions`, `components`, `placeholders` and `settings` together.
- With `browser: true`, it only does something in the browser of whoever asks, such as opening a dialog. The host's `run` does it and gives back what its `output` says. No server knows it, so do not send it to one, and there is nobody to allow it to.
- `defineServer` takes a function for each other query and action, internal or not.

Handlers infer validated input types and the output schema's input type. Both query and action handler maps must be supplied, including empty maps. Missing or extra handlers are rejected at binding time; invalid validators are rejected when defining or binding a plugin. Output validation produces the final result type. Input and output schema validation may be asynchronous; keep schema transformations free of side effects.

The server's `execute(request, host)` accepts an unknown wire request. A trusted host provides the execution ID, the actor and the scope, plus an authorization callback that must return exactly true. The scope has the workspace and the installation, and the application too unless the plugin runs for the whole workspace. `execute` refuses malformed requests and unknown capabilities, then copies the host's context with `structuredClone`, and only then calls the callback. Input validation and the handler come after it. A context that can't be copied is refused as a denied permission, without calling the callback. That callback gets the `kind` and `name` of the query or action, and must enforce authenticated identity, enabled installation state, current scope, revocation and whether the actor can use it. Context is never taken from request properties. This library supplies a boundary, not the platform's authorization policy or persistence implementation.

`createClient(notes, transport)` offers `action('create', { title: 'Hello' })` and typed `query` calls. A capability without an input schema accepts no input argument, and one whose schema takes `undefined` can be called without it. The transport must route the request to `execute` with trusted server context and return its validated output. Its type is `Client`. The client does not reapply schemas or validate arbitrary transport responses: this preserves transformed outputs. Encoding, HTTP endpoints, authentication transport, installation routing, retries and wire serialization remain host responsibilities. Do not expose arbitrary execution hosts to clients.

A query or an action that fails throws [its own error](#errors-of-a-plugin). A request that is not one throws an `InvalidRequestError`, and one for a name that the plugin does not have an `UnknownCapabilityError`. The SDK emits no logs and does not provide transactions, audit, idempotency, query-purity enforcement or public/AI exposure. An output failure does not roll back a handler's effects. Keep implementation modules on the server and pass only contracts to client code.

### Keep data in tables

A plugin describes the rows it keeps, and gives its tables to `defineServer`. It never names a database. The host decides where and how the rows are stored.

```ts
import { definePlugin, defineServer } from '@texivora/plugin-sdk';
import { z } from 'zod';

const task = z.object({
  id: z.string(),
  title: z.string(),
  revision: z.number().int(),
});

const tasks = definePlugin({
  type: 'feature',
  name: 'Tasks',
  queries: { list: { label: 'See tasks', output: z.array(task) } },
  actions: {
    create: { label: 'Add tasks', input: z.string(), output: task },
    rename: { label: 'Change tasks', input: task },
  },
});

const tasksServer = defineServer(tasks, {
  tables: {
    tasks: {
      belongsTo: 'project',
      columns: {
        title: z.string().trim().min(1).max(200),
        revision: z.number().int(),
      },
    },
  },
  queries: {
    list: ({ tables }) => tables.tasks.find({ orderBy: 'title', limit: 100 }),
  },
  actions: {
    create: async ({ commit }, title) => {
      const [created] = await commit((tables) => [
        tables.tasks.insert({ title, revision: 1 }),
      ]);

      return created;
    },
    rename: async ({ commit }, { id, title, revision }) => {
      await commit((tables) => [
        // Refused when someone else changed the task in the meantime.
        tables.tasks.update(
          { id, revision },
          { title, revision: revision + 1 },
        ),
      ]);
    },
  },
});
```

- `belongsTo` says whose each row is: a `project`, which is the application of the call, or a `workspace`. A plugin only reaches rows that it runs for. When it runs for a whole workspace, using a table of a project is an error, so look at `scope.applicationId` first. The tables above need a project.
- `columns` has a Standard Schema v1 validator of plain data for each column. The names follow the rule for [other names](#build-on-other-plugins). Every row also has an `id`, so that is no column, and neither are `workspaceId`, `applicationId` and `installationId`, which the host keeps. A column that can be empty is `null` then: use `.nullable()`, with `.default(null)` to leave it out of a new row. A schema that returns `undefined` is refused.

**`tables` reads.** `find` gives rows, and takes:

| Option    | What it does                                                                                                                                                               |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `where`   | Only rows with exactly these values: texts, numbers, booleans or `null`. `{ anyOf: [...] }` takes any of several. Without it, every row of the project or workspace counts |
| `orderBy` | A column, or `{ column, descending }`. Rows with the same value are ordered by `id` in the same direction, and so are all of them without it                               |
| `limit`   | How many rows at most, from 1 to 1000. It is required                                                                                                                      |
| `after`   | The last row of the page before, for the next page. It needs the `id` and the column in `orderBy`                                                                          |

**`commit` writes, and only an action has it.** It makes all the changes in its list or none, and gives back what each one wrote:

- `insert(row)` gives the new row. A row without an `id` gets one.
- `update(where, values)` gives the changed rows. If there is no such row, the whole `commit` is refused.
- `delete(where)` gives the deleted rows. It is fine when there are none.

`update` and `delete` need at least one column in `where`. The SDK checks new values with the schemas of their columns, and stores what those return. What you look for in `where` is what was stored, and only TypeScript checks that it fits its column.

- When the host refuses a `commit`, it throws a `PermissionDeniedError`, and nothing of that `commit` is written. The host checks in the same write that the actor may still use this action.
- When a value or a column is wrong, the host never gets the `commit` or `find`.
- If the function does not catch it, the call ends with [the error](#errors-of-a-plugin) of the action. Its `step` is `permission` for the first and `running` for the second. An earlier `commit` of the same call stays, so put changes that belong together in one.
- `tables` and `commit` only work until the function is done. They are of no use in a later call.

`defineServer` throws an `InvalidPluginError` for a table that is not described well. Outside of the call, add `satisfies Table` to one table, or `satisfies PluginTables` to an object of them. TypeScript then checks them there and knows their exact types.

A host needs `storage` to run a plugin with tables. It is a function that gets the tables, the `kind` and `name` of the query or action, and the context, once the call is authorized. Without it, every call that is allowed and has the right input fails while `running`. It returns two functions:

- `find` gets `table`, `where`, `orderBy`, `limit` and `after`, and returns the rows. In `where`, each column has a list of the values that count. The order is by the column in `orderBy` and then by `id`, both in the same direction, and `after` follows it.
- `commit` gets a list of changes, each with a `type` of `insert`, `update` or `delete`, and returns a list of rows for each. It makes them in one write or none. It throws a `PermissionDeniedError`, or any error with the code `permission_denied`, when the actor may no longer use the action or an `update` finds no row.

The host has to keep both to rows of this plugin and of the scope: of its application for a table that belongs to a project, and of its workspace for any other. Two plugins can use the same name for a table. The rows it returns go to the plugin, so they must not be objects that the host still uses. It also makes the tables in its database. The types are `Table`, `Row`, `NewRow`, `Where`, `Find`, `Change`, `Commit`, `TableReader`, `TableWriter`, `PluginTables`, `PluginStorage`, `StoredFind`, `StoredWhere` and `StoredChange`, and `QueryContext` and `ActionContext` for what a function gets.

### Keep files

An action can keep a file, such as a font, and remember it by its `id`:

```ts
actions: {
  add: async ({ files, commit }, { family, bytes }) => {
    const file = await files.save({ bytes, contentType: 'font/woff2' });

    await commit((tables) => [tables.fonts.insert({ family, file })]);
  },
},
```

`save` takes the `bytes` as a `Uint8Array`, and a `contentType`. The `id` comes from the bytes, so saving the same ones again gives the same `id` and no second file. A file is saved at once and not with a `commit`, so it stays when the action fails after that.

`open` finds a file again by its `id`. A query can use it too, but has no `save`. This `license` query has [`file()`](#take-a-file-that-someone-chose) in its `input`, and `z.string().optional()` as its `output`:

```ts
queries: {
  license: async ({ files }, { file }) => {
    const opened = await files.open(file);

    return opened && new TextDecoder().decode(await opened.bytes());
  },
},
```

It gives the `contentType`, the `size` in bytes, and `bytes()`, which reads what is in the file as a `Uint8Array`. For an `id` that the plugin has no file with, it gives `undefined`. It throws for something that can't be an `id`. Both `save` and `open` only work until the function of the query or action is done.

#### Take a file that someone chose

A query or an action takes a file with `file()` in its `input`:

```ts
import { definePlugin, file } from '@texivora/plugin-sdk';
import { z } from 'zod';

const fonts = definePlugin({
  type: 'feature',
  name: 'Fonts',
  actions: {
    upload: {
      label: 'Upload a font',
      input: z.strictObject({ family: z.string(), font: file() }),
    },
  },
});
```

A view gives it the `File` or `Blob`, such as `action('upload', { family, font })`. The host uploads that first, so the function on the server gets the `id` of the file, to `open` it with. Whoever has no view, such as an agent, gives an `id`. The `contentType` is what the host kept with it. That can be what the browser said, so check what is in the file before you rely on it.

#### Host the files

A host needs `saveFile` for `save` and `openFile` for `open`. Without its own one, each throws.

- `saveFile` gets the file, which is its `id`, `bytes` and `contentType`, and the context. It keeps the file for this plugin and the scope, and limits how big it can be.
- `openFile` gets the `id` and the context, and gives the file or `undefined`. It must never give one of another plugin or scope.

`withUploads(input, upload)` is for a host that sends an input to its server. It gives a copy where each `Blob` is replaced by the `id` that `upload` returned for it. It finds the input itself, and those in arrays and plain objects, but not in an instance of a class. `hasFiles(input)` tells whether there is one. The `PluginHost` of `@texivora/plugin-sdk-react` does that itself, with [`files`](../react/README.md#give-and-read-files). The types are `NewFile`, `StoredFile`, `OpenedFile`, `PluginFiles`, `PluginFileReader` and `FileSchema`.

### Use another plugin on the server

A query or an action gets `use` for the features in the `uses` of its plugin, as a view has `usePlugin`. This action makes a PDF and puts it in a file of another plugin:

```ts
import { definePlugin, defineServer, file } from '@texivora/plugin-sdk';
import { z } from 'zod';

const documents = definePlugin({
  type: 'feature',
  name: 'Documents',
  queries: {
    read: {
      label: 'Read a document',
      input: z.strictObject({ id: z.string() }),
      output: z.strictObject({ content: file() }),
    },
  },
  actions: {
    replace: {
      label: 'Replace a document',
      input: z.strictObject({ id: z.string(), content: file() }),
    },
  },
});

const printer = definePlugin({
  type: 'feature',
  name: 'Printer',
  uses: { documents },
  actions: {
    print: {
      label: 'Make a PDF',
      input: z.strictObject({ source: z.string(), result: z.string() }),
    },
  },
});

const printerServer = defineServer(printer, {
  queries: {},
  actions: {
    print: async ({ use }, { source, result }) => {
      const { query, action, openFile } = use(documents);
      const { content } = await query('read', { id: source });
      const opened = await openFile(content);

      if (!opened) {
        throw new printer.errors.print('This document is not there any more.');
      }

      const pdf = await makePdf(await opened.bytes());
      await action('replace', { id: result, content: new Blob([pdf]) });
    },
  },
});
```

`makePdf` stands for your own code. It gives the bytes of the PDF as a `Uint8Array<ArrayBuffer>`, such as from `new Uint8Array(await response.arrayBuffer())`.

- `query` and `action` take and give the same as in a view, for everything that is not `internal` or `browser`. What `use` gives to a query has no `action`.
- `openFile` gives a file of the other plugin, the same way as [`files.open`](#keep-files) gives one of its own.
- For a `file()` in the input, give a `Blob`. The other plugin then has that file.
- The other plugin checks its input, and the host checks that the person can use it, as if they did so themselves. If it fails and its author gave a [reason](#say-why), people read that, unless you catch the error.
- What the other plugin saves with its `commit` is saved then. It stays when your action fails after that, unless the host saves everything together.

`use` throws an `UnusedPluginError` for a plugin that is not in `uses`. Unless you catch that, whoever asked gets the [error of your query or action](#errors-of-a-plugin), like for anything else that it throws. `use` only works until the function of the query or action is done. The types are `PluginAccess` for an action and `PluginReader` for a query.

#### Host the use of other plugins

A host needs `usePlugin` for `query` and `action`, `giveFile` for a `Blob` in their input, and `openFileOf` for `openFile`. Without its own one, each throws.

All three get the context of the plugin that called `use`. Its `installationId` is of that plugin, so find the installation of the other one in the same workspace and application, and use that.

- `usePlugin` gets the other plugin, the request and the context. It runs the request with `execute` of that plugin's server and gives the result. Pass `authorize` as for any other request, so that the person has to be allowed to use both plugins.
- `giveFile` gets the other plugin, an object with the `file` as a `Blob` and the `kind` and `name` of the query or action it is for, and the context. It keeps the file for that plugin and the scope, and gives the `id`. It is called before `usePlugin`, so check first that the person can use that query or action.
- `openFileOf` gets the other plugin, the `id` and the context, and gives the file or `undefined`. It must never give one of another plugin or scope, or one that the person can't open.

### Build on other plugins

A `feature` can build on others through these optional fields:

| Field          | What it says                                                                    |
| -------------- | ------------------------------------------------------------------------------- |
| `settings`     | Values that the plugin owns and others can change                               |
| `placeholders` | Spots that others put things in                                                 |
| `components`   | [What it can draw](#draw-something-in-a-placeholder), for itself and for others |
| `uses`         | The defined features it builds on, by names of your own                         |
| `contributes`  | What it puts in the placeholders of the plugins it uses                         |

Others can also use its [queries and actions](#say-what-a-contribution-is-for). `internal: true` keeps a query, an action or a component to its own plugin.

The examples here build on each other. Each one shows what it imports, and takes the plugins from the ones before it.

The first plugins use nothing. One has a **setting**, with the values that others can choose from. The other has a **placeholder**, with a schema of what it accepts:

```ts
import { definePlugin, settingChangeSchema } from '@texivora/plugin-sdk';
import { z } from 'zod';

const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  settings: {
    colorScheme: {
      label: 'Color scheme',
      options: [
        { value: 'light', label: 'Light' },
        { value: 'dark', label: 'Dark' },
      ],
    },
  },
});

const editor = definePlugin({
  type: 'feature',
  name: 'Editor',
  placeholders: {
    elementActions: {
      label: 'What elements can do',
      accepts: z.strictObject({
        label: z.string(),
        description: z.string(),
        does: settingChangeSchema,
      }),
      describe: ({ label, description }) => ({ label, value: description }),
    },
  },
});
```

Another plugin uses both. `contributes` is given everything of the used plugins that is not internal:

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const themeToggle = definePlugin({
  type: 'feature',
  name: 'Theme toggle',
  uses: { theme, editor },
  contributes: ({ theme, editor }) => [
    editor.elementActions.add({
      key: 'toggleTheme',
      label: 'Toggle theme',
      description: 'Switches between light and dark.',
      does: theme.colorScheme.cycle([
        { value: 'light', icon: './light.svg' },
        'dark',
      ]),
    }),
  ],
});
```

TypeScript checks the fields that a placeholder takes and the values that a setting has. `definePlugin` calls `contributes` once and checks everything again, so a defined plugin has a frozen list of contributions there instead of the function.

- Names in `queries`, `actions`, `components`, `placeholders`, `settings` and `uses`, and each `key`, have 1 to 40 characters: letters from `a` to `z` in either case and digits, starting with a letter. A `key` is used once for each placeholder, and a plugin has one name in `uses`.
- A setting has a `label` of 1 to 40 characters and at least one option. A `value` has 1 to 40 letters, digits and hyphens, not starting with a hyphen, and is unique in its setting. An option's `label` has 1 to 40 characters.
- A placeholder has a `label` of 1 to 100 characters and `accepts`, a Standard Schema v1 validator of an object that answers without a promise. It returns plain data, which is frozen. That is checked again when the plugin is edited, so checking its own output must change nothing: trimming a text is fine, and adding one to a number is not. It has no field named `key` or `needs`, because `add` takes those for itself.
- `describe`, optional, is how a contribution shows on the page of the plugin that made it: a fact under the placeholder's `label`. Without it, nothing shows there.
- `cycle` takes at least one value of the setting, each once. Pressing or choosing goes through them in the order you write them. Each can have an `icon`, the import specifier of an SVG file, which follows the same path rules as [`icons.file`](#assets).

`uses` takes the defined plugin itself, so it has to be defined first, and two plugins cannot use each other. If both need something of the other, move that into a third one that both use. JSON keeps neither the used plugins nor the schema of a placeholder, so `loadPlugin` refuses a JSON copy of a plugin that `uses` others or has a placeholder, a query, or an action with a schema. Keep such a plugin as code.

#### Draw something in a placeholder

A **component** is something that a plugin can draw. The definition says which props it takes and nothing about how it looks, so a server can read it without loading any UI code. With `internal: true`, only its own plugin can use it.

```ts
import { definePlugin, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

const person = z.strictObject({ id: z.string(), name: z.string() });

export const card = definePlugin({
  type: 'feature',
  name: 'Card',
  components: { card: { props: { label: z.string() } } },
});

const workspace = definePlugin({
  type: 'feature',
  name: 'Workspace',
  placeholders: {
    settings: {
      label: 'Settings',
      accepts: z.strictObject({ view: view() }),
    },
    personAccess: {
      label: 'What a person can do',
      accepts: z.strictObject({ view: view({ person }) }),
    },
  },
});

const roles = definePlugin({
  type: 'feature',
  name: 'Roles',
  uses: { card, workspace },
  components: {
    screen: {},
    choice: { props: { person } },
  },
  contributes: ({ card, workspace }, own) => [
    workspace.settings.add({ key: 'roles', view: own.screen() }),
    workspace.settings.add({ key: 'help', view: card.card({ label: 'Help' }) }),
    workspace.personAccess.add({ key: 'role', view: own.choice }),
  ],
});
```

`view` is the schema of a component to draw, for a placeholder to accept. The second argument of `contributes` has the plugin's own components, internal or not, and its [queries and actions](#say-what-a-contribution-is-for). There are three ways to use a component:

| Written as                     | Who gives the props                              |
| ------------------------------ | ------------------------------------------------ |
| `card.card({ label: … })`      | The plugin that contributes it                   |
| `own.choice`, not called       | The placeholder, when the host draws the view    |
| `card.card.with({ label: … })` | The plugin gives these, the placeholder the rest |

- `view({ person })` says that the placeholder gives a `person`. A component that needs another prop is a type error there, unless it is called with its props. One that takes fewer props is fine.
- `props` has a Standard Schema v1 validator for each prop, which answers without a promise. A prop is optional when its schema takes `undefined`. As in the rest of a contribution, what they return is plain data, and checking it again must change nothing.
- The name of a prop follows the rule for names above. It is not `key` or `ref`, which React keeps to itself, `children`, which is what goes inside it, or `css`, `part` or `parts`, which are for [its styles](#style-a-component).
- With `children: true`, other things go inside it. The code of a plugin puts them there with [`componentsOf`](../react/README.md#use-the-components-of-another-plugin), and an [interface plugin](#say-what-it-draws) in its `render`.
- A component without props is `{}`.
- A component that is called refuses a prop that it does not have. `definePlugin` checks those props, and throws an `InvalidPluginError`.
- The schemas in `view({ person })` are only for TypeScript. The host gives the values, and the schemas of the component check them.
- A view can be stored as JSON. The definition of a component with props cannot, because of its schemas, so keep that plugin as code.

To draw a component, see [`defineViews`](../react/README.md#draw-the-components-of-a-plugin) in `@texivora/plugin-sdk-react`.

#### Let a component do an action

A component that only knows how it looks can take an action as a prop. `doneBy` is the schema of one, and whoever uses the component chooses which action it does:

```ts
import { definePlugin, doneBy } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const tile = definePlugin({
  type: 'feature',
  name: 'Tile',
  components: {
    tile: {
      props: { label: z.string(), onPress: doneBy() },
      parts: ['root', 'label'],
    },
  },
});

// `workspace` is the one from above.
const search = definePlugin({
  type: 'feature',
  name: 'Search',
  actions: { open: { label: 'Search', browser: true } },
});

const searchTile = definePlugin({
  type: 'feature',
  name: 'Search tile',
  uses: { search, tile, workspace },
  contributes: ({ search, tile, workspace }) => [
    workspace.settings.add({
      key: 'search',
      view: tile.tile({
        label: 'Search',
        onPress: search.open,
        css: {
          root: `
            background: var(--primary);

            &:hover { transform: translateY(-2px); }
            @container (width < 300px) { padding: 0.5rem; }
          `,
        },
      }),
    }),
  ],
});
```

An action that needs an input gets it with `with`, such as `onPress: tabs.open.with({ screen: 'search' })`. Without that it is a type error there, and so is a query. The input is checked when the plugin is defined, and stored with it. So it has to be plain data, without a `Date` for example, and its schema has to answer without a promise. The view gets a function that does the action.

#### Let a component draw another one

A component can add what something does to any look. Here `link` makes whatever it is given open a screen, and knows nothing of how that looks. `view` is the schema of the prop, and has the props that `link` itself gives:

```ts
import { definePlugin, doneBy, view } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const link = definePlugin({
  type: 'feature',
  name: 'Link',
  components: {
    link: {
      props: {
        screen: z.string(),
        item: view({ onPress: doneBy(), isActive: z.boolean() }),
      },
    },
  },
});
```

`with` gives a component some of its props and leaves the others to the one who draws it. TypeScript reports a prop that neither gives:

```ts
// `workspace` and `tile` are the ones from above.
const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  uses: { link, tile, workspace },
  contributes: ({ link, tile, workspace }) => [
    workspace.settings.add({
      key: 'theme',
      view: link.link({
        screen: 'theme',
        item: tile.tile.with({ label: 'Theme' }),
      }),
    }),
  ],
});
```

`tile` takes no `isActive`, so it goes without. [In React](../react/README.md#draw-a-component-that-is-a-prop), the view of `link` gets a component for it.

- When `link` gives every prop that a component requires, the component itself is enough, such as `item: button.button` for one that only takes `onPress`.
- A component that is called, such as `tile.tile({ … })`, keeps its own props and gets nothing from `link`. Use `with` for one that `link` has to work with.

#### Style a component

`parts` names what a component is made of. Whoever uses it can then give each part CSS, with `css`, as `searchTile` does above. It is a list of at least one name, each used once, that follow the rule for names above. A name has to stay when the component is built differently, as others style it.

A part has one text, or a list of which a later one wins. It is CSS of up to 5,000 characters for each part, as in a rule for it: declarations, `&` with states and pseudo-elements, `@media`, `@container`, `@supports`, `@starting-style`, and `@keyframes`, whose names stay the part's own. A selector can say what is around the part, such as `:hover > &`.

The CSS stays with its part. `definePlugin` throws an `InvalidPluginError` for CSS of a part that the component does not have, and for CSS that:

- selects anything else, such as `& span` or `body`
- loads a file, such as with `url()`, or shows another element with `element()`
- names something for the whole page, such as with `anchor-name`, `container` or `view-transition-name`. `container-type` works, as it has no name
- has `</` in it, which could end the `<style>` element that it goes in
- uses another at-rule, such as `@import` or `@layer`
- has a `\` outside of quotes, or a value with quotes or brackets that are not closed

#### Say what a contribution is for

Someone who can't use an action has no use for its button. `needs` says which query or action a contribution is for, so a host can leave it out for them. `notes` is the one from [Features](#features):

```ts
import { definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

const drafts = definePlugin({
  type: 'feature',
  name: 'Drafts',
  uses: { notes, workspace },
  components: { screen: {} },
  queries: {
    unfinished: { label: 'See drafts', output: z.array(z.string()) },
  },
  contributes: ({ notes, workspace }, own) => [
    workspace.settings.add({
      key: 'drafts',
      view: own.screen(),
      needs: own.unfinished,
    }),
    workspace.settings.add({
      key: 'write',
      view: own.screen(),
      needs: notes.create,
    }),
  ],
});
```

It takes one of the plugin's own, or one of a plugin in `uses` that is not internal. `definePlugin` refuses any other. `needs` only decides what to show: the server still checks every call.

#### Let a plugin answer something

A placeholder can ask for a query, which the host then runs to get an answer. `answeredBy` says what the query is given and what it has to give back:

```ts
import { answeredBy, definePlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';

const member = z.strictObject({ id: z.string() });

const access = definePlugin({
  type: 'feature',
  name: 'Access',
  placeholders: {
    checkpoint: {
      label: 'Who can do what',
      accepts: z.strictObject({
        decides: answeredBy({ input: member, output: z.boolean() }),
      }),
    },
  },
});

const guests = definePlugin({
  type: 'feature',
  name: 'Guests',
  uses: { access },
  queries: {
    mayEnter: {
      label: 'See who may enter',
      input: member,
      output: z.boolean(),
    },
  },
  contributes: ({ access }, own) => [
    access.checkpoint.add({ key: 'guests', decides: own.mayEnter }),
  ],
});
```

An action, or a query that takes or gives something else, is a type error there. When the plugin is defined, only the form of the reference is checked. The host finds the query with [`resolveCapability`](#in-a-host), calls `execute` on the server of its `owner`, and checks the answer with a schema of its own.

#### In a host

Contributions are data. The SDK does not run them or know what a placeholder is for, so the application makes them work. In React, [`useContributions` and `PluginView`](../react/README.md#draw-what-is-in-a-placeholder) read a placeholder and draw its views. `useContributions` checks `needs` with [`allows`](../react/README.md#leave-out-what-someone-cant-use). Everything else is up to the application. Without React, so is checking `needs`:

```ts
import { changesSetting, contributionsTo } from '@texivora/plugin-sdk';

for (const { key, value } of contributionsTo(
  themeToggle,
  editor,
  'elementActions',
)) {
  if (changesSetting(themeToggle, value.does, theme, 'colorScheme')) {
    console.log(key, value.label, value.does.options);
  }
}
```

A defined plugin keeps each contribution as `{ to, key, value }`, with its `needs` if it has any. This is the one of `themeToggle`:

```json
{
  "to": { "uses": "editor", "name": "elementActions" },
  "key": "toggleTheme",
  "value": {
    "label": "Toggle theme",
    "description": "Switches between light and dark.",
    "does": {
      "type": "cycle",
      "setting": { "uses": "theme", "name": "colorScheme" },
      "options": [
        { "value": "light", "label": "Light", "icon": "./light.svg" },
        { "value": "dark", "label": "Dark" }
      ]
    }
  }
}
```

`uses` in `to` and `setting` is the name that `themeToggle` has for the other plugin. `cycle` copies each label from the setting.

`contributionsTo` returns what one plugin puts in one placeholder, in order and typed by what it accepts. `changesSetting` tells whether a change is of one setting, to values that the setting has. `settingChangeSchema` checks only the form of a change, so ask `changesSetting` before you apply one. Both functions compare the plugins themselves, so another plugin with the same names is not mistaken for yours. A plugin that was changed with `withEdits` or `edit` is still the same one, but one that is defined or loaded again is not. A host must check icons before drawing them, and leave out a change of a setting that it does not have.

A view is data too. `own.choice` is kept as `{ "type": "component", "component": { "name": "choice" } }`, and one that was called also has its `props`. One made with `with` has those too, and `"partial": true`. One of another plugin has the name in `uses` as well: `{ "uses": "card", "name": "card" }`. `resolveView` finds the plugin it belongs to and checks its props:

```ts
import { contributionsTo, resolveView } from '@texivora/plugin-sdk';

for (const { value } of contributionsTo(roles, workspace, 'personAccess')) {
  const { owner, name, props } = resolveView(roles, value.view, {
    person: { id: '1', name: 'Robin' },
  });

  console.log(owner.name, name, props);
}
```

Its third argument is what the placeholder gives. A component that was not called gets the props it takes from there, and the rest is left out. One that was called keeps its own props, and gets nothing from there. One made with `with` keeps its own and gets the others.

Two kinds of props need something from the host before it draws the view, as `PluginView` does in React:

- `actions` has the `owner` and `name` of each action that a prop does, and its `input` if it was given one. Put a function in `props` that runs it.
- `views` has the view of each prop that is another component. Put something in `props` that draws it: call `resolveView` with the same plugin and that view, and with what the component gives it.

`parts` has a class for each part and `css` its CSS, both `''` without any, and `styles` the CSS to put on the page for those classes. `resolveView` throws an `InvalidViewError` when the plugin cannot use the component, and [the error](#errors-of-a-plugin) of the component when a prop is wrong. `isSamePlugin` tells whether two plugins are the same one, for a host that has to find the code of `owner`. It compares them as `contributionsTo` does.

`needs` is data as well: `own.unfinished` is kept as `{ "kind": "query", "name": "unfinished" }`, and `notes.create` as `{ "kind": "action", "uses": "notes", "name": "create" }`. `contributionsTo` returns it next to `key` and `value`, and `resolveCapability` finds the plugin that it belongs to:

```ts
import { contributionsTo, resolveCapability } from '@texivora/plugin-sdk';

for (const { key, needs } of contributionsTo(drafts, workspace, 'settings')) {
  if (needs) {
    const { owner, name, capability } = resolveCapability(drafts, needs);

    console.log(key, owner.name, name, capability.label);
  }
}
```

`capability` is the query or action itself. `resolveCapability` throws an `UnknownCapabilityError` when the plugin has no such query or action and cannot use it either.

The types are `Setting`, `Placeholder`, `Query`, `Action`, `Capability`, `CapabilityName`, `CapabilityRef`, `CapabilityHandle`, `ActionRef`, `ActionRefSchema`, `QueryRef`, `QueryRefSchema`, `ResolvedCapability`, `Component`, `ComponentProps`, `ComponentHandle`, `Contribution`, `SettingChange`, `View`, `ViewSchema`, `ResolvedView`, `PartStyle`, `PartRef`, `UsedPlugins`, `PlaceholderName`, `Handles` and `OwnHandles`.

## Interface plugins

A `ui` plugin is one component, for other plugins to use. Its definition can say what it draws, so that no other code has to:

```ts
import { definePlugin, doneBy } from '@texivora/plugin-sdk';
import { z } from 'zod';

export const row = definePlugin({
  type: 'ui',
  name: 'Row',
  props: { label: z.string(), onPress: doneBy() },
  render: ({ html, props }) =>
    html.button({
      part: 'root',
      onClick: props.onPress,
      css: 'display: flex;',
      children: [html.span({ part: 'label', children: props.label })],
    }),
});

export const menuItem = definePlugin({
  type: 'ui',
  name: 'Menu item',
  uses: { row },
  props: { label: z.string(), onPress: doneBy() },
  render: ({ row, props }) =>
    row({
      label: props.label,
      onPress: props.onPress,
      css: { root: 'border-radius: 0.75rem;' },
    }),
});
```

A `feature` has it in its `uses`, and calls it in `contributes`. It is the component itself, so there is no name after it. `workspace` is the one from [above](#draw-something-in-a-placeholder):

```ts
const theme = definePlugin({
  type: 'feature',
  name: 'Theme',
  uses: { menuItem, workspace },
  actions: { open: { label: 'Open the theme', browser: true } },
  contributes: ({ menuItem, workspace }, own) => [
    workspace.settings.add({
      key: 'theme',
      view: menuItem({
        label: 'Theme',
        onPress: own.open,
        css: { label: 'font-weight: 600;' },
      }),
    }),
  ],
});
```

`props` is as for a [component](#draw-something-in-a-placeholder). `children: true` lets others put something inside it. `uses` only takes other `ui` plugins, and none by the name `html`, `props` or `children`, which `render` gets for something else. The type of a `ui` plugin is `DefinedUiPlugin`.

In React, use [`definePlugin` of the React package](../react/README.md#define-a-ui-plugin): what it returns is a component as well.

### Say what it draws

`render` gets `html`, `props`, a function for each plugin in `uses`, and `children` if the plugin has `children: true`. A function of `html` takes the options of the element, of which `children` is what goes inside: one thing or a list. That of a plugin takes its props, and `children` if that plugin has `children: true`.

`render` runs once, when the plugin is defined, and the plugin keeps what it gives as plain data. The values of the props are not known then: they can go in an option, a prop or inside something, but code can't read them. A condition such as `props.title ? 'Yes' : 'No'` always gives `'Yes'`, because `props.title` stands in for the value and is there either way. These functions decide with the value:

```ts
import { definePlugin, each, when } from '@texivora/plugin-sdk';
import { z } from 'zod';

const list = definePlugin({
  type: 'ui',
  name: 'List',
  props: {
    title: z.string().optional(),
    items: z.array(z.object({ label: z.string(), url: z.string() })),
  },
  render: ({ html, props }) =>
    html.section({
      part: 'root',
      children: [
        when(props.title, html.h2({ part: 'title', children: props.title })),
        html.ul({
          children: each(props.items, (item) =>
            html.li({
              children: html.a({ href: item.url, children: item.label }),
            }),
          ),
        }),
      ],
    }),
});
```

- `when(value, content, otherwise)` draws `content` if there is a value, and `otherwise`, which is optional, if there is none. `false`, an empty text and an empty list count as none. A prop that a used plugin requires does not take a value that can be missing, so give `content` as a function, which gets the value: `when(props.hint, (hint) => text({ content: hint }))`.
- `match(value, cases)` gives the one of `cases` that has the value as its name, for a prop that is one of a few texts. TypeScript reports one that is missing. Without a value, as for an optional prop, it gives nothing.
- `each(items, draw, key)` draws something for each item of a list. `key`, which is optional, gives what tells an item apart, such as `(item) => item.id`. Give one when the order can change and an item has a state, such as being open. Without it, the state stays at its place in the list.
- A prop of [`view`](#let-a-component-draw-another-one) can only go to a used plugin that takes one, or in the value of `when`. To draw one itself, a plugin needs [code](#draw-it-with-code).
- An element takes `children`, `part`, `css`, `onClick`, `alt`, `dir`, `disabled`, `height`, `hidden`, `href`, `htmlFor`, `lang`, `loading`, `rel`, `role`, `src`, `tabIndex`, `target`, `title`, `width`, and `aria-` and `data-` attributes. `onClick` takes a prop of [`doneBy`](#let-a-component-do-an-action).
- `htmlFor` takes a whole prop, such as `props.controlId`, and `definePlugin` refuses a text. It only does something when code gives that prop, so a label can't act on a control that is named in a definition, in a view or in a default.
- `html` has the elements for text, lists, links, buttons, labels, sections and images. None of them runs anything, and only an image loads something. `Tag` has their names. `hr` and `img` take no `children`, and `isVoidTag` tells a host that writes HTML which ones have no closing tag.
- A link goes to `http:`, `https:`, `mailto:` or `tel:`, or to an address that starts with `/`, `./`, `../`, `?` or `#`. `definePlugin` refuses any other, and one from a prop is left out when it is drawn.
- The `src` of an image is an address on the site of the host: it starts with `/`, `./` or `../`, but not with `//`, and has no spaces or backslashes. Any other is refused or left out in the same way. This checks only the address that the plugin gives: the page's `<base>` decides what it is relative to, and the site can redirect it. A host that must load images from nowhere else also needs a policy in the browser, such as the CSP `img-src 'self'`. An image without a text as `alt` gets an empty one, which says that it only decorates.

`definePlugin` throws an `InvalidPluginError` for what it can see then, such as a prop that a used plugin does not have, or a wrong value that is written in `render`. It can't check a value that comes from a prop: when that is wrong for a used plugin, drawing throws [the error](#errors-of-a-plugin) of that one.

A plugin with `children: true` says where they go, and others can then put something inside, also in their own `render`:

```ts
import { definePlugin } from '@texivora/plugin-sdk';

const panel = definePlugin({
  type: 'ui',
  name: 'Panel',
  children: true,
  render: ({ html, children }) => html.section({ part: 'root', children }),
});

const help = definePlugin({
  type: 'ui',
  name: 'Help',
  uses: { panel },
  render: ({ html, panel }) =>
    panel({ children: html.p({ children: 'Ask us anything.' }) }),
});
```

### Style it

`css` on an element is [the CSS of that part](#style-a-component), with the same limits, of which the 5,000 characters are for each text in a list. Whoever uses the plugin can add to it, and theirs wins over the same property, unless yours has `!important` or a stronger selector. `&[aria-current]` and `&[data-open="true"]` select a state of the part.

It can also be a list, with `when` and `match` for what depends on a prop. A later one wins:

```ts
import { definePlugin, match, when } from '@texivora/plugin-sdk';
import { z } from 'zod';

const badge = definePlugin({
  type: 'ui',
  name: 'Badge',
  props: {
    label: z.string(),
    isActive: z.boolean().optional(),
    size: z.enum(['small', 'large']),
  },
  render: ({ html, props }) =>
    html.span({
      part: 'root',
      css: [
        'border-radius: 1rem;',
        when(props.isActive, 'background: var(--accent);'),
        match(props.size, {
          small: 'padding: 0.25rem;',
          large: 'padding: 0.75rem;',
        }),
      ],
      children: props.label,
    }),
});
```

Use that rather than a selector for a look that others can change: `&[aria-current]` is stronger than the plain CSS of whoever uses the plugin.

The parts of a plugin follow from what it draws:

- Each `part` on an element is one.
- When all that it draws is another plugin without a `part`, it has the parts of that one, as `menuItem` above has those of `row`.
- `part` on a used plugin gives its `root` a name, and its other parts stay its own: with `row({ part: 'first', … })`, others style that row as `first`.

### Draw it with code

A plugin that needs state or a library, such as a dialog, leaves out `render` and names its `parts` itself. `definePlugin` refuses `parts` beside a `render` function. [`defineView`](../react/README.md#draw-a-ui-plugin) binds a React component to it.

### Draw it in another framework

The React package draws the `render` of a plugin with `drawUi`. For another framework, give it the plugin and a resolved view of it, in which the host has filled in [the actions and views](#in-a-host). This one gives the text of a plugin:

```ts
import {
  type DrawnNode,
  drawUi,
  type ResolvedView,
} from '@texivora/plugin-sdk';

function toText(node: DrawnNode, inside: string): string {
  if (typeof node === 'string') {
    return node;
  }

  switch (node.type) {
    case 'inside':
      return inside;
    case 'element':
      return node.children.map((child) => toText(child, inside)).join('');
    case 'used':
      return textOf(
        node.view,
        node.children.map((child) => toText(child, inside)).join(''),
      );
  }
}

export function textOf(view: ResolvedView, inside = ''): string {
  // One without `render` has no nodes: its own code draws it.
  return view.owner.type === 'ui'
    ? drawUi(view.owner, view)
        .nodes.map((node) => toText(node, inside))
        .join('')
    : '';
}
```

- `nodes` has what to put on the page: texts, elements, `used` for the view of another plugin with what is inside it, and `inside` for where the plugin's own children go. An item of a list can have a `key`.
- `styles` has the CSS that has to be on the page with it.
- The names of attributes are those of React, such as `tabIndex` and `htmlFor`.
- `htmlFor` is only there when code gave [the prop that it takes](#say-what-it-draws).
- `onClick` is the function that the host gave for the action. The promise it gives can reject, which is for the host to handle.

`resolveComponent(plugin, uiPart, props)` resolves a `ui` plugin that is drawn without a contribution. The types are `DrawnUi`, `DrawnNode` and `ResolvedAction`.

## Errors of a plugin

`definePlugin` makes an error for each query, action, component and placeholder of a feature, so an error says exactly where something went wrong. You set up nothing. A `ui` plugin has one for its component, which is called `component`: `menuItem.errors.component`. Here `notes` is the plugin from [Features](#features):

```ts
import type { CapabilityRequest } from '@texivora/plugin-sdk';

async function addNote(send: (request: CapabilityRequest) => Promise<unknown>) {
  try {
    return await createClient(notes, send).action('create', { title: 'Hi' });
  } catch (error) {
    if (notes.isError(error)) {
      console.log(error.message); // Notes › create failed while running
      console.log(error.part, error.step); // create running
    }

    throw error;
  }
}
```

- `notes.isError(error)` tells whether it is an error of this plugin. TypeScript then knows which names `part` can be.
- `notes.errors.create` is the class of one part, and `notes.Error` is what all of them are, for `instanceof`.
- `isPluginError(error)` tells whether it is an error of any plugin.

Each error has a `name` such as `NotesCreateError`, the name of the `plugin`, the `kind` and the name of the `part`, and the `step` that failed. `code` is a fixed text for each step:

| `step`       | What failed                                                    | `code`              |
| ------------ | -------------------------------------------------------------- | ------------------- |
| `input`      | A query or an action was given something else than its `input` | `invalid_input`     |
| `permission` | The person may not use it, or the host could not tell          | `permission_denied` |
| `running`    | The function for it threw something, or its storage failed     | `execution_failed`  |
| `output`     | It gave something else than its `output`                       | `invalid_output`    |
| `connection` | The client got no answer, or one that is not an error of it    | `no_answer`         |
| `props`      | A component was given something else than its `props`          | `invalid_props`     |
| `drawing`    | A component threw something while it was drawn                 | `drawing_failed`    |
| `accepting`  | A placeholder does not accept what a plugin puts in it         | `not_accepted`      |

An error can also have the `property` that was wrong, such as `title`, and never its value. An `accepting` error has the name of the other plugin in `from`. It is the `cause` of the `InvalidPluginError` that `definePlugin` throws for that plugin. Settings have no errors, because others only choose one of their values.

### Say why

An author can give a reason for people to read:

```ts
const limited = defineServer(notes, {
  queries: { list: () => [] },
  actions: {
    create: (context, { title }) => {
      if (title.length > 500) {
        throw new notes.errors.create('A title can have 500 characters.');
      }

      return { id: context.executionId, title };
    },
    tidy: () => undefined,
  },
});
```

It is in `reason`, and at the end of the message. Write it for the person who uses the plugin, and put nothing secret in it.

### Send an error to a browser

The `cause` is what caused it, if there is something, for the logs of a server. For a value that a schema refused, that is the list of what was wrong. JSON leaves the `cause` out, and has the message and the fields above. When the transport of a client throws that JSON, or the error itself, the client throws the same error again, with its class:

```ts
import { isPluginError } from '@texivora/plugin-sdk';

function responseFor(error: unknown) {
  if (isPluginError(error)) {
    console.error(error, error.cause);

    return Response.json(error, { status: 400 });
  }

  return new Response(null, { status: 500 });
}
```

If the transport throws an [error of the SDK](#errors-of-the-sdk), such as an `UnknownCapabilityError`, the client throws the same one. For anything else it throws an error with the step `connection` and that as its `cause`.

A host that calls plugins in another way can use `pluginErrorFrom(plugin, name, error)`. It returns the error of that part, and wraps everything that is not one, also an error of the SDK. The step is then `connection`, or `drawing` for a component. It throws an `UnknownCapabilityError` when the plugin has no such part.

The types are `PluginError`, `PluginErrors`, `PartErrorClass`, `PluginErrorStep`, `PluginErrorData` and `ErrorMethods`.

## Errors of the SDK

Everything else that the SDK refuses has a class of its own, such as `InvalidPluginError`, `InvalidOrderError` or `SetupFailedError`. Catch one of these for a specific failure, or `SdkError` for any of them. The errors of a plugin are not an `SdkError`.

Each has a fixed `code`, and a `family` of `capability`, `definition` or `onboarding`. JSON has only the name, code and message, and never a `cause`. `InvalidPluginError`, `InvalidViewError` and `LockedFieldError` name the field, as in `new LockedFieldError({ property: 'icons.license' })`, and `InvalidPluginError` also the plugin, if it has a valid name. They never include the value of a field.

## Onboarding proof

Experimental headless onboarding proof. Define a plugin with `definePlugin({ type: 'feature', name, onboarding })`, then create an isolated controller with `createOnboarding(plugin, host)`. Definitions contain no registry identity. Form mode supplies `prompts`; steps mode supplies keyed `steps`, each containing prompts.

The initial API supports string-valued text, single-choice and resource prompts. Prompt keys must be globally unique and non-numeric. Conditions use `{ answer, equals }`, `{ all: [...] }` or `{ any: [...] }`. Ordering uses explicit order or declaration index, with stable ties; the first available option marked default wins. Required validation is built in. General schema validation, multiple selection, action prompts and persistent setup sessions remain future work.

Call `refresh()` to load visible resource sources. Sources declare answer dependencies; changing an answer triggers refreshed dependent lookups. The host receives only declared dependency answers and an AbortSignal. Use `retry(promptId)` after failure. Resource options follow the same shape as static options. The host must return safe labels and must not include credentials in values.

Subscribe with `subscribe(listener)` and read the cached `getSnapshot()`. `setAnswer`, `next`, `back` and `submit` update the headless flow. Submission refreshes resource sources and sends only visible answers to the host. The host must enforce schemas, current resource authorization and idempotency before applying setup. This SDK proof is not a server authorization boundary. Dispose controllers when their installation attempt ends; submissions already dispatched cannot be canceled by disposal.

Field answers are held by public APIs from `@jfdevelops/multi-step-form-core`, one stable instance per prompt. SDK steps are resolved separately so conditional visibility never changes field identity. This first adapter does not claim to delegate full step validation or navigation to the form library.
