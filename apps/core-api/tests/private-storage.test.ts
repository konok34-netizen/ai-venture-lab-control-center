import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  getSignedUrl: vi.fn()
}));

vi.mock("@aws-sdk/client-s3", () => ({
  S3Client: class {
    send = mocks.send;
    destroy = vi.fn();
  },
  PutObjectCommand: class { constructor(public input: unknown) {} },
  GetObjectCommand: class { constructor(public input: unknown) {} },
  HeadObjectCommand: class { constructor(public input: unknown) {} }
}));
vi.mock("@aws-sdk/s3-request-presigner", () => ({
  getSignedUrl: mocks.getSignedUrl
}));

import { createPrivateStorage } from "../src/documents/private-storage.js";

describe("private document storage adapter", () => {
  beforeEach(() => {
    mocks.send.mockReset();
    mocks.getSignedUrl.mockReset().mockResolvedValue("https://private-upload.example/signed");
  });

  it("creates a short-lived upload URL with an organization/project scoped key", async () => {
    const storage = createPrivateStorage({
      region: "eu-north-1", bucket: "private-documents",
      accessKeyId: "test-key", secretAccessKey: "test-secret"
    });
    const result = await storage.createUploadUrl({
      organizationId: "org-1", projectId: "project-1",
      mimeType: "application/pdf", sizeBytes: 1024,
      checksumSha256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
    });
    expect(result.url).toBe("https://private-upload.example/signed");
    expect(result.expiresIn).toBe(300);
    expect(result.key).toMatch(/^org\/org-1\/project\/project-1\//);
    expect(mocks.getSignedUrl).toHaveBeenCalledWith(
      expect.anything(), expect.anything(), { expiresIn: 300 }
    );
    expect((mocks.getSignedUrl.mock.calls[0][1] as { input: Record<string, unknown> }).input)
      .toMatchObject({
        Bucket: "private-documents",
        ContentType: "application/pdf",
        ChecksumSHA256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        Metadata: { organizationid: "org-1", projectid: "project-1" }
      });
  });

  it("rejects unsupported MIME types and files above 25 MiB", async () => {
    const storage = createPrivateStorage({
      region: "eu-north-1", bucket: "private-documents",
      accessKeyId: "test-key", secretAccessKey: "test-secret"
    });
    expect(() => storage.createUploadUrl({
      organizationId: "org-1", projectId: "project-1",
      mimeType: "not a mime type", sizeBytes: 10,
      checksumSha256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
    })).toThrow("invalid_mime_type");
    expect(() => storage.createUploadUrl({
      organizationId: "org-1", projectId: "project-1",
      mimeType: "application/pdf", sizeBytes: 25 * 1024 * 1024 + 1,
      checksumSha256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="
    })).toThrow("file_size_out_of_range");
  });

  it("inspects object metadata and refuses unsafe download keys", async () => {
    const storage = createPrivateStorage({
      region: "eu-north-1", bucket: "private-documents",
      accessKeyId: "test-key", secretAccessKey: "test-secret"
    });
    mocks.send.mockResolvedValue({
      ContentLength: 42, ContentType: "application/pdf",
      ChecksumSHA256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
      Metadata: { organizationid: "org-1", projectid: "project-1" }
    });
    await expect(storage.inspectObject({ key: "org/org-1/project/project-1/file" }))
      .resolves.toEqual({
        sizeBytes: 42, mimeType: "application/pdf",
        checksumSha256: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        metadata: { organizationid: "org-1", projectid: "project-1" }
      });
    expect(() => storage.createDownloadUrl({ key: "../secret" })).toThrow("invalid_storage_key");
  });
});
