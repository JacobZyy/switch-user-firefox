# Research: Chrome/Firefox interaction options for fast account switching

- Query: Compare toolbar popup, side panel/sidebar, context menu, commands/keyboard shortcut, content-script in-page UI, and omnibox for the rebuilt fast-login extension. Recommend the lowest-complexity reliable cross-browser interaction and identify progressive enhancements.
- Scope: mixed
- Date: 2026-07-22

## Findings

### Recommendation

Keep the toolbar popup as the only required surface for the first release.

This is the smallest option that preserves the source extension's established
interaction, works in both target builds, and does not add a surface-specific
permission or browser-specific runtime adapter. The repository already has a
WXT popup entrypoint, and WXT maps that popup to Chrome's Manifest V3 `action`
and Firefox's default Manifest V2 `browser_action` output.

For a better fast-switching experience without a second surface:

1. Keep the source behavior of a recent-first, directly clickable account list.
2. Make every account row a native keyboard-focusable control; focus the most
   recent account on open and preserve normal Tab/Shift+Tab, Enter/Space, and a
   visible focus indicator. Do not add a custom roving-focus widget.
3. Add a plain substring filter for UID/nickname only if the rebuilt list is
   long enough to need it. Do not add a fuzzy-search dependency.
4. Set Firefox's popup `default_area` to `navbar` for new installs. Firefox's
   documented default is `menupanel`; Chrome does not let an extension force
   pinning, so its action may initially remain under the extensions menu.
5. Do not rely on the popup document staying alive for login correctness. It is
   transient by platform design; only close it explicitly after a confirmed
   result, and let the shared login core own the operation.

The normal reachable-icon path is two actions: open popup, then choose account.
If the action is hidden in Chrome's extensions menu or Firefox's menu panel, it
is one action longer until the user pins/moves it.

### Comparison snapshot

The step counts below are conceptual user actions after installation. “Extra
permission” means permission introduced only by the interaction surface; it
does not include whatever cookie/host permissions the verified login core
requires.

| Surface                       | Chrome / Firefox compatibility as of 2026-07-22                                                                                                                                                                                                                  | Extra interaction permission                                                                                                                                                       | Discoverability                                                                                                  | Typical switch steps                                                                                                               | Closing and lifetime                                                                                                                                                  | Fast-switch fit                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Toolbar popup                 | Strong. Chrome MV3 uses `action`; this repository's default WXT Firefox build is MV2 and uses `browser_action`. WXT generates either from the existing popup entrypoint.                                                                                         | None beyond the generated action manifest entry.                                                                                                                                   | High when pinned/in navbar; medium-low when inside Chrome's extensions menu or Firefox's default menu panel.     | 2 when reachable: open, select. 3 when hidden in a menu.                                                                           | Closes when focus moves outside; cannot be kept open after click-away. Its document is recreated on the next open.                                                    | **Best baseline:** smallest cross-browser surface, enough room for selection and feedback.                        |
| Side panel / sidebar          | Medium. Chrome 114+ MV3 uses `side_panel` + `chrome.sidePanel`; Firefox uses `sidebar_action` + `browser.sidebarAction`. The APIs are explicitly incompatible. WXT can map a `sidepanel` entrypoint, but opening/toggling still needs browser-specific handling. | Chrome requires `sidePanel`; Firefox documents a manifest key but no dedicated sidebar API permission.                                                                             | Medium-low through native side-panel/sidebar pickers; medium if a toolbar click is wired to open it.             | 2 from closed: open, select. **1 per switch while already open.**                                                                  | Persistent. Chrome can remain open across tab navigation; a Firefox sidebar remains loaded while the window/sidebar stays open and appears across that window's tabs. | Best for proven repeated-switch sessions, but not the lowest-complexity baseline.                                 |
| Context menu                  | Strong API availability, with naming differences: Chrome `contextMenus`; Firefox canonical `menus` and retains `contextMenus` as an alias.                                                                                                                       | Chrome: `contextMenus`. Firefox: canonical `menus`; generated manifests must be checked per browser.                                                                               | Low; users must know to right-click.                                                                             | 2 for one direct item; usually 3 for account selection because Chrome collapses multiple visible extension items under one parent. | Browser menu closes after selection; there is no persistent UI or room for meaningful progress/error feedback.                                                        | Secondary shortcut only. A dynamic account submenu adds clutter and synchronization work.                         |
| Commands / keyboard shortcuts | Strong. Both support `commands`, but the reserved popup action is `_execute_action` in MV3 and `_execute_browser_action` in MV2. That matters because the current WXT defaults are Chrome MV3 and Firefox MV2.                                                   | No API permission; a `commands` manifest entry is required.                                                                                                                        | Low before users learn/configure it; excellent for expert repeat users. Shortcut conflicts can leave it unbound. | 1 for a direct fixed command; 2 when the shortcut opens the popup and the user selects an account.                                 | No surface for a direct command; when it opens the popup, popup closing rules apply.                                                                                  | **Best first enhancement:** open the same popup. Do not bind direct account switches by default.                  |
| Content-script in-page UI     | Strong basic support in both, but it adds a page execution and messaging boundary. Static injection needs matching host access; programmatic injection needs `activeTab` or host access and the `scripting` permission.                                          | Host access for static injection, or `scripting` plus `activeTab`/host access for programmatic injection. Existing core host access does not remove the added execution footprint. | High on matching pages if always visible.                                                                        | 1 when always visible; 2 behind an in-page launcher.                                                                               | Lives until removed or navigation; a registered script/UI is recreated on matching navigation. It must coexist with the host page's DOM/CSS.                          | Fast but intrusive and substantially more coupled; defer unless users explicitly want an always-present switcher. |
| Omnibox                       | Strong. Both implement the `omnibox` keyword/suggestion model.                                                                                                                                                                                                   | No API permission; an `omnibox.keyword` manifest entry is required.                                                                                                                | Low until the keyword is learned.                                                                                | Focus address bar, type keyword + Space, type query, accept result: roughly 4 conceptual actions, though entirely keyboard-driven. | Suggestion session ends on accept or cancel; no persistent status UI.                                                                                                 | Useful for expert search across a very large account list, not the default interaction.                           |

