import type { Readable } from "node:stream";

export interface StoredObjectInfo {
  sizeBytes: number;
}

export interface StorageProvider {
  /** Stores an object. Throws if the key already exists (keys are write-once). */
  put(key: string, body: Readable | Buffer): Promise<StoredObjectInfo>;
  /** Returns a read stream. Throws if the object does not exist. */
  get(key: string): Promise<Readable>;
  /** Returns object info, or null if it does not exist. */
  head(key: string): Promise<StoredObjectInfo | null>;
  /** Deletes an object. Deleting a missing object is not an error. */
  delete(key: string): Promise<void>;
}



