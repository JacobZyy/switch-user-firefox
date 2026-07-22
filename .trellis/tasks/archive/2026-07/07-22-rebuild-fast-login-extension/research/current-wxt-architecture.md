# Research: Current WXT architecture and migration boundary

- Query: Map the current WXT/Solid/TypeScript/Tailwind/daisyUI/Vite+ scaffold, manifest generation, entrypoints, build scripts, frontend specs, and the smallest boundary that can carry the legacy fast-login behavior across Chrome and Firefox.
- Scope: mixed
- Date: 2026-07-22

## Findings

### Conclusion

Keep the existing popup as the only extension entrypoint. The smallest useful migration adds two popup-local modules—`login-core.ts` for behavior and `adapters.ts` for all browser/storage/network effects—then turns `App.tsx` into Solid UI orchestration. Do not add a background service worker, content script, message bus, state library, WebExtension polyfill, or shared top-level source tree for the current flow.

The current commands intentionally produce **Chrome MV3** and **Firefox MV2**. That is WXT's default and is already visible in the generated output. There is no popup-only reason to force Firefox MV3.

### Files found

| File                                        | Description                                                                                     |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| `package.json:1-43`                         | Exact tool versions, WXT commands, Vite+ alias, hooks, and absence of lint/test scripts.        |
| `pnpm-workspace.yaml:1-9`                   | Pins the Vite package alias and pnpm build-script policy.                                       |
| `.node-version:1`                           | Node 24.18.0 project runtime.                                                                   |
| `wxt.config.ts:1-9`                         | Solid WXT module plus Tailwind's Vite plugin; no manifest overrides yet.                        |
| `tsconfig.json:1-7`                         | Extends generated WXT strict configuration and selects Solid JSX.                               |
| `eslint.config.ts:1-6`                      | Existing Antfu ESLint configuration with formatter and Solid support.                           |
| `entrypoints/popup/index.html:1-12`         | Sole file-based WXT entrypoint; title becomes the action title.                                 |
| `entrypoints/popup/main.tsx:1-6`            | Solid mount boundary and global stylesheet import.                                              |
| `entrypoints/popup/App.tsx:1-12`            | Current static popup component.                                                                 |
| `entrypoints/popup/style.css:1-6`           | Tailwind CSS 4 import and daisyUI 5 plugin registration.                                        |
| `.output/chrome-mv3/manifest.json:1`        | Observed Chrome MV3 manifest with `action.default_popup`.                                       |
| `.output/firefox-mv2/manifest.json:1`       | Observed Firefox MV2 manifest with `browser_action.default_popup`.                              |
| `.wxt/tsconfig.json:1-27`                   | Generated strict TS settings, aliases, and `.output` exclusion.                                 |
| `.wxt/types/imports.d.ts:18-19,60-73`       | Generated WXT `browser`/storage auto-imports and browser types.                                 |
| `.trellis/spec/frontend/*.md`               | Current project-owned frontend conventions summarized below.                                    |
| `../switchuserextension/manifest.json:1-25` | Legacy Chrome MV3 permissions, host permission, icon set, and incognito mode.                   |
| `../switchuserextension/popup.js:429-545`   | Legacy account lookup and cookie-based switch sequence.                                         |
| `../switchuserextension/popup.js:548-666`   | Legacy cookie removal, exact storage keys, sync-to-local migration, and previous-user behavior. |

### Current scaffold and versions

The project is one private ESM package. Exact direct versions are WXT 0.20.27, Solid 1.9.12, TypeScript 5.9.3, Tailwind CSS and `@tailwindcss/vite` 4.3.3, daisyUI 5.7.0, `@wxt-dev/module-solid` 1.1.4, and Vite+ 0.2.5 (`package.json:1-6,19-36`). `vite` is deliberately aliased to `@voidzero-dev/vite-plus-core@0.2.5` in both `package.json:34-35` and `pnpm-workspace.yaml:5-6`; WXT still owns extension builds, while `vp run` invokes its package scripts (`README.md:3-16`).

The framework wiring is already complete:

