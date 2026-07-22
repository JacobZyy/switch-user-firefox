# Fix Firefox nickname IME and data consent manifest

## Goal

Allow users to enter and submit Chinese nicknames from the account-add form in
the Firefox popup without IME composition being interrupted or overwritten.
Generate an accurate Firefox data-collection declaration without changing the
Chrome manifest.

## Background

- The rebuilt popup binds the nickname input through both
  `value={nickname()}` and `onInput` (`entrypoints/popup/App.tsx:362-369`).
- Solid compiles that binding into a reactive `HTMLInputElement.value` write
  after signal updates. Programmatic value writes can interfere with Firefox's
  IME composition event ordering.
- The legacy popup used an uncontrolled native input and read its final value at
  submission. Core lookup already trims the final string and passes it through
  `URLSearchParams`; no encoding defect exists in the core or adapter path.
- The Firefox build warns that new extensions require
  `browser_specific_settings.gecko.data_collection_permissions`. The extension
  remotely exchanges account identifiers, nicknames, and authentication/cookie
  data, so declaring `required: ['none']` would be false.

## Requirements

- Preserve the native nickname input value throughout Chinese IME composition.
- Submit the final committed nickname through the existing `addAccounts` input
  contract.
- Preserve direct Latin nickname input, UID input, batch-mode disabling, and
  resident-account behavior.
- Declare only the Firefox data categories required by the existing remote
  login and cookie flow. Keep the declaration out of the Chrome manifest.
- Keep the fix within existing Solid/browser APIs and add no dependency.

## Acceptance Criteria

- [ ] In Firefox, macOS Pinyin can compose and select `测试账号` in the nickname
      field without interruption, rollback, duplication, or premature clearing.
- [ ] Submitting after composition sends `测试账号` as the nickname value.
- [x] Direct Latin nickname entry still uses the unchanged non-composing path.
- [x] UID batch mode still disables nickname input and ignores nickname state.
- [x] TypeScript compile, changed-file ESLint, Chrome build, and Firefox build
      pass.
- [x] Generated Firefox manifest declares the exact required data categories;
      generated Chrome manifest omits Firefox-specific settings.
- [x] Firefox build no longer emits the `data_collection_permissions` warning.
- [x] Firefox native-IME smoke status is reported explicitly because synthetic
      keyboard/composition events do not validate system IME behavior.

## Out of Scope

- Login API, storage, cookie, or nickname lookup behavior changes.
- New component-test or browser-automation infrastructure.
- Firefox extension ID selection.
- Custom consent UX or a new minimum-version policy for Firefox 139 and older.

## Notes

- Lightweight compatibility and manifest-declaration fixes; PRD-only planning
  is sufficient.
- Passed: `vp run check:core`, `vp run compile`, changed-file ESLint, Chrome
  build, Firefox build, generated-manifest assertions, and `git diff --check`.
- Native Firefox IME smoke was not run because Firefox is not installed on the
  current machine. The first two acceptance criteria remain runtime-unverified.
- Firefox build still recommends an extension ID; ID ownership remains out of
  scope.
