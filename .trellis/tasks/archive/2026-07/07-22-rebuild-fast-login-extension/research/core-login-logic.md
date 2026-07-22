# Research: Core login logic in the source extension

- Query: Trace `../switchuserextension` from toolbar action and user input through API/storage/cookie work to the final tab state; identify portable Chrome/Firefox invariants without copying credential values.
- Scope: mixed (source repository plus official Chrome/Firefox WebExtension references)
- Date: 2026-07-22

## Findings

### Files found

- `../switchuserextension/manifest.json` — MV3 action entrypoint, API permissions, target host permission, and incognito mode.
- `../switchuserextension/popup.html` — popup states and every user-facing trigger.
- `../switchuserextension/popup.js` — all initialization, account lookup, persistence, session switching, restore, logout, import/export, and feedback logic; there is no background or content-script entrypoint.
- `../switchuserextension/popup.css` — visibility/active/resident/expired presentation; expired rows remain clickable.
- `../switchuserextension/README.md` — user-visible baseline: add, switch-and-reload, 2/7-day account retention, import/export, remove, and resume behavior.
- `../switchuserextension/docs/superpowers/specs/2026-04-27-batch-add-users-design.md` — batch-input rules and continue-on-error intent.

### Entry and initialization

1. MV3 `action.default_popup` opens `popup.html`; the HTML loads the one script `popup.js` (`manifest.json:2-15`, `popup.html:48-50`). All privileged work therefore lives in an ephemeral popup document.
2. `DOMContentLoaded` starts `initializeState()` and registers handlers for add, submit, list switch, remove, resume, import, and export (`popup.js:3-42`).
3. Initialization first attempts a one-time `storage.sync` -> `storage.local` migration, then queries the active tab (`popup.js:45-50`, `popup.js:606-632`).
4. It parses `Tab.url`, takes `hostname`, and admits any hostname for which raw `endsWith('zhuanzhuan.com')` is true; otherwise it hides actions and shows the domain message (`popup.js:52-67`). The intended invariant is narrower—apex or a real subdomain—because the manifest and README specify `*.zhuanzhuan.com` (`manifest.json:22-24`, `README.md:43-45`). Port with `host === base || host.endsWith('.' + base)`, not the loose suffix test.
5. On an admitted tab it reads all cookies for that URL, finds the session cookie, parses its `&`-separated fields, and derives the active UID from the cookie rather than storage (`popup.js:69-82`). It then reads `users` from local storage and renders only when the object is non-empty (`popup.js:84-93`).

### Inputs and lookup contracts

- Add accepts a trimmed UID, nickname, or both; both empty produces an alert and no side effect (`popup.html:19-28`, `popup.js:289-298`).
- A comma, Chinese comma, or newline in the UID field selects batch mode. Values are split, trimmed, empty entries removed, and de-duplicated in first-seen order. Nickname and resident input are ignored; lookups run sequentially, a failing UID is counted and skipped, and the remainder continue (`popup.js:300-348`; `docs/superpowers/specs/2026-04-27-batch-add-users-design.md:16-59,92-103`).
- `queryUser` sends present `uid`/`nickname` fields as `URLSearchParams` to the primary HTTPS login endpoint. HTTP failure throws a generic error; a nonzero/coercibly-nonzero `respCode` throws the server message (`popup.js:429-452`).
- Inferred primary shape (no fixture or validator exists): `{ respCode: string | number, errMsg?: string, respData: { uid, ppu, nickname?, portrait?, uidEnv?, ... } }`. `ppu` is credential material; no value is reproduced here.
- A second, plain-HTTP lookup keyed by the canonical returned UID may enrich `nickname` and `uidEnv`. A non-OK response is ignored, but a JSON/parsing exception aborts the whole query (`popup.js:454-473`). Inferred shape: `{ userList?: { nickname?: string, uidEnv?: string } }`.
- Single and batch add persist the full unvalidated primary object, then add `resident`, `expires`, and `addedAt`; the object is keyed by canonical returned UID (`popup.js:351-397`). `expires`/`addedAt` are epoch milliseconds. Resident records get 7 days and normal records 2 days. Re-adding the same UID overwrites it.

### Persisted data shapes

