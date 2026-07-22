# Type Safety

> Current TypeScript patterns in this project.

## Overview

All frontend source and configuration code uses TypeScript. `tsconfig.json`
extends WXT's generated configuration and configures Solid JSX:

```json
{
  "extends": "./.wxt/tsconfig.json",
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "solid-js"
  }
}
```

`pnpm compile` runs `tsc --noEmit`.

## Type Organization

- Keep types beside their only consumer.
- No shared type directory or public type contract exists.
- Prefer inference for values and components when the type is clear.
- Create shared types only when multiple files consume the same contract.

## Runtime Validation

No validation library or untrusted input boundary exists yet. TypeScript types do
not replace runtime validation when external API, storage, message, or user input
is introduced.

## Existing Assertion

`entrypoints/popup/main.tsx` uses one non-null assertion at the fixed HTML mount
boundary:

```tsx
render(() => <App />, document.getElementById('root')!)
```

The matching `id="root"` is declared in `entrypoints/popup/index.html`. This
assertion is specific to that bundled HTML contract, not a general preference for
assertions.

## Avoid

- `any` when a concrete or `unknown` type can describe the value.
- Type assertions used to bypass an unresolved contract.
- Shared type files for types with one consumer.
- Changing generated `.wxt/` types directly.
