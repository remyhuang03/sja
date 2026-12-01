import assert from "node:assert/strict";
import { test } from "node:test";
import { findExtensionHats } from "./sync-extension-catalog.mjs";

test("reads literal gallery metadata without running extension code", () => {
  const code = [
    'throw new Error("The extractor must never execute source");',
    'const namespace = "cat";',
    'const extensionId = `${namespace}.example`;',
    'const watch = { opcode: "watch", blockType: Scratch.BlockType.HAT };',
    'const blocks = [watch, { opcode: "heard", blockType: "event" },',
    '  { opcode: "move", blockType: Scratch.BlockType.COMMAND },',
    '  { opcode: computeOpcode(), blockType: BlockType.EVENT },',
    '  { opcode: "bad:opcode", blockType: "hat" }];',
    'const metadata = { id: extensionId, blocks };',
    'const duplicate = { id: "cat.example", blocks: [watch] };',
    '// const removed = {id: "obsolete", blocks: [{ opcode: "gone", blockType: "hat" }]};',
  ].join("\n");
  assert.deepEqual([...findExtensionHats(code)].sort(), ["cat.example_heard", "cat.example_watch"]);
});
