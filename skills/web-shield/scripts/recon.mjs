#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { isFrameworkRuntimeChunk } from "./lib/js-transform.mjs";

export function runRecon(inputDir) {
  const absDir = path.resolve(inputDir);
  if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
    throw new Error(`Build directory not found: ${absDir}`);
  }

  const stats = {
    directory: absDir,
    framework: "plain-static",
    totalFiles: 0,
    totalBytes: 0,
    htmlFiles: [],
    jsFiles: [],
    cssFiles: [],
    sourceMaps: [],
    vaultableAssets: [],
    hydrationRuntimeChunks: [],
  };

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "_next") stats.framework = "nextjs-static-export";
        else if (entry.name === "_astro") stats.framework = "astro";
        if (!entry.name.startsWith(".")) walk(full);
        continue;
      }
      const rel = path.relative(absDir, full).replace(/\\/g, "/");
      const size = fs.statSync(full).size;
      stats.totalFiles++;
      stats.totalBytes += size;

      const lower = entry.name.toLowerCase();
      const ext = path.extname(lower);
      if (lower.endsWith(".js.map") || lower.endsWith(".mjs.map") || lower.endsWith(".css.map")) {
        stats.sourceMaps.push({ file: rel, bytes: size });
      } else if (ext === ".html" || ext === ".htm") {
        stats.htmlFiles.push(rel);
      } else if (ext === ".js" || ext === ".mjs") {
        stats.jsFiles.push(rel);
        if (stats.framework === "plain-static" && rel.startsWith("assets/") && /-[a-z0-9_]{6,}\.js$/i.test(lower)) {
          stats.framework = "vite";
        }
        if (isFrameworkRuntimeChunk(full)) {
          stats.hydrationRuntimeChunks.push(rel);
        }
      } else if (ext === ".css") {
        stats.cssFiles.push(rel);
      } else if ([".glb", ".gltf", ".bin", ".glsl", ".vert", ".frag", ".json"].includes(ext)) {
        if (!["manifest.json", "package.json", "vercel.json", "asset-manifest.json"].includes(lower)) {
          stats.vaultableAssets.push({ file: rel, bytes: size });
        }
      }
    }
  }

  walk(absDir);
  stats.recommendedMode = stats.vaultableAssets.length > 0 ? "strict" : "balanced";
  return stats;
}

function parseCliArgs(argv) {
  const out = { input: "", json: false };
  for (let i = 2; i < argv.length; i++) {
    if (argv[i] === "--input" || argv[i] === "-i") out.input = argv[++i] || "";
    else if (argv[i] === "--json") out.json = true;
    else if (!argv[i].startsWith("-") && !out.input) out.input = argv[i];
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const watchdog = setTimeout(() => {
    console.error("[recon] Timed out after 60s");
    process.exit(124);
  }, 60000);
  watchdog.unref();

  let code = 0;
  try {
    const args = parseCliArgs(process.argv);
    if (!args.input) {
      console.error("Usage: node recon.mjs --input <build_dir> [--json]");
      code = 1;
    } else {
      const report = runRecon(args.input);
      if (args.json) {
        console.log(JSON.stringify(report, null, 2));
      } else {
        console.log(`Framework        : ${report.framework}`);
        console.log(`Total Files      : ${report.totalFiles} (${report.totalBytes} bytes)`);
        console.log(`HTML / JS / CSS  : ${report.htmlFiles.length} / ${report.jsFiles.length} / ${report.cssFiles.length}`);
        console.log(`SourceMap Leaks  : ${report.sourceMaps.length}`);
        console.log(`Vaultable Assets : ${report.vaultableAssets.length}`);
        console.log(`Hydration Chunks : ${report.hydrationRuntimeChunks.length}`);
        console.log(`Recommended Mode : ${report.recommendedMode}`);
      }
    }
  } catch (err) {
    console.error(`[recon] Error: ${err.message}`);
    code = 1;
  } finally {
    clearTimeout(watchdog);
    process.exit(code);
  }
}
