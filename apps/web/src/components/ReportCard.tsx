import type { ReactNode } from "react";
import type { TrailReport } from "@twr/shared";

// Where the browser can fetch stored originals: S3Mock's port and bucket, path-style.
// Set VITE_S3_PUBLIC_URL to point somewhere else (e.g. a real S3 bucket URL).
const S3_PUBLIC_URL = (import.meta.env.VITE_S3_PUBLIC_URL ?? "http://localhost:9090/trail-reports").replace(/\/+$/, "");

function originalPhoto(report: TrailReport): ReactNode {
  const key = report.raw.storageKey;
  if (key) {
    const url = `${S3_PUBLIC_URL}/${key.split("/").map(encodeURIComponent).join("/")}`;
    return (
      <a href={url} target="_blank" rel="noreferrer">
        {key.split("/").pop()}
      </a>
    );
  }
  return report.raw.dmFileName;
}

export function ReportCard({ report }: { report: TrailReport }) {
  const rows: [string, ReactNode][] = [
    ["Observed", report.observedAt],
    ["Temperature", report.weather?.temperature],
    ["Conditions", report.weather?.conditions],
    ["Wind", report.weather?.wind],
    ["Precipitation", report.weather?.precipitation],
    ["Hazards", report.hazards?.join(", ")],
    ["Trail condition", report.trailCondition],
    ["Comments", report.comments],
    ["Original photo", originalPhoto(report)],
  ];

  return (
    <section className="card">
      <h2>Report</h2>
      <dl className="fields">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={value ? undefined : "muted"}>{value || "Not reported"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
