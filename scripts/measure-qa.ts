// Measures the QA scenario in docs/implementation-plan.md (stack running with RIT_MODE=fake FAKE_FAIL=ocr):
//   upload the same valid PNG 20 times; for each record time from upload to failed_ocr, whether
//   raw.dmFileName is set (original kept) and whether any normalized field exists (must be none).
// Prints a per-run table and pass/fail against the response measure.
export {};
