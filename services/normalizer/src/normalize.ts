// normalize(input): pure function, the core of the service.
// Two-tier mapping:
//   1. parser fields whose fieldName matches a synonym in fieldMap.ts (confidence ~0.9)
//   2. fallback: "Label: value" lines extracted from raw OCR text (confidence ~0.6)
// Also splits hazards into a list and keeps unrecognised parser fields in raw.parserFields.
export {};
