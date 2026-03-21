import {
  S3Client,
  ListObjectsV2Command,
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const BUCKET = process.env.S3_BUCKET!;

export const s3 = new S3Client({
  region: process.env.AWS_REGION ?? "us-east-1",
});

export async function listFiles(prefix: string = "") {
  const { Contents = [], CommonPrefixes = [] } = await s3.send(
    new ListObjectsV2Command({
      Bucket: BUCKET,
      Prefix: prefix,
      Delimiter: "/",
    })
  );

  const folders = CommonPrefixes.map((p) => p.Prefix!);
  const files = Contents.filter((item) => item.Key !== prefix && !item.Key!.endsWith(".keep")).map((item) => ({
    key: item.Key!,
    size: item.Size ?? 0,
    lastModified: item.LastModified?.toISOString() ?? "",
  }));

  return { folders, files };
}

export async function getDownloadUrl(key: string) {
  const filename = key.split("/").pop() ?? key;
  const command = new GetObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ResponseContentDisposition: `attachment; filename="${filename}"`,
  });
  return getSignedUrl(s3, command, { expiresIn: 3600 });
}

export async function getPreviewUrl(key: string) {
  const command = new GetObjectCommand({ Bucket: BUCKET, Key: key });
  return getSignedUrl(s3, command, { expiresIn: 3600 });
}

export async function getUploadUrl(key: string, contentType: string) {
  const command = new PutObjectCommand({
    Bucket: BUCKET,
    Key: key,
    ContentType: contentType,
  });
  return getSignedUrl(s3, command, { expiresIn: 3600 });
}

export async function deleteFile(key: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: key }));
}

export async function deleteFolder(prefix: string) {
  const { Contents = [] } = await s3.send(
    new ListObjectsV2Command({ Bucket: BUCKET, Prefix: prefix })
  );
  await Promise.all(
    Contents.map((item) =>
      s3.send(new DeleteObjectCommand({ Bucket: BUCKET, Key: item.Key! }))
    )
  );
}
