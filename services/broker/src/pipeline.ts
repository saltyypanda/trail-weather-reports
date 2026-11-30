// runImagePipeline(job): one function per step, each updating status and appending an audit entry.
//   1. storeOriginal   -> docRepo.upload("<reportId>.<ext>")        status: stored
//   2. runOcr          -> ocr.extractText(image)                    status: ocr_done   | failed_ocr
//   3. runParser       -> parser.readForm(ocrText)                  status: parsed     | failed_parse (keep ocrText)
//   4. normalize       -> POST normalizer /api/NormalizeJson
//   5. save            -> POST data-server /api/SaveData            status: awaiting_validation | failed_internal
//   Step 4 reporting no recognized trail fields counts as a parse failure -> failed_parse (keep ocrText)
// Retryable errors are rethrown so BullMQ retries; final failures set the failed_* status.
// Normalized fields are saved only by step 5, so a failure never leaves partial structured data.
export {};
