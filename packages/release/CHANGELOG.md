# @texivora/plugin-sdk-release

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
