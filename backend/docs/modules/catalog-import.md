# Module: catalog-import

> Last updated: 2026-07-20
> Status: implemented

## Purpose

External supplier catalog ingestion. A pharmacy uploads a catalog file (image/PDF) or pastes text (e.g. WhatsApp message). Background OCR + AI extracts products and creates records for review. After the pharmacy reviews and confirms, the supplier catalog becomes usable in RFQ workflows for external suppliers.

---

## Entities

| Entity | Table | Key Fields | Notes |
|---|---|---|---|
| Catalog | catalogs | id, name, sourceType, status, contentHash, pharmacyId, externalSupplierId | Root import record. `sourceType` = FILE/TEXT. Deduplication via SHA-256 `contentHash` (partial unique index: pharmacy_id + content_hash WHERE deleted_at IS NULL) |
| CatalogProduct | catalog_products | id, catalogId, productName, unitPrice, quantity, manufacturer, expiryDate | Per-product extracted data. `@unique(catalogId, productName)` prevents duplicates within one import. Soft deletable |

`CatalogSourceType`: `FILE`, `TEXT`.

`CatalogStatus`: `PENDING → PROCESSING → REVIEW_REQUIRED → COMPLETED`, plus `FAILED`.

---

## Services

| Service | Responsibility |
|---|---|
| CatalogImportService | Create import, list/query, get detail, confirm review, update metadata, CRUD products, process OCR result/failure |
| OcrClientService | Async OCR submission (base64 → external OCR service → requestId for webhook callback) |
| AiClientService | AI extraction of products from OCR output via the AI Gateway |

---

### AiClientService — AI Gateway Integration

The `AiClientService` delegates all LLM work to the **Xupyter AI Gateway** (a separate Python service). It never constructs prompts directly — instead it sends a `prompt_slug` and a `data` payload.

**Request format to `/v1/chat`:**
```json
{
  "prompt_slug": "pharma-catalog-classifier",
  "data": {
    "raw_text": "...",
    "tables": "...",
    "pages": "...",
    "layout_blocks": "..."
  },
  "max_tokens": 4096
}
```

The gateway loads the prompt template by slug, fills `{{placeholders}}` with `data`, calls the configured provider/model, validates the output against its registered JSON schema, and returns the AI response.

**Benefits of this approach:**
- Prompt changes (system prompt, user prompt structure, schema) are **admin-side only** — register an updated template via `POST /v1/prompts`
- Provider/model changes (e.g. switching from `gpt-4o-mini` to `gpt-4o`) require **zero service code changes**
- Output format (JSON schema validation) is enforced by the gateway, not the service

**One-time setup — register the prompt template:**
```bash
AI_SERVICE_URL=http://localhost:8001 AI_API_KEY=xai_test_master_key_12345 ./scripts/register-prompt.sh
```
Or use the Bruno collection at `C:\__Projects\python\ai-service\api-collection\`.

**Env vars:**

| Variable | Required | Default | Description |
|---|---|---|---|
| `AI_SERVICE_URL` | Yes | — | Gateway base URL (e.g. `http://127.0.0.1:8001`) |
| `AI_SERVICE_API_KEY` | Yes | — | Gateway API key (`MASTER_API_KEY` from the ai-service) |
| `PROMPT_SLUG` | Yes | — | Slug identifying which prompt template to use |

---

## Status Machine

```
PENDING ──(file upload)──→ PROCESSING ──(OCR success)──→ REVIEW_REQUIRED ──(confirm)──→ COMPLETED
  │                           │
  └──(TEXT source)──→ REVIEW_REQUIRED                   └──(OCR failure)──→ FAILED
```

- `TEXT` source type skips OCR processing entirely (goes directly to `REVIEW_REQUIRED`)
- `FILE` source type requires OCR processing before products are extracted
- Only `REVIEW_REQUIRED` catalogs can be confirmed
- Confirmation transitions status to `COMPLETED` and makes the supplier usable in RFQ

---

## API Surface

| Method | Path | Permission | Description |
|---|---|---|---|
| POST | /catalog-imports | catalog.create | Create import (file upload or text paste). Duplicate hash check |
| GET | /catalog-imports | catalog.read | List imports with pagination, status/supplier/search filters |
| GET | /catalog-imports/:id | catalog.read | Get import detail with products |
| PATCH | /catalog-imports/:id | catalog.update | Update metadata (supplier name, email, phone) |
| PATCH | /catalog-imports/:id/confirm | catalog.update | Confirm reviewed catalog → COMPLETED |
| POST | /catalog-imports/:id/products | catalog.update | Add product to catalog (while REVIEW_REQUIRED) |
| PATCH | /catalog-imports/:id/products/:productId | catalog.update | Update product fields |
| DELETE | /catalog-imports/:id | catalog.update | Soft-delete catalog + all products |
| DELETE | /catalog-imports/:id/products/:productId | catalog.update | Soft-delete a single product |

Webhook (no auth — called by OCR service):
| POST | /catalog-imports/ocr-webhook | — | Receive async OCR result |

---

## Notifications

Catalog import emits notifications to pharmacy org admins:

| Event | Type | Email Mode | Trigger |
|---|---|---|---|
| OCR processing complete | CATALOG_PROCESSED | Immediate | `processOcrResult` — products extracted, review required |
| OCR processing failed | CATALOG_FAILED | Immediate | `processOcrFailure` — error message included |
| Catalog confirmed | CATALOG_CONFIRMED | In-app only | `confirm` — catalog ready for RFQ use |

---

## Business Rules

- Only `PHARMACY` orgs may create / manage catalog imports
- Duplicate detection via SHA-256 content hash (prevents reimporting the same file/text)
- Linked external supplier must belong to the same pharmacy
- Catalog and products use soft deletes only
- Products can only be edited/added while the catalog is in `REVIEW_REQUIRED` state
- `FILE` submission requires at least one file; `TEXT` submission requires `rawText`

---

## Status

| Item | Status |
|---|---|
| CatalogImportModule / Service / Controller | implemented |
| OcrClientService (async submission) | implemented |
| OcrWebhookController (async callback) | implemented |
| AiClientService (AI Gateway integration via prompt_slug + data) | implemented |
| Prompt template registration script | implemented |
| Duplicate detection via content hash | implemented |
| Status machine + transitions | implemented |
| Product CRUD (add/edit/remove) | implemented |
| Soft delete (catalog + products) | implemented |
| Supplier info editing (name/email/phone) | implemented |
| Notifications (processed/failed/confirmed) | implemented |
