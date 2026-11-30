// Data server HTTP entry (port 3003). Internal only: called by the API and broker, never the browser.
//   POST  /api/reports              create report shell (status received)
//   PATCH /api/reports/:id/status   status + audit append + raw output (broker progress)
//   POST  /api/SaveData             write the final normalized report (their SaveData call)
//   GET   /api/reports/:id
//   GET   /api/trails
export {};
