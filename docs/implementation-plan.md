# Plan: Trail Weather Reports, vertical slice for UC-1 (steward image upload)

## Context
School assignment: rapidly prototype one thin end-to-end feature from another team's requirements ([system-requirements.md](system-requirements.md)) and architecture ([architecture-proposal.md](architecture-proposal.md)), using all 3 RIT services. Match the proposal where we can, and keep it simple.

We picked **UC-1: a Trail Steward submits a photo of a handwritten trail log**, following the proposal's "Submit Valid PNG" scenario:
- **Document Management (DM)** keeps the original image.
- **OCR** extracts the text.
- **Parser** maps the text to fields.

The slice ends with the steward seeing the normalized report, marked **awaiting validation**.

## Scope
**In:** upload form (trail, location, JPEG/PNG, optional comments), validation, queue, broker pipeline, normalization, storage, status page, and the failure scenarios "PNG OCR Fails", "Text Parser Fails" and "Internal Server Error".

**Out:** login/JWT (stubbed), HEIC, traveler pages, data-processor approval and review UI, duplicate detection, confidence scores, offline retry, downloading originals, phone/STT, CSV, CDN, cloud hosting.

## QA scenario (confirm before building)
**Claim:** when OCR fails, the system never stores partial structured data, and the steward is told promptly.

| Part | Scenario |
|---|---|
| Source | Trail steward |
| Stimulus | Uploads a valid PNG while the OCR service is returning errors |
| Artifact | Broker and OCR client |
| Environment | Normal load; OCR fails immediately (simulated: `RIT_MODE=fake FAKE_FAIL=ocr`) |
| Response | Original kept, failure shown to the steward, no structured data stored |
| Response measure | In 20 of 20 uploads: status is `failed_ocr` within 15 s, `raw.dmFileName` is set, no normalized fields are stored |

`scripts/measure-qa.ts` runs it. The measurement uses fakes so we don't overload the shared RIT server; the write-up must say so, and that it does not cover OCR hanging until timeout.

## RIT service contracts (from seappserver1 Help pages + "Processing Services Overview" doc)
Base URL: `https://seappserver1.se.rit.edu`. The REST APIs document no auth, and responses are JSON when the request sends `Accept: application/json`.

| Service | Endpoint | Request | Response |
|---|---|---|---|
| DM | `GET /DMService/api/ListFiles` | – | `[{ "fileName": "..." }]` |
| DM | `GET /DMService/api/DownloadFile?fileName=` (unused) | – | file bytes (MIME) |
| DM | **FTP upload** (REST is read-only) | team FTP account from instructor; read-only mirror account `ftp_dm` listed in the overview doc | – |
| OCR | `POST /OCRService/api/ProcessFile?ocrLib=std` | multipart file, **.png/.jpg only, single page** | `{ "_text": "..." }` |
| OCR | `POST /OCRService/api/ProcessFileAsync?ocrLib=std` | multipart file | `{ _inputFile, _inputFileLength, _outputFilePath }` |
| OCR | `GET /OCRService/api/GetProcessedFile?fileName=` | – | `{ _fileData, _fileReady, _fileName }`. Errors come back as HTTP 200 with error JSON |
| Parser | `POST /ParserService/api/ReadForm` | multipart **text file** (the OCR output) | `{ "allFields": [{ "fieldName", "fieldValue" }] }` |

Implications for the design:
- **DM is written by FTP.** The broker uploads the original over FTP (`basic-ftp`) and stores its `fileName` on the report.
- **Use synchronous OCR with `std` only.** `pro` costs $1/document.
- **The parser's default fields target medical-application forms**, so its output for trail logs is unknown until probed. The normalizer maps the `fieldName`s it recognizes through a synonym table. If none match, the report becomes `failed_parse`, as in "Text Parser Fails". If the probe shows the parser can't handle trail logs at all, revisit this with a documented deviation.
- **Stewards use the printable template** (`seed/trail-log-template.md`) so OCR and parsing get clean input.
- **Probe undocumented details first:** multipart field names (try `file`), status codes, size limits.
- **Be gentle with the shared server.** Use the fakes for development; real calls only for the probe, e2e and demo.

