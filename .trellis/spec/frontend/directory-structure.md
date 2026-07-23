# Directory Structure

> Current frontend layout for this WXT browser extension.

## Overview

The project is a small, single-package WXT extension. Browser surfaces follow
WXT's file-based `entrypoints/` convention. Surface-specific UI, use cases, and
browser effects stay together until a second surface creates real reuse.

## Directory Layout

```text
entrypoints/
└── popup/
    ├── App.tsx                  # Solid popup/add-tab surfaces and local state
    ├── adapters.ts             # wxt/browser, fetch, cookie, and storage effects
    ├── catppuccin-theme.ts      # Catppuccin Frappé Tailwind theme plugin
    ├── login-core.ts            # Validated models and ordered login use cases
    ├── login-core.check.ts      # Node 24 runnable core regression check
    ├── index.html               # Popup HTML and Firefox manifest metadata
    ├── main.tsx                 # URL surface parsing and Solid render
    └── style.css                # Tailwind, daisyUI, Iconify, Frappé, surface sizing
public/
└── icon-*.png                   # WXT-discovered extension icons
eslint.config.ts                 # Existing Antfu ESLint configuration
tsconfig.json                    # WXT TypeScript configuration extension
wxt.config.ts                    # Manifest, WXT modules, and Vite plugins
```

## Module Organization

- `App.tsx` owns presentation and native browser UI such as file selection,
  clipboard, and Blob download. It renders the compact toolbar popup or the
  normal-tab add form from immutable props.
- `login-core.ts` owns domain rules, external-data validation, account/session
  normalization, TTL calculation, operation ordering, and explicit target-tab
  validation for normal extension pages.
- `adapters.ts` owns endpoint, cookie, storage-key, and `wxt/browser` constants.
  It returns external payloads as `unknown` for core validation and owns
  `tabs.get` / add-tab creation effects.
- Keep the runnable check beside the core it protects. Do not add a test folder or
  framework until more independent test files demonstrate the need.
- Reuse `popup.html` with `?view=add&targetTabId=<id>` while the two surfaces
  share one component and state flow. Add a second entrypoint only when it owns
  genuinely independent behavior.

## Naming Conventions

- Components use PascalCase; surface modules and entry files use lowercase
  kebab-case or tool-standard names.
- Configuration files keep their tool-standard names.
- Generated `.wxt/` and `.output/` files are never implementation sources.
