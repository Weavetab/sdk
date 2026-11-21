---
title: "Build Pipeline & Tooling"
description: "Compiling TypeScript, generating schemas, and verifying bundle outputs across the SDK."
product: sdk
section: developers-contributors
order: 2
icon: Wrench
slug: dev-build
---

# SDK Build Pipeline & Tooling

The `@weavetab/sdk` build pipeline compiles TypeScript into clean, ESM-compliant JavaScript distributions, validates JSON Schema schemas, and packages CLI binaries.

---

## 1. Prerequisites

- **Node.js**: `>= 20.19.0` (`^20.19.0 || ^22.12.0 || >=23`)
- **npm**: `>= 9.0.0`

---

## 2. Build Scripts

Execute scripts from the `sdk/` directory:

```bash
# Compile TypeScript via tsc
npm run build

# Synchronize JSON Schema Draft-07 to website/public/schema
npm run sync:schema

# Check for schema drift without writing files
node scripts/sync-schema.mjs --check

# Run test suite
npm test
```

---

## 3. Build Artifacts

Running `npm run build` outputs:
- `dist/index.js` & `dist/index.d.ts`: Core runtime library exports (`definePlugin`, `defineTool`, `defineCommand`, `PluginBuilder`, etc.).
- `dist/cli.js`: Standalone developer CLI executable (`weavetab`, `weavetab-sdk`, `weavetab-plugin`).
- `dist/testing.js` & `dist/testing.d.ts`: Testing harness exports (`simulateToolCall`, `createMockContext`, etc.).
- `dist/preflight.js` & `dist/preflight.d.ts`: Preflight & instructions budget auditor (`runPreflight`, `auditInstructions`).
- `schema/plugin.json` & `schema/tool.json`: Official JSON Schema Draft-07 specifications mirrored to `https://weavetab.dev/schema/plugin.json`.
