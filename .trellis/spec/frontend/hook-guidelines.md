# Reactive Logic Guidelines

> Current reactive-logic patterns in this Solid project.

## Current State

No custom reactive helpers, data fetching, effects, signals, or reusable stateful
logic exist in the repository. React-style hooks are not part of the current
codebase.

## Solid Conventions

- Use Solid primitives when reactive logic becomes necessary; do not add React
  hooks such as `useState` or `useEffect`.
- Keep logic in its only consumer until reuse is real.
- Add a reusable helper only after checking existing entrypoints and components
  for equivalent behavior.

## Data Fetching

No data-fetching library or request pattern is installed or demonstrated. Do not
add a server-state dependency preemptively. Establish a pattern when the first
real API or browser-extension data flow is implemented.

## Naming

No naming convention exists for custom reactive helpers. Follow Solid ecosystem
terminology and the chosen primitive when the first helper is added; do not copy
React's `use*` convention by default.

## Avoid

- React hook APIs in Solid components.
- Wrapper helpers around a single Solid primitive without reuse.
- Documentation examples presented as repository code when no such code exists.
