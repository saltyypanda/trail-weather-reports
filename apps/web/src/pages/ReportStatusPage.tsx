// Polls GET /reports/:id every 2s. Shows a step timeline (stored, OCR, parsed, saved), then either the
// normalized report (awaiting validation) or the failure message: failed_ocr -> "retake and reupload
// the photo", failed_parse -> "text kept for manual review", failed_internal -> "please retry".
export {};
