# Module: uploads

> Last updated: 2026-08-18
> Status: implemented (Phase 2.1)

## Purpose

File-upload infrastructure for the platform. Serves product images for RFQ
line items, organization logos, and user avatars. **All files are stored by the
shared File Service** — nothing is written to this service's local disk. Storage
is abstracted behind a `FileStorageProvider` interface implemented by
`RemoteFileStorageProvider`, which calls the File Service REST API
(`FILE_SERVICE_URL`).

---

## Design

| Piece | File | Responsibility |
|---|---|---|
| FileStorageProvider | storage/storage.interface.ts | `upload` / `metadata` / `read` / `remove` contract + `FILE_STORAGE_PROVIDER` token + `MulterFile` type |
| RemoteFileStorageProvider | storage/remote-file.storage.ts | Client for the shared File Service (multipart upload, metadata, download stream, delete) |
| UploadsService | uploads.service.ts | Validates mime/size, uploads via File Service, resolves public URL from the returned file id |
| UploadsController | uploads.controller.ts | `POST /uploads/product-image`, `GET /uploads/product-image/:id`, org-logo + avatar equivalents |
| UploadsModule | uploads.module.ts | Provides `RemoteFileStorageProvider` |

The File Service returns a ULID per file. Uploads return a relative URL
(`/api/uploads/{type}/{id}`) that is persisted in the DB; serving streams the
bytes back through the File Service's `/files/{id}/download` endpoint. Signed
URLs from the provider expire (~1h) and are never stored.

---

## Configuration

| Env | Default | Purpose |
|---|---|---|
| FILE_SERVICE_URL | http://localhost:8000 | Base URL of the shared File Service (prod: http://127.0.0.1:8001) |
| FILE_SERVICE_API_KEY | (none) | Bearer API key sent as the `Authorization` header on every File Service request |

---

## Business Rules

- Allowed mime types: `image/png`, `image/jpeg`, `image/webp`.
- Max size: 5 MB (enforced by multer limits **and** in the service).
- File ids are ULIDs; `GET` endpoints validate `^[0-9A-HJKMNP-TV-Z]{26}$` before
  querying the File Service.
- `POST` requires `rfq.create` / `settings.update`; `GET` (serving) is `@Public()`.
- Binary responses bypass the global JSON response envelope (StreamableFile).
- File Service failures surface as `FILE_STORAGE_ERROR` (502); unknown ids as
  `FILE_NOT_FOUND` (404). Verification documents remap missing files to
  `VERIFICATION_DOCUMENT_NOT_FOUND`.

---

## API Surface

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | /uploads/product-image | rfq.create | Upload an image (multipart `file`); returns `{ url }` |
| GET | /uploads/product-image/:id | Public | Serve a stored image |
| POST | /uploads/org-logo | settings.update | Upload an org logo; returns `{ url }` |
| GET | /uploads/org-logo/:id | Public | Serve a stored logo |
| POST | /uploads/avatar | any authenticated | Upload an avatar; returns `{ url }` |
| GET | /uploads/avatar/:id | Public | Serve a stored avatar |

---

## Status

| Item | Status |
|---|---|
| UploadsModule / Service / Controller | implemented |
| RemoteFileStorageProvider (shared File Service) | implemented |
| Local disk storage | removed |
