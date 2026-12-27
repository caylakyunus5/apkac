/** Parsers for Android's compiled XML (AXML) and resource table (resources.arsc). */

const CHUNK_STRING_POOL = 0x0001;
const CHUNK_TABLE = 0x0002;
const CHUNK_XML = 0x0003;
const CHUNK_XML_START = 0x0102;
const CHUNK_XML_END = 0x0103;
const CHUNK_XML_RESOURCE_MAP = 0x0180;
const CHUNK_PACKAGE = 0x0200;
const CHUNK_TYPE = 0x0201;

const TYPE_REFERENCE = 0x01;
const TYPE_STRING = 0x03;
const TYPE_FLOAT = 0x04;
const TYPE_DIMENSION = 0x05;
const TYPE_DYNAMIC_REFERENCE = 0x07;
const TYPE_BOOLEAN = 0x12;

export type ResValue =
  | { kind: "string"; value: string }
  | { kind: "ref"; id: number }
  | { kind: "number"; value: number }
  | { kind: "bool"; value: boolean }
  | { kind: "color"; value: number };

function readStringPool(buf: Buffer, start: number): string[] {
  const headerSize = buf.readUInt16LE(start + 2);
  const count = buf.readUInt32LE(start + 8);
  const utf8 = (buf.readUInt32LE(start + 16) & 0x100) !== 0;
  const base = start + buf.readUInt32LE(start + 20);
  const strings: string[] = [];
  for (let i = 0; i < count; i++) {
    try {
      let p = base + buf.readUInt32LE(start + headerSize + i * 4);
      if (utf8) {
        p += buf[p] & 0x80 ? 2 : 1;
        let length = buf[p++];
        if (length & 0x80) length = ((length & 0x7f) << 8) | buf[p++];
        strings.push(buf.toString("utf8", p, p + length));
      } else {
        let length = buf.readUInt16LE(p);
        p += 2;
        if (length & 0x8000) {
          length = ((length & 0x7fff) << 16) | buf.readUInt16LE(p);
          p += 2;
        }
        strings.push(buf.toString("utf16le", p, p + length * 2));
      }
    } catch {
      strings.push("");
    }
  }
  return strings;
}

function dimension(data: number) {
  const mantissa = (data & 0xffffff00) >> 8;
  const radix = [1, 1 / 128, 1 / 32768, 1 / 8388608][(data >> 4) & 3];
  return mantissa * radix;
}

function readValue(buf: Buffer, offset: number, strings: string[]): ResValue {
  const type = buf[offset + 3];
  const data = buf.readUInt32LE(offset + 4);
  if (type === TYPE_STRING) return { kind: "string", value: strings[data] ?? "" };
  if (type === TYPE_REFERENCE || type === TYPE_DYNAMIC_REFERENCE) return { kind: "ref", id: data };
  if (type === TYPE_FLOAT) return { kind: "number", value: buf.readFloatLE(offset + 4) };
  if (type === TYPE_DIMENSION) return { kind: "number", value: dimension(data | 0) };
  if (type === TYPE_BOOLEAN) return { kind: "bool", value: data !== 0 };
  if (type >= 0x1c && type <= 0x1f) return { kind: "color", value: data };
  return { kind: "number", value: data | 0 };
}

/** Attribute names can be stripped by obfuscators; the resource id then identifies them. */
const ATTRIBUTE_NAMES: Record<number, string> = {
  0x01010001: "label",
  0x01010002: "icon",
  0x01010003: "name",
  0x01010024: "value",
  0x01010025: "resource",
  0x01010027: "scheme",
  0x01010028: "host",
  0x010101a5: "color",
  0x01010199: "drawable",
  0x0101020c: "minSdkVersion",
  0x0101021b: "versionCode",
  0x0101021c: "versionName",
  0x01010270: "targetSdkVersion",
  0x0101052c: "roundIcon",
};

export type XmlNode = {
  tag: string;
  attrs: Record<string, ResValue>;
  children: XmlNode[];
};

export function parseAxml(buf: Buffer): XmlNode {
  if (buf.length < 8 || buf.readUInt16LE(0) !== CHUNK_XML) throw new Error("not a binary XML file");
  let strings: string[] = [];
  let resourceIds: number[] = [];
  const root: XmlNode = { tag: "", attrs: {}, children: [] };
  const stack = [root];
  let p = buf.readUInt16LE(2);

  while (p + 8 <= buf.length) {
    const type = buf.readUInt16LE(p);
    const headerSize = buf.readUInt16LE(p + 2);
    const size = buf.readUInt32LE(p + 4);
    if (size < 8) break;

    if (type === CHUNK_STRING_POOL) {
      strings = readStringPool(buf, p);
    } else if (type === CHUNK_XML_RESOURCE_MAP) {
      resourceIds = [];
      for (let i = p + headerSize; i + 4 <= p + size; i += 4) resourceIds.push(buf.readUInt32LE(i));
    } else if (type === CHUNK_XML_START) {
      const ext = p + headerSize;
      const node: XmlNode = { tag: strings[buf.readUInt32LE(ext + 4)] ?? "", attrs: {}, children: [] };
      const attrStart = ext + buf.readUInt16LE(ext + 8);
      const attrSize = buf.readUInt16LE(ext + 10);
      const attrCount = buf.readUInt16LE(ext + 12);
      for (let i = 0; i < attrCount; i++) {
        const a = attrStart + i * attrSize;
        const nameIndex = buf.readUInt32LE(a + 4);
        const name = ATTRIBUTE_NAMES[resourceIds[nameIndex]] ?? strings[nameIndex] ?? "";
        node.attrs[name] = readValue(buf, a + 12, strings);
      }
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    } else if (type === CHUNK_XML_END) {
      if (stack.length > 1) stack.pop();
    }
    p += size;
  }
  if (!root.children[0]) throw new Error("empty XML document");
  return root.children[0];
}

