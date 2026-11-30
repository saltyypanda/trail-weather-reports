import type { ReportStatus } from "@twr/shared";

export function isFinished(status: ReportStatus): boolean {
  return status === "awaiting_validation" || status.startsWith("failed_");
}

export function StatusBadge({ status }: { status: ReportStatus }) {
  if (status.startsWith("failed_")) return <span className="badge badge-failed">Failed</span>;
  if (status === "awaiting_validation") return <span className="badge badge-unvalidated">Unvalidated</span>;
  return <span className="badge badge-processing">Processing</span>;
}
