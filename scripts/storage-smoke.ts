#!/usr/bin/env tsx
import crypto from "node:crypto";
import { S3StorageAdapter } from "../packages/core/dist/server.js";

async function streamToString(stream: any): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString("utf-8");
}

async function main() {
  const endpoint = process.env.S3_ENDPOINT || "http://127.0.0.1:9000";
  const publicEndpoint = process.env.S3_PUBLIC_ENDPOINT || endpoint;
  const region = process.env.S3_REGION || "us-east-1";
  const bucket = process.env.S3_BUCKET || "meetstack";
  const accessKeyId = process.env.S3_ACCESS_KEY_ID || "meetstack_storage";
  const secretAccessKey =
    process.env.S3_SECRET_ACCESS_KEY || "meetstack_storage_secret";
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE !== "false";

  console.log(
    "==============================================================================",
  );
  console.log(
    "             MeetStack Event OS — S3 Object Storage Smoke Test                ",
  );
  console.log(
    "==============================================================================\n",
  );

  console.log(`Target S3 Endpoint: ${endpoint}`);
  console.log(`Public Endpoint:    ${publicEndpoint}`);
  console.log(`Bucket Name:        ${bucket}`);
  console.log(`Region:             ${region}`);
  console.log(`Force Path Style:   ${forcePathStyle}\n`);

  const storage = new S3StorageAdapter({
    endpoint,
    publicEndpoint,
    region,
    bucket,
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle,
  });

  // 1. Idempotent Bucket Initialization
  console.log("1. Ensuring bucket exists...");
  await storage.ensureBucket({ createIfMissing: true });
  console.log(`   ✓ Bucket '${bucket}' verified and ready.`);

  // 2. PutObject (Upload)
  const testKey = `smoke-tests/meetstack-smoke-${Date.now()}-${crypto.randomBytes(4).toString("hex")}.txt`;
  const testPayload = `MeetStack S3 Smoke Verification Payload - Timestamp: ${new Date().toISOString()} - Nonce: ${crypto.randomBytes(16).toString("hex")}`;
  const payloadHash = crypto
    .createHash("sha256")
    .update(testPayload)
    .digest("hex");

  console.log(`\n2. Uploading test object '${testKey}'...`);
  const t0 = Date.now();
  await storage.upload(testKey, testPayload, {
    contentType: "text/plain",
    contentLength: Buffer.byteLength(testPayload),
  });
  const uploadDuration = Date.now() - t0;
  console.log(
    `   ✓ Upload complete (${testPayload.length} bytes in ${uploadDuration}ms).`,
  );

  // 3. GetObject (Download and Integrity Check)
  console.log(`\n3. Downloading object and verifying integrity...`);
  const t1 = Date.now();
  const downloadRes = await storage.download(testKey);
  const downloadedContent = await streamToString(downloadRes.body);
  const downloadDuration = Date.now() - t1;
  const downloadedHash = crypto
    .createHash("sha256")
    .update(downloadedContent)
    .digest("hex");

  if (downloadedHash !== payloadHash) {
    throw new Error(
      `Data integrity mismatch! Expected SHA256 ${payloadHash}, got ${downloadedHash}`,
    );
  }
  console.log(
    `   ✓ Download verified (${downloadedContent.length} bytes in ${downloadDuration}ms).`,
  );
  console.log(`   ✓ SHA256 checksum matched: ${downloadedHash}`);

  // 4. Presigned URL Generation
  console.log(
    `\n4. Generating presigned GET URL (client download delegation)...`,
  );
  const presignedGet = await storage.getPublicOrSignedUrl(testKey, 300);
  console.log(`   ✓ Presigned URL successfully generated (expires in 300s):`);
  console.log(`     ${presignedGet.substring(0, 80)}...`);

  // 5. Cleanup (DeleteObject)
  console.log(`\n5. Cleaning up test object...`);
  await storage.delete(testKey);
  console.log(`   ✓ Test object '${testKey}' deleted successfully.`);

  storage.close();

  console.log(
    "\n==============================================================================",
  );
  console.log(
    "✓ S3 Object Storage smoke test passed! Storage is fully functional.",
  );
  console.log(
    "==============================================================================",
  );
}

main().catch((err) => {
  console.error("✗ S3 smoke test failed:", err.message);
  process.exit(1);
});
