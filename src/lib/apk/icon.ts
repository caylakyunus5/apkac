import sharp from "sharp";
import { parseAxml, type ResourceTable, type ResValue, type XmlNode } from "./binary";
import type { ApkZip } from "./zip";

// One image at a time and no operation cache: the server this runs on has little memory.
sharp.concurrency(1);
sharp.cache(false);

const SIZE = 256;
/** Adaptive icon layers are 108dp wide, of which the launcher shows the middle 72dp. */
const LAYER = Math.round((SIZE * 108) / 72);

type Layer = { type: "image"; data: Buffer } | { type: "color"; css: string };

const num = (value: ResValue | undefined, fallback: number) =>
  value?.kind === "number" ? value.value : fallback;

function argb(value: number) {
  const a = (value >>> 24) / 255;
  return `rgba(${(value >>> 16) & 255},${(value >>> 8) & 255},${value & 255},${a.toFixed(3)})`;
}

class IconRenderer {
  constructor(
    private readonly zip: ApkZip,
    private readonly table: ResourceTable,
  ) {}

  private async xml(path: string) {
    return parseAxml(await this.zip.read(path, 2 * 1024 * 1024));
  }

  async color(value: ResValue | undefined, depth = 0): Promise<string | null> {
    if (!value || depth > 6) return null;
    if (value.kind === "color") return argb(value.value);
    if (value.kind === "string") {
      if (!value.value.endsWith(".xml") || !this.zip.has(value.value)) return null;
      // Colour state lists and gradients: the first colour stands in for the whole.
      const root = await this.xml(value.value);
      const direct = root.attrs.startColor ?? root.attrs.centerColor;
      return this.color(direct ?? root.children.find((c) => c.attrs.color)?.attrs.color, depth + 1);
    }
    if (value.kind === "ref") {
      const entry = this.table.all(value.id)[0];
      return entry ? this.color(entry.value, depth + 1) : null;
    }
    return null;
  }

  async drawable(value: ResValue | undefined, size: number, depth = 0): Promise<Layer | null> {
    if (!value || depth > 6) return null;
    if (value.kind === "color") return { type: "color", css: argb(value.value) };
    if (value.kind === "string") return this.file(value.value, size, depth);
    if (value.kind !== "ref") return null;

    const entries = this.table.all(value.id);
    const files = entries.filter((e) => e.value.kind === "string") as Array<{
      density: number;
      value: { kind: "string"; value: string };
    }>;
    const rasters = files
      .filter((e) => /\.(png|webp|jpe?g)$/i.test(e.value.value) && this.zip.has(e.value.value))
      .sort((a, b) => (b.density % 0xfffe) - (a.density % 0xfffe));
    const vectors = files.filter((e) => e.value.value.endsWith(".xml") && this.zip.has(e.value.value));

    for (const entry of [...rasters.slice(0, 1), ...vectors, ...rasters.slice(1)]) {
      const layer = await this.file(entry.value.value, size, depth).catch(() => null);
      if (layer) return layer;
    }
    const plain = entries.find((e) => e.value.kind === "color");
    return plain ? this.drawable(plain.value, size, depth + 1) : null;
  }

  private async file(path: string, size: number, depth: number): Promise<Layer | null> {
    if (!this.zip.has(path)) return null;
    if (!path.endsWith(".xml")) {
      const data = await sharp(await this.zip.read(path, 8 * 1024 * 1024))
        .resize(size, size, { fit: "contain", background: "#0000" })
        .png()
        .toBuffer();
      return { type: "image", data };
    }
    return this.node(await this.xml(path), size, depth);
  }

  private async node(node: XmlNode, size: number, depth: number): Promise<Layer | null> {
    if (node.tag === "adaptive-icon") return this.adaptive(node, depth);
    if (node.tag === "vector") return this.vector(node, size);
    if (node.tag === "bitmap") return this.drawable(node.attrs.src, size, depth + 1);
    if (node.tag === "color") return this.drawable(node.attrs.color, size, depth + 1);
    if (node.tag === "shape") {
      const fill = node.children.find((c) => c.tag === "solid" || c.tag === "gradient");
      const css = await this.color(fill?.attrs.color ?? fill?.attrs.startColor);
      return css ? { type: "color", css } : null;
    }
    if (node.tag === "inset") return this.inset(node, size, depth);
    if (node.tag === "layer-list") {
      const layers: Layer[] = [];
      for (const item of node.children) {
        const layer = await this.nested(item, size, depth);
        if (layer) layers.push(layer);
      }
      return layers.length ? { type: "image", data: await this.stack(layers, size) } : null;
    }
    return null;
  }

  private nested(node: XmlNode, size: number, depth: number) {
    if (node.attrs.drawable) return this.drawable(node.attrs.drawable, size, depth + 1);
    return node.children[0] ? this.node(node.children[0], size, depth + 1) : Promise.resolve(null);
  }

