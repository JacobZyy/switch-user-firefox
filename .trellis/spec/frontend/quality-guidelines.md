# Quality Guidelines

> Current quality tooling and review expectations.

## Tooling

- ESLint uses `@antfu/eslint-config` with `formatters: true` and `solid: true`.
- `simple-git-hooks` runs `pnpm lint-staged`; lint-staged runs installed ESLint
  with `--fix` on staged files.
- `vp run compile` runs TypeScript with `--noEmit`.
- `vp run check:core` runs the dependency-free Node 24 TypeScript regression
  check. It is a runnable check, not a test-runner suite.
- Chrome MV3 and Firefox MV2 have separate WXT build and zip commands.

## Required Checks

For core, popup, manifest, or styling changes, run:

```sh
vp run check:core
vp run compile
vp exec eslint <changed-files>
vp run build:chrome
vp run build:firefox
```

Run both `zip:*` commands for a deliverable. Assert generated manifest versions,
action keys, reserved commands, exact permissions/hosts, and icon mappings rather
than trusting build success alone.

For Iconify styling changes, assert production CSS contains every referenced
static Lucide selector. Build success without the generated selector does not
prove the icon will render.

For popup/add-tab routing, also assert production manifests did not gain `tabs`
or `clipboardWrite`. WXT development manifests may add HMR-only permissions and
are not release evidence.

## Regression Check

Keep `login-core.check.ts` free of test-framework dependencies. New pure core
rules or bug fixes must add an assertion there when they can be exercised without
browser effects. Current required assertions cover hostname matching, batch UID
parsing, PPU parsing, strict response-code parsing, 2/7 day retention, import
validation, and credential stripping.

## Review Checklist

- Solid and semantic JSX conventions are preserved.
- External values remain `unknown` until runtime validation.
- No credential reaches UI, logs, account storage, or exports.
- Cookie writes are awaited in `PPU` then `uid` order and target the captured tab.
- Chrome and Firefox manifests are checked independently.
- New dependencies solve a demonstrated need.
- Row-wide switch, copy, and delete remain sibling native buttons. Icon-only
  actions have accessible names; copy/delete do not trigger row switching.
- Browser runtime smoke limitations are reported instead of inferred from builds.
- Native IME smoke loads the same extension page as a normal tab, verifies inline
  preedit and Space commit, then closes or navigates the source target tab and
  verifies submission fails before network/storage mutation.
