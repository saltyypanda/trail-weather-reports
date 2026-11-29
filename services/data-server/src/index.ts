// Data server HTTP entry (port 3003). Internal only: called by the API and broker, never the browser.
//   POST  /api/reports              create report shell (status received)
//   PATCH /api/reports/:id/status   status + audit append (broker progress)
//   POST  /api/SaveData             write the final normalized report (their SaveData call)
//   GET   /api/reports/:id
//   GET   /api/trails, GET /api/trails/:id/reports
//   GET   /api/reports/duplicates?stewardId&trailId&sha256   duplicate detection lookup
export {};
