import { LocalStorage } from "./local";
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
  // An "s3" driver is added once you've chosen a host.
  throw new Error(`Unsupported STORAGE_DRIVER: ${driver}`);
}

export type { StorageProvider, StoredObjectInfo } from "./types";