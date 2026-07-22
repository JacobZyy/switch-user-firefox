# Implementation Plan

## Preconditions

- [x] User reviews `prd.md`, `design.md`, research conclusions, and approves internal-package scope.
- [x] Start task with `task.py start`; do not edit business code while status is `planning`.
- [x] Load `trellis-before-dev` and re-read frontend specs before implementation.

## Steps

1. **Product and manifest**
   - Update package product metadata/version for rebuilt extension.
   - Configure minimal permissions, exact hosts, per-manifest reserved action shortcut.
   - Set Firefox popup default area to navbar.
   - Reuse legacy raster icons through WXT public icon discovery.
2. **Effect adapter**
   - Add `entrypoints/popup/adapters.ts` with explicit `wxt/browser` Promise APIs, raw storage keys, API fetches, cookie transaction helpers, and explicit-tab reload.
3. **Core behavior**
   - Add `entrypoints/popup/login-core.ts` with normalized models, runtime guards, source-compatible migration/import, add/switch/clear/restore/delete/export use cases, and pure parsing/TTL helpers.
   - Keep credential material transient or in the private restorable-session record only.
4. **Runnable regression check**
   - Add one Node 24 TypeScript check covering domain, batch, PPU, TTL, import, and credential stripping.
   - Add only a package script needed to run it; no test dependency.
5. **Solid UI**
   - Replace placeholder `App.tsx` with compact switchboard UI.
   - Implement loading/empty/unsupported/error/success states, inline add form, keyboard account rows, accessible secondary action dropdown, restore/sign-out/import/export.
   - Configure custom daisyUI theme and reduced-motion behavior in popup CSS; update HTML language/metadata.
6. **Static verification**
   - Run core check.
   - Run `vp run compile`.
   - Run existing ESLint only on changed text source.
7. **Cross-browser output verification**
   - Run Chrome and Firefox builds.
   - Assert generated MV/action/permissions/hosts/commands/icons.
   - Run Chrome and Firefox zip commands; record exact archive paths.
8. **Smoke and review**
   - Inspect rendered popup where runtime permits.
   - Smoke unsupported tab and target flows in both browsers when live internal APIs are reachable.
   - Dispatch Trellis check agent; fix verified findings only.
9. **Finish**
   - Update frontend specs only for patterns established by final code.
   - Commit task-scoped changes in coherent batches.
   - Archive task and record journal through `trellis-finish-work`.

## Validation Commands

```sh
vp run check:core
vp run compile
vp exec eslint package.json wxt.config.ts entrypoints/popup/App.tsx entrypoints/popup/adapters.ts entrypoints/popup/login-core.ts entrypoints/popup/login-core.check.ts entrypoints/popup/main.tsx
vp run build:chrome
vp run build:firefox
vp run zip:chrome
vp run zip:firefox
```

Generated manifests receive a narrow script assertion after their exact approved shapes exist.

## Risk and Rollback Points

- Endpoint schema is inferred, not documented. Runtime validation must fail visibly; do not loosen to `any`.
- Metadata endpoint is HTTP. Preserve exact behavior for internal packaging; do not claim store readiness.
- Extension IDs are unknown. Do not claim automatic access to old storage; use import compatibility.
- Browser popup unload can terminate work. Do not add background complexity unless smoke/user evidence shows it.
- If cookie write or reload behavior differs in Firefox, keep core ordering and adjust only `adapters.ts`.

## Completion Record

- [x] Product metadata, exact permissions/hosts, action shortcuts, navbar metadata, and icons implemented.
- [x] Effect adapter and credential-safe core use cases implemented.
- [x] Node 24 core check implemented and passed.
- [x] Solid + Tailwind + daisyUI switchboard UI implemented, including keyboard controls and reduced motion.
- [x] `vp run compile` and changed-file ESLint passed.
- [x] Chrome MV3 and Firefox MV2 builds passed; generated manifests were asserted with `jq -e`.
- [x] Chrome and Firefox zip artifacts generated.
- [x] Built popup rendered in Chrome with local API stubs and visually inspected.
- [ ] Real login smoke was not run: branded Chrome headless did not load the unpacked extension, Firefox is not installed, and live internal credential APIs were not exercised.
- [x] Trellis code-spec synchronized with the implemented module, state, type, quality, and browser contracts.

### Artifacts

- `.output/switch-user-firefox-2.0.0-chrome.zip`
- `.output/switch-user-firefox-2.0.0-firefox.zip`
- `.output/switch-user-firefox-2.0.0-sources.zip`
- `/Users/jacobzha/.codex/visualizations/2026/07/22/019f88c7-e9df-7802-9e0a-3a95da7fa582/switch-user-popup-actions.png`

### Firefox Build Warnings

WXT reports that new AMO submissions require `data_collection_permissions` and recommends an extension ID. Both remain intentionally unset because this task delivers unsigned internal packages and no verified publisher identity or data declaration was provided.
