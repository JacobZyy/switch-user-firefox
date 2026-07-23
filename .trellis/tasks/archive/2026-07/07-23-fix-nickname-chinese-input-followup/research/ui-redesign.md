# Catppuccin Frappé UI Redesign Research

## 1. Scope

**Subject:** QA account switcher.

**Single job:** find an account by nickname or UID, copy either identifier from
its icon, or select the account row to switch.

Keep two small surfaces:

- **Popup, 360 px:** title/add entry, nickname-or-UID query, account rows.
- **Extension tab:** add-account form only. Existing import/export/clear/restore
  may remain inside collapsed “更多操作”.

Do not add hostname/current-identity summary, status filters, restore footer,
environment, expiry metadata, account table, or custom keyboard shortcuts.
Keep only the account portrait needed to identify each row.

## 2. Current evidence

- Current popup header and target summary occupy
  `entrypoints/popup/App.tsx:279-312`.
- Full add form currently expands above the list
  (`entrypoints/popup/App.tsx:347-398`).
- Existing narrow-screen account `list` is reusable
  (`entrypoints/popup/App.tsx:400-491`).
- Account row currently makes the whole content area the switch button, while
  copy is hidden in the low-frequency menu
  (`entrypoints/popup/App.tsx:420-485`).
- Import/export/clear/restore are crowded into the popup footer
  (`entrypoints/popup/App.tsx:495-517`).
- Current custom light theme occupies
  `entrypoints/popup/style.css:3-41`; Catppuccin Frappé can replace it.
- Add, switch, clear, restore, and delete resolve the active Zhuanzhuan tab
  through `requireSupportedTab()`
  (`entrypoints/popup/login-core.ts:331-335`, `438-565`).
- Opening an extension tab changes the browser's active tab. Add form and legacy
  target-dependent operations therefore need an explicit, revalidated target
  tab ID.

## 3. Theme

Use `@catppuccin/daisyui@2.1.1` with its `frappe` flavor. Do not copy its
variables into a custom theme and do not override its colors.

```ts
import { createCatppuccinPlugin } from '@catppuccin/daisyui'

export default createCatppuccinPlugin('frappe')
```

```css
@plugin "@iconify/tailwind4";

@plugin "daisyui" {
  themes: false;
  logs: false;
}

@plugin "./catppuccin-theme.ts";
```

Six usage roles, all mapped directly to Frappé semantic tokens:

| Role     | daisyUI token  | Use                                           |
| -------- | -------------- | --------------------------------------------- |
| Canvas   | `base-200`     | Popup/tab background                          |
| Surface  | `base-100`     | Account rows, form, menus                     |
| Boundary | `base-300`     | Row dividers, field borders                   |
| Content  | `base-content` | Text; opacity utilities create secondary text |
| Action   | `primary`      | Add/save and active focus                     |
| Failure  | `error`        | Failed action and delete                      |

Use built-in `success` only for copy/save confirmation. No decorative secondary
palette.

Typography:

- Chinese/UI text: `ui-sans-serif, system-ui, -apple-system, "Segoe UI",
sans-serif`.
- UID: `ui-monospace, "SFMono-Regular", Consolas, monospace`, tabular numerals.
- No external font.

Motion is limited to color, border, and opacity. No `transform`, `scale`, or
entrance animation on popup root, form fields, or editable ancestors.

## 4. Information hierarchy

### Popup

1. **Title + add entry**
2. **Nickname-or-UID query**
3. **Account rows**

Each account row always shows:

- portrait or icon fallback;
- nickname text + adjacent icon-only copy button;
- full UID + adjacent icon-only copy button;
- icon-only delete button;
- a row-wide native switch target behind those action buttons.

Nickname and UID are never hidden by truncation without a way to reveal the
full value. Copy/delete buttons do not trigger switching; account text and empty
row space do.

No footer. No target summary. No metadata badges or status filters.

### Extension tab

1. **添加账号**
2. UID batch field
3. Nickname alternative field
4. Resident checkbox
5. Cancel/save actions
6. Optional collapsed **更多操作**

The tab contains no account list or account table. Its purpose is giving the
add form stable space outside the popup, especially for IME input.

## 5. Wireframes

### Popup, 360 px

```text
┌────────────────────────────────────────┐
│ Switchboard                     [+ 添加]│
├────────────────────────────────────────┤
│ [ 查询 nickname 或 UID               ]│
├────────────────────────────────────────┤
│ (头像) 测试账号昵称               [复制图标]│
│        UID 16615952533847242880 [复制] [删除]│
│        非操作区点击切换                  │
├────────────────────────────────────────┤
│ (头像) 另一个测试账号             [复制图标]│
│        UID 10002              [复制] [删除]│
└────────────────────────────────────────┘
```

### Add-account tab

```text
┌──────────────────────────────────────────────────────┐
│ Switchboard / 添加账号                               │
├──────────────────────────────────────────────────────┤
│ UID（支持逗号或换行批量输入）                        │
│ [10001, 10002                                      ]│
│ [                                                  ]│
│                                                     │
│ 或按 nickname 查询                                  │
│ [测试账号昵称                                      ]│
│                                                     │
│ [ ] 常驻账号（保留 7 天）                           │
│                                  [取消] [保存账号]   │
├──────────────────────────────────────────────────────┤
│ ▸ 更多操作                                          │
│   展开后：[导入] [导出] [清除登录] [恢复原账号]      │
└──────────────────────────────────────────────────────┘
```

