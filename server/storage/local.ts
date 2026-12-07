import { randomUUID } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { STORAGE_KEY_PATTERN } from "./keys";
import type { StorageProvider, StoredObjectInfo } from "./types";

export class LocalStorage implements StorageProvider {
  private readonly root: string;

  constructor(rootDir: string) {
    if (!path.isAbsolute(rootDir)) {
      throw new Error("STORAGE_LOCAL_ROOT must be an absolute path");
    }
    this.root = path.resolve(rootDir);
  }

  // Validates the key's shape, then confirms the resolved path is still
  // inside the storage root (defense in depth against path traversal).
  private resolve(key: string): string {
    if (!STORAGE_KEY_PATTERN.test(key)) {
      throw new Error("Invalid storage key");
    }
    const full = path.resolve(this.root, key);
    if (!full.startsWith(this.root + path.sep)) {
      throw new Error("Invalid storage key");
    }
    return full;
  }

  async put(key: string, body: Readable | Buffer): Promise<StoredObjectInfo> {
    const target = this.resolve(key);
    if (await this.head(key)) {
      throw new Error("Storage key already exists");
    }
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });

    // Write to a temp file, then rename, so readers never see a half-written file.
    const tmp = `${target}.${randomUUID()}.part`;
    try {
      const source = Buffer.isBuffer(body) ? Readable.from([body]) : body;
      await pipeline(source, createWriteStream(tmp, { mode: 0o600 }));
      await rename(tmp, target);
    } catch (error) {
      await rm(tmp, { force: true });
      throw error;
    }
    return { sizeBytes: (await stat(target)).size };
  }

  async get(key: string): Promise<Readable> {
    const target = this.resolve(key);
    await stat(target); // throws ENOENT if missing, instead of failing later mid-stream
    return createReadStream(target);
  }

  async head(key: string): Promise<StoredObjectInfo | null> {
    try {
      const info = await stat(this.resolve(key));
      return { sizeBytes: info.size };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    await rm(this.resolve(key), { force: true });
  }
}