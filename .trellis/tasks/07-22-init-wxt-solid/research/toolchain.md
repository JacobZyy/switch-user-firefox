# Toolchain Research

Verified on 2026-07-22 from official documentation, repositories, and npm registry metadata.

- WXT `0.20.27` supports Vite 8. WXT remains the build entrypoint: `wxt`, `wxt build`, and `wxt zip`.
- WXT Solid integration uses `@wxt-dev/module-solid` `1.1.4` plus `solid-js`.
- Vite+ `0.2.5` bundles Vite `8.1.4`. pnpm projects require direct `vite-plus` plus a direct and overridden `vite` alias to `@voidzero-dev/vite-plus-core` at the same version.
- Vite+ built-in `vp dev` and `vp build` always run standard Vite. Run WXT package scripts with `vp run <script>`.
- Tailwind CSS `4.3.3` integrates through `@tailwindcss/vite` in `wxt.config.ts`.
- daisyUI `5.7.0` integrates in CSS with `@plugin "daisyui"`; Tailwind CSS loads with `@import "tailwindcss"`.
- Tailwind CSS v4 needs no `tailwind.config.*`, PostCSS config, Autoprefixer, or separate PostCSS dependency for this setup.

Sources:

- https://wxt.dev/guide/installation
- https://wxt.dev/guide/essentials/frontend-frameworks.html
- https://wxt.dev/guide/essentials/config/vite
- https://viteplus.dev/guide/
- https://viteplus.dev/guide/migrate-rules
- https://tailwindcss.com/docs/installation/using-vite
- https://daisyui.com/docs/install/solid/
