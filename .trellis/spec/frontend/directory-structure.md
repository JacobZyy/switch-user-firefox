# Directory Structure

> Current frontend layout for this WXT browser extension.

## Overview

The project is a small, single-package WXT extension. Browser surfaces live under
`entrypoints/`, following WXT's file-based entrypoint convention. There is no
shared component, hook, utility, asset, or test directory yet.

## Directory Layout

```text
entrypoints/
└── popup/
    ├── App.tsx       # Popup UI root
    ├── index.html    # Popup HTML shell
    ├── main.tsx      # Solid render entrypoint and global CSS import
    └── style.css     # Tailwind and daisyUI setup plus global styles
eslint.config.ts      # Antfu ESLint configuration
tsconfig.json         # WXT TypeScript configuration extension
wxt.config.ts         # WXT modules and Vite plugins
```

## Module Organization

- Keep each browser surface under `entrypoints/<surface>/`.
- Keep surface-only files beside that surface. Existing example:
  `entrypoints/popup/` owns its HTML, render entrypoint, root component, and CSS.
- No convention exists yet for shared modules. Add a shared directory only when
  code is reused by multiple entrypoints or components.

## Naming Conventions

- Component files use PascalCase: `entrypoints/popup/App.tsx`.
- Entry and style files use lowercase conventional names: `main.tsx`,
  `index.html`, and `style.css`.
- Configuration files use tool-standard names: `wxt.config.ts`,
  `eslint.config.ts`, and `tsconfig.json`.

## Reference

`entrypoints/popup/` is the only implemented module and therefore the canonical
layout example. Do not infer feature-folder or shared-library conventions until
the repository contains such code.
