# Nickname IME Root-Cause Analysis

## Verified symptom

Zen/Firefox toolbar popup activates Sogou's candidate UI, but preedit text is
not attached to the focused DOM editor. The input remains empty and Space does
not commit Chinese. The same extension page works as a normal tab.

Environment used for the manual probe:

- macOS 26.5.2
- Zen 1.21.8b / Gecko 152.0.6
- Sogou Pinyin

## Discriminating probe

One extension page tested four editors:

1. native `<input>`;
2. input with daisyUI-equivalent suspicious styles;
3. input under `transform: translateY(0)`;
4. textarea under the same transform.

The page was loaded both as `browser_action.default_popup` and as a normal
`moz-extension://` tab.

### Popup failure log

All four editors behaved the same:

```text
keydown native-input value="" key="c" isComposing=false
keydown native-input value="" key="e" isComposing=false
keydown native-input value="" key="s" isComposing=false
keydown native-input value="" key="h" isComposing=false
keydown native-input value="" key="i" isComposing=false
keydown native-input value="" key=" " isComposing=false
```

There was no `compositionstart`, `compositionupdate`, `compositionend`,
composition `beforeinput`, or text `input`. The DOM value stayed empty.

### Normal-tab success log

The same transformed input and textarea both received:

```text
keydown transformed-input value="" key="Process" isComposing=false
compositionstart transformed-input value="" data=""
compositionupdate transformed-input value="ce'shi" data="测试"
beforeinput transformed-input value="ce'shi" data="测试" inputType="insertCompositionText" isComposing=true
input transformed-input value="测试" data="测试" inputType="insertCompositionText" isComposing=true
compositionend transformed-input value="测试" data="测试"
input transformed-input value="测试" data="测试" inputType="insertCompositionText" isComposing=false
```

## Root cause

The failure boundary is the Zen/Gecko toolbar-popup widget integration with the
macOS IME. The browser does not establish a DOM composition session in the
action popup. Application code cannot recover events or committed text that the
browser never sends.

This evidence rules out:

- Solid controlled-value overwrite;
- `compositionend` timing;
- input versus textarea;
- daisyUI input styles;
- persistent CSS transform;
- application keydown or form handlers.

The shape matches historical Gecko WebExtension popup/widget defects:

- [Mozilla Bug 1419285](https://bugzilla.mozilla.org/show_bug.cgi?id=1419285)
- [Mozilla Bug 1564639](https://bugzilla.mozilla.org/show_bug.cgi?id=1564639)

Those old bugs are evidence for the boundary, not proof that the current Zen
regression is the same engine revision.

## Failed fixes

1. Guarding a controlled input with `isComposing` assumed composition reached
   the DOM. It did not.
2. Removing signal-backed `value` correctly removed an application hazard but
   could not create a missing native composition session.
3. Removing the popup root transform did not change any editor.

Build success and synthetic `CompositionEvent` dispatch were weak evidence
because neither exercises macOS IME-to-widget integration.

## Selected workaround

Keep switching, filtering, and copy actions in the toolbar popup. Open the same
extension page as a normal tab for all account-add text entry.

The add tab must carry the source target tab ID. Opening the extension page
changes the active tab, so existing active-tab lookup would otherwise resolve
the extension page and reject every add. Each add-tab mutation must:

1. resolve the explicit ID with `tabs.get`;
2. recheck HTTP(S) and exact Zhuanzhuan hostname;
3. fail before network or storage mutation if the source tab is stale.

## Prevention

- Native IME acceptance requires a real OS input method. Synthetic DOM events
  are not a substitute.
- When browser surfaces differ, compare the identical page across action popup,
  normal extension tab, sidebar, or window before changing application state
  logic.
- Do not put required CJK text entry in a toolbar popup on the affected runtime.
- Keep the probe under this task for future Gecko/Zen regression checks.
