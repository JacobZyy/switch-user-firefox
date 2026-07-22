# State Management

> Current state-management conventions in this project.

## Current State

The popup is static. The repository contains no local state, shared state, URL
state, persisted browser state, API state, or state-management dependency.

## Decision Order

When state first becomes necessary, use the smallest Solid or browser-platform
primitive that meets the concrete requirement:

1. Keep state in the component that owns it.
2. Pass values to nearby consumers before introducing shared state.
3. Use browser extension storage only for data that must survive reloads or be
   shared across extension contexts.
4. Add a state library only after native Solid and browser APIs measurably fall
   short.

This order is a constraint against speculative infrastructure, not evidence of an
existing state architecture.

## Server State

No server communication exists. There is no cache, synchronization, retry, or
request lifecycle convention.

## Avoid

- Global stores for popup-local values.
- Persisting derived values that can be computed from source state.
- Adding a state or query dependency before a real caller needs it.
