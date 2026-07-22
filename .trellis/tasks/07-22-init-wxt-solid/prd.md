# Initialize WXT Solid extension

## Goal

Initialize this repository as a minimal Firefox-first browser extension project using WXT, Solid, TypeScript, Vite+, Tailwind CSS, and daisyUI.

## Background

- The repository already contains pnpm, ESLint, lint-staged, simple-git-hooks, Trellis, and Node.js configuration.
- WXT must remain the extension build orchestrator because it discovers entrypoints and generates browser manifests and packages.
- Vite+ supplies the local Vite 8 toolchain, package commands, and task runner.

## Requirements

- Use the official WXT Solid module and TypeScript project configuration.
- Provide a minimal popup entrypoint proving Solid, Tailwind CSS, and daisyUI integration.
- Support Firefox development, build, and ZIP scripts. Keep equivalent Chrome scripts.
- Run WXT scripts through `vp run`; do not replace WXT commands with bare `vp dev` or `vp build`.
- Pin Vite to the Vite+ core alias across the pnpm dependency graph.
- Preserve existing ESLint configuration, lint-staged configuration, simple-git-hooks configuration, Trellis files, and Node.js version.
- Do not add another linter or formatter.
- Keep implementation to scaffold only.

## Acceptance Criteria

- [x] Dependencies install successfully and `pnpm-lock.yaml` reflects the requested stack.
- [x] `wxt prepare` generates WXT TypeScript configuration.
- [x] TypeScript compilation succeeds.
- [x] Firefox production build succeeds.
- [x] Chrome production build succeeds.
- [x] Generated popup CSS contains Tailwind/daisyUI output.
- [x] Existing ESLint and hook configuration remains intact.

## Out of Scope

- User-switching behavior, permissions, storage, content scripts, and background scripts.
- Store publishing identifiers, icons, CI, automated publishing, and tests.
- Additional linting or formatting tools.