- WXT loads the Solid module and Tailwind Vite plugin (`wxt.config.ts:1-8`).
- TypeScript inherits WXT's generated strict config and uses Solid JSX (`tsconfig.json:1-6`; `.wxt/tsconfig.json:2-27`).
- The HTML entrypoint imports `main.tsx`, which mounts `App` and imports the CSS (`entrypoints/popup/index.html:8-10`; `entrypoints/popup/main.tsx:1-6`).
- Tailwind and daisyUI are CSS-native imports; no component library wrapper is needed (`entrypoints/popup/style.css:1-2`).
- The repository has no state library, request library, runtime validation library, test script, or test files (`package.json:8-36`; `.trellis/spec/frontend/state-management.md:5-28`; `.trellis/spec/frontend/quality-guidelines.md:27-32`).

### Manifest generation and entrypoints

There is intentionally no source `manifest.json`. WXT combines package metadata, `wxt.config.ts`, entrypoint metadata, modules, and hooks, then emits `.output/<target>/manifest.json`. The current config supplies no `manifest` block (`wxt.config.ts:4-8`), so WXT currently derives:

- `name`, `description`, and `version` from `package.json:2-7`;
- popup discovery from `entrypoints/popup/index.html`;
- `default_title` from the HTML `<title>` (`entrypoints/popup/index.html:6`);
- `default_popup: "popup.html"` from the file-based popup entrypoint.

The generated evidence is one-line JSON: Chrome is MV3 and uses `action`, while Firefox is MV2 and uses `browser_action` (`.output/chrome-mv3/manifest.json:1`; `.output/firefox-mv2/manifest.json:1`). Both currently request **zero permissions**, declare no hosts or icons, and contain no Firefox ID/data declaration.

WXT documents that it defaults Chrome-like targets to MV3 and Firefox/Safari to MV2, and converts compatible MV3-shaped manifest fields to MV2 output. Keep one `manifest` function in `wxt.config.ts`; do not maintain browser-specific JSON files.

### Smallest migration boundary

Use the existing surface directory because it is the only consumer. The project spec explicitly keeps surface-only files beside `entrypoints/<surface>/` and forbids inventing a shared directory before real reuse (`.trellis/spec/frontend/directory-structure.md:25-31,41-45`).

| File                                    | Minimum responsibility                                                                                                                                                                                                                                                                |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `entrypoints/popup/App.tsx`             | Solid signals/resources, loading/success/error/empty rendering, semantic controls, and event-to-use-case calls only. No cookie parsing, TTL calculation, storage schema, endpoint URLs, or browser branching.                                                                         |
| `entrypoints/popup/login-core.ts` (new) | Typed user model and behavior invariants: target-domain check, PPU parsing, resident/normal expiry, user merge/sort/import rules, switch/remove/resume ordering. It may call concrete adapter functions directly; do not add a one-implementation interface/factory.                  |
| `entrypoints/popup/adapters.ts` (new)   | The complete side-effect boundary: account API fetch/response validation, active-tab lookup, cookie-store-aware get/set/remove, tab reload, exact `storage.local`/`storage.sync` key access, clipboard helper if retained. Normalize Promise errors and cookie expiration units here. |
| `wxt.config.ts`                         | Single manifest function for API permissions, host permissions, Firefox settings, product metadata, and optional per-browser incognito value.                                                                                                                                         |
| `public/icon-*.png` (new assets)        | Copy/rename the legacy sizes to WXT's auto-discovery convention only if installable/store-ready packages are required. No icon module is needed.                                                                                                                                      |

This is two new TypeScript modules, not a speculative architecture. Split `adapters.ts` into `account-api.ts` and `web-extension.ts` only when it becomes difficult to review or a second runtime/entrypoint becomes a real consumer.

No background/content entrypoint is needed: every legacy operation starts from the open popup and uses extension-page APIs (`../switchuserextension/popup.js:45-95,477-587`). Avoiding a background entrypoint also avoids the Chrome MV3 service-worker versus Firefox MV2 background-script lifecycle branch.

Use an explicit `import { browser } from 'wxt/browser'` and Promise-style calls. WXT normalizes Chrome's `chrome` and Firefox's `browser` globals; callback nesting and `runtime.lastError` checks from the legacy code (`../switchuserextension/popup.js:489-522,551-585`) can become awaited failures without a polyfill. Keep the existing storage keys `users`, `otherUser`, and `_migratedFromSync` (`../switchuserextension/popup.js:589-631`) and use `browser.storage` directly; adopting WXT's higher-level storage item naming during migration would risk losing access to existing data.

