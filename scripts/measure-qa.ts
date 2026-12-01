// Measures the performance QA scenario (UC-1):
//   "When a Trail Steward submits a photo of a trail log, they receive a confirmation within 2 s,
//    and the report is processed and marked awaiting validation within 30 s."
//
// Run against the stack (docker compose up) in RIT_MODE=real, once per PIPELINE_MODE:
//   npm run qa -- --runs 5 --image seed/samples/log1.jpg
// For each run it uploads a photo the way the web app does, and records:
//   confirmedMs  - time until the API answered (202 async / 201 sync), measured here as the steward sees it
//   processedMs  - time until awaiting_validation (or failed_*), from the report's timings (server clock)
//   per-step     - durationMs of each pipeline step, from the report's audit trail
// Prints a per-run table, avg / min / max, and pass/fail against the claim, and saves a CSV + JSON
// under qa-results/ for the document. Runs are sequential (one steward at a time).
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { TrailReport } from "@twr/shared";

const CONFIRM_TARGET_MS = 2_000;
const PROCESS_TARGET_MS = 30_000;
const STEPS = ["store", "prepare", "ocr", "parser", "save"] as const;
const TERMINAL = new Set(["awaiting_validation", "failed_ocr", "failed_parse", "failed_internal"]);

interface Options {
  api: string; runs: number; images: string[]; trail: string; location: string;
  timeoutMs: number; gapMs: number; out: string;
}

interface Run {
  run: number; image: string; mode: string; httpStatus: number; status: string;
  confirmedMs: number; processedMs: number | null; steps: Partial<Record<(typeof STEPS)[number], number>>;
}

function parseArgs(argv: string[]): Omit<Options, "images"> & { image: string[] } {
  const opts = {
    api: "http://localhost:3000", runs: 5, image: [] as string[], trail: "whiteface-main", location: "Summit",
    timeoutMs: 180_000, gapMs: 1_000, out: "qa-results",
  };
  for (let i = 0; i < argv.length; i++) {
    const [flag, value] = [argv[i], argv[i + 1]];
    switch (flag) {
      case "--api": opts.api = value.replace(/\/+$/, ""); i++; break;
      case "--runs": opts.runs = Number(value); i++; break;
      case "--image": opts.image.push(value); i++; break;
      case "--trail": opts.trail = value; i++; break;
      case "--location": opts.location = value; i++; break;
      case "--timeout": opts.timeoutMs = Number(value); i++; break;
      case "--gap": opts.gapMs = Number(value); i++; break;
      case "--out": opts.out = value; i++; break;
      case "--help": case "-h":
        console.log("npm run qa -- [--runs 5] [--image file.jpg ...] [--api http://localhost:3000] " +
          "[--trail whiteface-main] [--location Summit] [--timeout 180000] [--gap 1000] [--out qa-results]");
        process.exit(0);
      default: throw new Error(`Unknown option ${flag} (try --help)`);
    }
  }
  if (!Number.isInteger(opts.runs) || opts.runs < 1) throw new Error("--runs must be a positive whole number");
  return opts;
}

