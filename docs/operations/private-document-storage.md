# Private document storage deployment configuration

The Core API storage adapter supports AWS S3 and S3-compatible private object stores.

## Required environment

Set these only in the API runtime secret manager (never commit real values):
- S3_BUCKET
- S3_REGION
- S3_ACCESS_KEY_ID
- S3_SECRET_ACCESS_KEY

Optional: S3_ENDPOINT and S3_FORCE_PATH_STYLE=true.

The document routes are registered only when database, OIDC configuration and all required storage values are present.

## Bucket security baseline

1. Keep bucket access private; block public ACLs and public bucket policies.
2. Enable server-side encryption and object versioning.
3. Give the API service identity minimum object permissions on this bucket only.
4. Restrict network access where supported.
5. Configure CORS for the exact Control Center origin only. Allow PUT and signed headers Content-Type, x-amz-checksum-sha256, x-amz-meta-organizationid and x-amz-meta-projectid. Do not enable public GET.
6. Keep secrets in the hosting platform secret manager and rotate exposed credentials.

## API flow

1. An authenticated user with document:create and active project membership requests POST /v1/documents/upload-url.
2. The API returns a five-minute object-specific presigned PUT URL. The key is generated server-side under org/<organization>/project/<project>/.
3. The browser uploads directly to the private bucket.
4. The browser calls POST /v1/documents/complete. The API verifies object existence, content length, MIME type, S3-verified SHA-256 checksum and tenant/project metadata before writing document metadata and version 1 in one database transaction.
5. Users with document:read and active project membership can list documents and obtain two-minute presigned download URLs.

The API binds the SHA-256 digest to the presigned PUT request using the S3 checksum header and verifies the returned S3 checksum during completion. Confirm the selected S3-compatible provider supports ChecksumSHA256 and HeadObject ChecksumMode=ENABLED before production use.

## Current limitations

- Upload size limit is 25 MiB.
- Multipart uploads, malware scanning, content-disposition filename handling, retention/legal hold and automatic orphan-object cleanup are not implemented.
- No production bucket or credentials are provisioned by this change.
- Configure a separate non-production bucket and verify CORS and signed URL behavior before enabling production storage.
