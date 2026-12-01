// Pipeline progress, built from the report's audit entries. Step names are the ones the broker writes.
import type { TrailReport } from "@twr/shared";
import { isFinished } from "./StatusBadge";

const STEPS = [
  { key: "store", label: "Store original photo" },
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
  const lastIndexOfStep = (step: string) =>
    report.audit.reduce((latest, entry, index) => entry.step === step ? index : latest, -1);
  const normalizeIndex = lastIndexOfStep("normalize");
  const saveIndex = lastIndexOfStep("save");
  // Normalization succeeds before the broker records its combined normalize/save entry.
  const normalizeDone = saveIndex > normalizeIndex;

  return (
    <ol className="timeline">
      {STEPS.map(({ key, label }) => {
        const latest = report.audit.filter((entry) => entry.step === key).at(-1);
        let state: StepState = "pending";
        if ((key === "normalize" && normalizeDone) || latest?.outcome === "ok") state = "done";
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