At every external boundary, accept `unknown` and validate once. This is required for API JSON, imported files, and existing storage because the type-safety spec explicitly says TypeScript does not replace runtime validation (`.trellis/spec/frontend/type-safety.md:29-33`), and the cross-layer guide assigns payload types/normalization to one owner (`.trellis/spec/guides/cross-layer-thinking-guide.md:74-101`).

### Minimum permissions and APIs

The legacy manifest requests `storage`, `cookies`, `tabs`, and `activeTab`, plus `*://*.zhuanzhuan.com/*` (`../switchuserextension/manifest.json:16-25`). That set is not a reliable migration source: it is redundant for tabs and omits both remote API hosts used by the popup (`../switchuserextension/popup.js:16-17,429-471`).

Recommended minimum manifest input:

| Manifest capability                          | Keep?        | Reason                                                                                                                                                                                             |
| -------------------------------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                    | Yes          | Exact `storage.local` keys and one-time `storage.sync` migration are part of the legacy flow (`../switchuserextension/popup.js:589-631`).                                                          |
| `cookies`                                    | Yes          | Read, set, and remove `PPU` and `uid` (`../switchuserextension/popup.js:69-82,489-520,548-585`).                                                                                                   |
| `activeTab`                                  | Yes          | Toolbar invocation grants temporary access to the active tab URL, including ordinary non-target pages, without broad `tabs` access. Treat a missing/restricted URL as an unsupported-page state.   |
| `tabs`                                       | No           | `tabs.query` and `tabs.reload` do not themselves need it; `tabs` only unlocks sensitive tab properties, already covered for the invoked tab by `activeTab` or matching host permission.            |
| `clipboardWrite`                             | No initially | The existing copy action is a direct user click; `navigator.clipboard.writeText` can use transient activation. Add only if a verified browser target fails or copying moves out of a user gesture. |
| `scripting`, content-script hosts, downloads | No           | No page injection exists; Blob + `<a download>` export does not use the downloads API.                                                                                                             |

Minimum host permissions if the popup performs the legacy network flow directly:

```json
[
  "*://*.zhuanzhuan.com/*",
  "https://qaguest.zhuanspirit.com/*",
  "http://appqa.zhuaninc.com/*"
]
```

The first host plus `cookies` authorizes target cookies. The other two authorize the extension-page fetches used by `queryUser` (`../switchuserextension/popup.js:429-471`). WXT accepts the MV3 `host_permissions` shape and converts it into MV2 permissions for the Firefox build; keep the list in one place.

`http://appqa.zhuaninc.com` is a release/security blocker, not merely a manifest detail: it receives a UID and returns nickname/environment enrichment over plaintext. Chrome Web Store policy requires user data to be transmitted with modern cryptography. Prefer an HTTPS endpoint; if none exists, document that public-store release is blocked and do not silently widen the host pattern. The primary `qaguest` request also transmits UID or nickname and returns authentication material, so Firefox's data declaration cannot truthfully be `required: ["none"]` without an owner-approved policy classification.

### Chrome MV3 versus Firefox target

| Concern                  | Chrome build                                     | Firefox build                                                                                                       | Boundary decision                                                                                                                                                      |
| ------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Default output           | `.output/chrome-mv3`, manifest 3, `action`       | `.output/firefox-mv2`, manifest 2, `browser_action`                                                                 | Preserve WXT defaults; current popup needs no forced Firefox MV3.                                                                                                      |
| Manifest authoring       | `host_permissions` separate from API permissions | MV2 ultimately places hosts in `permissions`                                                                        | Author the MV3 shape once; let WXT convert.                                                                                                                            |
| Extension API global     | Native `chrome`                                  | Native `browser`                                                                                                    | Import WXT's `browser` and use awaited Promise calls. No browser-name branches for core logic.                                                                         |
| Firefox identity         | Ignored                                          | `browser_specific_settings.gecko.id` is recommended for MV2 and required by `storage.sync`; MV3 signing requires it | Set a stable Firefox ID before testing persistent migration or packaging.                                                                                              |
| Firefox data declaration | Ignored                                          | New AMO extensions since 2025-11-03 must declare transmitted data                                                   | Classify UID/nickname/cookie behavior with the distribution owner; do not claim `none`.                                                                                |
| Private browsing         | Legacy `incognito: "split"` is supported         | Firefox does not support split; requesting it installs as `not_allowed`                                             | Omit incognito support unless explicitly required. If required, use a manifest function (`split` for Chrome, reviewed Firefox policy) and test cookie store selection. |
| Cookie stores            | Normal and incognito stores                      | Normal, private, and container stores                                                                               | Adapter should resolve the active tab's cookie store and pass `storeId` when private/container behavior is in scope; core must not branch on browser.                  |

