// Pipeline tests with fake clients: happy path ends in awaiting_validation; FAKE_FAIL=ocr -> failed_ocr;
// FAKE_FAIL=parser -> failed_parse with ocrText kept; no recognized fields -> failed_parse; save error -> failed_internal.
import { describe } from "vitest";
describe.todo("runImagePipeline");