- `users`: `Record<uid, UserRecord>`, where source `UserRecord` is the whole API payload plus `{ uid, resident: boolean, expires: epochMs, addedAt: epochMs, nickname?, portrait?, uidEnv? }` and credential field `ppu` (`popup.js:355-366`, `popup.js:381-396`).
- `otherUser`: `{ ppu: Cookie, uid: Cookie, expires: epochMs }`; it contains two cookie values and must be treated as secret. It exists only to restore a pre-switch account not found in `users` (`popup.js:640-655`).
- `_migratedFromSync`: boolean migration marker (`popup.js:606-632`). Migration copies nonempty `users`/`otherUser`, can overwrite existing local keys, catches failures, and still sets the marker, so it never retries.
- `currentUid`: popup-memory only. It is re-derived from the current session cookie on every popup open (`popup.js:19-23`, `popup.js:69-82`).
- The source exports all of `users`, including its credential-bearing field, and import requires that field even though normal switching always fetches a fresh credential (`popup.js:669-729`). This persistence/export is not required for login semantics and should not be copied into the normalized account record. If legacy import compatibility is required, accept then discard that field; never log or re-export it.

### Exact switch-to-final-state sequence

Clicking a user row calls `switchUser(user)` (`popup.js:210-217`):

1. Re-query the primary API by stored UID; the stored credential is not used (`popup.js:476-483`). This fresh lookup is a core invariant.
2. Parse the returned cookie header-like string by taking the first `;` segment and removing an assumed four-character prefix (`popup.js:482-484`). This encodes a fragile source-format assumption; preserve the semantic extraction, not fixed offsets.
3. Query the active tab again. Before overwriting it, read the current session and UID cookies. If both exist and the UID encoded in the session cookie is absent from `users`, save the two cookie objects as `otherUser` with the session cookie's expiry converted from epoch seconds to epoch milliseconds (`popup.js:485-488`, `popup.js:640-655`). The old parser assumes the UID is the second `&` field (`popup.js:648-649`); field order must not become an invariant.
4. Set the domain-wide session cookie for `.zhuanzhuan.com` and `/`. Only its successful callback starts setting the UID marker cookie with the same scope (`popup.js:489-510`).
5. Only after both callbacks report success does the source reload and schedule popup closure after success feedback (`popup.js:496-520`, `popup.js:734-754`). There is no redirect/new tab; the final browser-visible transition is a reload.
6. Independently of those callbacks, the source renews the selected stored record for 7/2 days, merges fresh API data, writes storage, marks `currentUid`, and re-renders (`popup.js:525-541`). Thus source persistence/UI can claim success even if cookie work later fails; this race is not a business invariant.

### Remove, expiry, and restore flows

- Manual remove and automatic expiry use the same `removePPUCookie`: remove session cookie, then UID cookie; only after both callbacks lack `runtime.lastError` does it clear `currentUid`, delete `otherUser`, re-render, reload, and close (`popup.js:548-587`). Removing an absent cookie is treated as success by the API.
- Rendering marks any expired stored row but does not delete or disable it. If that expired UID is the current cookie-derived UID, render triggers logout without awaiting it (`popup.js:161-175`, `popup.css:166-168`). Clicking an expired row performs a fresh lookup and renews it.
- Restore reads an unexpired `otherUser`, submits both stored cookies, immediately reloads, then closes after feedback (`popup.js:399-427`, `popup.js:658-667`). The two writes are neither awaited nor error-checked, so reload can race them. A session cookie with no `expirationDate` cannot be restored because derived `expires` is invalid and is removed.
- Restore does not delete `otherUser`; while restored, its button is merely disabled (`popup.js:178-186`, `popup.js:420-425`). A later explicit remove deletes it.

### Current errors and boundary behavior

- Unsupported domain: initialization returns before cookie/storage rendering and shows a fixed message (`popup.js:52-67`). The loose suffix check admits lookalike hosts, after which cookie permission failure is not handled.
- Missing tab, malformed/undefined tab URL, `cookies.getAll` failure, and initialization/migration storage failures have no user-visible error; some become unhandled callback errors (`popup.js:45-95`).
- Primary fetch/status/business errors abort add/switch; add exposes the thrown value with `alert`, while switch collapses every caught error to a generic failure alert (`popup.js:375-378`, `popup.js:442-450`, `popup.js:542-545`). There is no timeout, retry, loading lock, or double-click protection.
- Missing `userData.ppu` silently skips cookie mutation but still proceeds into storage/current-UID update (`popup.js:482-541`). A missing selected record causes the renewal dereference to throw (`popup.js:528-532`).
- Main switch checks cookie callback errors only in the console, while the outer `try/catch` cannot catch those callback errors (`popup.js:496-522`). Restore does not check at all (`popup.js:404-421`).
- Main switch passes `Date.now() + sevenDaysMs` to `expirationDate` (`popup.js:489-509`), but WebExtension APIs require epoch **seconds**. This is a source bug, not a portable seven-day invariant; use `Date.now() / 1000 + sevenDaysSeconds`.
- Reload calls omit `tabId`, so both browsers reload whichever tab is selected at callback time, not necessarily the tab captured before network/cookie work (`popup.js:421`, `popup.js:515`, `popup.js:578`). Preserve the captured tab by ID.
- Source logs API/cookie objects that can carry credentials (`popup.js:361`, `popup.js:390`, `popup.js:500`, `popup.js:514`, `popup.js:644-649`) and renders API fields with `innerHTML` (`popup.js:210-215`). Neither behavior is part of login semantics; do not port either.
- Import is an untrusted JSON boundary. It validates top-level object, UID/key equality, credential-string presence, and numeric expiry, then merges only previously absent UIDs (`popup.js:681-731`); other fields remain unvalidated.

