import { describe, it, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { TEMPLATE_CATALOG, isValidTemplate } from "../dist/cli.js";
import { runPreflight } from "../dist/preflight.js";

const sdkRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const cliPath = path.join(sdkRoot, "dist", "cli.js");
const syncScript = path.join(sdkRoot, "scripts", "sync-schema.mjs");

function runCli(args, cwd) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    cwd,
    encoding: "utf-8",
  });
}

describe("SDK CLI & Preflight", () => {
  const tempDirs = [];

  after(() => {
    for (const d of tempDirs) {
      fs.rmSync(d, { recursive: true, force: true });
    }
  });

  it("exports template catalog without running CLI on import", () => {
    assert.equal(TEMPLATE_CATALOG.length, 5);
    assert.equal(isValidTemplate("standard"), true);
    assert.equal(isValidTemplate("nonexistent"), false);
  });

  it("prints version and template list cleanly", () => {
    const ver = runCli(["version"], sdkRoot);
    assert.equal(ver.status, 0);
    assert.match(ver.stdout, /@weavetab\/sdk v2\.6\.6/);

    const tpls = runCli(["templates"], sdkRoot);
    assert.equal(tpls.status, 0);
    for (const t of TEMPLATE_CATALOG) {
      assert.ok(tpls.stdout.includes(t.id), `missing template ${t.id}`);
    }
  });

  it("scaffolds all 5 templates with valid manifest-only permissions and passes validate --offline", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wt-sdk-cli-"));
    tempDirs.push(tmp);

    for (const tpl of TEMPLATE_CATALOG) {
      const dirName = `plug-${tpl.id}`;
      const initRes = runCli(["init", dirName, `--template=${tpl.id}`], tmp);
      assert.equal(initRes.status, 0, `init failed for ${tpl.id}: ${initRes.stderr}`);

      const plugDir = path.join(tmp, dirName);
      const pkg = JSON.parse(fs.readFileSync(path.join(plugDir, "package.json"), "utf-8"));
      const manifest = JSON.parse(fs.readFileSync(path.join(plugDir, "weavetab.json"), "utf-8"));

      assert.equal(manifest.$schema, "https://weavetab.dev/schema/plugin.json");
      assert.equal(pkg.scripts.publish, undefined, "must not define npm lifecycle 'publish' script");
      assert.equal(pkg.scripts.release, "weavetab-sdk publish");
      assert.equal(pkg.engines.node, ">=20.19.0");

      const valRes = runCli(["validate", "--offline"], plugDir);
      assert.equal(valRes.status, 0, `validate failed for ${tpl.id}: ${valRes.stdout} ${valRes.stderr}`);

      // Create stub compiled entry so preflight checks pass end-to-end
      fs.mkdirSync(path.join(plugDir, "dist"), { recursive: true });
      fs.writeFileSync(path.join(plugDir, "dist", "index.js"), "export default { name: 'stub' };\n");
      const pf = runPreflight(plugDir);
      assert.equal(pf.success, true, `preflight errors for ${tpl.id}: ${pf.errors.join("; ")}`);
    }
  });

  it("preflight rejects missing capability gates, invalid prompt/resource definitions, and entry traversal", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wt-sdk-pf-"));
    tempDirs.push(tmp);

    fs.writeFileSync(
      path.join(tmp, "package.json"),
      JSON.stringify({ name: "bad-plugin", version: "1.0.0", engines: { node: ">=20.19.0" } })
    );
    fs.writeFileSync(path.join(tmp, "README.md"), "# Bad Plugin\n\nMinimal readme text for testing preflight checks.\n");
    fs.writeFileSync(
      path.join(tmp, "weavetab.json"),
      JSON.stringify({
        $schema: "https://weavetab.dev/schema/plugin.json",
        name: "bad-plugin",
        entry: "../escape.js",
        instructions: "Sufficient instructions text for preflight testing purposes.",
        permissions: {},
        tools: [{ name: "t1", description: "a test tool" }],
        prompts: [{ name: "Bad Prompt!" }],
        resources: [{ name: "r1", uri: "file:///etc/passwd" }],
      })
    );

    const pf = runPreflight(tmp);
    assert.equal(pf.success, false);
    assert.ok(pf.errors.some((e) => e.includes("escapes plugin root")));
    assert.ok(pf.errors.some((e) => e.includes("permissions.tools.add")));
    assert.ok(pf.errors.some((e) => e.includes("permissions.prompts.add")));
    assert.ok(pf.errors.some((e) => e.includes("permissions.resources.add")));
    assert.ok(pf.errors.some((e) => e.includes("blocked URI scheme")));
    assert.ok(pf.errors.some((e) => e.includes("Bad Prompt!")));
  });

  it("sync-schema.mjs writes canonical schemas and verifies with --check", () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "wt-sdk-sync-"));
    tempDirs.push(tmp);
    const outDir = path.join(tmp, "schema");

    const writeRes = spawnSync(process.execPath, [syncScript, "--target", outDir], { encoding: "utf-8" });
    assert.equal(writeRes.status, 0, writeRes.stderr);

    const latestPlugin = JSON.parse(fs.readFileSync(path.join(outDir, "plugin.json"), "utf-8"));
    const v1Plugin = JSON.parse(fs.readFileSync(path.join(outDir, "v1", "plugin.json"), "utf-8"));
    assert.equal(latestPlugin.$id, "https://weavetab.dev/schema/plugin.json");
    assert.equal(v1Plugin.$id, "https://weavetab.dev/schema/v1/plugin.json");

    const checkRes = spawnSync(process.execPath, [syncScript, "--check", "--target", outDir], { encoding: "utf-8" });
    assert.equal(checkRes.status, 0, checkRes.stderr);
  });
});
