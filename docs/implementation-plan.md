# Plan: Trail Weather Reports, vertical slice for UC-1 (steward image upload)

## Context
We're implementing another team's architecture (Project 2-1 use cases, Project 2-2 architecture). The assignment is a thin end-to-end slice that has to use the RIT-provided services. We picked **UC-1: a Trail Steward submits a photo of a handwritten trail log**. It is the flow their docs define most fully (sequence diagram "Trail Steward Submits PDF Form", SAAM scenarios "Submit Valid PNG", "PNG OCR Fails", "Text Parser Fails" and "Internal Server Error"), and it uses all three RIT services:
- **Document Management (DM)** keeps the original image.
- **OCR** extracts the text.
- **Parser** maps the text to fields.

The slice ends with a traveler viewing the report on the trail page. It is labeled "Unvalidated", as their supplemental info requires. The repo (`trail-weather-reports`) is empty, so this is greenfield, and the deliverable goes to RIT GitLab (`kgcoe-git.rit.edu`, master branch).

## RIT service contracts (from seappserver1 Help pages + "Processing Services Overview" doc)
Base URL: `https://seappserver1.se.rit.edu`. The REST APIs document no auth, and responses are JSON when the request sends `Accept: application/json`.

| Service | Endpoint | Request | Response |
|---|---|---|---|
| DM | `GET /DMService/api/ListFiles` | – | `[{ "fileName": "..." }]` |
| DM | `GET /DMService/api/DownloadFile?fileName=` | – | file bytes (MIME) |
| DM | **FTP upload** (REST is read-only) | team FTP account from instructor; read-only mirror account `ftp_dm` listed in the overview doc | – |
| OCR | `POST /OCRService/api/ProcessFile?ocrLib=std` | multipart file, **.png/.jpg only, single page** | `{ "_text": "..." }` |
| OCR | `POST /OCRService/api/ProcessFileAsync?ocrLib=std` | multipart file | `{ _inputFile, _inputFileLength, _outputFilePath }` |
| OCR | `GET /OCRService/api/GetProcessedFile?fileName=` | – | `{ _fileData, _fileReady, _fileName }`. Errors come back as HTTP 200 with error JSON |
| Parser | `POST /ParserService/api/ReadForm` | multipart **text file** (the OCR output) | `{ "allFields": [{ "fieldName", "fieldValue" }] }` |

Implications for the design:
- **DM is written by FTP and read over HTTP.** The broker uploads the original image over FTP (the `basic-ftp` npm package) and stores the DM `fileName` on the report. The web app serves the original through the API, which proxies `DownloadFile`.
- **Use synchronous OCR with `std` only.** `pro` costs $1/document, so it gets a short note in the README. OCR has no HEIC support, so the API converts HEIC to JPEG with `heic-convert` before enqueueing. That keeps UC-1's JPEG/PNG/HEIC support.
- **The parser's "default fields" were built for the course's medical-application forms**, not trail logs. Its output for trail-log text is unknown until we test it, so the normalizer is two-tier:
  1. It maps any parser `fieldName` it recognizes, using a synonym table.
  2. It falls back to its own `Label: value` extraction from the raw OCR text.
  Confidence is recorded per field and the source parser output is kept. We'll also give stewards a printable trail-log template with fixed `Label: value` lines (Trail, Date/Time, Temp, Conditions, Wind, Precip, Hazards, Trail Condition, Notes) so OCR and parsing get clean input.
