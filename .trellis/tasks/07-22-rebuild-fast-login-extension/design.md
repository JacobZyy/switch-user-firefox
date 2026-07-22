# Technical Design

## Subject and Single Job

Subject: internal QA engineers switching Zhuanzhuan test identities while inspecting a live tab.

Single job: expose the current site identity, then let the operator replace it with one deliberate account selection and see a trustworthy result.

## Interaction Decision

Keep one toolbar popup. It already matches a transient two-action task: open, choose. Chrome `sidePanel` and Firefox `sidebarAction` require incompatible runtime handling and remain open after the task; they add more lifecycle and permission surface without reducing the first switch below two actions. A browser command opens the same popup for keyboard users; it never owns login behavior.

Selected popup behavior:

- Opening reads the active tab and live session cookie.
- Account rows are native buttons; one click/Enter/Space starts switch.
- Secondary copy/delete actions use a visible `<details>` dropdown, replacing hidden right-click-only behavior.
- Add form expands inline. No modal, route, or second page.
- Pending actions lock conflicting controls. Success closes only after core completion; failure keeps the popup open with recovery text.
- Popup dismissal may cancel an in-flight operation, matching the selected no-background scope. Add background execution only if field evidence proves this failure mode matters.

## Visual Direction

### First pass

- Concept: compact QA identity switchboard.
- Signature: a thin identity relay rail beside the account list; the live account is the one illuminated stop. It encodes session routing, not decoration.
- Layout: 360 px utility panel, live identity header, scrollable account rail, quiet maintenance footer.
- Type roles:
  - Display: `"Trebuchet MS", ui-sans-serif, system-ui` for “Switchboard” and live identity.
  - Body: `ui-sans-serif, system-ui` for labels and actions.
  - Data: `ui-monospace, SFMono-Regular, monospace` for UID/domain/expiry.
- Palette tokens:
  - Relay blue `#3157C8` — one live/primary signal.
  - Paper blue `#F5F7FC` — main surface.
  - Fog blue `#E8EDF7` — raised/hover surface.
  - Ink navy `#18243A` — content.
  - Resident amber `#E89B2C` — persistent-account state.
  - Circuit teal `#197C78` — confirmed success.

### Layout exploration

Option A — relay list, selected:

```text
┌──────────────────────────────────┐
│ SWITCHBOARD        + Add account │
│ zhuanzhuan.com · live: 1024      │
├──────────────────────────────────┤
│ ●  Lin / 1024        CURRENT  ⋮  │
│ │  QA Robot / 2048    RESIDENT ⋮ │
│ ○  Guest / 4096       EXPIRED ⋮  │
│                                  │
│ Restore 9988          Sign out   │
├──────────────────────────────────┤
│ Import                     Export │
└──────────────────────────────────┘
```

Option B — avatar card grid, rejected:

```text
┌──────────────────────────────────┐
│ [avatar] [avatar] [avatar]       │
│ [name  ] [name  ] [name  ]       │
│ controls below                    │
└──────────────────────────────────┘
```

Grid uses less text width, hides UID/status, and makes secondary controls depend on right-click or hover. Relay list scans faster and scales to longer names.

### Self-critique and revision

Initial instinct was a dark developer-console surface with bright green signal color. That matches a common AI-generated dark/acid default, not this product. Revised direction uses cool paper-blue surfaces, cobalt rail, amber resident marker, and restrained motion. One memorable rail carries the visual risk; remaining controls use quiet daisyUI defaults.

### daisyUI component selection

- `list` over `card`/`menu`: accounts are repeated selectable records with metadata, not isolated content cards or navigation links.
- `fieldset` with `textarea`, `input`, `checkbox`: UID supports batch newline input; nickname and resident remain explicit related fields.
- `dropdown` using `<details>` over a custom context menu: cross-browser click/keyboard behavior, visible discovery, no positioning script.
- `avatar` + `badge`: portrait/fallback and current/resident/environment/expired status.
- `alert` for persistent unsupported-domain/error states; `toast` for transient success/import summaries; `loading` inside the action currently running.
- `button` for every action. Semantic colors come from daisyUI theme variables; `primary` marks only the live identity/action emphasis.

## Architecture

```text
entrypoints/popup/App.tsx
        |
        v
entrypoints/popup/login-core.ts
        |
        v
entrypoints/popup/adapters.ts
        |
        +-- wxt/browser: tabs, cookies, storage
        +-- fetch: primary credential API, optional metadata API
```

No interface/factory with one implementation. `login-core.ts` imports concrete adapter functions. Split adapter only after a second runtime consumer exists or reviewability measurably fails.

### `App.tsx`

Owns Solid signals, form values, visible modes, pending operation, notice state, native file/clipboard/download UI, and daisyUI markup. It calls use cases and renders returned safe account/session summaries. It never receives a PPU credential.

