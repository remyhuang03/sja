import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
// Espree is the parser shipped and version-locked with SJA's ESLint.
const { parse } = createRequire(require.resolve("eslint/package.json"))("espree");
const sources = [
  { repository: "Gandi-IDE/custom-extension", branch: "main", exclude: "example", invalid: "qxsck/data-analysis.js" },
  { repository: "TurboWarp/extensions", branch: "master", exclude: "docs-examples" },
];
const validID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

function property(node, name) {
  return node.properties?.find((item) =>
    item.type === "Property" && !item.computed && (item.key.name ?? item.key.value) === name
  )?.value;
}

function isHat(node) {
  if (node?.type === "Literal") return node.value === "hat" || node.value === "event";
  if (node?.type !== "MemberExpression" || node.computed) return false;
  const owner = node.object.type === "Identifier" ? node.object.name : node.object.property?.name;
  return owner === "BlockType" && (node.property.name === "HAT" || node.property.name === "EVENT");
}

function resolve(node, bindings, depth = 0) {
  if (depth > 8) return undefined;
  if (node?.type === "Identifier") return resolve(bindings.get(node.name), bindings, depth + 1);
  if (node?.type !== "TemplateLiteral") return node;
  const values = node.expressions.map((expression) => resolve(expression, bindings, depth + 1)?.value);
  if (values.some((value) => typeof value !== "string")) return undefined;
  return { value: node.quasis.map((quasi, index) => quasi.value.cooked + (values[index] ?? "")).join("") };
}

export function findExtensionHats(code) {
  const bindings = new Map();
  const definitions = [];
  const pending = [parse(code, { ecmaVersion: "latest", sourceType: "module" })];
  while (pending.length > 0) {
    const node = pending.pop();
    if (node.type === "ObjectExpression" && property(node, "id") && property(node, "blocks")) definitions.push(node);
    if (node.type === "VariableDeclaration") {
      for (const { id, init } of node.declarations) {
        if (id.type !== "Identifier") continue;
        bindings.set(id.name, !bindings.has(id.name) && node.kind === "const" ? init : undefined);
      }
    }
    for (const value of Object.values(node)) {
      if (value?.type) pending.push(value);
      if (Array.isArray(value)) for (const item of value) if (item?.type) pending.push(item);
    }
  }
  const found = new Set();
  for (const definition of definitions) {
    const id = resolve(property(definition, "id"), bindings)?.value;
    const blocks = resolve(property(definition, "blocks"), bindings);
    if (typeof id !== "string" || !validID.test(id) || blocks?.type !== "ArrayExpression") continue;
    for (const element of blocks.elements) {
      const block = resolve(element, bindings);
      if (block?.type !== "ObjectExpression" || !isHat(property(block, "blockType"))) continue;
      const opcode = resolve(property(block, "opcode"), bindings)?.value;
      if (typeof opcode === "string" && validID.test(opcode)) found.add(`${id}_${opcode}`);
    }
  }
  return found;
}

function readGallery(directory, { exclude, invalid }) {
  const found = new Set();
  for (const file of readdirSync(directory, { recursive: true, withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith(".js")) continue;
    const path = join(file.parentPath, file.name);
    const name = relative(directory, path);
    if (name.split("/")[0] === exclude) continue;
    if (statSync(path).size > 2 * 1024 * 1024) throw new Error(`Gallery file exceeds 2 MiB: ${name}`);
    try {
      for (const opcode of findExtensionHats(readFileSync(path, "utf8"))) found.add(opcode);
    } catch (error) {
      // shortcut: This upstream file contains invalid syntax. Retry it on every run so fixes are picked up.
      if (name === invalid && error instanceof SyntaxError) {
        console.log(`Skipping ${name} with upstream syntax error: ${error.message}`);
        continue;
      }
      throw new Error(`Unable to parse gallery file ${name}`, { cause: error });
    }
  }
  return found;
}

function syncCatalog() {
  const work = mkdtempSync(join(tmpdir(), "sja-extension-catalog-"));
  try {
    const hats = new Set();
    for (const source of sources) {
      const { repository, branch } = source;
      const checkout = join(work, repository);
      execFileSync("git", ["clone", "--quiet", "--depth=1", "--branch", branch, `https://github.com/${repository}.git`, checkout], { timeout: 120_000 });
      const revision = execFileSync("git", ["-C", checkout, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
      const galleryHats = readGallery(join(checkout, "extensions"), source);
      if (galleryHats.size === 0) throw new Error(`No hat blocks found in ${repository}`);
      console.log(`${repository}@${revision}: ${galleryHats.size} hat blocks`);
      for (const opcode of galleryHats) hats.add(opcode);
    }
    const output = new URL("../backend/internal/analyzer/data/extension_hats.txt", import.meta.url);
    writeFileSync(output, `${[...hats].sort().join("\n")}\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) syncCatalog();
