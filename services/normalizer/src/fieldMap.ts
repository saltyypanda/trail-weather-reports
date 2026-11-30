// Canonical TrailReport fields and labels emitted by the upstream parser.
export const FIELD_MAP = {
  observedAt: ["observed at", "observation date", "date", "time", "date/time"],
  temperature: ["temperature", "temp", "temperature (f)", "temp (f)"],
  conditions: ["conditions", "weather", "weather conditions"],
  wind: ["wind", "wind conditions"],
  precipitation: ["precipitation", "precip", "rain", "snow"],
  hazards: ["hazards", "hazard", "dangers"],
  trailCondition: ["trail condition", "trail conditions", "condition"],
  comments: ["comments", "additional comments", "notes", "observations"],
} as const;

export type NormalizedFields = {
  observedAt?: string;
  weather?: { temperature?: string; conditions?: string; wind?: string; precipitation?: string };
  hazards?: string[];
  trailCondition?: string;
  comments?: string;
};
