#!/usr/bin/env node
/* PHASE-068 (W-331 stage-1b): the plain-DI-param audit — every constructor
 * param WITHOUT an @Inject decorator across src/modules, split into
 *   [A] the param's class imported via `import type` (the metadata emits
 *       undefined — the CardsService class: guaranteed boot break), and
 *   [B] the param's class imported as a value (metadata emits the class —
 *       resolvable IFF the owning module provides/imports it: verified by
 *       the live boot, case by case).
 * Test files excluded (manual constructions never reach Nest DI). */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..", "..", "apps", "api", "src", "modules");
const rows = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(p);
    else if (entry.name.endsWith(".ts") && !/\.spec\.ts$/.test(entry.name) && !p.includes("__tests__"))
      scan(p);
  }
})(ROOT);

function scan(file) {
  const src = fs.readFileSync(file, "utf8");
  const typeImports = new Set();
  const valueImports = new Set();
  for (const m of src.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s+from/g)) {
    const isType = m[1] !== undefined;
    for (let name of m[2].split(",")) {
      name = name.trim();
      if (name.startsWith("type ")) { name = name.slice(5).trim(); }
      name = name.split(/\s+as\s+/)[0].trim();
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) (isType ? typeImports : valueImports).add(name);
    }
  }
  const ctorRe = /constructor\s*\(([\s\S]*?)\)\s*\{/g;
  for (const c of src.matchAll(ctorRe)) {
    for (const rawLine of c[1].split("\n")) {
      const line = rawLine.trim().replace(/,$/, "");
      if (line === "" || line.startsWith("//") || line.startsWith("*") || line.startsWith("/*")) continue;
      if (line.includes("@Inject") || line.includes("@Optional") || line.includes("@ForwardRef")) continue;
      const m = line.match(/^(?:private|public|protected|readonly|private readonly|public readonly|protected readonly)\s+\w+\s*:\s*([A-Za-z_$][\w$]*)/) || line.match(/^\w+\s*:\s*([A-Za-z_$][\w$]*)/);
      if (!m) continue;
      const t = m[1];
      if (t === "string" || t === "number" || t === "boolean") continue;
      rows.push({ file: path.relative(process.cwd(), file), param: t, kind: typeImports.has(t) ? "A(import-type)" : valueImports.has(t) ? "B(value-import)" : "C(not-imported)" });
    }
  }
}

rows.sort((a, b) => a.kind.localeCompare(b.kind) || a.file.localeCompare(b.file));
for (const r of rows) console.log(`${r.kind}  ${r.param.padEnd(28)} ${r.file}`);
console.log(`\nTOTAL plain params: ${rows.length}`);
