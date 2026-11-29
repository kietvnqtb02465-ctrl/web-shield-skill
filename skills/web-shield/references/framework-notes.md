# Framework Compatibility & Hydration Safety

## Next.js (`output: 'export'`)

- Build output defaults to `./out`.
- Next.js client hydration relies on exact chunk structure inside `_next/static/chunks/framework-*.js`, `webpack-*.js`, `polyfills-*.js`, `_buildManifest.js`, and `_ssgManifest.js`.
- `web-shield` automatically detects these files via `isFrameworkRuntimeChunk()` and **skips AST mutations** on them while still purging `.map` files and injecting the runtime guard cleanly into `<head>`.
- When using `strict` mode on Next.js App Router static exports, note that `.rsc` payloads are untouched while standalone `.json` data files outside Next manifests are vaulted. Prefer `balanced` mode for Next.js unless serving custom `.glb`/`.json` assets fetched via `window.fetch`.

## Vite / React / Vue / Svelte

- Build output defaults to `./dist`.
- Both `balanced` and `strict` modes work out of the box.
- Three.js / React Three Fiber (`GLTFLoader`, `useGLTF`) uses `window.fetch` under the hood in modern browsers, so `strict` mode transparently decrypts `.glb` and `.gltf` assets from `.vlt` blobs in memory without modifying scene code.

## Astro

- Build output defaults to `./dist` with islands under `_astro/`.
- Zero-JS Astro pages still receive `<head>` domain-lock, build watermark, `_headers`, and WCAG-safe honeypot protection.

## Local Previewing (`--allow-local`)

When a developer wants to test the shielded build locally with `npx serve dist-shielded` or `python -m http.server`, pass `--allow-local` during `shield.mjs`. Remove `--allow-local` for the final production build if `localhost` execution should also be blocked.
