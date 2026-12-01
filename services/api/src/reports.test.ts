import { mkdtemp, readdir, rm } from "node:fs/promises";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { STUB_STEWARD, TrailReport, type SubmitImageJob } from "@twr/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "./app.js";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const TRAIL = { id: "t1", name: "Trail One", region: "Region", locations: ["Summit"] };

let reports: Map<string, TrailReport>;
let jobs: SubmitImageJob[];
let uploadDir: string;
let server: Server;
let baseUrl: string;

const dataServer = {
  createReport: vi.fn(),
  getReport: vi.fn(),
  updateStatus: vi.fn(),
  listTrails: vi.fn(),
};
const queue = { enqueue: vi.fn(), waitForResult: vi.fn() };

beforeEach(async () => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  reports = new Map();
  jobs = [];
  dataServer.createReport.mockImplementation(async (r: TrailReport) => void reports.set(r.id, r));
  dataServer.getReport.mockImplementation(async (id: string) => reports.get(id) ?? null);
  dataServer.updateStatus.mockResolvedValue(undefined);
  dataServer.listTrails.mockResolvedValue([TRAIL]);
  queue.enqueue.mockImplementation(async (job: SubmitImageJob) => void jobs.push(job));

  uploadDir = await mkdtemp(path.join(tmpdir(), "twr-api-"));
  await startServer(); // default mode: async (202, no waiting)
});

async function startServer(opts: { mode?: "sync" | "async"; syncTimeoutMs?: number } = {}) {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  server = createApp({ dataServer, queue, uploadDir, ...opts }).listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  baseUrl = `http://localhost:${(server.address() as AddressInfo).port}`;
}

afterEach(async () => {
  await new Promise((resolve) => server.close(resolve));
  await rm(uploadDir, { recursive: true });
});

interface Submission {
  data?: Uint8Array;
  name?: string;
  type?: string;
  trailId?: string;
  location?: string;
  comments?: string;
  noImage?: boolean;
}

async function submit(s: Submission = {}) {
  const form = new FormData();
  form.append("trailId", s.trailId ?? "t1");
  form.append("location", s.location ?? "Summit");
  if (s.comments !== undefined) form.append("comments", s.comments);
  if (!s.noImage) {
    form.append("image", new Blob([new Uint8Array(s.data ?? JPEG)], { type: s.type ?? "image/jpeg" }), s.name ?? "log.jpg");
  }
  const res = await fetch(`${baseUrl}/reports/image`, { method: "POST", body: form });
  return { status: res.status, body: await res.json() };
}

