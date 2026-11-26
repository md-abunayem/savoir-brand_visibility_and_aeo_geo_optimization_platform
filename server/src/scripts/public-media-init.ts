import "../config/load-env.js";
import { S3Client, HeadBucketCommand, PutBucketCorsCommand } from "@aws-sdk/client-s3";
import { parseEnvironment } from "../config/env.js";

async function main() {
  const env = parseEnvironment(process.env);
  const bucket = env.S3_PUBLIC_BUCKET;
  if (!bucket || bucket === env.S3_BUCKET || !env.S3_PUBLIC_BASE_URL)
    throw new Error("Configure a separate public bucket and HTTPS URL first");
  const storage = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION,
    forcePathStyle: true,
    credentials: { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY },
  });
  try {
    await storage.send(new HeadBucketCommand({ Bucket: bucket }));
    await storage.send(
      new PutBucketCorsCommand({
        Bucket: bucket,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedOrigins: env.CORS_ORIGIN,
              AllowedMethods: ["PUT", "GET", "HEAD"],
              AllowedHeaders: ["content-type", "cache-control"],
              ExposeHeaders: ["ETag"],
              MaxAgeSeconds: 3600,
            },
          ],
        },
      }),
    );
    console.log(
      "Public media bucket CORS configured. Confirm its Neon access level is public_read; the private evidence bucket is unchanged.",
    );
  } finally {
    storage.destroy();
  }
}
main().catch(() => {
  console.error(
    "Public media setup failed. Ensure the bucket exists on this Neon branch and the storage credentials can configure its CORS.",
  );
  process.exitCode = 1;
});
