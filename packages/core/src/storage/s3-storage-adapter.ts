import { Readable } from "node:stream";
import {
  S3Client,
  HeadBucketCommand,
  HeadObjectCommand,
  CreateBucketCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  ListObjectsV2Command,
  ListMultipartUploadsCommand,
  AbortMultipartUploadCommand,
  type BucketLocationConstraint,
  type S3ClientConfig,
} from "@aws-sdk/client-s3";
import { Upload } from "@aws-sdk/lib-storage";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export interface S3StorageStats {
  bytesUploaded: number;
  bytesDownloaded: number;
  uploadCount: number;
  downloadCount: number;
  deleteCount: number;
  failures: number;
  abortedTransfers: number;
}

export interface S3ListedObject {
  key: string;
  size: number;
  lastModified?: Date;
  etag?: string;
}

export interface S3MultipartUploadInfo {
  key: string;
  uploadId: string;
  initiated?: Date;
}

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
  private readonly stats: S3StorageStats = {
    bytesUploaded: 0,
    bytesDownloaded: 0,
    uploadCount: 0,
    downloadCount: 0,
    deleteCount: 0,
    failures: 0,
    abortedTransfers: 0,
  };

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
    options: {
      contentType?: string;
      contentLength?: number;
      metadata?: Record<string, string>;
      signal?: AbortSignal;
      partSize?: number;
      queueSize?: number;
    } = {},
  ) {
    this.key(key);
    if (
      options.contentLength !== undefined &&
      (!Number.isSafeInteger(options.contentLength) ||
        options.contentLength < 0)
    )
      throw new Error("Invalid object length");
    if (options.signal?.aborted) {
      this.stats.abortedTransfers++;
      throw new StorageUnavailableError();
    }
    const upload = new Upload({
      client: this.client,
      params: {
        Bucket: this.options.bucket,
        Key: key,
        Body: body,
        ContentType: options.contentType,
        ContentLength: options.contentLength,
        Metadata: options.metadata,
      },
      queueSize: options.queueSize ?? 2,
      partSize: options.partSize ?? 5 * 1024 * 1024,
      leavePartsOnError: false,
    });
    const onAbort = () => {
      this.stats.abortedTransfers++;
      void upload.abort().catch(() => {});
    };
    options.signal?.addEventListener("abort", onAbort, { once: true });
    try {
      const result = await upload.done();
      this.stats.uploadCount++;
      if (options.contentLength !== undefined) {
        this.stats.bytesUploaded += options.contentLength;
      } else if (typeof body === "string") {
        this.stats.bytesUploaded += Buffer.byteLength(body);
      } else if (body instanceof Uint8Array) {
        this.stats.bytesUploaded += body.byteLength;
      }
      return { key, etag: result.ETag };
    } catch {
      this.stats.failures++;
      throw new StorageUnavailableError();
    } finally {
      options.signal?.removeEventListener("abort", onAbort);
    }
  }

  async download(
    key: string,
    options: { range?: string; signal?: AbortSignal } = {},
  ) {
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
        options.signal ? { abortSignal: options.signal } : undefined,
      );
      if (!(result.Body instanceof Readable))
        throw new StorageUnavailableError();
      const stream = result.Body;
      if (options.signal) {
        const onAbort = () => {
          this.stats.abortedTransfers++;
          stream.destroy();
        };
        if (options.signal.aborted) {
          onAbort();
        } else {
          options.signal.addEventListener("abort", onAbort, { once: true });
          stream.once("close", () =>
            options.signal?.removeEventListener("abort", onAbort),
          );
          stream.once("end", () =>
            options.signal?.removeEventListener("abort", onAbort),
          );
        }
      }
      this.stats.downloadCount++;
      if (result.ContentLength !== undefined) {
        this.stats.bytesDownloaded += result.ContentLength;
      }
      return {
        body: stream,
        contentType: result.ContentType,
        contentLength: result.ContentLength,
        contentRange: result.ContentRange,
        etag: result.ETag,
        metadata: result.Metadata,
      };
    } catch {
      this.stats.failures++;
      throw new StorageUnavailableError();
    }
  }

  async delete(key: string): Promise<void> {
    this.key(key);
    try {
      await this.client.send(
        new DeleteObjectCommand({ Bucket: this.options.bucket, Key: key }),
      );
      this.stats.deleteCount++;
    } catch {
      this.stats.failures++;
      throw new StorageUnavailableError();
    }
  }

  async deleteBatch(
    keys: string[],
  ): Promise<{ deleted: number; errors: number }> {
    if (keys.length === 0) return { deleted: 0, errors: 0 };
    for (const k of keys) this.key(k);
    let deleted = 0;
    let errors = 0;
    for (let i = 0; i < keys.length; i += 1000) {
      const chunk = keys.slice(i, i + 1000);
      try {
        const result = await this.client.send(
          new DeleteObjectsCommand({
            Bucket: this.options.bucket,
            Delete: {
              Objects: chunk.map((Key) => ({ Key })),
              Quiet: true,
            },
          }),
        );
        const failedCount = result.Errors?.length ?? 0;
        const okCount = chunk.length - failedCount;
        deleted += okCount;
        errors += failedCount;
        this.stats.deleteCount += okCount;
        this.stats.failures += failedCount;
      } catch {
        errors += chunk.length;
        this.stats.failures += chunk.length;
      }
    }
    return { deleted, errors };
  }

  async listObjects(
    prefix?: string,
    continuationToken?: string,
    maxKeys = 1000,
  ): Promise<{ objects: S3ListedObject[]; nextContinuationToken?: string }> {
    try {
      const result = await this.client.send(
        new ListObjectsV2Command({
          Bucket: this.options.bucket,
          Prefix: prefix,
          ContinuationToken: continuationToken,
          MaxKeys: Math.min(1000, Math.max(1, maxKeys)),
        }),
      );
      const objects: S3ListedObject[] = (result.Contents ?? [])
        .filter((item): item is typeof item & { Key: string } =>
          Boolean(item.Key),
        )
        .map((item) => ({
          key: item.Key,
          size: item.Size ?? 0,
          lastModified: item.LastModified,
          etag: item.ETag,
        }));
      return {
        objects,
        nextContinuationToken: result.IsTruncated
          ? result.NextContinuationToken
          : undefined,
      };
    } catch {
      this.stats.failures++;
      throw new StorageUnavailableError();
    }
  }

  async listMultipartUploads(
    prefix?: string,
  ): Promise<S3MultipartUploadInfo[]> {
    try {
      const result = await this.client.send(
        new ListMultipartUploadsCommand({
          Bucket: this.options.bucket,
          Prefix: prefix,
        }),
      );
      return (result.Uploads ?? [])
        .filter(
          (item): item is typeof item & { Key: string; UploadId: string } =>
            Boolean(item.Key && item.UploadId),
        )
        .map((item) => ({
          key: item.Key,
          uploadId: item.UploadId,
          initiated: item.Initiated,
        }));
    } catch {
      this.stats.failures++;
      throw new StorageUnavailableError();
    }
  }

  async abortMultipartUpload(key: string, uploadId: string): Promise<void> {
    this.key(key);
    try {
      await this.client.send(
        new AbortMultipartUploadCommand({
          Bucket: this.options.bucket,
          Key: key,
          UploadId: uploadId,
        }),
      );
      this.stats.abortedTransfers++;
    } catch {
      this.stats.failures++;
      throw new StorageUnavailableError();
    }
  }

  getStats(): S3StorageStats {
    return { ...this.stats };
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
