import crypto from "node:crypto";

function randomIdent(prefix = "_w") {
  return `${prefix}${crypto.randomBytes(4).toString("hex")}`;
}

function xorEncodeString(str, keyBytes) {
  const buf = Buffer.from(str, "utf8");
  const out = [];
  for (let i = 0; i < buf.length; i++) {
    out.push(buf[i] ^ keyBytes[i % keyBytes.length]);
  }
  return out;
}

export function normalizeDomains(domains = [], allowLocal = false) {
  const clean = domains
    .map((d) => String(d).trim().toLowerCase())
    .filter(Boolean);
  if (allowLocal) {
    for (const localHost of ["localhost", "127.0.0.1", "[::1]"]) {
      if (!clean.includes(localHost)) clean.push(localHost);
    }
  }
  return clean;
}

export function verifyDomainMatch(hostname, allowedDomains) {
  const host = String(hostname || "").trim().toLowerCase();
  if (!host) return false;
  for (const rule of allowedDomains) {
    const r = rule.toLowerCase();
    if (r.startsWith("*.")) {
      const base = r.slice(2);
      if (host === base || host.endsWith(`.${base}`)) return true;
    } else if (host === r) {
      return true;
    }
  }
  return false;
}

export function generateDomainLockScript({
  domains = [],
  allowLocal = false,
  action = "blank",
  redirectUrl = "",
  antiIframe = true,
} = {}) {
  const allowed = normalizeDomains(domains, allowLocal);
  if (allowed.length === 0) return "";

  const key = crypto.randomBytes(16);
  const keyArr = Array.from(key);
  const encodedRules = allowed.map((rule) => xorEncodeString(rule, key));

  const vKey = randomIdent("_k");
  const vRules = randomIdent("_r");
  const vDec = randomIdent("_d");
  const vHost = randomIdent("_h");
  const vOk = randomIdent("_m");
  const vRule = randomIdent("_p");

  let penaltyCode = `document.documentElement.innerHTML="";throw new Error("Unauthorized host");`;
  if (action === "redirect" && redirectUrl) {
    const encTarget = xorEncodeString(redirectUrl, key);
    penaltyCode = `window.location.replace(${vDec}(${JSON.stringify(encTarget)}));throw new Error("Redirecting");`;
  } else if (action === "overlay") {
    penaltyCode =
      `document.addEventListener("DOMContentLoaded",function(){` +
      `document.body.innerHTML='<div style="font-family:system-ui;display:flex;align-items:center;justify-content:center;height:100vh;background:#09090b;color:#fafafa;margin:0"><p>Unauthorized domain mirror detected.</p></div>';` +
      `});throw new Error("Unauthorized host");`;
  }

  const iframeGuard = antiIframe
    ? `if(window.top!==window.self){try{window.top.location=window.self.location;}catch(_e){${penaltyCode}}}`
    : "";

  return (
    `(function(){` +
    `var ${vKey}=${JSON.stringify(keyArr)};` +
    `var ${vRules}=${JSON.stringify(encodedRules)};` +
    `function ${vDec}(a){var s="";for(var i=0;i<a.length;i++){s+=String.fromCharCode(a[i]^${vKey}[i%${vKey}.length]);}return s;}` +
    `${iframeGuard}` +
    `var ${vHost}=(window.location&&window.location.hostname||"").toLowerCase();` +
    `var ${vOk}=false;` +
    `for(var i=0;i<${vRules}.length;i++){` +
    `var ${vRule}=${vDec}(${vRules}[i]);` +
    `if(${vRule}.indexOf("*.")===0){var b=${vRule}.slice(2);if(${vHost}===b||${vHost}.slice(-(b.length+1))==="."+b){${vOk}=true;break;}}` +
    `else if(${vHost}===${vRule}){${vOk}=true;break;}` +
    `}` +
    `if(!${vOk}){${penaltyCode}}` +
    `})();`
  );
}