## Architecture mapping (their component → our implementation)
| Their component | Slice implementation |
|---|---|
| Web Front-End | `apps/web`: Vite + React + TS |
| API Service | `services/api`: Express. Validation, enqueue, reads |
| Auth Service (external) | Stubbed: `requireAuth` middleware attaches a hardcoded steward |
| Queue | BullMQ on Redis |
| Broker | `services/broker`: BullMQ worker that runs the pipeline |
| OCR Service (external, RIT) | `RitOcrClient` |
| Parser Service (external, RIT) | `RitParserClient` |
| JSON Normalization Service | `services/normalizer`: `POST /api/NormalizeJson` |
| Database Server + Database | `services/data-server`: `POST /api/SaveData` + reads; MongoDB (non-relational) |
| – (not in the proposal) | `RitDocRepoClient`: RIT DM, added to use all 3 services |

## Repo layout (npm workspaces)
```
apps/web/                 submit form, report status page
services/api/             POST /reports/image, GET /reports/:id, GET /trails
services/broker/          worker + pipeline.ts (one function per step)
services/normalizer/      normalize.ts (pure: parser fields → report fields) + server
services/data-server/     the only service that talks to Mongo; seeds trails on startup
packages/shared/          zod schemas + TS types, STUB_STEWARD
packages/rit-clients/     client interfaces, Rit* and Fake* impls (RIT_MODE, FAKE_FAIL), fixtures/
scripts/                  probe-rit.ts, e2e.ts, measure-qa.ts
seed/                     trails, trail-log template, sample photos
```

## End-to-end flow
1. **Web**: steward fills in the form and uploads a JPEG/PNG (≤10 MB).
2. **API** `POST /reports/image`: validate (400 lists supported formats), create a `received` record through the data server, enqueue `{reportId, imagePath, ...}`, return **202** with `reportId`.
3. **Broker**, updating status and `audit[]` after each step:
   1. `docRepo.upload("<reportId>.<ext>")` → `stored`
   2. `ocr.extractText(image)` → `ocr_done`; error or empty text → `failed_ocr`
   3. `parser.readForm(text)` → `parsed`; error → `failed_parse`, OCR text kept
   4. normalizer → report fields; none recognized → `failed_parse`, OCR text kept
   5. `SaveData` → `awaiting_validation`; error → `failed_internal`

   DM errors also end in `failed_internal`. Each call has a timeout. BullMQ makes up to 3 attempts with exponential backoff from 1 s. Normalized fields are written only in step 5.
4. **Web** polls `GET /reports/:id` and shows the normalized report or the failure message.

`status ∈ received | stored | ocr_done | parsed | awaiting_validation | failed_ocr | failed_parse | failed_internal`

If Mongo itself is down, `failed_internal` cannot be saved; the API returns 500 and the UI tells the steward to retry.

## Build order
1. Probe the RIT contracts and record fixtures. **Needed from the instructor:** team FTP account for DM.
2. `rit-clients` (fake, then real).
3. `normalizer`, `data-server`, `api`, `broker` on fakes.
4. `apps/web`.
5. Run `measure-qa.ts` and record the result.
6. Switch to `RIT_MODE=real`, run `e2e.ts`, tune the synonym table, rehearse the demo.

## Deviations from the proposal
- DM is an addition.
- Auth is a stub.
- Broker errors reach the UI through saved status and polling; the proposal says the broker returns them to the API, but its diagram shows no broker → API path.
- JPEG/PNG only: the proposal treats HEIC as a future change, though UC-1 lists it.
- Docker Compose instead of cloud hosting.
- The proposal's sequence diagrams are missing from our copy, so exact status codes and call names are unverified.

## Verification
- **Unit tests:** `normalize()`, upload validation, pipeline error mapping.
- **Happy path:** `scripts/e2e.ts` with `RIT_MODE=real`.
- **Failures (fake mode):** `FAKE_FAIL=ocr` → `failed_ocr`; `FAKE_FAIL=parser` → `failed_parse` with OCR text kept; `FAKE_FAIL=dm` → `failed_internal`.

## Assignment deliverables
QA claim, scenario and measured result · prototype system diagram · architecture update recommendation (one pattern or tactic, based on the result) · consultation log · AI usage log · demo and slides.