### `login-core.ts`

Owns normalized account/session types, boundary validation, domain/PPU/batch parsing, retention calculations, storage normalization, and ordered use cases:

- `initializePopup`
- `addAccounts`
- `switchAccount`
- `clearSession`
- `restoreExternalSession`
- `deleteAccount`
- `importAccounts`
- `exportAccounts`

Pure helpers are exported only when needed by the runnable core check.

### `adapters.ts`

Owns endpoint/cookie/storage constants and all effects:

- active tab lookup and captured `tabId`
- Promise-based cookie read/write/remove
- reload by explicit `tabId`
- raw `storage.local` / `storage.sync` access using legacy keys
- primary and metadata fetch

Returned external payloads remain `unknown` until core validation. Errors include operation context but never credentials.

## Data Contracts

```ts
interface Account {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  resident: boolean
  expiresAt: number
  addedAt: number
}

interface LoginIdentity {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  sessionCredential: string
}

interface ExternalSessionSummary {
  uid: string
  expiresAt: number
}
```

Credential-bearing restorable session stays inside core/storage boundary:

```ts
interface StoredExternalSession {
  sessionCredential: string
  uidMarker: string
  sessionExpiresAt: number
  uidExpiresAt?: number
}
```

Storage reader accepts legacy names (`expires`) and old credential-bearing account records, normalizes to `expiresAt`, then omits account `ppu` on writes/exports. Old import files remain accepted; credentials are discarded.

## Core Flows

### Initialize

```text
capture active tab
  -> validate exact target hostname
  -> migrate sync keys once
  -> read current PPU cookie
  -> parse live UID by field name
  -> load/normalize accounts + external session
  -> if live managed account expired: clear session and reload captured tab
  -> return safe popup state
```

### Switch

```text
capture supported active tab
  -> lookup selected canonical UID and fresh PPU
  -> read current PPU + uid cookies
  -> save current external session only when not managed
  -> write PPU cookie (await)
  -> write uid cookie (await)
  -> renew selected account 7/2 days and persist without PPU
  -> reload captured tab ID
  -> return success
```

No storage/UI success occurs before both cookie writes. Cookie expiration uses epoch seconds; account retention uses epoch milliseconds. A failed `uid` write restores the previous cookie pair. If account renewal persistence fails after cookie replacement, core restores the same previous pair and does not reload.

### Clear

```text
capture supported active tab
  -> remove PPU
  -> remove uid
  -> remove external session
  -> reload captured tab ID
```

### Restore

```text
capture supported active tab
  -> load still-valid external session
  -> write PPU
  -> write uid
  -> reload captured tab ID
```

The stored external session retains the original expiration of each cookie, including a missing UID expiration for a session cookie, and remains available after restore; clear removes it.

## Error Model

- Unsupported/missing/restricted tab returns a typed unsupported state; no storage/cookie mutation.
- Primary API network/status/business/schema failures stop add/switch and surface an actionable message.
- Metadata enrichment failure does not invalidate a valid primary identity.
- `PPU` write failure stops before reload and before success state. A later `uid` or account-storage failure attempts to restore the previous cookie pair and reports whether restoration was incomplete.
- Invalid import fails before any account mutation. Batch add is the deliberate exception: each UID failure is counted, remaining UIDs continue.
- No retry or timeout dependency. Browser/fetch defaults remain until a measured requirement demands more.

## Manifest and Compatibility

`wxt.config.ts` generates one manifest shape:

- `storage`, `cookies`, `activeTab`
- `*://*.zhuanzhuan.com/*`
- exact primary HTTPS API host
- exact legacy metadata HTTP API host
- Chrome MV3 `_execute_action`; Firefox MV2 `_execute_browser_action`

WXT converts host permissions/action shape for Firefox MV2. Popup metadata sets Firefox `default_area` to `navbar`. No `incognito` key, Gecko ID, or false `data_collection_permissions: ["none"]` declaration is invented.

## Validation

- Runnable Node 24 core check: hostname, batch parsing, PPU field parsing, retention, import normalization, secret stripping.
- TypeScript compile and changed-file ESLint.
- Chrome/Firefox builds.
- Generated manifest assertion for MV/action/permissions/hosts/commands.
- Chrome/Firefox zip.
- Manual smoke where browsers and live internal APIs are available.

## Rollout and Rollback

- Build as new internal packages first. Existing store identity upgrade is not promised.
- Preserve legacy import compatibility for manual account migration.
- Rollback is reinstalling the prior extension; source repository remains untouched.
- If popup-unload failures are observed, move only switch/clear/restore transaction execution into a background entrypoint. Keep core and UI contracts unchanged.