async function findImages(given: string[]): Promise<string[]> {
  if (given.length) return given;
  const dir = "seed/samples";
  const files = (await readdir(dir)).filter((f) => /\.(jpe?g|png)$/i.test(f)).sort();
  if (!files.length) throw new Error(`No JPEG/PNG photos in ${dir}. Add trail-log photos there or pass --image.`);
  return files.map((f) => path.join(dir, f));
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function submitOnce(opts: Options, run: number): Promise<Run> {
  const image = opts.images[(run - 1) % opts.images.length];
  const form = new FormData();
  form.append("trailId", opts.trail);
  form.append("location", opts.location);
  form.append("comments", `QA run ${run}`);
  const type = /\.png$/i.test(image) ? "image/png" : "image/jpeg";
  form.append("image", new Blob([new Uint8Array(await readFile(image))], { type }), path.basename(image));

  const t0 = performance.now();
  const res = await fetch(`${opts.api}/reports/image`, { method: "POST", body: form });
  const confirmedMs = performance.now() - t0;
  const body = (await res.json().catch(() => ({}))) as { reportId?: string; error?: string };
  if (!res.ok || !body.reportId) throw new Error(`upload failed: HTTP ${res.status} ${body.error ?? ""}`);

  // Poll until the report reaches a final status.
  let report: TrailReport | undefined;
  while (performance.now() - t0 < opts.timeoutMs) {
    const r = await fetch(`${opts.api}/reports/${encodeURIComponent(body.reportId)}`);
    if (r.ok) {
      report = (await r.json()) as TrailReport;
      if (TERMINAL.has(report.status)) break;
    }
    await sleep(500);
  }
  if (!report || !TERMINAL.has(report.status)) {
    return { run, image, mode: report?.timings?.mode ?? "?", httpStatus: res.status, status: "timed_out",
      confirmedMs, processedMs: null, steps: {} };
  }

  const steps: Run["steps"] = {};
  for (const step of STEPS) {
    const entries = report.audit.filter((a) => a.step === step && a.durationMs !== undefined);
    // Sum over attempts, so retries show up in the step that caused them.
    if (entries.length) steps[step] = entries.reduce((sum, a) => sum + (a.durationMs ?? 0), 0);
  }
  return {
    run, image, mode: report.timings?.mode ?? "?", httpStatus: res.status, status: report.status,
    confirmedMs, processedMs: report.timings?.processedMs ?? null, steps,
  };
}

function stats(values: number[]) {
  if (!values.length) return null;
  const sum = values.reduce((a, b) => a + b, 0);
  return { avg: sum / values.length, min: Math.min(...values), max: Math.max(...values) };
}

const fmt = (ms: number | null | undefined) => (ms == null ? "-" : `${(ms / 1000).toFixed(2)} s`);
const pad = (s: string, n: number) => s.padEnd(n);

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const opts: Options = { ...args, images: await findImages(args.image) };
  console.log(`QA measurement: ${opts.runs} run(s) against ${opts.api}, images: ${opts.images.join(", ")}\n`);

  const runs: Run[] = [];
  for (let i = 1; i <= opts.runs; i++) {
    process.stdout.write(`run ${i}/${opts.runs} ... `);
    const r = await submitOnce(opts, i);
    runs.push(r);
    console.log(`${r.status} (HTTP ${r.httpStatus}) confirm ${fmt(r.confirmedMs)}, processed ${fmt(r.processedMs)}`);
    if (i < opts.runs) await sleep(opts.gapMs);
  }

  const modes = [...new Set(runs.map((r) => r.mode))].join("/");
  console.log(`\nPIPELINE_MODE=${modes}\n`);
  console.log(pad("run", 5) + pad("status", 21) + pad("confirm", 10) + pad("processed", 11) +
    STEPS.map((s) => pad(s, 9)).join(""));
  for (const r of runs) {
    console.log(pad(String(r.run), 5) + pad(r.status, 21) + pad(fmt(r.confirmedMs), 10) + pad(fmt(r.processedMs), 11) +
      STEPS.map((s) => pad(fmt(r.steps[s]), 9)).join(""));
  }

  const confirm = stats(runs.map((r) => r.confirmedMs));
  const processed = stats(runs.filter((r) => r.processedMs != null).map((r) => r.processedMs!));
  console.log("\n" + pad("", 12) + pad("avg", 10) + pad("min", 10) + "max");
  for (const [label, s] of [["confirm", confirm], ["processed", processed]] as const) {
    if (s) console.log(pad(label, 12) + pad(fmt(s.avg), 10) + pad(fmt(s.min), 10) + fmt(s.max));
  }
  for (const step of STEPS) {
    const s = stats(runs.map((r) => r.steps[step]).filter((v): v is number => v !== undefined));
    if (s) console.log(pad(`  ${step}`, 12) + pad(fmt(s.avg), 10) + pad(fmt(s.min), 10) + fmt(s.max));
  }

  const confirmOk = runs.filter((r) => r.confirmedMs <= CONFIRM_TARGET_MS).length;
  const processOk = runs.filter((r) => r.status === "awaiting_validation" && r.processedMs != null
    && r.processedMs <= PROCESS_TARGET_MS).length;
  console.log(`\nConfirmation <= ${CONFIRM_TARGET_MS / 1000} s:         ${confirmOk}/${runs.length} ${confirmOk === runs.length ? "PASS" : "FAIL"}`);
  console.log(`Awaiting validation <= ${PROCESS_TARGET_MS / 1000} s: ${processOk}/${runs.length} ${processOk === runs.length ? "PASS" : "FAIL"}`);

  await mkdir(opts.out, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const base = path.join(opts.out, `${modes.replace("/", "-")}-${stamp}`);
  const csv = ["run,image,mode,http,status,confirmedMs,processedMs," + STEPS.map((s) => `${s}Ms`).join(",")]
    .concat(runs.map((r) => [r.run, r.image, r.mode, r.httpStatus, r.status, Math.round(r.confirmedMs),
      r.processedMs == null ? "" : Math.round(r.processedMs), ...STEPS.map((s) => r.steps[s] == null ? "" : Math.round(r.steps[s]!))].join(",")));
  await writeFile(`${base}.csv`, csv.join("\n") + "\n");
  await writeFile(`${base}.json`, JSON.stringify({ options: opts, runs, summary: { confirm, processed } }, null, 2));
  console.log(`\nSaved ${base}.csv and .json`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
