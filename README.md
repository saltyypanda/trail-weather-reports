# Trail Weather Reports: UC-1 vertical slice

Implements one thin end-to-end slice of another team's architecture: a **Trail Steward uploads a
photo of a handwritten trail log**. It goes through the RIT forms services (Document Management,
OCR, Parser), gets normalized, and is shown to travelers as an *Unvalidated* report.

See [docs/implementation-plan.md](docs/implementation-plan.md) for the full plan and RIT API contracts.

## Layout
| Path | Their component | Purpose |
|---|---|---|
| `apps/web` | Web Front-End | Login, submit, status, trail conditions pages (Vite + React) |
| `services/api` | API Service | Auth check, validation, HEIC→JPEG, enqueue, read endpoints |
| `services/auth` | Auth Server | Local JWT stand-in (RIT provides no auth service) |
| `services/broker` | Broker | Queue worker: DM → OCR → Parser → Normalizer → Data Server |
| `services/normalizer` | JSON Normalization Service | Parser fields + OCR text → canonical `TrailReport` |
| `services/data-server` | Data Server + Database | Sole MongoDB access |
| `packages/shared` | – | zod schemas/types shared by all |
| `packages/rit-clients` | OCR / Parser / Document repository | Real + fixture-backed fake adapters |
| `scripts/` | – | RIT probe, seed, e2e |
| `seed/` | – | Trails, dev users, trail-log template, sample photos |

## Running
```bash
cp .env.example .env
npm install
docker compose up --build
```
Set `RIT_MODE=real` to call `seappserver1.se.rit.edu`; the default `fake` replays recorded fixtures.

## Deviations from the other team's architecture
- `POST /reports/image` returns **202** and the UI polls status, because the queue makes processing async (their diagram: 201).
- Wrong role returns **403** (their diagram: 409).
- Queue is BullMQ on Redis; Auth Server is a local JWT stand-in.
- HEIC uploads are converted to JPEG because RIT OCR accepts only PNG/JPG.
- Original images go to RIT DM over FTP (its REST API is read-only).
