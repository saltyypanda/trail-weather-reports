// Report routes:
//   POST /reports/image          (steward only) multipart: image, trailId, location, comments?
//       1. validate file type (jpeg/png/heic) + size (<=10MB) + required fields -> 400 lists formats
//       2. convert HEIC -> JPEG (OCR only accepts png/jpg)
//       3. data-server: create report { status: "received" }
//       4. enqueue SubmitImageJob -> 202 { reportId }
//   GET  /reports/:id            status + audit, polled by the upload page
//   GET  /reports/:id/original   proxies RIT DM DownloadFile for the stored original image
//   POST /reports/:id/approve    (processor only, stretch) -> status "validated"
export {};
