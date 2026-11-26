import "dotenv/config";
import { randomUUID } from "node:crypto";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { it, expect } from "vitest";
import { createMonitoringEvidence } from "../../src/services/monitoring/evidence.js";

const testBucket = process.env.S3_TEST_BUCKET;
if (!testBucket) {
  it.skip("writes monitoring evidence in Neon Object Storage (set S3_TEST_BUCKET to enable)", () => {});
} else {
  it("writes monitoring evidence once to a private Neon object and reads it back", async () => {
    const endpoint = process.env.S3_ENDPOINT;
    if (!endpoint) throw new Error("S3_ENDPOINT is required for storage integration tests");
    const storage = new S3Client({
      endpoint,
      region: process.env.S3_REGION ?? "us-east-2",
      forcePathStyle: true,
      credentials: {
        accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
      },
      maxAttempts: 1,
    });
    const key = `monitoring/${randomUUID()}/${randomUUID()}/${randomUUID()}/${randomUUID()}.json`;
    let stored = false;
    try {
      const evidence = createMonitoringEvidence(storage, testBucket);
      await evidence.put(key, '{"answer":"original"}');
      stored = true;
      await expect(evidence.put(key, '{"answer":"overwrite"}')).rejects.toThrow();
      expect(await evidence.get(key)).toBe('{"answer":"original"}');
      await expect(evidence.get("other-tenant/arbitrary")).rejects.toThrow("Invalid evidence key");
    } finally {
      if (stored) {
        await storage.send(new DeleteObjectCommand({ Bucket: testBucket, Key: key }));
      }
      storage.destroy();
    }
  });
}
