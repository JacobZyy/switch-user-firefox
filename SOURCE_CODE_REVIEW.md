# Firefox Source Code Review

## Build environment

- Tested build host: macOS 26.5.2, arm64
- Node.js: 24.18.0
- pnpm: 10.12.4
- No environment variables, credentials, or private packages are required.

The build is platform-independent and can be reproduced on Linux with Node.js
24.x and the pinned pnpm version.

## Build steps

```sh
npm install --global pnpm@10.12.4
pnpm install --frozen-lockfile
pnpm zip:firefox
```

The extension submitted to AMO is generated at:

```text
.output/switch-user-firefox-2.0.1-firefox.zip
```

WXT also regenerates the matching source archive at:

```text
.output/switch-user-firefox-2.0.1-sources.zip
```

Source files under `entrypoints/` are compiled by WXT, Solid, TypeScript, and
the Vite-compatible build dependency declared in `package.json`. Third-party
dependencies are installed from the public package registry using
`pnpm-lock.yaml`; no generated extension code is included in this source
archive.
