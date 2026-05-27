import { createReadStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { env } from "../config/env.js";

export type ObjectStorage = {
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getObjectBuffer(key: string): Promise<Buffer>;
};

class LocalStorage implements ObjectStorage {
  constructor(private root: string) {}

  async putObject(key: string, body: Buffer) {
    const target = path.join(this.root, key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, body);
  }

  async getObjectBuffer(key: string) {
    return readFile(path.join(this.root, key));
  }
}

class MinioStorage implements ObjectStorage {
  private client = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials:
      env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
        ? {
            accessKeyId: env.S3_ACCESS_KEY_ID,
            secretAccessKey: env.S3_SECRET_ACCESS_KEY
          }
        : undefined
  });

  async putObject(key: string, body: Buffer, contentType: string) {
    await this.client.send(
      new PutObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType
      })
    );
  }

  async getObjectBuffer(key: string) {
    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: env.S3_BUCKET,
        Key: key
      })
    );

    if (!response.Body) {
      throw new Error(`Object ${key} had no response body`);
    }

    const chunks: Buffer[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }
}

export const storage: ObjectStorage =
  env.STORAGE_DRIVER === "minio" ? new MinioStorage() : new LocalStorage(env.LOCAL_STORAGE_DIR);

export function localObjectPath(key: string) {
  return path.join(env.LOCAL_STORAGE_DIR, key);
}
