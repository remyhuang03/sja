import { readProjectScene, type StageLayer } from "@/lib/project-stage";

type CostumeImage = {
  file: Blob;
  width: number;
  height: number;
  originX?: number;
  originY?: number;
};

function validSize(width: number, height: number) {
  return (
    width > 0 &&
    height > 0 &&
    width <= 4096 &&
    height <= 4096 &&
    width * height <= 5_000_000
  );
}

function vectorImage(bytes: Uint8Array<ArrayBuffer>): CostumeImage | null {
  const markup = new TextDecoder().decode(bytes);
  if (/<!DOCTYPE/i.test(markup)) return null;
  const xml = new DOMParser().parseFromString(markup, "image/svg+xml");
  const root = xml.documentElement;
  if (!(root instanceof SVGSVGElement)) return null;

  const viewBox = root
    .getAttribute("viewBox")
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  const hasViewBox = viewBox?.length === 4 && viewBox.every(Number.isFinite);
  const size = (key: string) =>
    Number(root.getAttribute(key)?.trim().replace(/px$/i, ""));
  const [originX, originY, width, height] = hasViewBox
    ? viewBox
    : [0, 0, size("width"), size("height")];
  if (!validSize(width, height)) return null;
  root.setAttribute("width", String(width));
  root.setAttribute("height", String(height));
  root.style.setProperty("width", `${width}px`, "important");
  root.style.setProperty("height", `${height}px`, "important");
  return {
    file: new Blob([new XMLSerializer().serializeToString(root)], {
      type: "image/svg+xml",
    }),
    width,
    height,
    originX,
    originY,
  };
}

function jpegSize(view: DataView): [number, number] | null {
  if (view.byteLength < 4 || view.getUint16(0) !== 0xffd8) return null;
  let i = 2;
  while (i + 3 < view.byteLength && view.getUint8(i) === 0xff) {
    while (i < view.byteLength && view.getUint8(i) === 0xff) i++;
    if (i + 3 > view.byteLength) break;
    const marker = view.getUint8(i++);
    if (marker === 0xda || marker === 0xd9) break;
    const length = view.getUint16(i);
    if (length < 2 || i + length > view.byteLength) break;
    if (
      marker >= 0xc0 &&
      marker <= 0xcf &&
      ![0xc4, 0xc8, 0xcc].includes(marker) &&
      length >= 8
    ) {
      return [view.getUint16(i + 5), view.getUint16(i + 3)];
    }
    i += length;
  }
  return null;
}

function rasterImage(
  name: string,
  bytes: Uint8Array<ArrayBuffer>,
): CostumeImage | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let type: string;
  let width: number;
  let height: number;
  if (
    name.endsWith(".png") &&
    bytes.length >= 24 &&
    view.getUint32(0) === 0x89504e47 &&
    view.getUint32(4) === 0x0d0a1a0a &&
    view.getUint32(12) === 0x49484452
  ) {
    type = "image/png";
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (name.endsWith(".jpg") || name.endsWith(".jpeg")) {
    const size = jpegSize(view);
    if (!size) return null;
    type = "image/jpeg";
    [width, height] = size;
  } else if (
    name.endsWith(".gif") &&
    bytes.length >= 10 &&
    view.getUint32(0) === 0x47494638 &&
    (view.getUint16(4) === 0x3761 || view.getUint16(4) === 0x3961)
  ) {
    type = "image/gif";
    width = view.getUint16(6, true);
    height = view.getUint16(8, true);
  } else if (
    name.endsWith(".bmp") &&
    bytes.length >= 26 &&
    view.getUint16(0) === 0x424d
  ) {
    type = "image/bmp";
    if (view.getUint32(14, true) === 12) {
      width = view.getUint16(18, true);
      height = view.getUint16(20, true);
    } else {
      width = view.getInt32(18, true);
      height = Math.abs(view.getInt32(22, true));
    }
  } else {
    return null;
  }
  return validSize(width, height)
    ? { file: new Blob([bytes], { type }), width, height }
    : null;
}

function rotationCenter(
  value: number | undefined,
  origin: number,
  size: number,
): number {
  return value !== undefined && Number.isFinite(value)
    ? value - origin
    : size / 2;
}

async function drawLayer(
  context: CanvasRenderingContext2D,
  layer: StageLayer,
  costume: CostumeImage,
  width: number,
  height: number,
  signal: AbortSignal,
): Promise<boolean> {
  const image = new Image();
  const url = URL.createObjectURL(costume.file);
  const cancel = () => image.removeAttribute("src");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    signal.throwIfAborted();
    // The browser decodes SVG in image mode, with scripts and external loads disabled.
    image.src = url;
    await image.decode();
    signal.throwIfAborted();
    if (!validSize(image.naturalWidth, image.naturalHeight)) return false;
    const imageWidth =
      costume.originX === undefined ? image.naturalWidth : costume.width;
    const imageHeight =
      costume.originY === undefined ? image.naturalHeight : costume.height;
    // Scratch SVG rotation centers are relative to the original viewBox origin.
    const centerX = rotationCenter(
      layer.centerX,
      costume.originX ?? 0,
      imageWidth,
    );
    const centerY = rotationCenter(
      layer.centerY,
      costume.originY ?? 0,
      imageHeight,
    );
    const scale = layer.scale / layer.resolution;
    context.save();
    try {
      context.translate(width / 2 + layer.x, height / 2 - layer.y);
      context.rotate(layer.angle);
      context.scale(layer.mirror ? -scale : scale, scale);
      context.drawImage(image, -centerX, -centerY, imageWidth, imageHeight);
    } finally {
      context.restore();
    }
    return true;
  } catch {
    return false;
  } finally {
    signal.removeEventListener("abort", cancel);
    cancel();
    URL.revokeObjectURL(url);
  }
}

export async function renderProjectCover(
  file: File,
  signal: AbortSignal,
): Promise<Blob | null> {
  const scene = await readProjectScene(file, signal);
  if (!scene) return null;
  const { width, height } = scene;
  const scale = 720 / Math.max(width, height);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.scale(canvas.width / width, canvas.height / height);
  context.fillStyle = "#fff";
  context.fillRect(0, 0, width, height);
  let drawn = false;
  let pixels = 0;
  const costumes = new Map<string, CostumeImage | null>();
  for (const layer of scene.layers) {
    signal.throwIfAborted();
    if (layer.scale === 0) continue;
    if (!costumes.has(layer.asset.name)) {
      const { name, bytes } = layer.asset;
      const lower = name.toLowerCase();
      costumes.set(
        name,
        lower.endsWith(".svg") ? vectorImage(bytes) : rasterImage(lower, bytes),
      );
    }
    const costume = costumes.get(layer.asset.name);
    if (!costume) continue;
    pixels += costume.width * costume.height;
    if (pixels > 32_000_000) return null;
    if (await drawLayer(context, layer, costume, width, height, signal))
      drawn = true;
  }
  return drawn
    ? new Promise((resolve) => canvas.toBlob(resolve, "image/png"))
    : null;
}