describe("POST /reports/image", () => {
  it("accepts a JPEG, creates a valid report and enqueues it", async () => {
    const { status, body } = await submit({ comments: "  windy  " });
    expect(status).toBe(202);

    const report = TrailReport.parse(reports.get(body.reportId));
    expect(report).toMatchObject({
      status: "received",
      trailId: "t1",
      location: "Summit",
      stewardId: STUB_STEWARD.id,
      comments: "windy",
      timings: { mode: "async" },
    });
    expect(jobs).toEqual([
      {
        reportId: body.reportId,
        imagePath: path.join(uploadDir, `${body.reportId}.jpg`),
        mimeType: "image/jpeg",
        trailId: "t1",
        location: "Summit",
        stewardId: STUB_STEWARD.id,
        comments: "windy",
        submittedAt: report.submittedAt,
      },
    ]);
    expect(await readdir(uploadDir)).toEqual([`${body.reportId}.jpg`]);
  });

  it("accepts a PNG", async () => {
    const { status } = await submit({ data: PNG, name: "log.png", type: "image/png" });
    expect(status).toBe(202);
    expect(jobs[0].mimeType).toBe("image/png");
  });

  it("accepts a JPEG with an uppercase extension", async () => {
    const { status } = await submit({ data: JPEG, name: "LOG.JPG", type: "image/jpeg" });
    expect(status).toBe(202);
    expect(jobs[0].mimeType).toBe("image/jpeg");
  });

  const invalid: [string, Submission, RegExp][] = [
    ["a .txt file", { name: "a.txt", type: "text/plain" }, /JPEG, PNG/],
    ["a HEIC file", { name: "a.heic", type: "image/heic" }, /JPEG, PNG/],
    ["text renamed to .jpg", { data: Buffer.from("not an image") }, /JPEG, PNG/],
    ["a PNG labeled as JPEG", { data: PNG }, /JPEG, PNG/],
    ["an empty file", { data: Buffer.alloc(0) }, /JPEG, PNG/],
    ["a file over 10 MB", { data: Buffer.alloc(10 * 1024 * 1024 + 1) }, /10 MB/],
    ["no image", { noImage: true }, /photo is required/],
    ["no trail", { trailId: "" }, /required/],
    ["no location", { location: " " }, /required/],
    ["an unknown trail", { trailId: "nope" }, /Unknown trail/],
    ["an unknown location", { location: "Nowhere" }, /Unknown location/],
  ];
  it.each(invalid)("rejects %s with 400 and keeps nothing", async (_name, submission, message) => {
    const { status, body } = await submit(submission);
    expect(status).toBe(400);
    expect(body.error).toMatch(message);
    expect(reports.size).toBe(0);
    expect(jobs).toEqual([]);
    expect(await readdir(uploadDir)).toEqual([]);
  });

  it("returns 500 and enqueues nothing when the report cannot be created", async () => {
    dataServer.createReport.mockRejectedValue(new Error("secret detail"));
    const { status, body } = await submit();
    expect(status).toBe(500);
    expect(body.error).not.toContain("secret");
    expect(jobs).toEqual([]);
    expect(await readdir(uploadDir)).toEqual([]);
  });

  it("returns 500 and marks the report failed when it cannot be enqueued", async () => {
    queue.enqueue.mockRejectedValue(new Error("Redis is not available"));
    const { status } = await submit();
    expect(status).toBe(500);
    expect(dataServer.updateStatus).toHaveBeenCalledWith(
      [...reports.keys()][0],
      expect.objectContaining({ status: "failed_internal" }),
    );
    expect(await readdir(uploadDir)).toEqual([]);
  });
});

describe("PIPELINE_MODE", () => {
  it("async (the default) answers 202 without waiting for the pipeline", async () => {
    const { status, body } = await submit();
    expect(status).toBe(202);
    expect(queue.waitForResult).not.toHaveBeenCalled();
    expect(reports.get(body.reportId)?.timings).toEqual({ mode: "async" });
  });

  it("sync waits for the pipeline and answers 201 with the final status", async () => {
    await startServer({ mode: "sync" });
    queue.waitForResult.mockImplementation(async (reportId: string) =>
      ({ reportId, status: "awaiting_validation", processedMs: 15000 }));
    const { status, body } = await submit();
    expect(status).toBe(201);
    expect(body).toEqual({ reportId: jobs[0].reportId, status: "awaiting_validation" });
    expect(reports.get(body.reportId)?.timings).toEqual({ mode: "sync" });
  });

  it("sync reports the final status even when the pipeline failed", async () => {
    await startServer({ mode: "sync" });
    queue.waitForResult.mockImplementation(async (reportId: string) =>
      ({ reportId, status: "failed_ocr", processedMs: 15000 }));
    const { status, body } = await submit();
    expect(status).toBe(201);
    expect(body).toEqual({ reportId: jobs[0].reportId, status: "failed_ocr" });
  });

  it("sync falls back to 202 when the pipeline takes too long", async () => {
    await startServer({ mode: "sync", syncTimeoutMs: 10 });
    queue.waitForResult.mockRejectedValue(new Error("timed out"));
    const { status, body } = await submit();
    expect(status).toBe(202);
    expect(body.reportId).toBe(jobs[0].reportId);
  });
});

describe("reads", () => {
  it("returns a report by id", async () => {
    const { body } = await submit();
    const res = await fetch(`${baseUrl}/reports/${body.reportId}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ id: body.reportId, status: "received" });
  });

  it("returns 404 for an unknown report", async () => {
    const res = await fetch(`${baseUrl}/reports/nope`);
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "Report not found." });
  });

  it("lists trails", async () => {
    const res = await fetch(`${baseUrl}/trails`);
    expect(await res.json()).toEqual([TRAIL]);
  });

  it("returns 500 when the data server fails", async () => {
    dataServer.listTrails.mockRejectedValue(new Error("down"));
    expect((await fetch(`${baseUrl}/trails`)).status).toBe(500);
  });
});
