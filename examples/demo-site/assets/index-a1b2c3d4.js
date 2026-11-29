async function bootShowcase() {
  debugger;
  console.log("Debug internal boot sequence");
  const statusEl = document.getElementById("status");
  const outEl = document.getElementById("config-output");
  try {
    const res = await fetch("/scene-config.json");
    const cfg = await res.json();
    const glbRes = await fetch("/models/hero.glb");
    const glbBytes = new Uint8Array(await glbRes.arrayBuffer());
    const magic = String.fromCharCode(glbBytes[0], glbBytes[1], glbBytes[2], glbBytes[3]);
    statusEl.textContent = `Verified Asset Load (${magic}, ${glbBytes.byteLength} bytes)`;
    outEl.textContent = JSON.stringify(cfg, null, 2);
  } catch (err) {
    statusEl.textContent = `Asset Load Blocked: ${err.message}`;
  }
}

bootShowcase();
//# sourceMappingURL=index-a1b2c3d4.js.map
