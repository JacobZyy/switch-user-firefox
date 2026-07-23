# Technical Design

## Surface model

Reuse WXT's generated `popup.html` for both surfaces:

- `popup.html`: toolbar popup.
- `popup.html?view=add&targetTabId=<integer>`: normal extension tab.

`main.tsx` parses the static surface once, validates `targetTabId` as a
non-negative safe integer (rejecting `tabs.TAB_ID_NONE === -1`), sets
`html[data-surface]`, and passes both values to `App`.
No second WXT entrypoint, background script, message bus, or shared form is
needed.

## Target-tab contract

The current core resolves only the active tab. Once the extension tab opens,
that active tab is `moz-extension://` / `chrome-extension://` and target
validation fails.

Add two adapter effects:

```ts
interface BrowserAdapter {
  getTab: (tabId: number) => Promise<ActiveTab | null>
  openAddPage: (targetTabId: number) => Promise<void>
}
```

`getSupportedTab(targetTabId?)` keeps current active-tab behavior when the
argument is absent. When present, it calls `tabs.get`, then reuses the existing
HTTP(S) and exact-hostname checks. `initializePopup`, `addAccounts`,
`importAccounts`, `clearSession`, and `restoreExternalSession` accept the
optional explicit ID. Popup calls omit it; add-tab calls pass it.

The supported snapshot exposes the validated target tab ID. Popup never trusts
a query parameter. Add-tab operations re-resolve and revalidate the ID at every
mutation boundary. Closed, navigated, stale, or reused IDs fail before API,
cookie, or storage mutation.

## UI state

`App` owns one existing snapshot/pending/error/notice state set plus:

- immutable `surface` and optional `targetTabId` props;
- popup-local filter query;
- add-tab UID, nickname, and resident values.

Popup renders:

```text
┌ 账号 ───────────────────── [添加账号] ┐
│ [ UID / nickname 筛选             ] │
│ (头像) nickname               [复制图标]│
│        UID 123          [复制图标] [删除图标]│
│        点击账号 item 任意非操作区切换   │
└─────────────────────────────────────┘
```

Nickname and UID are separate values and separate icon-only copy targets. Each
row includes its stored portrait or a stable icon fallback. A native,
absolutely-positioned switch button covers the row; non-action content passes
pointer input through to it. Copy and delete are sibling native buttons layered
above it, so no interactive element is nested and no propagation workaround is
needed. Rows omit hostname, environment, retention timestamps, slogans, and
multi-action footer.

Add tab renders one centered, responsive form. Existing import/export and
session recovery actions remain in a collapsed native `<details>` region.
After a fully successful add, it closes itself with the existing `window.close`
pattern. A partial batch failure remains open so its result stays visible.

## Theme

Create `catppuccin-theme.ts`:

```ts
import { createCatppuccinPlugin } from '@catppuccin/daisyui'

export default createCatppuccinPlugin('frappe')
```

Load only that theme:

```css
@plugin "@iconify/tailwind4";

@plugin "daisyui" {
  themes: false;
  logs: false;
}

@plugin "./catppuccin-theme.ts";
```

`index.html` sets `data-theme="frappe"`. Markup uses daisyUI semantic colors
and Tailwind utilities. UID uses a local monospace stack; other text uses the
system UI stack. Static `icon-[lucide--copy]`, `icon-[lucide--trash-2]`, and
`icon-[lucide--user-round]` selectors load only required Lucide data at build
time. No transform or entrance animation surrounds editable fields.

## Clipboard

Keep `navigator.clipboard.writeText` directly inside the user-triggered action.
Extension pages are secure contexts; current UID copy already uses this path.
No `clipboardWrite` permission is added.

## Compatibility and rollback

- Chrome MV3 and Firefox MV2 both support Promise-based WXT `browser.tabs`
  calls used here.
- Host permissions already cover target URLs; no `tabs` permission is added.
- Existing storage is read unchanged; no migration or rollback step exists.
- Rollback is limited to UI/routing/core-signature files. Manifest and persisted
  data remain compatible.