  private async inset(node: XmlNode, size: number, depth: number): Promise<Layer | null> {
    const layer = await this.nested(node, size, depth);
    if (layer?.type !== "image") return layer;
    // Insets in launcher icons are fractions of the layer; stored as small numbers.
    const raw = num(node.attrs.inset ?? node.attrs.insetLeft, 0);
    const ratio = raw > 0 && raw < 0.45 ? raw : raw >= 1 && raw < 48 ? raw / 108 : 0;
    if (!ratio) return layer;
    const inner = Math.round(size * (1 - ratio * 2));
    const pad = Math.floor((size - inner) / 2);
    const data = await sharp(layer.data)
      .resize(inner, inner)
      .extend({ top: pad, left: pad, bottom: size - inner - pad, right: size - inner - pad, background: "#0000" })
      .png()
      .toBuffer();
    return { type: "image", data };
  }

  private async stack(layers: Layer[], size: number) {
    const composite = await Promise.all(
      layers.map(async (layer) => ({
        input:
          layer.type === "image"
            ? layer.data
            : Buffer.from(
                `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><rect width="100%" height="100%" fill="${layer.css}"/></svg>`,
              ),
      })),
    );
    return sharp({ create: { width: size, height: size, channels: 4, background: "#0000" } })
      .composite(composite)
      .png()
      .toBuffer();
  }

  private async adaptive(node: XmlNode, depth: number): Promise<Layer | null> {
    const layers: Layer[] = [];
    for (const tag of ["background", "foreground"]) {
      const child = node.children.find((c) => c.tag === tag);
      const layer = child && (await this.nested(child, LAYER, depth).catch(() => null));
      if (layer) layers.push(layer);
    }
    if (!layers.some((layer) => layer.type === "image")) return null;
    const margin = Math.floor((LAYER - SIZE) / 2);
    const data = await sharp(await this.stack(layers, LAYER))
      .extract({ left: margin, top: margin, width: SIZE, height: SIZE })
      .png()
      .toBuffer();
    return { type: "image", data };
  }

  private async vector(node: XmlNode, size: number): Promise<Layer | null> {
    const width = num(node.attrs.viewportWidth, 24);
    const height = num(node.attrs.viewportHeight, 24);

    const render = async (parent: XmlNode): Promise<string> => {
      let out = "";
      for (const child of parent.children) {
        const a = child.attrs;
        if (child.tag === "group") {
          const px = num(a.pivotX, 0);
          const py = num(a.pivotY, 0);
          const move = `translate(${num(a.translateX, 0) + px} ${num(a.translateY, 0) + py})`;
          const turn = `rotate(${num(a.rotation, 0)}) scale(${num(a.scaleX, 1)} ${num(a.scaleY, 1)})`;
          out += `<g transform="${move} ${turn} translate(${-px} ${-py})">${await render(child)}</g>`;
        } else if (child.tag === "path") {
          let d = a.pathData?.kind === "string" ? a.pathData.value : "";
          if (a.pathData?.kind === "ref") d = this.table.string(a.pathData) ?? "";
          if (!/^[\d\s,.eE+\-a-zA-Z]+$/.test(d)) continue;
          const aapt = child.children.find((c) => c.tag === "attr")?.children[0];
          const fill =
            (await this.color(a.fillColor)) ??
            (aapt ? await this.color(aapt.attrs.startColor ?? aapt.children[0]?.attrs.color) : null) ??
            "none";
          const stroke = (await this.color(a.strokeColor)) ?? "none";
          const rule = num(a.fillType, 0) === 1 ? "evenodd" : "nonzero";
          out += `<path d="${d}" fill="${fill}" fill-opacity="${num(a.fillAlpha, 1)}" fill-rule="${rule}" stroke="${stroke}" stroke-opacity="${num(a.strokeAlpha, 1)}" stroke-width="${num(a.strokeWidth, 0)}"/>`;
        }
      }
      return out;
    };

    const body = await render(node);
    if (!body) return null;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${width} ${height}">${body}</svg>`;
    return { type: "image", data: await sharp(Buffer.from(svg)).png().toBuffer() };
  }
}

export async function renderIcon(zip: ApkZip, table: ResourceTable, candidates: Array<ResValue | undefined>) {
  const renderer = new IconRenderer(zip, table);
  for (const candidate of candidates) {
    try {
      const layer = await renderer.drawable(candidate, SIZE);
      if (layer?.type === "image") return layer.data;
    } catch {
      // Unusual icon formats fall through to the next candidate.
    }
  }
  return null;
}

/** The strongest colour in an icon, ignoring transparent, near-white and near-black pixels. */
export async function accentFrom(icon: Buffer): Promise<string | null> {
  const { data, info } = await sharp(icon)
    .resize(48, 48)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const buckets = new Map<string, { weight: number; r: number; g: number; b: number }>();
  for (let i = 0; i < data.length; i += info.channels) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 200) continue;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    if (max < 30 || min > 235) continue;
    const weight = 1 + chroma / 32;
    const key = `${r >> 5},${g >> 5},${b >> 5}`;
    const bucket = buckets.get(key) ?? { weight: 0, r: 0, g: 0, b: 0 };
    bucket.weight += weight;
    bucket.r += r * weight;
    bucket.g += g * weight;
    bucket.b += b * weight;
    buckets.set(key, bucket);
  }
  const best = [...buckets.values()].sort((a, b) => b.weight - a.weight)[0];
  if (!best) return null;
  const hex = (v: number) => Math.round(v / best.weight).toString(16).padStart(2, "0");
  return `#${hex(best.r)}${hex(best.g)}${hex(best.b)}`;
}
