#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { pathToFileURL } from "node:url";

export function runVerify(targetDir, { expectedDomain = "" } = {}) {
  const absDir = path.resolve(targetDir);
  if (!fs.existsSync(absDir)) throw new Error(`Directory not found: ${absDir}`);

  const issues = [];
  let htmlCount = 0;
  let jsCount = 0;
  let vltCount = 0;
  let watermarkFound = false;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".")) walk(full);
        continue;
      }
      const rel = path.relative(absDir, full).replace(/\\/g, "/");
      const lower = entry.name.toLowerCase();

      if (lower.endsWith(".js.map") || lower.endsWith(".mjs.map") || lower.endsWith(".css.map")) {
        issues.push(`SourceMap file still present: ${rel}`);
      } else if (lower.endsWith(".vlt")) {
        vltCount++;
        const buf = fs.readFileSync(full);
        if (buf.length < 28) issues.push(`Corrupt .vlt asset (<28 bytes): ${rel}`);
      } else if (lower.endsWith(".js")) {
        jsCount++;
        const code = fs.readFileSync(full, "utf8");
        if (/sourceMappingURL=/i.test(code)) {
          issues.push(`sourceMappingURL comment leaked in: ${rel}`);
        }
        if (expectedDomain && code.toLowerCase().includes(expectedDomain.toLowerCase())) {
          // Only warn if domain lock leaked plain-text domain
        }
      } else if (lower.endsWith(".html") || lower.endsWith(".htm")) {
        htmlCount++;
        const html = fs.readFileSync(full, "utf8");
        if (html.includes('name="x-build-integrity"')) watermarkFound = true;

        // Test inline shield script in sandboxed VM against unauthorized vs authorized hosts
        const inlineMatch = html.match(/<meta name="x-build-integrity"[^>]*><script>([\s\S]*?)<\/script>/i);
        if (inlineMatch && expectedDomain) {
          const inlineJs = inlineMatch[1];
          // 1. Unauthorized host MUST throw or wipe documentElement
          let blockedEvil = false;
          const evilSandbox = {
            window: { location: { hostname: "unauthorized-mirror.evil", href: "https://unauthorized-mirror.evil/" } },
            navigator: { userAgent: "Mozilla/5.0", webdriver: false },
            document: { documentElement: { innerHTML: "<body>Secret</body>" }, addEventListener: () => {} },
            Object,
            Error,
          };
          evilSandbox.window.top = evilSandbox.window;
          evilSandbox.window.self = evilSandbox.window;
          try {
            vm.runInNewContext(inlineJs, evilSandbox, { timeout: 1000 });
          } catch {
            blockedEvil = true;
          }
          if (!blockedEvil && evilSandbox.document.documentElement.innerHTML !== "") {
            issues.push(`Domain-lock failed to block unauthorized host in ${rel}`);
          }

          // 2. Authorized host MUST pass without throwing
          const goodHost = expectedDomain.replace(/^\*\./, "");
          const goodSandbox = {
            window: { location: { hostname: goodHost, href: `https://${goodHost}/` } },
            navigator: { userAgent: "Mozilla/5.0", webdriver: false },
            document: { documentElement: { innerHTML: "<body>Secret</body>" }, addEventListener: () => {} },
            Object,
            Error,
          };
          goodSandbox.window.top = goodSandbox.window;
          goodSandbox.window.self = goodSandbox.window;
          try {
            vm.runInNewContext(inlineJs, goodSandbox, { timeout: 1000 });
          } catch (err) {
            issues.push(`Domain-lock falsely blocked authorized host (${goodHost}) in ${rel}: ${err.message}`);
          }
        }
      }
    }
  }

  walk(absDir);
  if (htmlCount > 0 && !watermarkFound) {
    issues.push("Missing x-build-integrity watermark meta tag in HTML files");
  }
  if (!fs.existsSync(path.join(absDir, "_headers"))) {
    issues.push("Missing _headers deployment security policy file");
  }

  return {
    passed: issues.length === 0,
    directory: absDir,
    htmlCount,
    jsCount,
    vltCount,
    watermarkFound,
    issues,
  };
}

function parseCli(argv) {
  const out = { dir: "", domain: "", json: false };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--dir" || argv[i] === "-i") out.dir = argv[++i] || "";
    else if (argv[i] === "--domain" || argv[i] === "-d") out.domain = argv[++i] || "";
    else if (argv[i] === "--json") out.json = true;
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const watchdog = setTimeout(() => {
    console.error("[verify] Timed out after 60s");
    process.exit(124);
  }, 60000);
  watchdog.unref();

  let code = 0;
  try {
    const args = parseCli(process.argv);
    if (!args.dir) {
      console.error("Usage: node verify.mjs --dir <shielded_dir> [--domain example.com] [--json]");
      code = 1;
    } else {
      const res = runVerify(args.dir, { expectedDomain: args.domain });
      if (args.json) console.log(JSON.stringify(res, null, 2));
      else {
        console.log(`Verification : ${res.passed ? "PASSED" : "FAILED"}`);
        console.log(`Checked      : ${res.htmlCount} HTML, ${res.jsCount} JS, ${res.vltCount} Vaulted (.vlt)`);
        if (res.issues.length > 0) {
          for (const issue of res.issues) console.error(`  - ${issue}`);
        }
      }
      if (!res.passed) code = 1;
    }
  } catch (err) {
    console.error(`[verify] Error: ${err.message}`);
    code = 1;
  } finally {
    clearTimeout(watchdog);
    process.exit(code);
  }
}
