import crypto from "node:crypto";

export function createWatermarkFingerprint({ owner = "protected", domains = [], saltHex = "" } = {}) {
  const seed = saltHex || crypto.randomBytes(16).toString("hex");
  const payload = `${owner}|${domains.join(",")}|${new Date().toISOString().slice(0, 10)}`;
  const digest = crypto.createHmac("sha256", seed).update(payload).digest("hex").slice(0, 24);
  return {
    id: `ws-${digest}`,
    metaTag: `<meta name="x-build-integrity" content="ws-${digest}">`,
    jsBanner: `Object.defineProperty(window,"__ws_integrity",{value:"ws-${digest}",enumerable:false,configurable:false,writable:false});`,
    cssBanner: `/* @integrity ws-${digest} */\n`,
  };
}