If old operations are removed instead of retained, omit “更多操作” entirely.
Do not create a second management surface.

## 6. daisyUI component choices

| Need             | Component                                                  | Reason                                            |
| ---------------- | ---------------------------------------------------------- | ------------------------------------------------- |
| Popup rows       | `list`, `list-row`, `list-col-grow`                        | Existing narrow layout; no table needed           |
| Portrait         | `avatar`, `avatar-placeholder`                             | Stored portrait with stable compact fallback      |
| Query            | `input input-sm`                                           | One nickname-or-UID text query                    |
| Direct actions   | row-wide native button + `btn btn-ghost btn-square btn-xs` | Large switch target; compact copy/delete icons    |
| Add form shell   | `card card-border card-sm`, `fieldset`                     | One bounded task                                  |
| Batch UID        | `textarea textarea-sm`                                     | Existing comma/newline contract                   |
| Nickname         | IME probe decides `input` or one-row `textarea`            | Real Firefox behavior outranks visual consistency |
| Resident         | `checkbox checkbox-sm`                                     | Existing binary option                            |
| More operations  | `collapse collapse-arrow` using `<details>`                | Native expandable disclosure                      |
| Copy/save notice | `toast toast-end toast-bottom` + `alert-success`           | Short, non-blocking confirmation                  |
| Persistent error | `alert alert-error alert-soft`                             | Error remains visible until resolved              |
| Loading          | `skeleton` rows; action-local `loading-spinner`            | Stable popup layout                               |

Rejected:

- account `table` or card grid;
- metadata badges beyond the current-row indicator;
- modal add form;
- popup footer/dock;
- status `filter`;
- separate switch button or delete menu;
- `kbd` hints or custom shortcut handling;
- hand-copied Catppuccin palette.

## 7. Interaction contract

### Query

- Case-insensitive substring match against normalized nickname **or** UID.
- Query is local to current popup lifetime; no storage.
- Empty query shows all accounts.
- No matches: `未找到匹配“测试”的账号` and a `清除查询` button.
- Query field must not use signal-backed `value` writes during IME composition.

### Copy

- Nickname and UID each have a visible adjacent icon-only copy button.
- Only the icon button copies. Accessible names include copied value.
- Copy is a sibling of the row-wide switch button, so it never triggers switch.
- Success: `昵称已复制` or `UID 已复制`.
- Failure: inline/alert message keeps source text available for manual copy.
- Never copy session credentials.

### Switch

- The row-wide native button switches account from text or empty row space.
- Copy/delete remain sibling icon buttons layered above it.
- Pending spinner stays on that row's portrait.
- Delete uses a low-emphasis error-colored trash icon.

### Keyboard and focus

- Use native `Tab`, `Shift+Tab`, `Enter`, and `Space` behavior only.
- No `/`, arrow-navigation, copy, or add shortcuts.
- Focus remains visibly styled on the row, copy, and delete buttons.
- No handler intercepts IME Space or Enter.

## 8. States

### Empty

- No accounts: `暂无账号`.
- One action: `添加账号`.
- No illustration, relay track, or metadata placeholder.

### Loading

- Keep title/query visible.
- Show two account-row skeletons.
- Switch mutation uses a row-local portrait spinner.

### Error

- Initialization failure: `alert-error`, concise reason, `重试`.
- Query never produces an error state; it produces no-match state.
- Copy/switch failure stays above the list and does not erase rows.
- Add validation error sits beneath the field and focuses it.
- Success toast may disappear; actionable error must not.

## 9. Target tab contract

Popup opens the add-account tab while a supported Zhuanzhuan tab is active.
Current add API cannot use the newly active extension tab.

Minimum safe contract:

1. Popup captures supported target tab ID before opening add tab.
2. Add-tab URL receives only that numeric ID.
3. Before add, clear, or restore, resolve tab by ID and revalidate its current
   URL with `isSupportedHostname`.
4. Closed or navigated target disables target-dependent actions with
   `目标转转标签页已失效，请重新从目标页面打开插件`.
5. Import/export may remain available because they are storage-only.
6. Never select “first Zhuanzhuan tab”; multiple QA tabs make that unsafe.

## 10. Acceptance

- Popup width remains 360 px; no horizontal scrolling.
- Popup contains only title/add, nickname-or-UID query, and account rows.
- Every row exposes portrait/fallback, nickname, UID, and icon-only copy controls.
- Account item text/background switches through one native row-wide target.
- Delete is an accessible low-frequency icon button; copy/delete never switch.
- Add tab contains form only; optional legacy actions stay collapsed.
- No hostname/current summary, status filters, restore footer, environment,
  expiry, account table, or custom keyboard shortcuts.
- Catppuccin `frappe` is the only theme; no copied palette.
- Editable ancestors have no transform; IME composition receives no
  programmatic value rewrite.
- Add-tab actions use an explicitly revalidated target tab ID.
