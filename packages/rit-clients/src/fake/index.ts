// Fixture-backed fakes for development and tests, so we don't load the shared RIT test server.
// They replay responses recorded by scripts/probe-rit.ts (see ../../fixtures).
// FAKE_FAIL=ocr|parser|dm makes the matching client throw RitServiceError to exercise the
// SAAM failure scenarios. FakeDocRepoClient keeps files in memory / a temp dir.
import type { OcrClient, ParserClient, DocRepoClient, ParsedField } from "../types.js";

export class FakeOcrClient implements OcrClient {
  async extractText(image: Buffer, fileName: string): Promise<string> { throw new Error("Not implemented"); }
}
export class FakeParserClient implements ParserClient {
  async readForm(text: string, fileName: string): Promise<ParsedField[]> { throw new Error("Not implemented"); }
}
export class FakeDocRepoClient implements DocRepoClient {
  async upload(file: Buffer, fileName: string): Promise<string> { throw new Error("Not implemented"); }
  async list(): Promise<string[]> { throw new Error("Not implemented"); }
  async download(fileName: string): Promise<Buffer> { throw new Error("Not implemented"); }
}
