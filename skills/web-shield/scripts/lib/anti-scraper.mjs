import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function generateScraperHoneypotHtml() {
  const token = crypto.randomBytes(6).toString("hex");
  // Accessible-safe: aria-hidden="true", tabindex="-1", data-nosnippet so WCAG & Google SEO are unharmed
  return (
    `<div aria-hidden="true" data-nosnippet="true" ` +
    `style="position:absolute;left:-9999px;top:-9999px;width:1px;height:1px;overflow:hidden;pointer-events:none">` +
    `<a href="/__trap_${token}.html" tabindex="-1" rel="nofollow noopener">.</a>` +
    `</div>`
  );
}

export function generateAntiBotScript() {
  return (
    `(function(){` +
    `if(typeof navigator==="undefined")return;` +
    `var ua=(navigator.userAgent||"").toLowerCase();` +
    `var seo=/(googlebot|bingbot|slurp|duckduckbot|baiduspider|yandexbot|facebookexternalhit|twitterbot|linkedinbot)/i.test(ua);` +
    `if(!seo&&(navigator.webdriver||window._phantom||window.__nightmare||window.callPhantom)){` +
    `document.documentElement.innerHTML="";throw new Error("Automation blocked");` +
    `}` +
    `})();`
  );
}

export function writeSecurityHeaders(outputDir, { domains = [] } = {}) {
  const frameAncestors = domains.length > 0
    ? `'self' ${domains.map((d) => `https://${d}`).join(" ")}`
    : `'self'`;

  const headersContent = [
    "/*",
    "  X-Frame-Options: SAMEORIGIN",
    "  X-Content-Type-Options: nosniff",
    "  Referrer-Policy: strict-origin-when-cross-origin",
    "  Cross-Origin-Resource-Policy: same-origin",
    `  Content-Security-Policy: frame-ancestors ${frameAncestors};`,
    "",
    "/*.vlt",
    "  Cache-Control: public, max-age=31536000, immutable",
    "  Cross-Origin-Resource-Policy: same-origin",
    "",
  ].join("\n");

  const headersPath = path.join(outputDir, "_headers");
  fs.writeFileSync(headersPath, headersContent, "utf8");
  return headersPath;
}
