#!/usr/bin/env node
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { generateDomainLockScript, normalizeDomains } from "./lib/domain-lock.mjs";
import { hardenJavaScriptSource, purgeSourceMaps, stripSourceMapComments } from "./lib/js-transform.mjs";
import { vaultDirectoryAssets, generateVaultRuntimeLoader } from "./lib/asset-vault.mjs";
import { generateAntiBotScript, generateScraperHoneypotHtml, writeSecurityHeaders } from "./lib/anti-scraper.mjs";
import { createWatermarkFingerprint } from "./lib/watermark.mjs";

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) copyDirRecursive(s, d);
    else fs.copyFileSync(s, d);
  }
}

export function runShield({
  inputDir,
  outputDir,
  inPlace = false,
  domains = [],
  allowLocal = false,
  mode = "balanced",
  action = "blank",
  redirectUrl = "",
  owner = "protected",
  obfuscateAst = false,
  antiBot = false,
} = {}) {
  const srcDir = path.resolve(inputDir);
  if (!fs.existsSync(srcDir)) throw new Error(`Input directory does not exist: ${srcDir}`);

  const targetDir = inPlace ? srcDir : path.resolve(outputDir || `${srcDir}-shielded`);
  if (!inPlace) {
    if (fs.existsSync(targetDir)) fs.rmSync(targetDir, { recursive: true, force: true });
    copyDirRecursive(srcDir, targetDir);
  }

  const saltHex = crypto.randomBytes(16).toString("hex");
  const normalizedDomains = normalizeDomains(domains, allowLocal);
  const canonicalDomain = domains.length > 0 ? String(domains[0]).replace(/^\*\./, "").toLowerCase() : "";

  // 1. Purge source maps
  const mapStats = purgeSourceMaps(targetDir);

  // 2. Watermark fingerprint
  const wm = createWatermarkFingerprint({ owner, domains: normalizedDomains, saltHex });

  // 3. Vault sensitive assets in strict mode
  let vaultStats = { vaultedCount: 0, manifest: {}, saltHex };
  if (mode === "strict" && canonicalDomain) {
    vaultStats = vaultDirectoryAssets(targetDir, { canonicalDomain, saltHex });
  }

  // 4. Build inline head runtime guard (watermark + domain lock + optional anti-bot + vault loader)
  const runtimeParts = [wm.jsBanner];
  if (mode !== "light" && normalizedDomains.length > 0) {
    runtimeParts.push(
      generateDomainLockScript({
        domains,
        allowLocal,
        action,
        redirectUrl,
        antiIframe: true,
      })
    );
  }
  if (mode === "strict" && antiBot) {
    runtimeParts.push(generateAntiBotScript());
  }
  if (vaultStats.vaultedCount > 0) {
    runtimeParts.push(
      generateVaultRuntimeLoader({
        saltHex,
        manifest: vaultStats.manifest,
        allowLocal,
        canonicalDomain,
      })
    );
  }
  const inlineRuntimeJs = runtimeParts.filter(Boolean).join("");

  // 5. Transform JS, CSS, and HTML files
  let jsProcessed = 0;
  let htmlProcessed = 0;
  let cssProcessed = 0;

  function processFiles(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".")) processFiles(full);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === ".js" || ext === ".mjs") {
        const raw = fs.readFileSync(full, "utf8");
        const { code } = hardenJavaScriptSource(raw, {
          stripConsole: mode === "strict",
          obfuscateAst: obfuscateAst || mode === "strict",
          filePath: full,
        });
        fs.writeFileSync(full, code, "utf8");
        jsProcessed++;
      } else if (ext === ".css") {
        const raw = fs.readFileSync(full, "utf8");
        fs.writeFileSync(full, wm.cssBanner + stripSourceMapComments(raw), "utf8");
        cssProcessed++;
      } else if (ext === ".html" || ext === ".htm") {
        let html = fs.readFileSync(full, "utf8");
        const headInject = `${wm.metaTag}<script>${inlineRuntimeJs}</script>`;
        if (/<head[^>]*>/i.test(html)) {
          html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${headInject}`);
        } else {
          html = `${headInject}\n${html}`;
        }
        if (mode !== "light") {
          const trap = generateScraperHoneypotHtml();
          if (/<\/body>/i.test(html)) {
            html = html.replace(/<\/body>/i, `${trap}\n</body>`);
          } else {
            html += `\n${trap}`;
          }
        }
        fs.writeFileSync(full, html, "utf8");
        htmlProcessed++;
      }
    }
  }

  processFiles(targetDir);
  const headersFile = writeSecurityHeaders(targetDir, { domains: domains.filter((d) => !d.startsWith("*.")) });

  const manifestSummary = {
    outputDir: targetDir,
    mode,
    domains: normalizedDomains,
    canonicalDomain,
    watermarkId: wm.id,
    saltHex,
    removedSourceMaps: mapStats.removedCount,
    removedSourceMapBytes: mapStats.removedBytes,
    vaultedAssets: vaultStats.vaultedCount,
    vaultManifest: vaultStats.manifest,
    jsProcessed,
    cssProcessed,
    htmlProcessed,
    headersFile: path.basename(headersFile),
  };

  return manifestSummary;
}

function parseArgs(argv) {
  const opts = {
    inputDir: "",
    outputDir: "",
    inPlace: false,
    domains: [],
    allowLocal: false,
    mode: "balanced",
    action: "blank",
    redirectUrl: "",
    owner: "protected",
    obfuscateAst: false,
    antiBot: false,
    json: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--input" || a === "-i") opts.inputDir = argv[++i] || "";
    else if (a === "--output" || a === "-o") opts.outputDir = argv[++i] || "";
    else if (a === "--in-place") opts.inPlace = true;
    else if (a === "--domains" || a === "-d") opts.domains = (argv[++i] || "").split(",").map((s) => s.trim()).filter(Boolean);
    else if (a === "--allow-local") opts.allowLocal = true;
    else if (a === "--mode" || a === "-m") opts.mode = argv[++i] || "balanced";
    else if (a === "--action") opts.action = argv[++i] || "blank";
    else if (a === "--redirect-url") opts.redirectUrl = argv[++i] || "";
    else if (a === "--owner") opts.owner = argv[++i] || "protected";
    else if (a === "--obfuscate-ast") opts.obfuscateAst = true;
    else if (a === "--anti-bot") opts.antiBot = true;
    else if (a === "--json") opts.json = true;
  }
  return opts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const watchdog = setTimeout(() => {
    console.error("[shield] Timed out after 60s");
    process.exit(124);
  }, 60000);
  watchdog.unref();

  let exitCode = 0;
  try {
    const opts = parseArgs(process.argv);
    if (!opts.inputDir) {
      console.error("Usage: node shield.mjs --input <dir> [--output <dir>] [--domains a.com,b.com] [--mode light|balanced|strict] [--allow-local] [--json]");
      exitCode = 1;
    } else {
      const res = runShield(opts);
      if (opts.json) console.log(JSON.stringify(res, null, 2));
      else {
        console.log(`Shielded output   : ${res.outputDir}`);
        console.log(`Mode              : ${res.mode}`);
        console.log(`Allowed domains   : ${res.domains.join(", ") || "(none)"}`);
        console.log(`Watermark ID      : ${res.watermarkId}`);
        console.log(`Purged .map files : ${res.removedSourceMaps} (${res.removedSourceMapBytes} bytes)`);
        console.log(`Vaulted assets    : ${res.vaultedAssets}`);
        console.log(`Processed files   : ${res.htmlProcessed} HTML, ${res.jsProcessed} JS, ${res.cssProcessed} CSS`);
      }
    }
  } catch (err) {
    console.error(`[shield] Error: ${err.message}`);
    exitCode = 1;
  } finally {
    clearTimeout(watchdog);
    process.exit(exitCode);
  }
}
