import { FIELD_MAP, type NormalizedFields } from "./fieldMap.js";

type ParsedField = { fieldName: string; fieldValue: string };

const key = (value: string) => value.normalize("NFKC").trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const hazardsList = (value: string) => value.split(/[,;\n•]+/).map((item) => item.trim()).filter(Boolean);

/** Convert parser labels into the canonical, structured TrailReport fields. */
export function normalize(parserFields: ParsedField[]): NormalizedFields {
  const aliases = new Map<string, keyof typeof FIELD_MAP>();
  for (const [canonical, labels] of Object.entries(FIELD_MAP)) {
    aliases.set(key(canonical), canonical as keyof typeof FIELD_MAP);
    for (const label of labels) aliases.set(key(label), canonical as keyof typeof FIELD_MAP);
  }
  const values = new Map<keyof typeof FIELD_MAP, string>();
  for (const field of parserFields) {
    const canonical = aliases.get(key(field.fieldName));
    const value = field.fieldValue.trim();
    if (canonical && value && !values.has(canonical)) values.set(canonical, value);
  }

  const result: NormalizedFields = {};
  const observedAt = values.get("observedAt");
  if (observedAt) result.observedAt = observedAt;
  const weather: NonNullable<NormalizedFields["weather"]> = {};
  for (const name of ["temperature", "conditions", "wind", "precipitation"] as const) {
    const value = values.get(name);
    if (value) weather[name] = value;
  }
  if (Object.keys(weather).length) result.weather = weather;
  const hazards = values.get("hazards");
  if (hazards) result.hazards = hazardsList(hazards);
  const trailCondition = values.get("trailCondition");
  if (trailCondition) result.trailCondition = trailCondition;
  const comments = values.get("comments");
  if (comments) result.comments = comments;
  if (!Object.keys(result).length) throw new Error("No recognized trail report fields.");
  return result;
}
