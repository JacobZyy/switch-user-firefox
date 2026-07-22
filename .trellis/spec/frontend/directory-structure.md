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
    ├── App.tsx                  # Solid UI and popup-local interaction state
    ├── adapters.ts             # wxt/browser, fetch, cookie, and storage effects
    ├── login-core.ts            # Validated models and ordered login use cases
    ├── login-core.check.ts      # Node 24 runnable core regression check
    ├── index.html               # Popup HTML and Firefox manifest metadata
    ├── main.tsx                 # Solid render entrypoint
    └── style.css                # Tailwind, daisyUI theme, and global popup CSS
public/
└── icon-*.png                   # WXT-discovered extension icons
eslint.config.ts                 # Existing Antfu ESLint configuration
tsconfig.json                    # WXT TypeScript configuration extension
wxt.config.ts                    # Manifest, WXT modules, and Vite plugins
```

## Module Organization

- `App.tsx` owns only presentation and native browser UI such as file selection,
  clipboard, and Blob download.
- `login-core.ts` owns domain rules, external-data validation, account/session
  normalization, TTL calculation, and operation ordering.
- `adapters.ts` owns endpoint, cookie, storage-key, and `wxt/browser` constants.
  It returns external payloads as `unknown` for core validation.
- Keep the runnable check beside the core it protects. Do not add a test folder or
  framework until more independent test files demonstrate the need.
- Add a shared directory only after code is consumed by more than one surface.

## Naming Conventions

- Components use PascalCase; surface modules and entry files use lowercase
  kebab-case or tool-standard names.
- Configuration files keep their tool-standard names.
- Generated `.wxt/` and `.output/` files are never implementation sources.
