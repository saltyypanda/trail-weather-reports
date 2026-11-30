import express from "express";
import { z } from "zod";
import { normalize } from "./normalize.js";

const Input = z.object({ parserFields: z.array(z.object({ fieldName: z.string(), fieldValue: z.string() })) });
export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.post("/api/NormalizeJson", (req, res) => {
    const parsed = Input.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: "parserFields must be an array of named string fields." });
    try { return res.json(normalize(parsed.data.parserFields)); }
    catch (err) { return res.status(422).json({ error: err instanceof Error ? err.message : "Unable to normalize fields." }); }
  });
  app.get("/health", (_req, res) => res.json({ status: "ok" }));
  return app;
}

if (process.env.NODE_ENV !== "test") {
  const port = Number(process.env.PORT ?? 3002);
  createApp().listen(port, "0.0.0.0", () => console.log(`normalizer listening on ${port}`));
}
