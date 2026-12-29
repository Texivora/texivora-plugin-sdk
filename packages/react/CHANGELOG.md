# @texivora/plugin-sdk-react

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
