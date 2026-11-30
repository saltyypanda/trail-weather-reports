# Trail Weather Reports: UC-1 vertical slice

Prototypes one thin end-to-end slice of another team's architecture: a **Trail Steward uploads a
photo of a handwritten trail log**. It goes through the RIT services (Document Management, OCR,
Parser), gets normalized, and is shown to the steward as *awaiting validation*.

See [docs/implementation-plan.md](docs/implementation-plan.md) for scope, the QA scenario, RIT API
contracts and deviations from the proposal.

## Layout
| Path | Their component | Purpose |
|---|---|---|
| `apps/web` | Web Front-End | Submit and report status pages (Vite + React) |
| `services/api` | API Service | Validation, enqueue, read endpoints; auth is stubbed |
| `services/broker` | Broker | Queue worker: DM → OCR → Parser → Normalizer → Data Server |
| `services/normalizer` | JSON Normalization Service | Parser fields → canonical `TrailReport` |
| `services/data-server` | Database Server + Database | Sole MongoDB access |
| `packages/shared` | – | zod schemas/types shared by all |
| `packages/rit-clients` | OCR / Parser (DM is our addition) | Real + fixture-backed fake adapters |
| `scripts/` | – | RIT probe, e2e, QA measurement |
| `seed/` | – | Trails, trail-log template, sample photos |

## Running
```bash
cp .env.example .env
npm install
docker compose up --build
```
Set `RIT_MODE=real` to call `seappserver1.se.rit.edu`; the default `fake` replays recorded fixtures.
