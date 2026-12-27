import type { Readable } from "node:stream";
import { openPromise, type Entry, type ZipFile } from "yauzl";

const MAX_ENTRIES = 80_000;

/** Random-access reader over an APK. Files are streamed out of the archive and never unpacked to disk. */
export class ApkZip {
  private constructor(
    private readonly zip: ZipFile,
    readonly entries: Map<string, Entry>,
  ) {}

  static async open(path: string): Promise<ApkZip> {
    const zip = await openPromise(path, { autoClose: false });
    try {
      if (zip.entryCount > MAX_ENTRIES) throw new Error("too many entries");
      const entries = new Map<string, Entry>();
      for await (const entry of zip.eachEntry()) {
        if (!entry.fileName.endsWith("/")) entries.set(entry.fileName, entry);
      }
      return new ApkZip(zip, entries);
    } catch (error) {
      zip.close();
      throw error;
    }
  }

  has(name: string) {
    return this.entries.has(name);
  }

  names() {
    return [...this.entries.keys()];
  }

  size(name: string) {
    return this.entries.get(name)?.uncompressedSize ?? 0;
  }

  async stream(name: string): Promise<Readable> {
    const entry = this.entries.get(name);
    if (!entry) throw new Error(`missing entry: ${name}`);
    return this.zip.openReadStreamPromise(entry);
  }

  async read(name: string, maxBytes = 64 * 1024 * 1024): Promise<Buffer> {
    const entry = this.entries.get(name);
    if (!entry) throw new Error(`missing entry: ${name}`);
    if (entry.uncompressedSize > maxBytes) throw new Error(`entry too large: ${name}`);
    const stream = await this.zip.openReadStreamPromise(entry);
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const chunk of stream) {
      total += (chunk as Buffer).length;
      if (total > maxBytes) {
        stream.destroy();
        throw new Error(`entry too large: ${name}`);
      }
      chunks.push(chunk as Buffer);
    }
    return Buffer.concat(chunks);
  }

  close() {
    this.zip.close();
  }
}
