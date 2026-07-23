# Implementation Plan

## Ordered changes

- [x] Add target-tab lookup and add-tab opening effects in `adapters.ts`.
- [x] Thread optional target tab ID through core initialization and add-tab
      mutations; expose validated ID in supported snapshots.
- [x] Parse `view=add` and safe integer `targetTabId` in `main.tsx`.
- [x] Rebuild `App.tsx` into popup and add-tab branches:
  - [x] popup filter, paired nickname/UID display, two copy actions, switch,
        low-frequency delete;
  - [x] add-tab UID/nickname/resident form;
  - [x] collapsed import/export/clear/restore actions;
  - [x] distinct empty, no-match, loading, error, success states.
- [x] Replace custom theme/CSS with Catppuccin Frappé and surface-aware sizing.
- [x] Close the add tab after a fully successful add; retain partial-failure
      feedback in the tab.
- [x] Add the Tailwind 4 Iconify plugin and Lucide collection; replace copy and
      delete text controls with accessible icon-only buttons.
- [x] Make the whole account item a native switch target without nesting its
      copy/delete buttons; show portrait with an icon fallback.
- [x] Update Trellis root-cause research and frontend specs with the verified
      popup-widget boundary and explicit-tab pattern.

## Validation

```sh
vp run check:core
vp run compile
vp exec eslint entrypoints/popup/App.tsx entrypoints/popup/main.tsx \
  entrypoints/popup/adapters.ts entrypoints/popup/login-core.ts \
  entrypoints/popup/style.css
vp run build:chrome
vp run build:firefox
vp run zip:chrome
vp run zip:firefox
```

Automated validation completed:

- [x] `check:core`, compile, changed-file ESLint, and `git diff --check`.
- [x] Chrome MV3 and Firefox MV2 production builds.
- [x] Chrome, Firefox, and source ZIP creation plus `unzip -t`.
- [x] Version, action key, exact permissions/hosts, popup path, commands, and
      icons.
- [x] Firefox `data_collection_permissions.required` exact three categories.
- [x] No Firefox-specific settings in Chrome and no new `tabs` /
      `clipboardWrite` permissions.
- [x] Production CSS contains the Lucide copy, trash, and user selectors.

Production-bundle UI smoke with mocked browser effects:

- [x] At 360 px, `body`, `main`, and account rows have no horizontal overflow.
- [x] One stored portrait and one Lucide avatar fallback render.
- [x] Nickname and UID icon buttons copy exact values without switching.
- [x] Trash icon deletes without switching; clicking account text switches and
      reloads through the row-wide native button.
- [x] DOM exposes distinct accessible names for switch, both copies, and delete.

Manual Zen/Firefox smoke, user-confirmed before the final row-only refinement:

1. [x] Open toolbar popup on a Zhuanzhuan tab.
2. [x] Verify no add form; filter, copy nickname, copy UID, switch, and delete.
3. [x] Open add tab.
4. [x] Type nickname with Sogou: inline preedit appears; Space commits.
5. [x] Add by nickname, one UID, and batch UID; fully successful adds close
       the add tab.
6. [x] Verify a partial batch failure keeps the add tab open with counts.
7. [x] Close or navigate the original target tab; submission fails without
       storage mutation.

## Rollback points

- Adapter/core explicit-target changes are one boundary; revert together.
- `main.tsx`, `App.tsx`, and `style.css` surface changes are one UI boundary;
  revert together.
- Never roll back `wxt.config.ts` Firefox data-collection declaration.
