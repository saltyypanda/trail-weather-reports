import { describe, expect, it } from "vitest";
import { normalize } from "./normalize.js";

describe("normalize", () => {
  it("maps recognized parser labels to TrailReport fields", () => {
    expect(normalize([
      { fieldName: "Date/Time", fieldValue: "2026-11-30 09:15" },
      { fieldName: "Temp (F)", fieldValue: "68" },
      { fieldName: "Weather Conditions", fieldValue: "Cloudy" },
      { fieldName: "Trail Condition", fieldValue: "Muddy" },
      { fieldName: "Comments", fieldValue: "Use caution near the creek." },
    ])).toEqual({
      observedAt: "2026-11-30 09:15",
      weather: { temperature: "68", conditions: "Cloudy" },
      trailCondition: "Muddy",
      comments: "Use caution near the creek.",
    });
  });

  it("rejects parser fields when none of their labels are recognized", () => {
    expect(() => normalize([{ fieldName: "Applicant name", fieldValue: "Taylor" }]))
      .toThrow("No recognized trail report fields.");
  });

  it("rejects empty input", () => {
    expect(() => normalize([])).toThrow("No recognized trail report fields.");
  });

  it("splits hazards on commas, semicolons, and new lines", () => {
    expect(normalize([{ fieldName: "Hazards", fieldValue: "Loose rock, flooding; fallen branches\nIce" }]))
      .toEqual({ hazards: ["Loose rock", "flooding", "fallen branches", "Ice"] });
  });

  it("ignores blank values and keeps the first non-empty value for a field", () => {
    expect(normalize([
      { fieldName: "temperature", fieldValue: "  " },
      { fieldName: "Temp", fieldValue: "68 F" },
      { fieldName: "Temperature", fieldValue: "70 F" },
    ])).toEqual({ weather: { temperature: "68 F" } });
  });
});
