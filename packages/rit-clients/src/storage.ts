// Object storage for original images.
// - S3ObjectStore:    any S3-compatible server. Locally that's Adobe S3Mock (docker-compose),
//                     with S3_ENDPOINT=http://s3:9090. Leave S3_ENDPOINT empty to use real AWS S3.
// - LocalObjectStore: a plain folder, for running services outside Docker without an S3 server.
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  S3Client, PutObjectCommand, GetObjectCommand, CreateBucketCommand, HeadBucketCommand,
} from "@aws-sdk/client-s3";
import { RitServiceError, type ObjectStore } from "./types.js";
import type { StorageConfig } from "./config.js";

/** Keys come from our own code, but never let one escape the storage folder. */
function safeKey(key: string): string {
  const clean = key.replace(/\\/g, "/").replace(/^\/+/, "");
  if (!clean || clean.split("/").some((part) => part === ".." || part === "")) {
    throw new RitServiceError("storage", `invalid key "${key}"`, false);
  }
  return clean;
}

export class S3ObjectStore implements ObjectStore {
  private s3: S3Client;
  private bucketReady?: Promise<void>;

  constructor(private cfg: StorageConfig) {
    this.s3 = new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      forcePathStyle: Boolean(cfg.endpoint), // local S3 servers need path-style URLs
      credentials: cfg.accessKeyId && cfg.secretAccessKey
        ? { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey }
        : cfg.endpoint
          ? { accessKeyId: "local", secretAccessKey: "local" } // local S3 server: any keys work
          : undefined, // real AWS: use the default AWS credential chain
    });
  }

  /** Create the bucket on first use, so a fresh S3Mock container works with no manual setup. */
  private ensureBucket(): Promise<void> {
    this.bucketReady ??= (async () => {
      try {
        await this.s3.send(new HeadBucketCommand({ Bucket: this.cfg.bucket }));
      } catch {
        await this.s3.send(new CreateBucketCommand({ Bucket: this.cfg.bucket }));
      }
    })().catch((err) => {
      this.bucketReady = undefined; // try again next call
      throw err;
    });
    return this.bucketReady;
  }

  async put(key: string, data: Buffer, contentType: string): Promise<void> {
    try {
      await this.ensureBucket();
      await this.s3.send(new PutObjectCommand({
        Bucket: this.cfg.bucket, Key: safeKey(key), Body: data, ContentType: contentType,
      }));
    } catch (err) {
      throw err instanceof RitServiceError ? err : new RitServiceError("storage", `put ${key}: ${String(err)}`);
    }
  }

  async get(key: string): Promise<Buffer> {
    try {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.cfg.bucket, Key: safeKey(key) }));
      if (!res.Body) throw new Error("empty body");
      return Buffer.from(await res.Body.transformToByteArray());
    } catch (err) {
      if (err instanceof RitServiceError) throw err;
      const missing = (err as { name?: string }).name === "NoSuchKey";
      throw new RitServiceError("storage", `get ${key}: ${String(err)}`, !missing);
    }
  }
}

export class LocalObjectStore implements ObjectStore {
  constructor(private dir: string) {}

  async put(key: string, data: Buffer): Promise<void> {
    const file = path.join(this.dir, safeKey(key));
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, data);
  }

  async get(key: string): Promise<Buffer> {
    try {
      return await readFile(path.join(this.dir, safeKey(key)));
    } catch (err) {
      if (err instanceof RitServiceError) throw err;
      throw new RitServiceError("storage", `get ${key}: ${String(err)}`, false);
    }
  }
}
