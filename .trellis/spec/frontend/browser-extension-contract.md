# Browser Extension Contract

> Executable contract for the quick-login popup, browser effects, and generated manifests.

## 1. Scope / Trigger

Apply this contract to changes in `login-core.ts`, `adapters.ts`, popup account
actions, storage migration, cookie handling, or `wxt.config.ts`. The supported
runtime is normal browsing mode on Chrome MV3 and Firefox MV2. Store publication,
Firefox containers/private mode, and Chrome incognito are outside the current
contract.

## 2. Signatures

The UI calls these use cases:

```ts
declare function initializePopup(targetTabId?: number): Promise<PopupSnapshot>
declare function addAccounts(input: AddAccountsInput, targetTabId?: number): Promise<AddAccountsResult>
declare function switchAccount(uid: string): Promise<Account>
declare function clearSession(targetTabId?: number): Promise<void>
declare function restoreExternalSession(targetTabId?: number): Promise<void>
declare function deleteAccount(uid: string): Promise<void>
declare function importAccounts(text: string, targetTabId?: number): Promise<number>
declare function exportAccounts(): Promise<string>
declare function openAddPage(targetTabId: number): Promise<void>
```

Effect signatures stay in `adapters.ts` and use `wxt/browser` Promise APIs. The
generated Chrome command is `_execute_action`; Firefox MV2 uses
`_execute_browser_action`.

## 3. Contracts

```ts
interface Account {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  resident: boolean
  expiresAt: number // epoch milliseconds
  addedAt: number // epoch milliseconds
}

interface StoredExternalSession {
  sessionCredential: string
  uidMarker: string
  sessionExpiresAt: number // epoch milliseconds
  uidExpiresAt?: number // epoch milliseconds; absent means a session cookie
}
```

- Target hostname is exactly `zhuanzhuan.com` or a dot-delimited subdomain.
- A supported snapshot includes the validated active `targetTabId`. The popup
  opens `popup.html?view=add&targetTabId=<integer>` as a normal tab.
- An explicit target ID is untrusted runtime input. Before every add-tab
  mutation, resolve it with `tabs.get` and recheck HTTP(S) plus the exact target
  hostname. Never fall back from an invalid explicit ID to the active extension
  tab or the first matching Zhuanzhuan tab.
- Live UID comes from the named `UID` field in the active tab's `PPU` cookie.
- Every add/switch obtains a fresh canonical UID and PPU from the primary API.
- Normal account retention is 2 days; resident retention is 7 days.
- Cookie expiration passed to the browser is epoch seconds.
- Switch order is: capture target tab, lookup fresh identity, snapshot an
  unmanaged current session, write `PPU`, write `uid`, persist renewed safe
  account data, reload the captured tab ID.
- If `uid` write fails, the adapter restores the prior cookie pair. If account
  persistence fails after both writes, the core also restores the prior pair.
- External-session restore writes each cookie with its own captured expiration;
  the two expirations must not be collapsed into one, and missing UID expiration
  must remain a session cookie.
- Managed account storage/import/export never retains `ppu`. Only `otherUser`
  may contain a credential because restore requires it.
- Storage keys are `users`, `otherUser`, and `_migratedFromSync`. Migration reads
  legacy sync storage once; all new writes target local storage.
- Manifest permissions are `storage`, `cookies`, and `activeTab`, plus the exact
  target/API hosts declared in `wxt.config.ts`.
- Firefox alone declares required data collection for `authenticationInfo`,
  `personallyIdentifyingInfo`, and `websiteContent`. Remote login lookups
  exchange UID/nickname and authentication/cookie data, so `none` is false.

## 4. Validation & Error Matrix

| Condition                                            | Required result                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------ |
| Missing, restricted, or non-target active tab        | Return unsupported state or reject action; mutate nothing          |
| Missing, closed, stale, or cross-domain explicit tab | Reject add-tab action before API, cookie, or storage mutation      |
| Primary HTTP/business/schema failure                 | Reject add/switch with visible error; do not reload                |
| Missing, empty, boolean, or non-finite response code | Reject as a primary schema failure                                 |
| Metadata lookup failure                              | Keep the valid primary identity without enrichment                 |
| Invalid or mismatched imported UID                   | Reject the entire file before mutation                             |
| One batch UID fails                                  | Count it, persist no failed item, continue sequentially            |
| `PPU` write fails                                    | Do not attempt success or reload                                   |
| `uid` write fails                                    | Restore previous cookie pair; report failure; do not reload        |
| Account save fails after cookie writes               | Restore previous cookie pair; report failure; do not reload        |
| Managed live account is expired on initialize        | Remove both cookies and external session, then reload captured tab |
| PPU or persistent UID recovery cookie expired        | Remove stale record and reject restore                             |
| Firefox data declaration is missing or uses `none`   | Reject release verification; restore the exact required categories |

## 5. Good / Base / Bad Cases

- Good: a managed UID is selected on a target subdomain; fresh credentials are
  written in order, TTL renews, and the original tab ID reloads.
- Base: popup captures the valid target ID, opens the add surface, and a normal
  tab IME commits CJK nickname text before `addAccounts` revalidates that ID.
- Bad: `evilzhuanzhuan.com` must not pass the hostname check; an imported legacy
  `ppu` may be accepted for compatibility but must disappear after normalization.
  A closed source tab must not fall back to the active extension tab. Firefox
  must not declare `required: ['none']`.

## 6. Tests Required

- `vp run check:core` asserts exact/apex/subdomain matching and rejects suffix
  lookalikes.
- Assert batch trim, first-seen de-duplication, PPU field-name parsing, exact 2/7
  day retention, legacy expiry normalization, import key/UID mismatch rejection,
  and secret-free export.
- `vp run compile` and changed-file ESLint must pass.
- Build both browsers and assert the generated manifest version, action key,
  reserved command, exact permissions/hosts, popup, navbar hint, icons, exact
  Firefox data categories, absence of Firefox-specific settings in Chrome, and
  absence of new `tabs` / `clipboardWrite` permissions.
- Real API/cookie flows require a manual browser smoke. The add tab smoke must
  cover native CJK inline preedit, Space commit, refresh with the same target ID,
  and rejection after the source tab closes or navigates away.

## 7. Wrong vs Correct

Wrong:

```ts
hostname.endsWith('zhuanzhuan.com')
browser.cookies.set({ name: 'PPU', expirationDate: Date.now() + ttl })
browser.tabs.reload()
await addAccounts(input) // active tab is now the extension page
```

Correct:

```ts
hostname === 'zhuanzhuan.com' || hostname.endsWith('.zhuanzhuan.com')
await browser.cookies.set({ name: 'PPU', expirationDate: Date.now() / 1000 + ttlSeconds })
await browser.tabs.reload(capturedTabId)
await addAccounts(input, capturedTabId) // core resolves and revalidates it
```

The wrong version accepts lookalike hosts, mixes milliseconds with cookie epoch
seconds, can reload a different tab after the async lookup, and loses the source
tab when a normal extension page becomes active.

Wrong Firefox declaration:

```ts
const firefoxSettings = {
  data_collection_permissions: {
    required: ['none'],
  },
}
```

Correct Firefox declaration:

```ts
const firefoxSettings = {
  data_collection_permissions: {
    required: [
      'authenticationInfo',
      'personallyIdentifyingInfo',
      'websiteContent',
    ],
  },
}
```
