// One-shot contract probe against the real RIT services (run sparingly; shared server).
//   1. POST seed/samples/log1.jpg to OCRService/api/ProcessFile?ocrLib=std
//   2. POST the returned text as a .txt to ParserService/api/ReadForm
//   3. GET DMService/api/ListFiles (and DownloadFile for one entry)
// Writes responses to packages/rit-clients/fixtures/ and notes multipart field names/status codes.
export {};
