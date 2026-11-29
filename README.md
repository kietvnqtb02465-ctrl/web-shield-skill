<!-- markdownlint-disable MD033 MD041 -->

<p align="center">
  <img src="assets/banner.svg" width="860" alt="web-shield-skill — Agent Skill and zero-dependency CLI to harden static web builds against scraping, source-map leaks, unauthorized domain mirrors, and 3D/JSON asset theft.">
</p>

<p align="center">
  <a href="tests/shield.test.mjs"><img src="https://img.shields.io/badge/tests-6%2F6%20passing-10B981" alt="Tests Passing"></a>
  <a href="https://github.com/kietvnqtb02465-ctrl/web-shield-skill/releases/latest"><img src="https://img.shields.io/github/v/release/kietvnqtb02465-ctrl/web-shield-skill?color=10B981" alt="Latest Release"></a>
  <a href="https://agentskills.io"><img src="https://img.shields.io/badge/format-Agent%20Skills-blue" alt="Format: Agent Skills"></a>
  <a href="package.json"><img src="https://img.shields.io/badge/dependencies-0-brightgreen" alt="Zero Dependencies"></a>
  <a href="https://nodejs.org"><img src="https://img.shields.io/badge/node-%3E%3D18-339933" alt="Node >= 18"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-informational" alt="License: MIT"></a>
</p>

**Protect your static web builds with one prompt—or one CLI command.** `web-shield-skill` equips AI coding agents (**Google Antigravity**, **OpenAI Codex**, **Claude Code**, **Cursor**, **OpenCode**, **Windsurf**, **GitHub Copilot**, and [70+ others](docs/agents.md)) with an end-to-end 4-step workflow to audit, shield, and verify static frontends (`Vite`, `Next.js`, `Astro`, `HTML/WebGL`) before deployment.

```bash
npx skills add kietvnqtb02465-ctrl/web-shield-skill
```

- **Zero external dependencies.** Built 100% on Node.js standard modules (`node:crypto`, `node:vm`, `node:fs`) and browser-native WebCrypto (`crypto.subtle`). Nothing bloated to audit or install.
- **Framework-aware & hydration-safe.** Automatically detects Next.js (`_next/static/chunks/framework-*`, `webpack-*`), Vite, and Astro runtime chunks so protection never causes React hydration mismatches.
- **Domain-Bound AES-256-GCM Asset Vault.** Encrypts `.glb`, `.gltf`, `.bin`, `.glsl`, and `.json` files into authenticated `.vlt` ciphertext blobs that only decrypt in memory when served on your authorized hostname.
- **Self-verifying.** Before reporting completion, the agent executes your generated `<head>` guard inside a sandboxed `node:vm` context against both legitimate and unauthorized domains.

---

## Contents

