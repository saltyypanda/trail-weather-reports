import type { TrailReport } from "@twr/shared";

export function ReportCard({ report }: { report: TrailReport }) {
  const rows: [string, string | undefined][] = [
    ["Observed", report.observedAt],
    ["Temperature", report.weather?.temperature],
    ["Conditions", report.weather?.conditions],
    ["Wind", report.weather?.wind],
    ["Precipitation", report.weather?.precipitation],
    ["Hazards", report.hazards?.join(", ")],
    ["Trail condition", report.trailCondition],
    ["Comments", report.comments],
    ["Original photo", report.raw.storageKey ?? report.raw.dmFileName],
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
