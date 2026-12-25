import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { STORAGE_KEY_PATTERN } from "./keys";
import type { StorageProvider, StoredObjectInfo } from "./types";

export type S3Settings = {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
};

function isNotFound(error: unknown): boolean {
  const e = error as { name?: string; $metadata?: { httpStatusCode?: number } } | null;
  return (
    e?.name === "NotFound" || e?.name === "NoSuchKey" || e?.$metadata?.httpStatusCode === 404
  );
}

export class S3Storage implements StorageProvider {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(settings: S3Settings) {
    this.bucket = settings.bucket;
    this.client = new S3Client({
      region: settings.region,
      endpoint: settings.endpoint,
      forcePathStyle: settings.forcePathStyle,
      credentials: {
        accessKeyId: settings.accessKeyId,
        secretAccessKey: settings.secretAccessKey,
      },
      // Newer SDK versions add extra checksums that some S3-compatible services reject.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }

  private checked(key: string): string {
    if (!STORAGE_KEY_PATTERN.test(key)) throw new Error("Invalid storage key");
    return key;
  }

  async put(key: string, body: Readable | Buffer): Promise<StoredObjectInfo> {
    this.checked(key);
    if (await this.head(key)) throw new Error("Storage key already exists");

    // Streams the body in parts, so a large file is never held in memory.
    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: "application/octet-stream",
      },
      queueSize: 2,
      partSize: 8 * 1024 * 1024,
      leavePartsOnError: false,
    });
    await upload.done();

    const info = await this.head(key);
    if (!info) throw new Error("The stored object could not be verified");
    return info;
  }

  async get(key: string): Promise<Readable> {
    this.checked(key);
    try {
      const out = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      if (!out.Body) throw new Error("The stored object has no content");
      return out.Body as Readable;
    } catch (error) {
      if (isNotFound(error)) {
        // The routes already treat ENOENT as "the stored file is missing".
        const missing = new Error("Object not found") as NodeJS.ErrnoException;
        missing.code = "ENOENT";
        throw missing;
      }
      throw error;
    }
  }

  async head(key: string): Promise<StoredObjectInfo | null> {
    this.checked(key);
    try {
      const out = await this.client.send(
        new HeadObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      return { sizeBytes: Number(out.ContentLength ?? 0) };
    } catch (error) {
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  async delete(key: string): Promise<void> {
    this.checked(key);
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}