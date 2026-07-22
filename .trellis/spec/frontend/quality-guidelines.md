# Quality Guidelines

> Current quality tooling and review expectations.

## Tooling

- ESLint uses `@antfu/eslint-config` with `formatters: true` and `solid: true` in
  `eslint.config.ts`.
- `simple-git-hooks` runs `pnpm lint-staged` before commits.
- `lint-staged` runs `eslint --fix` on every staged file, including Markdown;
  documentation must pass the formatter too.
- `pnpm compile` runs TypeScript with `--noEmit`.
- Firefox and Chrome production builds are separate WXT commands.

## Required Checks

For frontend changes, run checks proportional to the touched code:

```sh
vp run compile
vp exec eslint <changed-files>
```

Run `vp run build:firefox` for extension entrypoint, WXT, styling, or build
configuration changes. Run the Chrome build when cross-browser behavior changes.

## Testing

No test runner, test script, or test files exist. Do not claim automated test
coverage. Add the smallest runnable regression check when non-trivial behavior is
introduced; choose a test framework only when the project has enough behavior to
need one.

## Review Checklist

- Code uses Solid APIs and JSX conventions.
- Browser-specific behavior remains Firefox-first; Chrome parity is checked when
  relevant.
- TypeScript compilation passes.
- Changed files pass the installed ESLint configuration.
- New dependencies solve a demonstrated need not covered by Solid, WXT, browser
  APIs, or installed packages.
- UI changes preserve semantic HTML and basic keyboard accessibility.

## Avoid

- React APIs in Solid code.
- Editing generated `.wxt/` output.
- New tooling or abstractions without a current use.
- Reporting lint, compile, build, or test success without running that check.
