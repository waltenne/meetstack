import { Readable } from "node:stream";
import {
  S3Client,
  HeadBucketCommand,
  HeadObjectCommand,
  CreateBucketCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  type BucketLocationConstraint,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface S3StorageOptions {
  bucket: string;
  region: string;
  endpoint?: string;
  credentials?: S3ClientConfig["credentials"];
  forcePathStyle?: boolean;
  publicUrl?: string;
  publicEndpoint?: string;
  client?: S3Client;
}

export class StorageUnavailableError extends Error {
  constructor() {
    super("Object storage operation failed");
  }
}

export class S3StorageAdapter {
  private readonly client: S3Client;
  private readonly signingClient: S3Client;
  private readonly publicUrl?: string;

  constructor(private readonly options: S3StorageOptions) {
    if (
      !/^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/.test(options.bucket) ||
      !options.region
    )
      throw new Error("Invalid S3 bucket or region");
    for (const value of [
      options.endpoint,
      options.publicUrl,
      options.publicEndpoint,
    ]) {
      if (!value) continue;
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        throw new Error("Invalid S3 URL");
      }
      if (
        !["http:", "https:"].includes(url.protocol) ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        throw new Error(
          "S3 URLs must not contain credentials or query parameters",
        );
    }
    let normalizedPublicUrl = options.publicUrl;
    while (normalizedPublicUrl && normalizedPublicUrl.endsWith("/")) {
      normalizedPublicUrl = normalizedPublicUrl.slice(0, -1);
    }
    this.publicUrl = normalizedPublicUrl;
    this.client =
      options.client ??
      new S3Client({
        region: options.region,
        endpoint: options.endpoint,
        credentials: options.credentials,
        forcePathStyle: options.forcePathStyle ?? false,
        maxAttempts: 3,
        requestHandler: { connectionTimeout: 3000, requestTimeout: 30000 },
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      });
    this.signingClient = options.publicEndpoint
      ? new S3Client({
          region: options.region,
          endpoint: options.publicEndpoint,
          credentials: options.credentials,
          forcePathStyle: options.forcePathStyle ?? false,
        })
      : this.client;
  }

  private key(key: string) {
    if (
      !key ||
      Buffer.byteLength(key) > 1024 ||
      key.includes("\\") ||
      Array.from(key).some(
        (character) =>
          character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      ) ||
      key.split("/").some((part) => !part || part === "." || part === "..")
    )
      throw new Error("Invalid object key");
    return key;
  }

  async upload(
    key: string,
    body: string | Uint8Array | Readable,
    options: { contentType?: string; contentLength?: number } = {},
  ) {
    this.key(key);
    if (
      options.contentLength !== undefined &&
      (!Number.isSafeInteger(options.contentLength) ||
        options.contentLength < 0)
    )
      throw new Error("Invalid object length");
    try {
      const result = await new Upload({
        client: this.client,
        params: {
          Bucket: this.options.bucket,
          Key: key,
          Body: body,
          ContentType: options.contentType,
          ContentLength: options.contentLength,
        },
        queueSize: 2,
        partSize: 5 * 1024 * 1024,
        leavePartsOnError: false,
      }).done();
      return { key, etag: result.ETag };
    } catch {
      throw new StorageUnavailableError();
    }
  }

  async download(key: string, options: { range?: string } = {}) {
    this.key(key);
    if (options.range && !/^bytes=\d*-\d*$/.test(options.range))
      throw new Error("Invalid byte range");
    if (options.range === "bytes=-") throw new Error("Invalid byte range");
    try {
      const result = await this.client.send(
        new GetObjectCommand({
          Bucket: this.options.bucket,
          Key: key,
          Range: options.range,
        }),
      );
      if (!(result.Body instanceof Readable))
        throw new StorageUnavailableError();
      return {
        body: result.Body,
        contentType: result.ContentType,
        contentLength: result.ContentLength,
        contentRange: result.ContentRange,
        etag: result.ETag,
      };
    } catch {
      throw new StorageUnavailableError();
    }
  }

  async delete(key: string): Promise<void> {
    this.key(key);
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
    } catch {
      throw new StorageUnavailableError();
    }
  }

  async exists(key: string): Promise<boolean> {
    this.key(key);
    try {
      await this.client.send(
        new HeadObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
      return true;
    } catch (error) {
      if (
        (error as { $metadata?: { httpStatusCode?: number } }).$metadata
          ?.httpStatusCode === 404
      )
        return false;
      throw new StorageUnavailableError();
    }
  }

  async getSignedDownloadUrl(
    key: string,
    expiresIn = 3600,
  ): Promise<string | undefined> {
    this.key(key);
    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 604800)
      throw new Error("Invalid signed URL lifetime");
    if (this.options.endpoint && !this.options.publicEndpoint) return undefined;
    try {
      return await getSignedUrl(
        this.signingClient,
        new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
        { expiresIn },
      );
    } catch {
      throw new StorageUnavailableError();
    }
  }

  async getPublicOrSignedUrl(key: string, expiresIn = 900): Promise<string> {
    this.key(key);
    if (!Number.isInteger(expiresIn) || expiresIn < 1 || expiresIn > 604800)
      throw new Error("Invalid signed URL lifetime");
    if (this.publicUrl)
      return `${this.publicUrl}/${key.split("/").map(encodeURIComponent).join("/")}`;
    try {
      return await getSignedUrl(
        this.signingClient,
        new GetObjectCommand({ Bucket: this.options.bucket, Key: key }),
        { expiresIn },
      );
    } catch {
      throw new StorageUnavailableError();
    }
  }

  async ensureBucket(
    options: { createIfMissing?: boolean } = {},
  ): Promise<void> {
    try {
      await this.client.send(
        new HeadBucketCommand({ Bucket: this.options.bucket }),
      );
      return;
    } catch (error) {
      const status = (error as { $metadata?: { httpStatusCode?: number } })
        .$metadata?.httpStatusCode;
      if (status !== 404 || !options.createIfMissing)
        throw new StorageUnavailableError();
    }
    try {
      await this.client.send(
        new CreateBucketCommand({
          Bucket: this.options.bucket,
          ...(!this.options.endpoint && this.options.region !== "us-east-1"
            ? {
                CreateBucketConfiguration: {
                  LocationConstraint: this.options
                    .region as BucketLocationConstraint,
                },
              }
            : {}),
        }),
      );
    } catch (error) {
      if (
        !["BucketAlreadyOwnedByYou", "BucketAlreadyExists"].includes(
          (error as { name?: string }).name ?? "",
        )
      )
        throw new StorageUnavailableError();
      await this.ensureBucket();
    }
  }

  close(): void {
    this.client.destroy();
    if (this.signingClient !== this.client) this.signingClient.destroy();
  }
}
