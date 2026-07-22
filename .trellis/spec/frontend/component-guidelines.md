# Component Guidelines

> Current Solid component and interaction patterns.

## Root Component

`entrypoints/popup/App.tsx` is the only component. Export it as a default named
function and keep the render entrypoint in `main.tsx`. Do not split static
one-use fragments into components merely to shorten the file.

The component consumes safe account/session summaries from `login-core.ts`; it
must never receive or render PPU credential material.

## Styling

- Use JSX `class`, Tailwind utilities, and daisyUI component classes.
- Define semantic colors through the custom daisyUI theme in `style.css`; avoid
  raw palette utilities in markup.
- Keep only cross-element behavior and the identity rail in global CSS.
- Preserve the 360 px popup width and reduced-motion override.

## Interaction and Accessibility

- Account selection is a native `<button>` so click, Enter, Space, disabled, and
  focus behavior are browser-native.
- Use `<details>` plus a focusable `<summary>` for copy/delete secondary actions.
- Pair inputs with labels and group add fields in a `<fieldset>`.
- Persistent errors and unsupported-domain states use `role="alert"`; transient
  completion messages use a polite live region.
- Every icon-only or ambiguous action requires an `aria-label`, and all custom
  focus states must remain visible.

## Avoid

- React APIs or `className`.
- Click handlers on non-interactive `<div>` elements.
- Hidden right-click-only actions.
- Rendering API strings with `innerHTML`.
