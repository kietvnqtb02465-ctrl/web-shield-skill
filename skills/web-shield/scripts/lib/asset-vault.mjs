import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const VAULTABLE_EXTENSIONS = new Set([".glb", ".gltf", ".bin", ".glsl", ".vert", ".frag", ".json"]);
const EXCLUDED_JSON_NAMES = new Set([
  "manifest.json",
  "site.webmanifest",
  "asset-manifest.json",
  "routes-manifest.json",
  "build-manifest.json",
  "package.json",
  "vercel.json",
]);

const MIME_MAP = {
  ".json": "application/json",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".bin": "application/octet-stream",
  ".glsl": "text/plain",
  ".vert": "text/plain",
  ".frag": "text/plain",
};

export function deriveDomainKey(saltHex, hostname) {
  const material = `${saltHex}:${String(hostname).trim().toLowerCase()}`;
  return crypto.createHash("sha256").update(material, "utf8").digest();
}

export function encryptBufferForDomain(plainBuffer, saltHex, canonicalDomain) {
  const key = deriveDomainKey(saltHex, canonicalDomain);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainBuffer), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // WebCrypto AES-GCM layout: [12-byte IV][Ciphertext][16-byte AuthTag]
  return Buffer.concat([iv, encrypted, authTag]);
}

export function decryptBufferForDomain(vaultBuffer, saltHex, hostname) {
  if (vaultBuffer.length < 28) {
    throw new Error("Invalid vault payload length");
  }
  const key = deriveDomainKey(saltHex, hostname);
  const iv = vaultBuffer.subarray(0, 12);
  const authTag = vaultBuffer.subarray(vaultBuffer.length - 16);
  const ciphertext = vaultBuffer.subarray(12, vaultBuffer.length - 16);
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

export function vaultDirectoryAssets(rootDir, { canonicalDomain, saltHex }) {
  const manifest = {};
  if (!canonicalDomain) return { vaultedCount: 0, manifest, saltHex };

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!entry.name.startsWith(".")) walk(full);
        continue;
      }
      const ext = path.extname(entry.name).toLowerCase();
      if (!VAULTABLE_EXTENSIONS.has(ext)) continue;
      if (ext === ".json" && EXCLUDED_JSON_NAMES.has(entry.name.toLowerCase())) continue;

      const relPosix = "/" + path.relative(rootDir, full).replace(/\\/g, "/");
      const plain = fs.readFileSync(full);
      const vaulted = encryptBufferForDomain(plain, saltHex, canonicalDomain);
      const vaultPath = `${full}.vlt`;
      fs.writeFileSync(vaultPath, vaulted);
      fs.unlinkSync(full);

      manifest[relPosix] = {
        vaultUrl: `${relPosix}.vlt`,
        mime: MIME_MAP[ext] || "application/octet-stream",
      };
    }
  }

  walk(rootDir);
  return { vaultedCount: Object.keys(manifest).length, manifest, saltHex };
}

export function generateVaultRuntimeLoader({ saltHex, manifest, allowLocal = false, canonicalDomain = "" }) {
  if (!manifest || Object.keys(manifest).keys === 0 || Object.keys(manifest).length === 0) {
    return "";
  }
  const localMap = allowLocal && canonicalDomain
    ? `if(h==="localhost"||h==="127.0.0.1"||h==="[::1]")h=${JSON.stringify(canonicalDomain.toLowerCase())};`
    : "";

  return (
    `(function(){` +
    `var M=${JSON.stringify(manifest)},S=${JSON.stringify(saltHex)},F=window.fetch;` +
    `if(!F||!window.crypto||!window.crypto.subtle)return;` +
    `function norm(u){try{return new URL(u,window.location.href).pathname;}catch(_){return String(u);}}` +
    `async function getKey(){` +
    `var h=(window.location.hostname||"").toLowerCase();${localMap}` +
    `var raw=new TextEncoder().encode(S+":"+h);` +
    `var hash=await crypto.subtle.digest("SHA-256",raw);` +
    `return crypto.subtle.importKey("raw",hash,{name:"AES-GCM"},false,["decrypt"]);` +
    `}` +
    `window.fetch=async function(input,init){` +
    `var url=typeof input==="string"?input:(input&&input.url)||"";` +
    `var p=norm(url);` +
    `if(M[p]){` +
    `var vUrl=new URL(M[p].vaultUrl,window.location.href).href;` +
    `var res=await F.call(window,vUrl,init);` +
    `if(!res.ok)return res;` +
    `var buf=new Uint8Array(await res.arrayBuffer());` +
    `var key=await getKey();` +
    `var dec=await crypto.subtle.decrypt({name:"AES-GCM",iv:buf.slice(0,12)},key,buf.slice(12));` +
    `return new Response(dec,{status:200,headers:{"Content-Type":M[p].mime}});` +
    `}` +
    `return F.call(window,input,init);` +
    `};` +
    `})();`
  );
}
