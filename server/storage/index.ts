import { LocalStorage } from "./local";
import { S3Storage } from "./s3";
import type { StorageProvider } from "./types";

let instance: StorageProvider | undefined;
 
export function getStorage(): StorageProvider {
  if (instance) return instance;

  const driver = process.env.STORAGE_DRIVER ?? "local";
  if (driver === "local") {
    const root = process.env.STORAGE_LOCAL_ROOT;
    if (!root) throw new Error("STORAGE_LOCAL_ROOT is not set");
    instance = new LocalStorage(root);
    return instance;
  }
    if (driver === "s3") {
    const bucket = process.env.S3_BUCKET;
    const region = process.env.S3_REGION;
    const accessKeyId = process.env.S3_ACCESS_KEY_ID;
    const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY;
    if (!bucket || !region || !accessKeyId || !secretAccessKey) {
      throw new Error(
        "S3_BUCKET, S3_REGION, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY must be set",
      );
    }
    instance = new S3Storage({
      bucket,
      region,
      accessKeyId,
      secretAccessKey,
      endpoint: process.env.S3_ENDPOINT || undefined,
      forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? "true") === "true",
    });
    return instance;
  }

  throw new Error(`Unsupported STORAGE_DRIVER: ${driver}`);
}

export type { StorageProvider, StoredObjectInfo } from "./types";