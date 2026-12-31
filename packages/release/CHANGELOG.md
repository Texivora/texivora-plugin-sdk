# @texivora/plugin-sdk-release

## 0.2.8

### Patch Changes

- Updated dependencies [9edeaa8]
  - @texivora/plugin-sdk@0.28.0

## 0.2.7

### Patch Changes

- Updated dependencies [78ee9cb]
  - @texivora/plugin-sdk@0.27.0

## 0.2.6

### Patch Changes

- Updated dependencies [98ee683]
- Updated dependencies [8f462ea]
  - @texivora/plugin-sdk@0.26.0

## 0.2.5

### Patch Changes

- Updated dependencies [b46b095]
  - @texivora/plugin-sdk@0.25.0

## 0.2.4

### Patch Changes

- Updated dependencies [5a56e83]
  - @texivora/plugin-sdk@0.24.0

## 0.2.3

### Patch Changes

- Updated dependencies [8bc26d9]
  - @texivora/plugin-sdk@0.23.0

## 0.2.2

### Patch Changes

- Updated dependencies [9d6eaeb]
  - @texivora/plugin-sdk@0.22.0

## 0.2.1

### Patch Changes

- Updated dependencies [e9a642a]
- Updated dependencies [acc91b4]
- Updated dependencies [1dbb730]
  - @texivora/plugin-sdk@0.21.0

## 0.2.0

### Minor Changes

- 24df0ff: Define `ui` plugins: one component for other plugins to use, which can say what it draws without any code

### Patch Changes

- Updated dependencies [24df0ff]
  - @texivora/plugin-sdk@0.20.0

## 0.1.2

### Patch Changes

- 7b93f60: Style the parts of a component with CSS, let a component do an action, use the components of another plugin in a view, and mark queries and actions that only a browser runs
- Updated dependencies [7b93f60]
  - @texivora/plugin-sdk@0.19.0

## 0.1.1

### Patch Changes

- Updated dependencies [fe57dc7]
  - @texivora/plugin-sdk@0.18.0

## 0.1.0

### Minor Changes

- 9658183: The next version of a plugin follows from what changed in it.
  - `version` in `definePlugin` says where a plugin starts, which is `1.0.0` without it.
  - `nextRelease` in the new `@texivora/plugin-sdk-release` compares a plugin with its last release. It returns the next version by semver, and what changed.
  - A query or an action whose input can be `undefined` can be called without one.

### Patch Changes

- Updated dependencies [d47b361]
- Updated dependencies [1f14432]
- Updated dependencies [b676aac]
- Updated dependencies [9658183]
  - @texivora/plugin-sdk@0.17.0