- [Quick Start](#quick-start)
- [What You Can Ask Your Agent](#what-you-can-ask-your-agent)
- [How the 4-Layer Pipeline Works](#how-the-4-layer-pipeline-works)
- [Protection Modes](#protection-modes)
- [Standalone CLI Usage](#standalone-cli-usage)
- [Benchmarks](#benchmarks)
- [Honest Threat Model](#honest-threat-model)
- [Agent Compatibility](#agent-compatibility)

---

## Quick Start

### 1. Universal Install via `npx skills` (Recommended)

Installs directly into the skill directory of the coding agent(s) you use:

```bash
# Interactive agent selector
npx skills add kietvnqtb02465-ctrl/web-shield-skill

# Target specific agents in your project
npx skills add kietvnqtb02465-ctrl/web-shield-skill -a antigravity -a codex -a claude-code -a cursor -a opencode -y

# Install globally for your user profile
npx skills add kietvnqtb02465-ctrl/web-shield-skill -a claude-code -g -y
```

### 2. Claude Code Plugin Marketplace

```text
/plugin marketplace add kietvnqtb02465-ctrl/web-shield-skill
/plugin install web-shield-skill@web-shield-skill
```

### 3. Zero-Package Git Installer (No npm Registry Needed)

```bash
git clone https://github.com/kietvnqtb02465-ctrl/web-shield-skill.git
cd web-shield-skill

# Project-scoped install (.agents/skills, .claude/skills, .opencode/skills, ...)
node scripts/install.mjs --project /path/to/your-webapp --agent antigravity --agent claude --agent opencode

# Global user install
node scripts/install.mjs --global --agent codex --agent cursor
```

---

## What You Can Ask Your Agent

Once installed, your agent automatically activates `web-shield` whenever you ask to protect, domain-lock, or audit a frontend build:

> *"Audit my `./dist` folder, purge any leaked source maps, lock it to `app.acme.io` and `*.app.acme.io`, and verify the output."*
>
> *"Protect my Three.js WebGL client preview in `./dist` using strict mode so `.glb` 3D models and `.json` scene configs cannot be downloaded with curl or mirrored on another domain."*
>
> *"Check my Next.js static export in `./out` before we deploy to Cloudflare Pages and generate hardened security headers."*

---

## How the 4-Layer Pipeline Works

```mermaid
flowchart LR
    A["1. Recon<br/>recon.mjs"] --> B["2. Transform & Lock<br/>shield.mjs"]
    B --> L1["Source-Map & Debug Purge<br/>0 .map leaks, hydration-safe"]
    B --> L2["Polymorphic XOR Domain-Lock<br/>Randomized keys + anti-iframe"]
    B --> L3["AES-256-GCM Asset Vault<br/>.glb / .json -> .vlt + WebCrypto"]
    B --> L4["WCAG-Safe Scraper Trap<br/>aria-hidden honeypot + _headers"]
    L1 & L2 & L3 & L4 --> C["3. Self-Audit<br/>verify.mjs (node:vm)"]
```

1. **Build Recon (`recon.mjs`)** — Scans `dist/` or `out/` without touching `src/`, identifying the bundler, `.js.map`/`.css.map` leaks, hydration-critical chunks, and vaultable 3D/JSON assets.
2. **Polymorphic XOR Domain-Lock (`domain-lock.mjs`)** — Encodes allowed hostnames (`example.com`, `*.example.com`) with a fresh 16-byte XOR key and randomized identifiers on every build. Plain-text `grep` for your domain string returns **0 matches**.
3. **Domain-Bound AES-256-GCM Asset Vault (`asset-vault.mjs`)** — Encrypts `.glb`, `.gltf`, `.bin`, `.glsl`, and `.json` files into `.vlt` blobs (`[12B IV][Ciphertext][16B AuthTag]`) and injects a ~1.4 KB `window.fetch` WebCrypto interceptor. Because the decryption key derives from `SHA-256(buildSalt + ":" + window.location.hostname)`, opening a mirrored site on another domain triggers an immediate cryptographic GCM tag failure.
4. **WCAG-Safe Honeypot & Provenance (`anti-scraper.mjs`, `watermark.mjs`)** — Injects `aria-hidden="true" data-nosnippet` crawler traps (100% invisible to screen readers and Google SEO), writes `_headers` (`Cross-Origin-Resource-Policy: same-origin`, `frame-ancestors`), and embeds an `HMAC-SHA256` build provenance signature.

---

## Protection Modes

| Feature | `light` | `balanced` *(Default)* | `strict` |
| --- | :---: | :---: | :---: |
| Purge `.js.map` & `.css.map` files | Yes | Yes | Yes |
| Strip `debugger` & `sourceMappingURL` | Yes | Yes | Yes |
| HMAC-SHA256 Build Provenance Watermark | Yes | Yes | Yes |
| Generate `_headers` Security Policy | Yes | Yes | Yes |
| Polymorphic XOR Domain-Lock + Anti-Iframe | — | Yes | Yes |
| WCAG-Safe Crawler Honeypot | — | Yes | Yes |
| Strip `console.log` / `debug` / `info` | — | — | Yes |
| AES-256-GCM Asset Vault (`.glb`, `.json` -> `.vlt`) | — | — | Yes |
| Optional `javascript-obfuscator` AST Hook | — | `--obfuscate-ast` | Auto-detected |
| Optional Headless Webdriver Trap | — | — | `--anti-bot` |

---

## Standalone CLI Usage

Every script runs standalone in CI/CD pipelines (GitHub Actions, Vercel, Cloudflare Pages, Netlify) with zero configuration:

```bash
# Step 1: Inspect compiled build artifacts
node skills/web-shield/scripts/recon.mjs --input ./dist

# Step 2a: Balanced production shield
node skills/web-shield/scripts/shield.mjs \
  --input ./dist \
  --output ./dist-shielded \
  --domains "example.com,*.example.com" \
  --mode balanced

# Step 2b: Strict 3D / WebGL / Client Preview shield (with localhost testing enabled)
node skills/web-shield/scripts/shield.mjs \
  --input ./dist \
  --output ./dist-shielded \
  --domains "preview.studio.io" \
  --mode strict \
  --allow-local

# Step 3: Verify output integrity & sandboxed VM domain enforcement
node skills/web-shield/scripts/verify.mjs \
  --dir ./dist-shielded \
  --domain example.com
```

---

## Benchmarks

Measured on Node.js `v24.20.0` against [`examples/demo-site`](examples/demo-site) (Vite bundle + CSS + leaked `.map` files + JSON config + binary `glTF` 3D model):

| Stage | Execution Time | Output Verification |
| --- | --- | --- |
| `recon.mjs` | **`3.6 ms`** | Detected Vite bundle, `2` `.map` leaks (`267 B`), `2` vaultable assets |
| `shield.mjs --mode balanced` | **`39.2 ms`** | `100%` `.map` files purged, `0` plain-text domain leaks |
| `shield.mjs --mode strict` | **`41.6 ms`** | `2` assets encrypted with AES-256-GCM (`.vlt`), `debugger`/`console` stripped |
| Browser WebCrypto `fetch` Decrypt | **`34.1 ms`** | `100%` byte-identical `glTF` & JSON recovery on authorized host; `HTTP 404` on raw JSON path |

---

## Honest Threat Model

Static websites execute inside the visitor's browser—meaning rendered DOM and client-side code must eventually reach the device. `web-shield-skill` focuses on strong, verifiable engineering rather than snake-oil claims:

| Threat Vector | Stopped? | How It Works |
| --- | --- | --- |
| **`wget -m`, `curl`, `HTTrack`, naive scrapers** | **Blocked (95–100%)** | Static mirror fails hostname verification; `.vlt` assets are encrypted binary ciphertext; honeypot traps crawlers. |
| **Extracting original TypeScript / JSX from DevTools** | **Blocked (100%)** | All `.map` files and `sourceMappingURL` directives are recursively purged. |
| **Re-uploading `dist/` to another domain (`copycat.xyz`)** | **Blocked** | Polymorphic XOR guard wipes the DOM or redirects; AES-256-GCM key derivation produces invalid keys on unauthorized hostnames. |
| **Direct URL hotlinking / stealing `.glb` & `.json` files** | **Blocked (`strict`)** | Raw asset paths return `404`; `.vlt` blobs require matching hostname-derived WebCrypto keys. |
| **Human manually rewriting HTML/CSS from screenshots** | **Client-Side Limit** | Any visible UI can be visually recreated (~75–85% surface layout) from screenshots. Always keep secret business logic and proprietary algorithms on a backend server. |

---

## Agent Compatibility

Native support out of the box for:

| Agent | Install Flag / Method | Target Skill Path |
| --- | --- | --- |
| **Google Antigravity** | `plugin.json` / `--agent antigravity` | `.agents/skills` · `~/.gemini/antigravity/skills` |
| **OpenAI Codex** | `--agent codex` | `.agents/skills` · `~/.agents/skills` |
| **Claude Code** | `.claude-plugin` / `--agent claude` | `.claude/skills` · `~/.claude/skills` |
| **Cursor** | `--agent cursor` | `.agents/skills` · `~/.cursor/skills` |
| **OpenCode** | `--agent opencode` | `.opencode/skills` · `~/.config/opencode/skills` |
| **Windsurf** | `--agent windsurf` | `.windsurf/skills` · `~/.codeium/windsurf/skills` |
| **GitHub Copilot** | `--agent copilot` | `.github/skills` · `~/.copilot/skills` |

Full 14+ agent directory matrix in [docs/agents.md](docs/agents.md).

---

## Contributing & Testing

```bash
npm run check
# 1. Validates SKILL.md YAML frontmatter, relative links, JSON manifests & <250-line modularity
# 2. Runs 6 end-to-end Node.js unit, AES-GCM cryptographic, and multi-agent installer tests
```

## License

[MIT](LICENSE)
