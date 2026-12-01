# Sample trail-log photos

Handwritten trail logs written on `../trail-log-template.md`, saved as `log1.jpg`, `log2.jpg`, ...
Used by `npm run qa` (scripts/measure-qa.ts).

- JPEG or PNG, any size: the broker shrinks every image to a <= 1400 px JPEG before OCR, because
  RIT OCR time grows with image size (the same log: 16 s at 1122x1402 / 292 KB, 84 s at 3024x3779 / 1.6 MB,
  138 s as a 2.7 MB PNG).
- Use plain labels (`Date:`, not `Date/Time:`); the RIT parser drops labels with `/`.
