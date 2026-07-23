# State Management

> Current state-management conventions in this project.

## State Ownership

- Surface-local state (`loading`, filter/form values, pending action, notice,
  visible error) uses local Solid signals. Popup filter state and add-tab form
  state are never persisted.
- Managed account records and the recoverable external session use
  `browser.storage.local` through `adapters.ts`.
- `browser.storage.sync` is read only by the one-time legacy migration. New writes
  never target sync storage.
- The live identity is derived from the active tab's `PPU` cookie on every popup
  open. The add tab derives it from the explicit source tab ID carried in its
  URL and revalidated through `tabs.get`. There is no persisted selected-account
  field or target-tab field.
- API identity data is fetched fresh for add and every switch; there is no client
  cache or retry layer.

## Persisted Records

The local keys remain compatible with the legacy extension:

- `users`: normalized `Record<uid, Account>` without PPU credentials.
- `otherUser`: one credential-bearing external session required for restore.
- `_migratedFromSync`: boolean one-time migration marker.

Storage parsing occurs in `login-core.ts`; storage adapters deliberately return
`unknown`.

## Update Rules

- Import skips existing UIDs rather than overwriting them.
- Batch add persists each successful UID before moving to the next. Build a new
  account map before each save so a failed write cannot leak into the next save.
- Derived current/expired/status values are not separately persisted.
- Never store `targetTabId`; tab IDs are runtime capabilities that can become
  stale or be reused after restart.
- Do not introduce a global state library while the popup remains the only
  component owner.
