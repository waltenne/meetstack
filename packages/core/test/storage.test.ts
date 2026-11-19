import { randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  DeleteBucketCommand,
} from "@aws-sdk/client-s3";
import {
  S3StorageAdapter,
  StorageUnavailableError,
} from "../src/storage/s3-storage-adapter.js";

const clients: S3Client[] = [];
afterEach(() => {
  clients.splice(0).forEach((client) => client.destroy());
  vi.restoreAllMocks();
});
function setup(
  options: { endpoint?: string; publicUrl?: string; region?: string } = {},
) {
  const config = {
    region: options.region ?? "us-east-1",
    endpoint: options.endpoint,
    forcePathStyle: true,
    credentials: {
      accessKeyId: randomBytes(16).toString("hex"),
      secretAccessKey: randomBytes(32).toString("hex"),
    },
  };
  const client = new S3Client(config);
  clients.push(client);
  const adapter = new S3StorageAdapter({
    ...config,
    bucket: "meetstack-test",
    publicUrl: options.publicUrl,
    client,
  });
  return { client, adapter };
}

describe("S3 storage adapter", () => {
  it("distinguishes missing objects from unavailable storage and refuses internal signing endpoints", async () => {
    const { client, adapter } = setup({ endpoint: "http://rustfs:9000" });
    const send = vi.spyOn(client, "send").mockResolvedValueOnce({} as never);
    expect(await adapter.exists("image.png")).toBe(true);
    send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } });
    expect(await adapter.exists("image.png")).toBe(false);
    send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 403 } });
    await expect(adapter.exists("image.png")).rejects.toBeInstanceOf(
      StorageUnavailableError,
    );
    expect(await adapter.getSignedDownloadUrl("image.png")).toBeUndefined();
    const external = new S3StorageAdapter({
      bucket: "meetstack-test",
      region: "us-east-1",
      endpoint: "http://rustfs:9000",
      publicEndpoint: "https://files.example.com",
      forcePathStyle: true,
      credentials: {
        accessKeyId: randomBytes(16).toString("hex"),
        secretAccessKey: randomBytes(32).toString("hex"),
      },
    });
    try {
      const signed = new URL(
        (await external.getSignedDownloadUrl("image.png"))!,
      );
      expect(signed.hostname).toBe("files.example.com");
      expect(signed.searchParams.get("X-Amz-Expires")).toBe("3600");
    } finally {
      external.close();
    }
  });
  it("streams download bodies, forwards ranges and deletes keys", async () => {
    const { client, adapter } = setup();
    const body = Readable.from(["abc"]);
    const send = vi.spyOn(client, "send").mockResolvedValue({
      Body: body,
      ContentLength: 3,
      ContentRange: "bytes 0-2/10",
    } as never);
    const result = await adapter.download("deck/image.png", {
      range: "bytes=0-2",
    });
    expect(result.body).toBe(body);
    expect(send.mock.calls[0]?.[0]).toBeInstanceOf(GetObjectCommand);
    expect(send.mock.calls[0]?.[0].input).toMatchObject({
      Range: "bytes=0-2",
      Key: "deck/image.png",
    });
    body.destroy();
    await adapter.delete("deck/image.png");
    expect(send.mock.calls[1]?.[0]).toBeInstanceOf(DeleteObjectCommand);
  });

  it("only creates an explicitly requested missing bucket, never after permission errors", async () => {
    const { client, adapter } = setup({ region: "eu-west-1" });
    const send = vi
      .spyOn(client, "send")
      .mockRejectedValueOnce({ $metadata: { httpStatusCode: 403 } });
    await expect(
      adapter.ensureBucket({ createIfMissing: true }),
    ).rejects.toBeInstanceOf(StorageUnavailableError);
    expect(send).toHaveBeenCalledTimes(1);
    send
      .mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } })
      .mockResolvedValueOnce({} as never);
    await adapter.ensureBucket({ createIfMissing: true });
    expect(send.mock.calls[1]?.[0]).toBeInstanceOf(HeadBucketCommand);
    expect(send.mock.calls[2]?.[0]).toBeInstanceOf(CreateBucketCommand);
    expect(send.mock.calls[2]?.[0].input).toMatchObject({
      CreateBucketConfiguration: { LocationConstraint: "eu-west-1" },
    });
    send.mockRejectedValueOnce({ $metadata: { httpStatusCode: 404 } });
    await expect(adapter.ensureBucket()).rejects.toThrow();
    expect(send).toHaveBeenCalledTimes(4);
  });

  it("generates encoded public paths or bounded SigV4 URLs without exposing secret keys", async () => {
    const { adapter } = setup({ publicUrl: "https://cdn.example.com/assets/" });
    expect(await adapter.getPublicOrSignedUrl("slides/ação #1.png")).toBe(
      "https://cdn.example.com/assets/slides/a%C3%A7%C3%A3o%20%231.png",
    );
    const privateStorage = setup({ endpoint: "https://objects.example.com" });
    const url = new URL(
      await privateStorage.adapter.getPublicOrSignedUrl("image.png", 60),
    );
    expect(url.hostname).toBe("objects.example.com");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(url.searchParams.has("X-Amz-Signature")).toBe(true);
    await expect(
      adapter.getPublicOrSignedUrl("image.png", 604801),
    ).rejects.toThrow();
    await expect(adapter.delete("../secret")).rejects.toThrow(
      "Invalid object key",
    );
    await expect(
      adapter.download("image.png", { range: "bytes=-" }),
    ).rejects.toThrow();
  });

  it("sanitizes provider errors and rejects credential-bearing endpoints", async () => {
    const { client, adapter } = setup();
    vi.spyOn(client, "send").mockRejectedValue(
      new Error("sensitive upstream details"),
    );
    await expect(adapter.delete("image.png")).rejects.toThrow(
      "Object storage operation failed",
    );
    expect(
      () =>
        new S3StorageAdapter({
          bucket: "test",
          region: "auto",
          endpoint: "https://user:secret@example.com",
        }),
    ).toThrow();
  });

  it("signs for the browser endpoint instead of rewriting an internal-host signature", async () => {
    const adapter = new S3StorageAdapter({
      bucket: "test-bucket",
      region: "us-east-1",
      endpoint: "http://rustfs:9000",
      publicEndpoint: "https://storage.example.com",
      forcePathStyle: true,
      credentials: {
        accessKeyId: randomBytes(16).toString("hex"),
        secretAccessKey: randomBytes(32).toString("hex"),
      },
    });
    try {
      const url = new URL(await adapter.getPublicOrSignedUrl("image.png"));
      expect(url.origin).toBe("https://storage.example.com");
      expect(url.pathname).toBe("/test-bucket/image.png");
      expect(url.searchParams.get("X-Amz-SignedHeaders")).toContain("host");
    } finally {
      adapter.close();
    }
  });
});

