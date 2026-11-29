# RIT service fixtures

Recorded request/response samples from the real RIT services, written by `npm run probe:rit`.
The fake clients replay these. Expected files:

- `ocr-processfile.json`: response from `OCRService/api/ProcessFile` for `seed/samples/log1.jpg`
- `parser-readform.json`: response from `ParserService/api/ReadForm` for that OCR text
- `dm-listfiles.json`: response from `DMService/api/ListFiles`
- `NOTES.md`: observed multipart field names, status codes and size limits