If private/container support is not an acceptance criterion, explicitly leave it out; the smallest reliable cross-browser behavior is normal browsing only. The legacy `incognito: "split"` cannot be copied unchanged because Firefox interprets it as `not_allowed`.

### Product identity and upgrade risks

The current generated manifest is not an upgrade package for the legacy extension:

- legacy version is `1.6` (`../switchuserextension/manifest.json:2-5`), while WXT currently emits package version `0.0.0` (`package.json:2-7`; both generated manifests at line 1); an existing store item requires a higher version;
- current default name/description are scaffold metadata, not the legacy product metadata (`package.json:2-7` versus `../switchuserextension/manifest.json:3-5`);
- current output has no icons, while the legacy manifest declares five sizes (`../switchuserextension/manifest.json:6-12`);
- extension storage is scoped to extension identity. Uploading the zip as an update to the existing Chrome Web Store item preserves identity; loading it as an unrelated unpacked/new item does not guarantee access to old `storage.local`/`storage.sync`. Firefox requires a stable Gecko ID for persistence and `storage.sync`.

Before promising migration, the owner must choose the Chrome distribution/update identity and Firefox add-on ID. This is separate from copying storage code.

### Build and packaging scripts

Existing scripts are already sufficient (`package.json:8-17`):

| Command                                        | Effect                                                                 |
| ---------------------------------------------- | ---------------------------------------------------------------------- |
| `vp run compile`                               | Runs `tsc --noEmit`.                                                   |
| `vp run dev:chrome` / `vp run dev:firefox`     | Starts WXT for the selected browser.                                   |
| `vp run build:chrome` / `vp run build:firefox` | Emits production Chrome MV3 / Firefox MV2 directories under `.output`. |
| `vp run zip:chrome` / `vp run zip:firefox`     | Builds and creates browser-targeted distributable archives.            |

There is deliberately no project `lint` script or test script. Use the installed ESLint explicitly for changed files, as the frontend quality spec requires (`.trellis/spec/frontend/quality-guidelines.md:15-25`). Do not substitute `vp check`, which would silently add Vite+'s broader checker/formatter behavior to a task that requires the existing ESLint setup.

### Minimum validation commands

Run only after implementation:

```sh
vp run compile
vp exec eslint wxt.config.ts entrypoints/popup/App.tsx entrypoints/popup/login-core.ts entrypoints/popup/adapters.ts
vp run build:chrome
vp run build:firefox
node --input-type=module -e "import fs from 'node:fs'; const c=JSON.parse(fs.readFileSync('.output/chrome-mv3/manifest.json')); const f=JSON.parse(fs.readFileSync('.output/firefox-mv2/manifest.json')); console.assert(c.manifest_version===3&&c.action); console.assert(f.manifest_version===2&&f.browser_action);"
vp run zip:chrome
vp run zip:firefox
rg --files .output -g '*.zip'
```

Extend the manifest assertion to compare the exact approved API/host permissions and Firefox `browser_specific_settings`; do not merely assert that builds produced JSON. Then perform one manual smoke pass in each browser: unsupported tab, target tab initial load, switch (both cookies written before reload), API failure, remove, resume previous user, persisted list after popup reopen, and the selected normal/private/container scope. No automated test runner currently exists, so do not report test coverage unless one is deliberately added.

### Code and spec patterns to preserve

