// Polls the report until processing finishes, then shows the normalized report or the failure message.
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import type { ReportStatus, TrailReport } from "@twr/shared";
import { ApiError, getReport } from "../api/client";
import { ReportCard } from "../components/ReportCard";
import { isFinished, StatusBadge } from "../components/StatusBadge";
import { StepTimeline } from "../components/StepTimeline";

const POLL_MS = 2000;

const FAILURE_MESSAGES: Partial<Record<ReportStatus, string>> = {
  failed_ocr: "We couldn't read the text in this photo. Retake the photo and upload it again.",
  failed_parse: "We read the text but couldn't match it to report fields. The text was kept for manual review.",
  failed_internal: "Something went wrong while processing this report. Please submit it again.",
};

export function ReportStatusPage() {
  const { id = "" } = useParams();
  const [report, setReport] = useState<TrailReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    let timer: number | undefined;
    setReport(null);
    setError(null);

    async function poll() {
      try {
        const latest = await getReport(id, controller.signal);
        if (controller.signal.aborted) return;
        setReport(latest);
        setError(null);
        if (isFinished(latest.status)) return;
      } catch (err) {
        if (controller.signal.aborted) return;
        if (err instanceof ApiError && err.status === 404) {
          setError("This report was not found.");
          return;
        }
        setError(`${(err as Error).message} Still checking…`);
      }
      timer = window.setTimeout(poll, POLL_MS);
    }

    void poll();
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [id]);

  const failure = report && FAILURE_MESSAGES[report.status];

  return (
    <>
      <h1>Report status</h1>
      {error && (
        <p className="notice notice-error" role="alert">
          {error}
        </p>
      )}
      {!report && !error && <p className="muted">Loading…</p>}

      {report && (
        <>
          <p className="report-meta">
            <StatusBadge status={report.status} />
            <span>{report.location}</span>
            <span className="muted">Submitted {new Date(report.submittedAt).toLocaleString()}</span>
          </p>

          <section className="card" aria-live="polite">
            <h2>Progress</h2>
            <StepTimeline report={report} />
          </section>

          {failure && (
            <p className="notice notice-error" role="alert">
              {failure}
            </p>
          )}
          {report.status === "failed_parse" && report.raw.ocrText && (
            <section className="card">
              <h2>Text found in the photo</h2>
              <pre>{report.raw.ocrText}</pre>
            </section>
          )}
          {report.status === "awaiting_validation" && (
            <>
              <p className="notice">This report is awaiting validation and has not been published.</p>
              <ReportCard report={report} />
            </>
          )}
        </>
      )}

      <p>
        <Link to="/submit">Submit another report</Link>
      </p>
    </>
  );
}