### Manifest and WebExtension API inventory

| Source use                   | Evidence                                         | Source declaration                                              | Portable conclusion                                                                                                                                                                                                                                                                            |
| ---------------------------- | ------------------------------------------------ | --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Toolbar popup                | `manifest.json:13-15`                            | `action.default_popup`                                          | MV3 `action` is the true entrypoint; no background/content script exists.                                                                                                                                                                                                                      |
| Local/sync storage           | `popup.js:589-632`                               | `storage` (`manifest.json:16-21`)                               | Required if the account list persists; sync is migration-only.                                                                                                                                                                                                                                 |
| Cookie get/getAll/set/remove | `popup.js:69-82,404-419,489-520,551-585,640-655` | `cookies` plus `*://*.zhuanzhuan.com/*` (`manifest.json:16-24`) | Both API and matching host permission are required.                                                                                                                                                                                                                                            |
| Active tab URL               | `popup.js:50-67,402-405,485-490,549-552`         | both `tabs` and `activeTab`                                     | `tabs.query`/`reload` themselves need no `tabs` permission. Because opening the toolbar action grants `activeTab`, `tabs` is redundant for this flow; retain only `activeTab` plus exact host access unless another caller proves otherwise.                                                   |
| Tab reload                   | `popup.js:421,515,578`                           | no extra API permission                                         | Pass the captured `tabId`; await rejection.                                                                                                                                                                                                                                                    |
| Cross-origin fetch           | `popup.js:16-18,429-471`                         | neither API host is in `host_permissions`                       | Source relies on ambient CORS/browser behavior. A reliable port needs exact scheme+host permissions for the primary HTTPS host and secondary HTTP host, or an approved same-origin backend. Do not broaden to all URLs. Prefer replacing/retiring the HTTP lookup if an HTTPS endpoint exists. |
| Incognito                    | `manifest.json:25`                               | `incognito: split`                                              | Firefox does not support split mode and installs such an extension as `not_allowed`; private-mode parity cannot be claimed without an explicit per-browser decision.                                                                                                                           |

Source code mixes callback-style global `chrome` calls with awaited calls (`popup.js:50-95`, `popup.js:399-421`, `popup.js:485-520`, `popup.js:593-655`). Chrome MV3 supports Promises for most methods and retains callbacks; Firefox exposes `chrome` mainly for callback compatibility and `browser` for Promises. A WXT port must use one Promise-based compatibility surface consistently and handle rejection rather than `runtime.lastError` callbacks.

The popup itself is another boundary: Chrome and Firefox unload it when the user clicks outside. All source work runs there, so a user dismissing the popup can terminate an in-flight lookup/switch. Keeping work in the popup is the minimum implementation; move only the cookie transaction to a background entrypoint if switch completion after popup dismissal is an acceptance requirement.

### Behavior invariants to preserve

1. Operate only on the active, supported site tab; a non-site tab gets no login/storage mutation.
2. The active-account indicator is derived from the current session cookie on popup open, not from a persisted "selected UID".
3. A selected account is refreshed through the login API by canonical UID every time; do not reuse the credential embedded in the stored/exported account record.
4. Before overwriting cookies, preserve a valid current external account only when it is not in the managed list, so it can be restored.
5. A switch changes exactly the session cookie and UID marker cookie at the site-wide domain/path; reload the captured tab only after both writes succeed.
6. Account retention metadata renews to 7 days for resident users and 2 days otherwise; only one resident is enforced by the add-form UI, not by stored-data validation.
7. Remove clears both login cookies and the saved external account, then reloads. Restore reinstates both saved cookies only while that snapshot is unexpired.
8. Adding/querying an account does not log in; login state changes only through switch, restore, remove, or automatic current-account expiry.
9. Batch input remains sequential, deduplicated, non-resident, and continue-on-error; imported existing UIDs are skipped rather than overwritten.
10. Credential values are never UI state, log data, or export data in the port. This tightens security without changing the fresh-lookup login semantics.

