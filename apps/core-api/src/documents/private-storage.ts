import { randomUUID } from "node:crypto";
import { S3Client, PutObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

export type PrivateStorageConfig = {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle?: boolean;
};

export function createPrivateStorage(config: PrivateStorageConfig) {
  const client = new S3Client({
    region: config.region,
    ...(config.endpoint ? { endpoint: config.endpoint } : {}),
    forcePathStyle: config.forcePathStyle ?? Boolean(config.endpoint),
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey
    }
  });

  return {
    createUploadUrl(input: {
      organizationId: string;
      projectId: string;
      mimeType: string;
      sizeBytes: number;
      checksumSha256: string;
    }) {
      if (!/^[-+a-z0-9.]+\/[-+a-z0-9.]+$/i.test(input.mimeType)) {
        throw new Error("invalid_mime_type");
      }
      if (!Number.isSafeInteger(input.sizeBytes) || input.sizeBytes < 1 ||
          input.sizeBytes > 25 * 1024 * 1024) {
        throw new Error("file_size_out_of_range");
      }
      if (!/^[A-Za-z0-9+/]{43}=$/.test(input.checksumSha256)) {
        throw new Error("invalid_checksum");
      }
      const key = `org/${input.organizationId}/project/${input.projectId}/${randomUUID()}`;
      const command = new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        ContentType: input.mimeType,
        ChecksumSHA256: input.checksumSha256,
        Metadata: { organizationid: input.organizationId, projectid: input.projectId }
      });
      return getSignedUrl(client, command, { expiresIn: 300 }).then(url => ({ key, url, expiresIn: 300 }));
    },

    async inspectObject(input: { key: string }) {
      if (!input.key || input.key.startsWith("/") || input.key.includes("..")) {
        throw new Error("invalid_storage_key");
      }
      const result = await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: input.key, ChecksumMode: "ENABLED" }));
      return { sizeBytes: result.ContentLength ?? 0, mimeType: result.ContentType ?? "", checksumSha256: result.ChecksumSHA256 ?? null, metadata: result.Metadata ?? {} };
    },

    createDownloadUrl(input: { key: string }) {
      if (!input.key || input.key.startsWith("/") || input.key.includes("..")) {
        throw new Error("invalid_storage_key");
      }
      const command = new GetObjectCommand({ Bucket: config.bucket, Key: input.key });
      return getSignedUrl(client, command, { expiresIn: 120 }).then(url => ({ url, expiresIn: 120 }));
    },

    async close() {
      client.destroy();
    }
  };
}