### Capability details and official evidence

#### Toolbar popup

- Chrome's [`chrome.action`](https://developer.chrome.com/docs/extensions/reference/api/action)
  is available in Chrome 88+ for MV3. A declared `default_popup` is opened from
  the action button; Chrome places new action icons in the extensions menu and
  users may pin them.
- Chrome's [popup guide](https://developer.chrome.com/docs/extensions/develop/ui/add-popup)
  states that a popup automatically closes when focus moves outside it and
  cannot be kept open after click-away.
- Firefox's MV3 [`action`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/action)
  and MV2 [`browser_action`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_action)
  both support a popup. Firefox's [popup guide](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/user_interface/Popups)
  likewise documents outside-click closure and `window.close()`.
- Firefox's `default_area` defaults to `menupanel`, while `navbar` places the
  button next to the URL bar. Firefox remembers the user's/extension's prior
  placement, so changing the default only reliably affects a fresh extension
  identity/install.
- WXT's [browser-targeting guide](https://wxt.dev/guide/essentials/target-different-browsers)
  says its defaults are MV3 for Chrome and MV2 for Firefox. Its
  [manifest guide](https://wxt.dev/guide/essentials/config/manifest.html)
  documents automatic `action` to `browser_action` conversion, and its
  [entrypoint guide](https://wxt.dev/guide/essentials/entrypoints) documents
  popup discovery and Firefox-only `default_area` metadata.

#### Side panel / sidebar

- Chrome's [`sidePanel`](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
  is Chrome 114+ / MV3+ and requires the `sidePanel` permission. It can remain
  open while navigating, can be opened from the toolbar via
  `setPanelBehavior()`, and `open()` (Chrome 116+) requires a user interaction.
- Firefox's [`sidebar_action`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sidebar_action)
  is supported in MV2 and later; the raw manifest default for `open_at_install`
  is `true`. WXT's
  [`SidepanelEntrypointOptions`](https://wxt.dev/api/reference/wxt/interfaces/sidepanelentrypointoptions)
  default is `false`; verify the generated Firefox manifest preserves it.
- Firefox's [`sidebarAction`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction)
  reference explicitly says Chrome's `sidePanel` API is not compatible.
  Firefox [sidebars](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/user_interface/Sidebars)
  are per browser window, appear across that window's tabs, and stay loaded
  until the sidebar or window closes.
- WXT's [side-panel entrypoint documentation](https://wxt.dev/guide/essentials/entrypoints#side-panel)
  maps one entrypoint to Chrome `side_panel` and Firefox `sidebar_action`. This
  reduces build configuration, but it does not make their runtime APIs equal.

#### Commands and shortcuts

- Chrome's [`commands`](https://developer.chrome.com/docs/extensions/reference/api/commands)
  supports action and custom commands, allows at most four suggested shortcuts,
  and cannot override browser/OS-reserved shortcuts. Conflicts can leave a
  command without its expected binding.
- MDN's [`commands` manifest reference](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/commands)
  records the MV2/MV3 reserved-name split and notes another difference:
  Firefox extensions may update shortcuts programmatically, while Chrome users
  remap them through Chrome's shortcuts settings.

#### Other options, briefly

- Context menu: Chrome's
  [`contextMenus`](https://developer.chrome.com/docs/extensions/reference/api/contextMenus)
  requires `contextMenus` and groups multiple visible extension items; Firefox's
  [`menus`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/menus)
  requires `menus` and retains a `contextMenus` alias. It is a hidden, transient
  launcher, not a good primary account picker.
- Content-script UI: Chrome's
  [content-script guide](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts)
  and MDN's
  [guide](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts)
  document host/`activeTab` access, isolated execution, restricted pages, and a
  messaging boundary. It saves a click only by adding an intrusive page-coupled
  surface.
- Omnibox: Chrome's
  [`omnibox`](https://developer.chrome.com/docs/extensions/reference/api/omnibox)
  and Firefox's
  [`omnibox`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/omnibox)
  share the keyword + Space suggestion model. It needs no API permission, but
  has low discovery and more input steps than a reachable popup.

### Progressive enhancement order

1. **Optional shortcut to the same popup.** Add the reserved action shortcut
   only after generating both manifests and confirming that WXT emits the right
   MV3/MV2 command names. Treat a missing/conflicting binding as normal, not as
   a broken login path.
2. **Optional persistent side panel for measured repeated switching.** Reuse
   the same presentation and login core; do not fork business logic. Add it only
   if user observation shows that keeping the picker open through page reloads
   materially helps. It needs Chrome/Firefox open/toggle adapters and Chrome's
   `sidePanel` permission.
3. **Optional single context-menu launcher.** If requested, make it open the
   existing picker rather than mirroring every account into dynamic menu state.
4. **In-page UI or omnibox only on explicit demand.** In-page UI is justified
   by a requirement for an always-visible site control; omnibox is justified by
   a large list and expert keyboard workflow. Neither should be speculative.

### Decision

Adopt: **one toolbar popup, one shared login core, no new interaction
dependency**. Enhance keyboard operation inside that popup and place the
Firefox action in the navbar for fresh installs. Keep a shortcut-to-popup as
the first optional enhancement.

Do not adopt in the first release: side panel/sidebar, context-menu account
mirroring, content-script UI, or omnibox. They either duplicate a surface,
introduce browser-specific lifecycle/permission work, or reduce discoverability
without improving the common two-action flow enough to pay for themselves.

## Files Found

- `entrypoints/popup/App.tsx:1-12` — current target has one placeholder Solid
  popup component and no implemented account interaction.
- `entrypoints/popup/index.html:1-12` — existing WXT popup HTML entrypoint.
- `entrypoints/popup/main.tsx:1-6` — mounts the popup component and stylesheet.
- `wxt.config.ts:1-9` — only Solid and Tailwind modules/plugins are configured;
  there is no manual manifest or browser-surface adapter.
- `package.json:7-17` — separate WXT Chrome/Firefox build and zip scripts.
- `package.json:19-36` — WXT is pinned to `0.20.27`; no interaction/search
  dependency is installed or needed.
- `../switchuserextension/manifest.json:13-24` — source baseline declares an
  MV3 toolbar action with `popup.html` plus login-related permissions.
- `../switchuserextension/popup.html:31-48` — source popup exposes the user list
  and auxiliary account actions in one transient surface.
- `../switchuserextension/README.md:13-17` — documented source switch flow is
  clicking a user card, after which the page refreshes.

## Code Patterns

- The current repository has one browser surface under
  `entrypoints/popup/`; repository guidance says surface-only files remain
  colocated (`.trellis/spec/frontend/directory-structure.md`).
- The root Solid component is a plain function with direct JSX and utility
  classes (`entrypoints/popup/App.tsx:1-12`), so the recommended popup requires
  no new surface abstraction.
- WXT, not a checked-in `manifest.json`, is the build orchestrator
  (`package.json:9-17`, `wxt.config.ts:1-9`). Any shortcut, Firefox placement,
  or future side panel must therefore be verified in both generated manifests.
- The source behavior already makes an account card the direct switch action
  (`../switchuserextension/README.md:13-17`); the interaction recommendation
  preserves that semantic rather than adding a second confirmation protocol.

## External References

- Chrome Extensions: [`action`](https://developer.chrome.com/docs/extensions/reference/api/action)
  (Chrome 88+, MV3), [popup UI](https://developer.chrome.com/docs/extensions/develop/ui/add-popup),
  [`sidePanel`](https://developer.chrome.com/docs/extensions/reference/api/sidePanel)
  (Chrome 114+, MV3; `open()` Chrome 116+),
  [`contextMenus`](https://developer.chrome.com/docs/extensions/reference/api/contextMenus),
  [`commands`](https://developer.chrome.com/docs/extensions/reference/api/commands),
  [content scripts](https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts),
  and [`omnibox`](https://developer.chrome.com/docs/extensions/reference/api/omnibox).
- MDN WebExtensions: [`action`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/action),
  [MV2 `browser_action`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/browser_action),
  [popups](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/user_interface/Popups),
  [`sidebar_action`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/sidebar_action),
  [`sidebarAction`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/sidebarAction),
  [sidebars](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/user_interface/Sidebars),
  [`menus`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/menus),
  [`commands`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/commands),
  [content scripts](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Content_scripts),
  and [`omnibox`](https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/omnibox).
- WXT: [target browsers and manifest versions](https://wxt.dev/guide/essentials/target-different-browsers),
  [entrypoints](https://wxt.dev/guide/essentials/entrypoints), and
  [manifest generation](https://wxt.dev/guide/essentials/config/manifest.html).
- All external capability statements above were checked against the linked
  official documentation on 2026-07-22. The repository-pinned implementation
  version is WXT `0.20.27` (`package.json:36`).

## Related Specs

- `.trellis/tasks/07-22-rebuild-fast-login-extension/prd.md` — R3 requires one
  Chrome/Firefox core; R4 asks for this comparison and the lowest-complexity
  reliable default; R5 requires keyboard focus and readable states; R6 forbids
  unnecessary dependencies and permissions.
- `.trellis/spec/frontend/directory-structure.md` — keep a browser surface and
  its private files colocated; add shared modules only after real reuse exists.
- `.trellis/spec/frontend/component-guidelines.md` — use Solid JSX, native
  semantics, Tailwind utilities, and daisyUI classes without speculative
  component abstractions.
- `.trellis/spec/frontend/quality-guidelines.md` — preserve keyboard access,
  minimize permissions/dependencies, and verify both browser builds for
  cross-browser behavior.

## Caveats / Not Found

- No minimum Chrome or Firefox version is declared in the current repository.
  A side-panel decision would need an explicit Chrome 114+ support floor.
- No generated manifests were present or built during this read-only research.
  WXT's documented default (Chrome MV3, Firefox MV2) must be confirmed in the
  actual Chrome and Firefox build outputs before adding manifest-version-specific
  commands.
- The target popup is only a placeholder. Login operation duration, reload
  timing, and failure reporting must come from `research/core-login-logic.md`;
  this document does not infer or redefine those semantics.
- Discoverability and step counts are reasoned evaluations of the documented
  browser UI mechanics, not browser-vendor usability-study measurements.
- Firefox remembers toolbar placement, so `default_area: navbar` does not move
  an existing user's customized/remembered action. Chrome pinning remains a
  user-controlled operation.
- Content-script host permissions may overlap with permissions needed by the
  login core, but the UI still adds page injection, lifecycle, isolation, and
  messaging costs.
- No dependency, code change, build, or live-browser test was performed.
