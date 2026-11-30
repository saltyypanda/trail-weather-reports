// Unit tests: real clients build the right requests (mocked fetch) and map errors/empty responses
// to RitServiceError; fakes honour FAKE_FAIL; the parser fake matches the recorded real response.
import { readFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RitServiceError, createObjectStore, createRitClients, loadRitConfig, loadStorageConfig, parseLikeRit, sniffImageType,
} from "./index.js";

const fixture = (name: string) =>
  JSON.parse(readFileSync(new URL(`../fixtures/${name}`, import.meta.url), "utf8"));

const real = createRitClients(loadRitConfig({ RIT_MODE: "real", RIT_BASE_URL: "https://rit.test/" }));

function mockFetch(response: Response | Error) {
  const fn = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => {
    if (response instanceof Error) throw response;
    return response;
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

afterEach(() => vi.unstubAllGlobals());

describe("real clients", () => {
  it("OCR posts the image as multipart 'file' to ProcessFile?ocrLib=std", async () => {
    const fetchMock = mockFetch(Response.json({ _text: "Temp: 28 F" }));
    expect(await real.ocr.extractText(Buffer.from([1, 2, 3]), "a.png")).toBe("Temp: 28 F");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://rit.test/ocrservice/api/ProcessFile?ocrLib=std");
    expect((init?.body as FormData).get("file")).toBeInstanceOf(Blob);
  });

  it("OCR with empty text is a non-retryable failure", async () => {
    mockFetch(Response.json({ _text: "  " }));
    await expect(real.ocr.extractText(Buffer.from([1]), "a.png"))
      .rejects.toMatchObject({ service: "ocr", retryable: false });
  });

  it("HTTP 500 is retryable, HTTP 400 is not", async () => {
    mockFetch(new Response("boom", { status: 500 }));
    await expect(real.ocr.extractText(Buffer.from([1]), "a.png")).rejects.toMatchObject({ retryable: true });
    mockFetch(new Response("bad", { status: 400 }));
    await expect(real.parser.readForm("x", "a.png")).rejects.toMatchObject({ service: "parser", retryable: false });
  });

  it("network errors are retryable", async () => {
    mockFetch(new TypeError("fetch failed"));
    await expect(real.docRepo.list()).rejects.toMatchObject({ service: "dm", retryable: true });
  });

  it("parser sends the text as a .txt file and returns allFields", async () => {
    const fetchMock = mockFetch(Response.json(fixture("parser-readform.json")));
    const fields = await real.parser.readForm("Temp: 28 F", "r1.png");
    expect(fields).toContainEqual({ fieldName: "Temp", fieldValue: " 28 F" });
    const file = (fetchMock.mock.calls[0][1]?.body as FormData).get("file") as File;
    expect(file.name).toBe("r1.txt");
  });

  it("DM list and download", async () => {
    mockFetch(Response.json(fixture("dm-listfiles.json")));
    expect(await real.docRepo.list()).toContain("Application_L_Page_002.png");
    const fetchMock = mockFetch(new Response(new Uint8Array([9, 9])));
    expect(await real.docRepo.download("a b.png")).toEqual(Buffer.from([9, 9]));
    expect(fetchMock.mock.calls[0][0]).toBe("https://rit.test/dmservice/api/DownloadFile?fileName=a%20b.png");
  });
});

describe("fakes", () => {
  it("fake parser output matches the recorded real parser response", () => {
    expect(parseLikeRit(fixture("ocr-processfile.json")._text)).toEqual(fixture("parser-readform.json").allFields);
  });

  it("FAKE_FAIL makes only that client throw", async () => {
    const fake = createRitClients(loadRitConfig({ RIT_MODE: "fake", FAKE_FAIL: "ocr" }));
    await expect(fake.ocr.extractText(Buffer.from([1]), "a.png")).rejects.toBeInstanceOf(RitServiceError);
    expect((await fake.parser.readForm("Temp: 1", "a")).length).toBe(1);
  });

  it("fake DM download returns a PNG for listed files only", async () => {
    const fake = createRitClients(loadRitConfig({ RIT_MODE: "fake" }));
    expect(sniffImageType(await fake.docRepo.download("Application_L_Page_002.png"))).toBe("image/png");
    await expect(fake.docRepo.download("nope.png")).rejects.toMatchObject({ service: "dm" });
  });
});

describe("local object store", () => {
  it("round-trips a file and rejects keys that escape the folder", async () => {
    const dir = await mkdtemp(path.join(tmpdir(), "store-"));
    const store = createObjectStore(loadStorageConfig({ STORAGE_MODE: "local", STORAGE_LOCAL_DIR: dir }));
    await store.put("originals/r1.png", Buffer.from("hi"), "image/png");
    expect((await store.get("originals/r1.png")).toString()).toBe("hi");
    await expect(store.put("../evil", Buffer.from("x"), "image/png")).rejects.toMatchObject({ service: "storage" });
  });
});
