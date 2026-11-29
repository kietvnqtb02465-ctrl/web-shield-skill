---
name: web-shield
description: >-
  Hardens compiled static websites (Vite, Next.js static export, Astro, plain
  HTML/JS/WebGL) against automated scraping, source-map leaks, unauthorized domain
  rehosting, and raw asset theft (.glb, .gltf, .json, shaders). Use when the user
  asks to protect a static build, add anti-clone or domain-lock protection, remove
  source maps, encrypt 3D/JSON static assets, or shield a frontend before deployment.
---

# Web Shield

Protect compiled static build output (`dist/`, `out/`, `build/`, `_site/`, or static HTML folders) without breaking framework hydration, WCAG accessibility, or legitimate SEO crawlers.

## Core Rules

1. **Never mutate `src/` directly.** Always run the shield against compiled build artifacts (`dist/`, `out/`, etc.) and write to a shielded output directory (or `--in-place` on the build artifact folder only).
2. **Inspect before shielding.** Run `recon.mjs` first to detect the framework, count leaked `.map` files, and check for SSR hydration runtime chunks (`_next/static/chunks/framework-*`, `webpack-*`).
3. **Verify every build.** Never report completion until `verify.mjs` exits with code `0`.

## Workflow

### Step 1: Recon the Build Output

Run [`scripts/recon.mjs`](./scripts/recon.mjs) against the build folder:

```bash
node skills/web-shield/scripts/recon.mjs --input ./dist --json
```

Review `framework`, `sourceMaps`, `vaultableAssets`, `hydrationRuntimeChunks`, and `recommendedMode`.

### Step 2: Select Protection Mode

Read [`references/threat-model-and-modes.md`](./references/threat-model-and-modes.md) and [`references/framework-notes.md`](./references/framework-notes.md) when working with SSR/SSG frameworks or WebGL assets:

| Mode | What It Applies | Best For |
| --- | --- | --- |
| `light` | Purges `.map` files, strips `sourceMappingURL` & `debugger`, injects HMAC build watermark and `_headers` | Open-source docs, blogs |
| `balanced` | Everything in `light` + polymorphic XOR `Domain-Lock`, anti-iframe guard, WCAG-safe scraper honeypot | Production marketing sites, Next.js/Vite/Astro apps |
| `strict` | Everything in `balanced` + **Domain-Bound AES-256-GCM Asset Vault** (`.glb`, `.gltf`, `.json`, shaders -> `.vlt`) + console stripping + optional `--anti-bot` | Client preview demos, commercial templates, 3D WebGL showcases |

### Step 3: Apply the Shield

Run [`scripts/shield.mjs`](./scripts/shield.mjs) specifying the allowed deployment domain(s):

```bash
# Production build locked to example.com and subdomains:
node skills/web-shield/scripts/shield.mjs \
  --input ./dist \
  --output ./dist-shielded \
  --domains "example.com,*.example.com" \
  --mode balanced \
  --json

# Strict WebGL / client preview build (allow localhost for local preview testing):
node skills/web-shield/scripts/shield.mjs \
  --input ./dist \
  --output ./dist-shielded \
  --domains "preview.agency.com" \
  --mode strict \
  --allow-local \
  --json
```

Useful flags:
- `--action blank|redirect|overlay` — Behavior on unauthorized domains (`--redirect-url https://example.com` when using `redirect`).
- `--in-place` — Modifies `--input` build directory directly instead of creating a copy.
- `--obfuscate-ast` — Hooks into `javascript-obfuscator` automatically if installed in the project.
- `--anti-bot` — Blocks `navigator.webdriver` / headless automation while preserving major search engine bots.

### Step 4: Verify Output Integrity

Run [`scripts/verify.mjs`](./scripts/verify.mjs) to assert zero leaked `.map` files, presence of `_headers` and build integrity watermark, and sandboxed VM execution of the domain-lock against both authorized and unauthorized hostnames:

```bash
node skills/web-shield/scripts/verify.mjs --dir ./dist-shielded --domain example.com --json
```

Report the exact count of purged `.map` files, vaulted `.vlt` assets, watermark ID, and verification pass status.