export type ResEntry = { density: number; locale: string; sdk: number; value: ResValue };

export class ResourceTable {
  private readonly entries = new Map<number, ResEntry[]>();

  constructor(buf: Buffer) {
    if (buf.length < 12 || buf.readUInt16LE(0) !== CHUNK_TABLE) throw new Error("not a resource table");
    let strings: string[] = [];
    let p = buf.readUInt16LE(2);
    while (p + 8 <= buf.length) {
      const type = buf.readUInt16LE(p);
      const size = buf.readUInt32LE(p + 4);
      if (size < 8) break;
      if (type === CHUNK_STRING_POOL) strings = readStringPool(buf, p);
      if (type === CHUNK_PACKAGE) this.readPackage(buf, p, size, strings);
      p += size;
    }
  }

  private readPackage(buf: Buffer, start: number, size: number, strings: string[]) {
    const packageId = buf.readUInt32LE(start + 8);
    let p = start + buf.readUInt16LE(start + 2);
    while (p + 8 <= start + size) {
      const chunkSize = buf.readUInt32LE(p + 4);
      if (chunkSize < 8) break;
      if (buf.readUInt16LE(p) === CHUNK_TYPE) this.readType(buf, p, packageId, strings);
      p += chunkSize;
    }
  }

  private readType(buf: Buffer, start: number, packageId: number, strings: string[]) {
    const headerSize = buf.readUInt16LE(start + 2);
    const typeId = buf[start + 8];
    const flags = buf[start + 9];
    const count = buf.readUInt32LE(start + 12);
    const entriesStart = start + buf.readUInt32LE(start + 16);
    const config = start + 20;
    const locale = buf[config + 8] ? buf.toString("latin1", config + 8, config + 10) : "";
    const density = buf.readUInt16LE(config + 14);
    const sdk = buf.readUInt16LE(config + 24);

    for (let i = 0; i < count; i++) {
      let index = i;
      let offset: number;
      if (flags & 0x01) {
        const at = start + headerSize + i * 4;
        index = buf.readUInt16LE(at);
        offset = buf.readUInt16LE(at + 2) * 4;
      } else if (flags & 0x02) {
        const raw = buf.readUInt16LE(start + headerSize + i * 2);
        if (raw === 0xffff) continue;
        offset = raw * 4;
      } else {
        offset = buf.readUInt32LE(start + headerSize + i * 4);
        if (offset === 0xffffffff) continue;
      }

      const e = entriesStart + offset;
      if (e + 8 > buf.length) continue;
      const entryFlags = buf.readUInt16LE(e + 2);
      let value: ResValue;
      if (entryFlags & 0x08) {
        // Compact entry: the value type sits in the high byte of the flags.
        const scratch = Buffer.alloc(8);
        scratch[3] = entryFlags >> 8;
        scratch.writeUInt32LE(buf.readUInt32LE(e + 4), 4);
        value = readValue(scratch, 0, strings);
      } else if (entryFlags & 0x01) {
        continue; // styles, arrays and plurals are not needed
      } else {
        const v = e + buf.readUInt16LE(e);
        if (v + 8 > buf.length) continue;
        value = readValue(buf, v, strings);
      }

      const id = ((packageId << 24) | (typeId << 16) | index) >>> 0;
      const list = this.entries.get(id);
      const item = { density, locale, sdk, value };
      if (list) list.push(item);
      else this.entries.set(id, [item]);
    }
  }

  /** Every configuration of a resource, with references followed. */
  all(id: number, depth = 0): ResEntry[] {
    if (depth > 8) return [];
    return (this.entries.get(id) ?? []).flatMap((entry) =>
      entry.value.kind === "ref" ? this.all(entry.value.id, depth + 1) : [entry],
    );
  }

  string(value: ResValue | undefined, locales: string[] = []): string | null {
    if (!value) return null;
    if (value.kind === "string") return value.value;
    if (value.kind === "number") return String(value.value);
    if (value.kind !== "ref") return null;
    const found = this.all(value.id).filter((entry) => entry.value.kind === "string");
    for (const locale of [...locales, "", "en"]) {
      const match = found.find((entry) => entry.locale === locale);
      if (match && match.value.kind === "string") return match.value.value;
    }
    return found[0]?.value.kind === "string" ? found[0].value.value : null;
  }
}

export function findAll(node: XmlNode, tag: string): XmlNode[] {
  const own = node.tag === tag ? [node] : [];
  return [...own, ...node.children.flatMap((child) => findAll(child, tag))];
}
