// normalize(parserFields): pure function, the core of the service.
// Maps each parser field whose fieldName matches a synonym in fieldMap.ts and splits hazards into a list.
// If nothing matches it reports "no recognized fields", which the broker records as failed_parse.
// There is deliberately no fallback to raw OCR text: the proposal's "Text Parser Fails" scenario keeps
// the text for manual review and publishes no structured data.
export {};
