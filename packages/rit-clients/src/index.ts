// Factory: returns real or fake RIT clients based on RIT_MODE. Callers never import impls directly.
export * from "./types.js";
export * from "./config.js";

export function createRitClients(/* cfg: RitConfig */) {
  // TODO: return { ocr, parser, docRepo } using Rit* when mode === "real", Fake* otherwise
  throw new Error("Not implemented");
}
