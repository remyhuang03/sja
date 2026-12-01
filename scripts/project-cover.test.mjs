import assert from "node:assert/strict";
import test from "node:test";
import {
  BlobWriter,
  TextReader,
  ZipWriter,
} from "@zip.js/zip.js/index-native.js";
import { readProjectScene } from "../lib/project-stage.ts";

async function archive(project, assets, name = "saved.sb3") {
  const writer = new ZipWriter(new BlobWriter());
  await writer.add("project.json", new TextReader(JSON.stringify(project)));
  for (const [filename, data] of Object.entries(assets)) {
    await writer.add(filename, new TextReader(data));
  }
  return new File([await writer.close()], name);
}

test("selects the saved backdrop and visible costumes in layer order", async () => {
  const costume = (md5ext) => ({
    md5ext,
    rotationCenterX: 11,
    rotationCenterY: 12,
  });
  const file = await archive(
    {
      targets: [
        {
          isStage: true,
          currentCostume: 1,
          costumes: [costume("unused.svg"), costume("back.svg")],
          comments: {
            settings: {
              text: 'Configuration\n{"width":640,"height":360} // _twconfig_',
            },
          },
        },
        {
          x: 10.6,
          y: -4.6,
          visible: true,
          size: 50,
          direction: -90,
          rotationStyle: "left-right",
          layerOrder: 4,
          costumes: [costume("sprite.png")],
        },
        { visible: false, costumes: [costume("hidden.svg")] },
        { direction: 180, layerOrder: 2, costumes: [costume("sprite.png")] },
      ],
    },
    {
      "back.svg": "<svg />",
      "sprite.png": "fixture",
      "hidden.svg": "x".repeat(5 * 1024 * 1024),
    },
    "compatible.pmp",
  );

  const scene = await readProjectScene(file, new AbortController().signal);
  assert.equal(scene.width, 640);
  assert.equal(scene.height, 360);
  const [backdrop, lower, upper] = scene.layers;
  assert.equal(scene.layers.length, 3);
  assert.equal(backdrop.asset.name, "back.svg");
  assert.equal(lower.angle, Math.PI / 2);
  assert.equal(upper.mirror, true);
  assert.equal(upper.angle, 0);
  assert.equal(upper.resolution, 2);
  assert.deepEqual(
    [upper.x, upper.y, upper.centerX, upper.centerY, upper.scale],
    [11, -5, 11, 12, 0.5],
  );
  assert.equal(lower.asset, upper.asset);
});

test("falls back on unreadable projects and oversized selected assets", async () => {
  const signal = new AbortController().signal;
  const file = await archive(
    {
      targets: [{ isStage: true, costumes: [{ md5ext: "too-large.svg" }] }],
    },
    { "too-large.svg": "x".repeat(4 * 1024 * 1024 + 1) },
  );

  assert.equal(await readProjectScene(file, signal), null);
  assert.equal(
    await readProjectScene(new File(["not a zip"], "bad.sb3"), signal),
    null,
  );
  assert.equal(
    await readProjectScene(new File([file], "raw.json"), signal),
    null,
  );
  assert.equal(await readProjectScene(file, AbortSignal.abort()), null);
});
