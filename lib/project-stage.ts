import {
  BlobReader,
  ZipReader,
  type FileEntry,
} from "@zip.js/zip.js/index-native.js";

const MiB = 1024 * 1024;
const manifestLimit = 8 * MiB;
const assetLimit = 4 * MiB;
const archiveLimit = 48 * MiB;
const layerLimit = 64;
const assetName = /^[a-z0-9_-]{1,128}\.(svg|png|jpe?g|gif|bmp)$/i;

type Costume = {
  md5ext?: string;
  assetId?: string;
  dataFormat?: string;
  bitmapResolution?: number;
  rotationCenterX?: number;
  rotationCenterY?: number;
};

type Target = {
  isStage?: boolean;
  layerOrder?: number;
  visible?: boolean;
  x?: number;
  y?: number;
  size?: number;
  direction?: number;
  rotationStyle?: string;
  currentCostume?: number;
  costumes?: Costume[];
  comments?: Record<string, { text?: string }>;
};

export type StageLayer = {
  x: number;
  y: number;
  scale: number;
  mirror: boolean;
  angle: number;
  resolution: number;
  centerX?: number;
  centerY?: number;
  asset: { name: string; bytes: Uint8Array<ArrayBuffer> };
};

export type ProjectScene = {
  width: number;
  height: number;
  layers: StageLayer[];
};

export function supportsProjectCover(file: File): boolean {
  return /\.(sb3|cc3|pmp)$/i.test(file.name) && file.size <= archiveLimit;
}

function finite(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

function projectDimensions(stage: Target) {
  const defaults = { width: 480, height: 360 };
  const marker = " // _twconfig_";
  for (const comment of Object.values(stage.comments ?? {})) {
    const text = comment?.text;
    if (typeof text !== "string" || text.length > 8192) continue;
    const config = text.split("\n").find((line) => line.endsWith(marker));
    if (!config) continue;
    try {
      const options = JSON.parse(config.slice(0, -marker.length));
      const width = finite(options?.width, defaults.width);
      const height = finite(options?.height, defaults.height);
      if (width >= 1 && height >= 1 && width <= 4096 && height <= 4096) {
        return { width, height };
      }
    } catch {
      continue;
    }
  }
  return defaults;
}

async function readEntry(
  entry: FileEntry,
  limit: number,
  signal: AbortSignal,
): Promise<Uint8Array<ArrayBuffer> | null> {
  const size = entry.uncompressedSize;
  if (
    !Number.isSafeInteger(size) ||
    size < 1 ||
    size > limit ||
    entry.encrypted
  )
    return null;
  const bytes = new Uint8Array(size);
  let offset = 0;
  await entry.getData(
    new WritableStream<Uint8Array>({
      write(chunk) {
        if (offset + chunk.length > size)
          throw new Error("ZIP entry exceeded its declared size");
        bytes.set(chunk, offset);
        offset += chunk.length;
      },
    }),
    { checkSignature: true, signal, useWebWorkers: false },
  );
  return offset === size ? bytes : null;
}

function selectedCostume(target: Target): Costume | undefined {
  if (!Array.isArray(target.costumes) || !target.costumes.length) return;
  const index = Math.min(
    target.costumes.length - 1,
    Math.max(0, Math.trunc(finite(target.currentCostume, 0))),
  );
  return target.costumes[index] ?? undefined;
}

function costumeFile(costume: Costume): string | undefined {
  if (typeof costume.md5ext === "string" && assetName.test(costume.md5ext))
    return costume.md5ext;
  if (
    typeof costume.assetId === "string" &&
    typeof costume.dataFormat === "string"
  ) {
    const filename = `${costume.assetId}.${costume.dataFormat}`;
    if (assetName.test(filename)) return filename;
  }
}

export async function readProjectScene(
  file: File,
  signal: AbortSignal,
): Promise<ProjectScene | null> {
  if (!supportsProjectCover(file)) return null;
  const archive = new ZipReader(new BlobReader(file));
  try {
    const entries = new Map<string, FileEntry>();
    let count = 0;
    for await (const entry of archive.getEntriesGenerator()) {
      signal.throwIfAborted();
      if (++count > 4096) return null;
      if (
        entry.directory ||
        (entry.filename !== "project.json" && !assetName.test(entry.filename))
      )
        continue;
      if (entries.has(entry.filename)) return null;
      entries.set(entry.filename, entry);
    }

    const manifest = entries.get("project.json");
    if (!manifest) return null;
    const bytes = await readEntry(manifest, manifestLimit, signal);
    if (!bytes) return null;
    const project = JSON.parse(new TextDecoder().decode(bytes)) as {
      targets?: Target[];
    } | null;
    if (!Array.isArray(project?.targets)) return null;
    const stage = project.targets.find((target) => target?.isStage === true);
    if (!stage) return null;

    const visible = project.targets.filter(
      (target) => target && target.isStage !== true && target.visible !== false,
    );
    if (visible.length >= layerLimit) return null;
    visible.sort((a, b) => finite(a.layerOrder, 0) - finite(b.layerOrder, 0));
    const layers: StageLayer[] = [];
    const assets = new Map<string, StageLayer["asset"] | null>();
    let remaining = 16 * MiB;
    for (const target of [stage, ...visible]) {
      signal.throwIfAborted();
      const costume = selectedCostume(target);
      if (!costume) continue;
      const name = costumeFile(costume);
      if (!name) continue;
      if (!assets.has(name)) {
        const entry = entries.get(name);
        const bytes = entry
          ? await readEntry(
              entry,
              Math.min(remaining, assetLimit),
              signal,
            ).catch(() => null)
          : null;
        if (bytes) remaining -= bytes.length;
        assets.set(name, bytes ? { name, bytes } : null);
      }
      const asset = assets.get(name);
      if (!asset) continue;
      const isStage = stage === target;
      const direction = finite(target.direction, 90);
      layers.push({
        x: isStage ? 0 : Math.round(finite(target.x, 0)),
        y: isStage ? 0 : Math.round(finite(target.y, 0)),
        scale: isStage
          ? 1
          : Math.min(20, Math.max(0, finite(target.size, 100) / 100)),
        mirror:
          !isStage && target.rotationStyle === "left-right" && direction < 0,
        angle:
          !isStage &&
          target.rotationStyle !== "left-right" &&
          target.rotationStyle !== "don't rotate"
            ? (((direction - 90) % 360) * Math.PI) / 180
            : 0,
        resolution: asset.name.toLowerCase().endsWith(".svg")
          ? 1
          : Math.max(1, finite(costume.bitmapResolution, 2)),
        centerX:
          typeof costume.rotationCenterX === "number"
            ? costume.rotationCenterX
            : undefined,
        centerY:
          typeof costume.rotationCenterY === "number"
            ? costume.rotationCenterY
            : undefined,
        asset,
      });
    }
    return layers.length ? { ...projectDimensions(stage), layers } : null;
  } catch {
    return null;
  } finally {
    await archive.close();
  }
}
