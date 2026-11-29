<!-- markdownlint-disable MD033 MD041 -->

<p align="center">
  <img src="assets/web-shield-banner.png" width="880" alt="web-shield-skill: Static build protection for AI coding agents. Strip source maps, lock hostnames, and encrypt 3D and JSON assets before deployment.">
</p>

An [Agent Skill](https://agentskills.io) and standalone Node.js CLI for hardening static web builds (`dist/`, `out/`, `build/`) before deployment. It deletes source maps, injects a polymorphic hostname check, encrypts `.glb` and `.json` assets with AES-256-GCM, and tests the output inside `node:vm`.

Works with Antigravity, Codex, Claude Code, Cursor, OpenCode, Windsurf, GitHub Copilot, and [other coding agents](docs/agents.md). Uses Node.js 18+ built-in modules (`node:crypto`, `node:vm`, `node:fs`) with zero external dependencies.

## Install

```bash
npx skills add kietvnqtb02465-ctrl/web-shield-skill
```

Target specific agents or install globally:

```bash
npx skills add kietvnqtb02465-ctrl/web-shield-skill -a antigravity -a codex -a claude-code -a cursor -a opencode -y
npx skills add kietvnqtb02465-ctrl/web-shield-skill -a claude-code -g -y
```

**Claude Code plugin:**

```text
/plugin marketplace add kietvnqtb02465-ctrl/web-shield-skill
/plugin install web-shield-skill@web-shield-skill
```

**Without `npx`:**

```bash
git clone https://github.com/kietvnqtb02465-ctrl/web-shield-skill.git
cd web-shield-skill
node scripts/install.mjs --project /path/to/app --agent antigravity --agent claude --agent opencode
```

See [docs/agents.md](docs/agents.md) for the full path table and global install flags.

## Usage with an agent

Ask your coding agent after building your frontend:

> "Audit `./dist`, strip source maps, lock the build to `app.acme.io` and `*.app.acme.io`, and verify the output."
>
> "Run web-shield in strict mode on `./dist` for `preview.studio.io` so `.glb` models and `.json` scene files are encrypted."
>
> "Check `./out` from my Next.js static export for leaked `.map` files and add security headers."

The agent reads [`skills/web-shield/SKILL.md`](skills/web-shield/SKILL.md), inspects the build folder without touching `src/`, applies the requested mode, and runs the verification script before reporting back.

## CLI usage

You can run the scripts directly in CI or a local terminal:

```bash
# 1. Inspect a build directory
node skills/web-shield/scripts/recon.mjs --input ./dist

# 2. Apply balanced protection (source-map purge + domain lock + headers)
node skills/web-shield/scripts/shield.mjs \
  --input ./dist \
  --output ./dist-shielded \
  --domains "example.com,*.example.com" \
  --mode balanced

# 3. Apply strict protection (adds AES-256-GCM .vlt asset encryption)
node skills/web-shield/scripts/shield.mjs \
  --input ./dist \
  --output ./dist-shielded \
  --domains "preview.example.com" \
  --mode strict \
  --allow-local

# 4. Verify the output
node skills/web-shield/scripts/verify.mjs \
  --dir ./dist-shielded \
  --domain preview.example.com
```

Example output on `examples/demo-site`:

```text
$ node skills/web-shield/scripts/shield.mjs --input examples/demo-site --output dist-shielded --domains preview.example.com --mode strict
Shielded output   : D:\app\dist-shielded
Mode              : strict
Allowed domains   : preview.example.com
Watermark ID      : ws-7f4c9a12e08b31d45a90c21e
Purged .map files : 2 (267 bytes)
Vaulted assets    : 2
Processed files   : 1 HTML, 1 JS, 1 CSS

$ node skills/web-shield/scripts/verify.mjs --dir dist-shielded --domain preview.example.com
Verification : PASSED
Checked      : 1 HTML, 1 JS, 2 Vaulted (.vlt)
```

## What it changes in a build

1. **Source maps and debug code (`js-transform.mjs`):** Deletes `*.js.map` and `*.css.map` files, removes `sourceMappingURL` directives and `debugger` statements, and skips AST changes on Next.js hydration chunks (`_next/static/chunks/framework-*`, `webpack-*`). If `javascript-obfuscator` is installed in the project, `--obfuscate-ast` (or `strict` mode) uses it automatically.
2. **Hostname check (`domain-lock.mjs`):** Encodes allowed domains (`example.com`, `*.example.com`) with a per-build 16-byte XOR key and randomized variable names, so searching the bundle for plain-text domain strings returns nothing. Blocks unauthorized `iframe` embedding and supports `--action blank`, `redirect`, or `overlay`.
3. **AES-256-GCM asset vault (`asset-vault.mjs`):** In `strict` mode, encrypts `.glb`, `.gltf`, `.bin`, `.glsl`, `.vert`, `.frag`, and non-manifest `.json` files into `.vlt` binary files:

   ```text
   [ 12-byte IV ][ AES-256-GCM Ciphertext ][ 16-byte Auth Tag ]
   ```

   A 1.4 KB `window.fetch` wrapper derives the decryption key via WebCrypto from `SHA-256(buildSalt + ":" + window.location.hostname)` and returns a `Response` in memory. Existing `fetch()` and Three.js `GLTFLoader` calls need no code changes. Downloading a `.vlt` file with `curl` or serving the folder from another domain fails GCM tag authentication.
4. **Crawler trap and headers (`anti-scraper.mjs`, `watermark.mjs`):** Appends an off-screen `aria-hidden="true" data-nosnippet` link trap that screen readers and search snippets ignore, writes `_headers` (`Cross-Origin-Resource-Policy: same-origin`, `Content-Security-Policy: frame-ancestors`), and embeds an `HMAC-SHA256` build tag.

## Modes

| Check / Transform | `light` | `balanced` (default) | `strict` |
| --- | --- | --- | --- |
| Delete `.js.map` and `.css.map` | Yes | Yes | Yes |
| Strip `debugger` and `sourceMappingURL` | Yes | Yes | Yes |
| Build watermark and `_headers` | Yes | Yes | Yes |
| XOR hostname lock and iframe guard | No | Yes | Yes |
| `aria-hidden` crawler trap | No | Yes | Yes |
| Strip `console.log` / `debug` / `info` | No | No | Yes |
| AES-256-GCM `.vlt` asset encryption | No | No | Yes |
| `javascript-obfuscator` hook | No | `--obfuscate-ast` | Automatic if installed |
| Block `navigator.webdriver` | No | No | `--anti-bot` |

## Limits of client-side protection

Static sites run in the visitor's browser, so any rendered UI or decrypted mesh must eventually exist in client memory.

- **What this stops:** `wget -m`, `curl`, HTTrack, automated URL scrapers, recovering original TypeScript/JSX from `.map` files, re-uploading your `dist/` folder to another domain, and hotlinking raw `.glb` or `.json` URLs.
- **What this does not stop:** A person opening DevTools to inspect runtime memory on your real domain, or taking screenshots and rewriting the HTML/CSS by hand. Keep proprietary logic, pricing rules, and secrets on a server.

## Tests

```bash
npm run check
```

Runs [`tests/validate-skill.mjs`](tests/validate-skill.mjs) and [`tests/shield.test.mjs`](tests/shield.test.mjs) (`node:test`).

## License

[MIT](LICENSE)