- **Undocumented details we have to probe in step 1:** the multipart field names (ASP.NET Web API typically accepts any file part; we'll try `file`), status codes, and size limits. Every probe request/response gets recorded as a fixture.
- **Be gentle with the shared test server.** The course says to avoid overloading it. Dev and CI use Fake clients that replay the fixtures, and only manual or e2e runs hit the real server.

## Architecture mapping (their component → our implementation)
| Their component | Slice implementation |
|---|---|
| Web Front-End | `apps/web`: Vite + React + TS |
| API Service | `services/api`: Express + TS. Auth check, validation, HEIC→JPEG conversion, enqueue, read endpoints, original-image proxy |
| Auth Server (external) | RIT provides none, so `services/auth` is a tiny JWT issuer/validator with seeded users (steward, traveler, processor), behind an `AuthClient` interface so a real IdP can be swapped in |
| Queue | BullMQ on Redis |
| Broker | `services/broker`: BullMQ worker that orchestrates the pipeline |
| OCR Service (RIT) | `RitOcrClient` |
| Parser Service (RIT) | `RitParserClient` |
| Document repository (RIT) | `RitDocRepoClient`: FTP put + REST list/download (their requirement to "preserve original image") |
| Normalization Service | `services/normalizer`: Express, `POST /api/NormalizeJson` |
| Data Server + Database | `services/data-server`: Express, `POST /api/SaveData` + reads; MongoDB (they specified non-relational) |

Out of scope: phone/STT, CSV, meteorologist and transcriber flows, CDN, offline retry. Data-processor approval is an optional stretch goal (one "Approve" button that flips the status to `validated`).

## Repo layout (npm workspaces)
```
apps/web/                 login, upload form, report status page, trail conditions page
services/api/             POST /auth/login, POST /reports/image, GET /reports/:id,
                          GET /reports/:id/original, GET /trails, GET /trails/:id/reports
services/auth/            JWT issue/verify, seeded users
services/broker/          worker.ts + pipeline.ts (one function per step)
services/normalizer/      normalize.ts (pure: parser fields + OCR text → TrailReport) + server.ts
services/data-server/     Mongo access; the only service that talks to the DB
packages/shared/          zod schemas + TS types: TrailReport, ReportStatus, job payloads
packages/rit-clients/     OcrClient / ParserClient / DocRepoClient interfaces,
                          Rit* impls (fetch + FormData, basic-ftp), Fake* impls replaying fixtures
                          (env RIT_MODE=real|fake, FAKE_FAIL=ocr|parser|dm); fixtures/
scripts/probe-rit.ts      one-shot contract probe that records fixtures
docker-compose.yml        mongo, redis, api, auth, broker, normalizer, data-server, web
seed/                     trails, users, trail-log template, sample handwritten log photos
.env.example              RIT_BASE_URL, RIT_FTP_HOST/USER/PASS, JWT_SECRET, MONGO_URL, REDIS_URL
```

## End-to-end flow
1. **Web**: the steward logs in and stores the JWT. Upload form fields: trail, location, image (JPEG/PNG/HEIC, ≤10 MB), optional comments.
2. **API** `POST /reports/image`:
   - Verify the JWT and the steward role. Return 401 with no token, and 403 for a wrong role. Their diagram says 409; the README notes the deviation.
   - Validate the file type and required fields. On failure, return 400 with the supported formats.
   - Convert HEIC to JPEG.
   - Ask the data server to create a record with `status: "received"`.
   - Enqueue `{reportId, imagePath, meta}`.
   - Return **202** with `reportId`. The queue makes the flow async, so the UI polls `GET /reports/:id`.
3. **Broker** pipeline. It updates status after each step and appends to `audit[]`:
   1. `docRepo.upload(image as "<reportId>.<ext>")`. The DM `fileName` is stored, which preserves the original.
   2. `ocr.processFile(image)` → `_text`. An empty result or error → `failed_ocr`. The UI says to retake the photo; a data processor can review the original.
   3. `parser.readForm(text as .txt)` → `allFields`. Error → `failed_parse`, keeping the OCR text. No structured data is published.
   4. `normalizer` → canonical `TrailReport` (two-tier mapping, confidence).
   5. `data-server SaveData` → `awaiting_validation`. A DB error → `failed_internal`, with no partial publish.
   - BullMQ retries 3× with exponential backoff, and each HTTP/FTP call has a timeout. This covers their "queues, timeouts, retries" and "interface between our code and the provider" mitigations.
4. **Web trail page** `GET /trails/:id/reports` shows the newest reports. Anything not `validated` gets an **Unvalidated** badge, and the original image is reachable through `/reports/:id/original` (the DM DownloadFile proxy).

## Canonical schema (`packages/shared`)
`TrailReport { id, trailId, location, source: "image", stewardId, submittedAt, observedAt?, weather { temperature?, conditions?, wind?, precipitation? }, hazards[], trailCondition?, comments?, fieldConfidence{}, status, raw { dmFileName, ocrText?, parserFields? }, duplicateOf?, audit[{at, step, outcome, detail}] }`

`status ∈ received | stored | ocr_done | parsed | awaiting_validation | validated | failed_ocr | failed_parse | failed_internal`. The synonym/mapping table is a config map, so the "New JSON Field" SAAM scenario is a one-line change. Duplicate detection uses a SHA-256 of the image, matched against the same steward and trail within 30 minutes; a match sets `duplicateOf` and flags the report for review.

## Build order
1. **Probe the RIT contracts.** `scripts/probe-rit.ts` posts a sample trail-log PNG to OCR, posts the resulting text to the Parser, and calls DM ListFiles/DownloadFile, saving everything under `packages/rit-clients/fixtures/`. Then write the `Rit*` clients and the `Fake*` clients that replay the fixtures. **Needed from the instructor:** the team FTP account for DM uploads.
2. `packages/shared` schemas → `services/normalizer`, a pure function with vitest tests against the real parser and OCR fixtures.
3. `services/data-server` + Mongo + seed data.
4. `services/auth`, `services/api`, `services/broker`, all on Fake clients first.
5. `apps/web`: login, upload, status, trail view.
6. Switch to `RIT_MODE=real`, run with real handwritten samples written on the template, and tune the normalizer synonyms.
7. `docker compose up` runs the whole slice. The README covers deviations from their architecture (202 vs 201, 403 vs 409, Redis queue, local auth stand-in, HEIC conversion) and how to run it.

## Verification
- **Unit**: vitest for `normalize()` (fixtures → TrailReport, including the fallback path when the parser returns medical-form fields), upload validation, HEIC conversion, and pipeline error mapping.
- **E2E happy path** (`scripts/e2e.ts` against `RIT_MODE=real`):
  1. Log in as the seeded steward and upload `seed/samples/log1.jpg`.
  2. Poll until `awaiting_validation`.
  3. `GET /trails/:id/reports` includes the report with the parsed weather and hazards.
  4. The file appears in DM `ListFiles`, and `/reports/:id/original` returns the image.
  5. Check the trail page visually in the browser.
- **SAAM failure scenarios** (Fake mode): run with `FAKE_FAIL=ocr`, `FAKE_FAIL=parser`, then with Mongo stopped. Expect `failed_ocr`, `failed_parse` (OCR text kept) and `failed_internal` respectively, the UI shows the right message, and nothing gets published.
- **Auth and validation**: upload with no token → 401; traveler role → 403; a `.txt` upload → 400 listing the formats.
