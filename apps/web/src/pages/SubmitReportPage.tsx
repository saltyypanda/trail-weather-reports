// UC-1 normal flow steps 1-6: pick trail and location, add a photo, optional comments, submit.
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import type { Trail } from "@twr/shared";
import { listTrails, submitImageReport } from "../api/client";

// Any size is fine: the broker shrinks every photo before OCR (services/broker/src/prepare.ts).
const ALLOWED_TYPES = ["image/jpeg", "image/png"];
const MAX_BYTES = 10 * 1024 * 1024;

function checkImage(file: File): string | null {
  if (!ALLOWED_TYPES.includes(file.type)) return "Unsupported file type. Use a JPEG or PNG photo.";
  if (file.size > MAX_BYTES) return "The photo is larger than 10 MB. Choose a smaller one.";
  return null;
}

export function SubmitReportPage() {
  const navigate = useNavigate();
  const [trails, setTrails] = useState<Trail[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [trailId, setTrailId] = useState("");
  const [location, setLocation] = useState("");
  const [image, setImage] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [comments, setComments] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError(null);
    listTrails(controller.signal)
      .then(setTrails)
      .catch((err: Error) => {
        if (!controller.signal.aborted) setLoadError(err.message);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => {
    if (!image) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(image);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function onImageChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    const problem = file && checkImage(file);
    setError(problem);
    setImage(problem ? null : file);
    if (problem) event.target.value = "";
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!trailId || !location) return setError("Select a trail and a location.");
    if (!image) return setError("Add a photo of the trail log.");

    setError(null);
    setSubmitting(true);
    try {
      const { reportId } = await submitImageReport({ trailId, location, image, comments: comments.trim() });
      navigate(`/reports/${encodeURIComponent(reportId)}`);
    } catch (err) {
      setError((err as Error).message);
      setSubmitting(false);
    }
  }

  const locations = trails?.find((trail) => trail.id === trailId)?.locations ?? [];

  return (
    <>
      <h1>Submit a trail log</h1>
      <p className="muted">Upload a photo of a handwritten trail log.</p>

      {loadError && (
        <div className="notice notice-error" role="alert">
          <p>Could not load trails. {loadError}</p>
          <button type="button" className="secondary" onClick={() => setLoadAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      )}

      <form className="card" onSubmit={onSubmit} noValidate>
        <label htmlFor="trail">Trail</label>
        <select
          id="trail"
          value={trailId}
          disabled={!trails}
          onChange={(e) => {
            setTrailId(e.target.value);
            setLocation("");
          }}
        >
          <option value="">{trails || loadError ? "Select a trail" : "Loading trails…"}</option>
          {trails?.map((trail) => (
            <option key={trail.id} value={trail.id}>
              {trail.name} ({trail.region})
            </option>
          ))}
        </select>

        <label htmlFor="location">Location</label>
        <select id="location" value={location} disabled={!trailId} onChange={(e) => setLocation(e.target.value)}>
          <option value="">Select a location</option>
          {locations.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>

        <label htmlFor="image">Photo (JPEG or PNG, up to 10 MB)</label>
        <input id="image" type="file" accept={ALLOWED_TYPES.join(",")} onChange={onImageChange} />
        {previewUrl && <img className="preview" src={previewUrl} alt="Selected trail log" />}

        <label htmlFor="comments">Comments (optional)</label>
        <textarea id="comments" rows={3} value={comments} onChange={(e) => setComments(e.target.value)} />

        {error && (
          <p className="notice notice-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" disabled={submitting || !trails}>
          {submitting ? "Submitting…" : "Submit report"}
        </button>
      </form>
    </>
  );
}
