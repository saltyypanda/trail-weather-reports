// Pipeline progress, built from the report's audit entries. Step names are the ones the broker writes.
import type { TrailReport } from "@twr/shared";
import { isFinished } from "./StatusBadge";

const STEPS = [
  { key: "dm.upload", label: "Store original photo" },
  { key: "ocr", label: "Read text from photo" },
  { key: "parser", label: "Find report fields" },
  { key: "normalize", label: "Standardize report" },
  { key: "save", label: "Save report" },
];

type StepState = "done" | "failed" | "running" | "pending";

const STATE_TEXT: Record<StepState, string> = {
  done: "Done",
  failed: "Failed",
  running: "In progress",
  pending: "Waiting",
};

export function StepTimeline({ report }: { report: TrailReport }) {
  let currentFound = isFinished(report.status);

  return (
    <ol className="timeline">
      {STEPS.map(({ key, label }) => {
        const latest = report.audit.filter((entry) => entry.step === key).at(-1);
        let state: StepState = "pending";
        if (latest?.outcome === "ok") state = "done";
        else if (latest?.outcome === "error") state = "failed";
        else if (!currentFound) {
          state = "running";
          currentFound = true;
        }
        const text = state === "running" && latest?.outcome === "retry" ? "Retrying" : STATE_TEXT[state];
        return (
          <li key={key} className={`step step-${state}`}>
            <span>{label}</span>
            <span className="step-state">{text}</span>
          </li>
        );
      })}
    </ol>
  );
}
