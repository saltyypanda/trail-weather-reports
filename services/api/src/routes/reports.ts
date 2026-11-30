// Report routes:
//   POST /reports/image          multipart: image, trailId, location, comments?
//       1. validate file type (jpeg/png) + size (<=10MB) + required fields -> 400 lists formats
//       2. data-server: create report { status: "received", stewardId from the stubbed user }
//       3. enqueue SubmitImageJob -> 202 { reportId }
//   GET  /reports/:id            status, audit and (on success) normalized fields; polled by the web app
export {};