- Keep all surface files beside the popup until a second consumer exists (`.trellis/spec/frontend/directory-structure.md:25-31`).
- Use Solid function components and JSX `class`; do not import React APIs (`.trellis/spec/frontend/component-guidelines.md:11-15,38-55`; `.trellis/spec/frontend/hook-guidelines.md:11-17`).
- Prefer component-local Solid state, then browser storage only for persistence/shared contexts; no global store (`.trellis/spec/frontend/state-management.md:10-20,30-34`).
- Keep types beside their consumer and validate API/storage/file input at runtime (`.trellis/spec/frontend/type-safety.md:22-33,48-53`).
- Run compile, changed-file ESLint, and both browser builds for cross-browser changes (`.trellis/spec/frontend/quality-guidelines.md:15-25,34-50`).
- Centralize untyped payload decoding and behavior transitions instead of letting UI code reparse them (`.trellis/spec/guides/code-reuse-thinking-guide.md:61-97`; `.trellis/spec/guides/cross-layer-thinking-guide.md:74-120`).

### External references

- [WXT: Targeting Different Browsers](https://wxt.dev/guide/essentials/target-different-browsers) — `-b` targets, Chrome default, and Firefox/Safari MV2 defaults.
- [WXT: Manifest](https://wxt.dev/guide/essentials/config/manifest.html) — generated-manifest inputs, manifest functions, MV2 conversion, permissions, hosts, and popup action generation.
- [WXT: Entrypoints](https://wxt.dev/guide/essentials/entrypoints) — file/directory discovery and popup output path.
- [WXT: Extension APIs](https://wxt.dev/guide/essentials/extension-apis) — unified `browser` export and Promise API across targets.
- [Vite+: Run](https://viteplus.dev/guide/run) — `vp run` executes `package.json` scripts/tasks.
- [Chrome: Tabs API](https://developer.chrome.com/docs/extensions/reference/api/tabs) and [activeTab](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) — sensitive tab fields versus ordinary tab methods and temporary user-invoked access.
- [Chrome: Cookies API](https://developer.chrome.com/docs/extensions/reference/api/cookies) and [cross-origin requests](https://developer.chrome.com/docs/extensions/develop/concepts/network-requests) — `cookies` plus target hosts and fetch host permissions.
- [MDN: host_permissions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/host_permissions) and [cookies](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies) — Firefox/Chrome host capabilities and cookie-store considerations.
- [MDN: incognito](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/incognito) — Firefox does not support split mode.
- [MDN: browser_specific_settings](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_specific_settings) and [storage.sync](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage/sync) — Gecko ID/signing and sync identity requirements.
- [Firefox built-in data consent](https://extensionworkshop.com/documentation/develop/firefox-builtin-data-consent/) — post-2025 declaration requirement and taxonomy for identifiers/authentication/cookie/website data.
- [Chrome Web Store policies](https://developer.chrome.com/docs/webstore/program-policies/policies) — narrow permissions and modern cryptography for transmitted user data.
- [MDN: Clipboard in extensions](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Interact_with_the_clipboard) — direct transient user activation avoids an always-on clipboard permission.

### Related specs

- `.trellis/spec/frontend/index.md`
- `.trellis/spec/frontend/directory-structure.md`
- `.trellis/spec/frontend/component-guidelines.md`
- `.trellis/spec/frontend/hook-guidelines.md`
- `.trellis/spec/frontend/state-management.md`
- `.trellis/spec/frontend/type-safety.md`
- `.trellis/spec/frontend/quality-guidelines.md`
- `.trellis/spec/guides/code-reuse-thinking-guide.md`
- `.trellis/spec/guides/cross-layer-thinking-guide.md`

## Caveats / Not Found

- The `.output` manifests were inspected but not rebuilt in this research turn; they may be stale. No compile, lint, build, zip, browser launch, network request, or store upload was run.
- Live CORS, DNS, TLS, and response schemas for both legacy API hosts were not tested. In particular, no HTTPS replacement for `http://appqa.zhuaninc.com` was found.
- The correct Firefox data-collection taxonomy and consent UX require the distribution/privacy owner's decision. The code evidence proves remote transmission of UID/nickname and handling of cookies/authentication material, so `required: ["none"]` is unsafe to assume.
- Existing Chrome Web Store item ID/signing ownership and intended Firefox Gecko ID were not found in either repository. Storage continuity cannot be guaranteed until distribution identity is supplied.
- Firefox private browsing and container-tab behavior were not part of the legacy Chrome-only implementation. Do not claim support without explicit cookie-store tests.
- The authoritative legacy behavior inventory belongs in `research/core-login-logic.md`; this file only uses enough legacy evidence to define the WXT migration boundary.
