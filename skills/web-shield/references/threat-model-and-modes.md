# Threat Model & Protection Modes

## Honest Threat Model for Static Websites

Because static websites execute entirely inside the visitor's browser, every rendered byte eventually reaches the client. `web-shield` raises the cost of unauthorized cloning from a 5-second `wget -m` command to hours of manual reverse engineering, while being transparent about client-side boundaries:

| Threat Vector | Stopped by `web-shield`? | Mechanism |
| --- | --- | --- |
| Raw CLI mirroring (`wget`, `curl`, `HTTrack`, naive Python scrapers) | **Yes (95–100%)** | Static HTML/JS will not execute on local `file://` or unauthorized mirrors; raw `.vlt` assets are AES-256-GCM ciphertext; honeypot links trap crawlers. |
| Recovering clean TypeScript / React source from production | **Yes (100%)** | Recursively deletes `.js.map` / `.css.map` files and strips `sourceMappingURL` directives. |
| Rehosting `dist/` folder on another domain (`evil-copy.com`) | **Yes** | Polymorphic XOR-encoded `Domain-Lock` + `Cross-Origin-Resource-Policy` + Domain-Bound AES-256-GCM key derivation (`SHA-256(salt + ":" + location.hostname)`). |
| Direct hotlinking / downloading `.glb` 3D models or `.json` datasets | **Yes (`strict` mode)** | Assets are encrypted at build time with AES-256-GCM into `.vlt` files and decrypted in RAM via WebCrypto `crypto.subtle` only when running on an authorized hostname. |
| Iframe clickjacking / unauthorized embedding | **Yes** | Frame-busting guard + `Content-Security-Policy: frame-ancestors` in generated `_headers`. |
| Determined human taking screenshots and rewriting HTML/CSS from scratch | **No (Client-Side Limit)** | Any pixel visible on a monitor can be visually recreated (~75–85% surface layout). Move proprietary business logic and secret algorithms to a backend API. |

---

## Mode Selection Matrix

| Feature | `light` | `balanced` (Default) | `strict` |
| --- | --- | --- | --- |
| Purge `.js.map` & `.css.map` | Yes | Yes | Yes |
| Strip `debugger` & `sourceMappingURL` | Yes | Yes | Yes |
| HMAC-SHA256 Build Provenance Watermark | Yes | Yes | Yes |
| Generate `_headers` Security Policy | Yes | Yes | Yes |
| Polymorphic XOR Domain-Lock | No | Yes | Yes |
| WCAG-Safe Scraper Honeypot (`aria-hidden`) | No | Yes | Yes |
| Strip `console.log` / `debug` / `info` | No | No | Yes |
| AES-256-GCM Binary/JSON Asset Vault (`.vlt`) | No | No | Yes |
| Optional `javascript-obfuscator` AST Hook | Off | Optional (`--obfuscate-ast`) | Auto-detected |
| Optional Headless Webdriver Guard | Off | Off | Optional (`--anti-bot`) |
