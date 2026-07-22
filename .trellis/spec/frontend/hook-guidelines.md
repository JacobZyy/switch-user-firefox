# Reactive Logic Guidelines

> Current reactive-logic patterns in this Solid project.

## Popup Pattern

`entrypoints/popup/App.tsx` keeps transient interaction state in local
`createSignal` values and derives read-only state with `createMemo`. Initial
browser state is loaded from `onMount`; user-triggered async work remains in
event handlers.

```tsx
const [pending, setPending] = createSignal<string>()
const controlsLocked = createMemo(() => pending() !== undefined)

onMount(() => void initialize())
```

Capture signal values before passing an async closure through an untracked helper.
This keeps Solid's dependency model explicit and satisfies the installed
reactivity lint rule.

## Async Actions

The local `perform` helper provides one pending-operation gate and visible error
path. It does not contain login behavior. Core use cases remain Promise-returning
functions in `login-core.ts`.

- Disable conflicting controls while `pending` is set.
- Convert unknown errors to user-facing text at the UI boundary.
- Keep success handling in the initiating event so refresh/close behavior is
  visible.
- Do not add a query library, global store, or custom hook for this single popup.

## Data Fetching

UI code does not call `fetch`, cookies, tabs, or extension storage directly.
`App.tsx` calls core use cases; `login-core.ts` validates values returned by
`adapters.ts`.

## Avoid

- React hooks such as `useState` and `useEffect`.
- Reading Solid signals inside untracked async callbacks when the value can be
  captured at the event boundary.
- Wrapper helpers around a single primitive without reuse.
