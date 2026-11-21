#!/usr/bin/env node
// Syncs sdk/schema/*.json -> website/public/schema/ (+ v1 aliases).
// Usage: npm run sync:schema [-- --check] [--target <dir>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const sdkRoot = path.resolve(__dirname, "..");

const cliArgs = process.argv.slice(2);
const checkOnly = cliArgs.includes("--check");
const targetIdx = cliArgs.indexOf("--target");
const webSchema =
  targetIdx >= 0 && cliArgs[targetIdx + 1]
    ? path.resolve(cliArgs[targetIdx + 1])
    : path.resolve(sdkRoot, "..", "website", "public", "schema");

const files = [
  { src: "plugin.json", latestId: "https://weavetab.dev/schema/plugin.json", v1Id: "https://weavetab.dev/schema/v1/plugin.json" },
  { src: "tool.json", latestId: "https://weavetab.dev/schema/tool.json", v1Id: "https://weavetab.dev/schema/v1/tool.json" },
];

if (!checkOnly && !fs.existsSync(path.dirname(webSchema))) {
  console.error(`[sync:schema] target parent directory not found: ${path.dirname(webSchema)}`);
  process.exit(1);
}

let drifted = false;

for (const f of files) {
  const srcPath = path.join(sdkRoot, "schema", f.src);
  const raw = JSON.parse(fs.readFileSync(srcPath, "utf-8"));
  if (raw.$id !== f.latestId) {
    console.error(`[sync:schema] ${f.src} $id is "${raw.$id}", expected "${f.latestId}"`);
    process.exit(1);
  }
  const latestText = JSON.stringify({ ...raw, $id: f.latestId }, null, 2) + "\n";
  const v1Text = JSON.stringify({ ...raw, $id: f.v1Id }, null, 2) + "\n";
  const latestDest = path.join(webSchema, f.src);
  const v1Dest = path.join(webSchema, "v1", f.src);

  if (checkOnly) {
    for (const [dest, expected] of [[latestDest, latestText], [v1Dest, v1Text]]) {
      const actual = fs.existsSync(dest) ? fs.readFileSync(dest, "utf-8").replace(/\r\n/g, "\n") : null;
      if (actual !== expected) {
        console.error(`[sync:schema] drift detected: ${dest}`);
        drifted = true;
      }
    }
    continue;
  }

  fs.mkdirSync(path.dirname(v1Dest), { recursive: true });
  fs.writeFileSync(latestDest, latestText);
  fs.writeFileSync(v1Dest, v1Text);
  console.log(`[sync:schema] ${f.src} -> ${latestDest} + ${v1Dest}`);
}

if (checkOnly && drifted) {
  process.exit(1);
}
console.log(checkOnly ? "[sync:schema] in sync." : "[sync:schema] done.");
