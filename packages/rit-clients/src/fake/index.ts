// Fixture-backed fakes for development and tests, so we don't load the shared RIT test server.
// They replay responses recorded from the real services (see ../../fixtures/NOTES.md).
// FAKE_FAIL=ocr|parser|dm|storage makes the matching client throw RitServiceError, to exercise
// the SAAM failure scenarios. FAKE_OCR_DELAY_MS makes fake OCR as slow as the real one (~15000).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  RitServiceError, type OcrClient, type ParserClient, type DocRepoClient, type ObjectStore,
  type ParsedField, type ServiceName,
} from "../types.js";

// Same relative path from src/fake and dist/fake.
const FIXTURES = fileURLToPath(new URL("../../fixtures/", import.meta.url));

function fixture<T>(name: string): T {
  return JSON.parse(readFileSync(FIXTURES + name, "utf8")) as T;
}

function failIf(fail: ServiceName | undefined, service: ServiceName) {
  // Not retryable, so a forced failure ends in its failed_* status straight away.
  if (fail === service) throw new RitServiceError(service, "forced failure (FAKE_FAIL)", false);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export class FakeOcrClient implements OcrClient {
  constructor(private fail?: ServiceName, private delayMs = 0) {}
  async extractText(_image: Buffer, _fileName: string): Promise<string> {
    if (this.delayMs) await sleep(this.delayMs);
    failIf(this.fail, "ocr");
    return fixture<{ _text: string }>("ocr-processfile.json")._text;
  }
}

/**
 * Mimics the real parser on any text: one field per "Label: value" line, label letters and
 * spaces only, value kept with its leading space (see NOTES.md). On the fixture text this gives
 * exactly parser-readform.json.
 */
export function parseLikeRit(text: string): ParsedField[] {
  const fields: ParsedField[] = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^([A-Za-z][A-Za-z ]*):(.*)$/.exec(line.trim());
    if (m) fields.push({ fieldName: m[1].trim(), fieldValue: m[2] });
  }
  return fields;
}

export class FakeParserClient implements ParserClient {
  constructor(private fail?: ServiceName) {}
  async readForm(text: string, _fileName: string): Promise<ParsedField[]> {
    failIf(this.fail, "parser");
    return parseLikeRit(text);
  }
}

// Smallest valid PNG (1x1), returned for any DM download.
const TINY_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

export class FakeDocRepoClient implements DocRepoClient {
  constructor(private fail?: ServiceName) {}
  async list(): Promise<string[]> {
    failIf(this.fail, "dm");
    return fixture<{ fileName: string }[]>("dm-listfiles.json").map((f) => f.fileName);
  }
  async download(fileName: string): Promise<Buffer> {
    failIf(this.fail, "dm");
    if (!(await this.list()).includes(fileName)) {
      throw new RitServiceError("dm", `${fileName} is empty or missing`, false);
    }
    return TINY_PNG;
  }
}

/** In-memory object store, for tests. */
export class MemoryObjectStore implements ObjectStore {
  readonly objects = new Map<string, Buffer>();
  constructor(private fail?: ServiceName) {}
  async put(key: string, data: Buffer): Promise<void> {
    failIf(this.fail, "storage");
    this.objects.set(key, data);
  }
  async get(key: string): Promise<Buffer> {
    failIf(this.fail, "storage");
    const data = this.objects.get(key);
    if (!data) throw new RitServiceError("storage", `get ${key}: not found`, false);
    return data;
  }
}
