# Observed RIT service behaviour (2026-11-29/30, seappserver1)

- **OCR** `POST /ocrservice/api/ProcessFile?ocrLib=std`, multipart field `file`, png/jpg.
  Returns `{"_text": "..."}`. Took **14–17 s** per image (std). `pro` costs $1/document, never use it.
- **Parser** `POST /parserservice/api/ReadForm`, multipart field `file` (.txt). ~90 ms.
  - Returns one field per `Label: value` line. Lines with no colon are skipped (`Trail Log`).
  - `fieldValue` keeps the **leading space** after the colon, so the normalizer must trim.
  - `Date/Time: 11/29/2026 7:45 AM` came back **missing**, probably because of the `/` in the
    label (or the second colon in the time). Use a plain label like `Date:` on trail logs.
- **DM** `GET /dmservice/api/ListFiles` -> `[{fileName}]` (508 files, all `Application_L_Page_NNN.png`
  job-application pages). `GET /dmservice/api/DownloadFile?fileName=` returns the bytes. ~85 ms.
  Read-only: no REST upload and no FTP for students. `dm-listfiles.json` keeps the first 10 names.

`parser-readform.json` is a real response for the `_text` in `ocr-processfile.json`.
`ocr-processfile.json` is hand-written until we have photographed trail logs in `seed/samples`.
