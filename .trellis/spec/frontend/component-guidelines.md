# Component Guidelines

> Current Solid component and interaction patterns.

## Root Component

`entrypoints/popup/App.tsx` is the only component. Export it as a default named
function with `surface` (`popup` or `add`) and optional `targetTabId` props.
`main.tsx` parses the static URL mode once and owns the root render. Do not split
static one-use fragments into components merely to shorten the file.

The component consumes safe account/session summaries from `login-core.ts`; it
must never receive or render PPU credential material.

## Styling

- Use JSX `class`, Tailwind utilities, and daisyUI component classes.
- Load `@catppuccin/daisyui@2.1.1` through
  `createCatppuccinPlugin('frappe')`; disable built-in daisyUI themes and keep
  using semantic color utilities.
- Load `@iconify/tailwind4` with the local `@iconify-json/lucide` collection.
  Use static icon selectors so production CSS contains only referenced icons;
  do not add a runtime icon component.
- Keep only cross-element behavior and surface sizing in global CSS.
- Preserve the 360 px popup width and reduced-motion override.

## Interaction and Accessibility

- Each account row uses an absolutely positioned native `<button>` as its full
  switch target. Nickname copy, UID copy, and delete are sibling icon-only
  buttons layered above it. Never nest action buttons or make copy/delete bubble
  into switching.
- Show the stored portrait with daisyUI `avatar`; use a stable Lucide fallback
  when it is absent. Keep avatar images decorative because adjacent account text
  already supplies the accessible identity.
- Pair inputs with labels and group add fields in a `<fieldset>`.
- Persistent errors and unsupported-domain states use `role="alert"`; transient
  completion messages use a polite live region.
- Every icon-only or ambiguous action requires an `aria-label`, and all custom
  focus states must remain visible.

## Firefox Popup IME Boundary

On the supported Zen/Firefox runtime, toolbar popup editors receive raw key
events but no `compositionstart`, `compositionupdate`, `compositionend`, or
composition input events. The identical extension page receives complete
composition events as a normal tab. This failure happens before application
code; controlled-value guards and synthetic events cannot repair it.

Required CJK text entry therefore belongs to the `add` tab surface. Keep its
nickname input uncontrolled so Solid also performs no unnecessary value writes
during a valid native composition:

```tsx
<input
  onInput={event => setNickname(event.currentTarget.value)}
/>
```

After a fully successful submit, reset the fields and close the add tab.
Partial batch failures stay open with result counts. Do not retain a controlled
`value` and compensate with `isComposing` or `compositionend`: the end handler's
signal update still triggers a programmatic value write.

The popup filter may accept UID/Latin input and pasted CJK text, but required
direct CJK composition must not be placed there. Validate the add tab with a
native Firefox IME smoke; synthetic `CompositionEvent` dispatch does not
exercise the operating system IME.

## Avoid

- React APIs or `className`.
- Click handlers on non-interactive `<div>` elements.
- Hidden right-click-only actions.
- Rendering API strings with `innerHTML`.
