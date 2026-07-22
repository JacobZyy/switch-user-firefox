# Type Safety

> Current TypeScript and runtime-validation patterns.

## Compiler Contract

`tsconfig.json` extends WXT's strict generated configuration and enables Solid
JSX. `allowImportingTsExtensions` is enabled because the Node 24 regression check
imports the same TypeScript core module executed by WXT.

```json
{
  "compilerOptions": {
    "jsx": "preserve",
    "jsxImportSource": "solid-js",
    "allowImportingTsExtensions": true
  }
}
```

## Type Organization

- Keep types beside their only owner.
- Export `Account` and safe snapshot types from `login-core.ts` because the UI
  consumes them.
- Keep credential-bearing `LoginIdentity` and `StoredExternalSession` private to
  the core.
- Use WXT's `Browser` types at the adapter boundary; do not create a local browser
  API facsimile.

## Runtime Validation

Fetch responses, storage values, import JSON, tabs, and cookies cross runtime
boundaries. Adapters return `unknown` where the platform cannot prove the payload;
the core narrows with `isRecord`, string, finite-number, and schema checks before
constructing domain objects.

Type assertions do not replace validation. The accepted assertions are:

- JSON parsing to `unknown`.
- Event-target narrowing where the DOM event type cannot infer the input element.
- The fixed root mount assertion in `main.tsx`, backed by `index.html`.

## Avoid

- `any`, ignored TypeScript errors, or unchecked API casts.
- Exporting credential-bearing types to the UI.
- Editing generated `.wxt/` declarations.
- Removing `.ts` from imports used by the direct Node check without changing its
  execution contract.
