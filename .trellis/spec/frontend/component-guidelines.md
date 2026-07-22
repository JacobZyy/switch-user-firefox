# Component Guidelines

> Current Solid component patterns in this project.

## Overview

The repository currently has one component,
`entrypoints/popup/App.tsx`. It uses a plain Solid function component, JSX, and
utility classes. No props or component composition conventions have emerged yet.

## Component Structure

- Export the root component as a default named function.
- Return JSX directly when no setup logic is needed.
- Keep the render entrypoint separate from the UI component.

```tsx
// entrypoints/popup/App.tsx
export default function App() {
  return (
    <main class="min-w-72 bg-base-200 p-4">
      <section class="card bg-base-100 shadow-sm">
        {/* content */}
      </section>
    </main>
  )
}
```

`entrypoints/popup/main.tsx` imports `App` and mounts it with Solid's `render`.

## Props Conventions

No component currently accepts props. Keep types local to the component until a
type has multiple consumers. Prefer Solid's type inference; introduce an explicit
props type when props first exist.

## Styling Patterns

- Use JSX `class`, not React's `className`.
- Use Tailwind utility classes and daisyUI component classes in markup.
- Keep global CSS in the entrypoint stylesheet. `style.css` currently imports
  Tailwind and registers daisyUI.
- No CSS Modules, CSS-in-JS, or component-specific stylesheet pattern exists.

## Accessibility

Use semantic HTML already demonstrated by `<main>`, `<section>`, and `<h1>`.
No interactive controls exist yet, so keyboard, focus, and labeling conventions
are not established.

## Avoid

- Do not introduce React APIs or `className`; this is a Solid project.
- Do not add a component abstraction for one static use.
- Do not claim a props, event, or composition convention without repository
  evidence.
