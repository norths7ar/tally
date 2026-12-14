import { copyFile, rm } from "node:fs/promises";
import { build } from "esbuild";
import { fileURLToPath } from "node:url";

for (const file of [
  "manifest.json",
  "popup.html",
  "popup.css",
  "icon16.png",
  "icon32.png",
  "icon48.png",
  "icon128.png",
]) {
  await copyFile(
    new URL(`../public/${file}`, import.meta.url),
    new URL(`../dist/${file}`, import.meta.url),
  );
}
await build({
  entryPoints: [fileURLToPath(new URL("../src/popup.ts", import.meta.url))],
  outfile: fileURLToPath(new URL("../dist/popup.js", import.meta.url)),
  bundle: true,
  format: "esm",
  target: "chrome120",
});
await build({
  entryPoints: [fileURLToPath(new URL("../src/follow.ts", import.meta.url))],
  outfile: fileURLToPath(new URL("../dist/content-loader.js", import.meta.url)),
  bundle: true,
  format: "iife",
  target: "chrome120",
});
// Removed response interception must not remain in an already-built unpacked extension.
await rm(new URL("../dist/observe.js", import.meta.url), { force: true });
console.log("扩展已构建至 edge-extension/dist");