### Minimum portable core boundary

Keep the UI outside the core and give the core only these concrete boundaries—no broader framework is evidenced:

- `LoginApi.lookup({ uid?, nickname? }) -> LoginIdentity`: owns both endpoint calls, runtime validation, canonical UID, and extraction of the opaque session credential.
- `AccountRepository`: owns `users` normalization, 2/7-day renewal, one-time legacy migration, and the short-lived secret `otherUser`; exported account data must exclude credentials.
- `BrowserSession`: `getActiveTab`, `readLoginCookies`, `writeLoginCookies`, `removeLoginCookies`, and `reloadTab(tabId)` through the WXT/WebExtension Promise API. It alone knows cookie names/domain/path and browser error shapes.
- `switchAccount(uid)`: lookup fresh identity -> snapshot unknown current session -> sequentially/atomically write both cookies -> renew account -> reload captured tab -> return a typed success/failure result. UI only invokes it and renders that result.
- `restoreExternalAccount` and `clearSession`: reuse the same cookie transaction helpers; do not duplicate cookie details or reload rules in components.

Minimum normalized shapes:

```ts
interface Account {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  resident: boolean
  expiresAt: number // epoch ms
  addedAt: number // epoch ms
}

interface LoginIdentity {
  uid: string
  nickname?: string
  portrait?: string
  uidEnv?: string
  sessionCredential: string // secret, transient only
}

interface RestorableSession {
  sessionCredential: string // secret, local only; never log/export
  uidMarker: string
  expiresAt: number // epoch ms
}
```

### External references

- Chrome Cookies API: `cookies` plus matching host permission; `expirationDate` is epoch seconds. https://developer.chrome.com/docs/extensions/reference/api/cookies
- MDN `cookies.set`: Promise contract and epoch-seconds expiration. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/set
- MDN `cookies.remove`: URL/name selection, current cookie store, `null` when absent. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/cookies/remove
- Chrome Tabs API: `tabs` controls sensitive tab properties, while reload/query namespace access needs no such permission; reload without ID targets the selected tab. https://developer.chrome.com/docs/extensions/reference/api/tabs
- Chrome cross-origin requests: extension-page fetches need exact host permissions for privileged cross-origin access. https://developer.chrome.com/docs/extensions/develop/concepts/network-requests
- MDN Chrome incompatibilities: `browser`/Promise versus `chrome`/callback compatibility. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/Chrome_incompatibilities
- MDN `incognito`: Firefox does not support `split`; WebExtension `storage.local` is shared. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/manifest.json/incognito
- MDN Storage API: storage values are JSON-like and storage is not encrypted. https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/storage
- Chrome/MDN popup lifecycle: popups close/unload when focus leaves them. https://developer.chrome.com/docs/extensions/develop/ui/add-popup and https://developer.mozilla.org/en-US/Add-ons/WebExtensions/user_interface/Popups

### Related specs

- `.trellis/spec/guides/cross-layer-thinking-guide.md` — requires an end-to-end data-flow map, explicit formats, and one validation owner at each external boundary.
- `.trellis/spec/guides/code-reuse-thinking-guide.md` — cookie/session details must have one owner rather than being repeated in UI actions.
- `.trellis/spec/frontend/type-safety.md` — API, storage, import, and browser messages are new untrusted boundaries requiring runtime validation.
- `.trellis/spec/frontend/state-management.md` — popup-local state stays local; browser storage is only for persisted/source state.
- `.trellis/spec/frontend/directory-structure.md` — surface-only UI stays under `entrypoints/popup`; add shared modules only for actual cross-entrypoint/core reuse.
- `.trellis/spec/frontend/quality-guidelines.md` — Firefox-first behavior plus Chrome parity and the smallest runnable regression check are required.

## Caveats / Not Found

- `.codegraph/` is absent in `../switchuserextension`; source discovery used `rg` as instructed.
- This is static analysis. The two live endpoints were not called, no cookie values/tokens were copied, and no Chrome/Firefox runtime was exercised.
- No tests, response fixtures, schema, package manifest, background script, or content script exist in the source. API response shapes are inferred from property reads and must be validated during implementation.
- The source README says Chrome only (`README.md:1-3`). Any Firefox behavior beyond standards/documentation is unverified.
- Source `incognito: split`, credential persistence/export, fixed-offset cookie parsing, expiration-unit error, callback races, omitted reload tab IDs, console logging, and `innerHTML` rendering are implementation liabilities, not behavior invariants.