describe.skipIf(!process.env.MEETSTACK_TEST_S3_ENDPOINT)(
  "S3-compatible server integration",
  () => {
    it("round-trips streaming multipart uploads, ranges, signed downloads and deletion", async () => {
      const bucket = `meetstack-test-${randomBytes(8).toString("hex")}`;
      const config = {
        region: "us-east-1",
        endpoint: process.env.MEETSTACK_TEST_S3_ENDPOINT,
        forcePathStyle: true,
        credentials: {
          accessKeyId: process.env.MEETSTACK_TEST_S3_ACCESS_KEY_ID!,
          secretAccessKey: process.env.MEETSTACK_TEST_S3_SECRET_ACCESS_KEY!,
        },
        requestChecksumCalculation: "WHEN_REQUIRED" as const,
        responseChecksumValidation: "WHEN_REQUIRED" as const,
      };
      const client = new S3Client(config);
      clients.push(client);
      const storage = new S3StorageAdapter({ ...config, bucket, client });
      try {
        await Promise.all([
          storage.ensureBucket({ createIfMissing: true }),
          storage.ensureBucket({ createIfMissing: true }),
        ]);
        await storage.ensureBucket();
        const chunk = Buffer.alloc(1024 * 1024, 65);
        await storage.upload(
          "multipart.bin",
          Readable.from(Array.from({ length: 6 }, () => chunk)),
          { contentType: "application/octet-stream" },
        );
        const downloaded = await storage.download("multipart.bin", {
          range: "bytes=0-3",
        });
        const parts = [];
        for await (const part of downloaded.body) parts.push(Buffer.from(part));
        expect(Buffer.concat(parts).toString()).toBe("AAAA");
        const signed = await storage.getPublicOrSignedUrl("multipart.bin", 60);
        const response = await fetch(signed, {
          headers: { Range: "bytes=0-3" },
        });
        expect(response.status).toBe(206);
        expect(await response.text()).toBe("AAAA");
        await storage.delete("multipart.bin");
        await expect(storage.download("multipart.bin")).rejects.toBeInstanceOf(
          StorageUnavailableError,
        );
      } finally {
        await storage.delete("multipart.bin").catch(() => undefined);
        await client.send(new DeleteBucketCommand({ Bucket: bucket }));
      }
    }, 30000);
  },
);
