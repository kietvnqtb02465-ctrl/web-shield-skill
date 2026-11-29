import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";

const HYDRATION_SAFE_PATTERNS = [
  /(^|[\\/])framework-[a-f0-9]+\.js$/i,
  /(^|[\\/])webpack-[a-f0-9]+\.js$/i,
  /(^|[\\/])polyfills-[a-f0-9]+\.js$/i,
  /(^|[\\/])_buildManifest\.js$/i,
  /(^|[\\/])_ssgManifest\.js$/i,
  /\.min\.js$/i,
];

export function isFrameworkRuntimeChunk(filePath) {
  const norm = filePath.replace(/\\/g, "/");
  if (norm.includes("/_next/static/chunks/framework")) return true;
  if (norm.includes("/_next/static/chunks/webpack")) return true;
  return HYDRATION_SAFE_PATTERNS.some((re) => re.test(norm));
}

export function stripSourceMapComments(code) {
  return code
    .replace(/^[ \t]*\/\/[#@]\s*sourceMappingURL=.*$/gm, "")
    .replace(/\/\*[#@]\s*sourceMappingURL=[\s\S]*?\*\//g, "");
}

export function hardenJavaScriptSource(code, { stripConsole = false, obfuscateAst = false, filePath = "" } = {}) {
  let out = stripSourceMapComments(code);

  // Skip aggressive mutations on sensitive SSR hydration runtime chunks
  if (isFrameworkRuntimeChunk(filePath)) {
    return { code: out.trimEnd() + "\n", skippedAst: true };
  }

  // Remove standalone debugger statements
  out = out.replace(/\bdebugger\s*;?/g, "");

  if (stripConsole) {
    out = out.replace(/\bconsole\.(log|debug|info)\s*\([^;]*?\)\s*;?/g, "");
  }

  // Optional AST obfuscation if javascript-obfuscator is installed in environment
  if (obfuscateAst) {
    try {
      const req = createRequire(import.meta.url);
      const JavaScriptObfuscator = req("javascript-obfuscator");
      const result = JavaScriptObfuscator.obfuscate(out, {
        compact: true,
        controlFlowFlattening: false,
        NumbersToExpressions: true,
        simplify: true,
        stringArray: true,
        stringArrayRotate: true,
        stringArrayThreshold: 0.75,
      });
      return { code: result.getObfuscatedCode(), skippedAst: false, usedObfuscator: true };
    } catch {
      // Gracefully fall back to built-in zero-dependency hardening
    }
  }

  return { code: out.trimEnd() + "\n", skippedAst: false, usedObfuscator: false };
}

export function purgeSourceMaps(rootDir) {
  let removedCount = 0;
  let removedBytes = 0;

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && /\.(js|mjs|cjs|css)\.map$/i.test(entry.name)) {
        removedBytes += fs.statSync(full).size;
        fs.unlinkSync(full);
        removedCount++;
      }
    }
  }

  if (fs.existsSync(rootDir)) walk(rootDir);
  return { removedCount, removedBytes };
}
