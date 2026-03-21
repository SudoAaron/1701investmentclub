import { S3Client, GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { execSync } from "child_process";
import { createWriteStream, createReadStream, unlinkSync, statSync } from "fs";
import { pipeline } from "stream/promises";

const s3 = new S3Client();
const METADATA_KEY = "faststart-processed";
const TARGET_BITRATE = "2M"; // 2 Mbps — good quality at 720p

export const handler = async (event) => {
  const bucket = event.Records[0].s3.bucket.name;
  const key = decodeURIComponent(event.Records[0].s3.object.key.replace(/\+/g, " "));

  // Skip non-video files and .keep files
  if (!/\.(mp4|mov|m4v|avi|mkv)$/i.test(key) || key.endsWith(".keep")) {
    console.log(`Skipping non-video file: ${key}`);
    return { statusCode: 200, body: "Skipped" };
  }

  // Check if already processed (prevents infinite loop)
  const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
  if (head.Metadata?.[METADATA_KEY] === "true") {
    console.log(`Already processed: ${key}`);
    return { statusCode: 200, body: "Already processed" };
  }

  const inputPath = "/tmp/input";
  const outputPath = "/tmp/output.mp4";

  try {
    // Download from S3
    console.log(`Downloading: ${key}`);
    const { Body, ContentType } = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: key })
    );
    await pipeline(Body, createWriteStream(inputPath));

    const inputSize = statSync(inputPath).size;
    console.log(`Downloaded ${(inputSize / 1024 / 1024).toFixed(1)} MB`);

    // Re-encode at lower bitrate with faststart for streaming
    const startTime = Date.now();
    console.log(`Re-encoding at ${TARGET_BITRATE} bitrate...`);
    execSync(
      `/opt/bin/ffmpeg -y -i ${inputPath} -vf scale=-2:720 -c:v libx264 -b:v ${TARGET_BITRATE} -preset fast -c:a aac -b:a 128k -movflags +faststart ${outputPath}`,
      { stdio: "inherit", timeout: 840000 }
    );
    const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

    const outputSize = statSync(outputPath).size;
    console.log(`Output ${(outputSize / 1024 / 1024).toFixed(1)} MB (took ${elapsed}s)`);

    // Upload back to same key with metadata flag
    console.log(`Uploading back to: ${key}`);
    await s3.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: createReadStream(outputPath),
        ContentType: ContentType || "video/mp4",
        Metadata: { [METADATA_KEY]: "true" },
      })
    );

    console.log("Done!");
    return { statusCode: 200, body: "Processed" };
  } finally {
    // Cleanup
    try { unlinkSync(inputPath); } catch {}
    try { unlinkSync(outputPath); } catch {}
  }
};
