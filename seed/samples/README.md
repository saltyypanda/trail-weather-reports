# Sample trail-log photos

Handwritten trail logs written on `../trail-log-template.md`, saved as `log1.jpg`, `log2.jpg`, ...
Used by `npm run qa` (scripts/measure-qa.ts).

- **JPEG only**, like the upload form.
- Keep them small (about 1-2 megapixels, a few hundred KB). RIT OCR time grows with image size:
  the same log took 16 s at 1122x1402 (292 KB) but 84 s at 3024x3779 (1.6 MB).
- Use plain labels (`Date:`, not `Date/Time:`); the RIT parser drops labels with `/`.
